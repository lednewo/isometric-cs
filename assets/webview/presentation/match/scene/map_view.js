'use strict';
// Chão, prédios, ambiência e montagem do mapa na cena. Ordem de carga: index.html.

function toWorld3(x, y, h = 0) {
  return new THREE.Vector3(x, h, y);
}

function buildFloorTexture() {
  const px = 16;
  const canvas = document.createElement('canvas');
  canvas.width = world.width * px;
  canvas.height = world.height * px;
  const ctx = canvas.getContext('2d');
  for (let y = 0; y < world.height; y++) {
    for (let x = 0; x < world.width; x++) {
      const c = world.rows[y][x];
      let color = (x + y) % 2 ? '#3b4048' : '#383d45';
      if (SITE_TILES.includes(c)) color = (x + y) % 2 ? '#5a4a35' : '#56462f';
      if (c === 'T') color = '#4a3d2e';
      if (c === 'D') color = '#2e3d4f';
      if (c === 'P') color = '#3a2e5a';
      ctx.fillStyle = color;
      ctx.fillRect(x * px, y * px, px, px);
    }
  }
  ctx.font = `bold ${px * 4}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffcc6633';
  if (world.training) {
    // Estande de Treino: linhas de distância a partir do ponto de partida.
    ctx.strokeStyle = '#ffffff22';
    ctx.lineWidth = 2;
    ctx.fillStyle = '#ffffff55';
    ctx.font = `bold ${px * 1.2}px sans-serif`;
    for (const m of [5, 10, 15, 20]) {
      const y = (27.5 - m) * px;
      ctx.beginPath();
      ctx.moveTo(3 * px, y);
      ctx.lineTo(45 * px, y);
      ctx.stroke();
      ctx.fillText(m + ' m', 4.5 * px, y - px * 0.6);
    }
  }
  for (const site of world.siteNames) {
    const tiles = world.sites[site];
    const cx = tiles.reduce((s, t) => s + t.x, 0) / tiles.length + 0.5;
    const cy = tiles.reduce((s, t) => s + t.y, 0) / tiles.length + 0.5;
    ctx.fillText(site, cx * px, cy * px);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  return texture;
}

let mapGroup = null;
let mapArt = null; // arte do mapa (map_art.js); sem ele, o visual simples abaixo
let hemiLight = null;
let sunLight = null;

// Céu e luz padrão (Porto). Cada mapa pode trazer os seus (`mapArt.ambience`).
const DEFAULT_AMBIENCE = Object.freeze({
  background: 0x101820, sky: 0xe4ecff, ground: 0x2f3540, hemi: 1.55,
  sun: 0xfff0da, sunIntensity: 1.35, sunPosition: [-6, 12, 4], fog: [0.02, 0.035, 0.06],
});

/** Aplica céu, luzes e cor da névoa de guerra do mapa (ou o padrão). */
function applyAmbience(a) {
  const amb = Object.assign({}, DEFAULT_AMBIENCE, a || {});
  if (scene) scene.background = new THREE.Color(amb.background);
  if (hemiLight) {
    hemiLight.color.setHex(amb.sky);
    hemiLight.groundColor.setHex(amb.ground);
    hemiLight.intensity = amb.hemi;
  }
  if (sunLight) {
    sunLight.color.setHex(amb.sun);
    sunLight.intensity = amb.sunIntensity;
    sunLight.position.set(amb.sunPosition[0], amb.sunPosition[1], amb.sunPosition[2]);
  }
  if (fog) fog.mesh.material.uniforms.uColor.value.setRGB(amb.fog[0], amb.fog[1], amb.fog[2]);
}

/**
 * Troca o mapa (sorteio da partida, ou Estande de Treino): refaz a malha do
 * chão e das paredes e o campo de força. `map`: definição de `MAPS`.
 */
function setWorld(rows, training, map) {
  world = createWorld(rows, map || (training ? TRAINING_MAP : MAPS.porto));
  world.training = !!training;
  if (barrierGroup) {
    scene.remove(barrierGroup);
    barrierSegs.length = 0;
    createBarrier();
  }
  visionCache.clear();
  if (mapGroup) {
    scene.remove(mapGroup);
    mapGroup.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of mats) { if (m.map) m.map.dispose(); m.dispose(); }
    });
  }
  buildMap();
}

function buildMap() {
  mapGroup = new THREE.Group();
  scene.add(mapGroup);
  const addToMap = (o) => mapGroup.add(o);
  if (typeof setRainSound === 'function') setRainSound(!!(world.map && world.map.rain));
  if (typeof MapArt !== 'undefined') {
    mapArt = MapArt.build(THREE, mapGroup, world, { isSolidTile, pixelRatio: Math.min(window.devicePixelRatio || 1, 2) });
    applyAmbience(mapArt.ambience);
    return;
  }
  mapArt = null;
  applyAmbience(null);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(world.width, world.height),
    new THREE.MeshLambertMaterial({ map: buildFloorTexture() }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(world.width / 2, 0, world.height / 2);
  addToMap(floor);

  const walls = [];
  const crates = [];
  for (let y = 0; y < world.height; y++) {
    for (let x = 0; x < world.width; x++) {
      const c = world.rows[y][x];
      if (c !== '#' && SOLID_TILES.includes(c)) crates.push([x, y]);
      if (c !== '#') continue;
      // Só paredes que encostam em chão viram bloco; o miolo fica escuro.
      let edge = false;
      for (let oy = -1; oy <= 1 && !edge; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          if (!isSolidTile(world, x + ox, y + oy)) { edge = true; break; }
        }
      }
      if (edge) walls.push([x, y]);
    }
  }
  const matrix = new THREE.Matrix4();
  const wallMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1.1, 1),
    new THREE.MeshLambertMaterial({ color: COLORS.wall }),
    walls.length,
  );
  walls.forEach(([x, y], i) => {
    matrix.makeTranslation(x + 0.5, 0.55, y + 0.5);
    wallMesh.setMatrixAt(i, matrix);
  });
  addToMap(wallMesh);

  const crateMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.92, 0.8, 0.92),
    new THREE.MeshLambertMaterial({ color: COLORS.crate }),
    crates.length,
  );
  crates.forEach(([x, y], i) => {
    matrix.makeTranslation(x + 0.5, 0.4, y + 0.5);
    crateMesh.setMatrixAt(i, matrix);
  });
  addToMap(crateMesh);

  // Teto escuro sobre a massa sólida para o mapa "recortado" se destacar.
  const roof = new THREE.Mesh(
    new THREE.PlaneGeometry(world.width + 40, world.height + 40),
    new THREE.MeshBasicMaterial({ color: 0x101820 }),
  );
  roof.rotation.x = -Math.PI / 2;
  roof.position.set(world.width / 2, -0.01, world.height / 2);
  addToMap(roof);
}
