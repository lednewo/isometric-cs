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

function fakeAudioContext(log) {
  const node = () => ({ connect() {}, frequency: { value: 0 }, gain: { value: 1 }, pan: { value: 0 } });
  return class {
    constructor() { this.state = 'suspended'; this.destination = {}; this.sampleRate = 48000; log.ctx = this; }
    createBuffer(ch, length) { const data = new Float32Array(length); return { length, getChannelData: () => data }; }
    resume() { this.state = 'running'; return Promise.resolve(); }
    suspend() { this.state = 'suspended'; return Promise.resolve(); }
    decodeAudioData(data, ok) { log.decoded = data.byteLength; ok({ duration: 0.9 }); }
    createBufferSource() {
      const src = { ...node(), playbackRate: { value: 1 }, start() { log.played.push(src); src.gainNode = log.gains[log.gains.length - 1]; } };
      return src;
    }
    createGain() { const n = node(); log.gains.push(n); return n; }
    createBiquadFilter() { log.muffled++; return node(); }
    createStereoPanner() { return node(); }
  };
}

function loadScene(options = {}) {
  const sent = [];
  let rafCallback = null;
  let now = 0;
  const elements = {};
  const ctx2d = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => { t[k] = v; return true; } });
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
  vm.runInContext(fs.readFileSync(path.join(root, 'agent_models.js'), 'utf8'), context);
  vm.runInContext(fs.readFileSync(path.join(root, 'map_art.js'), 'utf8'), context);
  if (options.audio) {
    window.AudioContext = fakeAudioContext(options.audio);
    context.atob = (b) => Buffer.from(b, 'base64').toString('latin1');
    vm.runInContext(fs.readFileSync(path.join(root, 'sounds.js'), 'utf8'), context);
  }
  vm.runInContext(fs.readFileSync(path.join(root, 'game.js'), 'utf8'), context);
  return {
    sent,
    run: (code) => vm.runInContext(code, context),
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

for (const kind of ['faisca', 'arpao', 'aurora', 'nevoa', 'ferrolho']) {
  test(`modelo ${kind} monta e anima a caminhada`, () => {
    const s = loadScene();
    const info = s.run(`(() => {
      const m = AgentModels.${kind}();
      const box = new THREE.Box3().setFromObject(m);
      const legs = m.userData.legs;
      const pose = () => legs.map((l) => l.rotation.x + ',' + l.position.z).join('|');
      const before = pose();
      m.userData.animate(0.1, 3, true);
      const after = pose();
      return { height: box.max.y - box.min.y, minY: box.min.y, legs: legs.length, moved: after !== before, pack: !!m.userData.pack };
    })()`);
    assert.ok(info.height > 0.9 && info.height < 1.5, 'altura ' + info.height);
    assert.ok(Math.abs(info.minY) < 0.08, 'pés no chão: ' + info.minY);
    assert.equal(info.legs, 2);
    assert.ok(info.moved, 'as pernas deveriam se mexer ao andar');
    assert.ok(info.pack);
  });
}

test('round com o jogador andando usa os modelos dos agentes sem erro', () => {
  const s = loadScene();
  s.App.startRound({ roundId: 2, playerSide: 'attack' });
  s.pump(200);
  assert.equal(s.sent.some((m) => m.type === 'error'), false);
});

test('startRound aceita o agente do jogador e ignora agente inválido', () => {
  const s = loadScene();
  s.App.startRound({ roundId: 3, playerSide: 'defense', playerAgent: 'arpao' });
  s.pump(100);
  assert.equal(s.run('round.agents.find((a) => a.isPlayer).kind'), 'arpao');
  s.App.startRound({ roundId: 4, playerSide: 'attack', playerAgent: 'chefao' });
  s.pump(100);
  assert.equal(s.run('round.agents.find((a) => a.isPlayer).kind'), 'arpao', 'mantém o último agente válido');
  assert.equal(s.run('agentModels.size'), 10);
  assert.equal(s.sent.some((m) => m.type === 'error'), false);
});

test('névoa de guerra e sons rodam durante o round sem erro', () => {
  const s = loadScene();
  s.App.startRound({ roundId: 6, playerSide: 'attack' });
  s.pump(400);
  assert.equal(s.run('fog.mesh.visible || aliveCount(round, round.playerSide) === 0'), true);
  // Um tiro de inimigo fora da visão vira som, não traçante.
  const out = s.run(`(() => {
    const me = round.agents.find((a) => a.isPlayer);
    const enemy = round.agents.find((a) => a.team === 'defense');
    me.alive = true; me.x = 23.5; me.y = 20.5; me.angle = Math.PI / 2;
    for (const a of round.agents) if (a.team === 'attack' && a !== me) a.alive = false;
    enemy.alive = true; enemy.x = 28.5; enemy.y = 20.5;
    const tracersBefore = tracers.filter((t) => t.userData.life > 0).length;
    round.events.push({ type: 'shot', id: enemy.id, team: 'defense', x0: 28.5, y0: 20.5, x1: 23.5, y1: 20.5 });
    drainEvents();
    return {
      pings: soundPings.filter((p) => p.userData.life > 0).length,
      tracers: tracers.filter((t) => t.userData.life > 0).length - tracersBefore,
    };
  })()`);
  assert.equal(out.pings, 1);
  assert.equal(out.tracers, 0);
  assert.equal(s.sent.some((m) => m.type === 'error'), false);
});

test('som de tiro: decodifica, espera o gesto e toca abafado atrás da parede', () => {
  const log = { played: [], gains: [], muffled: 0 };
  const s = loadScene({ audio: log });
  assert.ok(log.decoded > 5000, 'mp3 embutido decodificado');
  s.App.startRound({ roundId: 8, playerSide: 'attack' });
  s.run('audio.ctx.suspend()'); // sem gesto do usuário ainda
  const shoot = (x0, y0) => s.run(`(() => {
    const me = round.agents.find((a) => a.isPlayer);
    me.alive = true; me.x = 23.5; me.y = 20.5;
    const enemy = round.agents.find((a) => a.team === 'defense');
    round.events.push({ type: 'shot', id: enemy.id, team: 'defense', x0: ${x0}, y0: ${y0}, x1: 23.5, y1: 20.5 });
    drainEvents();
  })()`);
  shoot(28.5, 20.5);
  assert.equal(log.played.length, 0, 'mudo antes do gesto');
  s.run('unlockAudio()');
  shoot(28.5, 20.5); // atrás da parede leste do corredor
  assert.equal(log.played.length, 1);
  assert.equal(log.muffled, 1);
  shoot(23.5, 18.5); // no corredor, à vista
  assert.equal(log.played.length, 2);
  assert.equal(log.muffled, 1);
  shoot(23.5 + 40, 20.5); // longe demais
  assert.equal(log.played.length, 2);
  s.App.pause();
  assert.equal(s.run('audio.ctx.state'), 'suspended');
  assert.equal(s.sent.some((m) => m.type === 'error'), false);
});

test('arte do mapa monta e anima sem erro', () => {
  const s = loadScene();
  assert.equal(s.run('mapArt !== null'), true);
  const before = s.run('scene.children.length');
  assert.ok(before > 40, 'cena com os enfeites: ' + before);
  s.App.startRound({ roundId: 9, playerSide: 'defense' });
  s.pump(300);
  assert.equal(s.sent.some((m) => m.type === 'error'), false);
});

test('passos: som por piso, mais alto quanto mais perto', () => {
  const log = { played: [], gains: [], muffled: 0 };
  const s = loadScene({ audio: log });
  const synth = s.run(`(() => {
    const r = {};
    for (const k of ['concrete', 'metal', 'dirt']) {
      const a = synthStep(k, 48000, 1);
      const b = synthStep(k, 48000, 2);
      let peak = 0; let finite = true; let diff = 0;
      for (let i = 0; i < a.length; i++) { peak = Math.max(peak, Math.abs(a[i])); finite = finite && Number.isFinite(a[i]); diff += Math.abs(a[i] - (b[i] || 0)); }
      r[k] = { len: a.length, peak, finite, diff, last: Math.abs(a[a.length - 1]) };
    }
    return r;
  })()`);
  for (const k of ['concrete', 'metal', 'dirt']) {
    const r = synth[k];
    assert.ok(r.finite, k);
    assert.ok(Math.abs(r.peak - 0.9) < 1e-6, k + ' normalizado: ' + r.peak);
    assert.ok(r.diff > 1, k + ': variações diferentes');
    assert.ok(r.last < 0.01, k + ': termina sem estalo');
  }
  assert.ok(synth.metal.len > synth.concrete.len, 'chapa ressoa mais');

  s.App.startRound({ roundId: 10, playerSide: 'attack' });
  s.run('unlockAudio()');
  const step = (x, y) => s.run(`(() => {
    const me = round.agents.find((a) => a.isPlayer);
    me.alive = true; me.x = 23.5; me.y = 20.5;
    const enemy = round.agents.find((a) => a.team === 'defense');
    round.events.push({ type: 'step', id: enemy.id, team: 'defense', x: ${x}, y: ${y} });
    const n = audio.voices;
    drainEvents();
    return audio.voices - n;
  })()`);
  assert.equal(step(23.5, 22.5), 1); // perto, no corredor
  const near = log.played.at(-1);
  assert.equal(step(23.5, 26.5), 1); // mais longe
  const far = log.played.at(-1);
  assert.ok(near.gainNode.gain.value > far.gainNode.gain.value * 1.5,
    `perto ${near.gainNode.gain.value} > longe ${far.gainNode.gain.value}`);
  assert.equal(step(23.5, 20.5 - 30), 0, 'fora do alcance não toca');
  // Piso: chapa do galpão do B soa metálica.
  assert.equal(s.run("STEP_SURFACE[floorAt(world, 41.5, 24.5)]"), 'metal');
  assert.equal(s.run("STEP_SURFACE[floorAt(world, 5.5, 20.5)]"), 'dirt');
  assert.equal(s.run("Object.keys(audio.buffers).filter((k) => k.startsWith('step-')).length"), 12);
  assert.equal(s.sent.some((m) => m.type === 'error'), false);
});
