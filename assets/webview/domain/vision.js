'use strict';
// Visão em cone, névoa de guerra, audição e fumaça. Ordem de carga: index.html.

/** Meio-ângulo do cone de visão do agente (o jogador enxerga mais estreito que os bots). */
function fovOf(a) {
  return a.isPlayer ? CONFIG.playerFov : CONFIG.botFov;
}

/**
 * `viewer` enxerga o ponto (x, y)? Dentro do alcance, sem parede no meio e
 * dentro do cone de visão — ou colado nele (`nearSense`), mesmo de costas.
 * Fumaça também corta a visão. `halfFov` null ignora o cone (visão 360°).
 */
function canSee(world, round, viewer, x, y, halfFov) {
  const d = Math.hypot(x - viewer.x, y - viewer.y);
  if (d > CONFIG.viewRange) return false;
  if (halfFov != null && d > (viewer.bot ? CONFIG.botNearSense : CONFIG.nearSense) &&
      Math.abs(angleDiff(viewer.angle, Math.atan2(y - viewer.y, x - viewer.x))) > halfFov) return false;
  return clearSight(world, round, viewer.x, viewer.y, x, y, viewer);
}

/**
 * Marcado pelo Pulso Revelador da equipe `team`, e só enquanto dura (3 s):
 * para essa equipe, a Cortina e a Nevasca não escondem esse agente.
 */
function revealedTo(round, team, e) {
  return e.markedUntil > round.elapsed && e.markedBy === team;
}

/** canSee de um agente: o revelado pelo Pulso aparece através da fumaça (paredes ainda tapam). */
function canSeeAgent(world, round, viewer, e, halfFov) {
  if (!revealedTo(round, viewer.team, e)) return canSee(world, round, viewer, e.x, e.y, halfFov);
  const d = Math.hypot(e.x - viewer.x, e.y - viewer.y);
  if (d > CONFIG.viewRange) return false;
  if (halfFov != null && d > (viewer.bot ? CONFIG.botNearSense : CONFIG.nearSense) &&
      Math.abs(angleDiff(viewer.angle, Math.atan2(e.y - viewer.y, e.x - viewer.x))) > halfFov) return false;
  return lineOfSight(world, viewer.x, viewer.y, e.x, e.y);
}

function visibleEnemies(world, round, a, useFov) {
  const out = [];
  // Cego (Clarão Estático, Frente Fria): não vê ninguém.
  if (a.blindUntil > round.elapsed) return out;
  for (const e of round.agents) {
    if (!e.alive || e.team === a.team || phased(round, e)) continue;
    if (canSeeAgent(world, round, a, e, useFov ? CONFIG.botFov : null)) out.push({ e, d: Math.hypot(e.x - a.x, e.y - a.y) });
  }
  out.sort((p, q) => p.d - q.d);
  return out.map((p) => p.e);
}

/**
 * Algum agente vivo de `team` enxerga `target`? Visão compartilhada pela
 * equipe, cada um com o seu cone (usado pela névoa de guerra da cena).
 */
function visibleToTeam(world, round, team, target) {
  // Passo Fantasma: ninguém vê o Xereta (nem aliado nem inimigo).
  if (phased(round, target)) return false;
  // Marcado pelo Pulso Revelador: o time de quem marcou vê, só enquanto dura.
  if (target.team !== team && revealedTo(round, team, target)) return true;
  for (const a of round.agents) {
    if (!a.alive || a.team !== team) continue;
    if (a.blindUntil > round.elapsed) continue;
    if (canSee(world, round, a, target.x, target.y, fovOf(a))) return true;
  }
  // Drone Libélula: o que ele vê, o time vê.
  for (const dv of round.devices || []) {
    if (dv.kind === 'dragonfly' && dv.team === team && droneSees(world, round, dv, target.x, target.y)) return true;
  }
  return false;
}

/**
 * Quinas da grade onde o contorno das paredes muda de direção (vértice com
 * 1 ou 3 tiles sólidos em volta, ou 2 na diagonal). Calculado uma vez por mundo.
 */
function wallCorners(world) {
  if (world.corners) return world.corners;
  const out = [];
  for (let vy = 1; vy < world.height; vy++) {
    for (let vx = 1; vx < world.width; vx++) {
      // Só a grade fixa: paredes de habilidade (dynSolid) são temporárias.
      const at = (tx, ty) => world.solid[ty * world.width + tx];
      const a = at(vx - 1, vy - 1);
      const b = at(vx, vy - 1);
      const c = at(vx - 1, vy);
      const d = at(vx, vy);
      const n = a + b + c + d;
      if (n === 1 || n === 3 || (n === 2 && a === d)) out.push({ x: vx, y: vy });
    }
  }
  world.corners = out;
  return out;
}

/**
 * Contorno exato da área que o agente enxerga, ordenado pelo ângulo: raios
 * uniformes no arco (a cada `arcStep` rad) mais dois raios rentes a cada
 * quina de parede ao alcance, para a sombra sair reta e sem serrilhado.
 * halfFov = π dá o círculo inteiro. Não inclui a origem.
 */
function visionShape(world, x, y, angle, halfFov, range, arcStep = 0.04) {
  const rel = [];
  const n = Math.max(2, Math.ceil((2 * halfFov) / arcStep));
  for (let i = 0; i <= n; i++) rel.push(-halfFov + (2 * halfFov * i) / n);
  const eps = 1e-4;
  for (const c of wallCorners(world)) {
    const dx = c.x - x;
    const dy = c.y - y;
    if (Math.abs(dx) > range || Math.abs(dy) > range || dx * dx + dy * dy > range * range) continue;
    const r = angleDiff(angle, Math.atan2(dy, dx));
    if (r - eps >= -halfFov) rel.push(r - eps);
    if (r + eps <= halfFov) rel.push(r + eps);
  }
  rel.sort((p, q) => p - q);
  const pts = [];
  for (const r of rel) {
    const dx = Math.cos(angle + r);
    const dy = Math.sin(angle + r);
    const d = raycastWall(world, x, y, dx, dy, range);
    pts.push({ x: x + dx * d, y: y + dy * d });
  }
  return pts;
}

/** Bots que ouvem um passo ou tiro inimigo (sem ver) guardam de onde veio. */
function botsHear(world, round, from) {
  for (let i = from; i < round.events.length; i++) {
    const ev = round.events[i];
    if (ev.type !== 'step' && !(ev.type === 'shot' && !ev.pellet)) continue;
    for (const b of round.agents) {
      if (!b.alive || !b.bot || !hearsSound(world, round, b, ev)) continue;
      b.bot.heard = { x: ev.type === 'shot' ? ev.x0 : ev.x, y: ev.type === 'shot' ? ev.y0 : ev.y, t: round.elapsed };
    }
  }
}

/**
 * `listener` ouve o evento de som (`shot` ou `step`) sem ver quem o fez?
 * Som atravessa parede; só conta inimigo fora da visão da equipe.
 */
function hearsSound(world, round, listener, ev) {
  if (!listener) return false;
  // O Ferrolho ouve o Trabuco e a mina dele de qualquer lugar.
  if (ev.ownerId != null && ev.ownerId === listener.id) return true;
  if (ev.team === listener.team) return false;
  const range = ev.type === 'shot' ? ev.hear || CONFIG.shotHearRange : ev.type === 'step' ? CONFIG.stepHearRange : 0;
  const x = ev.type === 'shot' ? ev.x0 : ev.x;
  const y = ev.type === 'shot' ? ev.y0 : ev.y;
  if (Math.hypot(x - listener.x, y - listener.y) > range) return false;
  const source = round.agents[ev.id];
  return !(source && source.alive && visibleToTeam(world, round, listener.team, source));
}

/** Linha de visão que também é cortada pela fumaça (Cortina Gélida). */
function clearSight(world, round, x0, y0, x1, y1, viewer) {
  return lineOfSight(world, x0, y0, x1, y1) && !smokeBlocks(round, x0, y0, x1, y1) && !blizzardBlocks(round, x0, y0, x1, y1)
    && !tunnelBlocks(round, x0, y0, x1, y1);
}

function smokeBlocks(round, x0, y0, x1, y1) {
  if (!round.zones) return false;
  for (const z of round.zones) {
    if (z.kind !== 'smoke') continue;
    // Os dois dentro da mesma Cortina: se veem (só o interior é visível).
    if (Math.hypot(x0 - z.x, y0 - z.y) < z.r && Math.hypot(x1 - z.x, y1 - z.y) < z.r) continue;
    if (segmentCircle(x0, y0, x1, y1, z.x, z.y, z.r)) return true;
  }
  return false;
}

/** O segmento (x0,y0)-(x1,y1) passa a menos de r de (cx,cy)? */
function segmentCircle(x0, y0, x1, y1, cx, cy, r) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((cx - x0) * dx + (cy - y0) * dy) / len2));
  return Math.hypot(x0 + dx * t - cx, y0 + dy * t - cy) < r;
}
