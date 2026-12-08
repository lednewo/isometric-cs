'use strict';

// Cintilação dos bonecos (assets/webview/presentation/agents/agent_models.js).
// Duas faces de cores diferentes no MESMO plano, uma por cima da outra, brigam
// no depth buffer e piscam (z-fighting). Este teste monta cada modelo (com
// cada arma na mão) e procura esses pares entre as faces que a câmera da
// partida consegue ver. Detalhe chapado (`decal`) sobre peça é permitido: o
// material dele tem polygonOffset e sempre ganha.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');
const { root } = require('./support/sources');

function loadModels() {
  const context = vm.createContext({ console, window: {} });
  for (const file of ['vendor/three.min.js', 'presentation/agents/agent_models.js']) {
    let code = fs.readFileSync(path.join(root, file), 'utf8');
    if (file.includes('agent_models')) code += '\nthis.AgentModels = AgentModels;';
    // O three.min.js avisa no console que a build clássica é antiga.
    const warn = console.warn;
    console.warn = () => {};
    try { new vm.Script(code, { filename: file }).runInContext(context); } finally { console.warn = warn; }
  }
  return { THREE: context.THREE, AgentModels: context.AgentModels };
}

/** Triângulos visíveis (sem contorno nem transparentes), no espaço do modelo. */
function triangles(THREE, model) {
  model.updateMatrixWorld(true);
  const out = [];
  let id = 0;
  model.traverse((o) => {
    if (!o.isMesh) return;
    for (let p = o; p; p = p.parent) if (p.visible === false) return;
    const mat = o.material;
    if (mat.side === THREE.BackSide || mat.transparent) return;
    const mesh = id++;
    const pos = o.geometry.attributes.position;
    const index = o.geometry.index;
    const count = index ? index.count : pos.count;
    const vertex = (i) => new THREE.Vector3().fromBufferAttribute(pos, index ? index.getX(i) : i).applyMatrix4(o.matrixWorld);
    for (let i = 0; i < count; i += 3) {
      const a = vertex(i);
      const b = vertex(i + 1);
      const c = vertex(i + 2);
      const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
      if (n.length() < 1e-9) continue;
      n.normalize();
      // Câmera a ~50° de cima e o boneco gira em y: face virada para baixo
      // nunca aparece.
      if (n.y * 0.76 + Math.hypot(n.x, n.z) * 0.65 < 0.05) continue;
      out.push({ a, b, c, n, d: n.dot(a), mesh, color: mat.color.getHex(), offset: !!mat.polygonOffset, name: o.geometry.type });
    }
  });
  return out;
}

function inside(THREE, p, t) {
  const v0 = new THREE.Vector3().subVectors(t.c, t.a);
  const v1 = new THREE.Vector3().subVectors(t.b, t.a);
  const v2 = new THREE.Vector3().subVectors(p, t.a);
  const d00 = v0.dot(v0); const d01 = v0.dot(v1); const d02 = v0.dot(v2);
  const d11 = v1.dot(v1); const d12 = v1.dot(v2);
  const inv = 1 / (d00 * d11 - d01 * d01);
  const u = (d11 * d02 - d01 * d12) * inv;
  const w = (d00 * d12 - d01 * d02) * inv;
  return u > 0.02 && w > 0.02 && u + w < 0.98;
}

/** Pares de faces de cores diferentes no mesmo plano e sobrepostas. */
function coplanarPairs(THREE, model) {
  const tris = triangles(THREE, model);
  const found = new Set();
  const centroid = (t) => new THREE.Vector3().add(t.a).add(t.b).add(t.c).divideScalar(3);
  for (let i = 0; i < tris.length; i++) {
    for (let j = i + 1; j < tris.length; j++) {
      const s = tris[i];
      const t = tris[j];
      if (s.mesh === t.mesh || s.color === t.color || s.offset !== t.offset) continue;
      if (s.n.dot(t.n) < 0.995 || Math.abs(s.d - t.d) > 0.0005) continue;
      const overlap = [s.a, s.b, s.c, centroid(s)].some((p) => inside(THREE, p, t))
        || [t.a, t.b, t.c, centroid(t)].some((p) => inside(THREE, p, s));
      if (overlap) found.add(`${s.name} #${s.color.toString(16)} × ${t.name} #${t.color.toString(16)}`);
    }
  }
  return [...found];
}

const { THREE, AgentModels } = loadModels();
const KINDS = ['faisca', 'arpao', 'aurora', 'nevoa', 'ferrolho', 'xereta', 'dummy', 'trabuco'];

for (const kind of KINDS) {
  test(`modelo ${kind}: sem faces coplanares que piscam`, () => {
    assert.deepEqual(coplanarPairs(THREE, AgentModels[kind]()), []);
  });
}

test('armas na mão: sem faces coplanares que piscam', () => {
  for (const id of AgentModels.weaponIds) {
    const model = AgentModels.arpao();
    AgentModels.equip(model, id);
    assert.deepEqual(coplanarPairs(THREE, model), [], id);
  }
});

test('o detector acha um par coplanar de verdade', () => {
  const group = new THREE.Group();
  const a = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xff0000 }));
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 1), new THREE.MeshBasicMaterial({ color: 0x00ff00 }));
  group.add(a, b);
  assert.ok(coplanarPairs(THREE, group).length > 0);
});
