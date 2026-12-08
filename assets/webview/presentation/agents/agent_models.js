'use strict';

// ════════════════════════════════════════════════════════════════════
// Modelos 3D dos agentes (low-poly, sombreamento em 3 tons + contorno).
// Script clássico: expõe `AgentModels` como global para a cena da partida.
//
// Convenções de cada modelo:
// - pés em y = 0, frente para +z (a cena gira o grupo pelo ângulo do agente);
// - altura total ≈ 1,15 (mesma escala do boneco genérico);
// - `group.userData.animate(dt, speed, alive)` anima caminhada/respiração,
//   onde `speed` é a velocidade no chão (unidades/s) medida pela cena;
// - `group.userData.pack` é a mochila da bomba (visível só com a bomba);
// - `group.userData.legs` são os pivôs das pernas (usados nos testes).
// ════════════════════════════════════════════════════════════════════

const AgentModels = (() => {
  const OUTLINE = 0x0b0d10;
  // Escala: o modelo é montado em "unidades de desenho" (1 un ≈ 1,2 cm).
  const UNIT = 0.0118;

  let toonRamp = null;
  function gradientMap() {
    if (toonRamp) return toonRamp;
    const data = new Uint8Array([90, 90, 90, 255, 175, 175, 175, 255, 255, 255, 255, 255]);
    toonRamp = new THREE.DataTexture(data, 3, 1);
    toonRamp.minFilter = THREE.NearestFilter;
    toonRamp.magFilter = THREE.NearestFilter;
    toonRamp.generateMipmaps = false;
    toonRamp.needsUpdate = true;
    return toonRamp;
  }

  const materials = new Map();
  function toon(color) {
    const key = 't' + color;
    if (!materials.has(key)) materials.set(key, new THREE.MeshToonMaterial({ color, gradientMap: gradientMap() }));
    return materials.get(key);
  }
  function glow(color) {
    const key = 'g' + color;
    if (!materials.has(key)) materials.set(key, new THREE.MeshBasicMaterial({ color }));
    return materials.get(key);
  }
  let outlineMat = null;
  function outline() {
    if (!outlineMat) outlineMat = new THREE.MeshBasicMaterial({ color: OUTLINE, side: THREE.BackSide });
    return outlineMat;
  }

  // Caixa com as arestas verticais chanfradas (octógono esticado).
  // `topInset` > 0 afina o topo (capuz arredondado).
  function chamferBox(w, h, d, topInset = 0) {
    const g = new THREE.CylinderGeometry(1 - topInset, 1, h, 8, 1);
    g.rotateY(Math.PI / 8);
    g.scale(w / 2 / Math.cos(Math.PI / 8), 1, d / 2 / Math.cos(Math.PI / 8));
    return g;
  }

  function box(w, h, d) {
    return new THREE.BoxGeometry(w, h, d);
  }

  // Peça sólida com contorno (casco invertido um pouco maior).
  function solid(geometry, material, x, y, z, size, parent) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    const [w, h, d] = size;
    const hull = new THREE.Mesh(geometry, outline());
    // ≈ 1 px na câmera da partida (VIEW_HEIGHT 15): mais fino que isso o
    // contorno aparece e some conforme o boneco anda (cintila).
    const t = 3.2;
    hull.scale.set(1 + t / w, 1 + t / h, 1 + t / d);
    mesh.add(hull);
    parent.add(mesh);
    return mesh;
  }

  // Material do detalhe chapado: o mesmo, puxado para a frente no depth
  // (polygonOffset). Decal encosta no plano da peça de baixo (topo, lateral)
  // e, sem isso, os dois brigam no depth buffer e a cor pisca.
  const decalMats = new Map();
  function decalMaterial(material) {
    if (!decalMats.has(material)) {
      const m = material.clone();
      m.polygonOffset = true;
      m.polygonOffsetFactor = -1;
      m.polygonOffsetUnits = -4;
      decalMats.set(material, m);
    }
    return decalMats.get(material);
  }

  // Detalhe chapado sem contorno (visor, faixas, rosto).
  function decal(geometry, material, x, y, z, parent, rz = 0) {
    const mesh = new THREE.Mesh(geometry, decalMaterial(material));
    mesh.position.set(x, y, z);
    mesh.rotation.z = rz;
    parent.add(mesh);
    return mesh;
  }

  function pivot(parent, x, y, z) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  }

  // ── Faísca (Assassina) ───────────────────────────────────────────
  function faisca() {
    const C = {
      jacket: toon(0x4a5260),
      hood: toon(0x363e4a),
      pants: toon(0x313843),
      gear: toon(0x1e2229),
      skin: toon(0xb9825f),
      hair: toon(0xd9dee4),
      orange: toon(0xf26a21),
      metal: toon(0x5d6673),
      inner: glow(0x0e1014),
      teal: glow(0x3fd0c9),
      pack: toon(0xc0392b),
    };

    const root = new THREE.Group();
    const body = new THREE.Group();
    body.scale.setScalar(UNIT);
    root.add(body);

    // Pernas
    const legs = [-1, 1].map((side) => {
      const leg = pivot(body, side * 8.5, 26, 0);
      solid(chamferBox(12, 16, 13), C.pants, 0, -8, 0, [12, 16, 13], leg);
      solid(chamferBox(14, 9, 19), C.gear, 0, -21, 2, [14, 9, 19], leg);
      return leg;
    });

    // Tronco
    const torso = pivot(body, 0, 26, 0);
    torso.rotation.x = 0.08;
    solid(chamferBox(33, 7, 21), C.gear, 0, 3, 0, [33, 7, 21], torso);
    decal(box(9, 6, 1.2), C.metal, 0, 3, 10.9, torso);
    solid(chamferBox(34, 22, 22), C.jacket, 0, 17, 0, [34, 22, 22], torso);
    decal(box(21, 14, 1), C.gear, 0, 17, 11.3, torso);
    decal(box(6.5, 32, 1.4), C.orange, 0, 16, 12, torso, -0.72);
    decal(box(6.5, 32, 1.4), C.orange, 0, 16, -12, torso, 0.72);
    solid(chamferBox(40, 8, 27), C.hood, 0, 29, 0, [40, 8, 27], torso);
    const pack = solid(box(20, 20, 8), C.pack, 0, 17, -15, [20, 20, 8], torso);
    pack.visible = false;

    // Cauda do cachecol
    const tail = pivot(torso, -8, 30, -12);
    solid(box(10, 3, 16), C.hood, 0, 0, -7.5, [10, 3, 16], tail);
    const tail2 = pivot(tail, 0, 0, -15);
    solid(box(9, 3, 13), C.hood, 0, 0, -6.5, [9, 3, 13], tail2);
    decal(box(9.4, 3.4, 5), C.orange, 0, 0, -13.5, tail2);

    // Braços: o direito (-x) segura a arma apontada para a frente; o esquerdo balança.
    function arm(side) {
      const a = pivot(torso, side * 21, 23, 0);
      a.rotation.z = -side * 0.12;
      solid(chamferBox(10, 12, 10), C.jacket, 0, -5, 0, [10, 12, 10], a);
      solid(chamferBox(11, 11, 11), C.gear, 0, -15.5, 0, [11, 11, 11], a);
      decal(chamferBox(11.8, 1.7, 11.8), C.teal, 0, -13, 0, a);
      decal(chamferBox(11.8, 1.7, 11.8), C.teal, 0, -17, 0, a);
      solid(chamferBox(10, 8, 10), C.gear, 0, -25, 0.5, [10, 8, 10], a);
      return a;
    }
    const gunArm = arm(-1);
    const freeArm = arm(1);
    gunArm.rotation.x = -1.35;
    // Pistola (Sparrow): ao longo do braço, que aponta para a frente.
    // (arma padrão do modelo; some quando a arma comprada é equipada)
    const stock = pivot(gunArm, 0, 0, 0);
    solid(box(5, 20, 6), C.gear, 0, -36, 1, [5, 20, 6], stock);
    solid(box(5, 6, 9), C.gear, 0, -29, -5, [5, 6, 9], stock);
    decal(box(5.4, 6, 1), C.orange, 0, -31, 4.2, stock);

    // Cabeça / capuz
    const head = pivot(torso, 0, 32, 0); head.userData.isHead = true;
    head.rotation.x = -0.06;
    solid(chamferBox(46, 27, 42), C.hood, 0, 14.5, -1, [46, 27, 42], head);
    solid(chamferBox(46, 11, 42, 0.32), C.hood, 0, 33.5, -1, [46, 11, 42], head);
    const fz = 20;
    decal(box(30, 24, 1), C.inner, 0, 15, fz + 0.2, head);
    decal(box(25, 19, 1), C.skin, 0, 14, fz + 0.8, head);
    decal(box(26, 6, 1.2), C.hair, -2, 22, fz + 1.3, head, 0.14);
    decal(box(29, 6, 1.2), C.gear, 0, 17, fz + 1.6, head);
    decal(box(24, 3.4, 1), C.teal, 0, 17, fz + 2.3, head);
    decal(box(21, 8, 1.2), C.gear, 0, 8.5, fz + 1.4, head);

    let phase = 0;
    let breath = 0;
    function animate(dt, speed, alive) {
      if (!alive) return;
      const walking = speed > 0.3;
      // Fase avança com a distância percorrida: os pés não "patinam".
      phase += walking ? speed * dt * 4.2 : 0;
      breath += dt * 2.2;
      const s = walking ? Math.sin(phase) : 0;
      const bob = walking ? 1.6 * Math.abs(Math.sin(phase)) : 0.5 * Math.sin(breath);
      legs[0].rotation.x = 0.5 * s;
      legs[1].rotation.x = -0.5 * s;
      legs.forEach((l) => { l.position.y = 26 + bob * 0.4; });
      torso.position.y = 26 + bob;
      freeArm.rotation.x = 0.42 * s;
      gunArm.rotation.x = -1.35 + 0.06 * s;
      tail.rotation.x = (walking ? -1.05 : -1.3) + 0.18 * (walking ? s : Math.sin(breath) * 0.3);
      tail2.rotation.x = 0.35 + 0.25 * Math.sin(walking ? phase * 2 : breath);
      head.rotation.z = walking ? 0.02 * s : 0.015 * Math.sin(breath * 0.5);
    }

    root.userData = { kind: 'faisca', pack, legs, animate };
    rigWeapon(root, { gunArm, freeArm, stock, gripY: -29 });
    animate(0, 0, true);
    return root;
  }

  function ghost(color, opacity) {
    const key = 'h' + color + '_' + opacity;
    if (!materials.has(key)) {
      materials.set(key, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
    }
    return materials.get(key);
  }

  // Pistola padrão na mão do braço que mira (eixo do braço = frente).
  function pistol(arm, C) {
    solid(box(5, 20, 6), C.gear, 0, -36, 1, [5, 20, 6], arm);
    solid(box(5, 6, 9), C.gear, 0, -29, -5, [5, 6, 9], arm);
    decal(box(5.4, 6, 1), C.orange, 0, -31, 4.2, arm);
  }

  // Pernas genéricas (calça + calçado), devolve os pivôs.
  function legPair(body, C, hipY, spread, pants, shoe, legW = 12, shoeLen = 19) {
    return [-1, 1].map((side) => {
      const leg = pivot(body, side * spread, hipY, 0);
      solid(chamferBox(legW, 16, legW + 1), pants, 0, -8, 0, [legW, 16, legW + 1], leg);
      solid(chamferBox(legW + 2, 9, shoeLen, 0.1), shoe, 0, -hipY + 4.5, 2, [legW + 2, 9, shoeLen], leg);
      return leg;
    });
  }

  // ── Aurora (Suporte) ─────────────────────────────────────────────
  function aurora() {
    const C = {
      coat: toon(0x5e6b3b), pants: toon(0x3e4530), gear: toon(0x1e2229), skin: toon(0xebc6a8),
      hair: toon(0xb4471d), tiara: toon(0x6b7a42), shoe: toon(0x1a1c21), orange: toon(0xf26a21),
      white: toon(0xd9dee4), metal: toon(0x5d6673), teal: glow(0x3fd0c9), core: glow(0xbff8f4),
      dark: glow(0x0e1014), eye: glow(0x5e7a3a), pack: toon(0xc0392b),
    };
    const root = new THREE.Group();
    const body = new THREE.Group();
    body.scale.setScalar(UNIT);
    root.add(body);

    const legs = legPair(body, C, 26, 8, C.pants, C.shoe, 11, 18);

    const torso = pivot(body, 0, 26, 0);
    torso.rotation.x = 0.06;
    // Saia do casaco (mais larga embaixo) — balança ao andar.
    const skirt = pivot(torso, 0, 2, 0);
    solid(chamferBox(38, 18, 26, -0.14), C.coat, 0, -7, 0, [38, 18, 26], skirt);
    decal(box(8, 17, 1), C.pants, 0, -7, 14.6, skirt);
    solid(chamferBox(33, 24, 22), C.coat, 0, 15, 0, [33, 24, 22], torso);
    decal(box(13, 20, 1), C.gear, 0, 14, 11.2, torso);
    decal(box(5, 6, 1.2), C.white, -3, 16, 11.8, torso);
    decal(box(5, 6, 1.2), C.white, 3.5, 16, 11.8, torso);
    decal(box(14, 3, 1.2), C.gear, 0, 4, 11.6, torso);
    solid(chamferBox(30, 6, 24), C.coat, 0, 28, 0, [30, 6, 24], torso);
    const pack = solid(box(20, 20, 8), C.pack, 0, 15, -15, [20, 20, 8], torso);
    pack.visible = false;

    // Braço da arma (direito, -x) e braço livre (esquerdo, +x), que balança ao andar.
    function sleeve(side) {
      const a = pivot(torso, side * 20, 22, 0);
      a.rotation.z = -side * 0.1;
      solid(chamferBox(10, 13, 10), C.coat, 0, -5.5, 0, [10, 13, 10], a);
      solid(chamferBox(10, 10, 10), C.gear, 0, -16, 0, [10, 10, 10], a);
      decal(chamferBox(10.8, 1.6, 10.8), C.teal, 0, -15, 0, a);
      return a;
    }
    const gunArm = sleeve(-1);
    solid(chamferBox(8.5, 7, 8.5), C.skin, 0, -24, 0.5, [8.5, 7, 8.5], gunArm);
    const stock = pivot(gunArm, 0, 0, 0);
    pistol(stock, C);
    gunArm.rotation.x = -1.35;
    const orbArm = sleeve(1);
    decal(chamferBox(10.8, 4, 10.8), C.orange, 0, -4, 0, orbArm);
    decal(box(2.2, 4.4, 1), C.white, 0, -4, 5.6, orbArm);
    decal(box(4.4, 2.2, 1), C.white, 0, -4, 5.6, orbArm);
    solid(chamferBox(8.5, 7, 8.5), C.skin, 0, -24, 0.5, [8.5, 7, 8.5], orbArm);
    // Orbe de cura (habilidade): fica escondida; o jogo mostra quando a cura for usada.
    const orb = pivot(orbArm, 0, -26, 14);
    orb.visible = false;
    const sphere = new THREE.Mesh(new THREE.IcosahedronGeometry(6.5, 1), C.core);
    orb.add(sphere);
    const halo = new THREE.Mesh(new THREE.SphereGeometry(10, 12, 8), ghost(0x3fd0c9, 0.18));
    orb.add(halo);
    const spin = pivot(orb, 0, 0, 0);
    spin.rotation.z = 0.4;
    [0, Math.PI / 3, (2 * Math.PI) / 3].forEach((r) => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(6.8, 0.45, 4, 24), C.teal);
      m.rotation.y = r;
      spin.add(m);
    });
    const ring = pivot(orb, 0, 0, 0);
    ring.rotation.x = 1.25;
    ring.add(new THREE.Mesh(new THREE.TorusGeometry(11, 0.35, 4, 32), ghost(0x3fd0c9, 0.6)));
    const sat = new THREE.Mesh(box(2.4, 2.4, 2.4), C.orange);
    sat.position.x = 11;
    ring.add(sat);

    // Cabeça: rosto, cabelo ruivo liso e tiara (sem óculos, fone e antena:
    // o drone que eles comandavam ficou guardado em drone_suporte.js).
    const head = pivot(torso, 0, 31, 0); head.userData.isHead = true;
    solid(chamferBox(26, 26, 24), C.skin, 0, 13, 1, [26, 26, 24], head);
    // Cabelo: casca em volta da cabeça (só o rosto fica de fora) + caimento até os ombros.
    solid(chamferBox(31, 26, 26), C.hair, 0, 14, -3.5, [31, 26, 26], head);
    solid(box(30, 16, 8), C.hair, 0, -1, -9.5, [30, 16, 8], head);
    solid(chamferBox(32, 10, 29, 0.3), C.hair, 0, 27, -1, [32, 10, 29], head);
    solid(box(6, 22, 6), C.hair, -14, 12, 9, [6, 22, 6], head);
    solid(box(6, 22, 6), C.hair, 14, 12, 9, [6, 22, 6], head);
    decal(box(22, 6, 1.2), C.hair, 3, 22.5, 13.4, head, -0.18);
    solid(box(28, 3, 3), C.tiara, 0, 31.1, 6, [28, 3, 3], head);
    decal(box(4, 4, 1), C.teal, 0, 31.1, 7.8, head);
    decal(box(4, 2.5, 1), C.eye, -6, 15, 13.3, head);
    decal(box(4, 2.5, 1), C.eye, 6, 15, 13.3, head);
    decal(box(5, 1.5, 1), toon(0xc4776a), 0, 7.5, 13.3, head);

    let phase = 0;
    let t = 0;
    function animate(dt, speed, alive) {
      if (!alive) return;
      t += dt;
      const walking = speed > 0.3;
      phase += walking ? speed * dt * 4.2 : 0;
      const s = walking ? Math.sin(phase) : 0;
      const bob = walking ? 1.6 * Math.abs(Math.sin(phase)) : 0.5 * Math.sin(t * 2.2);
      legs[0].rotation.x = 0.5 * s;
      legs[1].rotation.x = -0.5 * s;
      torso.position.y = 26 + bob;
      skirt.rotation.x = walking ? 0.08 * Math.abs(s) : 0.02 * Math.sin(t * 1.6);
      gunArm.rotation.x = -1.35 + 0.06 * s;
      orbArm.rotation.x = 0.42 * s;
      if (orb.visible) {
        spin.rotation.y = t * 2.4;
        ring.rotation.z = t * 2.6;
        orb.position.y = -26 + Math.sin(t * 3) * 1.2;
        halo.scale.setScalar(1 + 0.12 * Math.sin(t * 4));
      }
      head.rotation.z = walking ? 0.02 * s : 0.015 * Math.sin(t * 1.1);
    }
    root.userData = { kind: 'aurora', pack, legs, orb, animate };
    rigWeapon(root, { gunArm, freeArm: orbArm, stock, gripY: -29 });
    animate(0, 0, true);
    return root;
  }

  // ── Névoa (Especialista) ─────────────────────────────────────────
  function nevoa() {
    const C = {
      robe: toon(0x2e3646), inner: toon(0x1b1f29), skin: toon(0xd9dce3), hair: toon(0x15181f),
      ice: toon(0xbfeff2), gear: toon(0x1e2229), metal: toon(0x5d6673), orange: toon(0xf26a21),
      eye: glow(0x9ff7f1), dark: glow(0x0e1014), iceGlow: glow(0xcff6f8), pack: toon(0xc0392b),
    };
    const root = new THREE.Group();
    const body = new THREE.Group();
    body.scale.setScalar(UNIT);
    root.add(body);

    // Pés que aparecem por baixo do manto.
    const legs = [-1, 1].map((side) => {
      const leg = pivot(body, side * 7, 12, 0);
      solid(chamferBox(11, 7, 17, 0.1), C.gear, 0, -8.5, 4, [11, 7, 17], leg);
      return leg;
    });

    // Manto longo até o chão (mais largo embaixo), com barra de gelo.
    const robe = pivot(body, 0, 0, 0);
    solid(chamferBox(46, 42, 34, 0.3), C.robe, 0, 23, 0, [46, 42, 34], robe);
    decal(chamferBox(47.5, 2.4, 35.5), C.ice, 0, 3, 0, robe);
    decal(box(9, 38, 1), C.inner, 0, 22, 15.2, robe, 0);
    const torso = pivot(body, 0, 40, 0);
    solid(chamferBox(32, 18, 22), C.robe, 0, 6, 0, [32, 18, 22], torso);
    decal(box(30, 3, 1), C.inner, 0, 1, 11.3, torso);
    decal(box(5, 5, 1.4), C.ice, 0, 1, 11.9, torso, Math.PI / 4);
    solid(chamferBox(42, 6, 28), C.robe, 0, 16, 0, [42, 6, 28], torso);
    decal(chamferBox(43, 1.6, 29), C.ice, 0, 13.4, 0, torso);
    const pack = solid(box(20, 20, 8), C.pack, 0, 6, -15, [20, 20, 8], torso);
    pack.visible = false;

    // Incensário pendurado no cinto (balança).
    const censer = pivot(torso, 17, 0, 6);
    censer.add(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 10, 4), C.metal));
    censer.children[0].position.y = -5;
    solid(new THREE.CylinderGeometry(4, 4, 8, 6), C.metal, 0, -14, 0, [8, 8, 8], censer);
    decal(new THREE.CylinderGeometry(4.3, 4.3, 1.6, 6), C.orange, 0, -14, 0, censer);
    decal(box(3, 3, 8.6), C.eye, 0, -12, 0, censer);

    function sleeve(side) {
      const a = pivot(torso, side * 19, 12, 0);
      a.rotation.z = -side * 0.12;
      solid(chamferBox(11, 14, 11), C.robe, 0, -6, 0, [11, 14, 11], a);
      solid(chamferBox(14, 8, 14, -0.15), C.robe, 0, -16, 0, [14, 8, 14], a);
      decal(chamferBox(14.8, 1.5, 14.8), C.ice, 0, -19.5, 0, a);
      return a;
    }
    const gunArm = sleeve(-1);
    solid(chamferBox(8, 7, 8), C.skin, 0, -24, 0.5, [8, 7, 8], gunArm);
    const stock = pivot(gunArm, 0, 0, 0);
    pistol(stock, { gear: C.gear, orange: C.orange });
    gunArm.rotation.x = -1.35;
    const frostArm = sleeve(1);
    solid(box(9, 5, 10), C.skin, 0, -23, 1, [9, 5, 10], frostArm);
    [-3, -1, 1, 3].forEach((x, i) => {
      solid(box(1.8, 1.6, 7 + (i % 2) * 2), C.skin, x, -23, 8 + (i % 2), [1.8, 1.6, 8], frostArm);
      decal(box(2.4, 2.4, 2), C.ice, x, -23, 12.6 + (i % 2) * 2, frostArm);
    });
    frostArm.rotation.x = -1.25;
    // Cristais de gelo subindo da mão.
    const frost = pivot(frostArm, 0, -24, 10);
    const crystals = [0, 1, 2, 3, 4].map((i) => {
      const c = new THREE.Mesh(new THREE.OctahedronGeometry(2.2, 0), C.iceGlow);
      c.userData.off = i / 5;
      frost.add(c);
      return c;
    });

    // Capuz pontudo + coroa de gelo + rosto pálido com olhos gélidos.
    const head = pivot(torso, 0, 19, 0); head.userData.isHead = true;
    solid(chamferBox(36, 28, 34), C.robe, 0, 12, -1, [36, 28, 34], head);
    const peak = new THREE.Mesh(new THREE.ConeGeometry(17, 26, 8), C.robe);
    peak.position.set(0, 36, -5);
    peak.rotation.x = -0.35;
    peak.rotation.y = Math.PI / 8;
    head.add(peak);
    const fz = 16;
    decal(box(24, 22, 1), C.dark, 0, 11, fz + 0.2, head);
    decal(box(19, 18, 1), C.skin, 0, 10, fz + 0.8, head);
    decal(box(5, 3, 1), C.eye, -4.5, 13, fz + 1.4, head);
    decal(box(5, 3, 1), C.eye, 4.5, 13, fz + 1.4, head);
    decal(box(6, 1.5, 1), C.inner, 0, 5, fz + 1.4, head);
    decal(box(4, 16, 1.2), C.hair, -9.6, 9, fz + 1.2, head);
    decal(box(4, 16, 1.2), C.hair, 9.6, 9, fz + 1.2, head);
    decal(box(26, 3, 3), C.ice, 0, 24, fz - 0.5, head);
    [[-9, 5], [-4.5, 8], [0, 12], [4.5, 8], [9, 5]].forEach(([x, h]) => {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(1.8, h, 4), C.ice);
      sp.position.set(x, 25.5 + h / 2, fz - 0.5);
      head.add(sp);
    });
    const crownGem = new THREE.Mesh(new THREE.OctahedronGeometry(2, 0), C.eye);
    crownGem.position.set(0, 28, fz + 0.5);
    head.add(crownGem);

    // Hálito gelado e névoa no chão (partículas translúcidas).
    const breath = [0, 1, 2].map((i) => {
      const p = new THREE.Mesh(new THREE.SphereGeometry(3, 8, 6), ghost(0xe6fffd, 0.4));
      p.userData.off = i / 3;
      head.add(p);
      return p;
    });
    const fog = [0, 1, 2, 3, 4, 5].map((i) => {
      const p = new THREE.Mesh(new THREE.SphereGeometry(9, 8, 6), ghost(0xcff6f8, 0.18));
      p.scale.y = 0.35;
      const a = (i / 6) * Math.PI * 2;
      p.userData.a = a;
      body.add(p);
      return p;
    });

    let phase = 0;
    let t = 0;
    function animate(dt, speed, alive) {
      if (!alive) return;
      t += dt;
      const walking = speed > 0.3;
      phase += walking ? speed * dt * 4.2 : 0;
      const s = walking ? Math.sin(phase) : 0;
      const bob = walking ? 1.2 * Math.abs(Math.sin(phase)) : 0.6 * Math.sin(t * 1.8);
      legs[0].position.z = 4 * s;
      legs[1].position.z = -4 * s;
      robe.rotation.x = walking ? 0.05 * Math.abs(s) : 0;
      robe.scale.x = 1 + 0.02 * Math.sin(walking ? phase * 2 : t * 2);
      torso.position.y = 40 + bob;
      gunArm.rotation.x = -1.35 + 0.05 * s;
      frostArm.rotation.x = -1.25 + 0.05 * s;
      censer.rotation.x = 0.35 * Math.sin(t * 2.2 + phase * 0.5);
      censer.rotation.z = 0.15 * Math.sin(t * 1.7);
      head.rotation.z = 0.015 * Math.sin(t * 1.2);
      crownGem.rotation.y = t * 2;
      crystals.forEach((c) => {
        const k = (t * 0.6 + c.userData.off) % 1;
        const a = c.userData.off * Math.PI * 2 + t * 2;
        c.position.set(Math.cos(a) * 5, k * 4, 6 + k * 14);
        c.rotation.y = t * 3;
        c.scale.setScalar(1 - k * 0.6);
      });
      breath.forEach((p) => {
        const k = (t * 0.35 + p.userData.off) % 1;
        p.position.set(0, 6 + k * 3, 18 + k * 18);
        p.scale.setScalar(0.5 + k * 1.4);
        p.material.opacity = 0.4;
        p.visible = k < 0.9;
      });
      fog.forEach((p) => {
        const a = p.userData.a + t * 0.25;
        p.position.set(Math.cos(a) * 24, 3, Math.sin(a) * 18);
      });
    }
    root.userData = { kind: 'nevoa', pack, legs, animate };
    rigWeapon(root, { gunArm, freeArm: frostArm, stock, gripY: -29 });
    animate(0, 0, true);
    return root;
  }

  // ── Ferrolho (Operador) ──────────────────────────────────────────
  function ferrolho() {
    const C = {
      skin: toon(0xc08a66), hair: toon(0x2a2220), metal: toon(0x6a7482), dmetal: toon(0x353c47),
      gear: toon(0x1e2229), pants: toon(0x30353e), orange: toon(0xf26a21), core: glow(0xffb37a),
      coreHot: glow(0xfff3e6), teal: glow(0x3fd0c9), dark: glow(0x0e1014), pack: toon(0xc0392b),
    };
    const root = new THREE.Group();
    const body = new THREE.Group();
    body.scale.setScalar(UNIT * 1.12);
    root.add(body);

    // Perna humana (-x) e perna robótica (+x).
    const human = pivot(body, -10, 28, 0);
    solid(chamferBox(15, 18, 15), C.pants, 0, -9, 0, [15, 18, 15], human);
    solid(chamferBox(17, 10, 21, 0.1), C.gear, 0, -23, 2, [17, 10, 21], human);
    const robot = pivot(body, 10, 28, 0);
    solid(chamferBox(14, 18, 14), C.metal, 0, -9, 0, [14, 18, 14], robot);
    const knee = new THREE.Mesh(new THREE.SphereGeometry(5.5, 8, 6), C.dmetal);
    knee.position.set(0, -13, 6);
    robot.add(knee);
    solid(chamferBox(17, 9, 22, 0.15), C.dmetal, 0, -23.5, 2.5, [17, 9, 22], robot);
    [-5, 0, 5].forEach((x) => decal(box(3, 4, 3), C.metal, x, -26, 14.5, robot));
    decal(box(8, 3, 1), C.teal, 0, -18, 7.6, robot);
    const legs = [human, robot];

    // Tronco largo: metade colete (humana) e metade blindada (robô).
    const torso = pivot(body, 0, 28, 0);
    solid(box(24, 30, 28), C.gear, -12, 16, 0, [24, 30, 28], torso);
    solid(box(24, 30, 28), C.metal, 12, 16, 0, [24, 30, 28], torso);
    decal(box(1.6, 30, 1), C.orange, 0, 16, 14.2, torso);
    decal(box(8, 10, 1), C.pants, -15, 9, 14.2, torso);
    decal(box(8, 10, 1), C.pants, -6, 9, 14.2, torso);
    decal(box(18, 1.5, 1), C.dmetal, 12, 22, 14.2, torso);
    decal(box(18, 1.5, 1), C.dmetal, 12, 8, 14.2, torso);
    decal(box(48, 5, 29), C.gear, 0, 2, 0, torso);
    // Núcleo de energia no peito.
    const coreBase = new THREE.Mesh(new THREE.CylinderGeometry(8, 8, 3, 6), C.dmetal);
    coreBase.rotation.x = Math.PI / 2;
    coreBase.position.set(0, 19, 14.6);
    torso.add(coreBase);
    const core = new THREE.Mesh(new THREE.SphereGeometry(4.8, 10, 8), C.core);
    core.position.set(0, 19, 16);
    torso.add(core);
    const coreGlow = new THREE.Mesh(new THREE.SphereGeometry(6.5, 10, 8), ghost(0xf26a21, 0.3));
    coreGlow.position.set(0, 19, 16);
    torso.add(coreGlow);
    decal(box(10, 1.2, 1), C.orange, -9, 15, 14.5, torso, 0.3);
    decal(box(10, 1.2, 1), C.orange, 9, 14, 14.5, torso, -0.4);
    const pack = solid(box(22, 22, 8), C.pack, 0, 16, -18, [22, 22, 8], torso);
    pack.visible = false;

    // Ombros: humano (pele) e ombreira robótica.
    solid(chamferBox(15, 10, 16), C.skin, -27, 28, 0, [15, 10, 16], torso);
    solid(chamferBox(20, 12, 20, 0.2), C.dmetal, 28, 29, 0, [20, 12, 20], torso);
    [-3, 0, 3].forEach((z) => decal(box(16, 1.2, 1.2), C.gear, 28, 31, z * 2, torso));

    // Braço humano (-x) segura a escopeta; braço robótico (+x) balança.
    const gunArm = pivot(torso, -27, 24, 0);
    solid(chamferBox(13, 16, 13), C.skin, 0, -7, 0, [13, 16, 13], gunArm);
    decal(chamferBox(13.8, 2, 13.8), C.hair, 0, -9, 0, gunArm);
    solid(chamferBox(12, 13, 12), C.skin, 0, -21, 0, [12, 13, 12], gunArm);
    decal(chamferBox(12.8, 2.5, 12.8), C.gear, 0, -27, 0, gunArm);
    solid(chamferBox(11, 9, 11), C.skin, 0, -32, 0.5, [11, 9, 11], gunArm);
    const stock = pivot(gunArm, 0, 0, 0);
    solid(box(7, 22, 8), C.gear, 0, -42, 2.6, [7, 22, 8], stock);
    solid(box(8, 9, 10), C.dmetal, 0, -40, -4, [8, 9, 10], stock);
    decal(box(7.4, 4, 1), C.orange, 0, -40, 6.8, stock);
    gunArm.rotation.x = -1.35;
    const clawArm = pivot(torso, 28, 24, 0);
    clawArm.rotation.z = -0.12;
    solid(chamferBox(11, 16, 11), C.metal, 0, -8, 0, [11, 16, 11], clawArm);
    const elbow = new THREE.Mesh(new THREE.SphereGeometry(5.5, 8, 6), C.dmetal);
    elbow.position.y = -17;
    clawArm.add(elbow);
    solid(chamferBox(14, 16, 14, -0.1), C.metal, 0, -27, 0, [14, 16, 14], clawArm);
    decal(chamferBox(14.8, 1.5, 14.8), C.teal, 0, -24, 0, clawArm);
    decal(chamferBox(14.8, 1.5, 14.8), C.teal, 0, -29, 0, clawArm);
    solid(chamferBox(13, 6, 13), C.dmetal, 0, -38, 0, [13, 6, 13], clawArm);
    [-4.5, 0, 4.5].forEach((x) => solid(box(3, 11, 3.5), C.metal, x, -46, 3, [3, 11, 3.5], clawArm));
    solid(box(3, 9, 3.5), C.metal, 0, -45, -4, [3, 9, 3.5], clawArm);

    // Cabeça: metade humana e metade robótica com olho teal.
    const head = pivot(torso, 0, 33, 0); head.userData.isHead = true;
    // Pescoço um pouco menor que a cabeça: com a mesma largura/fundura, as
    // faces coincidem com as da cabeça e piscam (z-fighting).
    solid(chamferBox(25, 10, 23), C.skin, 0, 4, 0, [25, 10, 23], head);
    solid(box(13, 26, 24), C.skin, -6.5, 17, 0, [13, 26, 24], head);
    solid(box(13, 26, 24), C.metal, 6.5, 17, 0, [13, 26, 24], head);
    solid(box(13.6, 5, 24.6), C.hair, -6.5, 28, 0, [13.6, 5, 24.6], head);
    decal(box(1.4, 26, 1), C.orange, 0, 17, 12.2, head);
    decal(box(7, 2.5, 1), C.hair, -6, 22, 12.3, head, 0.15);
    decal(box(4, 2.5, 1), C.dark, -6, 18, 12.3, head);
    decal(box(1, 12, 1), toon(0x8a5a40), -8, 16, 12.4, head, 0.5);
    decal(box(8, 1.5, 1), toon(0x5a3a28), -5, 8, 12.3, head);
    decal(new THREE.CircleGeometry(3.8, 10), C.dark, 6.5, 18, 12.2, head);
    const eye = decal(new THREE.CircleGeometry(2.2, 10), C.teal, 6.5, 18, 12.4, head);
    [9, 7, 5].forEach((y) => decal(box(8, 1, 1), C.dark, 6.5, y, 12.3, head));
    solid(box(3, 8, 9), C.dmetal, 14, 25.4, -2, [3, 8, 9], head);
    // Vapor do ombro robótico.
    const steam = [0, 1].map((i) => {
      const p = new THREE.Mesh(new THREE.SphereGeometry(3.5, 8, 6), ghost(0xc9d2dc, 0.35));
      p.userData.off = i / 2;
      torso.add(p);
      return p;
    });

    let phase = 0;
    let t = 0;
    function animate(dt, speed, alive) {
      if (!alive) return;
      t += dt;
      const walking = speed > 0.3;
      phase += walking ? speed * dt * 3.8 : 0;
      const s = walking ? Math.sin(phase) : 0;
      const bob = walking ? 1.8 * Math.abs(Math.sin(phase)) : 0.6 * Math.sin(t * 1.9);
      human.rotation.x = 0.45 * s;
      robot.rotation.x = -0.45 * s;
      torso.position.y = 28 + bob;
      torso.rotation.z = walking ? 0.03 * s : 0;
      gunArm.rotation.x = -1.35 + 0.05 * s;
      clawArm.rotation.x = 0.4 * s;
      const pulse = 0.5 + 0.5 * Math.sin(t * 4);
      core.scale.setScalar(1 + 0.12 * pulse);
      coreGlow.scale.setScalar(1 + 0.25 * pulse);
      eye.visible = Math.sin(t * 1.3) > -0.95;
      steam.forEach((p) => {
        const k = (t * 0.5 + p.userData.off) % 1;
        p.position.set(30 + k * 3, 36 + k * 16, -4);
        p.scale.setScalar(0.6 + k * 1.2);
        p.visible = k < 0.85;
      });
    }
    root.userData = { kind: 'ferrolho', pack, legs, animate };
    rigWeapon(root, { gunArm, freeArm: clawArm, stock, gripY: -37 });
    animate(0, 0, true);
    return root;
  }

  // ── Trabuco (canhão de tripé do Ferrolho) ───────────────────────
  function trabuco() {
    const C = { metal: toon(0x6a7482), dmetal: toon(0x353c47), gear: toon(0x1e2229), teal: glow(0x3fd0c9), flash: glow(0xffb37a) };
    const root = new THREE.Group();
    const body = new THREE.Group();
    body.scale.setScalar(UNIT);
    root.add(body);
    [0, 1, 2].forEach((i) => {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
      const leg = pivot(body, 0, 34, 0);
      leg.rotation.y = a;
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 38, 5), C.metal);
      strut.position.set(0, -17, 9);
      strut.rotation.x = 0.5;
      leg.add(strut);
      solid(box(6, 2, 6), C.dmetal, 0, -33, 17, [6, 2, 6], leg);
    });
    const head = pivot(body, 0, 38, 0);
    solid(chamferBox(18, 12, 26), C.metal, 0, 0, 0, [18, 12, 26], head);
    solid(new THREE.CylinderGeometry(2.6, 2.6, 18, 8), C.dmetal, 0, 1, 20, [5, 18, 5], head).rotation.x = Math.PI / 2;
    solid(new THREE.CylinderGeometry(6, 3, 6, 8), C.metal, 0, 1, 31, [12, 6, 12], head).rotation.x = Math.PI / 2;
    solid(new THREE.CylinderGeometry(6, 6, 6, 10), C.gear, -11, -1, 0, [6, 12, 12], head).rotation.z = Math.PI / 2;
    solid(box(20, 16, 2.5), C.dmetal, 0, 1, 13, [20, 16, 2.5], head);
    decal(box(8, 3, 1), C.teal, 0, 7, 9, head);
    const flash = new THREE.Mesh(new THREE.ConeGeometry(5, 10, 6), C.flash);
    flash.rotation.x = Math.PI / 2;
    flash.position.set(0, 1, 38);
    flash.visible = false;
    head.add(flash);
    let t = 0;
    function animate(dt) {
      t += dt;
      head.rotation.y = Math.sin(t * 0.9) * 0.6;
      const k = (t % 1.6) / 1.6;
      flash.visible = k > 0.5 && k < 0.56;
    }
    root.userData = { kind: 'trabuco', animate };
    return root;
  }

  // ── Arpão (Assassino) ────────────────────────────────────────────
  // Guerreiro do mar: sem camisa, bermuda, descalço. Em jogo ele segura a
  // arma comprada; o tridente fica preso nas costas (é a marca dele).
  function arpao() {
    const C = {
      skin: toon(0xa8724f), skinD: toon(0x855638), hair: toon(0x1e1a18), shorts: toon(0x1f3a4a),
      orange: toon(0xf26a21), white: toon(0xd9dee4), metal: toon(0x6a7482), dmetal: toon(0x353c47),
      gear: toon(0x1e2229), line: glow(0x6e452d), teal: glow(0x3fd0c9), core: glow(0x9ff7f1),
      pack: toon(0xc0392b),
    };
    const root = new THREE.Group();
    const body = new THREE.Group();
    body.scale.setScalar(UNIT * 1.06);
    root.add(body);

    // Pernas: coxa com a bermuda, canela e pé descalço (tornozeleira teal).
    const hipY = 28;
    const legs = [-1, 1].map((side) => {
      const leg = pivot(body, side * 9, hipY, 0);
      solid(chamferBox(15, 12, 15), C.shorts, 0, -5, 0, [15, 12, 15], leg);
      decal(box(1.2, 11, 3), C.orange, side * 7.6, -5, 0, leg);
      solid(chamferBox(11, 13, 12), C.skin, 0, -17, 0, [11, 13, 12], leg);
      decal(chamferBox(11.8, 1.6, 12.8), C.teal, 0, -22.5, 0, leg);
      solid(chamferBox(12, 5, 18, 0.15), C.skin, 0, -25.5, 3, [12, 5, 18], leg);
      [-3, 0, 3].forEach((x) => decal(box(0.8, 2, 0.8), C.line, x, -25, 12.1, leg));
      return leg;
    });

    // Tronco em V: cintura da bermuda, abdômen e peitoral largo.
    const torso = pivot(body, 0, hipY, 0);
    torso.rotation.x = 0.06;
    solid(chamferBox(31, 7, 21), C.shorts, 0, 2, 0, [31, 7, 21], torso);
    decal(box(1.5, 5, 0.8), C.white, -1.8, 0, 10.9, torso, 0.15);
    decal(box(1.5, 5, 0.8), C.white, 1.8, 0, 10.9, torso, -0.15);
    solid(chamferBox(28, 12, 19), C.skin, 0, 11, 0, [28, 12, 19], torso);
    solid(chamferBox(40, 15, 23, -0.08), C.skin, 0, 24, 0, [40, 15, 23], torso);
    // Desenho do músculo (linhas) no peito e no abdômen.
    decal(box(0.9, 22, 0.8), C.line, 0, 16, 11.8, torso);
    decal(box(13, 1, 0.8), C.line, -7, 19, 12.2, torso, 0.18);
    decal(box(13, 1, 0.8), C.line, 7, 19, 12.2, torso, -0.18);
    [14, 10, 6.5].forEach((y) => {
      decal(box(6, 0.9, 0.8), C.line, -4.5, y, 9.9, torso);
      decal(box(6, 0.9, 0.8), C.line, 4.5, y, 9.9, torso);
    });
    // Marcas de energia em onda (teal).
    const marks = [
      decal(box(9, 1.3, 0.8), C.teal, -11, 26.5, 12.3, torso, 0.25),
      decal(box(9, 1.3, 0.8), C.teal, -11, 26.5 - 2.6, 12.3, torso, -0.25),
      decal(box(8, 1.3, 0.8), C.teal, -12, 23.4, 12.3, torso, 0.25),
    ];
    // Trapézio e pescoço.
    solid(chamferBox(24, 5, 16, 0.25), C.skin, 0, 33, -1, [24, 5, 16], torso);
    solid(chamferBox(11, 6, 11), C.skin, 0, 36, 0, [11, 6, 11], torso);

    // Tridente nas costas, na diagonal: a ponta sai por cima do ombro esquerdo.
    const trident = pivot(torso, 0, 20, -14);
    trident.rotation.z = -0.55;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 84, 6), C.dmetal);
    shaft.position.y = 6;
    trident.add(shaft);
    decal(new THREE.CylinderGeometry(0.6, 0.6, 70, 4), C.teal, 0, 4, -1.2, trident);
    solid(box(4, 4, 4), C.metal, 0, -36, 0, [4, 4, 4], trident);
    solid(box(18, 3.5, 4), C.metal, 0, 48, 0, [18, 3.5, 4], trident);
    solid(new THREE.ConeGeometry(2.4, 15, 4), C.metal, 0, 57, 0, [4.8, 15, 4.8], trident);
    [-1, 1].forEach((side) => {
      solid(box(3, 9, 3), C.metal, side * 8, 53, 0, [3, 9, 3], trident);
      solid(new THREE.ConeGeometry(2, 8, 4), C.metal, side * 8.6, 61, 0, [4, 8, 4], trident).rotation.z = -side * 0.18;
    });
    const tcore = new THREE.Mesh(new THREE.OctahedronGeometry(3), C.core);
    tcore.position.set(0, 44, 0);
    trident.add(tcore);
    const swirl = new THREE.Mesh(new THREE.TorusGeometry(10, 0.7, 4, 18), ghost(0x7fd8f0, 0.55));
    swirl.position.y = 52;
    swirl.rotation.x = Math.PI / 2;
    trident.add(swirl);
    const drops = [0, 1, 2].map((i) => {
      const d = new THREE.Mesh(new THREE.OctahedronGeometry(1.3), ghost(0x7fd8f0, 0.8));
      d.userData.off = i / 3;
      d.userData.x = (i - 1) * 7;
      trident.add(d);
      return d;
    });

    const pack = solid(box(20, 20, 8), C.pack, 0, 18, -19, [20, 20, 8], torso);
    pack.visible = false;

    // Braços musculosos: o direito (-x) segura a arma; o esquerdo balança.
    function arm(side) {
      const a = pivot(torso, side * 23, 28, 0);
      a.rotation.z = -side * 0.14;
      solid(chamferBox(13, 11, 13), C.skin, 0, -2, 0, [13, 11, 13], a);
      solid(chamferBox(12, 11, 12), C.skin, 0, -11, 0, [12, 11, 12], a);
      decal(box(0.9, 6, 0.8), C.line, side * 2, -11, 6.2, a);
      solid(chamferBox(11, 9, 11), C.skin, 0, -20.5, 0, [11, 9, 11], a);
      solid(chamferBox(12, 6, 12), C.dmetal, 0, -26, 0, [12, 6, 12], a);
      decal(chamferBox(12.8, 1.4, 12.8), C.teal, 0, -26, 0, a);
      solid(chamferBox(10, 7, 10), C.skin, 0, -32, 0.5, [10, 7, 10], a);
      return a;
    }
    const gunArm = arm(-1);
    const freeArm = arm(1);
    const armMark = decal(box(6, 2.2, 0.8), C.teal, 2, -3, 6.9, freeArm, 0.2);
    gunArm.rotation.x = -1.35;
    const stock = pivot(gunArm, 0, 0, 0);
    solid(box(5, 20, 6), C.gear, 0, -42, 1, [5, 20, 6], stock);
    solid(box(5, 6, 9), C.gear, 0, -35, -5, [5, 6, 9], stock);
    decal(box(5.4, 6, 1), C.orange, 0, -37, 4.2, stock);

    // Cabeça: cabelo escuro penteado para trás, barba curta, olhos teal.
    const head = pivot(torso, 0, 38, 0); head.userData.isHead = true;
    head.rotation.x = -0.05;
    solid(chamferBox(23, 25, 22), C.skin, 0, 12.5, 0, [23, 25, 22], head);
    solid(chamferBox(24.5, 8, 23.5, 0.22), C.hair, 0, 26.5, -0.8, [24.5, 8, 23.5], head);
    solid(box(24, 15, 7), C.hair, 0, 18, -8.5, [24, 15, 7], head);
    solid(box(23.5, 9, 9.8), C.hair, 0, 5, 6.5, [23.5, 9, 9.8], head);
    solid(box(10, 5, 5), C.hair, 0, 1.5, 9.5, [10, 5, 5], head);
    decal(box(22, 3, 1), C.hair, 0, 23.2, 11.1, head);
    decal(box(6.5, 1.6, 1), C.hair, -5.5, 18.6, 11.2, head, -0.12);
    decal(box(6.5, 1.6, 1), C.hair, 5.5, 18.6, 11.2, head, 0.12);
    const eyes = [-5.2, 5.2].map((x) => decal(box(5, 2.8, 1), C.teal, x, 15.8, 11.3, head));
    decal(box(2, 5, 1), C.skinD, 0, 12.5, 11.2, head);
    [-1, 1].forEach((side) => solid(chamferBox(3, 6, 5), C.skin, side * 12, 13, -1, [3, 6, 5], head));

    let phase = 0;
    let t = 0;
    function animate(dt, speed, alive) {
      if (!alive) return;
      t += dt;
      const walking = speed > 0.3;
      phase += walking ? speed * dt * 4 : 0;
      const s = walking ? Math.sin(phase) : 0;
      const bob = walking ? 1.7 * Math.abs(Math.sin(phase)) : 0.55 * Math.sin(t * 2);
      legs[0].rotation.x = 0.5 * s;
      legs[1].rotation.x = -0.5 * s;
      torso.position.y = hipY + bob;
      torso.rotation.y = walking ? 0.05 * s : 0;
      freeArm.rotation.x = 0.45 * s;
      gunArm.rotation.x = -1.35 + 0.06 * s;
      head.rotation.z = walking ? 0.02 * s : 0.012 * Math.sin(t);
      // Água: redemoinho gira, núcleo e marcas pulsam, gotas caem do tridente.
      swirl.rotation.z = t * 2.4;
      swirl.scale.setScalar(1 + 0.06 * Math.sin(t * 3));
      const pulse = 0.5 + 0.5 * Math.sin(t * 3.2);
      tcore.rotation.y = t * 1.5;
      tcore.scale.setScalar(1 + 0.15 * pulse);
      const on = pulse > 0.25;
      marks.forEach((m) => { m.visible = on; });
      armMark.visible = on;
      eyes.forEach((e) => { e.scale.y = Math.sin(t * 0.9) > -0.97 ? 1 : 0.2; });
      drops.forEach((d) => {
        const k = (t * 0.7 + d.userData.off) % 1;
        d.position.set(d.userData.x, 50 - k * 22, 0);
        d.visible = k < 0.9;
      });
    }
    root.userData = { kind: 'arpao', pack, legs, trident, animate };
    rigWeapon(root, { gunArm, freeArm, stock, gripY: -35 });
    animate(0, 0, true);
    return root;
  }

  // ── Vex (Suporte inventor) ───────────────────────────────────────
  // Nerd da tecnologia: roupa tech escura com linhas verdes, cabelo
  // cacheado, óculos de viseira verde, mochila tecnológica e cinto com a
  // pedra verde (fogo verde: a essência do urso). O drone não aparece.
  function vex() {
    const C = {
      suit: toon(0x2a3340), suit2: toon(0x1e252f), skin: toon(0xd9a98a), hair: toon(0x3a2a22), hair2: toon(0x4d3829),
      gear: toon(0x1e2229), metal: toon(0x6a7482), dmetal: toon(0x353c47), belt: toon(0x4a3426),
      shoe: toon(0x15181d), green: glow(0x56f08a), greenHot: glow(0xc9ffd9), orange: toon(0xf26a21),
      pack: toon(0xc0392b),
    };
    const root = new THREE.Group();
    const body = new THREE.Group();
    body.scale.setScalar(UNIT);
    root.add(body);

    const legs = legPair(body, C, 26, 8, C.suit, C.shoe, 11, 18);
    legs.forEach((leg) => decal(box(1.4, 14, 1), C.green, 0, -8, 6.3, leg));

    const torso = pivot(body, 0, 26, 0);
    solid(chamferBox(32, 26, 22), C.suit, 0, 13, 0, [32, 26, 22], torso);
    solid(chamferBox(28, 6, 22), C.suit2, 0, 27, 0, [28, 6, 22], torso);
    // Linhas de circuito verdes no peito.
    decal(box(1.4, 18, 1), C.green, -8, 14, 11.2, torso);
    decal(box(1.4, 18, 1), C.green, 8, 14, 11.2, torso);
    decal(box(10, 1.4, 1), C.green, -4, 22, 11.2, torso);
    decal(box(4, 4, 1.2), C.greenHot, 0, 17, 11.4, torso);
    // Cinto com a pedra verde (de onde vem a Ursa Maior).
    solid(box(34, 5, 24), C.belt, 0, 2, 0, [34, 5, 24], torso);
    solid(box(9, 7, 3), C.dmetal, 0, 2, 12.5, [9, 7, 3], torso);
    const stone = new THREE.Mesh(new THREE.OctahedronGeometry(3.2, 0), C.green);
    stone.position.set(0, 2.5, 15);
    torso.add(stone);
    const stoneFire = [0, 1, 2].map((i) => {
      const f = new THREE.Mesh(new THREE.ConeGeometry(2.4 - i * 0.5, 7 - i, 6), ghost(0x56f08a, 0.55 - i * 0.12));
      f.position.set(0, 7 + i * 2, 15);
      torso.add(f);
      return f;
    });
    // Mochila tecnológica: caixa com antena, aletas e luzes verdes.
    solid(chamferBox(26, 26, 12), C.dmetal, 0, 15, -17, [26, 26, 12], torso);
    solid(chamferBox(20, 8, 4), C.metal, 0, 24, -23.5, [20, 8, 4], torso);
    decal(box(16, 2, 1), C.green, 0, 19, -23.4, torso);
    decal(new THREE.CircleGeometry(3.4, 12), C.greenHot, 0, 11, -23.4, torso);
    [-1, 1].forEach((k) => {
      solid(box(3, 18, 8), C.metal, k * 14.5, 14, -17, [3, 18, 8], torso);
      decal(box(1, 12, 1), C.green, k * 16.1, 14, -17, torso);
    });
    const antenna = pivot(torso, 8, 28, -20);
    solid(box(1.6, 12, 1.6), C.metal, 0, 6, 0, [1.6, 12, 1.6], antenna);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(1.6, 8, 6), C.green);
    tip.position.y = 12.5;
    antenna.add(tip);
    const pack = solid(box(20, 20, 6), C.pack, 0, 15, -26, [20, 20, 6], torso);
    pack.visible = false;

    // Braços (manga da roupa tech + luva).
    function sleeve(side) {
      const a = pivot(torso, side * 19, 22, 0);
      a.rotation.z = -side * 0.1;
      solid(chamferBox(10, 13, 10), C.suit, 0, -5.5, 0, [10, 13, 10], a);
      solid(chamferBox(10, 10, 10), C.suit2, 0, -16, 0, [10, 10, 10], a);
      decal(chamferBox(10.8, 1.6, 10.8), C.green, 0, -12, 0, a);
      solid(chamferBox(8.5, 7, 8.5), C.gear, 0, -24, 0.5, [8.5, 7, 8.5], a);
      return a;
    }
    const gunArm = sleeve(-1);
    const stock = pivot(gunArm, 0, 0, 0);
    pistol(stock, Object.assign({}, C, { orange: C.green }));
    gunArm.rotation.x = -1.35;
    const freeArm = sleeve(1);
    // Pulseira-computador no braço livre.
    solid(box(9, 4, 10.5), C.dmetal, 0, -19, 0, [9, 4, 10.5], freeArm);
    decal(box(6, 2.6, 1), C.greenHot, 0, -19, 5.4, freeArm);

    // Cabeça: cabelo cacheado (cachos redondos) e viseira verde de nerd.
    const head = pivot(torso, 0, 30, 0); head.userData.isHead = true;
    solid(chamferBox(25, 25, 23), C.skin, 0, 13, 1, [25, 25, 23], head);
    solid(chamferBox(26, 8, 24, 0.2), C.hair, 0, 25, -1, [26, 8, 24], head);
    const curls = [];
    for (let row = 0; row < 3; row++) {
      for (let k = 0; k < 6; k++) {
        const x = -12.5 + k * 5 + (row % 2 ? 2.5 : 0);
        if (x > 13) continue;
        curls.push([x, 28 + row * 2.8 - Math.abs(x) * 0.12, 9 - row * 8]);
      }
    }
    // Cachos dos lados e atrás.
    [[-14, 22, -2], [14, 22, -2], [-14.5, 17, -6], [14.5, 17, -6], [-10, 22, -11], [0, 23, -12.5], [10, 22, -11], [-5, 17, -12.5], [5, 17, -12.5]].forEach((c) => curls.push(c));
    curls.forEach(([x, y, z], k) => {
      const r = 3.6 + ((k * 37) % 5) * 0.25;
      const c = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), k % 3 ? C.hair : C.hair2);
      c.position.set(x, y, z);
      c.castShadow = true;
      head.add(c);
    });
    solid(box(29, 7, 4), C.dmetal, 0, 16, 12.5, [29, 7, 4], head);
    const visor = decal(box(24, 4.4, 1.2), C.green, 0, 16, 14.6, head);
    solid(box(3, 9, 6), C.dmetal, -14.5, 15, 3, [3, 9, 6], head);
    solid(box(3, 9, 6), C.dmetal, 14.5, 15, 3, [3, 9, 6], head);
    decal(box(5, 1.5, 1), toon(0xa86a52), 0, 7, 12.8, head);

    let phase = 0;
    let t = 0;
    let ult = 0;
    const ud = { kind: 'vex', pack, legs, ult: false };
    function animate(dt, speed, alive) {
      if (!alive) return;
      t += dt;
      ult += ((ud.ult ? 1 : 0) - ult) * Math.min(1, dt * 5);
      const walking = speed > 0.3;
      phase += walking ? speed * dt * 4 : 0;
      const s = walking ? Math.sin(phase) : 0;
      const bob = walking ? 1.6 * Math.abs(Math.sin(phase)) : 0.5 * Math.sin(t * 2);
      legs[0].rotation.x = 0.5 * s;
      legs[1].rotation.x = -0.5 * s;
      torso.position.y = 26 + bob;
      gunArm.rotation.x = -1.35 + 0.06 * s;
      freeArm.rotation.x = 0.42 * s;
      head.rotation.z = 0.02 * Math.sin(t * 1.1);
      antenna.rotation.z = 0.12 * Math.sin(t * 2.3) + (walking ? 0.15 * s : 0);
      tip.material = Math.sin(t * 3) > 0 ? C.green : C.greenHot;
      visor.material = Math.sin(t * 0.9) > -0.97 ? C.green : C.greenHot;
      // Fogo verde da pedra do cinto (maior na Ursa Maior).
      const big = 1 + ult * 1.4;
      stoneFire.forEach((f, i) => {
        const k = 0.8 + 0.25 * Math.sin(t * (11 + i * 3) + i);
        f.scale.set(big * k, big * (0.9 + 0.35 * Math.sin(t * (13 + i * 2))), big * k);
        f.position.y = 7 + i * 2 * big;
      });
      stone.rotation.y = t * 1.5;
    }
    ud.animate = animate;
    root.userData = ud;
    rigWeapon(root, { gunArm, freeArm, stock, gripY: -29 });
    animate(0, 0, true);
    return root;
  }

  // ── Xereta (gato ninja batedor) ─────────────────────────────────
  // Gato malhado em pé, de capuz com orelhas de fora, cachecol, capa com
  // barra laranja, katana nas costas e rabo listrado. No Passo Fantasma
  // (`ud.setPhase(true)`) vira um fantasma violeta translúcido.
  function xereta() {
    const C = {
      cloth: toon(0x2e323a), cloth2: toon(0x22252c), cape: toon(0x363a44), wrap: toon(0x2a2d34),
      fur: toon(0x8a6f5a), furDark: toon(0x4a3a30), cream: toon(0xe8dcce), earIn: toon(0xc98f84),
      nose: toon(0xc46b6b), belt: toon(0x5a3e2b), metal: toon(0x7a808a), gear: toon(0x1e2229),
      orange: toon(0xe4572e), eye: glow(0xd4e070), pupil: glow(0x101114), shoe: toon(0x1d2026),
      pack: toon(0xc0392b),
    };
    const root = new THREE.Group();
    const body = new THREE.Group();
    body.scale.setScalar(UNIT);
    root.add(body);

    // Pernas: calça larga de ninja, caneleira com faixa laranja e pata de gato.
    const legs = [-1, 1].map((side) => {
      const leg = pivot(body, side * 8.5, 26, 0);
      solid(chamferBox(14, 15, 14), C.cloth2, 0, -7.5, 0, [14, 15, 14], leg);
      solid(chamferBox(11, 9, 11), C.wrap, 0, -18, 0, [11, 9, 11], leg);
      decal(box(11.6, 2.2, 1), C.orange, 0, -15.5, 5.6, leg);
      solid(chamferBox(12, 6, 16, 0.15), C.fur, 0, -23, 2, [12, 6, 16], leg);
      // Dedinhos claros da pata.
      [-3.4, 0, 3.4].forEach((x) => {
        const toe = new THREE.Mesh(new THREE.SphereGeometry(2, 8, 6), C.cream);
        toe.position.set(x, -24.6, 9.6);
        leg.add(toe);
      });
      return leg;
    });

    const torso = pivot(body, 0, 26, 0);
    torso.rotation.x = 0.06;
    solid(chamferBox(28, 24, 19), C.cloth, 0, 13, 0, [28, 24, 19], torso);
    // Barra da túnica (cobre o quadril).
    solid(chamferBox(31, 9, 21, 0.05), C.cloth2, 0, -1, 0, [31, 9, 21], torso);
    // Cinto de couro com fivela.
    solid(box(30, 4.5, 20.5), C.belt, 0, 4, 0, [30, 4.5, 20.5], torso);
    solid(box(6, 5.5, 2), C.metal, 0, 4, 10.8, [6, 5.5, 2], torso);
    // Alça laranja na diagonal do peito.
    decal(box(4, 30, 1), C.orange, 0, 15, 9.9, torso, 0.75);
    decal(box(4, 30, 1), C.orange, 0, 15, -9.9, torso, -0.75);

    // Capa: presa nos ombros, balança atrás; barra laranja embaixo.
    const capePivot = pivot(torso, 0, 25, -10.5);
    solid(box(32, 38, 2.4), C.cape, 0, -19, -1, [32, 38, 2.4], capePivot);
    decal(box(32.4, 3.2, 1), C.orange, 0, -36, -2.4, capePivot);
    decal(box(32.4, 3.2, 1), C.orange, 0, -36, 0.4, capePivot);

    // Katana nas costas, na diagonal (cabo por cima do ombro direito).
    const sword = pivot(torso, 2, 16, -14);
    sword.rotation.z = -0.7;
    solid(box(4, 34, 3.5), C.gear, 0, -4, 0, [4, 34, 3.5], sword);
    solid(box(7.5, 2.2, 5.5), C.orange, 0, 14, 0, [7.5, 2.2, 5.5], sword);
    solid(box(3.2, 12, 3.2), C.furDark, 0, 21, 0, [3.2, 12, 3.2], sword);
    solid(box(4.2, 2.6, 4.2), C.orange, 0, 28, 0, [4.2, 2.6, 4.2], sword);

    // Braços: manga escura, faixa no antebraço e mão de gato.
    function arm(side) {
      const a = pivot(torso, side * 17.5, 22, 0);
      a.rotation.z = -side * 0.1;
      solid(chamferBox(10, 12, 10), C.cloth, 0, -5, 0, [10, 12, 10], a);
      solid(chamferBox(9, 11, 9), C.wrap, 0, -15.5, 0, [9, 11, 9], a);
      decal(chamferBox(9.6, 1.6, 9.6), C.orange, 0, -12, 0, a);
      solid(chamferBox(8, 6.4, 8), C.fur, 0, -24, 0.5, [8, 6.4, 8], a);
      return a;
    }
    const gunArm = arm(-1);
    const stock = pivot(gunArm, 0, 0, 0);
    pistol(stock, C);
    gunArm.rotation.x = -1.35;
    const freeArm = arm(1);

    // Rabo listrado (sai das costas, embaixo da capa), em gomos.
    const tail = [];
    let parent = pivot(torso, 0, 1, -9);
    parent.rotation.x = -1.75;
    for (let i = 0; i < 5; i++) {
      const seg = pivot(parent, 0, i === 0 ? 0 : 7.2, 0);
      const r = 3.4 - i * 0.35;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r, 9, 8), i % 2 ? C.furDark : C.fur);
      m.position.y = 4.5;
      m.castShadow = true;
      seg.add(m);
      seg.rotation.x = i === 0 ? 0 : 0.32; // curva para cima
      tail.push(seg);
      parent = seg;
    }
    const tip = new THREE.Mesh(new THREE.SphereGeometry(1.9, 8, 6), C.cream);
    tip.position.y = 9.4;
    parent.add(tip);

    // Cachecol grosso no pescoço.
    solid(chamferBox(26, 6.4, 23), C.wrap, 0, 27.2, 0, [26, 6.4, 23], torso);

    // Cabeça de gato com capuz (orelhas para fora).
    const head = pivot(torso, 0, 30, 0); head.userData.isHead = true;
    solid(chamferBox(24, 21, 21), C.fur, 0, 11.5, 1.5, [24, 21, 21], head);
    // Capuz: cobre topo, lados e nuca; o rosto fica de fora.
    solid(chamferBox(29, 17, 24, 0.25), C.cloth, 0, 16, -2.5, [29, 17, 24], head);
    solid(chamferBox(29, 9, 10), C.cloth, 0, 6, -7.5, [29, 9, 10], head);
    // Orelhas atravessando o capuz.
    const ears = [-1, 1].map((side) => {
      const e = pivot(head, side * 9, 23, 0);
      e.rotation.z = -side * 0.28;
      const outer = new THREE.Mesh(new THREE.ConeGeometry(5, 11, 4), C.cloth);
      outer.rotation.y = Math.PI / 4;
      outer.position.y = 4.5;
      e.add(outer);
      const hull = new THREE.Mesh(outer.geometry, outline());
      hull.scale.setScalar(1.12);
      outer.add(hull);
      const inner = new THREE.Mesh(new THREE.ConeGeometry(2.6, 7, 4), C.earIn);
      inner.rotation.y = Math.PI / 4;
      inner.position.set(0, 3.6, 2.6);
      e.add(inner);
      return e;
    });
    // Rosto: listras na testa, olhos amarelados de pupila fina, focinho claro.
    [-4.5, 0, 4.5].forEach((x) => decal(box(1.6, 5, 1), C.furDark, x, 17.5, 12.2, head, x * -0.05));
    [-1, 1].forEach((side) => {
      decal(box(6, 3.8, 1), C.eye, side * 5.4, 12.6, 12.3, head, side * -0.18);
      decal(box(1.1, 3.4, 1), C.pupil, side * 5.4, 12.6, 12.5, head);
      decal(box(5, 1, 1), C.furDark, side * 9, 7.5, 12.2, head, side * 0.2);
    });
    solid(chamferBox(12, 7, 6), C.cream, 0, 6, 11.8, [12, 7, 6], head);
    decal(box(3.4, 2, 1), C.nose, 0, 9, 15, head);
    // Bigodes.
    [-1, 1].forEach((side) => [0, 1].forEach((k) => {
      decal(box(9, 0.5, 0.5), C.cream, side * 10.5, 6.5 - k * 1.8, 14.4, head, side * (0.12 - k * 0.2));
    }));

    const pack = solid(box(18, 18, 6), C.pack, 0, 14, -16, [18, 18, 6], torso);
    pack.visible = false;

    // Fenda violeta no chão (só no Passo Fantasma).
    const rift = new THREE.Mesh(new THREE.RingGeometry(18, 26, 28), ghost(0xa98bff, 0.5));
    rift.rotation.x = -Math.PI / 2;
    rift.position.y = 0.6;
    rift.visible = false;
    body.add(rift);

    let phase = 0;
    let t = 0;
    const ud = { kind: 'xereta', pack, legs, phased: false };
    function animate(dt, speed, alive) {
      if (!alive) return;
      t += dt;
      const walking = speed > 0.3;
      phase += walking ? speed * dt * 4.4 : 0;
      const s = walking ? Math.sin(phase) : 0;
      const bob = walking ? 1.4 * Math.abs(Math.sin(phase)) : 0.4 * Math.sin(t * 2);
      legs[0].rotation.x = 0.55 * s;
      legs[1].rotation.x = -0.55 * s;
      torso.position.y = 26 + bob;
      gunArm.rotation.x = -1.35 + 0.06 * s;
      freeArm.rotation.x = 0.45 * s;
      capePivot.rotation.x = 0.1 + (walking ? 0.25 + 0.08 * s : 0.03 * Math.sin(t * 1.6));
      tail.forEach((seg, i) => {
        seg.rotation.z = (0.16 + 0.05 * i) * Math.sin(t * 2.2 - i * 0.6 + (walking ? phase * 0.5 : 0));
      });
      // Orelha que mexe de vez em quando.
      const twitch = Math.max(0, Math.sin(t * 0.9) - 0.93) * 6;
      ears[0].rotation.z = 0.28 + twitch * 0.4;
      head.rotation.z = 0.03 * Math.sin(t * 1.1);
      if (ud.phased) {
        rift.visible = true;
        rift.rotation.z = t * 1.2;
        rift.scale.setScalar(1 + 0.08 * Math.sin(t * 5));
      } else rift.visible = false;
    }
    // Passo Fantasma: tudo vira um fantasma violeta translúcido (sem contorno).
    const phantom = ghost(0xa98bff, 0.32);
    function setPhase(on) {
      // Ligado: repassa todo quadro (a arma trocada na mão também vira fantasma).
      if (ud.phased === on && !on) return;
      ud.phased = on;
      root.traverse((o) => {
        if (!o.isMesh || o === rift) return;
        if (o.material === outline()) { o.visible = !on; return; }
        if (on) {
          if (o.material === phantom) return;
          o.userData.baseMat = o.material;
          o.material = phantom;
        } else if (o.userData.baseMat) {
          o.material = o.userData.baseMat;
          o.userData.baseMat = null;
        }
      });
    }
    ud.animate = animate;
    ud.setPhase = setPhase;
    root.userData = ud;
    rigWeapon(root, { gunArm, freeArm, stock, gripY: -29 });
    animate(0, 0, true);
    return root;
  }

  // ── Ursa Menor (holograma de urso robô do Vex) ───────────────────
  // Urso robô de 4 patas, translúcido e verde, com orelhas redondas e
  // viseira. Anda nas 4 patas; no ataque se apoia em 3 e golpeia com a
  // pata dianteira direita (garras + riscos). `claw()` dispara o golpe.
  // `look`: 'holo' (no jogo: holograma), 'aura' (a Ursa Maior em volta do Vex: sem as placas
  // e o núcleo que cortariam o corpo dele) ou 'solid' (de metal, na mão do Vex na seleção).
  function bearBot(scale = 1, look = 'holo') {
    const holo = (o) => ghost(0x56f08a, o);
    const C = look === 'solid'
      ? { shell: toon(0x3f9e62), edge: glow(0x56f08a), hot: glow(0xd6ffe2), claw: toon(0xd9e2ea) }
      : { shell: holo(0.32), edge: glow(0x56f08a), hot: glow(0xd6ffe2), claw: glow(0xb8ffcc) };
    const root = new THREE.Group();
    const body = new THREE.Group();
    body.scale.setScalar(UNIT * 1.25 * scale);
    root.add(body);
    const rig = pivot(body, 0, 0, 0); // inclina o corpo no golpe
    // Patas: [dianteira esq., dianteira dir., traseira esq., traseira dir.].
    function leg(x, z, front) {
      const l = pivot(rig, x, 22, z);
      solid(chamferBox(11, 22, 12), C.shell, 0, -11, 0, [11, 22, 12], l);
      decal(chamferBox(11.6, 1.4, 12.6), C.edge, 0, -15, 0, l);
      // Pé (com garras nas da frente).
      solid(chamferBox(12, 4, 14), C.shell, 0, -20, 1.5, [12, 4, 14], l);
      if (front) {
        [-3.4, 0, 3.4].forEach((cx) => {
          const c = solid(box(2, 2, 6), C.claw, cx, -20.5, 9.5, [2, 2, 6], l);
          c.rotation.x = 0.35;
        });
      }
      return l;
    }
    const legs = [leg(-11, 13, true), leg(11, 13, true), leg(-11, -13, false), leg(11, -13, false)];
    const torso = pivot(rig, 0, 24, 0);
    solid(chamferBox(32, 24, 40, 0.15), C.shell, 0, 10, 0, [32, 24, 40], torso);
    // Placas e linhas de circuito (o que faz parecer robô).
    const aura = look === 'aura';
    if (!aura) {
      // Linhas coladas nas faces retas (sem passar do chanfro do corpo, senão
      // aparece uma placa verde saindo das costas).
      decal(box(1.4, 16, 40.6), C.edge, 0, 9, 0, torso);
      [-1, 1].forEach((k) => decal(box(0.6, 1.4, 24), C.edge, k * 15.95, 11, 0, torso));
    }
    const core = new THREE.Mesh(new THREE.SphereGeometry(5, 10, 8), C.hot);
    core.position.set(0, 12, 0);
    core.visible = !aura;
    torso.add(core);
    const head = pivot(torso, 0, 20, 20);
    solid(chamferBox(24, 21, 20, 0.15), C.shell, 0, 4, 4, [24, 21, 20], head);
    solid(chamferBox(13, 9, 10), C.shell, 0, -1, 16, [13, 9, 10], head);
    decal(box(17, 4, 1.2), C.hot, 0, 8, 14.4, head);
    decal(box(5, 2.5, 1.2), C.edge, 0, 0, 21.4, head);
    [-1, 1].forEach((k) => {
      const ear = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, 3, 12), C.shell);
      ear.rotation.x = Math.PI / 2;
      ear.position.set(k * 10, 16, 2);
      head.add(ear);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(5, 0.6, 4, 16), C.edge);
      ring.position.set(k * 10, 16, 3.6);
      head.add(ring);
    });
    // Rabinho.
    solid(chamferBox(6, 6, 5), C.shell, 0, 16, -21, [6, 6, 5], torso);
    // Riscos da garrada (aparecem no golpe da pata direita).
    const slash = pivot(body, 8, 30, 36);
    const streaks = [-6, 0, 6].map((x) => {
      const m = new THREE.Mesh(box(2, 30, 1), glow(0xd6ffe2));
      m.position.x = x;
      m.rotation.z = 0.5;
      slash.add(m);
      return m;
    });
    slash.visible = false;
    // Base de holograma no chão.
    const disc = new THREE.Mesh(new THREE.RingGeometry(20, 27, 28), ghost(0x56f08a, 0.35));
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.6;
    disc.visible = look === 'holo';
    body.add(disc);
    let phase = 0;
    let t = 0;
    let hit = 0;
    function animate(dt, speed) {
      t += dt;
      const walking = speed > 0.3;
      phase += walking ? speed * dt * 4.5 : 0;
      const s = walking ? Math.sin(phase) : 0;
      // Passo em diagonal: dianteira esq. + traseira dir. juntas.
      legs[0].rotation.x = 0.5 * s;
      legs[3].rotation.x = 0.5 * s;
      legs[1].rotation.x = -0.5 * s;
      legs[2].rotation.x = -0.5 * s;
      torso.position.y = 24 + (walking ? 1.5 * Math.abs(s) : 0.6 * Math.sin(t * 2));
      head.rotation.x = walking ? 0.05 * s : 0.04 * Math.sin(t * 1.5);
      core.scale.setScalar(1 + 0.2 * Math.sin(t * 6));
      // Holograma tremendo de leve.
      body.position.x = Math.sin(t * 37) * 0.01;
      if (hit > 0) {
        hit = Math.max(0, hit - dt * 3.2);
        const k = Math.sin((1 - hit) * Math.PI);
        // Apoio nas 3 patas: inclina para a esquerda e a dianteira direita sobe e desce.
        rig.rotation.z = -0.12 * k;
        rig.rotation.x = -0.1 * k;
        legs[0].rotation.x = 0.1 * k;
        legs[2].rotation.x = -0.1 * k;
        legs[3].rotation.x = 0.05 * k;
        legs[1].rotation.x = -1.9 * k + 0.6 * Math.max(0, 1 - hit * 2);
        legs[1].rotation.z = 0.25 * k;
        slash.visible = hit > 0.1 && hit < 0.6;
        streaks.forEach((m) => { m.scale.y = 0.6 + 0.6 * k; });
      } else {
        rig.rotation.z = 0;
        rig.rotation.x = 0;
        legs[1].rotation.z = 0;
        slash.visible = false;
      }
    }
    root.userData = { kind: 'bear', animate, claw: () => { hit = 1; } };
    animate(0, 0);
    return root;
  }

  // ── Rebites (Especialista, monstro de concreto e lava) ──────────
  // Monstro encorpado do tamanho do Arpão: músculos em blocos de concreto
  // (trapézio alto, peitoral grande, abdômen em gomos, braços grossos); a lava
  // brilha nas juntas e nas rachaduras. Chifres curvos de basalto, olhos de
  // brasa, boca com dentes e sapatas de concreto como pés (a pisada do
  // Martelete racha o chão).
  function rebites() {
    const C = {
      con: toon(0x88847d), conD: toon(0x625e58), conL: toon(0xaaa69e), seam: glow(0xff5a1f),
      hot: glow(0xffb23d), horn: toon(0x3a3531), hornL: toon(0x615a53), tooth: toon(0xc9c5bc),
      orange: toon(0xf26a21), steel: toon(0x8792a0), dsteel: toon(0x4a525e), gear: toon(0x1e2229), pack: toon(0xc0392b),
    };
    const root = new THREE.Group();
    const body = new THREE.Group();
    body.scale.setScalar(UNIT);
    root.add(body);

    // Pernas: coxa grossa, joelho saliente, canela e sapata larga de concreto.
    const legs = [-1, 1].map((side) => {
      const leg = pivot(body, side * 9.5, 28, 0);
      solid(chamferBox(16, 10, 16), C.con, 0, -5, 0, [16, 10, 16], leg);
      decal(box(16.6, 1, 16.6), C.seam, 0, -10.4, 0, leg);
      solid(chamferBox(15, 4, 8), C.conL, 0, -12.5, 3.6, [15, 4, 8], leg); // joelho
      solid(chamferBox(13, 9, 13), C.conD, 0, -17, 0, [13, 9, 13], leg);
      decal(box(1.2, 5, 1), C.hot, side * 2, -16, 6.8, leg, 0.4); // rachaduras de lava
      decal(box(1.2, 4.5, 1), C.hot, side * 2.6, -5, 8.3, leg, -0.35);
      decal(box(13.6, 0.8, 13.6), C.seam, 0, -21, 0, leg);
      solid(chamferBox(17, 6, 21, 0.15), C.con, 0, -25.5, 2.5, [17, 6, 21], leg); // sapata
      decal(box(17.6, 1, 21.6), C.seam, 0, -24.5, 2.5, leg);
      return leg;
    });

    const torso = pivot(body, 0, 28, 0);
    // Abdômen em gomos, peito largo com peitorais salientes e trapézio alto.
    solid(chamferBox(29, 12, 19), C.conD, 0, 11, 0, [29, 12, 19], torso);
    [8, 12.5].forEach((y) => decal(box(16, 0.8, 1), C.seam, 0, y, 9.8, torso));
    decal(box(0.8, 11, 1), C.seam, 0, 10.5, 9.8, torso);
    [-1, 1].forEach((k) => {
      solid(chamferBox(21, 16, 24, -0.08), C.con, k * 10.5, 24.5, 0, [21, 16, 24], torso);
      solid(chamferBox(17, 10, 4, 0.1), C.conL, k * 9.2, 24.5, 12.2, [17, 10, 4], torso); // peitoral
    });
    solid(chamferBox(28, 7, 18, 0.3), C.conL, 0, 33.5, -1, [28, 7, 18], torso); // trapézio
    solid(chamferBox(12, 5, 12), C.conD, 0, 36.5, 0, [12, 5, 12], torso); // pescoço
    decal(box(1, 16, 24.6), C.seam, 0, 24.5, 0, torso);
    decal(box(29.6, 1, 19.6), C.seam, 0, 17, 0, torso);
    // Rachadura brilhante no meio do peito e galhos nos peitorais.
    decal(box(1.4, 5, 1), C.hot, -0.6, 28.5, 14.4, torso, 0.35);
    decal(box(1.4, 5, 1), C.hot, 0.7, 24, 14.4, torso, -0.4);
    decal(box(1.1, 6, 1), C.hot, 7, 25, 14.3, torso, 0.5);
    decal(box(1.1, 6, 1), C.hot, -8, 23, 14.3, torso, -0.4);
    decal(box(1.2, 10, 1), C.hot, 3, 22, -12.3, torso, 0.4);
    // Quadril em blocos de concreto com junta de lava.
    solid(chamferBox(32, 7, 21), C.conD, 0, 2, 0, [32, 7, 21], torso);
    decal(box(1, 7.2, 21.6), C.seam, 0, 2, 0, torso);
    decal(box(32.6, 0.8, 21.6), C.seam, 0, 5.4, 0, torso);
    const pack = solid(box(20, 20, 6), C.pack, 0, 15, -13.5, [20, 20, 6], torso);
    pack.visible = false;

    function sleeve(side) {
      const a = pivot(torso, side * 24.5, 28, 0);
      a.rotation.z = -side * 0.1;
      // Deltoide grande, bíceps e antebraço grossos, punho com os nós brilhando.
      solid(chamferBox(15, 12, 15, 0.2), C.conL, 0, -2, 0, [15, 12, 15], a);
      solid(chamferBox(13.5, 11, 13.5), C.conD, 0, -11.5, 0, [13.5, 11, 13.5], a);
      decal(box(14.1, 0.9, 14.1), C.seam, 0, -16.8, 0, a);
      solid(chamferBox(12.5, 10, 12.5), C.con, 0, -22, 0.3, [12.5, 10, 12.5], a);
      decal(box(13.1, 0.9, 13.1), C.seam, 0, -27.3, 0.3, a);
      solid(chamferBox(12.5, 8, 12.5), C.conL, 0, -31.5, 0.5, [12.5, 8, 12.5], a);
      decal(box(0.8, 3, 1), C.hot, -2.8, -32.5, 6.9, a);
      decal(box(0.8, 3, 1), C.hot, 2.8, -32.5, 6.9, a);
      decal(box(1.1, 6, 1), C.hot, side * 1.5, -11.5, 6.9, a, 0.35);
      decal(box(1.1, 5, 1), C.hot, -side * 1.5, -22, 6.4, a, -0.4);
      return a;
    }
    const gunArm = sleeve(-1);
    const stock = pivot(gunArm, 0, 0, 0);
    pistol(stock, C);
    gunArm.rotation.x = -1.35;
    const freeArm = sleeve(1);

    // Cabeça baixa entre os trapézios: testa franzida, olhos de brasa, boca
    // aberta com dentes e lava por dentro, e dois chifres de basalto.
    const head = pivot(torso, 0, 36, 0); head.userData.isHead = true;
    solid(chamferBox(23, 22, 21, 0.15), C.con, 0, 11, 1, [23, 22, 21], head);
    decal(box(23.6, 1, 21.6), C.seam, 0, 7, 1, head);
    solid(box(24, 3.6, 5), C.conL, 0, 15.5, 10, [24, 3.6, 5], head); // testa
    [-1, 1].forEach((k) => decal(box(5, 1.8, 1), C.hot, k * 5.2, 12.4, 12.6, head, k * 0.25));
    solid(box(4, 4, 3), C.conL, 0, 10, 12, [4, 4, 3], head); // nariz
    decal(box(12, 3.6, 1), C.hot, 0, 4.5, 11.7, head); // boca de lava
    for (let k = 0; k < 5; k++) decal(box(1.4, 1.4, 1), C.tooth, -4.8 + k * 2.4, 5.6, 12.1, head);
    for (let k = 0; k < 4; k++) decal(box(1.4, 1.2, 1), C.tooth, -3.6 + k * 2.4, 3.3, 12.1, head);
    solid(chamferBox(20, 5, 18, 0.2), C.conL, 0, 24.5, 1, [20, 5, 18], head);
    decal(box(1.2, 6, 1), C.hot, 1, 21, 11.9, head, 0.3);
    decal(box(1.2, 5, 1), C.hot, -8.5, 7.5, 11.9, head, -0.3); // lava escorrendo do olho
    // Chifres: três segmentos que saem para fora e curvam para cima.
    [-1, 1].forEach((sgn) => {
      let p = pivot(head, sgn * 10, 21, 1);
      [[3.4, 2.6, 7, -sgn * 1.3], [2.6, 1.7, 6.5, sgn * 0.6], [1.7, 0.15, 7.5, sgn * 0.45]].forEach(([rb, rt, h, rz], i) => {
        const q = new THREE.Group();
        q.rotation.z = rz;
        p.add(q);
        const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 8), i === 1 ? C.hornL : C.horn);
        m.position.y = h / 2;
        q.add(m);
        p = new THREE.Group();
        p.position.y = h;
        q.add(p);
      });
    });

    let phase = 0;
    let t = 0;
    function animate(dt, speed, alive) {
      if (!alive) return;
      t += dt;
      const walking = speed > 0.3;
      phase += walking ? speed * dt * 4 : 0;
      const s = walking ? Math.sin(phase) : 0;
      legs[0].rotation.x = 0.45 * s;
      legs[1].rotation.x = -0.45 * s;
      torso.position.y = 28 + (walking ? 1.4 * Math.abs(s) : 0.4 * Math.sin(t * 2));
      gunArm.rotation.x = -1.35 + 0.06 * s;
      freeArm.rotation.x = 0.4 * s;
      head.rotation.z = 0.02 * Math.sin(t * 1.2);
    }
    root.userData = { kind: 'rebites', pack, legs, animate };
    rigWeapon(root, { gunArm, freeArm, stock, gripY: -35 });
    animate(0, 0, true);
    return root;
  }

  // ── Pássaro-foguete do Vex (Pássaro Inibidor), sólido ────────────
  // Corpo verde de metal, barriga clara, bico amarelo, asas de metal
  // batendo e motor de foguete com chama verde atrás. Bico para +z.
  function rocketBird(scale = 1) {
    const C = {
      body: toon(0x4fc97c), dark: toon(0x2e7a4c), belly: toon(0xe8eef2), beak: toon(0xf2c14a),
      wing: toon(0x8792a0), metal: toon(0x353c47), green: glow(0x56f08a), hot: glow(0xd6ffe2), eye: glow(0xffffff), pupil: toon(0x0b0d10),
    };
    const root = new THREE.Group();
    const body = new THREE.Group();
    body.scale.setScalar(UNIT * scale);
    root.add(body);
    // Corpo em gota (mais grosso na frente).
    const trunk = new THREE.Mesh(new THREE.SphereGeometry(9, 14, 10), C.body);
    trunk.scale.set(1, 0.95, 1.6);
    body.add(trunk);
    const belly = new THREE.Mesh(new THREE.SphereGeometry(8.2, 12, 8), C.belly);
    belly.scale.set(0.85, 0.7, 1.45);
    belly.position.set(0, -2.6, 1);
    body.add(belly);
    decal(box(1.4, 1.4, 22), C.green, 0, 8.4, -1, body);
    // Cabeça redonda, olhos e bico.
    const head = new THREE.Mesh(new THREE.SphereGeometry(7, 14, 10), C.body);
    head.position.set(0, 4, 13);
    body.add(head);
    [-1, 1].forEach((k) => {
      const e = new THREE.Mesh(new THREE.SphereGeometry(2.1, 10, 8), C.eye);
      e.position.set(k * 4.2, 6, 16.6);
      body.add(e);
      const pp = new THREE.Mesh(new THREE.SphereGeometry(1.1, 8, 6), C.pupil);
      pp.position.set(k * 4.9, 6.2, 18.2);
      body.add(pp);
    });
    const beak = new THREE.Mesh(new THREE.ConeGeometry(2.8, 8, 8), C.beak);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 3, 22);
    body.add(beak);
    // Crista de metal.
    solid(box(1.6, 5, 6), C.dark, 0, 11, 12, [1.6, 5, 6], body);
    // Asas de metal (batem).
    const wings = [-1, 1].map((k) => {
      const w = pivot(body, k * 7.5, 3, 1);
      const plate = solid(box(16, 1.6, 12), C.wing, k * 8, 0, -1, [16, 1.6, 12], w);
      plate.rotation.y = -k * 0.25;
      decal(box(12, 1, 1.4), C.green, k * 8, 0.9, 3, w);
      solid(box(10, 1.4, 7), C.wing, k * 15, 0, -5, [10, 1.4, 7], w);
      return w;
    });
    // Motor de foguete atrás e a chama.
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 5.6, 7, 12), C.metal);
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.set(0, 0, -15);
    body.add(nozzle);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(5.2, 0.8, 6, 16), C.green);
    ring.position.set(0, 0, -18.4);
    body.add(ring);
    const flames = [[0, 4, 16, C.hot], [1, 6, 26, C.green]].map(([i, r, h, m]) => {
      const f = new THREE.Mesh(new THREE.ConeGeometry(r, h, 10), m);
      f.rotation.x = -Math.PI / 2;
      f.position.set(0, 0, -19 - h / 2);
      body.add(f);
      return f;
    });
    // Penas do rabo em leque, acima do motor.
    [-1, 0, 1].forEach((k) => {
      const f = solid(box(3, 1.4, 10), C.dark, k * 4, 4, -16, [3, 1.4, 10], body);
      f.rotation.y = k * 0.35;
    });
    let t = 0;
    function animate(dt) {
      t += dt;
      wings.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * 0.55 * Math.sin(t * 16); });
      flames.forEach((f, i) => {
        const k = 0.8 + 0.3 * Math.sin(t * (30 + i * 9));
        f.scale.set(k, 1, k);
        f.scale.y = 0.85 + 0.3 * Math.sin(t * (24 + i * 7) + 1);
      });
    }
    root.userData = { kind: 'rocketBird', animate };
    animate(0);
    return root;
  }

  // ── Armas 3D (loja) ──────────────────────────────────────────────
  // Cada arma é montada no "punho" da mão da arma. Referencial da arma:
  // frente = -y (ao longo do braço esticado), cima = +z, lado = x.
  // f = distância para a frente a partir da mão; u = altura.
  const GUN = {
    steel: () => toon(0x3a414c), dark: () => toon(0x262b33), poly: () => toon(0x1e2229),
    light: () => toon(0x5d6673), orange: () => toon(0xf26a21), teal: () => glow(0x3fd0c9),
  };
  // Peça com contorno mais fino que o do corpo (arma é fina).
  function gpart(geometry, material, x, y, z, size, parent) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    const [w, h, d] = size;
    const hull = new THREE.Mesh(geometry, outline());
    const t = 2;
    hull.scale.set(1 + t / w, 1 + t / h, 1 + t / d);
    mesh.add(hull);
    parent.add(mesh);
    return mesh;
  }
  // Bloco de f1 a f2 (para a frente) e de u1 a u2 (altura), largura w.
  function seg(g, mat, f1, f2, u1, u2, w = 5, x = 0) {
    const len = f2 - f1;
    const h = u2 - u1;
    return gpart(box(w, len, h), mat, x, -(f1 + f2) / 2, (u1 + u2) / 2, [w, len, h], g);
  }
  // Cilindro ao longo da arma (cano, luneta).
  function tube(g, mat, f1, f2, u, r, x = 0) {
    const len = f2 - f1;
    return gpart(new THREE.CylinderGeometry(r, r, len, 8), mat, x, -(f1 + f2) / 2, u, [r * 2, len, r * 2], g);
  }
  // Cilindro atravessado (tambor, cilindro do revólver visto de lado).
  function drum(g, mat, f, u, r, w) {
    const geo = new THREE.CylinderGeometry(r, r, w, 10);
    geo.rotateZ(Math.PI / 2);
    return gpart(geo, mat, 0, -f, u, [w, r * 2, r * 2], g);
  }
  function grip(g, f = 0, mat = GUN.poly()) {
    // 4,2 e não 4,4: com a largura do guarda-mato, as laterais brigam no depth.
    const m = seg(g, mat, f - 3, f + 2.5, -9, -0.5, 4.2);
    m.rotation.x = -0.18;
    return m;
  }
  function stockPart(g, back, u1, u2) {
    return seg(g, GUN.poly(), -back, -5, u1, u2, 4.4);
  }
  function mag(g, f1, f2, depth, mat = GUN.poly(), tilt = 0.12) {
    const m = seg(g, mat, f1, f2, -depth, -0.5, 4);
    m.rotation.x = tilt;
    return m;
  }

  // Lâmina da faca: perfil (frente × altura) extrudado na largura.
  function blade(g, mat) {
    const sh = new THREE.Shape();
    sh.moveTo(3.5, -0.6);
    sh.lineTo(19, -0.6);
    sh.quadraticCurveTo(23, 0.2, 25, 2.3); // ponta
    sh.lineTo(20, 3.2);
    sh.quadraticCurveTo(16, 3.9, 12, 3.7); // costas com o recorte
    sh.lineTo(10, 4.4);
    sh.lineTo(3.5, 4.4);
    sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 1.3, bevelEnabled: false, curveSegments: 6 });
    geo.rotateZ(-Math.PI / 2); // perfil x → frente (−y)
    geo.rotateY(-Math.PI / 2); // perfil y → cima (+z); largura → lado
    geo.computeBoundingBox();
    const c = new THREE.Vector3();
    geo.boundingBox.getCenter(c);
    const size = new THREE.Vector3();
    geo.boundingBox.getSize(size);
    geo.translate(-c.x, -c.y, -c.z);
    return gpart(geo, mat, c.x, c.y, c.z, [size.x, size.y, size.z], g);
  }

  // Cada função devolve { tip: distância da boca do cano, u: altura do cano }.
  const GUN_BUILD = {
    // Faca tática: cabo emborrachado com pomo laranja, guarda escura e
    // lâmina de aço com o fio aceso em azul-piscina.
    knife(g) {
      seg(g, GUN.poly(), -7, 2, -1.4, 2.6, 3.4); // cabo
      seg(g, GUN.dark(), -5, -4, -1.5, 2.7, 3.6); // anéis do cabo
      seg(g, GUN.dark(), -2, -1, -1.5, 2.7, 3.6);
      seg(g, GUN.orange(), -9, -7, -1.8, 3, 3.8); // pomo
      seg(g, GUN.dark(), 2, 3.6, -3, 5.4, 4.2); // guarda
      blade(g, toon(0xc9d2dc));
      seg(g, GUN.teal(), 4, 19, -0.9, -0.3, 1.5); // fio
      return { tip: 25, u: 1.8 };
    },
    sparrow(g) {
      seg(g, GUN.steel(), -3, 15, 0.5, 5);
      seg(g, GUN.dark(), -2, 11, -1.5, 0.5, 4.4);
      grip(g, 0, GUN.orange());
      return { tip: 15, u: 3 };
    },
    wasp(g) {
      seg(g, GUN.steel(), -3, 16, 0.5, 5);
      seg(g, GUN.dark(), 16, 22, 1, 4.5, 4.4);
      seg(g, GUN.dark(), -2, 11, -1.5, 0.5, 4.4);
      grip(g);
      seg(g, GUN.orange(), -3, 2.5, -11, -9, 4.6).rotation.x = -0.18;
      return { tip: 22, u: 2.8 };
    },
    deadeye(g) {
      seg(g, GUN.dark(), -3, 7, -1, 5, 5);
      drum(g, GUN.steel(), 4, 2, 3.4, 5.6);
      seg(g, GUN.steel(), 7, 22, 1.5, 4.5, 3.6);
      seg(g, GUN.dark(), 7, 21, 4.5, 5.5, 2);
      grip(g, -1, GUN.orange());
      return { tip: 22, u: 3 };
    },
    rattler(g) {
      seg(g, GUN.steel(), -4, 18, -0.5, 6);
      seg(g, GUN.dark(), 18, 24, 1.5, 4.5, 3.6);
      seg(g, GUN.dark(), -16, -4, 3.5, 5, 2.2);
      seg(g, GUN.dark(), -17, -15, -3, 5, 4);
      mag(g, 7, 11, 14);
      grip(g);
      seg(g, GUN.orange(), 2, 8, 2, 4.5, 5.4);
      return { tip: 24, u: 3 };
    },
    hurricane(g) {
      seg(g, GUN.steel(), -6, 20, -0.5, 6);
      seg(g, GUN.poly(), 20, 30, -1.5, 4.5, 5.4);
      seg(g, GUN.dark(), 18, 34, 4.5, 7, 3.4);
      seg(g, GUN.dark(), 31, 35, 4, 10, 4.6);
      seg(g, GUN.dark(), 30, 38, 1, 4, 3);
      stockPart(g, 18, -4, 5);
      // Carregador curvo (dois blocos inclinados para a frente).
      mag(g, 9, 13, 8, GUN.poly(), 0.15);
      seg(g, GUN.poly(), 11, 15, -15, -7, 4).rotation.x = 0.45;
      grip(g);
      seg(g, GUN.orange(), 26, 29, 7, 8.5, 3);
      return { tip: 38, u: 2.5 };
    },
    warden(g) {
      seg(g, GUN.steel(), -6, 20, -0.5, 7);
      // Alça de transporte com a mira de ferro traseira.
      seg(g, GUN.dark(), -3, 14, 9, 11, 3);
      seg(g, GUN.dark(), -3, -1, 7, 9, 3);
      seg(g, GUN.dark(), 12, 14, 7, 9, 3);
      seg(g, GUN.dark(), -3, 0, 11, 13.5, 3);
      seg(g, GUN.dark(), 20, 36, 0, 6.5, 5.4);
      // Massa de mira dianteira (triângulo) e cano com quebra-chamas.
      seg(g, GUN.dark(), 34, 37, 6.5, 12, 2.4);
      tube(g, GUN.dark(), 36, 50, 3, 1.2);
      tube(g, GUN.dark(), 49, 53, 3, 1.8);
      stockPart(g, 24, -5, 5);
      seg(g, GUN.orange(), -22, -8, 1, 3, 4.8);
      mag(g, 8, 13, 15, GUN.poly(), 0.18);
      grip(g);
      return { tip: 53, u: 3 };
    },
    // Tempest = fuzil de batalha tipo FAL: coronha fixa, alça de transporte
    // no meio da caixa, guarda-mão com respiros, carregador reto, massa de
    // mira alta perto da boca e quebra-chamas comprido.
    tempest(g) {
      seg(g, GUN.steel(), -6, 24, 0.5, 8.5, 5); // caixa da culatra
      seg(g, GUN.dark(), -4, 22, 8.5, 9.5, 4); // tampa
      seg(g, GUN.dark(), 6, 16, 11.5, 12.6, 2.2); // alça de transporte
      seg(g, GUN.dark(), 6, 7.5, 9.5, 11.5, 2);
      seg(g, GUN.dark(), 14.5, 16, 9.5, 11.5, 2);
      seg(g, GUN.dark(), 19, 21.5, 9.5, 12, 2.4); // alça de mira
      seg(g, GUN.poly(), 24, 40, 1, 7.5, 5.6); // guarda-mão
      for (const f of [27, 30.5, 34]) seg(g, GUN.dark(), f, f + 1.2, 3, 6, 5.8); // respiros
      seg(g, GUN.dark(), 39.5, 44, 3, 7, 3.6); // bloco de gás
      seg(g, GUN.dark(), 41, 43.5, 7, 12.5, 2.2); // massa de mira
      tube(g, GUN.dark(), 40, 56, 4.2, 1.2); // cano
      tube(g, GUN.dark(), 55, 61, 4.2, 1.9); // quebra-chamas
      seg(g, GUN.poly(), -26, -6, -1, 8, 4.4); // coronha fixa
      seg(g, GUN.poly(), -26, -14, -5, -1, 4.4);
      seg(g, GUN.dark(), -28, -26, -5, 8.5, 4.8); // soleira
      mag(g, 10, 15, 14, GUN.poly(), 0.04); // carregador reto
      grip(g);
      seg(g, GUN.orange(), 18, 21, 4, 6.5, 1.5, 3.2); // alavanca de manejo
      return { tip: 61, u: 4.2 };
    },
    mule(g) {
      seg(g, GUN.steel(), -6, 12, -1, 6);
      tube(g, GUN.steel(), 12, 44, 4.2, 1.7);
      tube(g, GUN.dark(), 12, 40, 0.8, 1.5);
      seg(g, GUN.orange(), 18, 30, -1.5, 3.2, 5.6);
      stockPart(g, 24, -5, 5);
      grip(g);
      return { tip: 44, u: 4.2 };
    },
    thunder(g) {
      seg(g, GUN.steel(), -6, 18, -1, 8);
      seg(g, GUN.dark(), 18, 34, 1, 6.5, 5.6);
      seg(g, GUN.dark(), 34, 40, 2, 5.5, 4);
      drum(g, GUN.poly(), 8, -8, 7, 6);
      drum(g, GUN.orange(), 8, -8, 2.6, 6.6);
      stockPart(g, 22, -5, 6);
      grip(g, 0);
      return { tip: 40, u: 3.8 };
    },
    falcon(g) {
      seg(g, GUN.steel(), -6, 16, -1, 6);
      tube(g, GUN.dark(), 16, 46, 3, 1.3);
      seg(g, GUN.poly(), -26, -5, -4, 5, 4.4);
      tube(g, GUN.dark(), -2, 14, 10, 2.4);
      seg(g, GUN.dark(), 1, 4, 6, 8, 2.4);
      seg(g, GUN.dark(), 9, 12, 6, 8, 2.4);
      seg(g, GUN.teal(), 14, 15, 8.2, 11.8, 3.6);
      mag(g, 6, 10, 6);
      grip(g);
      seg(g, GUN.orange(), -3, 0, 1, 3.5, 2.4, 3.6);
      return { tip: 46, u: 3 };
    },
    leviathan(g) {
      seg(g, GUN.steel(), -8, 18, -1, 7.5);
      tube(g, GUN.steel(), 18, 64, 3.5, 1.9);
      seg(g, GUN.dark(), 63, 69, 1, 6, 5);
      seg(g, GUN.poly(), -32, -6, -6, 6, 4.8);
      tube(g, GUN.dark(), -4, 18, 12, 3);
      seg(g, GUN.dark(), 0, 3, 7.5, 9.5, 2.6);
      seg(g, GUN.dark(), 12, 15, 7.5, 9.5, 2.6);
      seg(g, GUN.teal(), 18, 19.2, 9.5, 14.5, 5);
      mag(g, 6, 12, 7);
      grip(g);
      // Ferrolho à mostra: corpo do ferrolho e a alavanca com a bola laranja.
      seg(g, GUN.dark(), -6, 6, 3, 6, 2, 3.4);
      seg(g, GUN.dark(), -5, -3, -1, 3.5, 1.6, 5.2);
      gpart(new THREE.SphereGeometry(1.9, 8, 6), GUN.orange(), 5.6, 4, -1.5, [3.8, 3.8, 3.8], g);
      return { tip: 69, u: 3.5 };
    },
  };
  const GUN_SCALE = { w: 1.4, l: 1.1, h: 1.4 };
  const TWO_HANDED = new Set(['rattler', 'hurricane', 'warden', 'tempest', 'mule', 'thunder', 'falcon', 'leviathan']);

  function disposeTree(obj) {
    obj.traverse((o) => { if (o.geometry && o.material !== outline()) o.geometry.dispose(); });
  }

  /**
   * Liga o sistema de armas a um boneco: ponto de encaixe na mão da arma,
   * pose de duas mãos para armas longas e a boca do cano para os tiros.
   */
  function rigWeapon(root, { gunArm, freeArm, stock, gripY }) {
    const anchor = pivot(gunArm, 0, gripY, 0);
    const base = { gunZ: gunArm.rotation.z, freeZ: freeArm.rotation.z };
    const muzzle = new THREE.Object3D();
    anchor.add(muzzle);
    const ud = root.userData;
    ud.weaponRig = { anchor, stock, gun: null };
    ud.muzzle = muzzle;
    ud.twoHanded = false;
    ud.weaponId = null;
    // Golpe de faca: o braço desce rápido para a frente e volta.
    let swing = 0;
    ud.slash = () => { swing = 1; };
    const inner = ud.animate;
    ud.animate = (dt, speed, alive) => {
      inner(dt, speed, alive);
      if (!alive) return;
      if (swing > 0) {
        swing = Math.max(0, swing - dt * 4);
        gunArm.rotation.x -= Math.sin(swing * Math.PI) * 1.5;
      }
      if (ud.twoHanded) {
        // Duas mãos: arma mais ao centro, a outra mão segura a parte da frente.
        gunArm.rotation.z = 0.42;
        freeArm.rotation.x = gunArm.rotation.x + 0.12;
        freeArm.rotation.z = -0.78;
      } else {
        gunArm.rotation.z = base.gunZ;
        freeArm.rotation.z = base.freeZ;
      }
      // A arma aponta sempre para a frente, mesmo com o braço inclinado.
      anchor.rotation.z = -gunArm.rotation.z;
    };
  }

  /** Troca a arma na mão do boneco (`id` = chave de WEAPONS em domain/weapons.js). */
  function equip(root, id) {
    const ud = root.userData;
    const rig = ud.weaponRig;
    if (!rig || ud.weaponId === id || !GUN_BUILD[id]) return false;
    if (rig.gun) {
      rig.anchor.remove(rig.gun);
      disposeTree(rig.gun);
    }
    const g = new THREE.Group();
    const { tip, u } = GUN_BUILD[id](g);
    // Mais grossa que a escala real: precisa ser lida de cima, num celular.
    g.scale.set(GUN_SCALE.w, GUN_SCALE.l, GUN_SCALE.h);
    rig.anchor.add(g);
    rig.gun = g;
    if (rig.stock) rig.stock.visible = false;
    ud.muzzle.position.set(0, -tip * GUN_SCALE.l, u * GUN_SCALE.h);
    ud.weaponId = id;
    ud.twoHanded = TWO_HANDED.has(id);
    ud.animate(0, 0, true);
    return true;
  }

  // ── Arma caída no chão ─────────────────────────────────────────────
  // A mesma arma da mão, deitada de lado (como cai de verdade): o cano fica
  // na horizontal e a lateral da arma vira para cima. Raiz no chão (y = 0);
  // o cano aponta para +x antes de girar a raiz.
  function droppedGun(id) {
    if (!GUN_BUILD[id]) return null;
    const g = new THREE.Group();
    GUN_BUILD[id](g);
    g.scale.set(GUN_SCALE.w, GUN_SCALE.l, GUN_SCALE.h);
    // Eixos da arma: frente = −y, cima = +z, lado = x. Deitada: lado → cima
    // (+Y do mundo), frente → +X, cima da arma → +Z. Meia-volta em (1,1,0).
    const lay = new THREE.Group();
    lay.quaternion.setFromAxisAngle(new THREE.Vector3(1, -1, 0).normalize(), Math.PI);
    lay.add(g);
    const root = new THREE.Group();
    const holder = new THREE.Group();
    holder.scale.setScalar(UNIT);
    holder.add(lay);
    root.add(holder);
    // Encosta no chão: a parte mais baixa da arma fica em y = 0.
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(holder);
    holder.position.y = -box.min.y + 0.005;
    // Centraliza no ponto onde caiu.
    holder.position.x -= (box.min.x + box.max.x) / 2;
    holder.position.z -= (box.min.z + box.max.z) / 2;
    root.userData = { kind: 'droppedGun', weaponId: id };
    return root;
  }

  // ── Arma em pé (no totem de arma caída) ─────────────────────────────
  // A arma na posição de tiro (cano para a frente, em pé), com o centro na
  // origem — para girar em torno de si mesma.
  function floatingGun(id) {
    if (!GUN_BUILD[id]) return null;
    const g = new THREE.Group();
    GUN_BUILD[id](g);
    g.scale.set(GUN_SCALE.w, GUN_SCALE.l, GUN_SCALE.h);
    const upright = new THREE.Group();
    upright.rotation.x = -Math.PI / 2; // cima da arma (+z) → +Y do mundo
    upright.add(g);
    const holder = new THREE.Group();
    holder.scale.setScalar(UNIT);
    holder.add(upright);
    const root = new THREE.Group();
    root.add(holder);
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(holder);
    const c = new THREE.Vector3();
    box.getCenter(c);
    holder.position.sub(c);
    root.userData = { kind: 'floatingGun', weaponId: id, size: box.getSize(new THREE.Vector3()) };
    return root;
  }

  // ── Boneco de treino (Estande de Treino) ───────────────────────────
  // Saco de pancada num poste com alvo laranja no peito; balança quando apanha.
  function dummy() {
    const C = {
      base: toon(0x353c47), post: toon(0x5d6673), bag: toon(0xc9b48a), bagD: toon(0x9c8763),
      white: toon(0xeef1f4), orange: toon(0xf26a21), dark: toon(0x1e2229),
    };
    const root = new THREE.Group();
    const body = new THREE.Group();
    body.scale.setScalar(UNIT);
    root.add(body);
    solid(new THREE.CylinderGeometry(20, 22, 6, 10), C.base, 0, 3, 0, [44, 6, 44], body);
    solid(new THREE.CylinderGeometry(3, 3, 30, 8), C.post, 0, 20, 0, [6, 30, 6], body);
    const sway = pivot(body, 0, 34, 0);
    solid(chamferBox(30, 40, 22), C.bag, 0, 22, 0, [30, 40, 22], sway);
    decal(chamferBox(31, 3, 23), C.bagD, 0, 10, 0, sway);
    decal(chamferBox(31, 3, 23), C.bagD, 0, 34, 0, sway);
    // Alvo no peito (frente = +z)
    decal(new THREE.CircleGeometry(9, 20), C.white, 0, 24, 11.3, sway);
    decal(new THREE.CircleGeometry(6.5, 20), C.orange, 0, 24, 11.5, sway);
    decal(new THREE.CircleGeometry(3.5, 16), C.white, 0, 24, 11.7, sway);
    decal(new THREE.CircleGeometry(1.6, 12), C.orange, 0, 24, 11.9, sway);
    solid(new THREE.SphereGeometry(10, 12, 8), C.bag, 0, 51, 0, [20, 20, 20], sway);
    decal(box(10, 2, 1), C.dark, 0, 52, 9.6, sway);
    let hit = 0;
    let t = 0;
    function animate(dt, speed, alive) {
      t += dt;
      hit = Math.max(0, hit - dt * 2.5);
      sway.rotation.x = -0.35 * hit * Math.cos(t * 18);
      sway.rotation.z = 0.04 * Math.sin(t * 1.3);
    }
    root.userData = { kind: 'dummy', animate, hit: () => { hit = 1; } };
    return root;
  }

  // Todos os agentes com a mesma altura: cada modelo é escalado para o
  // pescoço (o pivô da cabeça, marcado com `isHead`) ficar em NECK_Y metros.
  // Assim o corpo tem o mesmo tamanho na partida e na apresentação; cabelo,
  // chapéu e chifres continuam por cima. (A hitbox já é igual para todos:
  // CONFIG.hitRadius e CONFIG.agentRadius.)
  const NECK_Y = 0.75;
  function sameHeight(build) {
    return function () {
      const m = build.apply(null, arguments);
      m.updateMatrixWorld(true);
      let head = null;
      m.traverse((o) => { if (!head && o.userData && o.userData.isHead) head = o; });
      if (head) {
        const p = new THREE.Vector3();
        head.getWorldPosition(p);
        if (p.y > 0.1) m.scale.multiplyScalar(NECK_Y / p.y);
      }
      return m;
    };
  }

  return Object.freeze({ faisca: sameHeight(faisca), aurora: sameHeight(aurora), nevoa: sameHeight(nevoa), ferrolho: sameHeight(ferrolho),
    trabuco, arpao: sameHeight(arpao), vex: sameHeight(vex), rebites: sameHeight(rebites), xereta: sameHeight(xereta), bearBot, rocketBird, dummy, equip, droppedGun, floatingGun, weaponIds: Object.keys(GUN_BUILD),
    // Peças para montar modelos fora deste arquivo (p. ex. drone_suporte.js).
    parts: Object.freeze({ UNIT, toon, glow, ghost, box, chamferBox, solid, decal, pivot }) });
})();
