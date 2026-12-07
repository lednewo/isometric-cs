'use strict';
// Rebites na cena: túnel (de fora: tubo de teto redondo com rachaduras de
// lava; de dentro: só o corredor), rachaduras grossas de lava do Martelete,
// rocha vulcânica e prisão de rocha da Prisão Infernal, Sumidouro de lava
// borbulhando (quem fica parado afunda até a cintura), náusea na tela e a
// câmera que abre o mapa na mira da ultimate. Ordem de carga: index.html.

const REB_CONCRETE = 0x9c968a;
const REB_DIRT = 0x7a6a55;
const REB_BASALT = 0x2e2a27;
const REB_LAVA = 0xff5a1f;
const REB_LAVA_HOT = 0xffb23d;
const rebCracks = []; // rachaduras no chão (somem sozinhas)
const rebDebris = []; // pedaços de cimento voando
let rebAimRing = null; // anel do Sumidouro na mira (só para o jogador)
let rebZoom = 1;

function rebMat(color, opts) {
  const m = new THREE.MeshLambertMaterial(Object.assign({ color }, opts || {}));
  return m;
}

function own(mesh) {
  mesh.userData.ownMat = true;
  return mesh;
}

function lavaMat(color, opacity) {
  return new THREE.MeshBasicMaterial({ color: color || REB_LAVA, transparent: opacity != null, opacity: opacity != null ? opacity : 1, depthWrite: opacity == null });
}

/** Veio de lava em 3D (tubo fino ao longo dos pontos). */
function lavaVein(points, radius, color) {
  const curve = new THREE.CatmullRomCurve3(points);
  return own(new THREE.Mesh(new THREE.TubeGeometry(curve, points.length * 4, radius, 4, false), lavaMat(color)));
}

/**
 * Rachadura no chão como faixa (com largura de verdade, não linha de 1 px):
 * afina de w0 até w1. `pts` são pontos {x, z} no plano do chão. Cada trecho
 * são 6 vértices, então dá para "abrir" a rachadura com setDrawRange.
 */
function crackRibbon(pts, w0, w1, mat, y) {
  const n = pts.length - 1;
  const pos = new Float32Array(n * 18);
  const side = (i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(n, i + 1)];
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const w = (w0 + (w1 - w0) * (i / n)) / 2;
    return { x: (-(b.z - a.z) / len) * w, z: ((b.x - a.x) / len) * w };
  };
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const q = pts[i + 1];
    const s0 = side(i);
    const s1 = side(i + 1);
    const v = [p.x + s0.x, p.z + s0.z, p.x - s0.x, p.z - s0.z, q.x + s1.x, q.z + s1.z, q.x - s1.x, q.z - s1.z];
    [[0, 1], [4, 5], [2, 3], [2, 3], [4, 5], [6, 7]].forEach(([xi, zi], k) => {
      pos[i * 18 + k * 3] = v[xi];
      pos[i * 18 + k * 3 + 1] = y || 0;
      pos[i * 18 + k * 3 + 2] = v[zi];
    });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = own(new THREE.Mesh(geo, mat));
  m.userData.n = n;
  m.userData.ribbon = true;
  return m;
}

/** Fenda de lava no chão: borda escura por baixo e lava por cima. */
function lavaCrack(g, pts, w0, w1, list) {
  const crust = crackRibbon(pts, w0, w1 * 0.6 + 0.02, new THREE.MeshBasicMaterial({ color: 0x1a0d08, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide }), 0);
  const lava = crackRibbon(pts, w0 * 0.5, w1 * 0.3, new THREE.MeshBasicMaterial({ color: REB_LAVA, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide }), 0.004);
  const core = crackRibbon(pts, w0 * 0.18, 0.005, new THREE.MeshBasicMaterial({ color: REB_LAVA_HOT, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide }), 0.008);
  [crust, lava, core].forEach((m) => { g.add(m); list.push(m); });
}

// ── Zonas: túnel e Sumidouro ──────────────────────────────────────

function makeRebitesZone(z) {
  const g = new THREE.Group();
  g.userData.rebites = z.kind;
  if (z.kind === 'tunnel') {
    // Tudo é montado de 0 a len no eixo x local; `dig` sobe do chão.
    const dig = new THREE.Group();
    dig.position.x = -z.len / 2;
    g.add(dig);
    const r = z.w / 2;
    // De fora: meio-cilindro de terra batida com costelas de concreto.
    const roof = new THREE.Group();
    const shell = own(new THREE.Mesh(new THREE.CylinderGeometry(r, r, z.len, 20, 1, true, 0, Math.PI), rebMat(REB_DIRT, { side: THREE.DoubleSide })));
    shell.rotation.z = Math.PI / 2; // eixo do cilindro ao longo do túnel (x); a metade de cima é o teto
    shell.position.x = z.len / 2;
    roof.add(shell);
    for (let x = 0.4; x < z.len; x += 1.6) {
      const rib = own(new THREE.Mesh(new THREE.TorusGeometry(r + 0.03, 0.09, 6, 16, Math.PI), rebMat(REB_CONCRETE)));
      rib.rotation.y = Math.PI / 2;
      rib.position.x = x;
      roof.add(rib);
    }
    // Bocas com moldura de basalto e um anel de lava por dentro.
    [0, z.len].forEach((x) => {
      const arch = own(new THREE.Mesh(new THREE.TorusGeometry(r + 0.06, 0.14, 6, 18, Math.PI), rebMat(REB_BASALT, { flatShading: true })));
      arch.rotation.y = Math.PI / 2;
      arch.position.x = x;
      roof.add(arch);
      const hot = own(new THREE.Mesh(new THREE.TorusGeometry(r - 0.07, 0.035, 4, 18, Math.PI), lavaMat()));
      hot.rotation.y = Math.PI / 2;
      hot.position.x = x;
      roof.add(hot);
    });
    // Rachaduras de lava no teto: veios que andam ao longo do tubo.
    for (let c = 0; c < Math.max(4, Math.round(z.len * 0.9)); c++) {
      let x = Math.random() * z.len;
      let th = 0.35 + Math.random() * (Math.PI - 0.7);
      const dir = Math.random() < 0.5 ? -1 : 1;
      const pts = [];
      for (let k = 0; k < 5 + Math.floor(Math.random() * 3); k++) {
        pts.push(new THREE.Vector3(Math.max(0, Math.min(z.len, x)), (r + 0.015) * Math.sin(th), (r + 0.015) * Math.cos(th)));
        x += dir * (0.22 + Math.random() * 0.3);
        th = Math.max(0.2, Math.min(Math.PI - 0.2, th + (Math.random() - 0.5) * 0.5));
      }
      roof.add(lavaVein(pts, 0.028 + Math.random() * 0.02));
    }
    dig.add(roof);
    // De dentro: só o corredor (chão batido e muretas com luzinhas).
    const corridor = new THREE.Group();
    const floor = own(new THREE.Mesh(new THREE.PlaneGeometry(z.len, z.w), rebMat(0x5a4c3c)));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(z.len / 2, 0.035, 0);
    corridor.add(floor);
    [-1, 1].forEach((k) => {
      const wall = own(new THREE.Mesh(new THREE.BoxGeometry(z.len, 0.7, 0.14), rebMat(REB_CONCRETE)));
      wall.position.set(z.len / 2, 0.35, k * (r - 0.07));
      corridor.add(wall);
      for (let x = 0.8; x < z.len; x += 2.4) {
        const lamp = own(new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), lavaMat(REB_LAVA_HOT)));
        lamp.position.set(x, 0.6, k * (r - 0.16));
        corridor.add(lamp);
      }
    });
    // Rachaduras de lava no chão do corredor.
    for (let c = 0; c < Math.max(3, Math.round(z.len * 0.6)); c++) {
      let x = Math.random() * z.len;
      let y = (Math.random() - 0.5) * (z.w - 0.8);
      const pts = [];
      for (let k = 0; k < 6; k++) {
        pts.push(new THREE.Vector3(Math.max(0, Math.min(z.len, x)), 0.045, y));
        x += 0.25 + Math.random() * 0.25;
        y = Math.max(-r + 0.3, Math.min(r - 0.3, y + (Math.random() - 0.5) * 0.4));
      }
      corridor.add(lavaVein(pts, 0.03));
    }
    corridor.visible = false;
    dig.add(corridor);
    g.userData.dig = dig;
    g.userData.roof = roof;
    g.userData.corridor = corridor;
    g.rotation.y = -z.angle;
    return g;
  }
  // Sumidouro: o chão derrete e vira lava — poça laranja com borda de crosta
  // escura, redemoinhos, placas de crosta boiando, bolhas que estouram e brasas.
  const mud = own(new THREE.Mesh(new THREE.CircleGeometry(z.r, 48), lavaMat(0xe0471a)));
  mud.rotation.x = -Math.PI / 2;
  mud.position.y = 0.04;
  g.add(mud);
  const hot = own(new THREE.Mesh(new THREE.CircleGeometry(z.r * 0.55, 40), lavaMat(0xff7a2a, 0.85)));
  hot.rotation.x = -Math.PI / 2;
  hot.position.y = 0.045;
  g.add(hot);
  const rim = own(new THREE.Mesh(new THREE.RingGeometry(z.r - 0.22, z.r + 0.08, 48), new THREE.MeshBasicMaterial({ color: 0x2a140a, side: THREE.DoubleSide })));
  rim.rotation.x = -Math.PI / 2;
  rim.position.y = 0.05;
  g.add(rim);
  const swirls = [0.3, 0.55, 0.8].map((k, i) => {
    const sw = own(new THREE.Mesh(new THREE.RingGeometry(z.r * k - 0.07, z.r * k, 40, 1, 0, Math.PI * 1.3),
      new THREE.MeshBasicMaterial({ color: i % 2 ? 0x9e2a0c : REB_LAVA_HOT, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false })));
    sw.rotation.x = -Math.PI / 2;
    sw.position.y = 0.055;
    g.add(sw);
    return sw;
  });
  // Placas de crosta escura boiando e girando devagar.
  const plates = [];
  for (let i = 0; i < 9; i++) {
    const pl = own(new THREE.Mesh(new THREE.CircleGeometry(0.22 + (i % 3) * 0.1, 5), new THREE.MeshBasicMaterial({ color: 0x3a1c10, side: THREE.DoubleSide })));
    pl.rotation.x = -Math.PI / 2;
    pl.userData.a = i * 0.7;
    pl.userData.rr = z.r * (0.25 + 0.6 * ((i * 0.41) % 1));
    pl.position.y = 0.058;
    g.add(pl);
    plates.push(pl);
  }
  // Bolhas de lava: crescem, estouram e soltam um anel.
  const bubbles = [];
  for (let i = 0; i < 22; i++) {
    const b = own(new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), lavaMat(i % 3 ? 0xff8a2a : REB_LAVA_HOT)));
    const ang = i * 2.4;
    const rr = z.r * (0.1 + 0.82 * ((i * 0.37) % 1));
    b.position.set(Math.cos(ang) * rr, 0.05, Math.sin(ang) * rr);
    b.userData.ph = (i * 0.29) % 1;
    b.userData.speed = 0.5 + ((i * 0.53) % 1) * 0.5;
    const pop = own(new THREE.Mesh(new THREE.RingGeometry(0.12, 0.2, 16), new THREE.MeshBasicMaterial({ color: REB_LAVA_HOT, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })));
    pop.rotation.x = -Math.PI / 2;
    pop.position.set(b.position.x, 0.062, b.position.z);
    g.add(b, pop);
    b.userData.pop = pop;
    bubbles.push(b);
  }
  // Brasas subindo da lava.
  const nEmb = 30;
  const embers = own(new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: REB_LAVA_HOT, size: 0.12, transparent: true, opacity: 0.9, depthWrite: false })));
  embers.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nEmb * 3), 3));
  embers.frustumCulled = false;
  g.add(embers);
  // Chão que derrete: um disco cor de chão por cima que some no começo.
  const ground = own(new THREE.Mesh(new THREE.CircleGeometry(z.r + 0.1, 48), new THREE.MeshBasicMaterial({ color: 0x6b6258, transparent: true, opacity: 1, depthWrite: false })));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0.07;
  g.add(ground);
  g.userData.swirls = swirls;
  g.userData.bubbles = bubbles;
  g.userData.plates = plates;
  g.userData.embers = embers;
  g.userData.ground = ground;
  g.userData.mud = mud;
  g.userData.hot = hot;
  g.userData.r = z.r;
  return g;
}

/** Anima as zonas do Rebites (chamado por syncAbilityScene). */
function syncRebitesZone(m, z, dt, t, viewer) {
  const age = t - z.born;
  const left = z.until - t;
  if (z.kind === 'tunnel') {
    // O túnel inteiro surge do chão em 0,45 s (sobe passando um pouco e
    // assenta, tremendo), soltando pedaços de terra e rocha pelos lados; no
    // fim, afunda de volta.
    const r = z.w / 2;
    const k = Math.min(1, age / 0.45);
    const rise = k < 1 ? 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2) : 1;
    const sink = Math.min(1, Math.max(0, left / 0.5));
    const dig = m.userData.dig;
    dig.position.y = -(r + 0.2) * (1 - Math.min(rise, 1.08) * sink);
    dig.rotation.x = k < 1 ? Math.sin(t * 70) * 0.012 * (1 - k) : 0;
    if (!m.userData.burst) {
      m.userData.burst = true;
      for (let d = 0.5; d < z.len; d += 1.4) {
        for (const side of [-1, 1]) {
          spawnCrumble({ x: z.x0 + z.dx * d - z.dy * side * (r + 0.1), y: z.y0 + z.dy * d + z.dx * side * (r + 0.1), r: 0.5 });
        }
      }
    }
    const inside = viewer && viewer.alive && inTunnel(z, viewer.x, viewer.y);
    m.userData.roof.visible = !inside;
    m.userData.corridor.visible = !!inside;
    return;
  }
  // Derrete do centro para fora em 0,9 s; no fim esfria e encolhe.
  const grow = Math.min(1, age / 0.9) * Math.min(1, Math.max(0, left / 0.6));
  const ease = 1 - (1 - grow) * (1 - grow);
  m.scale.set(ease, 1, ease);
  m.userData.ground.material.opacity = Math.max(0, 1 - age / 0.9);
  m.userData.swirls.forEach((sw, i) => { sw.rotation.z = t * (0.4 + i * 0.25) * (i % 2 ? -1 : 1); });
  m.userData.plates.forEach((pl, i) => {
    const a = pl.userData.a + t * 0.12 * (i % 2 ? -1 : 1);
    pl.position.x = Math.cos(a) * pl.userData.rr;
    pl.position.z = Math.sin(a) * pl.userData.rr;
    pl.rotation.z = t * 0.3 + i;
  });
  m.userData.bubbles.forEach((b) => {
    const ph = (b.userData.ph + t * 0.7 * b.userData.speed) % 1;
    const k = Math.sin(Math.min(1, ph / 0.85) * Math.PI * 0.5);
    b.scale.set(0.3 + k * 1.1, 0.2 + k * 1.5, 0.3 + k * 1.1);
    b.visible = ph < 0.85;
    const pop = b.userData.pop;
    const pk = ph >= 0.85 ? (ph - 0.85) / 0.15 : -1;
    pop.material.opacity = pk >= 0 ? 0.9 * (1 - pk) : 0;
    pop.scale.setScalar(pk >= 0 ? 1 + pk * 2.5 : 1);
  });
  const pos = m.userData.embers.geometry.attributes.position;
  for (let k = 0; k < pos.count; k++) {
    const ph = (k * 0.137 + t * 0.35) % 1;
    const a = k * 2.399;
    const rr = m.userData.r * ((k * 0.61) % 1) * 0.9;
    pos.setXYZ(k, Math.cos(a) * rr + Math.sin(t + k) * 0.08, 0.1 + ph * 1.6, Math.sin(a) * rr);
  }
  pos.needsUpdate = true;
  m.userData.hot.material.opacity = 0.7 + 0.2 * Math.sin(t * 2.4);
  m.userData.mud.position.y = 0.04 + 0.01 * Math.sin(t * 3);
}

// ── Martelete: rachaduras e poeira ────────────────────────────────

/** Rachaduras grossas de lava em leque saindo do pé do Rebites na direção da pisada. */
function spawnQuakeCracks(ev) {
  const g = new THREE.Group();
  g.position.set(ev.x, 0.045, ev.y);
  g.rotation.y = -ev.angle;
  const lines = [];
  for (let b = -2; b <= 2; b++) {
    const pts = [];
    let x = 0.3;
    let y = 0;
    const dir = b * (REBITES.quakeCone / 2.2);
    pts.push({ x, z: y });
    while (x < REBITES.quakeRange) {
      const step = 0.6 + Math.random() * 0.5;
      x += step * Math.cos(dir);
      y += step * Math.sin(dir) + (Math.random() - 0.5) * 0.5;
      pts.push({ x, z: y });
    }
    // A do meio é a mais grossa; todas afinam até a ponta.
    lavaCrack(g, pts, b === 0 ? 0.62 : 0.44, 0.08, lines);
    // Galhos curtos saindo da rachadura.
    for (let j = 3; j < pts.length - 2; j += 4 + Math.floor(Math.random() * 3)) {
      const p0 = pts[j];
      const br = [p0];
      let bx = p0.x;
      let bz = p0.z;
      const ang = dir + (Math.random() < 0.5 ? -1 : 1) * (0.6 + Math.random() * 0.5);
      for (let k = 0; k < 3; k++) {
        bx += Math.cos(ang) * 0.45;
        bz += Math.sin(ang) * 0.45 + (Math.random() - 0.5) * 0.2;
        br.push({ x: bx, z: bz });
      }
      const sub = [];
      lavaCrack(g, br, 0.22, 0.03, sub);
      sub.forEach((m) => { m.userData.startAt = Math.hypot(p0.x, p0.z); lines.push(m); });
    }
  }
  lines.forEach((l) => { l.geometry.setDrawRange(0, 0); });
  // Poeira levantando na frente.
  const n = 50;
  const dust = own(new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0xb9a888, size: 0.2, transparent: true, opacity: 0.8, depthWrite: false })));
  dust.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  dust.frustumCulled = false;
  g.add(dust);
  g.userData = { lines, dust, born: round ? round.elapsed : 0, life: 3 };
  scene.add(g);
  rebCracks.push(g);
}

/** Rachadura de lava em estrela no chão de quem levou o abalo. */
function spawnHitCracks(ev) {
  const g = new THREE.Group();
  g.position.set(ev.x, 0.05, ev.y);
  const lines = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.random() * 0.4;
    const pts = [{ x: 0, z: 0 }];
    let x = 0;
    let y = 0;
    for (let k = 0; k < 3; k++) {
      x += Math.cos(a + (Math.random() - 0.5) * 0.6) * 0.35;
      y += Math.sin(a + (Math.random() - 0.5) * 0.6) * 0.35;
      pts.push({ x, z: y });
    }
    lavaCrack(g, pts, 0.24, 0.03, lines);
  }
  g.userData = { lines, born: round ? round.elapsed : 0, life: 2, star: true };
  scene.add(g);
  rebCracks.push(g);
}

/** Pedaços de rocha vulcânica voando (rocha se despedaçando, prisão quebrando). */
function spawnCrumble(ev) {
  const n = ev.r > 1 ? 16 : 10;
  for (let i = 0; i < n; i++) {
    const s = 0.06 + Math.random() * 0.12;
    const m = own(new THREE.Mesh(new THREE.BoxGeometry(s, s, s), i % 3 ? rebMat(REB_BASALT, { flatShading: true }) : lavaMat(REB_LAVA)));
    const a = Math.random() * Math.PI * 2;
    const v = 1 + Math.random() * 2.5;
    m.position.set(ev.x, ev.r > 1 ? 0.4 + Math.random() * 1.4 : 0.9, ev.y);
    m.userData = { vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: 1.5 + Math.random() * 2.5, life: 0.9, ownMat: true };
    scene.add(m);
    rebDebris.push(m);
  }
}

// ── Prisão Infernal: rocha vulcânica e a prisão de rocha ─────────

function makeCementProj(p, g) {
  // Rocha vulcânica: pedra de basalto facetada com rachaduras de lava nas arestas.
  const geo = new THREE.IcosahedronGeometry(0.19, 0);
  const rock = own(new THREE.Mesh(geo, rebMat(REB_BASALT, { flatShading: true })));
  g.add(rock);
  const veins = own(new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: REB_LAVA })));
  veins.scale.setScalar(1.02);
  rock.add(veins);
  const core = own(new THREE.Mesh(new THREE.SphereGeometry(0.21, 8, 6), lavaMat(REB_LAVA, 0.25)));
  g.add(core);
  g.userData.cement = rock;
  g.userData.cementBand = core;
}

function animateCementProj(m, p, t) {
  if (!m.userData.cement) return;
  m.userData.cement.rotation.set(t * 7, t * 5, 0);
  m.userData.cementBand.material.opacity = 0.18 + 0.12 * Math.sin(t * 20);
}

/** Prisão: rocha vulcânica que sobe do chão e envolve quem foi pego, com veios de lava. */
function makeCoffin() {
  const g = new THREE.Group();
  const wrap = new THREE.Group();
  g.add(wrap);
  const geo = new THREE.DodecahedronGeometry(0.62, 0);
  const block = own(new THREE.Mesh(geo, rebMat(REB_BASALT, { flatShading: true })));
  block.scale.set(0.9, 1.55, 0.9);
  block.position.y = 0.95;
  wrap.add(block);
  const edges = own(new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: REB_LAVA, transparent: true, opacity: 0.9 })));
  edges.scale.set(0.91, 1.56, 0.91);
  edges.position.y = 0.95;
  wrap.add(edges);
  // Veios de lava descendo pela rocha e uma poça de lava em volta da base.
  for (let v = 0; v < 5; v++) {
    const a = v * 1.26;
    const pts = [];
    for (let k = 0; k < 5; k++) {
      const rr = 0.5 - Math.abs(k - 2) * 0.04;
      const aa = a + (Math.random() - 0.5) * 0.3;
      pts.push(new THREE.Vector3(Math.cos(aa) * rr, 1.65 - k * 0.36, Math.sin(aa) * rr));
    }
    wrap.add(lavaVein(pts, 0.035));
  }
  const pool = own(new THREE.Mesh(new THREE.RingGeometry(0.45, 0.75, 24), new THREE.MeshBasicMaterial({ color: 0xe0471a, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })));
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.04;
  g.add(pool);
  // Rachaduras que aparecem conforme os aliados do preso atiram na rocha.
  const cracks = [];
  for (let i = 0; i < 5; i++) {
    const pts = [];
    let x = (Math.random() - 0.5) * 0.6;
    let y = 0.3 + Math.random() * 1.2;
    pts.push(new THREE.Vector3(x, y, 0.5));
    for (let k = 0; k < 4; k++) {
      x += (Math.random() - 0.5) * 0.25;
      y += (Math.random() - 0.3) * 0.25;
      pts.push(new THREE.Vector3(x, y, 0.5));
    }
    const line = lavaVein(pts, 0.03, REB_LAVA_HOT);
    line.visible = false;
    wrap.add(line);
    cracks.push(line);
  }
  g.userData = { wrap, cracks, edges, pool, sharedRoot: false };
  return g;
}

function syncCoffin(m, dv, t) {
  m.visible = visibleToMe(dv.x, dv.y, dv.team) || (round.agents[dv.targetId] && round.agents[dv.targetId].team === round.playerSide);
  m.position.set(dv.x, 0, dv.y);
  // Envolvendo: a rocha sobe dos pés até cobrir em 0,5 s.
  const k = Math.min(1, (t - dv.born) / 0.5);
  const ease = 1 - (1 - k) * (1 - k);
  m.userData.wrap.scale.set(1 + 0.15 * (1 - ease), Math.max(0.02, ease), 1 + 0.15 * (1 - ease));
  const dmg = 1 - dv.hp / REBITES.coffinHp;
  m.userData.cracks.forEach((c, i) => { c.visible = dmg > (i + 1) / 6; });
  // A lava pulsa (queimando quem está preso).
  m.userData.edges.material.opacity = 0.65 + 0.35 * Math.sin(t * 7);
  m.userData.pool.scale.setScalar(ease);
  // Treme nos últimos 0,6 s antes de soltar.
  const left = dv.until - t;
  m.position.x += left < 0.6 ? Math.sin(t * 60) * 0.03 : 0;
}

// ── Câmera e mira do Sumidouro ────────────────────────────────────

/** Ponto da câmera e zoom: na mira do Sumidouro, abre o mapa inteiro. */
function rebitesCamera(focus) {
  const aiming = focus && focus.isPlayer && focus.sinkAim;
  const want = aiming ? Math.min(1, CAMERA.view / ((world.width + world.height) * 0.62)) : 1;
  rebZoom += (want - rebZoom) * 0.12;
  if (Math.abs(rebZoom - want) < 0.002) rebZoom = want;
  if (camera.zoom !== rebZoom) { camera.zoom = rebZoom; camera.updateProjectionMatrix(); }
  return aiming ? { x: world.width / 2, z: world.height / 2 } : null;
}

function syncRebitesScene(dt) {
  if (!round) return;
  const t = round.elapsed;
  // Rachaduras do Martelete: abrem acompanhando a onda e somem.
  for (let i = rebCracks.length - 1; i >= 0; i--) {
    const g = rebCracks[i];
    const age = t - g.userData.born;
    const fade = Math.max(0, 1 - Math.max(0, age - (g.userData.life - 0.8)) / 0.8);
    g.userData.lines.forEach((l) => {
      if (!g.userData.star) {
        // A rachadura abre junto com a onda (galhos só quando a onda chega neles).
        const reach = age * REBITES.quakeSpeed - (l.userData.startAt || 0);
        l.geometry.setDrawRange(0, 6 * Math.max(0, Math.min(l.userData.n, Math.ceil(reach / 0.85))));
      }
      l.material.opacity = 0.95 * fade;
    });
    if (g.userData.dust) {
      const pos = g.userData.dust.geometry.attributes.position;
      const front = Math.min(REBITES.quakeRange, age * REBITES.quakeSpeed);
      for (let k = 0; k < pos.count; k++) {
        const ang = (((k * 0.618) % 1) * 2 - 1) * REBITES.quakeCone;
        const rr = Math.max(0.3, front - ((k * 0.37) % 1) * 1.5);
        const h = Math.abs(Math.sin(age * 6 + k)) * 0.6;
        pos.setXYZ(k, Math.cos(ang) * rr, h, Math.sin(ang) * rr);
      }
      pos.needsUpdate = true;
      g.userData.dust.material.opacity = 0.8 * Math.max(0, 1 - age / 1.6);
    }
    if (age >= g.userData.life) { scene.remove(g); disposeMesh(g); rebCracks.splice(i, 1); }
  }
  // Pedaços de rocha.
  for (let i = rebDebris.length - 1; i >= 0; i--) {
    const m = rebDebris[i];
    const u = m.userData;
    u.life -= dt;
    u.vy -= 9.8 * dt;
    m.position.x += u.vx * dt;
    m.position.z += u.vz * dt;
    m.position.y = Math.max(0.05, m.position.y + u.vy * dt);
    m.rotation.x += dt * 8;
    if (u.life <= 0) { scene.remove(m); disposeMesh(m); rebDebris.splice(i, 1); }
  }
  // Mira do Sumidouro: anel no ponto escolhido (só o jogador vê).
  const me = round.agents.find((a) => a.isPlayer);
  const aim = me && me.sinkAim && me.sinkAim.x != null ? me.sinkAim : null;
  if (aim && !rebAimRing) {
    rebAimRing = new THREE.Group();
    const ring = own(new THREE.Mesh(new THREE.RingGeometry(REBITES.sinkR - 0.15, REBITES.sinkR, 48), new THREE.MeshBasicMaterial({ color: REB_LAVA, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthTest: false })));
    ring.rotation.x = -Math.PI / 2;
    const fill = own(new THREE.Mesh(new THREE.CircleGeometry(REBITES.sinkR, 48), new THREE.MeshBasicMaterial({ color: 0xe0471a, transparent: true, opacity: 0.3, depthTest: false })));
    fill.rotation.x = -Math.PI / 2;
    rebAimRing.add(ring, fill);
    rebAimRing.renderOrder = 12;
    scene.add(rebAimRing);
  }
  if (rebAimRing) {
    rebAimRing.visible = !!aim;
    if (aim) {
      rebAimRing.position.set(aim.x, 0.1, aim.y);
      rebAimRing.scale.setScalar(1 + 0.04 * Math.sin(t * 6));
    }
  }
  // Martelete: náusea na tela de quem levou (só a imagem do jogo balança).
  const focus = focusAgent();
  const el = renderer && renderer.domElement;
  if (el && el.style) {
    const q = focus && focus.alive && focus.quakeUntil > t ? Math.min(1, (focus.quakeUntil - t) / 0.8) : 0;
    if (q > 0) {
      el.style.transform = `rotate(${(Math.sin(t * 2.1) * 2.2 * q).toFixed(2)}deg) scale(${(1.04 + 0.02 * Math.sin(t * 3.3)).toFixed(3)}) skewX(${(Math.sin(t * 1.7) * 3 * q).toFixed(2)}deg)`;
      el.style.filter = `blur(${(1.2 * q).toFixed(2)}px) hue-rotate(${(Math.sin(t * 1.3) * 25 * q).toFixed(0)}deg) saturate(${(1 + 0.5 * q).toFixed(2)})`;
      if (el.dataset) el.dataset.nausea = '1';
    } else if (el.dataset && el.dataset.nausea) {
      el.style.transform = '';
      el.style.filter = '';
      delete el.dataset.nausea;
    }
  }
}

/** Visão de dentro do túnel: só o corredor (o resto da névoa fica escuro). */
function tunnelFogClip(ctx, team) {
  const focus = focusAgent();
  if (!focus || !focus.alive || focus.team !== team) return;
  const z = tunnelAt(round, focus.x, focus.y);
  if (!z) return;
  const hw = z.w / 2;
  const nx = -z.dy;
  const ny = z.dx;
  const ex = z.x0 + z.dx * z.len;
  const ey = z.y0 + z.dy * z.len;
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.rect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.moveTo((z.x0 + nx * hw) * FOG_PX, (z.y0 + ny * hw) * FOG_PX);
  ctx.lineTo((ex + nx * hw) * FOG_PX, (ey + ny * hw) * FOG_PX);
  ctx.lineTo((ex - nx * hw) * FOG_PX, (ey - ny * hw) * FOG_PX);
  ctx.lineTo((z.x0 - nx * hw) * FOG_PX, (z.y0 - ny * hw) * FOG_PX);
  ctx.closePath();
  ctx.fill('evenodd');
  ctx.restore();
}
