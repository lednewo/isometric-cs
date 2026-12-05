'use strict';
// Vex na cena: Drone Libélula, Ursa Menor, Pássaro Inibidor (cúpula verde),
// Ursa Maior (aura de urso e fogo verde) e o rastro de fogo. Ordem de carga: index.html.

const VEX_GREEN = 0x56f08a;
const vexAuras = new Map(); // id do agente → aura da Ursa Maior
const inhibitDomes = []; // cúpulas verdes do Pássaro Inibidor (somem sozinhas)

/** Drone Libélula: o drone guardado (drone_suporte.js), em verde e visível. */
function makeVexDrone() {
  const root = new THREE.Group();
  const P = AgentModels.parts;
  const body = new THREE.Group();
  body.scale.setScalar(P.UNIT * 1.6);
  root.add(body);
  const drone = SupportDrone.build(P, THREE, body, { gear: P.toon(0x2a3340), teal: P.glow(VEX_GREEN), accent: P.glow(0xc9ffd9) });
  drone.visible = true;
  drone.userData.scan.visible = false; // sem o cone de varredura
  drone.position.set(0, 70, 0);
  // Sombra no chão: mostra onde ele está mesmo em cima de parede.
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.35, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  shadow.userData.ownMat = true;
  root.add(shadow);
  root.userData = { drone, sharedRoot: true };
  return root;
}

/** Objetos do Vex (chamado por makeDeviceMesh). */
function makeVexDevice(dv) {
  if (dv.kind === 'dragonfly') return makeVexDrone();
  const m = AgentModels.bearBot();
  m.userData.sharedRoot = true;
  return m;
}

/** Posição e animação dos objetos do Vex (chamado por syncAbilityScene). */
function syncVexDevice(m, dv, dt, t) {
  m.visible = visibleToMe(dv.x, dv.y, dv.team);
  m.position.set(dv.x, dv.kind === 'dragonfly' ? 0.55 : 0, dv.y);
  m.rotation.y = Math.PI / 2 - dv.angle;
  if (dv.kind === 'dragonfly') {
    SupportDrone.animate(m.userData.drone, t * 1.6);
    // Pisca no fim dos 10 s.
    const left = dv.until - t;
    m.userData.drone.visible = left > 1.5 || Math.sin(t * 20) > -0.3;
  } else if (m.userData.animate) {
    m.userData.animate(dt, dv.moving ? CONFIG.playerSpeed * VEX.bearSpeed : 0);
  }
}

/** Golpe da Ursa Menor: anima as garras (evento `claw`). */
function vexClaw(ev) {
  const m = deviceMeshes.get(ev.id);
  if (m && m.userData.claw) m.userData.claw();
}

/** Projéteis do Vex (chamado por makeProjMesh): pássaro-foguete e dardo. */
function makeVexProj(p, g) {
  const add = (geo, mat, x, y, z) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.userData.ownMat = true;
    g.add(mesh);
    return mesh;
  };
  if (p.kind === 'dart') {
    const d = add(new THREE.CylinderGeometry(0.025, 0.025, 0.45, 6), new THREE.MeshBasicMaterial({ color: 0xc9ffd9 }), 0, 0, 0);
    d.rotation.z = Math.PI / 2;
    add(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshBasicMaterial({ color: VEX_GREEN }), 0.22, 0, 0);
    g.userData.vexDir = true;
    return;
  }
  // Pássaro-foguete: corpo, bico, asas que batem e chama verde atrás.
  const metal = new THREE.MeshLambertMaterial({ color: 0x6a7482, emissive: 0x11331d });
  add(new THREE.SphereGeometry(0.13, 10, 8), metal, 0, 0, 0).scale.set(1.6, 0.9, 0.9);
  add(new THREE.ConeGeometry(0.06, 0.16, 6), new THREE.MeshBasicMaterial({ color: 0xf2c14a }), 0.27, 0, 0).rotation.z = -Math.PI / 2;
  add(new THREE.SphereGeometry(0.035, 6, 5), new THREE.MeshBasicMaterial({ color: VEX_GREEN }), 0.16, 0.06, 0.07);
  add(new THREE.SphereGeometry(0.035, 6, 5), new THREE.MeshBasicMaterial({ color: VEX_GREEN }), 0.16, 0.06, -0.07);
  const wings = [-1, 1].map((k) => {
    const w = add(new THREE.BoxGeometry(0.16, 0.02, 0.3), metal, -0.02, 0.05, k * 0.17);
    w.userData.side = k;
    return w;
  });
  const flame = add(new THREE.ConeGeometry(0.08, 0.35, 8),
    new THREE.MeshBasicMaterial({ color: VEX_GREEN, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending }), -0.35, 0, 0);
  flame.rotation.z = Math.PI / 2;
  g.userData.vexDir = true;
  g.userData.wings = wings;
  g.userData.flame = flame;
}

/** Virada e animação dos projéteis do Vex (depois de posicionados). */
function animateVexProj(m, p, t) {
  if (!m.userData.vexDir) return;
  m.rotation.y = -Math.atan2(p.dy, p.dx);
  if (m.userData.wings) {
    m.userData.wings.forEach((w) => { w.rotation.x = w.userData.side * (0.6 * Math.sin(t * 28)); });
    m.userData.flame.scale.set(1, 0.7 + 0.4 * Math.random(), 1);
    m.userData.flame.visible = !p.stopped || Math.sin(t * 30) > 0;
  }
}

/** Explosão do Pássaro Inibidor: cúpula holográfica verde no raio. */
function spawnInhibitDome(ev) {
  const d = makePeaceDome(ev.r, VEX_GREEN, false);
  d.position.set(ev.x, 0, ev.y);
  d.userData.life = 2.2;
  scene.add(d);
  inhibitDomes.push(d);
}

/** Aura da Ursa Maior: urso de holograma em volta do Vex + chamas verdes. */
function makeBigBearAura() {
  const g = new THREE.Group();
  const bear = AgentModels.bearBot(1.8, 'aura'); // 20% maior que antes (1,5)
  // Mais apagado: é a "essência" do urso em volta dele.
  bear.traverse((o) => {
    if (o.isMesh && o.material) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity *= 0.5; o.material.depthWrite = false; o.userData.ownMat = true; }
  });
  bear.position.set(0, 0, -0.15);
  g.add(bear);
  const n = 40;
  const flames = new THREE.Points(new THREE.BufferGeometry(),
    new THREE.PointsMaterial({ color: VEX_GREEN, size: 0.16, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending }));
  flames.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  flames.userData.ownMat = true;
  flames.frustumCulled = false;
  g.add(flames);
  g.userData = { bear, flames };
  scene.add(g);
  return g;
}

function syncVexScene(dt) {
  if (!round) return;
  const t = round.elapsed;
  // Cúpulas do Pássaro Inibidor: aparecem, pulsam e somem.
  for (let i = inhibitDomes.length - 1; i >= 0; i--) {
    const d = inhibitDomes[i];
    d.userData.life -= dt;
    const k = Math.max(0, d.userData.life) / 2.2;
    animatePeaceDome(d, t, 10);
    d.scale.set(Math.min(1, (1 - k) * 6), 0.4 * Math.min(1, (1 - k) * 6), Math.min(1, (1 - k) * 6));
    d.userData.fill.material.opacity = 0.12 * k;
    d.userData.edge.material.opacity = 0.9 * k;
    if (d.userData.life <= 0) { scene.remove(d); disposeMesh(d); inhibitDomes.splice(i, 1); }
  }
  // Ursa Maior: fogo maior na pedra do cinto, aura de urso e chamas.
  for (const a of round.agents) {
    const model = agentModels.get(a.team + ':' + a.kind);
    const on = a.alive && !!a.bigBear;
    if (model && a.kind === 'vex') model.userData.ult = on; // pedra do cinto pega fogo mais forte
    let aura = vexAuras.get(a.id);
    if (on && !aura) { aura = makeBigBearAura(); vexAuras.set(a.id, aura); }
    if (!aura) continue;
    aura.visible = on && !!model && model.visible;
    if (!aura.visible) {
      if (!on) { scene.remove(aura); disposeMesh(aura); vexAuras.delete(a.id); }
      continue;
    }
    aura.position.set(a.x, 0, a.y);
    aura.rotation.y = Math.PI / 2 - a.angle;
    aura.userData.bear.userData.animate(dt, a.moving ? CONFIG.playerSpeed : 0);
    aura.userData.bear.scale.setScalar(1 + 0.04 * Math.sin(t * 3));
    const pos = aura.userData.flames.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const ph = (i * 0.618 + t * 0.9) % 1;
      const ang = i * 2.4;
      const r = 0.25 + 0.25 * ((i * 0.37) % 1);
      pos.setXYZ(i, Math.cos(ang) * r * (1 - ph * 0.6), 0.3 + ph * 1.9, Math.sin(ang) * r * (1 - ph * 0.6));
    }
    pos.needsUpdate = true;
  }
  // Rastro de fogo verde: chamas que tremulam em cada pedaço.
  for (const z of round.zones) {
    if (z.kind !== 'greenfire') continue;
    const m = zoneMeshes.get(z.id);
    if (!m) continue;
    if (!m.userData.flames) {
      m.userData.flames = [0, 1, 2].map((k) => {
        const f = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.55, 6),
          new THREE.MeshBasicMaterial({ color: k ? VEX_GREEN : 0xc9ffd9, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }));
        f.position.set(Math.cos(k * 2.1) * 0.35, 0.28, Math.sin(k * 2.1) * 0.35);
        f.userData.ownMat = true;
        m.add(f);
        return f;
      });
    }
    const left = Math.min(1, (z.until - t) / 0.8);
    m.userData.flames.forEach((f, k) => {
      const flick = 0.7 + 0.4 * Math.sin(t * (13 + k * 4) + z.id);
      f.scale.set(flick, flick * left, flick);
      f.material.opacity = 0.8 * left;
    });
  }
}

/** Visão do drone para a névoa de guerra (o time vê o que ele vê). */
function droneVisionShapes(team) {
  const out = [];
  for (const dv of round.devices) {
    if (dv.kind !== 'dragonfly' || dv.team !== team) continue;
    if (isSolidTile(world, Math.floor(dv.x), Math.floor(dv.y))) {
      // Em cima de parede: só um círculo em volta dele.
      const pts = [];
      for (let i = 0; i < 24; i++) pts.push({ x: dv.x + Math.cos((i / 24) * Math.PI * 2) * CONFIG.nearSense, y: dv.y + Math.sin((i / 24) * Math.PI * 2) * CONFIG.nearSense });
      out.push({ x: dv.x, y: dv.y, cone: null, near: pts });
    } else {
      out.push({
        x: dv.x, y: dv.y,
        cone: visionShape(world, dv.x, dv.y, dv.angle, CONFIG.playerFov, VEX.droneSight, 0.04),
        near: visionShape(world, dv.x, dv.y, 0, Math.PI, CONFIG.nearSense, 0.12),
      });
    }
  }
  return out;
}
