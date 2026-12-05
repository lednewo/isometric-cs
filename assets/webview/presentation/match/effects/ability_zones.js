'use strict';
// Habilidades na cena: zonas, objetos e efeitos. Ordem de carga: index.html.

// ── Habilidades na cena: zonas, objetos e efeitos ─────────────────
const zoneMeshes = new Map();
const deviceMeshes = new Map();
const abilityFx = [];
const markRings = [];
let cloneMarker = null;
const ZONE_STYLE = {
  smoke: { color: 0xdbe9f5, opacity: 0.9, h: 2.3 },
  heal: { color: 0x7ee08a, opacity: 0.32, h: 0.06 },
  frostfield: { color: 0xbfe8ff, opacity: 0.5, h: 0.06 },
  blizzard: { color: 0xf4f8fb, opacity: 0.6, h: 2.2 },
  lockdown: { color: 0xf26a21, opacity: 0.22, h: 0.06 },
  trail: { color: 0x3fd0c9, opacity: 0.42, h: 0.05 },
  greenfire: { color: 0x56f08a, opacity: 0.45, h: 0.05 }, // rastro da Ursa Maior
};

function disposeMesh(obj) {
  obj.traverse((o) => {
    if (o.geometry && !o.userData.sharedGeo) o.geometry.dispose();
    if (o.material && o.userData.ownMat) o.material.dispose();
  });
}

// Textura de vórtice para a Cortina Gélida (espiral azul-gelo), feita uma vez.
let vortexTex = null;
function vortexTexture() {
  if (vortexTex) return vortexTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#cfeefa';
  g.fillRect(0, 0, 128, 128);
  for (let k = 0; k < 7; k++) {
    g.strokeStyle = k % 2 ? 'rgba(120,190,230,0.75)' : 'rgba(255,255,255,0.9)';
    g.lineWidth = 6 - k * 0.5;
    g.beginPath();
    for (let x = 0; x <= 128; x += 4) {
      const y = 64 + Math.sin((x / 128) * Math.PI * 2 + k) * (14 + k * 6);
      if (x === 0) g.moveTo(x, (y + k * 18) % 128); else g.lineTo(x, (y + k * 18) % 128);
    }
    g.stroke();
  }
  vortexTex = new THREE.CanvasTexture(c);
  vortexTex.wrapS = vortexTex.wrapT = THREE.RepeatWrapping;
  return vortexTex;
}

/**
 * Nevasca: um bloco por tile coberto (cresce do centro), com o mesmo
 * vórtice denso da Cortina Gélida, em azul-gelo (o Poço da Viper em gelo). De fora não se vê nada
 * dentro; quem está dentro a vê oca (os blocos somem para ele e fica a
 * neve caindo + a tela branca além de 10% da visão).
 */
function makeBlizzardMesh(z) {
  const tiles = [...z.tiles.entries()];
  const geo = new THREE.BoxGeometry(1.02, 2.6, 1.02);
  const mat = new THREE.MeshLambertMaterial({ map: vortexTexture(), color: 0xb4e2ff, emissive: 0x2f6f9a, transparent: true, opacity: 1, depthWrite: false });
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, tiles.length));
  mesh.userData.ownMat = true;
  mesh.userData.tiles = tiles;
  mesh.frustumCulled = false;
  const g = new THREE.Group();
  g.add(mesh);
  g.userData.mat = mat;
  g.userData.base = 1;
  g.userData.blizzard = mesh;
  g.userData.dummy = new THREE.Object3D();
  // Neve caindo e girando por cima da tempestade.
  const n = Math.min(900, tiles.length * 5);
  const pos = new Float32Array(n * 3);
  const snow = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0xffffff, size: 0.09, transparent: true, opacity: 0.95, depthWrite: false }));
  snow.geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  snow.userData.ownMat = true;
  snow.userData.seed = tiles.map(([k]) => k);
  snow.frustumCulled = false;
  g.add(snow);
  g.userData.snow = snow;
  return g;
}

function makeZoneMesh(z) {
  if (z.kind === 'tunnel' || z.kind === 'sinkhole') return makeRebitesZone(z);
  if (z.kind === 'blizzard') return makeBlizzardMesh(z);
  if (z.kind === 'smoke') {
    // Cortina Gélida: uma casca só, densa (de fora não se vê nada dentro).
    // Quem está dentro vê a orbe oca, como a smoke do Omen: some a casca de
    // fora e fica só a parede de dentro, clarinha, no fundo.
    const g = new THREE.Group();
    const mat = new THREE.MeshLambertMaterial({ map: vortexTexture(), color: 0xe6f6ff, emissive: 0x4a7f9f, transparent: true, opacity: 1, depthWrite: false });
    const shell = new THREE.Mesh(new THREE.SphereGeometry(z.r, 28, 18), mat);
    shell.position.y = z.r * 0.75;
    shell.userData.ownMat = true;
    const innerMat = new THREE.MeshLambertMaterial({ map: vortexTexture(), color: 0xe6f6ff, emissive: 0x4a7f9f, transparent: true, opacity: 0.35, side: THREE.BackSide, depthWrite: false });
    const wall = new THREE.Mesh(new THREE.SphereGeometry(z.r, 28, 18), innerMat);
    wall.position.y = z.r * 0.75;
    wall.userData.ownMat = true;
    wall.visible = false;
    g.add(shell, wall);
    g.userData.mat = mat;
    g.userData.base = 1;
    g.userData.spin = shell;
    g.userData.shell = shell;
    g.userData.wall = wall;
    return g;
  }
  const st = ZONE_STYLE[z.kind];
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: st.color, transparent: true, opacity: st.opacity, depthWrite: false });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(z.r, z.r, st.h, 28, 1), mat);
  body.position.y = st.h / 2;
  body.userData.ownMat = true;
  g.add(body);
  const edge = new THREE.Mesh(new THREE.RingGeometry(z.r - 0.08, z.r, 32), new THREE.MeshBasicMaterial({ color: st.color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
  edge.rotation.x = -Math.PI / 2;
  edge.position.y = 0.04;
  edge.userData.ownMat = true;
  g.add(edge);
  g.userData.mat = mat;
  g.userData.base = st.opacity;
  return g;
}

// Pacificador: cúpula holográfica do tamanho da área (13 m). Todo mundo vê
// durante a contagem, através de paredes, para o inimigo saber a margem.
const peaceDomes = new Map(); // id do Pacificador → cúpula
function makePeaceDome(r, color, preview) {
  const g = new THREE.Group();
  const fill = new THREE.Mesh(new THREE.SphereGeometry(r, 40, 14, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: preview ? 0.04 : 0.08, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  fill.userData.ownMat = true;
  const grid = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshBasicMaterial({ color, wireframe: true, transparent: true, opacity: preview ? 0.18 : 0.3, depthWrite: false, blending: THREE.AdditiveBlending }));
  grid.userData.ownMat = true;
  const edge = new THREE.Mesh(new THREE.RingGeometry(r - 0.18, r, 72),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: preview ? 0.5 : 0.85, side: THREE.DoubleSide, depthWrite: false }));
  edge.rotation.x = -Math.PI / 2;
  edge.position.y = 0.05;
  edge.userData.ownMat = true;
  // Faixa de "varredura" que sobe e desce pela cúpula.
  const scan = new THREE.Mesh(new THREE.TorusGeometry(r, 0.06, 4, 72),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: preview ? 0.25 : 0.55, depthWrite: false }));
  scan.rotation.x = Math.PI / 2;
  scan.userData.ownMat = true;
  g.add(fill, grid, edge, scan);
  g.userData = { fill, grid, edge, scan, r };
  // Achatada (a câmera é de cima): a margem no chão é o que importa, e uma
  // cúpula de 13 m de altura cobriria a tela toda.
  g.scale.y = 0.4;
  g.renderOrder = 5;
  return g;
}
function animatePeaceDome(d, t, left) {
  // Pisca mais rápido perto do fim da contagem.
  const speed = 2 + Math.max(0, 10 - left) * 0.9;
  const pulse = 0.75 + 0.25 * Math.sin(t * speed);
  d.userData.grid.material.opacity = 0.3 * pulse;
  d.userData.edge.material.opacity = 0.6 + 0.35 * pulse;
  d.userData.grid.rotation.y = t * 0.15;
  const k = (t * 0.45) % 1; // altura da varredura (0 = chão, 1 = topo)
  const ang = k * Math.PI / 2;
  d.userData.scan.position.y = Math.sin(ang) * d.userData.r;
  d.userData.scan.scale.setScalar(Math.max(0.05, Math.cos(ang)));
}

function makeDeviceMesh(dv) {
  if (dv.kind === 'bear' || dv.kind === 'dragonfly') return makeVexDevice(dv);
  if (dv.kind === 'coffin') return makeCoffin();
  if (dv.kind === 'turret' && AgentModels && AgentModels.trabuco) {
    const m = AgentModels.trabuco();
    m.userData.sharedRoot = true;
    return m;
  }
  const g = new THREE.Group();
  const add = (geo, mat, x, y, z, parent = g) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.userData.ownMat = true;
    parent.add(m);
    return m;
  };
  if (dv.kind === 'wall') {
    // Calafetar: blocos que sobem do chão (escala animada) + o mecanismo
    // que o Ferrolho jogou, no meio.
    const mat = new THREE.MeshLambertMaterial({ color: 0x8a95a5 });
    const glow = new THREE.MeshBasicMaterial({ color: 0x3fd0c9 });
    const blocks = new THREE.Group();
    for (const t of dv.tiles) {
      add(new THREE.BoxGeometry(0.98, 1.5, 0.98), mat, t.x + 0.5, 0.75, t.y + 0.5, blocks);
      add(new THREE.BoxGeometry(1.0, 0.12, 1.0), glow, t.x + 0.5, 1.2, t.y + 0.5, blocks);
      add(new THREE.BoxGeometry(0.06, 1.2, 1.0), glow, t.x + 0.5, 0.65, t.y + 0.5, blocks).rotation.y = dv.vertical ? 0 : Math.PI / 2;
    }
    g.add(blocks);
    g.userData.blocks = blocks;
    const puck = new THREE.Group();
    add(new THREE.CylinderGeometry(0.3, 0.34, 0.12, 12), new THREE.MeshLambertMaterial({ color: 0x3a414c }), 0, 0.06, 0, puck);
    add(new THREE.TorusGeometry(0.24, 0.035, 6, 20), glow, 0, 0.13, 0, puck).rotation.x = Math.PI / 2;
    puck.position.set(dv.cx, 0, dv.cy);
    g.add(puck);
    g.userData.puck = puck;
  } else if (dv.kind === 'mine') {
    // Mina Tectônica: disco blindado com 4 garras e um LED que pisca.
    const dark = new THREE.MeshLambertMaterial({ color: 0x2a2f38 });
    add(new THREE.CylinderGeometry(0.24, 0.3, 0.1, 12), dark, 0, 0.05, 0);
    add(new THREE.CylinderGeometry(0.16, 0.2, 0.08, 10), new THREE.MeshLambertMaterial({ color: 0x5d6673 }), 0, 0.13, 0);
    for (let k = 0; k < 4; k++) {
      const claw = add(new THREE.BoxGeometry(0.08, 0.05, 0.2), dark, Math.cos(k * Math.PI / 2) * 0.3, 0.04, Math.sin(k * Math.PI / 2) * 0.3);
      claw.rotation.y = -k * Math.PI / 2 + Math.PI / 2;
    }
    g.userData.led = add(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3020 }), 0, 0.19, 0);
  } else if (dv.kind === 'tide') {
    // Ressaca: emissor no chão (disco + concha virada para onde manda as
    // ondas) e os arcos de sonar que correm para a frente.
    const dark = new THREE.MeshLambertMaterial({ color: 0x1c2a36 });
    const glow = new THREE.MeshBasicMaterial({ color: 0x4fc3ff });
    const body = new THREE.Group();
    add(new THREE.CylinderGeometry(0.34, 0.4, 0.14, 16), dark, 0, 0.07, 0, body);
    const core = add(new THREE.SphereGeometry(0.14, 12, 8), glow, 0, 0.24, 0, body);
    const dish = add(new THREE.CylinderGeometry(0.32, 0.12, 0.16, 16, 1, true), new THREE.MeshLambertMaterial({ color: 0x2f6f9a, side: THREE.DoubleSide }), 0.16, 0.3, 0, body);
    dish.rotation.z = -Math.PI / 2;
    // Poça d'água em volta.
    const pool = add(new THREE.CircleGeometry(0.8, 28), new THREE.MeshBasicMaterial({ color: 0x1f8fe0, transparent: true, opacity: 0.35, depthWrite: false }), 0, 0.03, 0, body);
    pool.rotation.x = -Math.PI / 2;
    g.add(body);
    const arcs = [];
    for (let k = 0; k < 3; k++) {
      const arc = new THREE.Group();
      for (const [inner, h, o, col] of [[0.86, 0.08, 0.8, 0x4fc3ff], [0.93, 0.5, 0.45, 0xa8e4ff]]) {
        const ring = add(new THREE.RingGeometry(inner, 1, 40, 1, -ARPAO.tideArc, ARPAO.tideArc * 2),
          new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: o, side: THREE.DoubleSide, depthWrite: false }), 0, h, 0, arc);
        ring.rotation.x = -Math.PI / 2;
        ring.userData.base = o;
      }
      arc.visible = false;
      g.add(arc);
      arcs.push(arc);
    }
    // Faixa fraca no chão marcando a área (12 m no cone).
    const lane = add(new THREE.RingGeometry(0.4, ARPAO.tideRange, 40, 1, -ARPAO.tideArc, ARPAO.tideArc * 2),
      new THREE.MeshBasicMaterial({ color: 0x4fc3ff, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false }), 0, 0.02, 0);
    lane.rotation.x = -Math.PI / 2;
    g.userData.core = core;
    g.userData.arcs = arcs;
    g.userData.body = body;
  } else if (dv.kind === 'peacekeeper') {
    // Pacificador: base, anel de energia que gira e haste com luz.
    const dark = new THREE.MeshLambertMaterial({ color: 0x2a2f38 });
    add(new THREE.CylinderGeometry(0.34, 0.42, 0.2, 14), dark, 0, 0.1, 0);
    add(new THREE.CylinderGeometry(0.2, 0.26, 0.5, 12), new THREE.MeshLambertMaterial({ color: 0x5d6673 }), 0, 0.45, 0);
    const ring = add(new THREE.TorusGeometry(0.36, 0.05, 8, 28), new THREE.MeshBasicMaterial({ color: 0x3fd0c9 }), 0, 0.55, 0);
    ring.rotation.x = Math.PI / 2;
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6), dark, 0, 0.95, 0);
    g.userData.tip = add(new THREE.SphereGeometry(0.08, 10, 8), new THREE.MeshBasicMaterial({ color: 0xf26a21 }), 0, 1.22, 0);
    g.userData.ring = ring;
  }
  return g;
}

// Água espirrando: gotas que sobem e caem + anel na água (Mergulho,
// Hidrocanhão). Cada uma some em ~1 s.
const splashes = [];
function spawnSplash(ev) {
  if (splashes.length >= 12) { const old = splashes.shift(); scene.remove(old); disposeMesh(old); }
  const g = new THREE.Group();
  const n = Math.round(40 * (ev.r || 1));
  const pos = new Float32Array(n * 3);
  const vel = [];
  for (let i = 0; i < n; i++) {
    const ang = Math.random() * Math.PI * 2;
    const sp = (0.8 + Math.random() * 2.2) * (ev.r || 1);
    vel.push([Math.cos(ang) * sp, 2.5 + Math.random() * 3.5, Math.sin(ang) * sp]);
  }
  const drops = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0xbfe9ff, size: 0.13, transparent: true, opacity: 0.95, depthWrite: false }));
  drops.geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  drops.frustumCulled = false;
  drops.userData.ownMat = true;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 1, 40),
    new THREE.MeshBasicMaterial({ color: ev.color || 0x3fb4ff, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.06;
  ring.userData.ownMat = true;
  // Buraco de água no chão (poça escura) que se fecha.
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.55, 28),
    new THREE.MeshBasicMaterial({ color: 0x0b3a5c, transparent: true, opacity: 0.85, depthWrite: false }));
  hole.rotation.x = -Math.PI / 2;
  hole.position.y = 0.04;
  hole.userData.ownMat = true;
  // Coluna de água que sobe e desce.
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.42, 1, 14, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x6fcfff, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }));
  column.userData.ownMat = true;
  g.add(drops, ring, hole, column);
  g.position.set(ev.x, 0, ev.y);
  g.userData = { life: 1, r: ev.r || 1, vel, drops, ring, hole, column };
  scene.add(g);
  splashes.push(g);
}
function updateSplashes(dt) {
  for (let i = splashes.length - 1; i >= 0; i--) {
    const g = splashes[i];
    const u = g.userData;
    u.life -= dt;
    const age = 1 - u.life;
    if (u.life <= 0) { scene.remove(g); disposeMesh(g); splashes.splice(i, 1); continue; }
    const pos = u.drops.geometry.attributes.position;
    for (let k = 0; k < u.vel.length; k++) {
      const v = u.vel[k];
      const y = Math.max(0, v[1] * age - 4.9 * age * age);
      pos.setXYZ(k, v[0] * age * 0.6, y, v[2] * age * 0.6);
    }
    pos.needsUpdate = true;
    u.drops.material.opacity = 0.95 * Math.min(1, u.life * 2);
    const rr = 0.3 + age * 1.6 * u.r;
    u.ring.scale.set(rr, rr, 1);
    u.ring.material.opacity = 0.8 * u.life;
    u.hole.scale.setScalar(Math.max(0.01, u.r * (1 - age * 0.9)));
    u.hole.material.opacity = 0.85 * u.life;
    const h = Math.max(0.01, Math.sin(Math.min(1, age * 2.2) * Math.PI) * 1.6 * u.r);
    u.column.scale.set(u.r, h, u.r);
    u.column.position.y = h / 2;
    u.column.material.opacity = 0.7 * u.life;
  }
}

function makeCloneAnchor() {
  const g = new THREE.Group();
  const own = (m) => { m.userData.ownMat = true; g.add(m); return m; };
  const pool = own(new THREE.Mesh(new THREE.CircleGeometry(0.9, 36),
    new THREE.MeshBasicMaterial({ color: 0x1f8fe0, transparent: true, opacity: 0.55, depthWrite: false })));
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.03;
  const tex = vortexTexture();
  const column = own(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.5, 1.7, 20, 1, true),
    new THREE.MeshBasicMaterial({ map: tex, color: 0x6fcfff, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false })));
  column.position.y = 0.85;
  const crest = own(new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.06, 8, 28),
    new THREE.MeshBasicMaterial({ color: 0xe6f7ff, transparent: true, opacity: 0.8, depthWrite: false })));
  crest.rotation.x = Math.PI / 2;
  const ripples = [0, 1, 2].map(() => {
    const r = own(new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 40),
      new THREE.MeshBasicMaterial({ color: 0x8fd8ff, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false })));
    r.rotation.x = -Math.PI / 2;
    r.position.y = 0.05;
    return r;
  });
  const n = 40;
  const bubbles = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0xe6f7ff, size: 0.1, transparent: true, opacity: 0.9, depthWrite: false }));
  bubbles.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  bubbles.frustumCulled = false;
  own(bubbles);
  g.userData = { pool, column, crest, ripples, bubbles };
  scene.add(g);
  return g;
}
function animateCloneAnchor(g, c, t) {
  const u = g.userData;
  g.position.set(c.x, 0, c.y);
  u.column.rotation.y = t * 2.2;
  u.column.scale.set(1 + 0.06 * Math.sin(t * 5), 1 + 0.08 * Math.sin(t * 3), 1 + 0.06 * Math.sin(t * 5));
  u.crest.position.y = 1.7 + 0.08 * Math.sin(t * 4);
  u.crest.rotation.z = t * 3;
  u.ripples.forEach((r, k) => {
    const ph = (t * 0.6 + k / 3) % 1;
    r.scale.setScalar(0.4 + ph * 1.4);
    r.material.opacity = 0.5 * (1 - ph);
  });
  const pos = u.bubbles.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const ph = (i * 0.618 + t * 0.5) % 1;
    const ang = i * 2.4 + t * 1.5;
    const rr = 0.18 + ((i * 0.37) % 1) * 0.3;
    pos.setXYZ(i, Math.cos(ang) * rr, ph * 1.9, Math.sin(ang) * rr);
  }
  pos.needsUpdate = true;
}

function spawnAbilityFx(ev) {
  if (ev.fx === 'zap') { spawnZap(ev); return; }
  if (ev.fx === 'splash') { spawnSplash(ev); return; }
  if (ev.fx === 'pacify') { spawnPacifyRing(ev); return; }
  if (ev.fx === 'cracks') { spawnHitCracks(ev); return; }
  if (ev.fx === 'crumble') { spawnCrumble(ev); return; }
  if (ev.fx === 'inhibit') { spawnInhibitDome(ev); spawnPacifyRing(Object.assign({}, ev, { r: ev.r })); return; }
  if (ev.fx === 'flash') ev = Object.assign({}, ev, { fx: 'burst', r: ev.r || 3 });
  let fxObj = abilityFx.find((f) => f.userData.life <= 0 && f.userData.kind === ev.fx);
  if (!fxObj) {
    if (abilityFx.length >= 24) return;
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    let geo;
    if (ev.fx === 'burst') geo = new THREE.SphereGeometry(1, 16, 10);
    else if (ev.fx === 'cone') geo = new THREE.CircleGeometry(1, 24, -0.55, 1.1);
    else geo = new THREE.BoxGeometry(1, 0.12, 1);
    fxObj = new THREE.Mesh(geo, mat);
    fxObj.userData.kind = ev.fx;
    scene.add(fxObj);
    abilityFx.push(fxObj);
  }
  fxObj.material.color.setHex(ev.color || 0xffffff);
  fxObj.userData.life = fxObj.userData.max = ev.fx === 'burst' ? 0.5 : 0.45;
  fxObj.userData.r = ev.r || 1;
  fxObj.visible = true;
  fxObj.rotation.set(0, 0, 0);
  fxObj.scale.set(1, 1, 1);
  if (ev.fx === 'burst') {
    fxObj.position.set(ev.x, 0.6, ev.y);
  } else if (ev.fx === 'cone') {
    fxObj.position.set(ev.x, 0.08, ev.y);
    fxObj.rotation.set(-Math.PI / 2, 0, -ev.angle);
    fxObj.scale.set(ev.r, ev.r, 1);
  } else {
    // Linha (dash, onda, rajada, salto) entre dois pontos.
    const len = Math.hypot(ev.x1 - ev.x0, ev.y1 - ev.y0) || 0.1;
    fxObj.position.set((ev.x0 + ev.x1) / 2, ev.fx === 'arc' ? 0.9 : 0.35, (ev.y0 + ev.y1) / 2);
    fxObj.rotation.y = -Math.atan2(ev.y1 - ev.y0, ev.x1 - ev.x0);
    fxObj.scale.set(len, ev.wide ? 6 : 2, ev.wide ? 1.8 : 0.35);
  }
}

function syncAbilityScene(dt) {
  if (!round) return;
  const t = round.elapsed;
  const myTeam = round.playerSide || 'attack';
  // Zonas
  const zoneIds = new Set();
  const viewer = focusAgent();
  const insideOrb = viewer && viewer.alive ? round.zones.find((z) => z.kind === 'smoke' && Math.hypot(viewer.x - z.x, viewer.y - z.y) < z.r) : null;
  for (const z of round.zones) {
    zoneIds.add(z.id);
    let m = zoneMeshes.get(z.id);
    if (!m) { m = makeZoneMesh(z); zoneMeshes.set(z.id, m); scene.add(m); }
    m.position.set(z.kind === 'blizzard' ? 0 : z.x, 0, z.kind === 'blizzard' ? 0 : z.y);
    if (m.userData.rebites) { syncRebitesZone(m, z, dt, t, viewer); continue; }
    const left = z.until - t;
    const fadeOut = Math.min(1, left / 0.6);
    if (m.userData.shell) {
      // Cortina: sem pulsar (densa o tempo todo); oca para quem está dentro.
      const inside = insideOrb && insideOrb.id === z.id;
      m.userData.shell.visible = !inside;
      m.userData.wall.visible = inside;
      m.userData.mat.opacity = fadeOut;
      m.userData.wall.material.opacity = 0.35 * fadeOut;
      m.userData.wall.rotation.y = t * 1.7;
    } else if (m.userData.blizzard) {
      // Nevasca: densa o tempo todo; oca para quem está dentro dela.
      m.userData.mat.opacity = fadeOut;
      m.userData.mat.map.offset.x = t * 0.15;
      m.userData.blizzard.visible = !(viewer && viewer.alive && blizzardAt(round, viewer.x, viewer.y) === z);
    } else {
      m.userData.mat.opacity = m.userData.base * fadeOut * (0.9 + 0.1 * Math.sin(t * 4));
    }
    if (m.userData.spin) { m.userData.spin.rotation.y = t * 1.7; m.userData.mat.map.offset.x = t * 0.15; }
    if (m.userData.blizzard) {
      // Só os tiles que a tempestade já alcançou; neve subindo e descendo.
      const inst = m.userData.blizzard;
      const reach = stormReach(round, z);
      const d = m.userData.dummy;
      inst.userData.tiles.forEach(([k, dist], i) => {
        const on = dist <= reach;
        const tx = k % world.width;
        const ty = Math.floor(k / world.width);
        const wob = 0.93 + 0.07 * Math.sin(t * 2 + k);
        d.position.set(tx + 0.5, on ? 1.1 * wob : -5, ty + 0.5);
        d.scale.set(1, on ? wob : 0.01, 1);
        d.updateMatrix();
        inst.setMatrixAt(i, d.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
      const snow = m.userData.snow;
      if (snow) {
        const pos = snow.geometry.attributes.position;
        const keys = snow.userData.seed;
        for (let i = 0; i < pos.count; i++) {
          const k = keys[i % keys.length];
          const dist = z.tiles.get(k);
          const tx = k % world.width;
          const ty = Math.floor(k / world.width);
          const ph = (i * 0.618) % 1;
          const fall = (ph + t * 0.35) % 1;
          const on = dist <= reach;
          pos.setXYZ(i, tx + ((i * 0.37) % 1) + Math.sin(t * 2 + i) * 0.25, on ? 2.8 * (1 - fall) : -5, ty + ((i * 0.71) % 1) + Math.cos(t * 1.7 + i) * 0.25);
        }
        pos.needsUpdate = true;
      }
    }
  }
  for (const [id, m] of zoneMeshes) {
    if (!zoneIds.has(id)) { scene.remove(m); disposeMesh(m); zoneMeshes.delete(id); }
  }
  // Objetos (minas só aparecem para o time de quem colocou)
  const devIds = new Set();
  for (const dv of round.devices) {
    devIds.add(dv.id);
    let m = deviceMeshes.get(dv.id);
    if (!m) { m = makeDeviceMesh(dv); deviceMeshes.set(dv.id, m); scene.add(m); }
    if (dv.kind === 'coffin') {
      syncCoffin(m, dv, t);
    } else if (dv.kind === 'bear' || dv.kind === 'dragonfly') {
      syncVexDevice(m, dv, dt, t);
    } else if (dv.kind === 'turret') {
      m.position.set(dv.x, 0, dv.y);
      m.rotation.y = Math.PI / 2 - dv.angle;
      if (m.userData.animate) m.userData.animate(dt);
    } else if (dv.kind === 'mine') {
      m.position.set(dv.x, 0, dv.y);
      m.visible = dv.team === myTeam;
      if (m.userData.led) m.userData.led.visible = Math.sin(t * 6) > 0;
    } else if (dv.kind === 'wall') {
      // Sobe do chão em 0,45 s depois que o mecanismo cai.
      const k = Math.max(0.02, Math.min(1, (t - (dv.born || 0) - 0.15) / 0.45));
      if (m.userData.blocks) m.userData.blocks.scale.set(1, k, 1);
    } else if (dv.kind === 'tide') {
      // Ressaca: todos veem as ondas; o emissor, quem tem visão dele.
      m.position.set(dv.x, 0, dv.y);
      m.rotation.y = -dv.angle;
      m.userData.body.visible = visibleToMe(dv.x, dv.y, dv.team);
      const fade = Math.min(1, (dv.until - t) / 0.6 + 0.3);
      m.userData.core.scale.setScalar(1 + 0.35 * Math.max(0, Math.sin((t - dv.born) * Math.PI * 2 / ARPAO.tidePulse)));
      m.userData.arcs.forEach((arc, k) => {
        const pl = dv.pulses[k];
        arc.visible = !!pl;
        if (!pl) return;
        const r = Math.max(0.3, pl.r);
        const k2 = 1 - pl.r / ARPAO.tideRange;
        arc.children.forEach((ring, j) => {
          const rr = Math.max(0.2, r - j * 0.35);
          ring.scale.set(rr, rr, 1);
          ring.material.opacity = ring.userData.base * (0.25 + 0.75 * k2) * fade;
        });
      });
    } else if (dv.kind === 'peacekeeper') {
      m.position.set(dv.x, 0, dv.y);
      m.visible = visibleToMe(dv.x, dv.y, dv.team);
      const left = dv.fireAt - t;
      let dome = peaceDomes.get(dv.id);
      if (!dome) {
        dome = makePeaceDome(dv.r, dv.team === myTeam ? 0x3fd0c9 : 0xff5a3c, false);
        scene.add(dome);
        peaceDomes.set(dv.id, dome);
      }
      dome.position.set(dv.x, 0, dv.y);
      animatePeaceDome(dome, t, left);
      if (m.userData.ring) m.userData.ring.rotation.z = t * (2 + (10 - left) * 0.8);
      if (m.userData.tip) m.userData.tip.visible = Math.sin(t * (4 + (10 - left) * 1.5)) > 0;
    }
  }
  for (const [id, m] of deviceMeshes) {
    if (!devIds.has(id)) { scene.remove(m); if (!m.userData.sharedRoot) disposeMesh(m); deviceMeshes.delete(id); }
  }
  for (const [id, d] of peaceDomes) {
    if (!devIds.has(id)) { scene.remove(d); disposeMesh(d); peaceDomes.delete(id); }
  }
  // Efeitos rápidos
  for (const f of abilityFx) {
    if (f.userData.life <= 0) { f.visible = false; continue; }
    f.userData.life -= dt;
    const k = 1 - Math.max(0, f.userData.life) / f.userData.max;
    if (f.userData.kind === 'burst') f.scale.setScalar(f.userData.r * (0.3 + 0.7 * k));
    f.material.opacity = 0.75 * (1 - k);
  }
  // Inimigos marcados (anel vermelho) e Sobrecarga (anel amarelo)
  round.agents.forEach((a, i) => {
    let ring = markRings[i];
    if (!ring) {
      ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 6), new THREE.MeshBasicMaterial({ color: 0xff4040, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2;
      scene.add(ring);
      markRings[i] = ring;
    }
    const marked = a.alive && a.team !== myTeam && a.markedUntil > t;
    const boosted = a.alive && a.boostUntil > t;
    ring.visible = marked || boosted;
    if (ring.visible) {
      ring.material.color.setHex(marked ? 0xff4040 : 0xffd24a);
      ring.position.set(a.x, 0.05, a.y);
      ring.rotation.z = t * 2;
    }
  });
  // Clone de água: marca o ponto para onde o Arpão volta (poça, coluna de
  // água girando, bolhas e ondinhas no chão).
  const cloned = round.agents.find((a) => a.alive && a.clone && (a.team === myTeam || a.isPlayer));
  if (!cloneMarker) cloneMarker = makeCloneAnchor();
  cloneMarker.visible = !!cloned;
  if (cloned) animateCloneAnchor(cloneMarker, cloned.clone, t);
}
