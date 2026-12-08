'use strict';
// Armas no chão (3D). Ordem de carga: index.html.

// ── Armas no chão (3D) ──────────────────────────────────────────────
// Cada arma caída fica num totem pequeno: base sextavada com anel aceso, um
// facho de luz fraco e a arma em pé flutuando por cima, girando em torno de
// si mesma. A que você pode pegar ganha um anel branco que pulsa.
const dropMeshes = new Map();
let dropRing = null;

function dropMeshFor(d) {
  const root = new THREE.Group();
  const own = (m) => { m.userData.ownMat = true; root.add(m); return m; };
  own(new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 0.12, 6), new THREE.MeshLambertMaterial({ color: 0x1e2229 }))).position.y = 0.06;
  own(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.04, 6), new THREE.MeshLambertMaterial({ color: 0x3a414c }))).position.y = 0.14;
  const ring = own(new THREE.Mesh(new THREE.RingGeometry(0.17, 0.23, 6),
    new THREE.MeshBasicMaterial({ color: 0x3fd0c9, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.165;
  const beam = own(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.2, 0.9, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x3fd0c9, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })));
  beam.position.y = 0.62;
  let gun = typeof AgentModels !== 'undefined' && AgentModels.floatingGun ? AgentModels.floatingGun(d.weapon) : null;
  if (!gun) { // sem agent_models.js: uma caixinha no lugar
    gun = new THREE.Group();
    gun.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.08), new THREE.MeshLambertMaterial({ color: 0x2a2f38 })));
  }
  const spin = new THREE.Group();
  spin.add(gun);
  spin.scale.setScalar(0.9);
  spin.rotation.y = -d.angle;
  root.add(spin);
  root.position.set(d.x, 0, d.y);
  root.userData = { spin, ring, beam, phase: d.id * 1.3 };
  scene.add(root);
  return root;
}

function syncDrops(t) {
  const live = new Set();
  for (const d of round ? round.drops : []) {
    live.add(d.id);
    if (!dropMeshes.has(d.id)) dropMeshes.set(d.id, dropMeshFor(d));
  }
  // A arma gira em torno de si mesma e sobe/desce de leve; o anel pulsa.
  for (const m of dropMeshes.values()) {
    const u = m.userData;
    if (!u.spin) continue;
    u.spin.rotation.y = t * 1.6 + u.phase;
    u.spin.position.y = 0.62 + 0.05 * Math.sin(t * 2.2 + u.phase);
    u.ring.material.opacity = 0.65 + 0.3 * Math.sin(t * 3 + u.phase);
  }
  for (const [id, m] of dropMeshes) {
    if (live.has(id)) continue;
    scene.remove(m);
    m.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.userData.ownMat && o.material) o.material.dispose();
    });
    dropMeshes.delete(id);
  }
  if (!dropRing) {
    dropRing = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.42, 28),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false }));
    dropRing.rotation.x = -Math.PI / 2;
    scene.add(dropRing);
  }
  const player = round && round.agents.find((a) => a.isPlayer);
  const near = player && player.alive && round.phase === 'live' ? nearestDrop(round, player) : null;
  dropRing.visible = !!near;
  if (near) {
    dropRing.position.set(near.x, 0.03, near.y);
    dropRing.material.opacity = 0.45 + 0.3 * Math.sin(t * 6);
  }
}

function syncScene(dt) {
  updateCamera(Math.min(1, dt * 8));
  if (mapArt) {
    mapArt.update(dt, performance.now() / 1000, cameraTarget);
    // O exterior do lado da câmera não tapa a borda do mapa.
    if (mapArt.cut) mapArt.cut(cameraYaw(), CAMERA.pitch);
  }
  updateBarrier(dt);
  syncAbilityScene(dt);
  syncFaiscaScene(dt);
  syncVexScene(dt);
  syncRebitesScene(dt);
  syncPlaceMarker();
  syncInsideVision();
  syncDrops(performance.now() / 1000);
  updateDamageTexts(dt);
  for (const t of tracers) {
    if (t.userData.life <= 0) continue;
    t.userData.life -= dt;
    t.material.opacity = Math.max(0, t.userData.life / 0.07);
  }
  if (explosionMesh.userData.life > 0) {
    explosionMesh.userData.life -= dt;
    const k = 1 - Math.max(0, explosionMesh.userData.life) / 0.9;
    explosionMesh.scale.setScalar(0.5 + k * (CONFIG.bombRadius - 0.5));
    explosionMesh.material.opacity = 0.85 * (1 - k);
    explosionMesh.visible = explosionMesh.userData.life > 0;
  }
  for (const p of soundPings) {
    if (p.userData.life <= 0) continue;
    p.userData.life -= dt;
    const k = 1 - Math.max(0, p.userData.life) / p.userData.max;
    p.scale.setScalar(0.2 + k * p.userData.size);
    p.material.opacity = p.userData.alpha * (1 - k);
    p.visible = p.userData.life > 0;
  }
  if (!round) return;
  const myTeam = round.playerSide;
  updateFog(myTeam);
  // Equipe toda morta: o espectador vê o mapa inteiro.
  const teamBlind = aliveCount(round, myTeam) === 0;
  for (const model of agentModels.values()) model.visible = false;
  round.agents.forEach((a, i) => {
    let m = agentMeshes[i];
    let model = agentModels.get(a.dummy ? 'dummy:' + a.id : a.team + ':' + a.kind);
    if (!model && a.dummy && typeof AgentModels !== 'undefined' && AgentModels.dummy) {
      model = AgentModels.dummy();
      model.visible = false;
      scene.add(model);
      agentModels.set('dummy:' + a.id, model);
    }
    if (model) {
      m.visible = false;
      m = model;
      // Arma comprada na mão do boneco (uma ou duas mãos conforme o tipo).
      // Com a faca na mão: a faca no lugar da arma.
      const inHand = a.knifeOut ? 'knife' : a.weapon;
      if (!a.dummy && model.userData.weaponId !== inHand && AgentModels.equip) AgentModels.equip(model, inHand);
    }
    // Passo Fantasma (Xereta): some para todos; só o próprio jogador se vê,
    // como um fantasma violeta.
    const ghost = phased(round, a);
    const visible = ghost ? a.isPlayer
      : a.team === myTeam || !a.alive || teamBlind || visibleToTeam(world, round, myTeam, a);
    if (m.userData.setPhase) m.userData.setPhase(ghost);
    m.visible = visible;
    const ring = teamRings[i];
    ring.visible = visible && a.alive && !a.isPlayer;
    if (ring.visible) {
      ring.material = ring.userData.mats[a.team];
      ring.position.set(a.x, 0.04, a.y);
    }
    // Sumidouro: quem ficou parado na lava afunda até a cintura (desce suave;
    // conta mesmo fora da vista, para não pular quando aparece).
    const sinkTo = a.alive && a.rootedUntil > round.elapsed ? -0.5 : 0;
    const sunk = m.userData.sinkY || 0;
    m.userData.sinkY = sunk + (sinkTo - sunk) * Math.min(1, dt * (sinkTo < sunk ? 3 : 8));
    if (!visible) return;
    m.position.set(a.x, a.alive ? m.userData.sinkY : 0.15, a.y);
    m.rotation.set(a.alive ? 0 : Math.PI / 2, Math.PI / 2 - a.angle, 0, 'YXZ');
    if (m.userData.bodyMat) m.userData.bodyMat.color.setHex(a.alive ? COLORS[a.team] : 0x4a4a4a);
    if (m.userData.pack) m.userData.pack.visible = a.alive && a.hasBomb;
    if (m.userData.animate) {
      // Velocidade medida pelo deslocamento: anima a caminhada sem tocar na simulação.
      const prev = m.userData.prev || (m.userData.prev = { x: a.x, y: a.y });
      const dist = Math.hypot(a.x - prev.x, a.y - prev.y);
      const speed = dt > 0 && dist < 1 ? dist / dt : 0;
      prev.x = a.x; prev.y = a.y;
      m.userData.animate(dt, speed, a.alive);
    }
  });
  const player = round.agents.find((a) => a.isPlayer);
  playerRing.visible = !!player && player.alive;
  if (player) playerRing.position.set(player.x, 0.04, player.y);

  syncBomb(dt, round.bomb);
}

function format(template, values) {
  return template.replace(/\{(\w+)\}/g, (_, k) => (values[k] != null ? values[k] : ''));
}

function formatTime(t) {
  const s = Math.ceil(t);
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
