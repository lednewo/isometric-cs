'use strict';

// Fumaça da cena (assets/webview/presentation/match/ e main.js): carrega o
// Three.js real, troca só o WebGLRenderer por um stub e simula DOM/rAF.
// Carrega os scripts do index.html na ordem, cada um separado, como o
// navegador. Garante que a ponte (ready, window.App, roundEnded) funciona sem
// abrir o app.
const vm = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');
const { scriptsOf, runScripts } = require('./support/sources');

const THREE_JS = 'vendor/three.min.js';
const SOUNDS_JS = 'data/sounds.js';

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
    listeners: {},
    addEventListener(type, fn) { (window.listeners[type] = window.listeners[type] || []).push(fn); },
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
  const scripts = scriptsOf();
  assert.equal(scripts[0], THREE_JS, 'o Three.js é o primeiro script do index.html');
  runScripts(context, [THREE_JS]);
  assert.ok(context.THREE, 'three.min.js deveria expor THREE global');
  context.THREE.WebGLRenderer = class {
    constructor() { this.domElement = fakeElement(); }
    setPixelRatio() {}
    setSize() {}
    render() {}
  };
  if (options.audio) {
    window.AudioContext = fakeAudioContext(options.audio);
    context.atob = (b) => Buffer.from(b, 'base64').toString('latin1');
  }
  // Sem áudio, o jogo segue mudo (sem sounds.js).
  runScripts(context, scripts.filter((s) => s !== THREE_JS && (options.audio || s !== SOUNDS_JS)));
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

/** Último retrato do HUD mandado ao Flutter (`hudState`). */
const lastHud = (s) => s.sent.filter((m) => m.type === 'hudState').pop()?.state;
/** Últimos estados da loja e do placar mandados ao Flutter. */
const lastState = (s, type) => s.sent.filter((m) => m.type === type).pop()?.state;
/** Eventos do HUD (`hudEvent`) de um tipo, na ordem. */
const hudEvents = (s, kind) => s.sent.filter((m) => m.type === 'hudEvent' && m.event.kind === kind).map((m) => m.event);

test('a cena fica escondida até o primeiro round/treino (o Porto não pisca antes)', () => {
  const s = loadScene();
  assert.equal(s.run('renderer.domElement.style.visibility'), 'hidden');
  s.App.startTraining({ playerAgent: 'faisca' });
  assert.equal(s.run('renderer.domElement.style.visibility'), '');
  const s2 = loadScene();
  s2.App.startRound({ roundId: 1, playerSide: 'attack', map: 'selva' });
  assert.equal(s2.run('renderer.domElement.style.visibility'), '');
});

test('câmera estilo Brawl Stars: de trás olhando para o norte, ajustável em jogo', () => {
  const s = loadScene();
  s.App.startRound({ roundId: 1, playerSide: 'attack', map: 'porto' });
  s.pump(3);
  const cam = JSON.parse(s.run(`JSON.stringify({ p: camera.isPerspectiveCamera === true, x: camera.position.x - cameraTarget.x,
    y: camera.position.y, z: camera.position.z - cameraTarget.z, fov: camera.fov, cam: CAMERA })`));
  assert.equal(cam.p, true, 'perspectiva');
  assert.ok(Math.abs(cam.x) < 1e-6, 'sem giro: a câmera fica bem ao sul do alvo');
  assert.ok(cam.z > 0 && cam.y > cam.z, 'atrás e mais alto que longe (inclinação > 45°)');
  assert.ok(Math.abs(Math.atan2(cam.y, cam.z) * 180 / Math.PI - cam.cam.pitch) < 0.01, 'inclinação = pitch');
  // Joystick para cima anda para o norte (−y do mundo); para a direita, leste.
  const up = s.run('JSON.stringify(screenToWorldVector(0, -1, CAMERA.yaw))');
  assert.deepEqual(JSON.parse(up), { x: 0, y: -1 });
  // Minimapa recebe o giro (0 = norte para cima).
  assert.equal(s.run('minimapStateOf(performance.now() / 1000).yaw'), 0);
  // Ajuste em jogo: volta para a isométrica ortográfica antiga.
  const v = s.App.camera({ yaw: Math.PI / 4, fov: 0 });
  assert.equal(v.fov, 0);
  s.pump(2);
  assert.equal(s.run('camera.isOrthographicCamera === true'), true);
  const iso = JSON.parse(s.run('JSON.stringify(screenToWorldVector(1, 0, CAMERA.yaw))'));
  assert.ok(Math.abs(iso.x - Math.SQRT1_2) < 1e-9 && Math.abs(iso.y + Math.SQRT1_2) < 1e-9);
  s.App.camera({ yaw: 0, fov: 30, pitch: 70, view: 18 });
  s.pump(2);
  assert.equal(s.run('camera.isPerspectiveCamera === true'), true);
  assert.equal(s.run('CAMERA.pitch'), 70);
  // Defesa: câmera virada 180° (ao norte do alvo, olhando para o sul), para
  // o time também olhar "para a frente"; joystick para cima anda para o sul.
  s.App.startRound({ roundId: 2, playerSide: 'defense', map: 'porto' });
  s.pump(3);
  const def = JSON.parse(s.run('JSON.stringify({ yaw: cameraYaw(), z: camera.position.z - cameraTarget.z, mm: minimapStateOf(performance.now() / 1000).yaw })'));
  assert.ok(Math.abs(def.yaw - Math.PI) < 1e-9);
  assert.ok(def.z < 0, 'câmera ao norte do alvo');
  assert.ok(Math.abs(def.mm - 3.14) < 0.01, 'minimapa gira junto');
  const upDef = JSON.parse(s.run('JSON.stringify(screenToWorldVector(0, -1, cameraYaw()))'));
  assert.ok(Math.abs(upDef.x) < 1e-9 && Math.abs(upDef.y - 1) < 1e-9, 'para cima = sul');
  s.App.startRound({ roundId: 3, playerSide: 'attack', map: 'porto' });
  assert.equal(s.run('cameraYaw()'), 0, 'ataque volta a 0°');
});

test('cena inicia, envia ready e expõe window.App', () => {
  const s = loadScene();
  assert.deepEqual(s.sent.map((m) => m.type), ['ready']);
  assert.deepEqual(Object.keys(s.App).sort(), ['buy', 'camera', 'input', 'pause', 'resume', 'setPlayerName', 'startRound', 'startTraining']);
});

test('um round com bots termina com exatamente um roundEnded', () => {
  const s = loadScene();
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

test('minimapa: mapInfo uma vez, depois você no centro, aliados e círculo dos passos', () => {
  const s = loadScene();
  s.App.startRound({ roundId: 2, playerSide: 'attack' });
  s.pump(30);
  const info = s.sent.filter((m) => m.type === 'mapInfo');
  assert.equal(info.length, 1);
  const map = info[0].map;
  assert.equal(map.rows.length, map.height);
  assert.ok(map.rows.every((r) => r.length === map.width));
  assert.ok(map.rows.join('').includes('s'), 'bomb site');
  assert.ok(map.sites.length >= 2 && map.sites.every((x) => typeof x.site === 'string'));
  assert.match(map.rows.join(''), /^[#x.spd ]+$/);
  const lastMini = () => s.sent.filter((m) => m.type === 'minimap').pop().state;
  const me = s.run('(() => { const m = round.agents.find((a) => a.isPlayer); return [m.x, m.y]; })()');
  const quiet = s.run(`(() => {
    const me = round.agents.find((a) => a.isPlayer);
    me.alive = true; me.lastStepAt = null;
    resetMinimap(); publishMinimap(1e9);
    return null;
  })()`);
  assert.equal(quiet, null);
  const st = lastMini();
  assert.deepEqual([st.fx, st.fy], Array.from(me, (v) => Math.round(v * 100) / 100), 'centrado em você');
  assert.deepEqual([st.player.x, st.player.y], [st.fx, st.fy]);
  assert.equal(st.allies.length, 4, 'os 4 aliados vivos');
  assert.equal(st.steps, undefined);
  assert.ok(st.bomb, 'o ataque sempre vê a bomba');
  // Fazendo barulho: aparece o círculo dos passos.
  s.run('round.agents.find((a) => a.isPlayer).lastStepAt = round.elapsed; resetMinimap(); publishMinimap(2e9)');
  assert.ok(lastMini().steps.r > 0);
  // Defesa só vê a bomba depois de plantada.
  s.App.startRound({ roundId: 3, playerSide: 'defense' });
  s.pump(5);
  assert.equal(s.run('minimapStateOf(1e9).bomb'), undefined);
  s.run("round.bomb.state = 'planted'; round.bomb.x = 5; round.bomb.y = 5;");
  assert.deepEqual({ ...s.run('minimapStateOf(1e9).bomb') }, { x: 5, y: 5, defused: false, blink: s.run('minimapStateOf(1e9).bomb.blink') });
  // Partida seguinte com o mesmo mapa manda o mapInfo de novo (o Flutter zera no ready).
  assert.equal(s.sent.filter((m) => m.type === 'mapInfo').length, 2);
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
    syncDrops(1);
    const mesh = dropMeshes.get(round.drops[0].id);
    return { meshes: dropMeshes.size, inScene: !!mesh && mesh.parent === scene, ring: dropRing.visible,
      pickup: hudStateOf().pickupWeapon };
  })()`);
  assert.equal(out.meshes, 1);
  assert.equal(out.inScene, true);
  assert.equal(out.ring, true);
  assert.equal(out.pickup, 'Hálux', 'o Flutter mostra PEGAR com o nome');
  // PEGAR: a arma some da cena; a pistola do jogador fica guardada.
  s.App.input({ button: 'pickup' }); // botão PEGAR do Flutter (ou a tecla V)
  s.pump(2);
  assert.equal(s.run("round.agents.find((a) => a.isPlayer).weapon"), 'warden');
  assert.equal(s.run("round.agents.find((a) => a.isPlayer).spare.weapon"), 'sparrow');
  assert.equal(s.run('dropMeshes.size'), 0);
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
  assert.equal(s.run('agentModels.size'), 16); // 8 campeões × 2 equipes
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
    // Passo fora da visão: só som, sem marca no chão.
    for (const p of soundPings) p.userData.life = 0;
    round.events.push({ type: 'step', id: enemy.id, team: 'defense', x: 28.5, y: 20.5 });
    drainEvents();
    const stepPings = soundPings.filter((p) => p.userData.life > 0).length;
    round.events.push({ type: 'shot', id: enemy.id, team: 'defense', x0: 28.5, y0: 20.5, x1: 23.5, y1: 20.5 });
    drainEvents();
    return {
      stepPings,
      pings: soundPings.filter((p) => p.userData.life > 0).length,
      tracers: tracers.filter((t) => t.userData.life > 0).length - tracersBefore,
    };
  })()`);
  assert.equal(out.stepPings, 0, 'passo: sem marcação');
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
  assert.equal(s.run('[...MapArt.themes].sort().join()'), 'canal,porto,refinaria,selva');
  const look = () => s.run(`({
    bg: scene.background.getHex(), sun: sunLight.color.getHex(), sky: hemiLight.color.getHex(),
    fog: fog.mesh.material.uniforms.uColor.value.getHex(), parts: mapGroup.children.length,
  })`);
  const seen = {};
  ['porto', 'canal', 'refinaria', 'selva'].forEach((map, i) => {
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
  assert.equal(bgs.size, 4, 'cada mapa com o seu céu');
  assert.equal(suns.size, 4, 'cada mapa com a sua luz');
  // Depois da Refinaria, o Estande usa o céu e a luz padrão (os do Porto).
  s.App.startTraining({ playerAgent: 'faisca' });
  s.pump(20);
  const training = look();
  assert.equal(training.bg, seen.porto.bg);
  assert.equal(training.sun, seen.porto.sun);
  assert.equal(training.fog, seen.porto.fog);
  assert.equal(s.sent.some((m) => m.type === 'error'), false);
});

test('chuva da Selva: um chiado só, abafado e baixo', () => {
  const s = loadScene({ audio: { played: [], gains: [], muffled: 0 } });
  const r = s.run(`(() => {
    const a = synthRain(48000);
    let peak = 0; let finite = true; let sq = 0; let jump = 0;
    for (let i = 0; i < a.length; i++) {
      peak = Math.max(peak, Math.abs(a[i])); finite = finite && Number.isFinite(a[i]); sq += a[i] * a[i];
      if (i) jump = Math.max(jump, Math.abs(a[i] - a[i - 1]));
    }
    return { peak, finite, rms: Math.sqrt(sq / a.length), jump, loopGap: Math.abs(a[0] - a[a.length - 1]), vol: AUDIO.rainVolume };
  })()`);
  assert.ok(r.finite);
  assert.ok(Math.abs(r.peak - 0.6) < 1e-6, 'normalizado em 0,6: ' + r.peak);
  assert.ok(r.jump < 0.12, 'sem estalos (agudo cortado): ' + r.jump);
  assert.ok(r.loopGap < 0.1, 'laço sem tranco: ' + r.loopGap);
  assert.ok(r.vol <= 0.05, 'volume baixo: ' + r.vol);
});

test('passos: som por piso, mais alto quanto mais perto', () => {
  const log = { played: [], gains: [], muffled: 0 };
  const s = loadScene({ audio: log });
  const synth = s.run(`(() => {
    const r = {};
    for (const k of ['concrete', 'metal', 'dirt', 'wood', 'water']) {
      const a = synthStep(k, 48000, 1);
      const b = synthStep(k, 48000, 2);
      let peak = 0; let finite = true; let diff = 0;
      for (let i = 0; i < a.length; i++) { peak = Math.max(peak, Math.abs(a[i])); finite = finite && Number.isFinite(a[i]); diff += Math.abs(a[i] - (b[i] || 0)); }
      r[k] = { len: a.length, peak, finite, diff, last: Math.abs(a[a.length - 1]) };
    }
    return r;
  })()`);
  for (const k of ['concrete', 'metal', 'dirt', 'wood', 'water']) {
    const r = synth[k];
    assert.ok(r.finite, k);
    assert.ok(Math.abs(r.peak - (k === 'water' ? 0.8 : 0.9)) < 1e-6, k + ' normalizado: ' + r.peak);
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
  assert.equal(s.run("Object.keys(audio.buffers).filter((k) => k.startsWith('step-')).length"), 20);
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
  const score = lastState(s, 'scoreState');
  assert.equal(score.ally.length + score.enemy.length, 10);
  assert.equal(score.allySide, 'attack');
  const me = score.ally.find((x) => x.isPlayer);
  assert.deepEqual([me.score, me.k, me.d, me.a], [100, 1, 0, 0]);
  assert.equal(score.ally[0], me, 'ordenado por pontos');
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
  assert.equal(lastHud(s).credits, 800);
  assert.equal(lastHud(s).creditsGain, 0);
  s.run("endRound(round, 'attack', 'elimination')");
  s.pump(3);
  s.App.startRound({ roundId: 2, playerSide: 'attack', matchRound: 2 });
  s.pump(3);
  assert.equal(lastHud(s).credits, 2600);
  assert.equal(lastHud(s).creditsGain, 1800, 'na compra mostra quanto entrou');
  const score = lastState(s, 'scoreState');
  // Seu time mostra créditos (os bots já gastaram parte na compra); o adversário não.
  assert.ok(score.ally.every((x) => Number.isInteger(x.credits)));
  assert.equal(score.ally.find((x) => x.isPlayer).credits, 2600);
  assert.ok(score.enemy.every((x) => x.credits === null));
});

test('loja: abre na fase de compra, compra, vende e fecha quando o round começa', () => {
  const s = loadScene();
  s.App.startRound({ roundId: 1, playerSide: 'attack', matchRound: 1 });
  s.pump(2);
  assert.equal(s.run('round.freeze > 19'), true, 'primeiro round tem 20 s de compra');
  assert.deepEqual(hudEvents(s, 'shop').pop(), { kind: 'shop', open: true }, 'abre no Flutter');
  let shop = lastState(s, 'shopState');
  assert.deepEqual(shop.categories.map((c) => c.cat), ['pistols', 'smgs', 'rifles', 'shotguns', 'snipers', 'armor', 'abilities']);
  const items = shop.categories.flatMap((c) => c.items);
  assert.equal(items.length, 15); // 11 armas, 2 coletes, 2 habilidades
  assert.equal(shop.credits, 800);
  assert.deepEqual(items.find((x) => x.id === 'sparrow'), { id: 'sparrow', kind: 'weapon', name: 'Sparrow', price: 0, owned: true, poor: false });
  assert.equal(items.find((x) => x.id === 'leviathan').poor, true);
  assert.equal(items.find((x) => x.id === 'lightarmor').value, 50);
  // Habilidades levam o id para o ícone (assets/images/abilities/<id>.svg).
  const kit = s.run('KITS[round.agents[0].kind]');
  assert.equal(items.find((x) => x.id === 'ab_e').ability, kit.e);
  assert.equal(items.find((x) => x.id === 'ab_c').ability, kit.c);
  s.App.buy({ item: 'wasp' });
  assert.equal(s.run("matchStats['ally:0'].credits"), 350);
  s.App.buy({ item: 'wasp' }); // vende
  assert.equal(s.run("round.agents[0].weapon"), 'sparrow');
  assert.equal(s.run("matchStats['ally:0'].credits"), 800);
  s.App.buy({ item: 'lightarmor' });
  s.App.buy({ item: 42 }); // inválido: ignorado
  s.App.buy(null);
  assert.equal(s.run("matchStats['ally:0'].credits"), 300);
  s.pump(2);
  shop = lastState(s, 'shopState');
  assert.equal(shop.credits, 300);
  assert.equal(shop.categories[5].items[0].owned, true, 'colete leve comprado');
  const vitals = lastHud(s).player;
  assert.equal(vitals.hp, 100);
  assert.equal(vitals.armor, 50);
  assert.equal(vitals.weapon, 'sparrow');
  // Rounds seguintes: 15 s de compra; sem fase de compra, a loja some.
  s.App.startRound({ roundId: 2, playerSide: 'attack', matchRound: 2 });
  s.pump(2);
  assert.equal(s.run('Math.round(round.freeze)'), 15);
  s.run('round.freeze = 0.001');
  s.pump(3);
  assert.equal(lastState(s, 'shopState'), null);
  assert.equal(lastHud(s).canShop, false);
  // Fora da fase de compra, comprar não faz nada.
  const before = s.run("matchStats['ally:0'].credits");
  s.App.buy({ item: 'wasp' });
  assert.equal(s.run("matchStats['ally:0'].credits"), before);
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
  s.App.startRound({ roundId: 1, playerSide: 'defense', matchRound: 1, map: 'porto' });
  s.run('setShop(false)');
  s.run('round.agents.forEach((a) => { if (a.bot) a.bot.think = 1e9; }); const p = round.agents.find((a) => a.isPlayer); p.x = 18.9; p.y = 10.4;');
  s.run("input.keys.add('KeyW')"); // defesa (câmera virada): W = para o sul, rumo ao meio
  s.pump(30);
  assert.equal(s.run('barrierGroup.visible'), true);
  assert.equal(s.run('barrierSegs.length'), s.run('world.map.barrier.length'));
  assert.ok(s.run('barrierFx.some((f) => f.userData.life > 0) || barrierSegs.some((b) => b.flash > 0)'), 'efeito ao encostar');
  assert.ok(s.run('round.agents.find((a) => a.isPlayer).y') < 11);
  s.run('round.freeze = 0.001');
  s.pump(3);
  assert.equal(s.run('barrierGroup.visible'), false);
  assert.equal(s.sent.some((m) => m.type === 'error'), false);
});

test('fase de compra: o ataque também anda, preso pelo campo de força na saída do spawn', () => {
  const s = loadScene();
  s.App.startRound({ roundId: 1, playerSide: 'attack', matchRound: 1, map: 'porto' });
  s.run('setShop(false)');
  s.run('round.agents.forEach((a) => { if (a.bot) a.bot.think = 1e9; }); const p = round.agents.find((a) => a.isPlayer); p.x = 23.5; p.y = 26.5;');
  s.run("input.keys.add('KeyW')"); // ataque: W = para o norte, rumo ao meio
  s.pump(40);
  assert.equal(s.run('round.phase'), 'freeze');
  const y = s.run('round.agents.find((a) => a.isPlayer).y');
  assert.ok(y < 26.4, 'andou na fase de compra: ' + y);
  assert.ok(y >= 25.3, 'parou no campo de força: ' + y);
});

test('troca de lado zera créditos e equipamento; desempate: 5000, compra tudo de novo, a 2 da ultimate', () => {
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
  assert.equal(lastHud(s).infiniteCredits, false);
  assert.equal(lastState(s, 'shopState').credits, 5000);
  assert.equal(s.run('round.agents[0].ult'), 3, 'a 2 abates da ultimate');
  s.App.buy({ item: 'leviathan' });
  assert.equal(s.run('round.agents[0].weapon'), 'leviathan');
  s.pump(2);
  assert.equal(s.run("matchStats['ally:0'].credits"), 300);
  // Próximo round do desempate: tudo de novo (5000, Sparrow, a 2 da ultimate).
  s.run('round.agents[0].ult = 5; keepLoadouts(matchStats, round)');
  s.App.startRound({ roundId: 16, playerSide: 'defense', matchRound: 16 });
  s.pump(2);
  const ot = s.run("(() => { const a = round.agents.find((x) => x.isPlayer); return [matchStats['ally:0'].credits, a.weapon, a.ult]; })()");
  assert.deepEqual(Array.from(ot), [5000, 'sparrow', 3]);
  assert.equal(s.sent.some((m) => m.type === 'error'), false);
});

test('barra de habilidades: mostra o kit, usa pela tecla e desenha zonas e efeitos', () => {
  const s = loadScene();
  s.App.startRound({ roundId: 1, playerSide: 'attack', matchRound: 1, playerAgent: 'nevoa' });
  s.run('round.freeze = 0.001');
  s.pump(3);
  const bar = lastHud(s).abilities;
  assert.deepEqual(bar.slots.map((x) => x.slot), ['q', 'e', 'c', 'x']);
  assert.equal(bar.slots[0].name, 'Cortina Gélida');
  assert.equal(bar.slots[0].charges, 3);
  assert.deepEqual([bar.slots[3].kills, bar.slots[3].needed, bar.slots[3].ready], [0, 5, false]);
  // Q pelo botão do Flutter prepara; o clique (tiro) usa: fumaça na cena, sem gastar munição.
  const ammo = s.run('round.agents[0].ammo');
  s.App.input({ button: 'ability', slot: 'q' });
  s.App.input({ button: 'ability', slot: 'z' }); // slot desconhecido: ignorado
  s.pump(2);
  assert.equal(s.run('round.agents[0].equipped'), 'q');
  assert.equal(lastHud(s).abilities.slots[0].equipped, true);
  assert.equal(lastHud(s).equippedAbility, 'Cortina Gélida');
  s.run('input.mouse = { x: 600, y: 200, down: true }');
  s.pump(3);
  s.run('input.mouse.down = false');
  s.pump(1);
  assert.equal(s.run('round.agents[0].ammo'), ammo, 'não gastou munição');
  assert.equal(s.run("round.zones.some((z) => z.ownerId === 0 && z.kind === 'smoke')"), true);
  assert.ok(s.run('zoneMeshes.size') >= 1);
  s.pump(2);
  assert.equal(lastHud(s).abilities.slots[0].charges, 2, 'Cortina: sobram 2');
  // Ferrolho: canhão aparece; Faísca: clarão cega e a tela fica branca.
  s.run("round.agents[0].kind = 'ferrolho'; round.agents[0].ab.q = 1; useAbility(world, round, round.agents[0], 'q', Math.random)");
  s.pump(2);
  assert.equal(s.run("round.devices.some((d) => d.ownerId === 0 && d.kind === 'turret')"), true);
  assert.ok(s.run('deviceMeshes.size') >= 1);
  s.run('round.agents[0].blindUntil = round.elapsed + 1');
  s.pump(2);
  assert.ok(lastHud(s).effects.blind > 0.5, 'a tela fica branca (camada do Flutter)');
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
    r.bar = hudStateOf().effects.voltage;
    r.ult = hudStateOf().abilities.slots[3];
    return r;
  })()`);
  assert.equal(out.decoys, 1);
  assert.equal(out.projs, 1);
  assert.ok(out.sparks >= 2);
  assert.ok(out.zaps >= 1);
  assert.equal(out.gunHidden, true, JSON.stringify(out.dbg));
  assert.equal(out.orb, true);
  assert.equal(out.bolt, true);
  assert.ok(out.bar > 0.9, 'barra de descarga cheia');
  assert.deepEqual([out.ult.active, out.ult.beam], [true, true]);
  // Ultimate acaba: arma volta e a barra some.
  s.run('round.agents.find((a) => a.isPlayer).voltUntil = round.elapsed + 0.01');
  s.pump(3);
  assert.equal(s.run("agentModels.get(round.agents.find((a) => a.isPlayer).team + ':faisca').userData.weaponRig.gun.visible"), true);
  assert.equal(s.run('hudStateOf().effects.voltage'), 0);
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
    me.frostUntil = round.elapsed + 1;
    return { zones: zoneMeshes.size, projs: projMeshes.size, frost: hudStateOf().effects.frost,
      wave: [...projMeshes.values()].some((m) => !!m.userData.wave),
      bliz: [...zoneMeshes.values()].some((m) => !!m.userData.blizzard) };
  })()`);
  assert.ok(out.zones >= 2);
  assert.equal(out.projs, 2);
  assert.equal(out.wave, true);
  assert.equal(out.bliz, true);
  assert.equal(out.frost, true, 'borda de gelo (camada do Flutter)');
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

test('efeitos de tela (cego, gelo, choque) saem no hudState', () => {
  const s = loadScene();
  s.App.startRound({ roundId: 1, playerSide: 'attack', matchRound: 1 });
  s.pump(3);
  assert.deepEqual({ ...lastHud(s).effects }, { blind: 0, frost: false, shock: false, voltage: 0 });
  s.run('const p = round.agents.find((a) => a.isPlayer); p.frostUntil = round.elapsed + 5; p.detainedUntil = round.elapsed + 5;');
  s.pump(3);
  assert.equal(lastHud(s).effects.frost, true);
  assert.equal(lastHud(s).effects.shock, true);
  s.run('round.agents.find((a) => a.isPlayer).alive = false');
  s.pump(3);
  assert.equal(lastHud(s).effects.frost, false, 'morto: sem efeito');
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
    syncScene(0.016); publishMinimap(1e9);
    const preview = !!peacePreview && peacePreview.visible;
    me.equipped = null;
    useAbility(world, round, me, 'e', Math.random);
    useAbility(world, round, me, 'c', Math.random);
    useAbility(world, round, me, 'x', Math.random);
    drainEvents(); syncScene(0.016); publishMinimap(2e9);
    const previewOff = !peacePreview.visible;
    const wall = round.devices.find((d) => d.kind === 'wall');
    const wm = wall && deviceMeshes.get(wall.id);
    const pk = round.devices.find((d) => d.kind === 'peacekeeper');
    const label = worldLabelsOf().find((l) => l.id === 'p' + pk.id);
    const dome = peaceDomes.get(pk.id);
    const domeOk = !!dome && dome.parent === scene && dome.userData.r === FERROLHO.peaceR;
    // Contagem chega a zero: paralisa quem estiver perto.
    const foe = round.agents.find((a) => a.team !== me.team);
    foe.x = pk.x + 3; foe.y = pk.y; foe.alive = true;
    pk.fireAt = round.elapsed;
    stepRound(world, round, 0.016, {}, Math.random); drainEvents(); syncScene(0.016);
    return { scaleY: wm ? wm.userData.blocks.scale.y : -1, label: label && label.text,
      preview, previewOff, domeOk, domeGone: peaceDomes.size === 0,
      detained: foe.detainedUntil > round.elapsed, rings: pacifyRings.length };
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
  s.run("round.agents.find((a) => a.isPlayer).detainedUntil = round.elapsed + 2");
  assert.equal(s.run('hudStateOf().effects.shock'), true);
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
  assert.equal(lastHud(s).canShop, true, 'loja a qualquer hora');
  assert.ok(lastState(s, 'shopState'));
  s.run('applyDamage(round, round.agents[0], round.agents[1], 26)');
  s.pump(2);
  assert.equal(s.run('damageTexts.length'), 1);
  const labels = () => s.sent.filter((m) => m.type === 'worldLabels').pop().labels;
  const dmg = labels().find((l) => l.kind === 'damage');
  assert.equal(dmg.text, '26');
  assert.equal(dmg.big, false);
  assert.ok(dmg.x > 0 && dmg.x < 1 && dmg.y > 0 && dmg.y < 1, 'posição na tela, em fração');
  assert.ok(dmg.alpha > 0.9);
  // Mais dano no mesmo alvo soma num número só e vira "grande".
  s.run('applyDamage(round, round.agents[0], round.agents[1], 30)');
  s.pump(2);
  const sum = labels().filter((l) => l.kind === 'damage');
  assert.equal(sum.length, 1);
  assert.deepEqual([sum[0].text, sum[0].big], ['56', true]);
  // Passado o tempo, o texto some e o Flutter recebe a lista vazia.
  s.pump(90);
  assert.deepEqual(Array.from(labels()), []);
  s.App.startRound({ roundId: 1, playerSide: 'attack', matchRound: 1 });
  s.pump(2);
  assert.equal(s.run('world.training'), false, 'voltou ao mapa da partida');
  // Na partida, dano não vira número na tela (só no Estande).
  s.run('applyDamage(round, round.agents[0], round.agents[5], 26)');
  s.pump(2);
  assert.equal(s.run('damageTexts.length'), 0);
  assert.equal(labels().some((l) => l.kind === 'damage'), false);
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
  assert.deepEqual(lastHud(s).objective, { kind: 'defense', sites: ['A', 'B', 'C'] });
  assert.deepEqual(hudEvents(s, 'banner').pop(), { kind: 'banner', banner: 'map', map: 'refinaria', ms: 2200 });
  // Sorteio: partidas novas sem mapa pedido caem nos três.
  const seen = new Set();
  for (let i = 0; i < 40; i++) {
    s.App.startRound({ roundId: 10 + i, playerSide: 'attack', matchRound: 1, map: 'inexistente' });
    seen.add(s.run('world.map.id'));
  }
  assert.deepEqual([...seen].sort(), ['canal', 'porto', 'refinaria', 'selva']);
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

test('setPlayerName: o nome vai para o placar; valor inválido é ignorado', () => {
  const s = loadScene();
  s.App.setPlayerName({ name: 'You' });
  s.App.setPlayerName({ name: 42 });
  s.App.setPlayerName({ name: '   ' });
  s.App.setPlayerName(null);
  s.App.startRound({ roundId: 1, playerSide: 'attack', matchRound: 1 });
  s.pump(3);
  assert.equal(lastState(s, 'scoreState').ally.find((r) => r.isPlayer).name, 'You');
  assert.equal(s.sent.some((m) => m.type === 'error'), false);
});

test('teclado: B abre/fecha a loja e Tab segura o placar (no Flutter)', () => {
  const s = loadScene();
  s.App.startRound({ roundId: 1, playerSide: 'attack', matchRound: 1 });
  s.pump(2);
  s.run("window.listeners.keydown.forEach((f) => f({ code: 'KeyB', preventDefault() {} }))");
  assert.deepEqual(hudEvents(s, 'shop').pop(), { kind: 'shop', open: 'toggle' });
  s.run("window.listeners.keydown.forEach((f) => f({ code: 'Tab', preventDefault() {} }))");
  assert.deepEqual(hudEvents(s, 'scoreboard').pop(), { kind: 'scoreboard', open: true });
  s.run("window.listeners.keyup.forEach((f) => f({ code: 'Tab' }))");
  assert.deepEqual(hudEvents(s, 'scoreboard').pop(), { kind: 'scoreboard', open: false });
});

test('HUD: ultimate mostra quantos abates faltam e avisa quando fica pronta; loja mostra o mínimo do próximo round', () => {
  const s = loadScene();
  s.App.startRound({ roundId: 1, playerSide: 'attack', matchRound: 1, playerAgent: 'faisca' });
  s.pump(2);
  s.run("round.agents.find((a) => a.isPlayer).ult = 4; updateHud()");
  assert.deepEqual(Array.from(s.run('(() => { const x = hudStateOf().abilities.slots[3]; return [x.kills, x.ready]; })()')), [4, false]);
  s.run("round.agents.find((a) => a.isPlayer).ult = 5; updateHud()");
  assert.equal(s.run('hudStateOf().abilities.slots[3].ready'), true);
  assert.equal(hudEvents(s, 'banner').pop().banner, 'ultReady');
  // Loja: créditos agora (800) + derrota (1440).
  assert.equal(s.run('shopStateOf().nextMinimum'), 2240);
  // Último round da metade: o próximo começa com o valor inicial.
  s.App.startRound({ roundId: 7, playerSide: 'attack', matchRound: 7 });
  assert.equal(s.run('shopStateOf().nextMinimum'), 800);
  assert.equal(s.sent.some((m) => m.type === 'error'), false);
});

test('fim de partida: o scoreState já traz cada time ordenado por pontos (o Flutter monta o placar e os MVPs)', () => {
  const s = loadScene();
  s.App.startRound({ roundId: 1, playerSide: 'attack', matchRound: 1 });
  s.pump(2);
  s.run(`(() => {
    const rows = Object.values(matchStats);
    rows.forEach((r, i) => { r.score = 100 + i * 10; r.k = i; });
    matchStats['ally:0'].score = 900; // o jogador foi o melhor do time
    matchStats['enemy:2'].score = 700;
  })()`);
  s.pump(6);
  const score = s.sent.filter((m) => m.type === 'scoreState').pop().state;
  assert.equal(score.ally[0].name, 'Você');
  assert.equal(score.ally[0].score, 900);
  assert.equal(score.enemy[0].score, 700);
  assert.equal(score.ally.length + score.enemy.length, 10, 'os 10 jogadores');
  // O comando antigo não existe mais.
  assert.equal(s.App.showMatchSummary, undefined);
  assert.equal(s.sent.some((m) => m.type === 'error'), false);
});

// ── hudState (o HUD vai para o Flutter; docs/plan/hud-no-flutter.md) ──
test('hudState: retrato do HUD sai pela ponte, só quando muda e no máximo ~15/s', () => {
  const s = loadScene();
  s.App.startRound({ roundId: 3, playerSide: 'attack', matchRound: 1 });
  s.pump(40); // 40 quadros de 50 ms = 2 s
  const states = s.sent.filter((m) => m.type === 'hudState');
  assert.ok(states.length >= 2, 'manda retratos enquanto o cronômetro corre');
  assert.ok(states.length <= 21, `no máximo um a cada 66 ms (veio ${states.length})`);
  for (let i = 1; i < states.length; i++) {
    assert.notDeepEqual(states[i].state, states[i - 1].state, 'só manda quando muda');
  }
  const h = states[0].state;
  assert.equal(h.mode, 'match');
  assert.equal(h.phase, 'freeze');
  assert.equal(h.playerSide, 'attack');
  assert.equal(h.aliveAttack, 5);
  assert.equal(h.aliveDefense, 5);
  assert.ok(Number.isInteger(h.timer) && h.timer > 0);
  assert.equal(h.objective.kind, 'bombPickup', 'a bomba começa no chão');
  assert.equal(h.player.alive, true);
  assert.equal(h.player.hp, 100);
  assert.equal(h.canShop, true);
  assert.ok(Number.isInteger(h.credits));
  assert.deepEqual(Object.keys(h.effects).sort(), ['blind', 'frost', 'shock', 'voltage']);
});

test('hudState: treino e defesa', () => {
  const s = loadScene();
  s.App.startTraining({ playerAgent: 'nevoa' });
  s.pump(3);
  let h = s.sent.filter((m) => m.type === 'hudState').pop().state;
  assert.equal(h.mode, 'training');
  assert.equal(h.objective.kind, 'training');
  assert.equal(h.player.agent, 'nevoa');
  s.App.startRound({ roundId: 9, playerSide: 'defense' });
  s.pump(3);
  h = s.sent.filter((m) => m.type === 'hudState').pop().state;
  assert.equal(h.objective.kind, 'defense');
  assert.deepEqual(h.objective.sites, ['A', 'B']);
});

test('hudEvent: feed de abates, faixas e limpeza no round novo (só dados)', () => {
  const s = loadScene();
  s.App.startRound({ roundId: 1, playerSide: 'defense', matchRound: 1 });
  assert.deepEqual(hudEvents(s, 'clear').length, 1, 'round novo limpa feed e faixa');
  s.pump(6000);
  const kills = hudEvents(s, 'kill');
  assert.ok(kills.length > 0);
  for (const k of kills) {
    assert.ok(['attack', 'defense'].includes(k.victim.team));
    assert.equal(typeof k.victim.name, 'string');
    if (k.killer) assert.ok(['attack', 'defense'].includes(k.killer.team));
  }
  for (const b of hudEvents(s, 'banner')) {
    assert.ok(['map', 'pacified', 'bombPlanted', 'ultReady'].includes(b.banner), b.banner);
    assert.ok(b.ms > 0);
  }
});

test('input: botões do Flutter seguram a ação, recarregam, soltam a bomba e ligam o andar', () => {
  const s = loadScene();
  s.App.startRound({ roundId: 1, playerSide: 'attack', matchRound: 1 });
  s.pump(2);
  s.App.input({ button: 'walk', on: true });
  assert.equal(s.run('input.walkToggle'), true);
  s.pump(3);
  assert.equal(lastHud(s).walking, true);
  s.App.input({ button: 'walk', on: 'sim' }); // tipo errado: ignorado
  assert.equal(s.run('input.walkToggle'), true);
  s.App.input({ button: 'walk', on: false });
  s.App.input({ button: 'action', down: true });
  assert.equal(s.run('input.action'), true);
  s.App.input({ button: 'action', down: false });
  assert.equal(s.run('input.action'), false);
  s.App.input({ button: 'reload' });
  assert.equal(s.run('input.reload'), true);
  s.pump(1);
  assert.equal(s.run('input.reload'), false, 'toque vale um quadro');
  s.App.input({ button: 'fly' });
  s.App.input(null);
  s.App.input('reload');
  // Com a bomba: SOLTAR pelo botão do Flutter.
  s.run(`(() => { round.phase = 'live'; const me = round.agents.find((a) => a.isPlayer);
    for (const a of round.agents) a.hasBomb = false; me.hasBomb = true;
    Object.assign(round.bomb, { state: 'carried', carrierId: me.id, fresh: false }); })()`);
  s.pump(2);
  assert.equal(lastHud(s).canDropBomb, true);
  s.App.input({ button: 'drop' });
  s.pump(2);
  // Soltou (um bot em cima pode pegar na hora; o jogador não pega de volta).
  assert.equal(s.run('round.agents.find((a) => a.isPlayer).hasBomb'), false);
  assert.notEqual(s.run('round.bomb.carrierId'), 0);
  // Pausado: os botões não fazem nada.
  s.App.pause();
  s.App.input({ button: 'action', down: true });
  assert.equal(s.run('input.action'), false);
  assert.equal(s.sent.some((m) => m.type === 'error'), false);
});

test('inventário na cena: TROCAR e FACA pelos botões do Flutter; faca na mão do boneco; arma no totem girando', () => {
  const s = loadScene();
  s.App.startRound({ roundId: 2, playerSide: 'attack', playerAgent: 'ferrolho' });
  s.pump(30);
  s.run(`(() => {
    round.phase = 'live';
    const me = round.agents.find((a) => a.isPlayer);
    equipGun(me, { weapon: 'warden', ammo: 30, reserve: 60 });
  })()`);
  assert.equal(s.run('hudStateOf().player.spareWeapon'), 'Sparrow');
  s.App.input({ button: 'swap' });
  s.pump(2);
  assert.equal(s.run("round.agents.find((a) => a.isPlayer).weapon"), 'sparrow');
  s.App.input({ button: 'knife' });
  s.pump(2);
  assert.equal(s.run('hudStateOf().player.weapon'), 'knife');
  assert.equal(s.run('hudStateOf().player.knife'), true);
  assert.equal(s.run("agentModels.get(round.agents.find((a) => a.isPlayer).team + ':ferrolho').userData.weaponId"), 'knife');
  // Arma no chão: totem com a arma girando.
  const spin = s.run(`(() => {
    const me = round.agents.find((a) => a.isPlayer);
    placeDrop(round, { weapon: 'tempest', ammo: 5, reserve: 5 }, me.x + 3, me.y, 99);
    syncDrops(1);
    const m = [...dropMeshes.values()][0];
    const a = m.userData.spin.rotation.y;
    syncDrops(2);
    return [a, m.userData.spin.rotation.y, m.userData.spin.children[0].userData.kind];
  })()`);
  assert.notEqual(spin[0], spin[1], 'gira');
  assert.equal(spin[2], 'floatingGun');
  assert.equal(s.sent.some((m) => m.type === 'error'), false);
});

test('ícones: cada habilidade de cada campeão e cada arma da loja têm SVG', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const s = loadScene();
  const root = path.join(__dirname, '..', '..', 'assets', 'images');
  // Vagas sem habilidade (o Xereta só tem a ultimate por enquanto) ficam de fora.
  const abilities = s.run('Object.values(KITS).flatMap((k) => Object.values(k)).filter(Boolean)');
  assert.equal(abilities.length, 29);
  for (const id of abilities) assert.ok(fs.existsSync(path.join(root, 'abilities', `${id}.svg`)), id);
  for (const id of s.run('Object.keys(WEAPONS)')) {
    if (id === 'knife') continue;
    assert.ok(fs.existsSync(path.join(root, 'weapons', `${id}.svg`)), id);
  }
});

test('Vex na cena: drone (câmera segue, visão do time), pássaro, ursa com garras e Ursa Maior', () => {
  const s = loadScene();
  s.App.startRound({ roundId: 1, playerSide: 'attack', matchRound: 1, playerAgent: 'vex', map: 'porto' });
  s.run('round.freeze = 0.001');
  s.pump(3);
  const bar = lastHud(s).abilities;
  assert.deepEqual(bar.slots.map((x) => x.name), ['Drone Libélula', 'Pássaro Inibidor', 'Ursa Menor', 'Ursa Maior']);
  // Drone: Q usa na hora; o Vex fica parado e o movimento vai para o drone.
  s.run('round.agents[0].ab.q = 1');
  s.App.input({ button: 'ability', slot: 'q' });
  s.pump(2);
  assert.equal(s.run("round.devices.some((d) => d.kind === 'dragonfly' && d.ownerId === 0)"), true);
  s.run("const d = round.devices.find((x) => x.kind === 'dragonfly' && x.ownerId === 0); d.until = round.elapsed + 30; globalThis.__d0 = { x: d.x, y: d.y }; input.keys.add('KeyD'); input.keys.add('KeyW')");
  s.pump(20);
  s.run("input.keys.delete('KeyD'); input.keys.delete('KeyW')");
  assert.equal(s.run('round.agents[0].moving'), false, 'o Vex fica parado controlando');
  assert.ok(s.run("(() => { const d = round.devices.find((x) => x.kind === 'dragonfly' && x.ownerId === 0); return Math.hypot(d.x - __d0.x, d.y - __d0.y); })()") > 0.5, 'o drone andou');
  assert.ok(s.run("(() => { const d = round.devices.find((x) => x.kind === 'dragonfly' && x.ownerId === 0); return Math.hypot(cameraTarget.x - d.x, cameraTarget.z - d.y); })()") < 1.5, 'a câmera segue o drone');
  // Tocar de novo cancela; a assinatura volta em 30 s.
  s.App.input({ button: 'ability', slot: 'q' });
  s.pump(2);
  assert.equal(s.run("round.devices.some((d) => d.kind === 'dragonfly' && d.ownerId === 0)"), false);
  assert.ok(s.run('round.agents[0].ab.qCd') > 28);
  // Pássaro, ursa e Ursa Maior pela simulação: a cena desenha sem erro.
  s.run("const v = round.agents[0]; v.ab.e = 1; v.ab.c = 1; v.ult = 5; useAbility(world, round, v, 'e', () => 0.5); useAbility(world, round, v, 'c', () => 0.5)");
  s.pump(4);
  assert.ok(s.run("round.projectiles.some((p) => p.kind === 'bird')"));
  s.run("recastAbility(world, round, round.agents[0], 'e')");
  s.App.input({ button: 'ability', slot: 'x' });
  s.pump(6);
  assert.equal(s.run('!!round.agents[0].bigBear'), true);
  assert.ok(s.run('round.agents[0].armor') >= 480);
  assert.equal(lastHud(s).abilities.slots[3].active, true);
  assert.equal(s.run("agentModels.get('attack:vex').userData.ult"), true, 'tentáculos erguem o Vex');
  assert.ok(s.run('vexAuras.size') >= 1, 'aura do urso');
  // A ursa chega no inimigo e arranha (evento claw anima as garras).
  // Inimigo parado colado na ursa (bots congelados: sem sorte no resultado).
  s.run("(() => { for (const a of round.agents) if (a.bot) a.bot.think = 1e9; const b = round.devices.find((d) => d.kind === 'bear' && d.ownerId === 0); const e = round.agents.find((a) => a.team === 'defense' && a.alive); e.x = b.x + 0.6; e.y = b.y; e.hp = 100; })()");
  s.pump(10);
  assert.ok(s.run("round.devices.some((d) => d.kind === 'bear' && d.ownerId === 0 && d.clawAt > 0)"));
  // Silenciado: a barra mostra a contagem.
  s.run('round.agents[0].silencedUntil = round.elapsed + 9.5');
  s.pump(2);
  assert.equal(lastHud(s).abilities.silenced, true);
  assert.equal(lastHud(s).abilities.silencedLeft, 10);
  s.App.input({ button: 'ability', slot: 'x' });
  s.pump(2);
  assert.equal(s.run('!!round.agents[0].bigBear'), false, 'desligar a Ursa Maior funciona mesmo silenciado');
  assert.ok(s.run('round.agents[0].armor') < 800, 'o colete extra vai embora');
  assert.equal(s.sent.some((m) => m.type === 'error'), false);
});

test('Rebites na cena: túnel com teto, abalo com rachaduras, prisão de rocha e Sumidouro de lava com o mapa aberto', () => {
  const s = loadScene();
  s.App.startRound({ roundId: 1, playerSide: 'attack', matchRound: 1, playerAgent: 'rebites', map: 'porto' });
  s.run('round.freeze = 0.001');
  s.pump(3);
  assert.deepEqual(lastHud(s).abilities.slots.map((x) => x.name), ['Buraco de Minhoca', 'Martelete', 'Prisão Infernal', 'Sumidouro']);
  assert.ok(s.run("agentModels.has('attack:rebites')"), 'modelo 3D do Rebites');
  s.run("{ const r = round.agents[0]; r.x = 18.5; r.y = 15.5; r.angle = 0; r.ab.q = 1; r.ab.e = 1; r.ab.c = 1; r.ult = 5;"
    + " for (const a of round.agents) if (a.bot) { a.bot.think = 1e9; a.bot.path = null; } }");
  s.App.input({ button: 'ability', slot: 'q' });
  s.pump(3);
  assert.equal(s.run("round.zones.some((z) => z.kind === 'tunnel')"), false, 'o primeiro toque só equipa');
  assert.equal(s.run('round.agents[0].equipped'), 'q');
  s.App.input({ button: 'ability', slot: 'q' });
  s.pump(3);
  assert.equal(s.run('round.agents[0].equipped'), null, 'o segundo toque desequipa');
  assert.equal(s.run("round.zones.some((z) => z.kind === 'tunnel')"), false, 'e não cava');
  s.App.input({ button: 'ability', slot: 'q' });
  s.pump(2);
  // Mouse à direita do jogador, na mesma altura da tela: mira para leste (corredor livre).
  s.run('(() => { const r = container.getBoundingClientRect(); const p = worldToScreen(round.agents[0].x + 4, 0, round.agents[0].y); input.mouse = { x: r.left + p.x * r.width, y: r.top + p.y * r.height, down: true }; })()');
  s.pump(2);
  s.run('input.mouse.down = false');
  s.pump(2);
  assert.equal(s.run("round.zones.some((z) => z.kind === 'tunnel')"), true, 'equipado, o tiro cava');
  assert.equal(s.run('round.agents[0].equipped'), null);
  assert.equal(s.run("[...zoneMeshes.values()].some((m) => m.userData.rebites === 'tunnel')"), true, 'malha do túnel');
  // Martelete e Prisão Infernal pela simulação: a cena desenha sem erro.
  s.run("useAbility(world, round, round.agents[0], 'e', Math.random); useAbility(world, round, round.agents[0], 'c', Math.random)");
  s.pump(6);
  assert.ok(s.run('rebCracks.length') > 0, 'rachaduras da pisada');
  // Prende um inimigo no caixão e desenha.
  s.run("(() => { const e = round.agents.find((a) => a.team === 'defense' && a.alive); e.x = 20.5; e.y = 15.5;"
    + " encase(world, round, { team: 'attack', ownerId: 0, bounced: false }, e, 5); })()");
  s.pump(4);
  assert.equal(s.run("[...deviceMeshes.values()].some((m) => m.userData.wrap)"), true, 'caixão na cena');
  // Abalado: a tela do jogador balança (náusea).
  s.run('round.agents[0].quakeUntil = round.elapsed + 2');
  s.pump(2);
  s.run('round.agents[0].quakeUntil = 0');
  s.pump(2);
  // Sumidouro: X abre o mapa, o toque escolhe, X solta.
  s.App.input({ button: 'ability', slot: 'x' });
  s.pump(2);
  assert.ok(s.run('round.agents[0].sinkAim'), 'mirando');
  s.pump(20);
  assert.ok(s.run('rebZoom') < 0.6, 'câmera abre o mapa');
  s.run('input.tapPoint = { x: 30.5, y: 15.5 }');
  s.pump(2);
  assert.equal(s.run('JSON.stringify(round.agents[0].sinkAim)'), JSON.stringify({ x: 30.5, y: 15.5 }));
  s.App.input({ button: 'ability', slot: 'x' });
  s.pump(3);
  assert.equal(s.run("round.zones.some((z) => z.kind === 'sinkhole')"), true);
  assert.equal(s.run("[...zoneMeshes.values()].some((m) => m.userData.rebites === 'sinkhole')"), true, 'malha do Sumidouro');
  // Quem fica preso na lava afunda até a cintura.
  s.run("{ const e = round.agents.find((a) => a.team === 'defense' && a.alive); e.x = 22.5; e.y = 15.5; e.rootedUntil = round.elapsed + 5; globalThis._sunk = e; }");
  s.pump(20);
  assert.ok(s.run("agentModels.get(_sunk.team + ':' + _sunk.kind).userData.sinkY") < -0.3, 'afundado na lava');
  s.pump(40);
  assert.ok(s.run('rebZoom') > 0.95, 'câmera volta');
  assert.equal(s.sent.some((m) => m.type === 'error'), false);
});

test('Drone Libélula no mouse: a mira sai do drone (não do Vex) e não gira quando o drone anda', () => {
  const s = loadScene();
  s.App.startRound({ roundId: 1, playerSide: 'attack', matchRound: 1, playerAgent: 'vex' });
  s.run('round.freeze = 0.001');
  s.pump(3);
  s.run('{ const v = round.agents[0]; v.ab.q = 1; for (const a of round.agents) if (a.bot) { a.bot.think = 1e9; a.bot.path = null; } }');
  s.App.input({ button: 'ability', slot: 'q' });
  s.pump(20);
  // Mouse em cima de um ponto 3 m a leste do drone.
  const aimErr = () => s.run(`(() => {
    const d = droneOf(round, round.agents[0]);
    const p = new THREE.Vector3(d.x + 3, 0, d.y).project(camera);
    const r = container.getBoundingClientRect();
    input.mouse = { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height, down: false };
    return d;
  })()`) && (s.pump(2), s.run('Math.abs(angleDiff(droneOf(round, round.agents[0]).angle, 0))'));
  assert.ok(aimErr() < 0.15, 'olha para o mouse');
  s.run("input.keys.add('KeyS')");
  s.pump(15);
  s.run("input.keys.delete('KeyS')");
  assert.ok(aimErr() < 0.15, 'continua olhando para o mouse depois de andar');
  assert.equal(s.sent.some((m) => m.type === 'error'), false);
});

test('morto: assiste um aliado vivo, vê a vida, a munição e as habilidades dele e troca no PRÓXIMO', () => {
  const s = loadScene();
  s.App.startRound({ roundId: 2, playerSide: 'attack' });
  s.pump(3);
  s.run("round.phase = 'live'; const me = round.agents.find((a) => a.isPlayer); me.alive = false; me.hp = 0;");
  s.run('resetHudState()');
  s.pump(3);
  let hud = s.run('hudStateOf()');
  assert.equal(hud.player.alive, false);
  assert.ok(hud.viewed && hud.viewed.alive, 'aliado assistido no HUD');
  assert.equal(hud.canSpectateNext, true, 'há mais de um aliado vivo');
  assert.equal(hud.abilities.slots.length, 4, 'habilidades do aliado');
  const first = s.run('focusAgent().id');
  assert.equal(s.run('focusAgent().team'), 'attack');
  s.App.input({ button: 'spectate' });
  const second = s.run('focusAgent().id');
  assert.notEqual(second, first, 'PRÓXIMO troca de aliado');
  hud = s.run('hudStateOf()');
  assert.equal(hud.spectating, s.run('focusAgent().name'));
  assert.equal(hud.viewed.hp, s.run('Math.ceil(focusAgent().hp)'));
  // Aliado assistido morreu: passa para outro vivo sozinho.
  s.run('focusAgent().alive = false');
  assert.equal(s.run('focusAgent().alive'), true);
  // Vivo: sem aliado assistido.
  s.run('round.agents.find((a) => a.isPlayer).alive = true');
  hud = s.run('hudStateOf()');
  assert.equal(hud.viewed, null);
  assert.equal(hud.canSpectateNext, false);
});

test('todos os agentes com a mesma altura (pescoço na mesma linha)', () => {
  const s = loadScene();
  const ys = s.run(`['faisca', 'aurora', 'nevoa', 'ferrolho', 'arpao', 'vex', 'rebites'].map((k) => {
    const m = AgentModels[k]();
    m.updateMatrixWorld(true);
    let head = null;
    m.traverse((o) => { if (!head && o.userData.isHead) head = o; });
    const p = new THREE.Vector3();
    head.getWorldPosition(p);
    return p.y;
  })`);
  for (const y of ys) assert.ok(Math.abs(y - 0.75) < 1e-6, 'pescoço em ' + y);
});

test('Xereta na cena: só a ultimate na barra, sem habilidade na loja e fantasma no Passo Fantasma', () => {
  const s = loadScene();
  s.App.startRound({ roundId: 1, playerSide: 'attack', matchRound: 1, playerAgent: 'xereta', map: 'porto' });
  s.pump(2);
  const shop = s.run('shopStateOf()');
  assert.equal(shop.categories.some((c) => c.cat === 'abilities'), false, 'nada de habilidade para comprar');
  s.run('round.freeze = 0.001');
  s.pump(3);
  assert.deepEqual(Array.from(lastHud(s).abilities.slots.map((x) => x.slot)), ['x']);
  s.run('round.agents[0].ult = CONFIG.ultKills');
  s.App.input({ button: 'ability', slot: 'x' });
  s.pump(3);
  assert.equal(s.run('phased(round, round.agents[0])'), true);
  const x = lastHud(s).abilities.slots[0];
  assert.equal(x.active, true);
  assert.ok(x.cooldown > 0 && x.cooldown <= 12);
  assert.equal(s.run("agentModels.get('attack:xereta').userData.phased"), true, 'o jogador se vê como fantasma');
  assert.equal(s.sent.some((m) => m.type === 'error'), false);
});
