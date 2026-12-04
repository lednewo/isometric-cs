'use strict';
// Bomba na cena: modelo, bipe e explosão. Ordem de carga: index.html.

// ── Bomba (cena) ───────────────────────────────────────────────────
// Modelo low-poly: estojo de metal com duas cargas presas por fitas, um
// módulo de controle com visor (contagem em dígitos), teclado, fios
// coloridos e uma antena com LED. Plantada, o LED acende a cada bipe (que
// fica mais rápido com o tempo, `bombBeepInterval`), com brilho no chão e
// uma onda curta. No chão (solta), brilho âmbar fraco; desarmada, verde.
// O grupo gira 45° para ficar de frente para a câmera isométrica.
const bombFx = { round: null, next: 0, flash: 0, wave: 0, text: null };

function bombDisplayTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const tex = new THREE.CanvasTexture(c);
  tex.userData = { canvas: c, ctx: c.getContext('2d') };
  return tex;
}

function drawBombDisplay(tex, text, color) {
  const g = tex.userData.ctx;
  if (!g) return;
  g.fillStyle = '#0a0d0b';
  g.fillRect(0, 0, 128, 64);
  g.strokeStyle = '#3a4048';
  g.lineWidth = 4;
  g.strokeRect(2, 2, 124, 60);
  g.font = 'bold 40px monospace';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.shadowColor = color;
  g.shadowBlur = 10;
  g.fillStyle = color;
  g.fillText(text, 64, 34);
  g.shadowBlur = 0;
  tex.needsUpdate = true;
}

function bombGlowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function buildBombModel() {
  const group = new THREE.Group();
  const model = new THREE.Group();
  model.rotation.y = Math.PI / 4;
  group.add(model);
  const lam = (color) => new THREE.MeshLambertMaterial({ color });
  const add = (geo, mat, x, y, z, parent = model) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  // Estojo.
  add(new THREE.BoxGeometry(0.5, 0.05, 0.34), lam(0x2a2e35), 0, 0.025, 0);
  add(new THREE.BoxGeometry(0.46, 0.012, 0.3), lam(0x4a5058), 0, 0.056, 0);
  // Duas cargas deitadas, presas por duas fitas escuras.
  const chargeGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.44, 14);
  chargeGeo.rotateZ(Math.PI / 2);
  const chargeMat = lam(0xc27a3c);
  add(chargeGeo, chargeMat, 0, 0.13, -0.08);
  add(chargeGeo, chargeMat, 0, 0.13, 0.08);
  const capGeo = new THREE.CylinderGeometry(0.072, 0.072, 0.03, 14);
  capGeo.rotateZ(Math.PI / 2);
  const capMat = lam(0x5b6068);
  for (const x of [-0.225, 0.225]) for (const z of [-0.08, 0.08]) add(capGeo, capMat, x, 0.13, z);
  const bandMat = lam(0x17191d);
  for (const x of [-0.15, 0.15]) add(new THREE.BoxGeometry(0.045, 0.15, 0.32), bandMat, x, 0.13, 0);
  // Módulo de controle em cima: visor na frente, teclado atrás.
  add(new THREE.BoxGeometry(0.22, 0.07, 0.19), lam(0x353a42), 0, 0.235, 0);
  add(new THREE.BoxGeometry(0.2, 0.012, 0.17), lam(0x23272d), 0, 0.274, 0);
  const display = bombDisplayTexture();
  const screen = add(new THREE.PlaneGeometry(0.17, 0.085), new THREE.MeshBasicMaterial({ map: display }), 0, 0.282, 0.035);
  screen.rotation.x = -Math.PI / 2;
  const keyGeo = new THREE.BoxGeometry(0.032, 0.014, 0.022);
  const keyMat = lam(0x9aa1aa);
  for (let i = 0; i < 4; i++) add(keyGeo, keyMat, -0.06 + i * 0.04, 0.285, -0.048);
  // Fios coloridos do módulo até as cargas.
  const wires = [[0xd8342b, -0.05], [0xf0c419, 0], [0x2f7fd8, 0.05]];
  for (const [color, z] of wires) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.11, 0.24, z),
      new THREE.Vector3(-0.17, 0.25, z * 1.4),
      new THREE.Vector3(-0.2, 0.2, z * 1.8),
      new THREE.Vector3(-0.19, 0.17, z * 2),
    ]);
    add(new THREE.TubeGeometry(curve, 10, 0.009, 5), lam(color), 0, 0, 0);
  }
  // Antena com LED na ponta.
  add(new THREE.CylinderGeometry(0.008, 0.01, 0.17, 6), lam(0x15171a), 0.085, 0.355, -0.06);
  const ledMat = new THREE.MeshBasicMaterial({ color: 0x401010 });
  add(new THREE.SphereGeometry(0.026, 10, 8), ledMat, 0.085, 0.45, -0.06);
  // Brilho no chão e onda do bipe (somados à cena, sem luz extra).
  const glowMat = new THREE.MeshBasicMaterial({
    map: bombGlowTexture(), color: 0xff3020, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const glow = add(new THREE.PlaneGeometry(1.8, 1.8), glowMat, 0, 0.03, 0, group);
  glow.rotation.x = -Math.PI / 2;
  const waveMat = new THREE.MeshBasicMaterial({
    color: 0xff3a2a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const waveGeo = new THREE.RingGeometry(0.92, 1, 40);
  waveGeo.rotateX(-Math.PI / 2);
  const wave = add(waveGeo, waveMat, 0, 0.035, 0, group);
  wave.visible = false;
  group.userData = { display, ledMat, glowMat, wave, waveMat };
  return group;
}

/** Bipe e LED da bomba plantada: o próximo bipe sai quando o timer passa de `bombFx.next`. */
function bombBeep(bomb) {
  if (bomb.state !== 'planted') { bombFx.round = null; return false; }
  if (bombFx.round !== round) { bombFx.round = round; bombFx.next = bomb.timer; }
  if (bomb.timer > bombFx.next) return false;
  bombFx.next = bomb.timer - bombBeepInterval(bomb.timer);
  const k = Math.max(0, Math.min(1, bomb.timer / CONFIG.bombTime));
  playWorldSound('beep', bomb.x, bomb.y, focusAgent(), AUDIO.beepRange, AUDIO.beepVolume,
    AUDIO.beepFalloff, AUDIO.maxVoices, 1 + AUDIO.beepPitchRise * (1 - k));
  return true;
}

function syncBomb(dt, bomb) {
  const u = bombMesh.userData;
  const shown = bomb.state === 'dropped' || bomb.state === 'planted' || bomb.state === 'defused';
  bombMesh.visible = shown;
  if (bombBeep(bomb)) { bombFx.flash = 1; bombFx.wave = 1; }
  bombFx.flash = Math.max(0, bombFx.flash - dt / 0.14);
  bombFx.wave = Math.max(0, bombFx.wave - dt / 0.6);
  if (!shown) return;
  bombMesh.position.set(bomb.x, 0, bomb.y);
  const t = performance.now() / 1000;
  let text;
  let color;
  if (bomb.state === 'planted') {
    // Sem números: o visor só pisca junto com o bipe.
    text = bombFx.flash > 0.3 ? '• • •' : '';
    color = '#ff3b2f';
    const f = bombFx.flash;
    u.ledMat.color.setRGB(0.3 + 0.7 * f, 0.05 + 0.25 * f, 0.05 + 0.2 * f);
    u.glowMat.color.setHex(0xff3020);
    // Fundo pulsa mais forte conforme o tempo acaba.
    const urgency = 1 - Math.max(0, Math.min(1, bomb.timer / CONFIG.bombTime));
    u.glowMat.opacity = 0.12 + 0.18 * urgency + 0.6 * f;
  } else if (bomb.state === 'defused') {
    text = '- - -';
    color = '#3fe08a';
    u.ledMat.color.setHex(0x3fe08a);
    u.glowMat.color.setHex(0x2fd07a);
    u.glowMat.opacity = 0.3;
  } else {
    text = '--:--';
    color = '#a8402f';
    const blink = 0.5 + 0.5 * Math.sin(t * 3);
    u.ledMat.color.setRGB(0.25 + 0.5 * blink, 0.12 + 0.25 * blink, 0.02);
    u.glowMat.color.setHex(0xffa030);
    u.glowMat.opacity = 0.1 + 0.12 * blink;
  }
  if (bombFx.text !== text + color) {
    bombFx.text = text + color;
    drawBombDisplay(u.display, text, color);
  }
  u.wave.visible = bomb.state === 'planted' && bombFx.wave > 0;
  if (u.wave.visible) {
    const k = 1 - bombFx.wave;
    u.wave.scale.setScalar(0.3 + 1.6 * k);
    u.waveMat.opacity = 0.7 * bombFx.wave;
  }
}
