'use strict';

// ════════════════════════════════════════════════════════════════════
// Modelos 3D dos agentes (low-poly, sombreamento em 3 tons + contorno).
// Script clássico: expõe `AgentModels` como global para o game.js.
//
// Convenções de cada modelo:
// - pés em y = 0, frente para +z (o game.js gira o grupo pelo ângulo do agente);
// - altura total ≈ 1,15 (mesma escala do boneco genérico);
// - `group.userData.animate(dt, speed, alive)` anima caminhada/respiração,
//   onde `speed` é a velocidade no chão (unidades/s) medida pelo game.js;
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
    const t = 2.4;
    hull.scale.set(1 + t / w, 1 + t / h, 1 + t / d);
    mesh.add(hull);
    parent.add(mesh);
    return mesh;
  }

  // Detalhe chapado sem contorno (visor, faixas, rosto).
  function decal(geometry, material, x, y, z, parent, rz = 0) {
    const mesh = new THREE.Mesh(geometry, material);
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
    solid(box(5, 20, 6), C.gear, 0, -36, 1, [5, 20, 6], gunArm);
    solid(box(5, 6, 9), C.gear, 0, -29, -5, [5, 6, 9], gunArm);
    decal(box(5.4, 6, 1), C.orange, 0, -31, 4.2, gunArm);

    // Cabeça / capuz
    const head = pivot(torso, 0, 32, 0);
    head.rotation.x = -0.06;
    solid(chamferBox(46, 27, 42), C.hood, 0, 14.5, -1, [46, 27, 42], head);
    solid(chamferBox(46, 11, 42, 0.32), C.hood, 0, 33.5, -1, [46, 11, 42], head);
    const fz = 20;
    decal(box(30, 24, 1), C.inner, 0, 15, fz + 0.2, head);
    decal(box(25, 19, 1), C.skin, 0, 14, fz + 0.8, head);
    decal(box(26, 6, 1.2), C.hair, -2, 22, fz + 1.3, head, 0.14);
    decal(box(29, 6, 1.2), C.gear, 0, 17, fz + 1.6, head);
    decal(box(24, 2.6, 1), C.teal, 0, 17, fz + 2.3, head);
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
    animate(0, 0, true);
    return root;
  }

  return Object.freeze({ faisca });
})();
