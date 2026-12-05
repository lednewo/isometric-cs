'use strict';
// Rebites na cena: túnel (de fora: tubo de teto redondo; de dentro: só o
// corredor), rachaduras do Martelete, granada e caixão de cimento,
// Sumidouro de cimento mole, náusea na tela e a câmera que abre o mapa na
// mira da ultimate. Ordem de carga: index.html.

const REB_CONCRETE = 0x9c968a;
const REB_DIRT = 0x7a6a55;
const REB_YELLOW = 0xf2b233;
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

// ── Zonas: túnel e Sumidouro ──────────────────────────────────────

function makeRebitesZone(z) {
  const g = new THREE.Group();
  g.userData.rebites = z.kind;
  if (z.kind === 'tunnel') {
    // Tudo é montado de 0 a len no eixo x local; `dig` cresce do Rebites para frente.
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
    // Bocas com moldura amarela de obra.
    [0, z.len].forEach((x) => {
      const arch = own(new THREE.Mesh(new THREE.TorusGeometry(r + 0.06, 0.14, 6, 18, Math.PI), rebMat(REB_YELLOW)));
      arch.rotation.y = Math.PI / 2;
      arch.position.x = x;
      roof.add(arch);
    });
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
        const lamp = own(new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffd27a })));
        lamp.position.set(x, 0.6, k * (r - 0.16));
        corridor.add(lamp);
      }
    });
    corridor.visible = false;
    dig.add(corridor);
    g.userData.dig = dig;
    g.userData.roof = roof;
    g.userData.corridor = corridor;
    g.rotation.y = -z.angle;
    return g;
  }
  // Sumidouro: disco de cimento mole cinza, com ondas e bolhas.
  const mud = own(new THREE.Mesh(new THREE.CircleGeometry(z.r, 40), rebMat(0x8f8a80, { transparent: true, opacity: 0.92 })));
  mud.rotation.x = -Math.PI / 2;
  mud.position.y = 0.04;
  g.add(mud);
  const rim = own(new THREE.Mesh(new THREE.RingGeometry(z.r - 0.18, z.r, 48), new THREE.MeshBasicMaterial({ color: 0x5b5650, side: THREE.DoubleSide })));
  rim.rotation.x = -Math.PI / 2;
  rim.position.y = 0.05;
  g.add(rim);
  const swirls = [0.35, 0.6, 0.85].map((k, i) => {
    const s = own(new THREE.Mesh(new THREE.RingGeometry(z.r * k - 0.06, z.r * k, 40, 1, 0, Math.PI * 1.4),
      new THREE.MeshBasicMaterial({ color: i % 2 ? 0xb3ada2 : 0x6f6a62, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false })));
    s.rotation.x = -Math.PI / 2;
    s.position.y = 0.055;
    g.add(s);
    return s;
  });
  const bubbles = [];
  for (let i = 0; i < 14; i++) {
    const b = own(new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), rebMat(0xa7a197)));
    const ang = i * 2.4;
    const rr = z.r * (0.15 + 0.8 * ((i * 0.37) % 1));
    b.position.set(Math.cos(ang) * rr, 0.05, Math.sin(ang) * rr);
    b.userData.ph = (i * 0.29) % 1;
    g.add(b);
    bubbles.push(b);
  }
  g.userData.swirls = swirls;
  g.userData.bubbles = bubbles;
  g.userData.mud = mud;
  return g;
}

/** Anima as zonas do Rebites (chamado por syncAbilityScene). */
function syncRebitesZone(m, z, dt, t, viewer) {
  const age = t - z.born;
  const left = z.until - t;
  if (z.kind === 'tunnel') {
    // Cava do Rebites para frente em 0,35 s; no fim, afunda.
    m.userData.dig.scale.x = Math.min(1, age / 0.35);
    const sink = Math.min(1, Math.max(0, left / 0.5));
    m.userData.dig.scale.y = sink;
    const inside = viewer && viewer.alive && inTunnel(z, viewer.x, viewer.y);
    m.userData.roof.visible = !inside;
    m.userData.corridor.visible = !!inside;
    return;
  }
  const grow = Math.min(1, age / 0.4) * Math.min(1, Math.max(0, left / 0.6));
  m.scale.set(grow, 1, grow);
  m.userData.swirls.forEach((s, i) => { s.rotation.z = t * (0.4 + i * 0.25) * (i % 2 ? -1 : 1); });
  m.userData.bubbles.forEach((b) => {
    const ph = (b.userData.ph + t * 0.6) % 1;
    const k = Math.sin(ph * Math.PI);
    b.scale.set(0.3 + k, 0.2 + k * 1.2, 0.3 + k);
    b.visible = ph < 0.92;
  });
  m.userData.mud.position.y = 0.04 + 0.01 * Math.sin(t * 3);
}

// ── Martelete: rachaduras e poeira ────────────────────────────────

/** Rachaduras em leque saindo do pé do Rebites na direção da pisada. */
function spawnQuakeCracks(ev) {
  const g = new THREE.Group();
  g.position.set(ev.x, 0.045, ev.y);
  g.rotation.y = -ev.angle;
  const mat = new THREE.LineBasicMaterial({ color: 0x2a2018, transparent: true, opacity: 0.95 });
  const glowMat = new THREE.LineBasicMaterial({ color: 0xf2b233, transparent: true, opacity: 0.8 });
  const lines = [];
  for (let b = -2; b <= 2; b++) {
    const pts = [];
    let x = 0.3;
    let y = 0;
    const dir = b * (REBITES.quakeCone / 2.2);
    pts.push(new THREE.Vector3(x, 0, y));
    while (x < REBITES.quakeRange) {
      const step = 0.6 + Math.random() * 0.5;
      x += step * Math.cos(dir);
      y += step * Math.sin(dir) + (Math.random() - 0.5) * 0.5;
      pts.push(new THREE.Vector3(x, 0, y));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const line = own(new THREE.Line(geo, b === 0 ? glowMat.clone() : mat.clone()));
    line.userData.n = pts.length;
    geo.setDrawRange(0, 0);
    g.add(line);
    lines.push(line);
  }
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

/** Rachadura em estrela no chão de quem levou o abalo. */
function spawnHitCracks(ev) {
  const g = new THREE.Group();
  g.position.set(ev.x, 0.05, ev.y);
  const mat = new THREE.LineBasicMaterial({ color: 0xf2b233, transparent: true, opacity: 0.9 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.random() * 0.4;
    const pts = [new THREE.Vector3(0, 0, 0)];
    let x = 0;
    let y = 0;
    for (let k = 0; k < 3; k++) {
      x += Math.cos(a + (Math.random() - 0.5) * 0.6) * 0.35;
      y += Math.sin(a + (Math.random() - 0.5) * 0.6) * 0.35;
      pts.push(new THREE.Vector3(x, 0, y));
    }
    const line = own(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat.clone()));
    line.userData.n = pts.length;
    g.add(line);
  }
  g.userData = { lines: g.children.slice(), born: round ? round.elapsed : 0, life: 2, star: true };
  scene.add(g);
  rebCracks.push(g);
}

/** Pedaços de cimento voando (bola se desfazendo, caixão quebrando). */
function spawnCrumble(ev) {
  const n = ev.r > 1 ? 16 : 10;
  for (let i = 0; i < n; i++) {
    const s = 0.06 + Math.random() * 0.12;
    const m = own(new THREE.Mesh(new THREE.BoxGeometry(s, s, s), rebMat(i % 3 ? REB_CONCRETE : 0x6f6a62)));
    const a = Math.random() * Math.PI * 2;
    const v = 1 + Math.random() * 2.5;
    m.position.set(ev.x, ev.r > 1 ? 0.4 + Math.random() * 1.4 : 0.9, ev.y);
    m.userData = { vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: 1.5 + Math.random() * 2.5, life: 0.9, ownMat: true };
    scene.add(m);
    rebDebris.push(m);
  }
}

// ── Granada e caixão de cimento ───────────────────────────────────

function makeCementProj(p, g) {
  const ball = own(new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 0), rebMat(0xa59f93, { flatShading: true })));
  g.add(ball);
  const band = own(new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.035, 6, 12), rebMat(REB_YELLOW)));
  g.add(band);
  g.userData.cement = ball;
  g.userData.cementBand = band;
}

function animateCementProj(m, p, t) {
  if (!m.userData.cement) return;
  m.userData.cement.rotation.set(t * 7, t * 5, 0);
  m.userData.cementBand.rotation.set(t * 7, t * 5, 0);
}

/** Caixão: bloco de concreto que sobe do chão e envolve quem foi pego. */
function makeCoffin() {
  const g = new THREE.Group();
  const wrap = new THREE.Group();
  g.add(wrap);
  const block = own(new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.9, 0.95), rebMat(REB_CONCRETE)));
  block.position.y = 0.95;
  wrap.add(block);
  // Marcas de forma (tábuas) e vergalhões aparecendo em cima.
  for (let y = 0.35; y < 1.9; y += 0.45) {
    const seam = own(new THREE.Mesh(new THREE.BoxGeometry(0.97, 0.03, 0.97), rebMat(0x77716a)));
    seam.position.y = y;
    wrap.add(seam);
  }
  [[-0.25, -0.25], [0.25, 0.2], [0, 0.3]].forEach(([x, z]) => {
    const bar = own(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.35, 5), rebMat(0x8a4a2a)));
    bar.position.set(x, 2.0, z);
    wrap.add(bar);
  });
  // Rachaduras que aparecem conforme os aliados do preso atiram no caixão.
  const cracks = [];
  for (let i = 0; i < 5; i++) {
    const pts = [];
    let x = (Math.random() - 0.5) * 0.6;
    let y = 0.3 + Math.random() * 1.2;
    pts.push(new THREE.Vector3(x, y, 0.48));
    for (let k = 0; k < 4; k++) {
      x += (Math.random() - 0.5) * 0.25;
      y += (Math.random() - 0.3) * 0.25;
      pts.push(new THREE.Vector3(x, y, 0.48));
    }
    const line = own(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x2a2520 })));
    line.visible = false;
    wrap.add(line);
    cracks.push(line);
  }
  g.userData = { wrap, cracks, sharedRoot: false };
  return g;
}

function syncCoffin(m, dv, t) {
  m.visible = visibleToMe(dv.x, dv.y, dv.team) || (round.agents[dv.targetId] && round.agents[dv.targetId].team === round.playerSide);
  m.position.set(dv.x, 0, dv.y);
  // Envolvendo: o cimento sobe dos pés até cobrir em 0,5 s.
  const k = Math.min(1, (t - dv.born) / 0.5);
  const ease = 1 - (1 - k) * (1 - k);
  m.userData.wrap.scale.set(1 + 0.15 * (1 - ease), Math.max(0.02, ease), 1 + 0.15 * (1 - ease));
  const dmg = 1 - dv.hp / REBITES.coffinHp;
  m.userData.cracks.forEach((c, i) => { c.visible = dmg > (i + 1) / 6; });
  // Treme nos últimos 0,6 s antes de soltar.
  const left = dv.until - t;
  m.position.x += left < 0.6 ? Math.sin(t * 60) * 0.03 : 0;
}

// ── Câmera e mira do Sumidouro ────────────────────────────────────

/** Ponto da câmera e zoom: na mira do Sumidouro, abre o mapa inteiro. */
function rebitesCamera(focus) {
  const aiming = focus && focus.isPlayer && focus.sinkAim;
  const want = aiming ? Math.min(1, VIEW_HEIGHT / ((world.width + world.height) * 0.62)) : 1;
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
        const reach = age * REBITES.quakeSpeed;
        l.geometry.setDrawRange(0, Math.min(l.userData.n, Math.ceil(reach / 0.85) + 1));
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
  // Pedaços de cimento.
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
    const ring = own(new THREE.Mesh(new THREE.RingGeometry(REBITES.sinkR - 0.15, REBITES.sinkR, 48), new THREE.MeshBasicMaterial({ color: REB_YELLOW, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthTest: false })));
    ring.rotation.x = -Math.PI / 2;
    const fill = own(new THREE.Mesh(new THREE.CircleGeometry(REBITES.sinkR, 48), new THREE.MeshBasicMaterial({ color: 0x8f8a80, transparent: true, opacity: 0.35, depthTest: false })));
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
