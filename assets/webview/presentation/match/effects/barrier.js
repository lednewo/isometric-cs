'use strict';
// Campo de força da fase de compra. Ordem de carga: index.html.

// ── Campo de força ────────────────────────────────────────────────
// Textura de hexágonos desenhada num canvas (sem arquivo de imagem).
function hexTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 56;
  const g = c.getContext('2d');
  g.strokeStyle = 'rgba(190, 235, 255, 0.95)';
  g.lineWidth = 2;
  const hex = (cx, cy, r) => {
    g.beginPath();
    for (let i = 0; i <= 6; i++) {
      const ang = (Math.PI / 3) * i;
      const x = cx + r * Math.cos(ang);
      const y = cy + r * Math.sin(ang);
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.stroke();
  };
  for (const [x, y] of [[16, 14], [48, 14], [0, 42], [32, 42], [64, 42], [16, 70], [48, 70], [16, -14], [48, -14]]) hex(x, y, 16);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createBarrier() {
  barrierGroup = new THREE.Group();
  barrierGroup.visible = false;
  const hex = hexTexture();
  const H = 1.7;
  for (const seg of world.map.barrier) {
    // Vertical {x, y1, y2}: o mesmo campo girado 90°.
    const vertical = seg.y1 != null;
    const w = vertical ? seg.y2 - seg.y1 + 1 : seg.x2 - seg.x1 + 1;
    const cx = vertical ? (seg.at != null ? seg.at : seg.x) : (seg.x1 + seg.x2 + 1) / 2;
    const cz = vertical ? (seg.y1 + seg.y2 + 1) / 2 : (seg.at != null ? seg.at : seg.y);
    const part = new THREE.Group();
    part.position.set(cx, 0, cz);
    if (vertical) part.rotation.y = Math.PI / 2;
    const fieldMat = new THREE.MeshBasicMaterial({ color: 0x2f8fff, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false });
    const field = new THREE.Mesh(new THREE.PlaneGeometry(w, H), fieldMat);
    field.position.set(0, H / 2, 0);
    const map = hex.clone();
    map.needsUpdate = true;
    map.repeat.set(w * 1.6, H * 1.6);
    const gridMat = new THREE.MeshBasicMaterial({
      map, color: 0x8fd8ff, transparent: true, opacity: 0.5, side: THREE.DoubleSide,
      depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const grid = new THREE.Mesh(new THREE.PlaneGeometry(w, H), gridMat);
    grid.position.set(0, H / 2, 0.01);
    // Bordas acesas embaixo e em cima.
    const edgeMat = new THREE.MeshBasicMaterial({ color: 0xa8e4ff });
    const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, 0.06), edgeMat);
    top.position.set(0, H, 0);
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, 0.12), edgeMat);
    base.position.set(0, 0.05, 0);
    part.add(field, grid, top, base);
    barrierGroup.add(part);
    barrierSegs.push({ seg, fieldMat, gridMat, map, flash: 0 });
  }
  scene.add(barrierGroup);
}

/** Alguém tentou atravessar: onda no ponto do toque e clarão no trecho. */
function spawnBarrierFx(ev) {
  let fx = barrierFx.find((f) => f.userData.life <= 0);
  if (!fx) {
    if (barrierFx.length >= 16) return;
    fx = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0xd2f1ff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    fx.add(new THREE.Mesh(new THREE.RingGeometry(0.1, 0.17, 6), mat));
    fx.add(new THREE.Mesh(new THREE.RingGeometry(0.05, 0.09, 6), mat));
    fx.userData.mat = mat;
    fx.userData.life = 0;
    scene.add(fx);
    barrierFx.push(fx);
  }
  fx.position.set(ev.x, 0.85, ev.y);
  fx.userData.life = 0.5;
  for (const b of barrierSegs) {
    const s = b.seg;
    const hit = s.y1 != null
      ? ev.y >= s.y1 - 0.5 && ev.y <= s.y2 + 1.5 && Math.abs(ev.x - (s.at != null ? s.at : s.x)) < 1.1
      : ev.x >= s.x1 - 0.5 && ev.x <= s.x2 + 1.5 && Math.abs(ev.y - (s.at != null ? s.at : s.y)) < 1.1;
    if (hit) b.flash = 1;
  }
}

function updateBarrier(dt) {
  if (!barrierGroup) return;
  const on = !!round && round.phase === 'freeze';
  barrierGroup.visible = on;
  barrierTime += dt;
  for (const b of barrierSegs) {
    b.flash = Math.max(0, b.flash - dt * 2.5);
    const pulse = 0.5 + 0.5 * Math.sin(barrierTime * 3);
    b.fieldMat.opacity = 0.22 + 0.06 * pulse + 0.35 * b.flash;
    b.gridMat.opacity = 0.4 + 0.15 * pulse + 0.5 * b.flash;
    b.map.offset.y = (barrierTime * 0.12) % 1;
  }
  for (const fx of barrierFx) {
    if (fx.userData.life <= 0) { fx.visible = false; continue; }
    fx.userData.life -= dt;
    const k = 1 - Math.max(0, fx.userData.life) / 0.5;
    fx.visible = true;
    fx.scale.setScalar(1 + k * 5);
    fx.children[1].scale.setScalar(1 + k * 3);
    fx.userData.mat.opacity = 0.95 * (1 - k);
  }
}
