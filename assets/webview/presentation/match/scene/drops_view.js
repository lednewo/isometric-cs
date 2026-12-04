'use strict';
// Armas no chão (3D). Ordem de carga: index.html.

// ── Armas no chão (3D) ──────────────────────────────────────────────
// Cada arma caída vira o modelo dela deitado de lado no chão. A que você
// pode pegar ganha um anel branco que pulsa.
const dropMeshes = new Map();
let dropRing = null;

function dropMeshFor(d) {
  let m = typeof AgentModels !== 'undefined' && AgentModels.droppedGun ? AgentModels.droppedGun(d.weapon) : null;
  if (!m) { // sem agent_models.js: uma caixinha no lugar
    m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.14), new THREE.MeshLambertMaterial({ color: 0x2a2f38 }));
    m.position.y = 0.04;
    const g = new THREE.Group(); g.add(m); m = g;
  }
  m.rotation.y = -d.angle;
  m.position.set(d.x, 0, d.y);
  scene.add(m);
  return m;
}

function syncDrops(t) {
  const live = new Set();
  for (const d of round ? round.drops : []) {
    live.add(d.id);
    if (!dropMeshes.has(d.id)) dropMeshes.set(d.id, dropMeshFor(d));
  }
  for (const [id, m] of dropMeshes) {
    if (live.has(id)) continue;
    scene.remove(m);
    m.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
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
  if (mapArt) mapArt.update(dt, performance.now() / 1000);
  updateBarrier(dt);
  syncAbilityScene(dt);
  syncFaiscaScene(dt);
  syncPlaceMarker();
  syncPeaceLabels();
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
      if (!a.dummy && model.userData.weaponId !== a.weapon && AgentModels.equip) AgentModels.equip(model, a.weapon);
    }
    const visible = a.team === myTeam || !a.alive || teamBlind || visibleToTeam(world, round, myTeam, a);
    m.visible = visible;
    const ring = teamRings[i];
    ring.visible = visible && a.alive && !a.isPlayer;
    if (ring.visible) {
      ring.material = ring.userData.mats[a.team];
      ring.position.set(a.x, 0.04, a.y);
    }
    if (!visible) return;
    m.position.set(a.x, a.alive ? 0 : 0.15, a.y);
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

function setText(key, el, text) {
  if (hudCache[key] === text) return;
  hudCache[key] = text;
  el.textContent = text;
}

function format(template, values) {
  return template.replace(/\{(\w+)\}/g, (_, k) => (values[k] != null ? values[k] : ''));
}

function formatTime(t) {
  const s = Math.ceil(t);
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
