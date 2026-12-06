'use strict';
// Água e balsas (mapa Praia). Ordem de carga: index.html (depois de world.js).
//
// 'w' é água: não bloqueia tiro nem visão, mas ninguém anda nela — só em
// cima de uma balsa. Cada balsa (`map.ferries`) é um retângulo que vai e
// volta entre duas docas: para `wait` s numa ponta, anda `travel` s até a
// outra, para de novo e volta. Quem está em cima é levado junto (aliado ou
// inimigo; armas no chão, bomba e objetos também). A posição depende só do
// relógio das balsas (`world.ferryT`), que anda na fase de compra também.

/** Retângulo da balsa no instante `t`: { x, y, w, h } (x, y = canto noroeste). */
function ferryRect(f, t) {
  const period = 2 * (f.wait + f.travel);
  let u = ((t + (f.phase || 0)) % period + period) % period;
  let k;
  if (u < f.wait) k = 0;
  else if ((u -= f.wait) < f.travel) k = smooth01(u / f.travel);
  else if ((u -= f.travel) < f.wait) k = 1;
  else k = 1 - smooth01((u - f.wait) / f.travel);
  return { x: f.x0 + (f.x1 - f.x0) * k, y: f.y0 + (f.y1 - f.y0) * k, w: f.w, h: f.h };
}

function smooth01(k) {
  return k * k * (3 - 2 * k);
}

/** A balsa está parada numa doca? (0 = primeira, 1 = segunda, null = andando) */
function ferryDocked(f, t) {
  const r = ferryRect(f, t);
  if (Math.abs(r.x - f.x0) < 1e-6 && Math.abs(r.y - f.y0) < 1e-6) return 0;
  if (Math.abs(r.x - f.x1) < 1e-6 && Math.abs(r.y - f.y1) < 1e-6) return 1;
  return null;
}

/** O tile é água? */
function isWaterTile(world, tx, ty) {
  if (!world.water || tx < 0 || ty < 0 || tx >= world.width || ty >= world.height) return false;
  return world.water[ty * world.width + tx] === 1;
}

/** Água fora do caminho das balsas (o A* nunca passa). */
function isDeepWater(world, tx, ty) {
  return isWaterTile(world, tx, ty) && !(world.ferryLane && world.ferryLane[ty * world.width + tx] === 1);
}

/** A balsa (se houver) sob o ponto (x, y) agora. */
function ferryAt(world, x, y) {
  if (!world.ferries || !world.ferries.length) return null;
  const t = world.ferryT || 0;
  for (const f of world.ferries) {
    const r = ferryRect(f, t);
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return f;
  }
  return null;
}

/** Ninguém para com o centro na água, a não ser em cima de uma balsa. */
function blockedByWater(world, x, y) {
  if (!world.water) return false;
  if (!isWaterTile(world, Math.floor(x), Math.floor(y))) return false;
  return !ferryAt(world, x, y);
}

/** Máscaras de água e do caminho das balsas, a partir da grade e do mapa. */
function buildWater(world) {
  const { width: W, height: H, rows } = world;
  let any = false;
  const water = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) if (rows[y][x] === 'w') { water[y * W + x] = 1; any = true; }
  }
  world.water = any ? water : null;
  world.ferries = (world.map && world.map.ferries) || [];
  world.ferryT = 0;
  if (!any) { world.ferryLane = null; return; }
  // Caminho: tiles cujo centro a balsa cobre em algum ponto do trajeto.
  const lane = new Uint8Array(W * H);
  for (const f of world.ferries) {
    const x0 = Math.min(f.x0, f.x1);
    const y0 = Math.min(f.y0, f.y1);
    const x1 = Math.max(f.x0, f.x1) + f.w;
    const y1 = Math.max(f.y0, f.y1) + f.h;
    for (let y = Math.floor(y0); y < Math.ceil(y1); y++) {
      for (let x = Math.floor(x0); x < Math.ceil(x1); x++) {
        if (x + 0.5 > x0 && x + 0.5 < x1 && y + 0.5 > y0 && y + 0.5 < y1 && water[y * W + x]) lane[y * W + x] = 1;
      }
    }
  }
  world.ferryLane = lane;
}

/**
 * Avança o relógio das balsas e leva junto quem (e o que) está em cima:
 * agentes, armas no chão, a bomba e objetos de habilidade.
 */
function updateFerries(world, round, dt) {
  if (!world.ferries || !world.ferries.length) return;
  const t0 = world.ferryT || 0;
  const t1 = t0 + dt;
  for (const f of world.ferries) {
    const a = ferryRect(f, t0);
    const b = ferryRect(f, t1);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    if (!dx && !dy) continue;
    const on = (p) => p && p.x >= a.x && p.x <= a.x + a.w && p.y >= a.y && p.y <= a.y + a.h;
    for (const ag of round.agents) if (ag.alive && on(ag)) { ag.x += dx; ag.y += dy; }
    for (const d of round.drops || []) if (on(d)) { d.x += dx; d.y += dy; }
    for (const dv of round.devices || []) if (on(dv)) { dv.x += dx; dv.y += dy; }
    if (round.bomb && round.bomb.state === 'dropped' && on(round.bomb)) { round.bomb.x += dx; round.bomb.y += dy; }
  }
  world.ferryT = t1;
}

/**
 * Bot no caminho que passa pela água: espera na doca até a balsa encostar,
 * sobe e fica parado em cima até ela chegar do outro lado. Retorna true se
 * o bot deve ficar parado neste passo.
 */
function botFerryWait(world, a, wp) {
  if (!world.water) return false;
  const t = world.ferryT || 0;
  const mine = ferryAt(world, a.x, a.y);
  const wpWater = isWaterTile(world, Math.floor(wp.x), Math.floor(wp.y));
  if (mine) {
    if (ferryAt(world, wp.x, wp.y) === mine) return false; // anda em cima da balsa
    if (wpWater) return true; // o próximo pedaço de água ainda não chegou
    return ferryDocked(mine, t) == null; // desce só com a balsa encostada
  }
  if (!wpWater) return false;
  // Embarca só com a balsa parada na doca (senão ela pode levar para trás).
  const there = ferryAt(world, wp.x, wp.y);
  return !there || ferryDocked(there, t) == null;
}

/** Tile de chão firme mais perto (para objetivos que caíram na água). */
function nearestLand(world, x, y) {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  if (!isWaterTile(world, tx, ty)) return { x, y };
  for (let r = 1; r < 8; r++) {
    for (let oy = -r; oy <= r; oy++) {
      for (let ox = -r; ox <= r; ox++) {
        if (Math.max(Math.abs(ox), Math.abs(oy)) !== r) continue;
        const nx = tx + ox;
        const ny = ty + oy;
        if (!isSolidTile(world, nx, ny) && !isWaterTile(world, nx, ny)) return { x: nx + 0.5, y: ny + 0.5 };
      }
    }
  }
  return { x, y };
}
