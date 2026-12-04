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
    listeners: {},
    addEventListener(type, fn) { (el.listeners[type] = el.listeners[type] || []).push(fn); },
    fire(type, ev) { for (const fn of el.listeners[type] || []) fn({ preventDefault() {}, stopPropagation() {}, ...ev }); },
    setAttribute(k, v) { el.attrs = Object.assign(el.attrs || {}, { [k]: String(v) }); },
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
  const rootStyle = {};
  const document = {
    hidden: false,
    documentElement: { style: { setProperty: (k, v) => { rootStyle[k] = v; } } },
    getElementById: (id) => {
      if (!elements[id]) {
        elements[id] = fakeElement();
        // O minimapa é um <canvas> de verdade na página.
        if (id === 'hud-minimap' || id === 'hud-vision') elements[id].getContext = () => ctx2d;
      }
      return elements[id];
    },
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
    // Mapa fixo (Porto) para as coordenadas dos testes; '' deixa sortear.
    location: { search: options.mapQuery != null ? options.mapQuery : '?mapa=porto' },
    URLSearchParams,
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
    rootStyle,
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
  assert.deepEqual(Object.keys(s.App).sort(), ['pause', 'resume', 'setInsets', 'setLabels', 'showMatchSummary', 'startRound', 'startTraining']);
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

test('minimapa: você no centro, setas do time e círculo dos passos', () => {
  const s = loadScene();
  s.App.startRound({ roundId: 2, playerSide: 'attack' });
  s.pump(30);
  const out = s.run(`(() => {
    const calls = { arc: 0, translate: [] };
    const g = hud.minimap.getContext('2d');
    g.arc = () => { calls.arc++; };
    g.translate = (x, y) => { calls.translate.push([x, y]); };
    const me = round.agents.find((a) => a.isPlayer);
    me.alive = true;
    me.lastStepAt = null;
    minimapAt = -1e9; drawMinimap(1e9);
    const quiet = calls.arc;
    const t = calls.translate.slice(0, 2);
    calls.arc = 0;
    me.lastStepAt = round.elapsed;
    minimapAt = -1e9; drawMinimap(2e9);
    const east = miniPoint(me.x + 1, me.y, me.x, me.y);
    return { quiet, noisy: calls.arc, t, me: [me.x, me.y], east, base: !!minimapBase };
  })()`);
  assert.equal(out.base, true);
  // Recorte redondo + cone de visão; fazendo barulho, mais o círculo dos passos.
  assert.equal(out.quiet, 2);
  assert.equal(out.noisy, 3);
  // Você no centro: o mapa é deslocado para pôr a sua posição no meio.
  assert.deepEqual(Array.from(out.t[0]), [80, 80]);
  assert.ok(Math.abs(out.t[1][0] + out.me[0] * 4.6) < 1e-9 && Math.abs(out.t[1][1] + out.me[1] * 4.6) < 1e-9);
  // Girado como a câmera: 1 m para +x fica embaixo, à direita do centro.
  assert.ok(out.east.x > 80 && out.east.y > 80);
  s.run("input.keys.add('ShiftLeft')");
  assert.equal(s.run('readInput().walk'), true);
  s.run("input.keys.delete('ShiftLeft')");
  assert.equal(s.run('readInput().walk'), false);
  assert.equal(s.sent.some((m) => m.type === 'error'), false);
});

test('arma no chão: modelo deitado na cena e botão PEGAR com o nome', () => {
  const s = loadScene();
  s.App.startRound({ roundId: 2, playerSide: 'attack' });
  s.pump(30);
  const out = s.run(`(() => {
    round.phase = 'live';
    const me = round.agents.find((a) => a.isPlayer);
    me.alive = true;
    const foe = round.agents.find((a) => a.team === 'defense');
    foe.weapon = 'warden'; foe.x = me.x + 0.4; foe.y = me.y;
    killAgent(round, foe, me.id);
    syncDrops(1); updateHud();
    const mesh = dropMeshes.get(round.drops[0].id);
    return { meshes: dropMeshes.size, inScene: !!mesh && mesh.parent === scene, ring: dropRing.visible,
      btn: hud.pickup.style.display, text: hud.pickup.textContent };
  })()`);
  assert.equal(out.meshes, 1);
  assert.equal(out.inScene, true);
  assert.equal(out.ring, true);
  assert.equal(out.btn, 'flex');
  assert.equal(out.text, 'PEGAR ' + 'Hálux'.toUpperCase());
  // PEGAR: a arma some da cena e a do jogador aparece no chão.
  s.run('input.pickup = true'); // o mesmo que a tecla V ou o botão PEGAR
  s.pump(2);
  assert.equal(s.run("round.agents.find((a) => a.isPlayer).weapon"), 'warden');
  assert.equal(s.run('dropMeshes.size'), 1);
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
    // Bots usam habilidades no pump: tira marcação do Pulso Revelador e cegueira.
    for (const a of round.agents) { a.markedUntil = 0; a.blindUntil = 0; }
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
  const parts = s.run('mapGroup.children.length');
  assert.ok(parts > 25, 'mapa com os enfeites: ' + parts);
  s.App.startRound({ roundId: 9, playerSide: 'defense' });
  s.pump(300);
  assert.equal(s.sent.some((m) => m.type === 'error'), false);
});

test('cada mapa tem o seu tema (céu, luz e enfeites) e o Estande volta ao padrão', () => {
  const s = loadScene();
  assert.equal(s.run('[...MapArt.themes].sort().join()'), 'canal,porto,refinaria');
  const look = () => s.run(`({
    bg: scene.background.getHex(), sun: sunLight.color.getHex(), sky: hemiLight.color.getHex(),
    fog: fog.mesh.material.uniforms.uColor.value.getHex(), parts: mapGroup.children.length,
  })`);
  const seen = {};
  ['porto', 'canal', 'refinaria'].forEach((map, i) => {
    s.App.startRound({ roundId: 20 + i, playerSide: 'attack', matchRound: 1, map });
    assert.equal(s.run('world.map.id'), map);
    // Anima bastante: fumaça, chama, patos, barcos e pássaros dão a volta.
    s.run('for (let k = 0; k < 400; k++) mapArt.update(0.05, k * 0.05)');
    s.pump(60);
    seen[map] = look();
    assert.ok(seen[map].parts > 20, map + ': enfeites ' + seen[map].parts);
  });
  const bgs = new Set(Object.values(seen).map((v) => v.bg));
  const suns = new Set(Object.values(seen).map((v) => v.sun));
  assert.equal(bgs.size, 3, 'cada mapa com o seu céu');
  assert.equal(suns.size, 3, 'cada mapa com a sua luz');
  // Depois da Refinaria, o Estande usa o céu e a luz padrão (os do Porto).
  s.App.startTraining({ playerAgent: 'faisca' });
  s.pump(20);
  const training = look();
  assert.equal(training.bg, seen.porto.bg);
  assert.equal(training.sun, seen.porto.sun);
  assert.equal(training.fog, seen.porto.fog);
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
});

test('placar abre, lista os 10 jogadores e zera na partida nova', () => {
  const s = loadScene();
  s.App.startRound({ roundId: 9, playerSide: 'attack', matchRound: 1 });
  s.pump(10);
  s.run(`(() => {
    const killer = round.agents.find((a) => a.isPlayer);
    const victim = round.agents.find((a) => a.team === 'defense');
    victim.hitBy.push(round.agents[1].id);
    killAgent(round, victim, killer.id);
  })()`);
  s.pump(5);
  s.run('setScoreboard(true)');
  const html = s.run("document.getElementById('hud-score').innerHTML");
  assert.equal((html.match(/<tr class=/g) || []).length, 10);
  assert.match(html, /SEU TIME[\s\S]*INIMIGOS/);
  assert.match(html, /<tr class="me">[\s\S]*?<td class="pc">100<\/td><td>1<\/td><td>0<\/td><td>0<\/td>/);
  assert.equal(s.run("document.getElementById('btn-score').attrs['aria-expanded']"), 'true');
  // Round seguinte da mesma partida mantém; partida nova zera.
  s.App.startRound({ roundId: 10, playerSide: 'attack', matchRound: 2 });
  assert.equal(s.run("matchStats['ally:0'].k"), 1);
  s.App.startRound({ roundId: 11, playerSide: 'attack', matchRound: 1 });
  assert.equal(s.run("matchStats['ally:0'].k"), 0);
  assert.equal(s.sent.some((m) => m.type === 'error'), false);
});

test('dedo no joystick quando o round vira continua andando no round seguinte', () => {
  const s = loadScene();
  const touch = (x, y, buttons = 1, id = 7) =>
    `({ pointerType: 'touch', pointerId: ${id}, clientX: ${x}, clientY: ${y}, buttons: ${buttons}, preventDefault() {} })`;
  s.App.startRound({ roundId: 1, playerSide: 'defense', matchRound: 6 });
  s.run(`onPointerDown(${touch(100, 300)})`);
  // Round vira com o dedo ainda na tela: o startRound solta os toques.
  s.App.startRound({ roundId: 2, playerSide: 'attack', matchRound: 7 });
  assert.equal(s.run('input.pointers.size'), 0);
  s.run(`onPointerMove(${touch(102, 300)})`);
  s.run(`onPointerMove(${touch(160, 300)})`);
  assert.equal(s.run('input.pointers.size'), 1);
  const move = s.run('readInput().move');
  assert.ok(Math.hypot(move.x, move.y) > 0.5, 'o joystick deveria voltar a mover');
  // Mouse sem botão apertado não vira toque.
  s.run(`onPointerMove(${touch(10, 10, 0, 8)})`);
  assert.equal(s.run('input.pointers.size'), 1);
});

test('HUD mostra os créditos do jogador e o placar mostra os do seu time', () => {
  const s = loadScene();
  s.App.startRound({ roundId: 1, playerSide: 'attack', matchRound: 1 });
  s.pump(3);
  assert.equal(s.run("document.getElementById('hud-credits').textContent"), 'CRÉDITOS 800');
  s.run("endRound(round, 'attack', 'elimination')");
  s.pump(3);
  s.App.startRound({ roundId: 2, playerSide: 'attack', matchRound: 2 });
  s.pump(3);
  assert.equal(s.run("document.getElementById('hud-credits').textContent"), 'CRÉDITOS 2300  +1500');
  s.run('setScoreboard(true)');
  const html = s.run("document.getElementById('hud-score').innerHTML");
  // Seu time mostra créditos (os bots já gastaram parte na compra); o adversário não.
  assert.equal((html.match(/<td class="cr">\d+<\/td>/g) || []).length, 5);
  assert.match(html, /<tr class="me">[\s\S]*?<td class="cr">2300<\/td>/);
  assert.equal((html.match(/<td class="cr">—<\/td>/g) || []).length, 5);
});

test('loja: abre na fase de compra, compra, vende e fecha quando o round começa', () => {
  const s = loadScene();
  s.run("window.SHOP_ART = { tempest: ['0 0 10 10', '<rect/>'] }");
  s.App.startRound({ roundId: 1, playerSide: 'attack', matchRound: 1 });
  s.pump(2);
  assert.equal(s.run('round.freeze > 19'), true, 'primeiro round tem 20 s de compra');
  assert.equal(s.run('shopOpen'), true);
  assert.equal(s.run("document.getElementById('btn-shop').style.display"), 'flex');
  const html = s.run("document.getElementById('hud-shop').innerHTML");
  assert.equal((html.match(/data-item=/g) || []).length, 15); // 11 armas, 2 coletes, 2 habilidades
  assert.match(html, /CRÉDITOS 800/);
  assert.match(html, /<svg viewBox="0 0 10 10"/);
  s.run("shopBuy('wasp')");
  assert.equal(s.run("matchStats['ally:0'].credits"), 350);
  s.run("shopBuy('wasp')"); // vende
  assert.equal(s.run("round.agents[0].weapon"), 'sparrow');
  assert.equal(s.run("matchStats['ally:0'].credits"), 800);
  s.run("shopBuy('lightarmor')");
  assert.equal(s.run("matchStats['ally:0'].credits"), 300);
  s.pump(2);
  const vitals = s.run("document.getElementById('hud-hp').innerHTML");
  assert.match(vitals, /✚ 100<\/span>/);
  assert.match(vitals, /class="v ar" aria-label="Colete">◈ 50<\/span>/);
  assert.match(vitals, /<b>SPARROW<\/b>/);
  // Rounds seguintes: 15 s de compra; a loja fecha quando o round começa.
  s.App.startRound({ roundId: 2, playerSide: 'attack', matchRound: 2 });
  s.pump(2);
  assert.equal(s.run('Math.round(round.freeze)'), 15);
  s.run('round.freeze = 0.001');
  s.pump(3);
  assert.equal(s.run('shopOpen'), false);
  assert.equal(s.run("document.getElementById('btn-shop').style.display"), 'none');
  assert.equal(s.sent.some((m) => m.type === 'error'), false);
});

test('bonecos seguram a arma comprada e o tiro sai da ponta do cano', () => {
  const s = loadScene();
  s.App.startRound({ roundId: 1, playerSide: 'attack', matchRound: 1 });
  s.pump(2);
  s.run("buyItem(matchStats, round, round.agents[0], 'leviathan')");
  s.run("matchStats['ally:0'].credits = 9000; buyItem(matchStats, round, round.agents[0], 'leviathan')");
  s.pump(2);
  const info = s.run(`(() => {
    const a = round.agents[0];
    const model = agentModels.get(a.team + ':' + a.kind);
    return { id: model.userData.weaponId, two: model.userData.twoHanded };
  })()`);
  assert.deepEqual({ ...info }, { id: 'leviathan', two: true });
  // Tiro do jogador: a linha começa na boca do cano, à frente do corpo.
  const t = s.run(`(() => {
    const a = round.agents[0];
    spawnTracer({ shooterId: a.id, team: a.team, x0: a.x, y0: a.y, x1: a.x + 5, y1: a.y });
    const line = tracers.find((l) => l.userData.life > 0);
    const p = line.geometry.attributes.position;
    return { d: Math.hypot(p.getX(0) - a.x, p.getZ(0) - a.y), h: p.getY(0) };
  })()`);
  assert.ok(t.d > 0.6, 'boca do cano longe do centro do boneco: ' + t.d);
  assert.ok(t.h > 0.1 && t.h < 1.2, 'altura da arma: ' + t.h);
  // Pistola: uma mão só.
  s.run("buyItem(matchStats, round, round.agents[0], 'deadeye')");
  s.pump(2);
  assert.equal(s.run("agentModels.get(round.agents[0].team + ':' + round.agents[0].kind).userData.twoHanded"), false);
  assert.equal(s.sent.some((m) => m.type === 'error'), false);
});

test('campo de força aparece na fase de compra e reage quando a defesa encosta', () => {
  const s = loadScene();
  s.App.startRound({ roundId: 1, playerSide: 'defense', matchRound: 1 });
  s.run('setShop(false)');
  s.run('round.agents.forEach((a) => { if (a.bot) a.bot.think = 1e9; }); const p = round.agents.find((a) => a.isPlayer); p.x = 18.9; p.y = 10.4;');
  s.run("input.keys.add('KeyS'); input.keys.add('KeyA')"); // S+A = para baixo no mapa (rumo ao meio)
  s.pump(30);
  assert.equal(s.run('barrierGroup.visible'), true);
  assert.equal(s.run('barrierSegs.length'), 4);
  assert.ok(s.run('barrierFx.some((f) => f.userData.life > 0) || barrierSegs.some((b) => b.flash > 0)'), 'efeito ao encostar');
  assert.ok(s.run('round.agents.find((a) => a.isPlayer).y') < 11);
  s.run('round.freeze = 0.001');
  s.pump(3);
  assert.equal(s.run('barrierGroup.visible'), false);
  assert.equal(s.sent.some((m) => m.type === 'error'), false);
});

test('troca de lado zera créditos e equipamento; desempate mostra crédito infinito', () => {
  const s = loadScene();
  s.App.startRound({ roundId: 1, playerSide: 'attack', matchRound: 1 });
  s.run(`(() => { const r = matchStats['ally:0']; r.credits = 5000; r.k = 4; })()`);
  s.run("buyItem(matchStats, round, round.agents[0], 'tempest')");
  s.run('keepLoadouts(matchStats, round)');
  s.App.startRound({ roundId: 7, playerSide: 'attack', matchRound: 7 });
  assert.equal(s.run('round.agents[0].weapon'), 'tempest', 'mesma metade: leva a arma');
  s.App.startRound({ roundId: 8, playerSide: 'defense', matchRound: 8 });
  const me = s.run("(() => { const r = matchStats['ally:0']; return [r.credits, r.k, round.agents.find((a) => a.isPlayer).weapon]; })()");
  assert.deepEqual(Array.from(me), [800, 4, 'sparrow']);
  s.App.startRound({ roundId: 15, playerSide: 'attack', matchRound: 15 });
  s.pump(2);
  assert.equal(s.run("document.getElementById('hud-credits').textContent"), 'CRÉDITOS ∞');
  assert.match(s.run("document.getElementById('hud-shop').innerHTML"), /CRÉDITOS ∞/);
  s.run("shopBuy('leviathan')");
  assert.equal(s.run('round.agents[0].weapon'), 'leviathan');
  assert.equal(s.sent.some((m) => m.type === 'error'), false);
});

test('barra de habilidades: mostra o kit, usa pela tecla e desenha zonas e efeitos', () => {
  const s = loadScene();
  s.App.startRound({ roundId: 1, playerSide: 'attack', matchRound: 1, playerAgent: 'nevoa' });
  s.run('round.freeze = 0.001');
  s.pump(3);
  const bar = s.run("document.getElementById('hud-abilities').innerHTML");
  assert.equal((bar.match(/data-slot=/g) || []).length, 4);
  assert.match(bar, /Cortina Gélida/);
  assert.match(bar, /FALTAM 5/);
  assert.equal((bar.match(/<span><\/span>/g) || []).length, 5, '5 bolinhas vazias');
  // Q pela tecla prepara; o clique (tiro) usa: fumaça na cena, sem gastar munição.
  const ammo = s.run('round.agents[0].ammo');
  s.run("input.ability = 'q'");
  s.pump(2);
  assert.equal(s.run('round.agents[0].equipped'), 'q');
  assert.match(s.run("document.getElementById('hud-abilities').innerHTML"), /class="ab on eq"/);
  assert.match(s.run("document.getElementById('hud-center-text').textContent"), /preparada: atire para usar/);
  s.run('input.mouse = { x: 600, y: 200, down: true }');
  s.pump(3);
  s.run('input.mouse.down = false');
  s.pump(1);
  assert.equal(s.run('round.agents[0].ammo'), ammo, 'não gastou munição');
  assert.equal(s.run("round.zones.some((z) => z.ownerId === 0 && z.kind === 'smoke')"), true);
  assert.ok(s.run('zoneMeshes.size') >= 1);
  assert.match(s.run("document.getElementById('hud-abilities').innerHTML"), /PRONTA ×2/, 'Cortina: sobram 2');
  // Ferrolho: canhão aparece; Faísca: clarão cega e a tela fica branca.
  s.run("round.agents[0].kind = 'ferrolho'; round.agents[0].ab.q = 1; useAbility(world, round, round.agents[0], 'q', Math.random)");
  s.pump(2);
  assert.equal(s.run("round.devices.some((d) => d.ownerId === 0 && d.kind === 'turret')"), true);
  assert.ok(s.run('deviceMeshes.size') >= 1);
  s.run('round.agents[0].blindUntil = round.elapsed + 1');
  s.pump(2);
  assert.ok(Number(s.run("document.getElementById('hud-blind').style.opacity")) > 0.5);
  assert.equal(s.sent.some((m) => m.type === 'error'), false);
});

test('Faísca na cena: clone 3D, orbe com raios, raio da mão e barra da ultimate', () => {
  const s = loadScene();
  s.App.startTraining({ playerAgent: 'faisca' });
  s.pump(3);
  const out = s.run(`(() => {
    const me = round.agents.find((a) => a.isPlayer);
    me.angle = 0;
    useAbility(world, round, me, 'q', Math.random);
    me.ab.e = 1; useAbility(world, round, me, 'e', Math.random);
    me.ab.c = 1; useAbility(world, round, me, 'c', Math.random);
    drainEvents(); syncScene(0.016); syncScene(0.016);
    const r = { decoys: decoyModels.size, projs: projMeshes.size, sparks: trailSparks.size, zaps: zaps.length };
    me.ult = 5; useAbility(world, round, me, 'x', Math.random);
    me.beam = true;
    fireBeam(world, round, me, 0.016);
    syncScene(0.016); updateHud();
    const rg = agentModels.get(me.team + ':faisca').userData.weaponRig;
    r.gunHidden = rg.gun.visible === false;
    r.dbg = [me.voltUntil, round.elapsed, me.beam, me.alive, !!rg.gun];
    r.orb = handOrbs.get(me.id) && handOrbs.get(me.id).visible;
    r.bolt = beamBolts.get(me.id) && beamBolts.get(me.id).visible;
    r.bar = hud.ultBar.style.display;
    return r;
  })()`);
  assert.equal(out.decoys, 1);
  assert.equal(out.projs, 1);
  assert.ok(out.sparks >= 2);
  assert.ok(out.zaps >= 1);
  assert.equal(out.gunHidden, true, JSON.stringify(out.dbg));
  assert.equal(out.orb, true);
  assert.equal(out.bolt, true);
  assert.equal(out.bar, 'block');
  // Ultimate acaba: arma volta e a barra some.
  s.run('round.agents.find((a) => a.isPlayer).voltUntil = round.elapsed + 0.01');
  s.pump(3);
  assert.equal(s.run("agentModels.get(round.agents.find((a) => a.isPlayer).team + ':faisca').userData.weaponRig.gun.visible"), true);
  assert.equal(s.run('hud.ultBar.style.display'), 'none');
  assert.equal(s.sent.some((m) => m.type === 'error'), false);
});

test('Névoa na cena: orbe de vórtice, onda, bola de neve, Nevasca e borda de gelo', () => {
  const s = loadScene();
  s.App.startTraining({ playerAgent: 'nevoa' });
  s.pump(3);
  const out = s.run(`(() => {
    const me = round.agents.find((a) => a.isPlayer);
    me.angle = 0;
    me.placeAt = { x: me.x + 4, y: me.y }; useAbility(world, round, me, 'q', Math.random); me.placeAt = null;
    useAbility(world, round, me, 'e', Math.random);
    useAbility(world, round, me, 'c', Math.random);
    me.ult = 5; useAbility(world, round, me, 'x', Math.random);
    drainEvents(); syncScene(0.016); syncScene(0.016);
    me.frostUntil = round.elapsed + 1; updateHud();
    return { zones: zoneMeshes.size, projs: projMeshes.size, frost: hud.frost.style.opacity,
      wave: [...projMeshes.values()].some((m) => !!m.userData.wave),
      bliz: [...zoneMeshes.values()].some((m) => !!m.userData.blizzard) };
  })()`);
  assert.ok(out.zones >= 2);
  assert.equal(out.projs, 2);
  assert.equal(out.wave, true);
  assert.equal(out.bliz, true);
  assert.equal(out.frost, '1');
  s.pump(10);
  assert.equal(s.sent.some((m) => m.type === 'error'), false);
});

test('clone da Impedância: fica inteiro até o fim e só depois se desfaz, sem reaparecer', () => {
  const s = loadScene();
  s.App.startTraining({ playerAgent: 'faisca' });
  s.pump(3);
  const out = s.run(`(() => {
    const me = round.agents.find((a) => a.isPlayer);
    me.angle = 0;
    useAbility(world, round, me, 'e', Math.random);
    const dv = round.devices.find((d) => d.kind === 'decoy');
    const opacity = (m) => { let o = 1; m.traverse((x) => { if (x.material && x.material.opacity < o) o = x.material.opacity; }); return o; };
    syncScene(0.016);
    const m = decoyModels.get(dv.id);
    dv.until = round.elapsed + 0.5; // meio segundo antes do fim
    syncScene(0.016);
    const before = opacity(m);
    // Acabou: começa a se desfazer e a opacidade só cai.
    dv.until = round.elapsed;
    stepRound(world, round, 0.016, {}, Math.random);
    const seq = [];
    for (let i = 0; i < 40; i++) { syncScene(0.016); seq.push(opacity(m)); }
    return { before, seq, left: fading.length };
  })()`);
  assert.ok(out.before > 0.9, 'inteiro antes do fim: ' + out.before);
  for (let i = 1; i < out.seq.length; i++) assert.ok(out.seq[i] <= out.seq[i - 1] + 1e-9, 'nunca volta a aparecer');
  assert.equal(out.left, 0, 'sumiu');
});

test('cego (Relâmpago): esfera preta no rosto de quem está cego, e some depois', () => {
  const s = loadScene();
  s.App.startTraining({ playerAgent: 'faisca' });
  s.pump(3);
  const out = s.run(`(() => {
    const d = round.agents.find((a) => a.dummy);
    d.blindUntil = round.elapsed + 3;
    syncScene(0.016);
    const ball = blindBalls.get(d.id);
    const r = { on: !!ball && ball.visible, y: ball && ball.position.y };
    d.blindUntil = 0;
    syncScene(0.016);
    r.off = !ball.visible;
    return r;
  })()`);
  assert.equal(out.on, true);
  assert.ok(out.y > 0.5 && out.y < 2, 'na altura da cabeça: ' + out.y);
  assert.equal(out.off, true);
});

test('visão de dentro: Cortina deixa o resto preto; Nevasca deixa só 10% (resto branco)', () => {
  const s = loadScene();
  s.App.startTraining({ playerAgent: 'nevoa' });
  s.pump(3);
  const out = s.run(`(() => {
    const me = round.agents.find((a) => a.isPlayer);
    const r = {};
    syncScene(0.016);
    r.off = hud.vision.style.display;
    me.placeAt = { x: me.x, y: me.y }; useAbility(world, round, me, 'q', Math.random); me.placeAt = null;
    syncScene(0.016);
    r.orb = hud.vision.style.display;
    const om = zoneMeshes.get(round.zones.find((z) => z.kind === 'smoke').id);
    r.hollow = !om.userData.shell.visible && om.userData.wall.visible;
    r.dense = om.userData.mat.opacity;
    me.x += 5;
    syncScene(0.016);
    r.outside = om.userData.shell.visible && !om.userData.wall.visible;
    me.x -= 5;
    round.zones = round.zones.filter((z) => z.kind !== 'smoke');
    me.ult = 5; useAbility(world, round, me, 'x', Math.random);
    round.elapsed += 3;
    syncScene(0.016);
    r.storm = hud.vision.style.display;
    const bm = zoneMeshes.get(round.zones.find((z) => z.kind === 'blizzard').id);
    r.stormHollow = bm.userData.blizzard.visible === false;
    r.stormDense = bm.userData.mat.opacity;
    return r;
  })()`);
  assert.equal(out.off, 'none');
  assert.equal(out.orb, 'block');
  assert.equal(out.hollow, true); // de dentro: oca
  assert.equal(out.outside, true); // de fora: casca densa
  assert.ok(out.dense > 0.95);
  assert.equal(out.storm, 'block');
  assert.equal(out.stormHollow, true); // de dentro: oca
  assert.ok(out.stormDense > 0.95);
  assert.equal(s.sent.some((m) => m.type === 'error'), false);
});

test('Arpão na cena: Ressaca com sonar, Hidrocanhão de água, Mergulho com alcance e respingos, clone brilhando', () => {
  const s = loadScene();
  s.App.startRound({ roundId: 2, playerSide: 'attack', playerAgent: 'arpao' });
  s.run('round.freeze = 0.001');
  s.pump(3);
  const out = s.run(`(() => {
    const me = round.agents.find((a) => a.isPlayer);
    const r = {};
    me.ab.q = 1; me.ab.e = 1; me.ab.c = 1; me.ult = 5;
    useAbility(world, round, me, 'q', Math.random);
    useAbility(world, round, me, 'e', Math.random);
    stepRound(world, round, 0.3, {}, Math.random); drainEvents(); syncScene(0.016);
    const tide = round.devices.find((d) => d.kind === 'tide');
    const tm = deviceMeshes.get(tide.id);
    r.arcs = tm.userData.arcs.filter((a) => a.visible).length;
    const w = round.projectiles.find((p) => p.effect === 'hydro');
    r.spray = !!(w && projMeshes.get(w.id) && projMeshes.get(w.id).userData.spray);
    // Mergulho preparado: círculo do alcance em volta.
    me.equipped = 'c';
    syncScene(0.016);
    r.ring = !!diveRing && diveRing.visible;
    me.equipped = null;
    syncScene(0.016);
    r.ringOff = !diveRing.visible;
    me.placeAt = { x: me.x + 2, y: me.y };
    useAbility(world, round, me, 'c', Math.random);
    me.placeAt = null;
    drainEvents(); syncScene(0.016);
    r.splashes = splashes.length;
    // Clone: âncora de água e brilho.
    useAbility(world, round, me, 'x', Math.random);
    syncScene(0.016);
    const model = agentModels.get(me.team + ':' + me.kind);
    r.glow = !!(model && model.userData.cloneGlow && model.userData.cloneGlow.mats.length);
    r.anchor = !!cloneMarker && cloneMarker.visible;
    me.clone.until = round.elapsed;
    stepRound(world, round, 0.05, {}, Math.random); drainEvents(); syncScene(0.016);
    r.glowOff = !model.userData.cloneGlow;
    return r;
  })()`);
  assert.ok(out.arcs >= 1, 'arcos de sonar: ' + out.arcs);
  assert.equal(out.spray, true);
  assert.equal(out.ring, true);
  assert.equal(out.ringOff, true);
  assert.ok(out.splashes >= 2, 'respingos na entrada e na saída');
  assert.equal(out.glow, true);
  assert.equal(out.anchor, true);
  assert.equal(out.glowOff, true);
  s.pump(5);
  assert.equal(s.sent.some((m) => m.type === 'error'), false);
});

test('Ferrolho na cena: parede sobe do chão, mina nova, Pacificador com contagem e paralisia', () => {
  const s = loadScene();
  s.App.startRound({ roundId: 2, playerSide: 'defense', playerAgent: 'ferrolho' });
  s.run('round.freeze = 0.001');
  s.pump(3);
  const out = s.run(`(() => {
    const me = round.agents.find((a) => a.isPlayer);
    me.ab.e = 1; me.ab.c = 1; me.ult = 5;
    // Segurando a ultimate: prévia da área em volta (e no minimap).
    me.equipped = 'x';
    syncScene(0.016); drawMinimap(1e9);
    const preview = !!peacePreview && peacePreview.visible;
    me.equipped = null;
    useAbility(world, round, me, 'e', Math.random);
    useAbility(world, round, me, 'c', Math.random);
    useAbility(world, round, me, 'x', Math.random);
    drainEvents(); syncScene(0.016); drawMinimap(2e9);
    const previewOff = !peacePreview.visible;
    const wall = round.devices.find((d) => d.kind === 'wall');
    const wm = wall && deviceMeshes.get(wall.id);
    const pk = round.devices.find((d) => d.kind === 'peacekeeper');
    const label = peaceLabels.get(pk.id);
    const dome = peaceDomes.get(pk.id);
    const domeOk = !!dome && dome.parent === scene && dome.userData.r === FERROLHO.peaceR;
    // Contagem chega a zero: paralisa quem estiver perto.
    const foe = round.agents.find((a) => a.team !== me.team);
    foe.x = pk.x + 3; foe.y = pk.y; foe.alive = true;
    pk.fireAt = round.elapsed;
    stepRound(world, round, 0.016, {}, Math.random); drainEvents(); syncScene(0.016);
    return { scaleY: wm ? wm.userData.blocks.scale.y : -1, label: label && label.textContent,
      preview, previewOff, domeOk, domeGone: peaceDomes.size === 0,
      detained: foe.detainedUntil > round.elapsed, rings: pacifyRings.length, banner: hud.banner ? hud.banner.textContent : '' };
  })()`);
  assert.ok(out.scaleY >= 0 && out.scaleY < 0.5, 'a parede começa baixa: ' + out.scaleY);
  assert.equal(out.label, '10');
  assert.equal(out.preview, true, 'prévia da área enquanto segura a ultimate');
  assert.equal(out.previewOff, true);
  assert.equal(out.domeOk, true, 'cúpula holográfica durante a contagem');
  assert.equal(out.domeGone, true, 'cúpula some quando dispara');
  assert.equal(out.detained, true);
  assert.equal(out.rings, 1);
  // Jogador paralisado: borda de choque na tela.
  s.run("round.agents.find((a) => a.isPlayer).detainedUntil = round.elapsed + 2; updateHud()");
  assert.equal(s.run('hud.shock.style.opacity'), '1');
  s.pump(5);
  assert.equal(s.sent.some((m) => m.type === 'error'), false);
});

test('Estande de Treino: troca de mapa, bonecos 3D, número de dano e volta para a partida', () => {
  const s = loadScene();
  s.App.startTraining({ playerAgent: 'faisca' });
  s.pump(3);
  assert.equal(s.run('world.training'), true);
  assert.equal(s.run("round.mode"), 'training');
  assert.equal(s.run("[...agentModels.keys()].filter((k) => k.startsWith('dummy:')).length"), 9);
  assert.equal(s.run("document.getElementById('btn-shop').style.display"), 'flex', 'loja a qualquer hora');
  s.run('applyDamage(round, round.agents[0], round.agents[1], 26)');
  s.pump(2);
  assert.equal(s.run('damageTexts.length'), 1);
  assert.equal(s.run('damageTexts[0].el.textContent'), '26');
  s.App.startRound({ roundId: 1, playerSide: 'attack', matchRound: 1 });
  s.pump(2);
  assert.equal(s.run('world.training'), false, 'voltou ao mapa da partida');
  assert.equal(s.sent.some((m) => m.type === 'error'), false);
});

test('mapa sorteado na partida nova e mantido até o fim dela', () => {
  const s = loadScene({ mapQuery: '' });
  s.App.startRound({ roundId: 1, playerSide: 'attack', matchRound: 1, map: 'canal' });
  s.pump(3);
  assert.equal(s.run('world.map.id'), 'canal');
  assert.equal(s.run('world.portals.length'), 1);
  s.App.startRound({ roundId: 2, playerSide: 'attack', matchRound: 2 });
  s.pump(3);
  assert.equal(s.run('world.map.id'), 'canal', 'mesmo mapa no round seguinte');
  s.App.startRound({ roundId: 3, playerSide: 'defense', matchRound: 1, map: 'refinaria' });
  s.pump(3);
  assert.equal(s.run('world.map.id'), 'refinaria');
  assert.match(s.run('hud.objective.textContent'), /A \/ B \/ C/);
  // Sorteio: partidas novas sem mapa pedido caem nos três.
  const seen = new Set();
  for (let i = 0; i < 40; i++) {
    s.App.startRound({ roundId: 10 + i, playerSide: 'attack', matchRound: 1, map: 'inexistente' });
    seen.add(s.run('world.map.id'));
  }
  assert.deepEqual([...seen].sort(), ['canal', 'porto', 'refinaria']);
  s.pump(200);
  assert.equal(s.sent.some((m) => m.type === 'error'), false);
});

test('portal: efeito e som quando alguém passa', () => {
  const log = { played: [], gains: [], muffled: 0 };
  const s = loadScene({ audio: log });
  s.App.startRound({ roundId: 1, playerSide: 'attack', matchRound: 1, map: 'canal' });
  s.run('unlockAudio()');
  const out = s.run(`(() => {
    const [p, q] = world.portals[0];
    const me = round.agents.find((a) => a.isPlayer);
    me.x = q.x + 1.5; me.y = q.y + 0.5;
    round.events.push({ type: 'portal', id: me.id, team: 'attack', x0: p.x + 0.5, y0: p.y + 0.5, x1: q.x + 0.5, y1: q.y + 0.5 });
    const n = log_count();
    drainEvents();
    mapArt.update(0.016, 1);
    return { played: log_count() - n };
  })()`.replace(/log_count\(\)/g, 'audio.voices'));
  assert.equal(out.played, 1);
  assert.ok(log.played.length >= 1);
  assert.equal(s.sent.some((m) => m.type === 'error'), false);
});

test('bomba plantada: bipe acelera, LED acende e o visor não mostra o tempo', () => {
  const log = { played: [], gains: [], muffled: 0 };
  const s = loadScene({ audio: log });
  s.App.startRound({ roundId: 1, playerSide: 'defense', matchRound: 1 });
  s.run('unlockAudio()');
  // 4 s de jogo a partir de `timer` (só a cena anda); conta os bipes tocados.
  const beeps = (timer) => s.run(`(() => {
    const me = round.agents.find((a) => a.isPlayer);
    round.bomb.state = 'planted';
    round.bomb.x = me.x + 1; round.bomb.y = me.y;
    round.bomb.timer = ${timer};
    bombFx.round = null;
    for (let i = 0; i < 240; i++) {
      round.bomb.timer = Math.max(0.01, round.bomb.timer - 1 / 60);
      syncBomb(1 / 60, round.bomb);
    }
    return { visible: bombMesh.visible, text: bombFx.text };
  })()`);
  let n0 = log.played.length;
  const slow = beeps(29);
  slow.n = log.played.length - n0;
  n0 = log.played.length;
  const fast = beeps(5);
  fast.n = log.played.length - n0;
  assert.ok(slow.visible);
  assert.ok(slow.n >= 3 && slow.n <= 6, `perto do início ~1 bipe/s (${slow.n})`);
  assert.ok(fast.n > slow.n * 2, `perto do fim bem mais rápido (${fast.n} vs ${slow.n})`);
  assert.doesNotMatch(fast.text.split('#')[0], /[0-9]/, 'sem contagem no visor');
  assert.doesNotMatch(s.run("document.getElementById('timer').textContent"), /[0-9]/, 'nem no HUD');
  s.run(`round.bomb.state = 'defused'; syncBomb(1 / 60, round.bomb);`);
  assert.match(s.run('bombFx.text'), /- - -/);
  s.pump(5);
  assert.equal(s.sent.some((m) => m.type === 'error'), false);
});

test('setInsets: áreas seguras viram variáveis CSS e payload inválido é ignorado', () => {
  const s = loadScene();
  s.App.setInsets({ top: 24, right: 0, bottom: 12.4, left: 44, bar: 32, extra: 'x' });
  assert.deepEqual(s.rootStyle, {
    '--inset-top': '24px', '--inset-right': '0px', '--inset-bottom': '12px', '--inset-left': '44px', '--inset-bar': '32px',
  });
  s.App.setInsets({ top: 'muito', left: -5, right: 9999, bottom: NaN });
  assert.equal(s.rootStyle['--inset-top'], '24px', 'texto é ignorado');
  assert.equal(s.rootStyle['--inset-left'], '0px', 'negativo vira 0');
  assert.equal(s.rootStyle['--inset-right'], '200px', 'limitado a 200');
  assert.equal(s.rootStyle['--inset-bottom'], '12px', 'NaN é ignorado');
  s.App.setInsets(null);
  s.App.setInsets('x');
  assert.equal(s.sent.some((m) => m.type === 'error'), false);
});

test('loja e placar: toque (click) compra e fecha; arrastar (pointerdown) não', () => {
  const s = loadScene();
  s.App.startRound({ roundId: 1, playerSide: 'attack', matchRound: 1 });
  s.pump(2);
  assert.equal(s.run('shopOpen'), true);
  const credits = () => s.run("matchStats['ally:0'].credits");
  const before = credits();
  s.run(`(() => {
    const item = { dataset: { item: 'lightarmor' } };
    const target = { closest: () => item };
    const shop = document.getElementById('hud-shop');
    shop.fire('pointerdown', { target }); // começo de um arrasto para rolar
    globalThis.__afterDrag = matchStats['ally:0'].credits;
    shop.fire('click', { target });       // toque de verdade
  })()`);
  assert.equal(s.run('__afterDrag'), before, 'pointerdown não compra');
  assert.equal(credits(), before - 500, 'click compra o colete leve');
  // Toque fora do painel fecha a loja.
  s.run("document.getElementById('hud-shop').fire('click', { target: { closest: () => null } })");
  assert.equal(s.run('shopOpen'), false);
  // Placar: abrir, arrastar não fecha, tocar fecha.
  s.run('setScoreboard(true)');
  s.run("document.getElementById('hud-score').fire('pointerdown', {})");
  assert.equal(s.run('scoreOpen'), true);
  s.run("document.getElementById('hud-score').fire('click', {})");
  assert.equal(s.run('scoreOpen'), false);
  assert.equal(s.sent.some((m) => m.type === 'error'), false);
});

test('HUD: ultimate mostra quantos abates faltam e avisa quando fica pronta; loja mostra o mínimo do próximo round', () => {
  const s = loadScene();
  s.App.startRound({ roundId: 1, playerSide: 'attack', matchRound: 1, playerAgent: 'faisca' });
  s.pump(2);
  s.run("round.agents.find((a) => a.isPlayer).ult = 4; hudCache.abBar = null; updateHud()");
  assert.match(s.run("document.getElementById('hud-abilities').innerHTML"), /FALTA 1/);
  s.run("round.agents.find((a) => a.isPlayer).ult = 5; hudCache.abBar = null; updateHud()");
  const bar = s.run("document.getElementById('hud-abilities').innerHTML");
  assert.match(bar, /ab ult on ready/);
  assert.equal(s.run('hud.banner.textContent'), 'ULTIMATE PRONTA!');
  // Loja: créditos agora (800) + derrota (1200).
  s.run('renderShop()');
  assert.match(s.run("document.getElementById('hud-shop').innerHTML"), /PRÓXIMO ROUND: 2000/);
  // Último round da metade: o próximo começa com o valor inicial.
  s.App.startRound({ roundId: 7, playerSide: 'attack', matchRound: 7 });
  s.run('renderShop()');
  assert.match(s.run("document.getElementById('hud-shop').innerHTML"), /PRÓXIMO ROUND: 800/);
  assert.equal(s.sent.some((m) => m.type === 'error'), false);
});

test('fim de partida: placar geral com MVP da partida e MVP da equipe', () => {
  const s = loadScene();
  s.App.startRound({ roundId: 1, playerSide: 'attack', matchRound: 1 });
  s.pump(2);
  s.run(`(() => {
    const rows = Object.values(matchStats);
    rows.forEach((r, i) => { r.score = 100 + i * 10; r.k = i; });
    matchStats['ally:0'].score = 900; // o jogador foi o melhor do time
    matchStats['enemy:2'].score = 700;
  })()`);
  s.App.showMatchSummary({ playerWon: true, playerScore: 8, enemyScore: 5 });
  const html = s.run("document.getElementById('hud-summary').innerHTML");
  assert.equal(s.run("document.getElementById('hud-summary').style.display"), 'flex');
  assert.match(html, /PLACAR FINAL <span>8 : 5<\/span>/);
  assert.match(html, /class="mvp m"><i>MVP DA PARTIDA<\/i>[\s\S]*?<b>Você<\/b>/);
  assert.match(html, /MVP DA EQUIPE/);
  assert.equal((html.match(/<tr class=/g) || []).length, 10, 'os 10 jogadores');
  assert.equal(s.run("matchMvps(matchStats, true).match === matchStats['ally:0']"), true);
  assert.equal(s.run("matchMvps(matchStats, true).team === matchStats['enemy:2']"), true);
  // Partida nova: some.
  s.App.startRound({ roundId: 2, playerSide: 'attack', matchRound: 1 });
  assert.equal(s.run("document.getElementById('hud-summary').style.display"), 'none');
  assert.equal(s.sent.some((m) => m.type === 'error'), false);
});
