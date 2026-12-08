'use strict';
// Bomba solta, recarga e tiro. Ordem de carga: index.html.

/** Solta a bomba no chão onde o agente está (morte ou botão SOLTAR BOMBA). */
function dropBomb(round, a, byChoice) {
  if (!a.hasBomb) return false;
  const bomb = round.bomb;
  a.hasBomb = false;
  a.wantsAction = false;
  bomb.state = 'dropped';
  bomb.carrierId = null;
  bomb.x = a.x;
  bomb.y = a.y;
  bomb.plantProgress = 0;
  // Quem soltou de propósito não pega de volta na hora (é para entregar).
  bomb.blockId = byChoice ? a.id : null;
  bomb.blockUntil = round.elapsed + CONFIG.bombDropBlock;
  if (byChoice) round.events.push({ type: 'bombDropped', agentId: a.id });
  return true;
}

function startReload(a) {
  if (a.knifeOut) return; // faca na mão: nada para recarregar
  const w = weaponOf(a);
  if (a.reload > 0 || a.ammo >= w.mag || a.reserve <= 0) return;
  a.reload = w.reload;
}

function traceShot(world, round, shooter, angle) {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const wallT = raycastWall(world, shooter.x, shooter.y, dx, dy, weaponOf(shooter).range);
  let bestT = wallT;
  let best = null;
  const r2 = CONFIG.hitRadius * CONFIG.hitRadius;
  const along = []; // todos os inimigos na linha até a parede (para o tiro que atravessa)
  for (const t of round.agents) {
    if (!t.alive || t.team === shooter.team || phased(round, t)) continue; // o tiro passa pelo Xereta fora de fase
    const ox = t.x - shooter.x;
    const oy = t.y - shooter.y;
    const proj = ox * dx + oy * dy;
    if (proj < 0) continue;
    const perp2 = ox * ox + oy * oy - proj * proj;
    if (perp2 > r2) continue;
    const hit = proj - Math.sqrt(r2 - perp2);
    if (hit < wallT) along.push({ t, hit });
    if (hit < bestT) { bestT = hit; best = t; }
  }
  along.sort((p, q) => p.hit - q.hit);
  // Objetos inimigos também levam tiro (Trabuco, clone da Impedância, Pacificador).
  let device = null;
  for (const dv of round.devices || []) {
    if (!shootable(dv) || dv.team === shooter.team) continue;
    const ox = dv.x - shooter.x;
    const oy = dv.y - shooter.y;
    const proj = ox * dx + oy * dy;
    if (proj < 0) continue;
    const perp2 = ox * ox + oy * oy - proj * proj;
    const r2d = deviceRadius(dv) ** 2;
    if (perp2 > r2d) continue;
    const hit = proj - Math.sqrt(r2d - perp2);
    if (hit < bestT) { bestT = hit; best = null; device = dv; }
  }
  return { target: best, device, dist: bestT, dx, dy, along: along.map((h) => h.t), wallDist: wallT };
}

/**
 * Golpe de faca: acerta o inimigo (ou objeto inimigo) mais perto na frente,
 * a até `KNIFE.range`. 50 de dano, um golpe a cada 1,5 s.
 */
function knifeSlash(world, round, a) {
  a.cooldown = KNIFE.interval;
  const reach = KNIFE.range;
  let best = null;
  let bestD = reach;
  for (const t of round.agents) {
    if (!t.alive || t.team === a.team || phased(round, t)) continue;
    const d = Math.hypot(t.x - a.x, t.y - a.y);
    if (d > bestD) continue;
    if (d > 0.5 && Math.abs(angleDiff(a.angle, Math.atan2(t.y - a.y, t.x - a.x))) > 0.8) continue;
    if (!lineOfSight(world, a.x, a.y, t.x, t.y)) continue;
    best = t;
    bestD = d;
  }
  let device = null;
  if (!best) {
    for (const dv of round.devices || []) {
      if (!shootable(dv) || dv.team === a.team) continue;
      const d = Math.hypot(dv.x - a.x, dv.y - a.y);
      if (d > reach + deviceRadius(dv) - 0.2) continue;
      if (Math.abs(angleDiff(a.angle, Math.atan2(dv.y - a.y, dv.x - a.x))) > 0.8) continue;
      device = dv;
      break;
    }
  }
  round.events.push({ type: 'slash', id: a.id, team: a.team, x: a.x, y: a.y, angle: a.angle, hit: !!(best || device) });
  if (best) applyDamage(round, a, best, KNIFE.damage);
  else if (device) damageDevice(world, round, device, KNIFE.damage);
  return true;
}

function tryFire(world, round, a, rng, spread) {
  if (round.phase !== 'live') return false;
  if (!a.alive || a.cooldown > 0) return false;
  if (phased(round, a)) return false; // Passo Fantasma: não atira nem esfaqueia
  if (a.knifeOut) return knifeSlash(world, round, a);
  if (a.reload > 0) return false;
  if (a.ammo <= 0) { startReload(a); return false; }
  const w = weaponOf(a);
  a.ammo--;
  // Frente Fria: atira mais devagar por um tempo.
  a.cooldown = w.interval * (a.fireSlowUntil > round.elapsed ? ICE.fireSlow : 1) / (a.bigBear ? VEX.bigFire : 1);
  // Desvio da arma; andando, soma a imprecisão por movimentação (IMP).
  // Martelete: precisão pela metade enquanto durar o abalo.
  if (a.quakeUntil > round.elapsed) spread = (spread || 0) * 2 + REBITES.quakeSpread;
  // Rajada (Sunrise): cada tiro seguido abre mais; parou de atirar, zera.
  let bloom = 0;
  if (w.spray) {
    if (!(round.elapsed - (a.lastShotAt ?? -Infinity) <= w.spray.reset)) a.spray = 0;
    bloom = a.spray || 0;
    a.spray = Math.min(w.spray.max, bloom + w.spray.add);
    a.lastShotAt = round.elapsed;
  }
  const dev = spread + w.spread + bloom
    + (a.moving ? CONFIG.moveInaccuracy * (a.walking ? CONFIG.walkInaccuracy : 1)
      * CONFIG.moveSpreadMax * (w.moveSpread || 1) : 0);
  // Escopeta: vários bagos, cada um com o próprio desvio.
  for (let i = 0; i < (w.pellets || 1); i++) {
    const shot = traceShot(world, round, a, a.angle + (rng() - 0.5) * 2 * dev);
    if (w.pierce && shot.along.length) {
      // Leviathan: atravessa e acerta todos os enfileirados, até a parede.
      round.events.push({
        type: 'shot', id: a.id, shooterId: a.id, pellet: i, team: a.team, x0: a.x, y0: a.y, hear: w.sound,
        x1: a.x + shot.dx * shot.wallDist, y1: a.y + shot.dy * shot.wallDist,
      });
      for (const t of shot.along) applyDamage(round, a, t, w.damage);
      continue;
    }
    if (i < 3) {
      round.events.push({
        type: 'shot', id: a.id, shooterId: a.id, pellet: i, team: a.team, x0: a.x, y0: a.y, hear: w.sound,
        x1: a.x + shot.dx * shot.dist, y1: a.y + shot.dy * shot.dist,
      });
    }
    if (shot.target) applyDamage(round, a, shot.target, shotDamage(w, shot.dist));
    else if (shot.device) damageDevice(world, round, shot.device, shotDamage(w, shot.dist));
    else hitWallTile(world, round, a.x + shot.dx * (shot.dist + 0.05), a.y + shot.dy * (shot.dist + 0.05), w.damage);
  }
  if (a.ammo === 0) startReload(a);
  return true;
}
