'use strict';
// Geometria: colisão e raycast na grade. Ordem de carga: index.html.

// ── Geometria ──────────────────────────────────────────────────────
function collides(world, x, y, r) {
  const minX = Math.floor(x - r);
  const maxX = Math.floor(x + r);
  const minY = Math.floor(y - r);
  const maxY = Math.floor(y + r);
  for (let ty = minY; ty <= maxY; ty++) {
    for (let tx = minX; tx <= maxX; tx++) {
      if (!isBlockedTile(world, tx, ty) && !isBarrierTile(world, tx, ty)) continue;
      const nx = Math.max(tx, Math.min(x, tx + 1));
      const ny = Math.max(ty, Math.min(y, ty + 1));
      if ((x - nx) ** 2 + (y - ny) ** 2 < r * r) return true;
    }
  }
  return false;
}

function moveAgent(world, a, dx, dy) {
  const r = CONFIG.agentRadius;
  const nx = a.x + dx;
  const ny = a.y + dy;
  if (!collides(world, nx, a.y, r)) a.x = nx;
  if (!collides(world, a.x, ny, r)) a.y = ny;
  // Bateu no campo de força? Guarda o ponto de contato para o efeito visual.
  if (world.barrierOn && a.y !== ny) {
    const tx = Math.floor(nx);
    const ty = Math.floor(ny + Math.sign(dy) * r);
    for (const y of [ty, Math.floor(ny)]) {
      if (isBarrierTile(world, tx, y)) {
        a.barrierHit = { x: nx, y: dy > 0 ? y : y + 1 };
        break;
      }
    }
  }
  if (world.barrierOn && a.x !== nx && !a.barrierHit) {
    const tx = Math.floor(nx + Math.sign(dx) * r);
    const ty = Math.floor(a.y);
    if (isBarrierTile(world, tx, ty)) a.barrierHit = { x: dx > 0 ? tx : tx + 1, y: a.y };
  }
}

/** Distância até a primeira parede na direção (dx, dy) normalizada (DDA). */
function raycastWall(world, x0, y0, dx, dy, maxDist) {
  let tx = Math.floor(x0);
  let ty = Math.floor(y0);
  if (isSolidTile(world, tx, ty)) return 0;
  const stepX = dx > 0 ? 1 : -1;
  const stepY = dy > 0 ? 1 : -1;
  const tDeltaX = dx !== 0 ? Math.abs(1 / dx) : Infinity;
  const tDeltaY = dy !== 0 ? Math.abs(1 / dy) : Infinity;
  let tMaxX = dx > 0 ? (tx + 1 - x0) / dx : dx < 0 ? (x0 - tx) / -dx : Infinity;
  let tMaxY = dy > 0 ? (ty + 1 - y0) / dy : dy < 0 ? (y0 - ty) / -dy : Infinity;
  for (;;) {
    let t;
    if (tMaxX < tMaxY) { t = tMaxX; tMaxX += tDeltaX; tx += stepX; } else { t = tMaxY; tMaxY += tDeltaY; ty += stepY; }
    if (t >= maxDist) return maxDist;
    if (isSolidTile(world, tx, ty)) return t;
  }
}

function lineOfSight(world, x0, y0, x1, y1) {
  const d = Math.hypot(x1 - x0, y1 - y0);
  if (d < 1e-6) return true;
  return raycastWall(world, x0, y0, (x1 - x0) / d, (y1 - y0) / d, d) >= d;
}

function angleDiff(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function rotateToward(from, to, maxStep) {
  const d = angleDiff(from, to);
  if (Math.abs(d) <= maxStep) return to;
  return from + Math.sign(d) * maxStep;
}
