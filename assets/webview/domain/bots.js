'use strict';
// Bots: objetivo, caminho, mira e reação. Ordem de carga: index.html.

function tileOf(p) {
  return { x: Math.floor(p.x), y: Math.floor(p.y) };
}

function setBotGoal(world, a, goal) {
  const b = a.bot;
  if (!goal) { b.goalKey = null; b.path = null; return; }
  const gt = tileOf(goal);
  const key = gt.x + ',' + gt.y;
  if (key === b.goalKey && b.path) return;
  const st = tileOf(a);
  b.goalKey = key;
  b.path = findPath(world, st.x, st.y, gt.x, gt.y, a.team === 'attack' ? world.portals : null) || [];
  b.pathIdx = 0;
  b.stuck = 0;
}

function guardSpot(world, bomb, rng) {
  for (let i = 0; i < 20; i++) {
    const x = Math.floor(bomb.x + (rng() - 0.5) * 8);
    const y = Math.floor(bomb.y + (rng() - 0.5) * 8);
    if (!isBlockedTile(world, x, y) && lineOfSight(world, x + 0.5, y + 0.5, bomb.x, bomb.y)) return { x: x + 0.5, y: y + 0.5 };
  }
  return { x: bomb.x, y: bomb.y };
}

function nearestBotTo(round, team, p) {
  let best = null;
  let bestD = Infinity;
  for (const a of round.agents) {
    if (!a.alive || !a.bot || a.team !== team) continue;
    const d = Math.hypot(a.x - p.x, a.y - p.y);
    if (d < bestD) { bestD = d; best = a; }
  }
  return best;
}

function chooseBotGoal(world, round, a, rng) {
  const b = a.bot;
  const bomb = round.bomb;
  // Arma melhor no chão por perto: vai pegar (menos quem tem de desarmar).
  const mustDefuse = a.team === 'defense' && bomb.state === 'planted' && nearestBotTo(round, 'defense', bomb) === a;
  // Tática do time (stage/execute, lurk, rotação, cura; `tactics.js`).
  const tactic = tacticalGoal(world, round, a);
  if (tactic && b.urgent) return tactic;
  // Quem leva a bomba vai plantar: não para para buscar arma nem procurar
  // inimigo; espera o time no ponto de reunião só enquanto sobra tempo.
  if (a.team === 'attack' && a.hasBomb && bomb.state === 'carried') {
    if (tactic && round.time > TACTICS.plantRush) return tactic;
    return { x: b.siteGoal.x + 0.5, y: b.siteGoal.y + 0.5 };
  }
  const drop = mustDefuse ? null : botDropGoal(round, a);
  b.dropGoal = drop ? drop.id : null;
  if (drop) return { x: drop.x, y: drop.y };
  if (tactic) return tactic;
  if (a.team === 'attack') {
    // Bomba no chão: o bot mais perto vai buscar. No começo do round, se o
    // jogador ataca, os bots esperam um pouco para ele poder pegar primeiro.
    const waitPlayer = bomb.fresh && round.playerSide === 'attack' && round.elapsed < CONFIG.bombGrabDelay;
    if (bomb.state === 'dropped' && !waitPlayer && nearestBotTo(round, 'attack', bomb) === a) return { x: bomb.x, y: bomb.y };
    if (bomb.state === 'planted') {
      if (!b.guardGoal) b.guardGoal = guardSpot(world, bomb, rng);
      return b.guardGoal;
    }
    // Perdeu o inimigo de vista há pouco e ele estava perto: vai procurar.
    const seen = b.lastSeen && round.elapsed - b.lastSeen.t < CONFIG.botSearchMemory ? b.lastSeen : null;
    if (seen && Math.hypot(seen.x - a.x, seen.y - a.y) < 10) return { x: seen.x, y: seen.y };
    return { x: b.siteGoal.x + 0.5, y: b.siteGoal.y + 0.5 };
  }
  // Bomba plantada: todos vão para cima dela. O bot mais perto desarma
  // (se o jogador não estiver desarmando) e os outros protegem em volta.
  if (bomb.state === 'planted') {
    const player = round.agents.find((x) => x.isPlayer);
    const playerDefusing = player && player.alive && bomb.defuserId === player.id;
    // Retake: só desarma com o site limpo (ou sem tempo para esperar).
    if (!playerDefusing && nearestBotTo(round, 'defense', bomb) === a && retakeReady(round)) return { x: bomb.x, y: bomb.y };
    if (!b.guardGoal) b.guardGoal = guardSpot(world, bomb, rng);
    return b.guardGoal;
  }
  // Zona fixa do papel sorteado no round (`roles` do mapa).
  return { x: b.hold.x + 0.5, y: b.hold.y + 0.5 };
}


function followPath(world, round, a, dt) {
  const b = a.bot;
  a.moving = false;
  if (!b.path || b.pathIdx >= b.path.length) {
    // Parado: olha para o último som inimigo que ouviu; senão, para o
    // lado de onde o inimigo costuma vir (`watch` do mapa).
    const heard = b.heard && round.elapsed - b.heard.t < CONFIG.botHearMemory ? b.heard : null;
    const seen = b.lastSeen && round.elapsed - b.lastSeen.t < CONFIG.botSearchMemory ? b.lastSeen : null;
    const w = heard || seen || world.map.watch[a.team];
    a.angle = rotateToward(a.angle, Math.atan2(w.y - a.y, w.x - a.x), CONFIG.botTurnRate * (heard ? 0.8 : 0.3) * dt);
    return;
  }
  if (botHoldsOnSound(round, a, dt)) return;
  if (a.rootedUntil > round.elapsed) { a.moving = false; return; } // preso no Sumidouro
  let wp = b.path[b.pathIdx];
  let d = Math.hypot(wp.x - a.x, wp.y - a.y);
  if (d < 0.2) {
    b.pathIdx++;
    if (b.pathIdx >= b.path.length) return;
    wp = b.path[b.pathIdx];
    d = Math.hypot(wp.x - a.x, wp.y - a.y);
  }
  const step = Math.min(d, CONFIG.botSpeed * (a.speedNow || 1) * dt);
  const flip = a.confusedNow ? -1 : 1;
  moveAgent(world, a, ((wp.x - a.x) / d) * step * flip, ((wp.y - a.y) / d) * step * flip);
  a.angle = rotateToward(a.angle, Math.atan2(wp.y - a.y, wp.x - a.x), CONFIG.botTurnRate * dt);
  a.moving = true;
}

function updateBot(world, round, a, dt, rng) {
  const b = a.bot;
  // Pacificador: paralisado, sem arma na mão.
  if (a.detainedUntil > round.elapsed) { a.moving = false; a.wantsAction = false; return; }
  // Drone Libélula no ar: parado, pilotando o drone.
  const drone = droneOf(round, a);
  if (drone) { a.moving = false; a.wantsAction = false; botFlyDrone(world, round, a, drone, dt); return; }
  b.think -= dt;
  if (b.think <= 0) {
    b.think = 0.15;
    const enemy = visibleEnemies(world, round, a, true)[0] || null;
    if (enemy) {
      if (b.targetId !== enemy.id) {
        b.targetId = enemy.id;
        // Quem está parado "segurando o ângulo" reage mais rápido.
        b.reaction = CONFIG.botReaction * (0.7 + rng() * 0.6) * (a.moving ? 1.25 : 0.7);
        // Já esperava o inimigo ali (ouviu o som): reage mais rápido.
        const h = b.heard;
        if (h && round.elapsed - h.t < CONFIG.botHearMemory && Math.hypot(enemy.x - h.x, enemy.y - h.y) < 4) b.reaction *= 0.6;
      }
      round.intel[a.team] = { x: enemy.x, y: enemy.y, t: round.elapsed };
      b.lastSeen = { x: enemy.x, y: enemy.y, t: round.elapsed };
    } else {
      b.targetId = null;
    }
    setBotGoal(world, a, chooseBotGoal(world, round, a, rng));
    botTacticalAbilities(world, round, a, rng);
    // Preso numa quina (ou empurrado por um colega): recalcula o caminho.
    if (a.moving && Math.hypot(a.x - b.lastX, a.y - b.lastY) < 0.05) {
      b.stuck += 0.15;
      if (b.stuck > 1) b.goalKey = null;
    } else {
      b.stuck = 0;
    }
    b.lastX = a.x;
    b.lastY = a.y;
  }

  // Na fase de compra o bot só se posiciona: não persegue nem mira ninguém.
  // Passo Fantasma: o alvo fora de fase some, e o bot fora de fase não briga (só anda).
  const target = b.targetId != null && round.phase === 'live' && !phased(round, a)
    && !phased(round, round.agents[b.targetId]) ? round.agents[b.targetId] : null;
  a.wantsAction = false;
  botArm(a);
  // Bomba: já começou a plantar → termina (5 s) mesmo vendo inimigo; parar
  // zeraria o progresso e o ataque não plantava nunca.
  if (round.phase === 'live' && a.hasBomb && round.bomb.plantProgress > 0 && actionFor(world, round, a) === 'plant') {
    a.wantsAction = true;
    a.moving = false;
    return;
  }
  // Bomba plantada perto de explodir: sem tempo de desarmar, corre para fora
  // do raio (não para para atirar).
  if (round.phase === 'live' && bombFlee(round, a)) {
    followPath(world, round, a, dt);
    return;
  }
  // Ursa Menor inimiga: começou a atirar, atira até ela morrer (segue com a
  // mira mesmo quando ela sai do campo de visão). Colada (até 6 m), vem antes
  // do inimigo à vista — é ela que está arranhando.
  const bear = botBearTarget(world, round, a);
  if (bear && (!target || !target.alive || Math.hypot(bear.x - a.x, bear.y - a.y) < VEX.bearThreat)) {
    a.moving = false;
    const desired = Math.atan2(bear.y - a.y, bear.x - a.x);
    const dist = Math.hypot(bear.x - a.x, bear.y - a.y);
    a.angle = rotateToward(a.angle, desired, CONFIG.botTurnRate * 1.4 * dt);
    const tol = Math.max(0.12, Math.atan2(VEX.bearR * 0.8, Math.max(dist, 0.1)));
    if (dist <= weaponOf(a).range && Math.abs(angleDiff(a.angle, desired)) < tol) {
      if (a.beam && a.voltUntil > round.elapsed) fireBeam(world, round, a, dt);
      else tryFire(world, round, a, rng, CONFIG.botSpread);
    }
    return;
  }
  if (target && target.alive) {
    b.reaction -= dt;
    a.moving = false;
    const desired = Math.atan2(target.y - a.y, target.x - a.x);
    a.angle = rotateToward(a.angle, desired, CONFIG.botTurnRate * dt);
    const dist = Math.hypot(target.x - a.x, target.y - a.y);
    const range = weaponOf(a).range;
    // Viu o inimigo mas ele está fora do alcance da arma (pistola, SMG,
    // escopeta): chega até o alcance e atira (a defesa também; ela só não sai
    // procurando quem não está vendo). Com a faca: corre até colar.
    if (a.knifeOut && dist > range * 0.75) {
      // Faca: corre para cima do inimigo.
      const k = (CONFIG.botSpeed * (a.speedNow || 1) * dt) / dist;
      moveAgent(world, a, (target.x - a.x) * k, (target.y - a.y) * k);
      a.moving = true;
    } else if (dist > range * 0.65) {
      // Arma de alcance curto: chega bem dentro do alcance (onde o tiro
      // acerta mesmo com a imprecisão) antes de atirar.
      const k = (CONFIG.botSpeed * dt) / dist;
      moveAgent(world, a, (target.x - a.x) * k, (target.y - a.y) * k);
      a.moving = true;
    } else if (b.reaction <= 0 && Math.abs(angleDiff(a.angle, desired)) < 0.12) {
      botAbilities(world, round, a, target, rng);
      if (a.beam && a.voltUntil > round.elapsed) fireBeam(world, round, a, dt);
      else tryFire(world, round, a, rng, CONFIG.botSpread);
    }
    return;
  }
  // Sem inimigo à vista: atira em objeto inimigo que estiver vendo (clone,
  // Trabuco, Pacificador, Calafetar).
  const obj = round.phase === 'live' && !(a.blindUntil > round.elapsed) ? botObjectTarget(world, round, a) : null;
  if (obj) {
    a.moving = false;
    const desired = Math.atan2(obj.y - a.y, obj.x - a.x);
    a.angle = rotateToward(a.angle, desired, CONFIG.botTurnRate * dt);
    if (Math.abs(angleDiff(a.angle, desired)) < 0.12) {
      if (a.beam && a.voltUntil > round.elapsed) fireBeam(world, round, a, dt);
      else tryFire(world, round, a, rng, CONFIG.botSpread);
    }
    return;
  }
  // Ouviu o desarme: atira na direção da bomba mesmo sem ver.
  if (round.phase === 'live' && botSprayDefuse(world, round, a, dt, rng)) return;
  if (round.phase === 'live') botAbilities(world, round, a, null, rng);
  if (actionFor(world, round, a)) {
    a.wantsAction = true;
    a.moving = false;
    return;
  }
  if (b.dropGoal != null) {
    const d = round.drops.find((x) => x.id === b.dropGoal);
    if (d && Math.hypot(d.x - a.x, d.y - a.y) <= CONFIG.weaponPickupRange) {
      pickupWeapon(round, a, d);
      return;
    }
  }
  if (!a.knifeOut && a.ammo < weaponOf(a).mag * 0.4) startReload(a);
  followPath(world, round, a, dt);
}

/**
 * Bot escolhe o que tem na mão: arma sem bala nenhuma → a outra arma; as
 * duas sem bala → a faca (e corre para matar na facada). Achou bala de novo
 * (pegou uma arma do chão): guarda a faca.
 */
function botArm(a) {
  const hand = { weapon: a.weapon, ammo: a.ammo, reserve: a.reserve };
  if (a.knifeOut) {
    if (!gunEmpty(hand)) a.knifeOut = false;
    else if (a.spare && !gunEmpty(a.spare)) { a.knifeOut = false; swapGun(a); }
    return;
  }
  if (!gunEmpty(hand)) return;
  if (a.spare && !gunEmpty(a.spare)) swapGun(a);
  else toggleKnife(a);
}

/**
 * Bot pilotando o Drone Libélula: voa para o site (ataque) ou para onde o
 * inimigo vem (defesa); vendo um inimigo, mira e atira o dardo nele.
 */
function botFlyDrone(world, round, a, dv, dt) {
  let seen = null;
  for (const e of round.agents) {
    if (e.alive && e.team !== a.team && droneSees(world, round, dv, e.x, e.y)) { seen = e; break; }
  }
  if (seen) {
    const aim = Math.atan2(seen.y - dv.y, seen.x - dv.x);
    steerDrone(world, round, a, dv, null, aim, round.elapsed >= dv.nextDart && Math.hypot(seen.x - dv.x, seen.y - dv.y) < VEX.dartRange * 0.8, dt);
    return;
  }
  const plan = round.tactics && round.tactics.attack;
  const dest = a.team === 'attack' && plan ? plan.center : world.map.watch[a.team] || { x: dv.x, y: dv.y };
  const dx = dest.x - dv.x;
  const dy = dest.y - dv.y;
  const d = Math.hypot(dx, dy);
  steerDrone(world, round, a, dv, d > 1 ? { x: dx / d, y: dy / d } : null, d > 1 ? Math.atan2(dy, dx) : dv.angle + dt, false, dt);
}

/**
 * Ursa Menor inimiga que o bot está combatendo: mantém o alvo enquanto ela
 * viver e houver linha de visão (sem exigir que esteja no campo de visão);
 * pega uma nova se vir uma no alcance ou se uma chegar perto (6 m).
 */
function botBearTarget(world, round, a) {
  const b = a.bot;
  const now = round.elapsed;
  if (round.phase !== 'live' || a.detainedUntil > now || a.blindUntil > now) { b.bearId = null; return null; }
  const sees = (dv) => clearSight(world, round, a.x, a.y, dv.x, dv.y, a);
  let cur = b.bearId != null ? round.devices.find((d) => d.id === b.bearId && d.kind === 'bear') : null;
  if (cur && !sees(cur)) cur = null;
  if (!cur) {
    const range = Math.min(weaponOf(a).range, CONFIG.viewRange);
    let bestD = Infinity;
    for (const dv of round.devices) {
      if (dv.kind !== 'bear' || dv.team === a.team) continue;
      const d = Math.hypot(dv.x - a.x, dv.y - a.y);
      if (d >= bestD) continue;
      const near = d < VEX.bearThreat && sees(dv);
      if (near || (d < range && canSee(world, round, a, dv.x, dv.y, CONFIG.botFov))) { cur = dv; bestD = d; }
    }
  }
  b.bearId = cur ? cur.id : null;
  return cur;
}

/** Objeto inimigo à vista para o bot atirar (o mais perto, no alcance da arma). */
function botObjectTarget(world, round, a) {
  if (a.detainedUntil > round.elapsed) return null;
  const range = Math.min(weaponOf(a).range, CONFIG.viewRange);
  let best = null;
  let bestD = range;
  for (const dv of round.devices) {
    if (dv.team === a.team) continue;
    let x = dv.x;
    let y = dv.y;
    if (dv.kind === 'wall') {
      // Mira no bloco da parede mais perto.
      let tb = null;
      for (const t of dv.tiles) {
        const d = Math.hypot(t.x + 0.5 - a.x, t.y + 0.5 - a.y);
        if (!tb || d < tb.d) tb = { x: t.x + 0.5, y: t.y + 0.5, d };
      }
      if (!tb) continue;
      x = tb.x; y = tb.y;
      const d = tb.d;
      // A parede tapa a si mesma: basta ver até a frente dela.
      const fx_ = x - ((x - a.x) / d) * 0.6;
      const fy_ = y - ((y - a.y) / d) * 0.6;
      if (d < bestD && canSee(world, round, a, fx_, fy_, CONFIG.botFov)) { best = { x, y, dv }; bestD = d; }
      continue;
    }
    if (!shootable(dv)) continue;
    const d = Math.hypot(x - a.x, y - a.y);
    if (d < bestD && canSee(world, round, a, x, y, CONFIG.botFov)) { best = { x, y, dv }; bestD = d; }
  }
  return best;
}

