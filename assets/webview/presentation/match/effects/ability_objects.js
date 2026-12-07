'use strict';
// Raios da Faísca, clones, projéteis e prévias de habilidade. Ordem de carga: index.html.

// ── Raios elétricos (Faísca) ────────────────────────────────────────
// Linha em zigue-zague que se refaz a cada quadro: dá o tremido do raio.
// Duas linhas por raio: miolo claro e brilho na cor da Faísca.
const FAISCA_TEAL = 0x3fd0c9;
const FAISCA_ORANGE = 0xf26a21;

function makeBolt(color, points = 9) {
  const g = new THREE.Group();
  for (const [c, o] of [[0xe8fbff, 1], [color, 0.75]]) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(points * 3), 3));
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false }));
    line.userData.ownMat = true;
    line.frustumCulled = false;
    g.add(line);
  }
  g.userData.points = points;
  scene.add(g);
  return g;
}

/** Refaz o zigue-zague do raio entre a e b (vetores {x,y,z}, em metros). */
function shapeBolt(bolt, a, b, jitter) {
  const n = bolt.userData.points;
  bolt.children.forEach((line, k) => {
    const pos = line.geometry.attributes.position;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const j = i === 0 || i === n - 1 ? 0 : jitter * (k ? 1.4 : 1);
      pos.setXYZ(i, a.x + (b.x - a.x) * t + (Math.random() - 0.5) * j,
        a.y + (b.y - a.y) * t + (Math.random() - 0.5) * j,
        a.z + (b.z - a.z) * t + (Math.random() - 0.5) * j);
    }
    pos.needsUpdate = true;
  });
  bolt.visible = true;
}

// Onda do Pacificador: anel azul-elétrico que se abre até o raio todo.
const pacifyRings = [];
function spawnPacifyRing(ev) {
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64),
    new THREE.MeshBasicMaterial({ color: 0x3fd0c9, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(ev.x, 0.15, ev.y);
  ring.userData.life = 0.9;
  ring.userData.r = ev.r;
  scene.add(ring);
  pacifyRings.push(ring);
}

const zaps = []; // raios curtos da Investida (somem em ~0,45 s)
function spawnZap(ev) {
  const len = Math.hypot(ev.x1 - ev.x0, ev.y1 - ev.y0);
  for (let k = 0; k < 4; k++) {
    let z = zaps.find((q) => q.userData.life <= 0);
    if (!z) { if (zaps.length >= 16) return; z = makeBolt(k % 2 ? FAISCA_ORANGE : FAISCA_TEAL, 14); zaps.push(z); }
    z.userData.life = 0.45;
    z.userData.ev = ev;
    z.userData.h = 0.4 + k * 0.25;
    z.userData.len = len;
  }
}

const decoyModels = new Map(); // id do clone → modelo (cópia da Faísca)
const projMeshes = new Map(); // id do projétil → mesh
const beamBolts = new Map(); // id do agente → raio do Curto Circuito
const handOrbs = new Map(); // id do agente → esfera de energia na mão
const stunBolts = new Map(); // id do agente → choque em volta de quem está paralisado
const voltArcs = new Map(); // id → arcos elétricos saindo da Faísca no Curto Circuito
const blindBalls = new Map(); // id do agente → esfera preta no rosto de quem está cego
const frostAuras = new Map(); // id do agente → casca de gelo em quem foi pego pelo frio

/** Brilho do Clone de Água: troca os materiais do modelo por cópias que brilham. */
function setCloneGlow(model, on, t) {
  if (!model) return;
  let glow = model.userData.cloneGlow;
  if (on && !glow) {
    glow = model.userData.cloneGlow = { mats: [], aura: null };
    model.traverse((o) => {
      if (!o.isMesh || !o.material || Array.isArray(o.material) || !o.material.emissive) return;
      const orig = o.material;
      const m = orig.clone();
      m.emissive.setHex(0x1aa8f0);
      o.material = m;
      glow.mats.push([o, orig, m]);
    });
    glow.aura = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 1.5, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x6fd6ff, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.aura.position.y = 0.75;
    glow.aura.userData.ownMat = true;
    glow.aura.userData.cloneAura = true;
    model.add(glow.aura);
  }
  if (!glow) return;
  if (on) {
    const k = 0.5 + 0.2 * Math.sin(t * 6);
    for (const [, , m] of glow.mats) m.emissiveIntensity = k;
    glow.aura.material.opacity = 0.16 + 0.08 * Math.sin(t * 6);
    return;
  }
  for (const [o, orig, m] of glow.mats) { if (o.material === m) o.material = orig; m.dispose(); }
  if (glow.aura) { model.remove(glow.aura); glow.aura.geometry.dispose(); glow.aura.material.dispose(); }
  model.userData.cloneGlow = null;
}
const headTops = new Map(); // modelo → altura do topo da cabeça (m)

/** Altura do topo do boneco (calculada uma vez por modelo). */
function headTopOf(model) {
  if (!model) return 1.05;
  if (!headTops.has(model)) {
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    headTops.set(model, Math.max(0.6, box.max.y - model.position.y));
  }
  return headTops.get(model);
}
const trailSparks = new Map(); // id da zona de rastro → raios entre os círculos
const fading = []; // clones que estão se desfazendo
let boltTmpA = null;
let boltTmpB = null;

/** Modelo do clone: o mesmo agente, com materiais próprios (para sumir sozinho). */
function makeDecoyModel(dv) {
  const build = typeof AgentModels !== 'undefined' && AgentModels[dv.agentKind];
  const m = build ? build() : new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.2, 10), new THREE.MeshLambertMaterial({ color: 0x4a5260 }));
  m.traverse((o) => {
    if (o.material) { o.material = o.material.clone(); o.material.transparent = true; o.userData.ownMat = true; }
  });
  if (m.userData && m.userData.weaponRig && AgentModels.equip) {
    const owner = round.agents[dv.ownerId];
    if (owner) AgentModels.equip(m, owner.weapon);
  }
  scene.add(m);
  return m;
}

function setModelOpacity(m, k) {
  m.traverse((o) => {
    if (!o.material) return;
    if (o.userData.baseOpacity == null) o.userData.baseOpacity = o.material.opacity;
    o.material.opacity = o.userData.baseOpacity * k;
  });
}

function makeProjMesh(p) {
  const g = new THREE.Group();
  if (p.kind === 'wave' && p.effect === 'quake') {
    // Martelete: as rachaduras e a poeira são do evento `stomp` (rebites_view.js).
    g.userData.quake = true;
  } else if (p.kind === 'cement') {
    makeCementProj(p, g);
  } else if (p.kind === 'bird' || p.kind === 'dart') {
    makeVexProj(p, g);
  } else if (p.kind === 'orb') {
    // Raio globular: núcleo branco, casca azul-elétrica e faíscas laranja.
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 10),
      new THREE.MeshBasicMaterial({ color: FAISCA_TEAL, transparent: true, opacity: 0.45, depthWrite: false }));
    [core, shell].forEach((m) => { m.userData.ownMat = true; g.add(m); });
    g.userData.bolts = [makeBolt(FAISCA_TEAL, 5), makeBolt(FAISCA_ORANGE, 5)];
  } else if (p.kind === 'wave') {
    // Frente Fria: frente de vento gelado em arco (o cone da visão) que se
    // abre — três faixas de névoa em alturas diferentes + riscos de vento.
    // Hidrocanhão (Arpão): a mesma frente, de água azul, com spray.
    const water = p.effect === 'hydro';
    const g2 = new THREE.Group();
    const bands = [];
    const layers = water ? [[0.72, 0.2, 0.75, 0x1f8fe0], [0.84, 0.6, 0.55, 0x4fb8ff], [0.92, 1.0, 0.4, 0xbfe9ff]]
      : [[0.8, 0.25, 0.5, 0xe8f7ff], [0.88, 0.7, 0.38, 0xe8f7ff], [0.93, 1.15, 0.25, 0xe8f7ff]];
    for (const [inner, h, o, col] of layers) {
      const geo = new THREE.RingGeometry(inner, 1, 48, 1, -CONFIG.playerFov, CONFIG.playerFov * 2);
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: o, side: THREE.DoubleSide, depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      m.position.y = h;
      m.userData.ownMat = true;
      m.userData.base = o;
      g2.add(m);
      bands.push(m);
    }
    // Riscos de vento: segmentos curtos ao longo do arco, que correm junto.
    const N = 36;
    const streakGeo = new THREE.BufferGeometry();
    streakGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3));
    const streaks = new THREE.LineSegments(streakGeo, new THREE.LineBasicMaterial({ color: water ? 0xd8f3ff : 0xffffff, transparent: true, opacity: 0.85, depthWrite: false }));
    streaks.userData.ownMat = true;
    streaks.frustumCulled = false;
    g2.add(streaks);
    if (water) {
      // Spray: gotas que voam por cima da frente.
      const n = 90;
      const spray = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0xe6f7ff, size: 0.12, transparent: true, opacity: 0.9, depthWrite: false }));
      spray.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      spray.userData.ownMat = true;
      spray.frustumCulled = false;
      g2.add(spray);
      g2.userData.spray = spray;
    }
    g2.rotation.y = -p.angle;
    g2.userData.wave = bands;
    g2.userData.streaks = streaks;
    scene.add(g2);
    return g2;
  } else {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 8), new THREE.MeshLambertMaterial({ color: 0xf4fbff, emissive: 0x6fa8c8 }));
    m.userData.ownMat = true;
    g.add(m);
  }
  scene.add(g);
  return g;
}

/** Esfera de energia que fica na mão no lugar da arma (Curto Circuito). */
function makeHandOrb() {
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 8),
    new THREE.MeshBasicMaterial({ color: FAISCA_TEAL, transparent: true, opacity: 0.5, depthWrite: false }));
  [core, shell].forEach((m) => { m.userData.ownMat = true; g.add(m); });
  g.userData.shell = shell;
  scene.add(g);
  return g;
}

function visibleToMe(x, y, team) {
  const myTeam = round.playerSide || 'attack';
  if (team === myTeam || aliveCount(round, myTeam) === 0) return true;
  return round.agents.some((a) => a.alive && a.team === myTeam && !(a.blindUntil > round.elapsed)
    && canSee(world, round, a, x, y, fovOf(a)));
}

// Prévia de onde a Cortina Gélida vai cair (mouse, no PC).
let placeMarker = null;
let peacePreview = null;
/** O Ferrolho segurando o Pacificador: a área que vai pegar, em volta dele. */
function holdingPeacekeeper(a) {
  return !!a && a.alive && a.equipped === 'x' && KITS[a.kind] && KITS[a.kind].x === 'peacekeeper';
}
// Mergulho preparado: círculo do alcance (5 m) em volta do Arpão e, no PC,
// a poça onde ele vai sair (seguindo o mouse).
let diveRing = null;
let diveSpotMark = null;
function syncDivePreview(me) {
  const on = !!me && me.alive && !!me.equipped && KITS[me.kind] && KITS[me.kind][me.equipped] === 'dive';
  if (!on) {
    if (diveRing) diveRing.visible = false;
    if (diveSpotMark) diveSpotMark.visible = false;
    return;
  }
  const t = round.elapsed;
  if (!diveRing) {
    diveRing = new THREE.Group();
    const edge = new THREE.Mesh(new THREE.RingGeometry(ARPAO.diveRange - 0.08, ARPAO.diveRange, 72),
      new THREE.MeshBasicMaterial({ color: 0x4fc3ff, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
    const fill = new THREE.Mesh(new THREE.CircleGeometry(ARPAO.diveRange, 72),
      new THREE.MeshBasicMaterial({ color: 0x1f8fe0, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false }));
    const wave = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64),
      new THREE.MeshBasicMaterial({ color: 0xa8e4ff, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }));
    for (const m of [edge, fill, wave]) { m.rotation.x = -Math.PI / 2; diveRing.add(m); }
    edge.position.y = 0.05; fill.position.y = 0.03; wave.position.y = 0.04;
    diveRing.userData.wave = wave;
    scene.add(diveRing);
  }
  diveRing.position.set(me.x, 0, me.y);
  // Ondinha que corre do centro até a borda.
  const k = (t * 0.8) % 1;
  diveRing.userData.wave.scale.setScalar(Math.max(0.05, k * ARPAO.diveRange));
  diveRing.userData.wave.material.opacity = 0.5 * (1 - k);
  diveRing.visible = true;
  const pt = input.mouse ? screenToGround(input.mouse.x, input.mouse.y) : null;
  const spot = pt ? diveSpot(world, me, pt.x, pt.y) : null;
  if (!spot) { if (diveSpotMark) diveSpotMark.visible = false; return; }
  if (!diveSpotMark) {
    diveSpotMark = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.45, 32),
      new THREE.MeshBasicMaterial({ color: 0xe6f7ff, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
    diveSpotMark.rotation.x = -Math.PI / 2;
    scene.add(diveSpotMark);
  }
  diveSpotMark.position.set(spot.x, 0.06, spot.y);
  diveSpotMark.scale.setScalar(1 + 0.15 * Math.sin(t * 6));
  diveSpotMark.visible = true;
}

function syncPlaceMarker() {
  const me = round && round.agents.find((a) => a.isPlayer);
  if (holdingPeacekeeper(me)) {
    if (!peacePreview) { peacePreview = makePeaceDome(FERROLHO.peaceR, 0x3fd0c9, true); scene.add(peacePreview); }
    peacePreview.position.set(me.x, 0, me.y);
    peacePreview.userData.scan.position.y = 0.3;
    peacePreview.visible = true;
  } else if (peacePreview) peacePreview.visible = false;
  syncDivePreview(me);
  const on = !!me && me.alive && !!me.equipped && !!input.mouse
    && KITS[me.kind] && KITS[me.kind][me.equipped] === 'smoke';
  if (!on) { if (placeMarker) placeMarker.visible = false; return; }
  const pt = screenToGround(input.mouse.x, input.mouse.y);
  if (!pt) return;
  if (!placeMarker) {
    placeMarker = new THREE.Mesh(new THREE.SphereGeometry(ICE.orbR, 18, 12),
      new THREE.MeshBasicMaterial({ color: 0xcfeefa, transparent: true, opacity: 0.25, depthWrite: false, wireframe: true }));
    scene.add(placeMarker);
  }
  placeMarker.position.set(pt.x, ICE.orbR * 0.75, pt.y);
  placeMarker.visible = true;
}

function syncFaiscaScene(dt) {
  if (!round) return;
  if (!boltTmpA) { boltTmpA = new THREE.Vector3(); boltTmpB = new THREE.Vector3(); }
  const t = round.elapsed;
  updateSplashes(dt);
  for (let i = pacifyRings.length - 1; i >= 0; i--) {
    const r = pacifyRings[i];
    r.userData.life -= dt;
    const k = 1 - Math.max(0, r.userData.life) / 0.9;
    r.scale.setScalar(0.5 + k * r.userData.r);
    r.material.opacity = 0.8 * (1 - k);
    if (r.userData.life <= 0) { scene.remove(r); r.geometry.dispose(); r.material.dispose(); pacifyRings.splice(i, 1); }
  }
  // Raios da Investida: correm ao longo do caminho do dash.
  for (const z of zaps) {
    if (z.userData.life <= 0) { z.visible = false; continue; }
    z.userData.life -= dt;
    const ev = z.userData.ev;
    shapeBolt(z, { x: ev.x0, y: z.userData.h, z: ev.y0 }, { x: ev.x1, y: z.userData.h * 0.8, z: ev.y1 }, 0.5);
    z.children.forEach((l) => { l.material.opacity = Math.max(0, z.userData.life / 0.45); });
  }
  // Curto-circuito entre os círculos da Investida.
  const trails = round.zones.filter((zz) => zz.kind === 'trail');
  const seen = new Set();
  for (const zz of trails) {
    seen.add(zz.id);
    let bolt = trailSparks.get(zz.id);
    if (!bolt) { bolt = makeBolt(zz.id % 2 ? FAISCA_ORANGE : FAISCA_TEAL, 7); trailSparks.set(zz.id, bolt); }
    const next = trails.find((o) => o.ownerId === zz.ownerId && o.id > zz.id);
    const ang = t * 9 + zz.id;
    const a = { x: zz.x + Math.cos(ang) * zz.r * 0.8, y: 0.12, z: zz.y + Math.sin(ang) * zz.r * 0.8 };
    const b = next ? { x: next.x, y: 0.12, z: next.y } : { x: zz.x - Math.cos(ang) * zz.r * 0.8, y: 0.12, z: zz.y - Math.sin(ang) * zz.r * 0.8 };
    if (Math.random() < 0.7) shapeBolt(bolt, a, b, 0.35); else bolt.visible = false;
  }
  for (const [id, bolt] of trailSparks) {
    if (!seen.has(id)) { scene.remove(bolt); disposeMesh(bolt); trailSparks.delete(id); }
  }
  // Clones da Impedância.
  const live = new Set();
  for (const dv of round.devices) {
    if (dv.kind !== 'decoy') continue;
    live.add(dv.id);
    let m = decoyModels.get(dv.id);
    if (!m) { m = makeDecoyModel(dv); decoyModels.set(dv.id, m); }
    m.visible = visibleToMe(dv.x, dv.y, dv.team);
    m.position.set(dv.x, 0, dv.y);
    m.rotation.set(0, Math.PI / 2 - dv.angle, 0, 'YXZ');
    if (m.userData.animate) m.userData.animate(dt, dv.moving ? CONFIG.playerSpeed : 0, true);
    // Fica inteiro até o fim: só se desfaz quando sai do jogo (abaixo).
  }
  for (const [id, m] of decoyModels) {
    if (live.has(id)) continue;
    decoyModels.delete(id);
    // Se desfaz de onde estava, sem piscar: só some quem já estava à vista.
    if (m.visible) fading.push({ m, life: 0.6 });
    else { scene.remove(m); disposeMesh(m); }
  }
  for (let i = fading.length - 1; i >= 0; i--) {
    const f = fading[i];
    f.life -= dt;
    f.m.scale.set(1 + (0.6 - f.life) * 0.6, Math.max(0.05, f.life / 0.6), 1 + (0.6 - f.life) * 0.6);
    setModelOpacity(f.m, Math.max(0, f.life / 0.6));
    if (f.life <= 0) { scene.remove(f.m); disposeMesh(f.m); fading.splice(i, 1); }
  }
  // Projéteis (Relâmpago, Geada).
  const projIds = new Set();
  for (const p of round.projectiles) {
    projIds.add(p.id);
    let m = projMeshes.get(p.id);
    if (!m) { m = makeProjMesh(p); projMeshes.set(p.id, m); }
    if (m.userData.quake) { m.visible = false; continue; }
    if (m.userData.wave) {
      // A onda nasce em quem lançou e o arco cresce até 30 m, sumindo no fim.
      const r = Math.max(0.5, p.traveled);
      const fade = 1 - p.traveled / p.maxDist;
      m.position.set(p.ox, 0, p.oy);
      m.userData.wave.forEach((b, k) => {
        const rr = Math.max(0.4, r - k * 0.6);
        b.scale.set(rr, rr, 1);
        b.material.opacity = b.userData.base * fade + 0.03;
      });
      const pos = m.userData.streaks.geometry.attributes.position;
      const n = pos.count / 2;
      for (let i = 0; i < n; i++) {
        const ang = -CONFIG.playerFov + (2 * CONFIG.playerFov * ((i * 0.618 + t * 0.07) % 1));
        const rr = Math.max(0.3, r - ((i * 0.37) % 1) * 1.6);
        const h = 0.2 + ((i * 0.53) % 1) * 1.2;
        const len = 0.5 + ((i * 0.29) % 1) * 0.8;
        // No grupo girado, +x local aponta para onde a onda vai.
        pos.setXYZ(i * 2, Math.cos(ang) * rr, h, Math.sin(ang) * rr);
        pos.setXYZ(i * 2 + 1, Math.cos(ang) * (rr - len), h, Math.sin(ang) * (rr - len));
      }
      pos.needsUpdate = true;
      m.userData.streaks.material.opacity = 0.85 * fade;
      if (m.userData.spray) {
        const sp = m.userData.spray.geometry.attributes.position;
        for (let i = 0; i < sp.count; i++) {
          const ang = -CONFIG.playerFov + 2 * CONFIG.playerFov * ((i * 0.618) % 1);
          const ph = (i * 0.37 + t * 2.3) % 1; // cada gota sobe e cai
          const rr = Math.max(0.3, r - 0.2 - ph * 1.4);
          sp.setXYZ(i, Math.cos(ang) * rr, 0.2 + Math.sin(ph * Math.PI) * (0.8 + ((i * 0.71) % 1) * 0.9), Math.sin(ang) * rr);
        }
        sp.needsUpdate = true;
        m.userData.spray.material.opacity = 0.9 * fade;
      }
      m.visible = true;
      continue;
    }
    const h = p.kind === 'orb' ? 1.0 + Math.sin(t * 5) * 0.08 : 0.9;
    m.position.set(p.x, p.kind === 'dart' ? 1.4 : h, p.y);
    m.visible = visibleToMe(p.x, p.y, p.team);
    animateVexProj(m, p, t);
    animateCementProj(m, p, t);
    if (m.userData.bolts) {
      m.userData.bolts.forEach((bolt, k) => {
        if (!m.visible || Math.random() < 0.35) { bolt.visible = false; return; }
        const a1 = Math.random() * Math.PI * 2;
        const a2 = a1 + Math.PI * (0.6 + Math.random() * 0.8);
        shapeBolt(bolt, { x: p.x + Math.cos(a1) * 0.4, y: h + (Math.random() - 0.5) * 0.4, z: p.y + Math.sin(a1) * 0.4 },
          { x: p.x + Math.cos(a2) * 0.4, y: h + (Math.random() - 0.5) * 0.4, z: p.y + Math.sin(a2) * 0.4 }, 0.12 + k * 0.05);
      });
      m.children[1].scale.setScalar(1 + 0.15 * Math.sin(t * 20));
    }
  }
  for (const [id, m] of projMeshes) {
    if (projIds.has(id)) continue;
    if (m.userData.bolts) m.userData.bolts.forEach((b) => { scene.remove(b); disposeMesh(b); });
    scene.remove(m); disposeMesh(m); projMeshes.delete(id);
  }
  // Curto Circuito: arma some, esfera na mão; raio enquanto atira.
  for (const a of round.agents) {
    const model = agentModels.get(a.team + ':' + a.kind);
    const volt = a.alive && a.voltUntil > t && a.beam;
    const held = a.alive && a.detainedUntil > t;
    const rig = model && model.userData.weaponRig;
    if (rig && rig.gun) rig.gun.visible = !volt && !held;
    let orb = handOrbs.get(a.id);
    if (volt && !orb) { orb = makeHandOrb(); handOrbs.set(a.id, orb); }
    if (orb) {
      orb.visible = volt && !!model && model.visible;
      if (orb.visible) {
        const mz = muzzleOf(a.id);
        if (mz) orb.position.copy(mz); else orb.position.set(a.x + Math.cos(a.angle) * 0.4, 0.9, a.y + Math.sin(a.angle) * 0.4);
        orb.userData.shell.scale.setScalar(1 + 0.2 * Math.sin(t * 25 + a.id));
      }
    }
    // Cego (Relâmpago, Impedância): esfera preta no rosto, como no Valorant.
    const blind = a.alive && a.blindUntil > t;
    let ball = blindBalls.get(a.id);
    if (blind && !ball) {
      ball = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12),
        new THREE.MeshBasicMaterial({ color: 0x050608, transparent: true, opacity: 0.92, depthWrite: false }));
      ball.userData.ownMat = true;
      scene.add(ball);
      blindBalls.set(a.id, ball);
    }
    if (ball) {
      const bm = a.dummy ? agentModels.get('dummy:' + a.id) : model;
      ball.visible = blind && !!bm && bm.visible;
      if (ball.visible) {
        const left = a.blindUntil - t;
        ball.position.set(a.x, headTopOf(bm) - 0.2, a.y);
        ball.scale.setScalar(1 + 0.06 * Math.sin(t * 9));
        ball.material.opacity = 0.92 * Math.min(1, left / 0.4); // some no fim
      }
    }
    // Gelado (Frente Fria, Geada, Nevasca): casca azul-gelo em volta do corpo,
    // para quem lançou ver que pegou.
    const frozen = a.alive && (a.frostUntil > t || a.chillDebt > 0);
    let aura = frostAuras.get(a.id);
    if (frozen && !aura) {
      aura = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 1.3, 14, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
      aura.userData.ownMat = true;
      scene.add(aura);
      frostAuras.set(a.id, aura);
    }
    if (aura) {
      const am = a.dummy ? agentModels.get('dummy:' + a.id) : model;
      aura.visible = frozen && !!am && am.visible;
      if (aura.visible) {
        aura.position.set(a.x, 0.65, a.y);
        aura.material.opacity = 0.28 + 0.1 * Math.sin(t * 5 + a.id);
      }
    }
    // Clone de Água: o boneco controlado brilha em azul-água para todo mundo
    // (o inimigo sabe que é o clone).
    setCloneGlow(model, a.alive && !!a.clone, t);
    // Paralisado (Pacificador): choques em volta do corpo.
    let stun = stunBolts.get(a.id);
    if (held && !stun) { stun = makeBolt(FAISCA_TEAL, 6); stunBolts.set(a.id, stun); }
    if (stun) {
      if (held && model && model.visible && Math.random() < 0.8) {
        const a1 = Math.random() * Math.PI * 2;
        const a2 = a1 + 1 + Math.random() * 2;
        shapeBolt(stun, { x: a.x + Math.cos(a1) * 0.35, y: 0.2 + Math.random() * 1.1, z: a.y + Math.sin(a1) * 0.35 },
          { x: a.x + Math.cos(a2) * 0.35, y: 0.2 + Math.random() * 1.1, z: a.y + Math.sin(a2) * 0.35 }, 0.18);
      } else stun.visible = false;
    }
    // Curto Circuito ativo: arcos elétricos saltando do corpo da Faísca para
    // fora (para todo mundo ver), trocando de forma a cada quadro.
    const charged = a.alive && a.voltUntil > t;
    let arcs = voltArcs.get(a.id);
    if (charged && !arcs) {
      arcs = [0, 1, 2, 3, 4].map(() => makeBolt(FAISCA_TEAL, 7));
      // Brilho elétrico em volta do corpo, piscando.
      arcs.glow = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 1.3, 14, 1, true),
        new THREE.MeshBasicMaterial({ color: FAISCA_TEAL, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      arcs.glow.userData.ownMat = true;
      scene.add(arcs.glow);
      voltArcs.set(a.id, arcs);
    }
    if (arcs) {
      const on = charged && !!model && model.visible;
      arcs.glow.visible = on;
      if (on) {
        arcs.glow.position.set(a.x, 0.68, a.y);
        arcs.glow.material.opacity = 0.06 + Math.random() * 0.1;
      }
      arcs.forEach((arc, i) => {
        if (!on || Math.random() < 0.25) { arc.visible = false; return; }
        const ang = Math.random() * Math.PI * 2;
        const y0 = 0.3 + Math.random() * 0.9;
        const reach = 0.55 + Math.random() * 0.6;
        const ang2 = ang + (Math.random() - 0.5) * 1.2;
        shapeBolt(arc, { x: a.x + Math.cos(ang) * 0.22, y: y0, z: a.y + Math.sin(ang) * 0.22 },
          { x: a.x + Math.cos(ang2) * reach, y: i === 3 ? 0.02 : y0 + (Math.random() - 0.3) * 0.7, z: a.y + Math.sin(ang2) * reach }, 0.16);
      });
    }
    let bolt = beamBolts.get(a.id);
    const firing = volt && t - a.beamAt < 0.08 && a.beamEnd;
    if (firing && !bolt) { bolt = makeBolt(FAISCA_TEAL, 12); beamBolts.set(a.id, bolt); }
    if (bolt) {
      if (firing && orb && orb.visible) {
        shapeBolt(bolt, { x: orb.position.x, y: orb.position.y, z: orb.position.z }, { x: a.beamEnd.x, y: 0.9, z: a.beamEnd.y }, 0.45);
      } else bolt.visible = false;
    }
  }
}
