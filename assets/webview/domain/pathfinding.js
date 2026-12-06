'use strict';
// A* em grade (8 direções, sem cortar quina). Ordem de carga: index.html.

// ── A* em grade (8 direções, sem cortar quina) ─────────────────────
/**
 * A* em grade. `portals` (opcional, pares de tiles): cada ponta liga à
 * outra com custo 1 — só o ataque passa a caminhar por eles.
 */
function findPath(world, sx, sy, gx, gy, portals) {
  const w = world.width;
  const start = sy * w + sx;
  const goal = gy * w + gx;
  if (isSolidTile(world, gx, gy) || isSolidTile(world, sx, sy) || isDeepWater(world, gx, gy)) return null;
  if (start === goal) return [];
  const g = new Float32Array(w * world.height).fill(Infinity);
  const came = new Int32Array(w * world.height).fill(-1);
  const closed = new Uint8Array(w * world.height);
  const heap = [];
  const jump = new Map();
  if (portals) for (const [p, q] of portals) { jump.set(p.y * w + p.x, q.y * w + q.x); jump.set(q.y * w + q.x, p.y * w + p.x); }
  const h = (i) => {
    if (jump.size) return 0; // com atalho a heurística deixaria de ser admissível
    const dx = Math.abs((i % w) - gx);
    const dy = Math.abs(Math.floor(i / w) - gy);
    return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
  };
  const push = (i, f) => {
    heap.push([f, i]);
    let c = heap.length - 1;
    while (c > 0) {
      const p = (c - 1) >> 1;
      if (heap[p][0] <= heap[c][0]) break;
      [heap[p], heap[c]] = [heap[c], heap[p]];
      c = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let p = 0;
      for (;;) {
        const l = p * 2 + 1;
        const r = l + 1;
        let m = p;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === p) break;
        [heap[p], heap[m]] = [heap[m], heap[p]];
        p = m;
      }
    }
    return top;
  };
  g[start] = 0;
  push(start, h(start));
  while (heap.length) {
    const [, cur] = pop();
    if (cur === goal) break;
    if (closed[cur]) continue;
    closed[cur] = 1;
    const cx = cur % w;
    const cy = Math.floor(cur / w);
    const far = jump.get(cur);
    if (far != null && g[cur] + 1 < g[far]) {
      g[far] = g[cur] + 1;
      came[far] = cur;
      push(far, g[far] + h(far));
    }
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        if (!ox && !oy) continue;
        const nx = cx + ox;
        const ny = cy + oy;
        if (isSolidTile(world, nx, ny) || isDeepWater(world, nx, ny)) continue;
        if (ox && oy && (isSolidTile(world, cx + ox, cy) || isSolidTile(world, cx, cy + oy)
          || isDeepWater(world, cx + ox, cy) || isDeepWater(world, cx, cy + oy))) continue;
        const ni = ny * w + nx;
        const cost = g[cur] + (ox && oy ? Math.SQRT2 : 1);
        if (cost < g[ni]) {
          g[ni] = cost;
          came[ni] = cur;
          push(ni, cost + h(ni));
        }
      }
    }
  }
  if (came[goal] === -1) return null;
  const path = [];
  for (let i = goal; i !== start; i = came[i]) path.push({ x: (i % w) + 0.5, y: Math.floor(i / w) + 0.5 });
  return path.reverse();
}
