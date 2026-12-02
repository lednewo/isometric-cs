'use strict';

// Fumaça da metade "Cena" do game.js: carrega o Three.js real, troca só o
// WebGLRenderer por um stub e simula DOM/rAF. Garante que a ponte
// (ready, window.App, roundEnded) funciona sem abrir o app.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');

const root = path.join(__dirname, '../../assets/webview');

function fakeElement() {
  const el = {
    style: {},
    className: '',
    textContent: '',
    innerHTML: '',
    childNodes: [],
    classList: { toggle() {} },
    addEventListener() {},
    setPointerCapture() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 400 }),
    clientWidth: 800,
    clientHeight: 400,
    parent: null,
    prepend(...c) { for (const x of c) if (typeof x === 'object') { x.parent = el; el.childNodes.unshift(x); } },
    append(...c) { for (const x of c) if (typeof x === 'object') { x.parent = el; el.childNodes.push(x); } },
    remove() {
      if (!el.parent) return;
      const list = el.parent.childNodes;
      if (list.includes(el)) list.splice(list.indexOf(el), 1);
      el.parent = null;
    },
    get children() { return el.innerHTML ? [fakeElement(), fakeElement(), fakeElement(), fakeElement(), fakeElement()] : el.childNodes; },
    get firstChild() { return el._first || (el._first = fakeElement()); },
    get lastChild() { return el.childNodes[el.childNodes.length - 1] || null; },
  };
  return el;
}

function loadScene() {
  const sent = [];
  let rafCallback = null;
  let now = 0;
  const elements = {};
  const ctx2d = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
  const document = {
    hidden: false,
    getElementById: (id) => elements[id] || (elements[id] = fakeElement()),
    createElement: (tag) => {
      const el = fakeElement();
      if (tag === 'canvas') el.getContext = () => ctx2d;
      return el;
    },
    addEventListener() {},
  };
  const window = {
    devicePixelRatio: 2,
    addEventListener() {},
    AppBridge: { postMessage: (s) => sent.push(JSON.parse(s)) },
  };
  const context = {
    window,
    document,
    console: { warn() {}, log() {}, error: console.error },
    performance: { now: () => now },
    requestAnimationFrame: (cb) => { rafCallback = cb; return 1; },
    cancelAnimationFrame: () => { rafCallback = null; },
    setTimeout: () => 0,
    clearTimeout: () => {},
  };
  context.self = context;
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(root, 'three.min.js'), 'utf8'), context);
  assert.ok(context.THREE, 'three.min.js deveria expor THREE global');
  context.THREE.WebGLRenderer = class {
    constructor() { this.domElement = fakeElement(); }
    setPixelRatio() {}
    setSize() {}
    render() {}
  };
  vm.runInContext(fs.readFileSync(path.join(root, 'game.js'), 'utf8'), context);
  return {
    sent,
    App: context.window.App,
    pump(frames) {
      for (let i = 0; i < frames && rafCallback; i++) {
        now += 50;
        const cb = rafCallback;
        rafCallback = null;
        cb(now);
      }
    },
    hasRaf: () => rafCallback !== null,
  };
}

test('cena inicia, envia ready e expõe window.App', () => {
  const s = loadScene();
  assert.deepEqual(s.sent.map((m) => m.type), ['ready']);
  assert.deepEqual(Object.keys(s.App).sort(), ['pause', 'resume', 'setLabels', 'startRound']);
});

test('um round com bots termina com exatamente um roundEnded', () => {
  const s = loadScene();
  s.App.setLabels({ you: 'Eu', plant: 'PLANT', unknown: 1 });
  s.App.startRound({ roundId: 5, playerSide: 'defense' });
  // O jogador fica parado; os bots resolvem o round.
  s.pump(6000);
  const ended = s.sent.filter((m) => m.type === 'roundEnded');
  assert.equal(ended.length, 1);
  assert.equal(ended[0].roundId, 5);
  assert.ok(['attack', 'defense'].includes(ended[0].winner));
  assert.ok(['elimination', 'time', 'bomb', 'defuse'].includes(ended[0].reason));
  assert.equal(s.sent.some((m) => m.type === 'error'), false);
});

test('pause para o loop e resume retoma', () => {
  const s = loadScene();
  s.App.startRound({ roundId: 1, playerSide: 'attack' });
  s.pump(3);
  s.App.pause();
  assert.equal(s.hasRaf(), false);
  s.App.resume();
  assert.equal(s.hasRaf(), true);
});

test('startRound com payload inválido é ignorado', () => {
  const s = loadScene();
  s.App.startRound({ roundId: '5', playerSide: 'attack' });
  s.App.startRound({ roundId: 5, playerSide: 'spectator' });
  s.App.startRound(null);
  s.pump(2000);
  assert.equal(s.sent.filter((m) => m.type === 'roundEnded').length, 0);
});
