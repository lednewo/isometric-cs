'use strict';
// Malhas dos agentes e traçantes de tiro. Ordem de carga: index.html.

function createAgentMesh() {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.85, 10), bodyMat);
  body.position.y = 0.43;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), new THREE.MeshLambertMaterial({ color: 0xe8c9a8 }));
  head.position.y = 1.02;
  const gun = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.55), new THREE.MeshLambertMaterial({ color: 0x222222 }));
  gun.position.set(0.14, 0.72, 0.3);
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.16), new THREE.MeshLambertMaterial({ color: 0xc0392b }));
  pack.position.set(0, 0.6, -0.3);
  group.add(body, head, gun, pack);
  group.userData = { bodyMat, pack };
  scene.add(group);
  return group;
}

function createTracer() {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
  const material = new THREE.LineBasicMaterial({ color: 0xfff2a8, transparent: true, opacity: 0 });
  const line = new THREE.Line(geometry, material);
  line.frustumCulled = false;
  line.userData.life = 0;
  scene.add(line);
  return line;
}

let muzzleTmp = null;
/** Boca do cano da arma do atirador (modelo 3D visível), ou null. */
function muzzleOf(id) {
  if (!muzzleTmp) muzzleTmp = new THREE.Vector3();
  const a = round && round.agents[id];
  const model = a && agentModels.get(a.team + ':' + a.kind);
  if (!model || !model.visible || !model.userData.muzzle) return null;
  model.updateMatrixWorld(true);
  return model.userData.muzzle.getWorldPosition(muzzleTmp);
}

function spawnTracer(ev) {
  let line = tracers.find((t) => t.userData.life <= 0);
  if (!line) {
    if (tracers.length >= 40) return;
    line = createTracer();
    tracers.push(line);
  }
  const pos = line.geometry.attributes.position;
  // O tiro sai da ponta da arma (não do peito do boneco).
  const m = ev.shooterId != null ? muzzleOf(ev.shooterId) : null;
  if (m) {
    pos.setXYZ(0, m.x, m.y, m.z);
    pos.setXYZ(1, ev.x1, m.y, ev.y1);
  } else {
    pos.setXYZ(0, ev.x0, 0.72, ev.y0);
    pos.setXYZ(1, ev.x1, 0.72, ev.y1);
  }
  pos.needsUpdate = true;
  line.material.color.setHex(ev.team === 'attack' ? 0xffd08a : 0xa8dcff);
  line.userData.life = 0.07;
}
