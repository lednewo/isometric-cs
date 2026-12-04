'use strict';

// Prévia 3D da seleção (assets/webview/preview.html): três.js real com o
// renderizador trocado por um stub. Confere a ponte (ready, window.Preview) e
// que cada agente do config.js tem modelo.
const vm = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');
const { scriptsOf, runScripts } = require('./support/sources');

const THREE_JS = 'vendor/three.min.js';

function loadPreview() {
  const sent = [];
  let raf = null;
  const listeners = {};
  const container = {
    children: [],
    append(c) { this.children.push(c); },
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    setPointerCapture() {},
  };
  const context = {
    window: {
      innerWidth: 400, innerHeight: 300, devicePixelRatio: 2,
      AppBridge: { postMessage: (s) => sent.push(JSON.parse(s)) },
      addEventListener() {},
    },
    document: { getElementById: () => container },
    requestAnimationFrame: (cb) => { raf = cb; return 1; },
  };
  context.self = context;
  context.globalThis = context;
  vm.createContext(context);
  const scripts = scriptsOf('preview.html');
  assert.equal(scripts[0], THREE_JS);
  runScripts(context, [THREE_JS]);
  const renders = { n: 0, size: null };
  context.THREE.WebGLRenderer = class {
    constructor(opts) { renders.opts = opts; this.domElement = { tag: 'canvas' }; }
    setClearColor() {}
    setPixelRatio() {}
    setSize(w, h) { renders.size = [w, h]; }
    render() { renders.n++; }
  };
  runScripts(context, scripts.slice(1));
  return {
    sent, renders, listeners,
    run: (code) => vm.runInContext(code, context),
    Preview: context.window.Preview,
    frame(ms) { raf(ms); },
  };
}

test('prévia: avisa ready, expõe window.Preview e o fundo é transparente', () => {
  const p = loadPreview();
  assert.deepEqual(p.sent, [{ type: 'ready' }]);
  assert.deepEqual(Object.keys(p.Preview), ['show']);
  assert.equal(p.renders.opts.alpha, true, 'WebGL com fundo transparente: o Flutter desenha o resto');
  assert.deepEqual(p.renders.size, [400, 300]);
});

test('prévia: mostra cada agente, um de cada vez, e ignora valor inválido', () => {
  const p = loadPreview();
  const kinds = ['faisca', 'arpao', 'aurora', 'nevoa', 'ferrolho'];
  for (const kind of kinds) {
    p.Preview.show(kind);
    const visible = p.run('[...previewModels].filter(([, m]) => m.visible).map(([k]) => k)');
    assert.deepEqual(Array.from(visible), [kind]);
  }
  p.Preview.show('naoexiste');
  p.Preview.show(42);
  p.Preview.show(null);
  assert.deepEqual(Array.from(p.run('[...previewModels].filter(([, m]) => m.visible).map(([k]) => k)')), ['ferrolho']);
  assert.equal(p.run('previewModels.size'), 5, 'cada modelo é montado uma vez só');
  assert.equal(p.sent.some((m) => m.type === 'error'), false);
});

test('prévia: gira sozinha, respira parada e o arrasto gira com o dedo', () => {
  const p = loadPreview();
  p.Preview.show('nevoa');
  p.frame(16); p.frame(116);
  const turned = p.run('previewPivot.rotation.y');
  assert.ok(turned > 0.5 + 0.05, 'girou sozinha: ' + turned);
  assert.ok(p.renders.n >= 2, 'desenhou');
  // Arrastar: gira com o dedo e não gira sozinha enquanto segura.
  p.listeners.pointerdown[0]({ pointerId: 1, clientX: 100 });
  p.listeners.pointermove[0]({ pointerId: 1, clientX: 150 });
  const dragged = p.run('previewPivot.rotation.y');
  assert.ok(Math.abs(dragged - turned - 50 * 0.012) < 1e-6);
  p.frame(216);
  assert.equal(p.run('previewPivot.rotation.y'), dragged, 'segurando, não gira sozinha');
  p.listeners.pointerup[0]({ pointerId: 1 });
  p.frame(316);
  assert.ok(p.run('previewPivot.rotation.y') > dragged);
  assert.equal(p.sent.some((m) => m.type === 'error'), false);
});
