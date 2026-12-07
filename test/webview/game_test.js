'use strict';

// Testes da simulação do round (assets/webview/config/ e domain/) sem WebGL nem DOM.
// Executar: node --test test/webview/*.js
const vm = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');
const { runScripts, simulationScripts } = require('./support/sources');

const sandbox = vm.createContext({});
runScripts(sandbox, simulationScripts());
vm.runInContext(
  'this.g = { CONFIG, buildMapRows, createWorld, isSolidTile, isBlockedTile, isWaterTile, WATER_TILES, siteAt, findPath, lineOfSight,' +
    ' raycastWall, createRound, stepRound, actionFor, applyDamage, traceShot, screenToWorldVector,' +
    ' collides, aliveCount, DEFENSE_HOLDS, MAP_W, MAP_H, endRound, AGENT_KINDS,' +
    ' ICE, shotDamage, applyPlayer, canSee, clearSight, visibleToTeam, visionShape, hearsSound, botsHear, fovOf, dropWeapon, placeDrop, pickupWeapon, nearestDrop, primaryOf, sidearmOf, equipGun, swapGun, toggleKnife, KNIFE, gunEmpty, killAgent, weaponScore, wallCorners, SOLID_TILES, FLOOR_TILES,' +
    ' ensureStats, recordKill, rankSquad, killAgent,' +
    ' awardRound, startRoundEconomy,' +
    ' WEAPONS, ARMORS, buyItem, botBuy, keepLoadouts, loadoutsFrom,' +
    ' DEFENSE_BARRIER, chooseBotGoal, DEFENSE_HOLDS: DEFENSE_HOLDS,' +
    ' economyFor, resetEconomy,' +
    ' stormReach, KITS, useAbility, updateAbilities, tryFire, speedMul, damageDevice, recastAbility, inEnemyStorm, diveSpot, canSeeAgent, revealedTo, ABILITY_NAMES, chargesOf,' +
    ' buildTrainingRows, createTrainingRound, MAPS, MAP_IDS, SITE_TILES, usePortals, bombBeepInterval, bombFlee, fleePoint };',
  sandbox,
);
const g = sandbox.g;
const world = g.createWorld(g.buildMapRows());

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function giveBomb(round, a) {
  for (const x of round.agents) x.hasBomb = false;
  a.hasBomb = true;
  Object.assign(round.bomb, { state: 'carried', carrierId: a.id, x: a.x, y: a.y, fresh: false });
}

// Round já em andamento; a bomba vai para o jogador (se ataca) ou para um
// bot do ataque, como se ele já tivesse pegado no chão.
function liveRound(playerSide, seed = 1) {
  const round = g.createRound(world, { id: 7, playerSide, rng: seeded(seed) });
  g.stepRound(world, round, g.CONFIG.freezeTime + 0.01, {}, seeded(seed));
  assert.equal(round.phase, 'live');
  giveBomb(round, round.agents.find((a) => a.team === 'attack' && (a.isPlayer || playerSide !== 'attack')));
  return round;
}

function kill(round, team) {
  for (const a of round.agents) {
    if (a.team === team) { a.alive = false; a.hp = 0; a.hasBomb = false; }
  }
}

function player(round) {
  return round.agents.find((a) => a.isPlayer);
}

function teleport(a, tile) {
  a.x = tile.x + 0.5;
  a.y = tile.y + 0.5;
}

test('mapa: dimensões, spawns e sites suficientes', () => {
  assert.equal(world.width, g.MAP_W);
  assert.equal(world.height, g.MAP_H);
  assert.ok(world.spawns.attack.length >= 5);
  assert.ok(world.spawns.defense.length >= 5);
  assert.ok(world.sites.A.length > 10);
  assert.ok(world.sites.B.length > 10);
});

test('mapa: todo chão é alcançável a partir do spawn do ataque', () => {
  const start = world.spawns.attack[0];
  const seen = new Set([start.y * world.width + start.x]);
  const queue = [start];
  while (queue.length) {
    const { x, y } = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      const key = ny * world.width + nx;
      if (g.isSolidTile(world, nx, ny) || seen.has(key)) continue;
      seen.add(key);
      queue.push({ x: nx, y: ny });
    }
  }
  let floor = 0;
  for (let i = 0; i < world.solid.length; i++) if (!world.solid[i]) floor++;
  assert.equal(seen.size, floor);
});

test('mapa: pontos de defesa são chão', () => {
  for (const list of Object.values(g.DEFENSE_HOLDS)) {
    for (const p of list) assert.equal(g.isSolidTile(world, p.x, p.y), false, `${p.x},${p.y}`);
  }
});

test('A*: caminho do spawn do ataque até os dois sites', () => {
  const s = world.spawns.attack[0];
  for (const site of ['A', 'B']) {
    const t = world.sites[site][0];
    const p = g.findPath(world, s.x, s.y, t.x, t.y);
    assert.ok(p && p.length > 10, `site ${site}`);
    for (const step of p) assert.equal(g.isSolidTile(world, Math.floor(step.x), Math.floor(step.y)), false);
  }
  assert.equal(g.findPath(world, s.x, s.y, 0, 0), null);
});

test('linha de visão: parede bloqueia, corredor livre', () => {
  // Spawn do ataque (sul) não vê o spawn da defesa (norte) através das paredes.
  assert.equal(g.lineOfSight(world, 21.5, 28.5, 21.5, 2.5), false);
  // Dentro do corredor do meio.
  assert.equal(g.lineOfSight(world, 23.5, 25.5, 23.5, 17.5), true);
  assert.equal(g.raycastWall(world, 23.5, 20.5, 1, 0, 50) < 3, true);
});

test('isométrico: empurrar o stick para cima anda para o "norte da tela"', () => {
  const v = g.screenToWorldVector(0, -1);
  assert.ok(v.x < 0 && v.y < 0);
  assert.ok(Math.abs(Math.hypot(v.x, v.y) - 1) < 1e-9);
});

test('round: começa em freeze, 5x5, bomba no chão perto do ataque', () => {
  const round = g.createRound(world, { id: 1, playerSide: 'defense', rng: seeded(3) });
  assert.equal(round.phase, 'freeze');
  assert.equal(g.aliveCount(round, 'attack'), 5);
  assert.equal(g.aliveCount(round, 'defense'), 5);
  assert.equal(round.agents.filter((a) => a.hasBomb).length, 0);
  assert.equal(round.bomb.state, 'dropped');
  const near = Math.min(...round.agents.filter((a) => a.team === 'attack').map((a) => Math.hypot(a.x - round.bomb.x, a.y - round.bomb.y)));
  assert.ok(near < 6, 'bomba perto do spawn do ataque: ' + near);
  assert.ok(world.spawns.attack.some((t) => t.x + 0.5 === round.bomb.x && t.y + 0.5 === round.bomb.y));
  assert.equal(player(round).team, 'defense');
});

test('bomba: o jogador pega passando por cima; os bots esperam antes de buscar', () => {
  const round = g.createRound(world, { id: 1, playerSide: 'attack', rng: seeded(4) });
  g.stepRound(world, round, g.CONFIG.freezeTime + 0.01, {}, seeded(4));
  const p = player(round);
  for (let t = 0; t < 2; t += 0.05) g.stepRound(world, round, 0.05, {}, seeded(4));
  assert.equal(round.bomb.state, 'dropped', 'nos primeiros segundos ninguém busca a bomba pelo jogador');
  p.x = round.bomb.x;
  p.y = round.bomb.y;
  g.stepRound(world, round, 0.016, {}, seeded(4));
  assert.equal(p.hasBomb, true);
});

test('bomba: sem o jogador pegar, um bot do ataque busca', () => {
  const round = g.createRound(world, { id: 1, playerSide: 'defense', rng: seeded(6) });
  g.stepRound(world, round, g.CONFIG.freezeTime + 0.01, {}, seeded(6));
  for (let t = 0; t < 12 && round.bomb.state === 'dropped'; t += 0.05) g.stepRound(world, round, 0.05, {}, seeded(6));
  assert.equal(round.bomb.state, 'carried');
  assert.equal(round.agents[round.bomb.carrierId].team, 'attack');
});

test('bomba: soltar entrega para outro atacante e quem soltou não pega de volta na hora', () => {
  const round = liveRound('attack');
  for (const a of round.agents) if (a.bot) a.bot.think = 1e9;
  const p = player(round);
  g.stepRound(world, round, 0.016, { drop: true }, seeded(1));
  assert.equal(p.hasBomb, false);
  assert.equal(round.bomb.state, 'dropped');
  assert.ok(round.events.some((e) => e.type === 'bombDropped'));
  g.stepRound(world, round, 0.1, {}, seeded(1));
  assert.equal(round.bomb.state, 'dropped', 'quem soltou não pega de volta logo');
  const mate = round.agents.find((a) => a.team === 'attack' && !a.isPlayer);
  mate.x = round.bomb.x;
  mate.y = round.bomb.y;
  g.stepRound(world, round, 0.016, {}, seeded(1));
  assert.equal(mate.hasBomb, true);
});

test('freeze: o ataque não se move', () => {
  const round = g.createRound(world, { id: 1, playerSide: 'attack', rng: seeded(5) });
  const p = player(round);
  const x = p.x;
  g.stepRound(world, round, 1, { move: { x: 1, y: 0 } }, seeded(5));
  assert.equal(p.x, x);
});

test('fim: defesa eliminada → ataque vence por eliminação', () => {
  const round = liveRound('attack');
  kill(round, 'defense');
  g.stepRound(world, round, 0.016, {}, seeded(1));
  assert.equal(round.phase, 'ended');
  assert.equal(round.winner, 'attack');
  assert.equal(round.reason, 'elimination');
});

test('fim: ataque eliminado sem plant → defesa vence', () => {
  const round = liveRound('attack');
  kill(round, 'attack');
  g.stepRound(world, round, 0.016, {}, seeded(1));
  assert.equal(round.winner, 'defense');
  assert.equal(round.reason, 'elimination');
});

test('fim: tempo esgotado sem plant → defesa vence', () => {
  const round = liveRound('attack');
  round.time = 0.01;
  g.stepRound(world, round, 0.05, {}, seeded(1));
  assert.equal(round.winner, 'defense');
  assert.equal(round.reason, 'time');
});

test('fim: só emite roundEnded uma vez', () => {
  const round = liveRound('attack');
  kill(round, 'defense');
  g.stepRound(world, round, 0.016, {}, seeded(1));
  g.endRound(round, 'defense', 'time');
  g.stepRound(world, round, 0.016, {}, seeded(1));
  assert.equal(round.events.filter((e) => e.type === 'roundEnded').length, 1);
  assert.equal(round.winner, 'attack');
});

function plantWithPlayer(round) {
  const p = player(round);
  teleport(p, world.sites.A[10]);
  for (const a of round.agents) if (a.bot) a.bot.think = 1e9; // congela a IA
  for (let t = 0; t < g.CONFIG.plantTime + 0.2; t += 0.05) {
    g.stepRound(world, round, 0.05, { action: true }, seeded(1));
  }
  return p;
}

test('plant: precisa segurar dentro do site', () => {
  const round = liveRound('attack');
  const p = player(round);
  for (const a of round.agents) if (a.bot) a.bot.think = 1e9;
  assert.equal(g.actionFor(world, round, p), null); // no spawn, fora do site
  g.stepRound(world, round, 1, { action: true }, seeded(1));
  assert.equal(round.bomb.plantProgress, 0);
  plantWithPlayer(round);
  assert.equal(round.bomb.state, 'planted');
  assert.equal(round.bomb.site, 'A');
  assert.equal(p.hasBomb, false);
});

test('plant: soltar o botão zera o progresso', () => {
  const round = liveRound('attack');
  const p = player(round);
  teleport(p, world.sites.B[5]);
  for (const a of round.agents) if (a.bot) a.bot.think = 1e9;
  g.stepRound(world, round, 2, { action: true }, seeded(1));
  assert.ok(round.bomb.plantProgress > 1.5);
  g.stepRound(world, round, 0.05, { action: false }, seeded(1));
  assert.equal(round.bomb.plantProgress, 0);
});

test('bomba plantada: ataque eliminado NÃO encerra o round', () => {
  const round = liveRound('attack');
  plantWithPlayer(round);
  kill(round, 'attack');
  g.stepRound(world, round, 0.05, {}, seeded(1));
  assert.equal(round.phase, 'live');
});

test('bomba plantada: tempo do round não acaba, a bomba explode', () => {
  const round = liveRound('attack');
  plantWithPlayer(round);
  round.time = 0;
  round.bomb.timer = 0.04;
  g.stepRound(world, round, 0.05, {}, seeded(1));
  assert.equal(round.winner, 'attack');
  assert.equal(round.reason, 'bomb');
});

test('explosão da bomba: raio 10% maior e mata todos dentro dele', () => {
  assert.equal(g.CONFIG.bombRadius, 8.25);
  const round = liveRound('attack');
  plantWithPlayer(round);
  for (const a of round.agents) if (a.bot) a.bot.think = 1e9;
  const { x, y } = round.bomb;
  const player = round.agents.find((a) => a.isPlayer);
  const others = round.agents.filter((a) => !a.isPlayer);
  const ally = others.find((a) => a.team === 'attack');
  const [near, edge] = others.filter((a) => a.team === 'defense');
  const far = others.filter((a) => a.team === 'defense')[2];
  const put = (a, dx, dy) => { a.x = x + dx; a.y = y + dy; };
  put(ally, 3, 0);      // aliado perto: morre também
  put(near, 0, 5);
  put(edge, 8, 0);      // fora dos 7,5 antigos, dentro dos 8,25
  put(far, 0, 8.6);     // fora do raio
  round.events.length = 0;
  round.bomb.timer = 0.04;
  g.stepRound(world, round, 0.05, {}, seeded(1));
  assert.equal(round.winner, 'attack');
  assert.equal(round.reason, 'bomb');
  for (const a of [player, ally, near, edge]) assert.equal(a.alive, false, a.name);
  assert.equal(far.alive, true);
  const bombKills = round.events.filter((e) => e.type === 'kill' && e.killerId === null);
  assert.ok(bombKills.length >= 4);
});

function defuseSetup() {
  const round = liveRound('defense');
  const carrier = round.agents.find((a) => a.hasBomb);
  teleport(carrier, world.sites.B[3]);
  for (const a of round.agents) if (a.bot) a.bot.think = 1e9;
  carrier.wantsAction = true;
  // Força o plant direto pelo estado (a IA está congelada).
  round.bomb.state = 'planted';
  round.bomb.x = carrier.x;
  round.bomb.y = carrier.y;
  round.bomb.site = 'B';
  round.bomb.timer = g.CONFIG.bombTime;
  round.bomb.carrierId = null;
  carrier.hasBomb = false;
  kill(round, 'attack');
  const p = player(round);
  p.x = round.bomb.x + 0.5;
  p.y = round.bomb.y;
  return { round, p };
}

test('desarme: segurar 5 s vence pela defesa', () => {
  const { round } = defuseSetup();
  for (let t = 0; t < 3.5; t += 0.05) g.stepRound(world, round, 0.05, { action: true }, seeded(1));
  assert.equal(round.phase, 'live', 'com 3,5 s ainda não');
  for (let t = 0; t < 2.2 && round.phase !== 'ended'; t += 0.05) {
    g.stepRound(world, round, 0.05, { action: true }, seeded(1));
  }
  assert.equal(round.winner, 'defense');
  assert.equal(round.reason, 'defuse');
});

test('desarme em dois níveis: antes da metade zera; depois da metade volta de 2,5 s', () => {
  const { round } = defuseSetup();
  g.stepRound(world, round, 2, { action: true }, seeded(1));
  g.stepRound(world, round, 0.05, { action: false }, seeded(1));
  assert.equal(round.bomb.defuseProgress, 0, 'antes da metade: zera');
  g.stepRound(world, round, 3.5, { action: true }, seeded(1));
  assert.ok(round.bomb.defuseProgress >= 2.5);
  g.stepRound(world, round, 0.05, { action: false }, seeded(1));
  assert.equal(round.bomb.defuseProgress, 2.5, 'passou da metade: guarda 2,5 s');
  g.stepRound(world, round, 0.05, { action: true }, seeded(1));
  assert.ok(round.bomb.defuseProgress > 2.5 && round.bomb.defuseProgress < 2.6, 'volta de onde parou (metade)');
});

test('desarme concluído no mesmo tick da explosão: defesa vence', () => {
  const { round } = defuseSetup();
  g.stepRound(world, round, 5.9, { action: true }, seeded(1));
  round.bomb.timer = 0.1;
  g.stepRound(world, round, 0.1, { action: true }, seeded(1));
  assert.equal(round.winner, 'defense');
  assert.equal(round.reason, 'defuse');
});

test('morte do portador derruba a bomba e outro atacante recolhe', () => {
  const round = liveRound('defense');
  const carrier = round.agents.find((a) => a.hasBomb);
  const killer = round.agents.find((a) => a.team === 'defense');
  g.applyDamage(round, killer, carrier, 100);
  assert.equal(carrier.alive, false);
  assert.equal(round.bomb.state, 'dropped');
  const other = round.agents.find((a) => a.team === 'attack' && a.alive);
  other.x = round.bomb.x;
  other.y = round.bomb.y;
  for (const a of round.agents) if (a.bot) a.bot.think = 1e9;
  g.stepRound(world, round, 0.016, {}, seeded(1));
  assert.equal(round.bomb.state, 'carried');
  assert.equal(other.hasBomb, true);
});

test('tiro não atravessa parede nem acerta aliado', () => {
  const round = liveRound('attack');
  const [a, b] = round.agents.filter((x) => x.team === 'attack');
  const enemy = round.agents.find((x) => x.team === 'defense');
  a.x = 23.5; a.y = 20.5; b.x = 23.5; b.y = 18.5;
  enemy.x = 23.5; enemy.y = 17.5;
  const shot = g.traceShot(world, round, a, -Math.PI / 2);
  assert.equal(shot.target, enemy); // atravessa o aliado b
  enemy.x = 30.5; enemy.y = 20.5; // fora do corredor, atrás da parede
  const blocked = g.traceShot(world, round, a, 0);
  assert.equal(blocked.target, null);
});

test('simulação só com bots sempre termina com motivo válido', () => {
  const reasons = {};
  for (let seed = 1; seed <= 12; seed++) {
    const rng = seeded(seed);
    const round = g.createRound(world, { id: seed, playerSide: null, rng });
    let t = 0;
    while (round.phase !== 'ended' && t < 200) {
      g.stepRound(world, round, 0.05, {}, rng);
      round.events.length = 0;
      t += 0.05;
    }
    assert.equal(round.phase, 'ended', `seed ${seed} não terminou`);
    assert.ok(['elimination', 'time', 'bomb', 'defuse'].includes(round.reason));
    for (const a of round.agents) {
      if (a.alive) assert.equal(g.collides(world, a.x, a.y, g.CONFIG.agentRadius * 0.9), false);
    }
    reasons[round.reason] = (reasons[round.reason] || 0) + 1;
  }
  console.log('motivos:', JSON.stringify(reasons));
});

test('cada equipe tem 5 campeões diferentes e o jogador fica com o escolhido', () => {
  for (const [side, pick, id] of [['attack', 'nevoa', 1], ['defense', 'ferrolho', 6], ['attack', undefined, 3], ['attack', 'vex', 4]]) {
    const round = g.createRound(world, { id, playerSide: side, playerAgent: pick, rng: seeded(id) });
    for (const team of ['attack', 'defense']) {
      const kinds = round.agents.filter((a) => a.team === team).map((a) => a.kind);
      assert.equal(new Set(kinds).size, 5, team);
      for (const k of kinds) assert.ok(g.AGENT_KINDS.includes(k));
    }
    const player = round.agents.find((a) => a.isPlayer);
    assert.equal(player.kind, pick || 'faisca');
  }
});

// ── Visão (névoa de guerra) e som ───────────────────────────────────

test('visão: cone do jogador, percepção de perto e parede', () => {
  const round = liveRound('attack');
  const me = player(round);
  me.x = 23.5; me.y = 25.5; me.angle = -Math.PI / 2; // olhando para o norte do corredor
  assert.equal(g.canSee(world, round, me, 23.5, 18.5, g.fovOf(me)), true, 'à frente, no corredor');
  me.angle = Math.PI / 2; // de costas
  assert.equal(g.canSee(world, round, me, 23.5, 18.5, g.fovOf(me)), false, 'atrás, longe');
  assert.equal(g.canSee(world, round, me, 23.5, 23.5, g.fovOf(me)), true, 'atrás, mas colado (nearSense)');
  assert.equal(g.canSee(world, round, me, 23.5, 18.5, null), true, 'sem cone = 360°');
  assert.equal(g.canSee(world, round, me, 30.5, 25.5, null), false, 'parede bloqueia');
});

test('visão: equipe compartilha o que cada um vê no seu cone', () => {
  const round = liveRound('attack');
  const team = round.agents.filter((x) => x.team === 'attack');
  const enemy = round.agents.find((x) => x.team === 'defense');
  for (const a of team) { a.x = 3.5; a.y = 28.5; a.angle = Math.PI; } // longe, fora de vista
  enemy.x = 23.5; enemy.y = 18.5;
  assert.equal(g.visibleToTeam(world, round, 'attack', enemy), false);
  const scout = team[1];
  scout.x = 23.5; scout.y = 25.5; scout.angle = Math.PI / 2; // de costas para o inimigo
  assert.equal(g.visibleToTeam(world, round, 'attack', enemy), false);
  scout.angle = -Math.PI / 2;
  assert.equal(g.visibleToTeam(world, round, 'attack', enemy), true);
});

test('visão: contorno exato, rente às quinas das paredes', () => {
  const pts = g.visionShape(world, 23.5, 20.5, 0, Math.PI, 16);
  assert.ok(pts.length > 150, 'pontos: ' + pts.length);
  // Todo ponto termina no alcance ou numa face de parede (coordenada inteira).
  for (const p of pts) {
    const atRange = Math.abs(Math.hypot(p.x - 23.5, p.y - 20.5) - 16) < 1e-6;
    const onWall = Math.abs(p.x - Math.round(p.x)) < 1e-6 || Math.abs(p.y - Math.round(p.y)) < 1e-6;
    assert.ok(atRange || onWall, 'ponto solto: ' + p.x + ',' + p.y);
  }
  // Ordenado pelo ângulo e passando rente a alguma quina.
  const ang = pts.map((p) => Math.atan2(p.y - 20.5, p.x - 23.5)).filter((a) => Math.abs(a) < Math.PI - 1e-3);
  for (let i = 1; i < ang.length; i++) assert.ok(ang[i] >= ang[i - 1] - 1e-9, 'fora de ordem em ' + i);
  const corners = g.wallCorners(world);
  assert.ok(pts.some((p) => corners.some((c) => Math.hypot(p.x - c.x, p.y - c.y) < 0.01)));
  // Corredor estreito: para o norte a visão vai longe.
  const north = g.visionShape(world, 23.5, 25.5, -Math.PI / 2, 0.01, 16);
  assert.ok(north.some((p) => 25.5 - p.y > 6));
});

test('som: andar gera passos, parado não', () => {
  const round = liveRound('attack');
  const me = player(round);
  me.x = 23.5; me.y = 25.5;
  const mine = () => round.events.filter((e) => e.type === 'step' && e.id === me.id);
  round.events.length = 0;
  for (let i = 0; i < 20; i++) g.stepRound(world, round, 0.05, {}, seeded(1));
  assert.equal(mine().length, 0);
  assert.ok(round.events.some((e) => e.type === 'step'), 'os bots andando fazem barulho');
  // 1 s andando para o norte a 3,4 tiles/s ≈ 2 passos.
  for (let i = 0; i < 20; i++) g.stepRound(world, round, 0.05, { move: { x: 0, y: -1 } }, seeded(1));
  assert.equal(round.phase, 'live');
  const steps = mine();
  assert.ok(steps.length >= 2 && steps.length <= 3, 'passos: ' + steps.length);
  assert.equal(steps[0].id, me.id);
  assert.equal(steps[0].team, 'attack');
});

test('som: ouve inimigo fora da visão, através da parede, dentro do alcance', () => {
  const round = liveRound('attack');
  const me = player(round);
  for (const a of round.agents) if (a.team === 'attack' && !a.isPlayer) { a.x = 3.5; a.y = 28.5; a.angle = Math.PI; }
  const enemy = round.agents.find((x) => x.team === 'defense');
  for (const a of round.agents) if (a.team === 'defense' && a !== enemy) { a.x = 44.5; a.y = 3.5; }
  me.x = 23.5; me.y = 20.5; me.angle = Math.PI / 2;
  enemy.x = 28.5; enemy.y = 20.5; // atrás da parede leste do corredor
  const step = { type: 'step', id: enemy.id, team: 'defense', x: enemy.x, y: enemy.y };
  assert.equal(g.hearsSound(world, round, me, step), true);
  assert.equal(g.hearsSound(world, round, me, { ...step, team: 'attack' }), false, 'aliado não conta');
  const far = { ...step, x: 23.5 + g.CONFIG.stepHearRange + 1 };
  assert.equal(g.hearsSound(world, round, me, far), false, 'passo longe demais');
  const shot = { type: 'shot', id: enemy.id, team: 'defense', x0: far.x, y0: far.y };
  assert.equal(g.hearsSound(world, round, me, shot), true, 'tiro se ouve mais longe');
  // Inimigo à vista: não vira som (a cena desenha o traçante).
  enemy.x = 23.5; enemy.y = 18.5; me.angle = -Math.PI / 2;
  assert.equal(g.hearsSound(world, round, me, { ...step, x: enemy.x, y: enemy.y }), false);
});

test('andar (Shift / ANDAR): mais devagar, sem som de passo e menos imprecisão', () => {
  const round = liveRound('attack');
  const me = player(round);
  me.x = 23.5; me.y = 25.5;
  round.events.length = 0;
  for (let i = 0; i < 20; i++) g.stepRound(world, round, 0.05, { move: { x: 0, y: -1 }, walk: true }, seeded(1));
  assert.equal(round.events.filter((e) => e.type === 'step' && e.id === me.id).length, 0, 'andando não faz barulho');
  const walked = 25.5 - me.y;
  assert.ok(Math.abs(walked - g.CONFIG.playerSpeed * g.CONFIG.walkSpeed) < 0.2, 'andou ' + walked);
  assert.equal(me.walking, true);
  assert.ok(g.CONFIG.walkInaccuracy < 1);
});

test('som de tiro: cada arma tem o seu alcance e os bots inimigos ouvem', () => {
  for (const w of Object.values(g.WEAPONS)) assert.ok(w.sound >= 10, w.name);
  assert.ok(g.WEAPONS.leviathan.sound > g.WEAPONS.sparrow.sound);
  const round = liveRound('attack');
  const me = player(round);
  me.weapon = 'tempest'; me.ammo = 30; me.cooldown = 0;
  for (const a of round.agents) if (a.team === 'attack' && !a.isPlayer) { a.x = 3.5; a.y = 28.5; a.angle = Math.PI; }
  const bot = round.agents.find((x) => x.team === 'defense');
  for (const a of round.agents) if (a.team === 'defense' && a !== bot) { a.x = 44.5; a.y = 3.5; }
  bot.x = 23.5; bot.y = 20.5; bot.angle = -Math.PI / 2; // de costas para a parede
  me.x = 28.5; me.y = 20.5; me.angle = 0; // atrás da parede leste, atirando para longe
  const from = round.events.length;
  g.tryFire(world, round, me, seeded(2), 0);
  const shot = round.events.find((e) => e.type === 'shot' && e.id === me.id);
  assert.equal(shot.hear, g.WEAPONS.tempest.sound);
  g.botsHear(world, round, from);
  assert.ok(bot.bot.heard, 'o bot ouviu o tiro');
  assert.deepEqual([bot.bot.heard.x, bot.bot.heard.y], [me.x, me.y]);
});

test('mapa: só tiles conhecidos; sólidos bloqueiam e chão não', () => {
  for (let y = 0; y < world.height; y++) {
    for (let x = 0; x < world.width; x++) {
      const c = world.rows[y][x];
      const solid = g.SOLID_TILES.includes(c);
      assert.ok(solid || g.FLOOR_TILES.includes(c), `tile desconhecido '${c}' em ${x},${y}`);
      assert.equal(g.isSolidTile(world, x, y), solid, `${x},${y}`);
    }
  }
  // Cada tipo de cobertura aparece no mapa.
  for (const c of 'xon') assert.ok(world.rows.some((r) => r.includes(c)), 'falta ' + c);
});

test('placar: abate +100, assistência +25, morte -20, ranking por esquadrão', () => {
  const round = liveRound('attack');
  const stats = g.ensureStats({}, round);
  const [p, a1, a2] = round.agents.filter((a) => a.team === 'attack');
  const [d1, d2] = round.agents.filter((a) => a.team === 'defense');
  // a1 acerta d1, o jogador mata: abate do jogador, assistência do a1.
  g.applyDamage(round, a1, d1);
  d1.hp = 1;
  g.applyDamage(round, p, d1);
  // d2 morre pela bomba depois de levar tiro do a2: sem abate nem assistência.
  g.applyDamage(round, a2, d2);
  g.killAgent(round, d2, null);
  for (const ev of round.events) if (ev.type === 'kill') g.recordKill(stats, round, ev);
  const row = (a) => stats[a.squad + ':' + a.slot];
  assert.deepEqual([row(p).k, row(p).a, row(p).score], [1, 0, 100]);
  assert.deepEqual([row(a1).k, row(a1).a, row(a1).score], [0, 1, 25]);
  assert.deepEqual([row(a2).a, row(a2).score], [0, 0]);
  assert.deepEqual([row(d1).d, row(d1).score], [1, -20]);
  assert.deepEqual([row(d2).d, row(d2).score], [1, -20]);
  const allies = g.rankSquad(stats, 'ally');
  assert.equal(allies.length, 5);
  assert.ok(allies.every((r) => r.squad === 'ally'));
  assert.equal(allies[0].isPlayer, true);
  assert.equal(allies[1].slot, a1.slot);
  assert.equal(g.rankSquad(stats, 'enemy').at(-1).score, -20);
});

test('escalação fixa na partida: mesmo nome e agente em todos os rounds e lados', () => {
  const pick = (side, id) => {
    const r = g.createRound(world, { id, playerSide: side, playerAgent: 'nevoa', rng: seeded(id) });
    return Object.fromEntries(r.agents.map((a) => [a.squad + ':' + a.slot, a.name + '/' + a.kind]));
  };
  const first = pick('attack', 1);
  assert.deepEqual(pick('attack', 5), first);
  assert.deepEqual(pick('defense', 8), first);
  assert.equal(first['ally:0'].endsWith('/nevoa'), true);
});

test('economia: começa com 800, +1800 vitória, +1440 derrota, +240 abate, +50 assistência, +50 por morrer, acumula', () => {
  const stats = {};
  // Round 1: ataque vence; o jogador faz 1 abate e o a1 dá a assistência.
  let round = liveRound('attack');
  g.startRoundEconomy(stats);
  g.ensureStats(stats, round);
  const row = (a) => stats[a.squad + ':' + a.slot];
  const [p, a1] = round.agents.filter((a) => a.team === 'attack');
  const d1 = round.agents.find((a) => a.team === 'defense');
  assert.equal(row(p).credits, 800);
  g.applyDamage(round, a1, d1);
  d1.hp = 1;
  g.applyDamage(round, p, d1);
  for (const ev of round.events) if (ev.type === 'kill') g.recordKill(stats, round, ev);
  g.endRound(round, 'attack', 'elimination');
  g.awardRound(stats, round);
  g.awardRound(stats, round); // segunda chamada não paga de novo
  assert.equal(row(p).credits, 800 + 240 + 1800);
  assert.equal(row(a1).credits, 800 + 50 + 1800);
  assert.equal(row(d1).credits, 800 + 50 + 1440, 'morreu: +50');
  assert.equal(row(p).lastGain, 2040);

  // Round 2 (mesma partida): acumula; agora o ataque perde.
  g.startRoundEconomy(stats);
  assert.equal(row(p).shownGain, 2040);
  assert.equal(row(p).lastGain, 0);
  round = g.createRound(world, { id: 8, playerSide: 'attack', rng: seeded(3) });
  g.ensureStats(stats, round);
  g.endRound(round, 'defense', 'time');
  g.awardRound(stats, round);
  const me = round.agents.find((a) => a.isPlayer);
  assert.equal(stats[me.squad + ':' + me.slot].credits, 2840 + 1440);
  // Defensores do round 1 venceram este: 2290 + 1800.
  assert.equal(stats['enemy:0'].credits, 800 + 50 + 1440 + 1800);
});

function freezeRound(opts = {}) {
  const round = g.createRound(world, { id: 3, playerSide: 'attack', rng: seeded(4), ...opts });
  const stats = g.ensureStats({}, round);
  const player = round.agents.find((a) => a.isPlayer);
  return { round, stats, player, row: stats[player.squad + ':' + player.slot] };
}

test('loja: preços do arsenal e coletes 500/50 e 1000/100', () => {
  assert.deepEqual([g.WEAPONS.sparrow.damage, g.WEAPONS.sparrow.mag, g.WEAPONS.sparrow.reserve], [16, 8, 16]);
  assert.deepEqual([g.WEAPONS.wasp.damage, g.WEAPONS.wasp.mag, g.WEAPONS.wasp.reserve], [22.4, 10, 20]);
  assert.equal(g.WEAPONS.falcon.damage, 80.8);
  // Nomes da planilha (o id interno não muda).
  assert.deepEqual(['wasp', 'rattler', 'hurricane', 'warden', 'mule'].map((id) => g.WEAPONS[id].name),
    ['Hawk', 'Sunrise', 'Orchid', 'Hálux', 'Scorpion']);
  assert.deepEqual(
    Object.fromEntries(Object.entries(g.WEAPONS).map(([k, w]) => [k, w.price])),
    { sparrow: 0, wasp: 450, deadeye: 800, rattler: 950, hurricane: 1600, warden: 2900, tempest: 2000,
      mule: 900, thunder: 1850, falcon: 1100, leviathan: 4700 },
  );
  assert.deepEqual(JSON.parse(JSON.stringify(g.ARMORS)), {
    lightarmor: { price: 500, value: 50 }, heavyarmor: { price: 1000, value: 100 },
  });
});

test('compra: só na fase de compra, troca devolve o dinheiro, tocar de novo vende', () => {
  const { round, stats, player, row } = freezeRound();
  row.credits = 4000;
  assert.equal(g.buyItem(stats, round, player, 'tempest'), true);
  assert.equal(row.credits, 2000);
  assert.equal(player.ammo, g.WEAPONS.tempest.mag);
  g.buyItem(stats, round, player, 'warden'); // troca: devolve a Tempest
  assert.equal(row.credits, 4000 - g.WEAPONS.warden.price);
  g.buyItem(stats, round, player, 'warden'); // vende
  assert.equal([player.weapon, row.credits].join(), 'sparrow,4000');
  g.buyItem(stats, round, player, 'lightarmor');
  g.buyItem(stats, round, player, 'heavyarmor'); // troca o leve pelo pesado
  assert.deepEqual([player.armor, row.credits], [100, 3000]);
  g.buyItem(stats, round, player, 'heavyarmor'); // vende
  assert.deepEqual([player.armor, row.credits], [0, 4000]);
  row.credits = 100;
  assert.equal(g.buyItem(stats, round, player, 'wasp'), false, 'sem dinheiro');
  round.phase = 'live';
  row.credits = 9000;
  assert.equal(g.buyItem(stats, round, player, 'wasp'), false, 'fora da fase de compra');
});

test('colete absorve o dano antes da vida', () => {
  const round = liveRound('attack');
  const [a, b] = [round.agents[0], round.agents[5]];
  b.armor = 50;
  g.applyDamage(round, a, b, 40);
  assert.deepEqual([b.armor, b.hp], [10, 100]);
  g.applyDamage(round, a, b, 40);
  assert.deepEqual([b.armor, b.hp], [0, 70]);
});

test('escopeta dispara vários bagos e cada arma usa o próprio pente', () => {
  const round = liveRound('attack');
  const a = round.agents.find((x) => x.isPlayer);
  a.weapon = 'mule';
  a.ammo = g.WEAPONS.mule.mag;
  a.cooldown = 0;
  round.events.length = 0;
  g.stepRound(world, round, 0.016, { fire: true, aim: 0 }, seeded(2));
  assert.equal(a.ammo, 4);
  assert.equal(round.events.filter((e) => e.type === 'shot').length, 3); // 3 traçados de 12 bagos
  assert.ok(a.cooldown > 0.8);
});

test('equipamento: quem sobrevive leva para o próximo round, quem morre volta para a Sparrow', () => {
  const { round, stats } = freezeRound();
  const [p, a1] = round.agents.filter((a) => a.team === 'attack');
  p.weapon = 'tempest'; p.armor = 37.4; p.ammo = 3; p.reserve = 0;
  a1.weapon = 'warden'; a1.armor = 50; a1.alive = false;
  g.keepLoadouts(stats, round);
  const next = g.createRound(world, { id: 4, playerSide: 'attack', rng: seeded(5), loadouts: g.loadoutsFrom(stats) });
  const np = next.agents.find((a) => a.isPlayer);
  const na1 = next.agents.find((a) => a.squad === a1.squad && a.slot === a1.slot);
  // Quem sobreviveu recomeça com a arma cheia: 25 no tambor e 50 no pente.
  assert.deepEqual([np.weapon, np.armor, np.ammo, np.reserve], ['tempest', 37, 25, 50]);
  assert.deepEqual([na1.weapon, na1.armor], ['sparrow', 0]);
});

test('munição: recarga tira do pente reserva; sem reserva a arma para', () => {
  const round = liveRound('attack');
  const p = round.agents.find((a) => a.isPlayer);
  p.hp = 1e9; // ninguém derruba o jogador durante a recarga
  p.weapon = 'leviathan'; p.ammo = 0; p.reserve = 5;
  g.stepRound(world, round, 0.01, {}, seeded(1));
  g.stepRound(world, round, 0.01, { reload: true }, seeded(1));
  for (let i = 0; i < 400 && p.reload > 0; i++) g.stepRound(world, round, 0.01, {}, seeded(1));
  assert.deepEqual([p.ammo, p.reserve], [1, 4]);
  p.ammo = 0; p.reserve = 0; p.cooldown = 0;
  g.stepRound(world, round, 0.01, { fire: true }, seeded(1));
  assert.equal(round.events.filter((e) => e.type === 'shot' && e.shooterId === p.id).length, 0);
  assert.equal(p.reload, 0);
});

test('mira: sem ajuda; o jogador atira exatamente para onde mira', () => {
  const round = liveRound('attack');
  const me = player(round);
  const enemy = round.agents.find((x) => x.team === 'defense');
  me.x = 23.5; me.y = 20.5; enemy.x = 23.5; enemy.y = 17.5; enemy.alive = true;
  const toEnemy = Math.atan2(enemy.y - me.y, enemy.x - me.x);
  const aim = toEnemy + 0.1; // um pouco ao lado do inimigo
  g.stepRound(world, round, 0.01, { aim, fire: true }, seeded(1));
  assert.ok(Math.abs(me.angle - aim) < 1e-9, 'a mira não foi puxada para o inimigo');
});

test('IMP: andando o tiro abre; parado fica no desvio da arma', () => {
  assert.equal(g.CONFIG.moveInaccuracy, 0.8);
  for (const w of Object.values(g.WEAPONS)) {
    assert.ok(w.mag > 0 && w.reserve > 0 && w.moveSpread === 1, w.name);
  }
});

test('bots compram conforme os créditos e não trocam por arma pior', () => {
  const { round, stats } = freezeRound();
  const bots = round.agents.filter((a) => a.bot);
  const rowOf = (a) => stats[a.squad + ':' + a.slot];
  rowOf(bots[0]).credits = 4000;
  rowOf(bots[1]).credits = 1000;
  rowOf(bots[2]).credits = 300;
  bots[3].weapon = 'leviathan';
  rowOf(bots[3]).credits = 3000;
  g.botBuy(stats, round);
  assert.deepEqual([bots[0].weapon, bots[0].armor, rowOf(bots[0]).credits], ['warden', 100, 100]);
  assert.deepEqual([bots[1].weapon, bots[1].armor], ['sparrow', 50]);
  assert.deepEqual([bots[2].weapon, bots[2].armor], ['sparrow', 0]);
  assert.equal(bots[3].weapon, 'leviathan');
});

test('fase de compra: a defesa anda, mas o campo de força segura antes do meio', () => {
  const round = g.createRound(world, { id: 1, playerSide: 'defense', rng: seeded(5) });
  for (const a of round.agents) if (a.bot) a.bot.think = 1e9;
  const p = player(round);
  // Leva o jogador para a janela do meio e empurra para baixo (para o meio).
  p.x = 18.9; p.y = 8.5;
  for (let t = 0; t < 2; t += 0.05) g.stepRound(world, round, 0.05, { move: { x: 0, y: 1 } }, seeded(5));
  assert.equal(round.phase, 'freeze');
  assert.ok(p.y < 11, 'parou antes do campo de força: ' + p.y);
  assert.ok(p.y > 10.3, 'andou até encostar: ' + p.y);
  const hits = round.events.filter((e) => e.type === 'barrierHit');
  assert.ok(hits.length >= 2 && hits.length <= 8, 'efeito ao bater (com intervalo): ' + hits.length);
  assert.ok(Math.abs(hits[0].y - 11) < 1e-9);
  // Começou o round: o campo some e ele passa.
  round.freeze = 0.01;
  g.stepRound(world, round, 0.05, {}, seeded(5));
  for (let t = 0; t < 1.5; t += 0.05) g.stepRound(world, round, 0.05, { move: { x: 0, y: 1 } }, seeded(5));
  assert.ok(p.y > 12, 'passou depois que o round começou: ' + p.y);
});

test('campo de força fecha todas as saídas da defesa para o meio', () => {
  // Busca em largura a partir do spawn da defesa com o campo ligado: não
  // pode chegar à praça do meio nem ao spawn do ataque.
  world.barrierOn = true;
  try {
    const start = world.spawns.defense[0];
    const seen = new Set([start.y * world.width + start.x]);
    const queue = [start];
    while (queue.length) {
      const { x, y } = queue.shift();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        const k = ny * world.width + nx;
        if (seen.has(k) || g.isSolidTile(world, nx, ny) || world.barrier[k]) continue;
        seen.add(k);
        queue.push({ x: nx, y: ny });
      }
    }
    const reach = (x, y) => seen.has(y * world.width + x);
    assert.ok(reach(9, 5) && reach(40, 5), 'chega aos sites A e B');
    assert.ok(reach(18, 9), 'chega à posição do meio na janela');
    assert.ok(!reach(24, 14), 'não chega à praça do meio');
    assert.ok(!reach(24, 27), 'não chega ao spawn do ataque');
    assert.ok(!reach(5, 20), 'não desce o long do A');
    assert.ok(!reach(40, 20), 'não desce para o B por baixo');
  } finally {
    world.barrierOn = false;
  }
});

test('bots da defesa: 2 no A, 2 no B, 1 no meio, já posicionados na fase de compra', () => {
  const round = g.createRound(world, { id: 1, playerSide: 'attack', rng: seeded(8) });
  const roles = Array.from(round.agents.filter((a) => a.team === 'defense').map((a) => a.bot.role)).sort();
  assert.deepEqual(roles, ['A', 'A', 'B', 'B', 'mid']);
  while (round.phase === 'freeze' && round.freeze > 0.06) g.stepRound(world, round, 0.05, {}, seeded(8));
  for (const a of round.agents.filter((x) => x.team === 'defense')) {
    const d = Math.hypot(a.x - (a.bot.hold.x + 0.5), a.y - (a.bot.hold.y + 0.5));
    assert.ok(d < 2.5, `${a.name} (${a.bot.role}) chegou ao ponto: ${d.toFixed(1)}`);
  }
  assert.equal(round.events.filter((e) => e.type === 'shot').length, 0, 'ninguém atira na fase de compra');
});

test('bomba plantada: um bot da defesa desarma e os outros protegem em volta', () => {
  const round = liveRound('attack');
  const p = plantWithPlayer(round);
  assert.equal(round.bomb.state, 'planted');
  const bots = round.agents.filter((a) => a.team === 'defense' && a.alive);
  const goals = bots.map((a) => g.chooseBotGoal(world, round, a, seeded(2)));
  const onBomb = goals.filter((q) => q.x === round.bomb.x && q.y === round.bomb.y);
  assert.equal(onBomb.length, 1, 'só um vai desarmar');
  for (const q of goals) assert.ok(Math.hypot(q.x - round.bomb.x, q.y - round.bomb.y) <= 6, 'todos perto da bomba');
  assert.ok(p);
});

test('economia: recomeça na troca de lado e a cada round do desempate (5000, a 2 da ultimate)', () => {
  const e = (n) => { const x = g.economyFor(n); return [x.reset, x.overtime, x.credits, x.ult]; };
  assert.deepEqual(e(1), [false, false, 800, 0]);
  assert.deepEqual(e(7), [false, false, 800, 0]);
  assert.deepEqual(e(8), [true, false, 800, 0]);
  assert.deepEqual(e(14), [false, false, 800, 0]);
  assert.deepEqual(e(15), [true, true, 5000, 3]);
  assert.deepEqual(e(20), [true, true, 5000, 3]);

  const { round, stats, row } = freezeRound();
  Object.assign(row, { credits: 6400, weapon: 'tempest', armor: 80, k: 9, d: 2, a: 3, score: 935, ult: 4 });
  g.resetEconomy(stats);
  assert.deepEqual([row.credits, row.weapon, row.armor], [800, 'sparrow', 0]);
  assert.equal(row.ult, 0, 'pontos de ultimate zeram na troca de lado');
  const next = g.createRound(world, { id: 7, playerSide: 'defense', rng: seeded(5), loadouts: g.loadoutsFrom(stats) });
  assert.equal(next.agents.find((a) => a.isPlayer).ult, 0);
  assert.deepEqual([row.k, row.d, row.a, row.score], [9, 2, 3, 935], 'placar de abates continua');
  assert.ok(round);
});

test('desempate: tudo de graça para o jogador e para os bots', () => {
  const { round, stats, player, row } = freezeRound({ infiniteCredits: true });
  row.credits = 0;
  assert.equal(g.buyItem(stats, round, player, 'leviathan'), true);
  assert.equal(g.buyItem(stats, round, player, 'heavyarmor'), true);
  assert.deepEqual([player.weapon, player.armor, row.credits], ['leviathan', 100, 0]);
  for (const a of round.agents) if (a.bot) stats[a.squad + ':' + a.slot].credits = 0;
  g.botBuy(stats, round);
  for (const a of round.agents.filter((x) => x.bot)) {
    assert.deepEqual([a.weapon, a.armor], ['warden', 100], a.name);
  }
});

// ── Habilidades ──
function abilityRound(kind, side = 'attack') {
  const round = g.createRound(world, { id: 2, playerSide: side, playerAgent: kind, rng: seeded(9) });
  g.stepRound(world, round, round.freeze + 0.01, {}, seeded(9));
  for (const a of round.agents) if (a.bot) { a.bot.think = 1e9; a.bot.path = null; }
  const me = player(round);
  const foe = round.agents.find((a) => a.team !== me.team);
  // Arena de teste: praça do meio, inimigo à frente (leste).
  me.x = 18.5; me.y = 15.5; me.angle = 0;
  foe.x = 23.5; foe.y = 15.5; foe.angle = Math.PI; // de frente para o jogador
  for (const a of round.agents) if (a !== me && a !== foe) { a.x = 3.5; a.y = 3.5 + a.id * 0.01; }
  return { round, me, foe };
}
const use = (round, a, slot) => g.useAbility(world, round, a, slot, seeded(3));
const tick = (round, t = 0.1, input = {}) => { for (let x = 0; x < t; x += 0.05) g.stepRound(world, round, 0.05, input, seeded(3)); };

test('cada agente tem 4 habilidades (q, e, c, x)', () => {
  for (const k of g.AGENT_KINDS) assert.deepEqual(Object.keys(g.KITS[k]), ['q', 'e', 'c', 'x'], k);
});

test('assinatura: 1 uso e recarrega em 20 s; compradas: 200 e 500, 1 carga', () => {
  const { round, me } = abilityRound('faisca');
  assert.equal(use(round, me, 'q'), true);
  assert.equal(use(round, me, 'q'), false, 'sem carga');
  tick(round, 19.5);
  assert.equal(me.ab.q, 0);
  tick(round, 0.6);
  assert.equal(me.ab.q, 1, 'voltou depois de 20 s');
  assert.equal(use(round, me, 'e'), false, 'precisa comprar');
  const fr = freezeRound();
  fr.row.credits = 800;
  assert.equal(g.buyItem(fr.stats, fr.round, fr.player, 'ab_e'), true);
  assert.equal(g.buyItem(fr.stats, fr.round, fr.player, 'ab_c'), true);
  assert.equal(fr.row.credits, 100);
  assert.equal(g.buyItem(fr.stats, fr.round, fr.player, 'ab_e'), true, 'tocar de novo vende');
  assert.deepEqual([fr.row.credits, fr.player.ab.e, fr.player.ab.c], [300, 0, 1]);
});

test('ultimate: carrega com 5 abates e zera depois de usar', () => {
  const { round, me } = abilityRound('faisca');
  assert.equal(use(round, me, 'x'), false);
  const foes = round.agents.filter((a) => a.team !== me.team);
  for (const f of foes) g.applyDamage(round, me, f, 300);
  assert.equal(me.ult, 5);
  assert.equal(use(round, me, 'x'), true);
  assert.equal(me.ult, 0);
  assert.ok(me.voltUntil > round.elapsed, 'Curto Circuito ligado');
});

test('Curto Circuito: Investida infinita enquanto a ultimate dura, com 0,5 s entre usos', () => {
  const { round, me } = abilityRound('faisca');
  me.ab.q = 0; me.ab.qCd = 20; // assinatura gasta
  assert.equal(use(round, me, 'q'), false, 'sem ultimate: não tem carga');
  me.ult = 5;
  assert.equal(use(round, me, 'x'), true);
  const dash = () => { me.x = 4.5; me.y = 15.5; me.angle = 0; return use(round, me, 'q'); };
  assert.equal(dash(), true, 'com ultimate: usa sem carga');
  assert.equal(me.ab.q, 0, 'não gasta carga');
  assert.equal(dash(), false, 'antes de 0,5 s: espera');
  round.elapsed += 0.5;
  assert.equal(dash(), true);
  let n = 0;
  for (let i = 0; i < 16; i++) { round.elapsed += 0.5; if (dash()) n++; }
  assert.ok(n >= 15, 'segue usando até a ultimate acabar: ' + n);
  round.elapsed = me.voltUntil + 0.1;
  assert.equal(dash(), false, 'acabou a ultimate: volta ao normal');
});

test('ultimate: morrer também conta um ponto (o abate conta para quem matou)', () => {
  const { round, me } = abilityRound('faisca');
  const foe = round.agents.find((a) => a.team !== me.team);
  me.ult = 2; foe.ult = 0;
  g.applyDamage(round, foe, me, 300);
  assert.equal(me.alive, false);
  assert.equal(me.ult, 3, 'morreu: +1');
  assert.equal(foe.ult, 1, 'matou: +1');
  // Morte pela bomba (sem quem matou) também conta; nunca passa de 5.
  const mate = round.agents.find((a) => a.team === me.team && a.alive);
  mate.ult = 5;
  g.killAgent(round, mate, null);
  assert.equal(mate.ult, 5);
});

test('Faísca: Investida anda 8 m e deixa círculos de choque 50% maiores', () => {
  const { round, me } = abilityRound('faisca');
  me.x = 4.5; me.y = 15.5; me.angle = 0;
  const x0 = me.x;
  use(round, me, 'q');
  const moved = me.x - x0;
  assert.ok(moved > 7.5 || g.raycastWall(world, x0, 15.5, 1, 0, 9) < 8.5, 'dash avançou: ' + moved);
  const trail = round.zones.filter((z) => z.kind === 'trail');
  assert.ok(trail.length >= 2);
  assert.ok(trail.every((z) => Math.abs(z.r - 1.05) < 1e-9));
});

test('Faísca: Impedância anda reto 10 s; morto a tiro, cega quem vê', () => {
  const { round, me, foe } = abilityRound('faisca');
  me.ab.e = 1;
  me.angle = 0;
  foe.angle = 0; // de costas, para não atirar no clone ainda
  use(round, me, 'e');
  const dv = round.devices.find((d) => d.kind === 'decoy');
  assert.ok(dv && dv.hp === 1);
  const x0 = dv.x;
  tick(round, 0.5);
  assert.ok(dv.x > x0 + 1, 'andou para a frente');
  // O inimigo atira no clone: ele morre e quem olha para ele fica cego.
  foe.angle = Math.atan2(dv.y - foe.y, dv.x - foe.x);
  foe.blindUntil = 0;
  g.damageDevice(world, round, dv, 20);
  assert.equal(round.devices.includes(dv), false);
  assert.ok(foe.blindUntil >= round.elapsed + 2.9, 'cego 3 s');
  assert.ok(me.blindUntil > round.elapsed, 'a dona olhando para o clone também fica cega');
  // Sem levar tiro, some sozinho em 10 s.
  me.ab.e = 1;
  foe.alive = false; // ninguém atirando nele
  use(round, me, 'e');
  tick(round, 10.2);
  assert.equal(round.devices.some((d) => d.kind === 'decoy'), false);
});

test('Faísca: Relâmpago voa devagar e só explode ao tocar de novo; cega quem olha', () => {
  const { round, me, foe } = abilityRound('faisca');
  me.ab.c = 1;
  me.angle = 0;
  foe.x = 26.5;
  use(round, me, 'c');
  const orb = round.projectiles.find((p) => p.kind === 'orb');
  assert.ok(orb);
  tick(round, 0.3);
  assert.ok(orb.x > me.x + 2 && orb.x < me.x + 3.4, 'mais lenta que um tiro (7,2 m/s): ' + (orb.x - me.x));
  assert.equal(foe.blindUntil > round.elapsed, false, 'ainda não explodiu');
  const other = round.agents.find((a) => a.team === foe.team && a !== foe);
  other.x = orb.x + 2; other.y = 13.5; other.angle = 0; other.blindUntil = 0; // de costas
  foe.angle = Math.PI; // olhando para a orbe
  me.blindUntil = 0;
  tick(round, 0.05, { ability: 'c', aim: 0 }); // tocar de novo na habilidade, olhando para ela
  assert.equal(round.projectiles.length, 0);
  assert.ok(foe.blindUntil >= round.elapsed + 2.9);
  assert.ok(me.blindUntil >= round.elapsed + 2.9, 'a Faísca olhando para a orbe também fica cega');
  assert.equal(other.blindUntil, 0, 'de costas não fica cego');
  // De costas para a orbe, a Faísca não fica cega.
  me.ab.c = 1; me.blindUntil = 0;
  use(round, me, 'c');
  tick(round, 0.3);
  tick(round, 0.05, { ability: 'c', aim: Math.PI });
  assert.equal(me.blindUntil, 0);
});

test('Faísca: Curto Circuito +30% de velocidade e raio de 72 por segundo na mão', () => {
  const { round, me, foe } = abilityRound('faisca');
  me.ult = 5;
  tick(round, 0.05, { ability: 'x' }); // ultimate é instantânea
  assert.ok(me.voltUntil > round.elapsed);
  assert.ok(Math.abs(g.speedMul(round, me) - 1.495) < 1e-9);
  assert.equal(me.beam, false, 'o raio entra com outro toque na ultimate');
  tick(round, 0.05, { ability: 'x' });
  assert.equal(me.beam, true);
  foe.armor = 0; foe.hp = 100;
  const ammo = me.ammo;
  tick(round, 1, { fire: true, aim: 0 });
  assert.ok(foe.hp < 100 - 86 && foe.hp > 100 - 100, 'raio de 96/s, vida: ' + foe.hp);
  assert.equal(me.ammo, ammo, 'o raio não gasta bala');
  tick(round, 9.5);
  assert.equal(me.voltUntil, 0);
  assert.equal(me.beam, false);
});

test('Névoa: Cortina Gélida vai no ponto tocado, 3 cargas, 20 s e fecha a visão', () => {
  const { round, me, foe } = abilityRound('nevoa');
  assert.equal(me.ab.q, 3, 'começa com 3');
  foe.x = 25.5;
  foe.angle = 0; // de costas, para não reagir
  assert.equal(g.clearSight(world, round, me.x, me.y, foe.x, foe.y), true);
  // Prepara (Q) e "atira" tocando num ponto do mapa.
  tick(round, 0.05, { ability: 'q' });
  tick(round, 0.05, { fire: true, point: { x: 22, y: 15.5 } });
  const orb = round.zones.find((z) => z.kind === 'smoke');
  assert.deepEqual([orb.x, orb.y], [22, 15.5]);
  assert.equal(me.ab.q, 2);
  assert.equal(g.clearSight(world, round, me.x, me.y, foe.x, foe.y), false, 'fora não vê através');
  assert.equal(g.clearSight(world, round, 22, 15.5, me.x, me.y), false, 'dentro não vê fora');
  // Dois dentro da mesma Cortina se veem (só o interior é visível).
  assert.equal(g.clearSight(world, round, 21.5, 15.5, 22.8, 15.9), true);
  // Tiro atravessa: o inimigo atrás da orbe leva dano.
  const shot = g.traceShot(world, round, me, 0);
  assert.equal(shot.target, foe);
  // Não volta no round; some em 20 s.
  tick(round, 20.1);
  assert.equal(round.zones.some((z) => z.kind === 'smoke'), false);
  assert.equal(me.ab.q, 2);
});

test('Névoa: Frente Fria anda 30 m no cone, tira 20 por 5 s e deixa o tiro lento', () => {
  const { round, me, foe } = abilityRound('nevoa');
  me.ab.e = 1;
  me.angle = 0;
  foe.hp = 100; foe.x = 26.5;
  const weak = round.agents.find((a) => a.team === foe.team && a !== foe);
  weak.x = 24.5; weak.y = 16.2; weak.hp = 18;
  use(round, me, 'e');
  tick(round, 0.7);
  assert.equal(foe.hp, 80, 'perdeu 20');
  assert.equal(weak.hp, 18, 'com 20 ou menos não perde');
  assert.ok(foe.fireSlowUntil > round.elapsed && foe.frostUntil > round.elapsed);
  tick(round, 5);
  assert.equal(foe.hp, 100, 'a vida voltou');
  assert.equal(round.projectiles.length, 0, 'a onda acabou');
});

test('Névoa: Geada é uma bola de neve que abre círculo gelado ao bater', () => {
  const { round, me, foe } = abilityRound('nevoa');
  me.ab.c = 1;
  me.angle = 0;
  foe.armor = 0; foe.hp = 100;
  use(round, me, 'c');
  assert.equal(round.zones.some((z) => z.kind === 'frostfield'), false, 'ainda no ar');
  for (let i = 0; i < 40 && !round.zones.some((z) => z.kind === 'frostfield'); i++) tick(round, 0.05);
  const z = round.zones.find((q) => q.kind === 'frostfield');
  assert.ok(z, 'bateu no inimigo');
  foe.x = z.x; foe.y = z.y;
  const hp = foe.hp;
  tick(round, 1);
  assert.ok(hp - foe.hp > 15 && hp - foe.hp < 25, 'dano ~20/s: ' + (hp - foe.hp));
  assert.ok(foe.slowUntil > round.elapsed && foe.frostUntil > round.elapsed);
});

test('Névoa: Nevasca = Poço da Viper (50 na entrada, 10/s até 1, volta depois de 2,5 s; 15 s fora)', () => {
  const { round, me, foe } = abilityRound('nevoa');
  me.ult = 5;
  assert.equal(use(round, me, 'x'), true);
  const z = round.zones.find((q) => q.kind === 'blizzard');
  assert.ok(z.tiles.size > 30, 'cobre o chão em volta: ' + z.tiles.size);
  tick(round, 2.9); // cresceu
  foe.x = me.x + 2; foe.y = me.y; foe.hp = 100; foe.blizDecay = 0; foe.blizIn = false;
  // Visão: de fora não vê dentro; dentro, só bem perto — igual para todos,
  // a Névoa e os aliados também.
  const out = round.agents.find((a) => a.team === foe.team && a !== foe);
  out.x = me.x + 12; out.y = me.y; out.alive = true;
  assert.equal(g.clearSight(world, round, out.x, out.y, foe.x, foe.y), false);
  assert.equal(g.clearSight(world, round, foe.x, foe.y, foe.x - 1, foe.y), true);
  const sight = g.CONFIG.viewRange * g.ICE.stormSight;
  assert.ok(Math.abs(g.ICE.stormSight - 0.13) < 1e-9, 'visão dentro +30% (10% → 13% do alcance)');
  assert.equal(g.clearSight(world, round, me.x, me.y, me.x + sight * 0.95, me.y, me), true, 'vê até 13% do alcance');
  assert.equal(g.clearSight(world, round, me.x, me.y, me.x + sight * 1.05, me.y, me), false, 'passou disso, não vê');
  assert.equal(g.clearSight(world, round, foe.x, foe.y, foe.x + sight * 1.05, foe.y), false, 'igual para o inimigo');
  assert.equal(g.clearSight(world, round, me.x, me.y, me.x + 0.8, me.y, me), true, 'só bem perto');
  assert.equal(g.clearSight(world, round, me.x, me.y, out.x, out.y, me), false, 'e não vê fora');
  assert.equal(g.ICE.stormR, 5.15, 'raio +15%');
  // Entrada: -50 na hora; depois 10/s.
  tick(round, 0.05);
  assert.ok(Math.abs(foe.hp - 49.5) < 0.6, 'entrada: ' + foe.hp);
  tick(round, 2);
  assert.ok(Math.abs(foe.hp - 29.5) < 1, '10/s: ' + foe.hp);
  tick(round, 6);
  assert.ok(Math.abs(foe.hp - 1) < 0.01, 'nunca mata (fica com 1): ' + foe.hp);
  // Saiu: segura 2,5 s, depois volta aos poucos (mesmo levando outro dano).
  foe.x = me.x + 14;
  tick(round, 2);
  assert.ok(Math.abs(foe.hp - 1) < 0.01, 'segura 2,5 s');
  tick(round, 3);
  assert.ok(foe.hp > 20 && foe.hp < 100, 'voltando: ' + foe.hp);
  tick(round, 12);
  assert.ok(Math.abs(foe.hp - 100) < 0.01, 'voltou tudo: ' + foe.hp);
  // A Névoa fora: 15 s; voltar enche de novo.
  me.x += 20;
  tick(round, 10);
  me.x -= 20;
  tick(round, 0.1);
  assert.equal(z.fuel, 15);
  me.x += 20;
  tick(round, 14);
  assert.ok(z.until > round.elapsed, 'ainda de pé');
  tick(round, 1.2);
  assert.ok(z.endAt != null, 'acabou o combustível: começa a encolher');
  tick(round, 3);
  assert.equal(round.zones.some((q) => q.kind === 'blizzard'), false);
});

test('Névoa: tocar de novo na ultimate dissipa a Nevasca encolhendo até o ponto de início; inimigo dentro fica sem minimap', () => {
  const { round, me, foe } = abilityRound('nevoa');
  me.ult = 5;
  assert.equal(use(round, me, 'x'), true);
  tick(round, 2.9);
  foe.x = me.x + 2; foe.y = me.y;
  assert.equal(g.inEnemyStorm(round, foe), true);
  assert.equal(g.inEnemyStorm(round, me), false, 'a dona não');
  assert.equal(g.recastAbility(world, round, me, 'x'), true);
  const z = round.zones.find((q) => q.kind === 'blizzard');
  assert.ok(z, 'continua na tela, encolhendo');
  assert.equal(g.inEnemyStorm(round, foe), false, 'cancelada: já não vale');
  const hp = foe.hp;
  // Encolhe na mesma velocidade em que cresceu, de fora para o centro.
  const reach = () => g.stormReach(round, z);
  assert.ok(Math.abs(reach() - g.ICE.stormR) < 0.05);
  tick(round, 1.4);
  assert.ok(Math.abs(reach() - g.ICE.stormR / 2) < 0.2, 'metade em 1,4 s: ' + reach());
  assert.equal(foe.hp, hp, 'encolhendo não dá dano');
  tick(round, 1.5);
  assert.equal(round.zones.some((q) => q.kind === 'blizzard'), false, 'sumiu no ponto de início');
  // Cancelada ainda crescendo: encolhe do tamanho em que estava.
  me.ult = 5;
  use(round, me, 'x');
  tick(round, 1);
  const z2 = round.zones.find((q) => q.kind === 'blizzard');
  const r0 = g.stormReach(round, z2);
  g.recastAbility(world, round, me, 'x');
  assert.ok(Math.abs(g.stormReach(round, z2) - r0) < 0.05);
  tick(round, 1.1);
  assert.equal(round.zones.some((q) => q.kind === 'blizzard'), false);
});

test('Aurora: Campo de Cura anda com ela, 2 usos, 40 por aliado e não cura ela', () => {
  const { round, me } = abilityRound('aurora');
  assert.equal(g.chargesOf('aurora', 'e'), 2);
  const mates = round.agents.filter((a) => a.team === me.team && a !== me);
  // 4 aliados colados nela, todos feridos; ela também ferida.
  mates.forEach((m, k) => { m.x = me.x + [0.75, -0.75, 0, 0][k]; m.y = me.y + [0, 0, 0.75, -0.75][k]; m.hp = 30; });
  me.hp = 40;
  me.ab.e = 2;
  assert.equal(use(round, me, 'e'), true);
  assert.equal(me.ab.e, 1, 'sobrou um uso, sem espera');
  tick(round, 6);
  for (const m of mates) assert.ok(Math.abs(m.hp - 70) < 0.6, 'curou 40: ' + m.hp);
  assert.equal(me.hp, 40, 'ela não se cura');
  // O círculo anda com ela.
  assert.equal(use(round, me, 'e'), true);
  const z = round.zones.find((q) => q.kind === 'heal');
  me.x += 2;
  tick(round, 0.1);
  assert.ok(Math.abs(z.x - me.x) < 1e-9);
});

test('Aurora: Dose Rápida cura 50 nela; Benevolência revive com vida cheia, arma e habilidades', () => {
  const { round, me } = abilityRound('aurora');
  me.hp = 30;
  me.ab.c = 1;
  assert.equal(use(round, me, 'c'), true);
  assert.equal(me.hp, 80);
  const mate = round.agents.find((a) => a.team === me.team && a !== me);
  mate.x = 10.5; mate.y = 3.5;
  mate.weapon = 'warden'; mate.ammo = 12; mate.reserve = 30; mate.armor = 50;
  mate.ab.c = 1; mate.ab.e = 0;
  g.applyDamage(round, round.agents.find((a) => a.team !== me.team), mate, 999);
  assert.equal(mate.alive, false);
  me.ult = 5;
  assert.equal(use(round, me, 'x'), true);
  assert.deepEqual([mate.alive, mate.hp, mate.armor, mate.x, mate.y], [true, 100, 0, 10.5, 3.5]);
  assert.deepEqual([mate.weapon, mate.ammo, mate.reserve], ['warden', 12, 30]);
  assert.deepEqual([mate.ab.c, mate.ab.e], [1, 0]);
});

test('Ferrolho: Calafetar de 5 blocos (menos em lugar apertado), 600 de vida, 20 s; bots atiram nela', () => {
  const { round, me, foe } = abilityRound('ferrolho');
  me.ab.e = 1;
  me.angle = 0;
  use(round, me, 'e');
  const wall = round.devices.find((d) => d.kind === 'wall');
  assert.ok(wall.tiles.length <= 5 && wall.tiles.length >= 1);
  assert.equal(wall.hp, 600);
  assert.ok(Math.abs(wall.until - round.elapsed - 20) < 1e-9);
  // Tiles contíguos, todos sólidos.
  const t = wall.tiles[0];
  assert.equal(g.isSolidTile(world, t.x, t.y), true);
  // Num corredor estreito, a parede encolhe: nunca passa por cima de parede.
  for (const q of wall.tiles) assert.equal(g.isSolidTile(world, q.x, q.y), true);
  // Bot inimigo que vê a parede atira nela.
  foe.weapon = 'tempest'; foe.ammo = 25; foe.reserve = 50;
  foe.x = 24.5; foe.y = t.y + 0.5; foe.angle = Math.PI;
  foe.bot.think = 0;
  const hp0 = wall.hp;
  for (let i = 0; i < 30; i++) g.stepRound(world, round, 0.05, { aim: Math.PI }, seeded(i));
  assert.ok(wall.hp < hp0, 'o bot atirou na parede: ' + wall.hp);
});

test('Ferrolho: Trabuco 100 de vida, dano da torreta da Killjoy, volta 25 s depois de destruído', () => {
  const { round, me, foe } = abilityRound('ferrolho');
  me.angle = 0;
  assert.equal(use(round, me, 'q'), true);
  const tur = round.devices.find((d) => d.kind === 'turret');
  assert.equal(tur.hp, 100);
  foe.armor = 0; foe.hp = 100; foe.x = tur.x + 5; foe.y = tur.y; foe.angle = 0; // de costas para não reagir
  foe.blindUntil = 1e9; // cego: não reage (não atira no Trabuco)
  const shots = [];
  for (let i = 0; i < 40; i++) { g.stepRound(world, round, 0.05, {}, () => 0.1); shots.push(...round.events.filter((e) => e.turret && e.ownerId === me.id)); round.events.length = 0; }
  assert.ok(foe.hp < 95, 'atirou: ' + foe.hp);
  assert.ok(shots.length >= 3 && shots.every((e) => e.ownerId === me.id));
  // Cadência: rajadas de 3 (0,1 s entre tiros) e 1 s de pausa.
  const times = [];
  foe.hp = 100;
  for (let i = 0; i < 80; i++) {
    foe.x = tur.x + 5; foe.y = tur.y; foe.hp = 100; foe.alive = true; // parado na frente do Trabuco
    g.stepRound(world, round, 0.025, {}, () => 0.1);
    for (const e of round.events) if (e.turret && e.ownerId === me.id) times.push(round.elapsed);
    round.events.length = 0;
  }
  const gaps = times.slice(1).map((t, k) => +(t - times[k]).toFixed(2));
  assert.ok(times.length >= 3 && times.length <= 6, 'tiros em 2 s: ' + times.length);
  const longs = gaps.filter((x) => x >= 0.9);
  const shorts = gaps.filter((x) => x <= 0.15);
  assert.ok(longs.length >= 1 && longs.every((x) => x <= 1.1), JSON.stringify(gaps));
  assert.equal(shorts.length + longs.length, gaps.length, JSON.stringify(gaps));
  // O Ferrolho ouve o Trabuco de qualquer lugar.
  me.x = 3.5; me.y = 28.5;
  assert.equal(g.hearsSound(world, round, me, shots[0]), true);
  assert.equal(use(round, me, 'q'), false, 'um só por vez');
  g.damageDevice(world, round, tur, 150);
  assert.equal(round.devices.includes(tur), false);
  // Os bots ficam quietos (sem alvo) para o round não acabar no meio da espera.
  for (const b of round.agents) if (b.bot) { b.bot.think = 1e9; b.bot.targetId = null; }
  tick(round, 24);
  assert.equal(me.ab.q, 0);
  tick(round, 1.2);
  assert.equal(me.ab.q, 1, 'voltou depois de 25 s');
});

test('Ferrolho: mina explode e o Ferrolho ouve de qualquer lugar', () => {
  const { round, me, foe } = abilityRound('ferrolho');
  me.ab.c = 1;
  me.angle = Math.PI;
  me.x = 26.5; me.y = 15.5;
  use(round, me, 'c');
  const mine = round.devices.find((d) => d.kind === 'mine');
  foe.alive = true; foe.hp = 100; foe.armor = 0;
  foe.x = mine.x + 0.5; foe.y = mine.y;
  me.x = 3.5; me.y = 28.5;
  let boom = null;
  for (let i = 0; i < 32 && !boom; i++) { g.stepRound(world, round, 0.05, {}, seeded(i)); boom = round.events.find((e) => e.type === 'boom'); }
  assert.ok(foe.hp <= 20, 'mina acertou: ' + foe.hp);
  assert.ok(boom && boom.ownerId === me.id);
  assert.equal(g.hearsSound(world, round, me, Object.assign({ type: 'shot' }, boom)), true);
});

test('Ferrolho: Pacificador conta 10 s e paralisa os inimigos no raio por 10 s', () => {
  const { round, me, foe } = abilityRound('ferrolho', 'defense');
  me.ult = 5;
  assert.equal(use(round, me, 'x'), true);
  const pk = round.devices.find((d) => d.kind === 'peacekeeper');
  assert.equal(pk.hp, 100);
  foe.x = me.x + 6; foe.y = me.y; foe.angle = 0; foe.hp = 100;
  foe.blindUntil = round.elapsed + 30; // cego: não atira no Pacificador durante o teste
  const far = round.agents.find((a) => a.team === foe.team && a !== foe);
  far.x = me.x + 25; far.y = me.y; far.alive = true;
  tick(round, 9.8);
  assert.equal(foe.detainedUntil > round.elapsed, false, 'ainda contando');
  let pac = null;
  for (let i = 0; i < 10 && !pac; i++) { g.stepRound(world, round, 0.05, {}, seeded(i)); pac = round.events.find((e) => e.type === 'pacified'); }
  assert.ok(pac && pac.count >= 1);
  assert.ok(foe.detainedUntil > round.elapsed + 9.5);
  assert.equal(far.detainedUntil > round.elapsed, false, 'longe não pega');
  // Paralisado: não anda, não atira, não usa habilidade nem planta.
  assert.equal(g.speedMul(round, foe), 0);
  foe.ab.q = 1;
  assert.equal(g.useAbility(world, round, foe, 'q', seeded(1)), false);
  foe.cooldown = 0; foe.ammo = 5;
  assert.equal(g.actionFor(world, round, foe), null);
  // Dá para destruir antes de contar.
  me.ult = 5;
  use(round, me, 'x');
  const pk2 = round.devices.find((d) => d.kind === 'peacekeeper');
  const shot = g.traceShot(world, round, Object.assign({}, far, { x: pk2.x + 3, y: pk2.y, weapon: 'tempest' }), Math.PI);
  assert.equal(shot.device, pk2);
  g.damageDevice(world, round, pk2, 100);
  assert.equal(round.devices.includes(pk2), false);
});

test('Arpão: Ressaca solta no chão e pulsa 2x/s por 10 s; Hidrocanhão dá 70 na onda; clone salva da morte', () => {
  const { round, me, foe } = abilityRound('arpao');
  const fx0 = foe.x;
  const sonar = [];
  use(round, me, 'q');
  const tide = round.devices.find((d) => d.kind === 'tide');
  assert.ok(tide && tide.x === me.x && tide.angle === me.angle, 'no chão, onde soltou, para onde olhava');
  me.x = 10.5; // o Arpão sai dali e a Ressaca continua
  for (let t = 0; t < 0.4; t += 0.05) { g.stepRound(world, round, 0.05, {}, seeded(3)); sonar.push(...round.events.filter((e) => e.type === 'sonar')); round.events.length = 0; }
  assert.ok(foe.x - fx0 > 2, 'empurrado forte: ' + (foe.x - fx0));
  assert.ok(foe.confusedUntil > round.elapsed + 2.5, 'confuso por 3 s');
  // Quem volta para a frente dela é empurrado de novo.
  foe.x = 22.5; foe.y = 15.5;
  for (let t = 0; t < 0.6; t += 0.05) { g.stepRound(world, round, 0.05, {}, seeded(3)); sonar.push(...round.events.filter((e) => e.type === 'sonar')); round.events.length = 0; }
  assert.ok(foe.x > 23.5, 'empurrado de novo: ' + foe.x);
  for (let t = 0; t < 9.6; t += 0.05) { g.stepRound(world, round, 0.05, {}, seeded(3)); sonar.push(...round.events.filter((e) => e.type === 'sonar')); round.events.length = 0; }
  assert.equal(sonar.length, 20, '2 pulsos por segundo por 10 s');
  assert.equal(round.devices.some((d) => d.kind === 'tide'), false, 'acabou');
  // Hidrocanhão: mesma onda da Frente Fria, 70 de dano.
  assert.equal(g.ABILITY_NAMES.waterbomb, 'Hidrocanhão');
  foe.x = 27.5; foe.y = 15.5; foe.hp = 100; foe.armor = 0; foe.confusedUntil = 0;
  me.x = 18.5; me.y = 15.5; me.angle = 0;
  me.ab.e = 1;
  use(round, me, 'e');
  const w = round.projectiles.find((p) => p.kind === 'wave' && p.effect === 'hydro');
  assert.ok(w && w.maxDist === 30);
  tick(round, 0.8);
  assert.ok(Math.abs(foe.hp - 30) < 0.01 || !foe.alive, 'levou 70: ' + foe.hp);
  // Clone: morre o clone e o Arpão volta para onde ativou.
  me.ult = 5;
  me.x = 18.5; me.y = 15.5; me.hp = 80;
  use(round, me, 'x');
  me.x = 22.5;
  g.applyDamage(round, foe, me, 500);
  assert.deepEqual([me.alive, me.x, me.y, me.hp], [true, 18.5, 15.5, 80]);
  assert.equal(me.clone, null);
});

test('Arpão: Mergulho sai onde tocou (até 6 m), atravessando parede; não sai fora do jogo', () => {
  const { round, me } = abilityRound('arpao');
  me.ab.c = 1;
  // Ponto escolhido dentro do alcance.
  me.placeAt = { x: me.x + 3, y: me.y };
  const x0 = me.x;
  assert.equal(use(round, me, 'c'), true);
  assert.ok(Math.abs(me.x - (x0 + 3)) < 0.01);
  // Longe demais: para no limite de 5 m.
  me.ab.c = 1;
  me.x = x0; me.placeAt = { x: x0 + 20, y: me.y };
  use(round, me, 'c');
  assert.ok(Math.abs(me.x - (x0 + 6)) < 0.15 || me.x - x0 < 6, 'no máximo 6 m: ' + (me.x - x0));
  assert.ok(me.x - x0 <= 6.01);
  me.placeAt = null;
  // Atravessa uma parede de Calafetar (paredes de habilidade e de mapa).
  me.ab.c = 1;
  me.x = x0; me.y = 15.5;
  const wx = Math.floor(x0) + 2;
  for (let y = 13; y <= 18; y++) world.dynSolid[y * world.width + wx] = 1;
  me.placeAt = { x: x0 + 4, y: me.y };
  assert.equal(use(round, me, 'c'), true);
  assert.ok(me.x > wx + 1, 'do outro lado: ' + me.x);
  for (let y = 13; y <= 18; y++) world.dynSolid[y * world.width + wx] = 0;
  // Não sai dentro de parede nem fora do mapa.
  assert.equal(g.collides(world, me.x, me.y, g.CONFIG.agentRadius), false);
  const out = g.diveSpot(world, { x: 1.5, y: 1.5 }, -3, -3);
  assert.ok(!out || (out.x > 0 && out.y > 0));
});

test('habilidades compradas e abates da ultimate passam para o próximo round', () => {
  const { round, stats, player: p } = freezeRound();
  p.ab.e = 1; p.ab.c = 0; p.ult = 3;
  g.keepLoadouts(stats, round);
  const next = g.createRound(world, { id: 4, playerSide: 'attack', rng: seeded(5), loadouts: g.loadoutsFrom(stats) });
  const np = next.agents.find((a) => a.isPlayer);
  assert.deepEqual([np.ab.q, np.ab.e, np.ab.c, np.ult], [1, 1, 0, 3]);
});

test('habilidade: tocar prepara, atirar usa sem gastar munição; tocar de novo cancela', () => {
  const { round, me, foe } = abilityRound('arpao');
  const ammo = me.ammo;
  tick(round, 0.05, { ability: 'q' });
  assert.equal(me.equipped, 'q');
  tick(round, 0.05, { ability: 'q' });
  assert.equal(me.equipped, null, 'cancelou');
  tick(round, 0.05, { ability: 'q' });
  const fx0 = foe.x;
  tick(round, 0.05, { fire: true, aim: 0 });
  assert.equal(me.ab.q, 0, 'usou a Ressaca');
  assert.equal(me.ammo, ammo, 'não gastou munição');
  // Segurando o gatilho depois de usar: a arma não atira até soltar.
  tick(round, 0.3, { fire: true, aim: 0 });
  assert.ok(foe.x > fx0, 'a onda empurrou');
  assert.equal(me.ammo, ammo);
  tick(round, 0.05, {});
  tick(round, 0.05, { fire: true, aim: 0 });
  assert.ok(me.ammo < ammo, 'voltou a atirar depois de soltar');
  // Sem carga não prepara.
  tick(round, 0.05, { ability: 'e' });
  assert.equal(me.equipped, null);
});

test('Estande de Treino: bonecos parados, dano mostrado, voltam depois de cair; tudo infinito', () => {
  const tw = g.createWorld(g.buildTrainingRows());
  const round = g.createTrainingRound(tw, { playerAgent: 'arpao' });
  const me = round.agents[0];
  const dummies = round.agents.filter((a) => a.dummy);
  assert.equal(round.phase, 'live');
  assert.equal(dummies.length, 9);
  const d = dummies[0];
  const pos = [d.x, d.y];
  for (let t = 0; t < 2; t += 0.05) g.stepRound(tw, round, 0.05, {}, seeded(1));
  assert.deepEqual([d.x, d.y], pos, 'boneco não anda');
  g.applyDamage(round, me, d, 40);
  assert.ok(round.events.some((e) => e.type === 'damage' && e.targetId === d.id && e.amount === 40));
  g.applyDamage(round, me, d, 100);
  assert.equal(d.alive, false);
  for (let t = 0; t < 1.7; t += 0.05) g.stepRound(tw, round, 0.05, {}, seeded(1));
  assert.deepEqual([d.alive, d.hp, d.x, d.y], [true, 100, ...pos], 'voltou ao lugar com a vida cheia');
  assert.equal(round.phase, 'live', 'o treino não acaba');
  // Habilidades infinitas e compra a qualquer hora, de graça.
  me.angle = -Math.PI / 2;
  for (let i = 0; i < 3; i++) {
    g.stepRound(tw, round, 0.05, { ability: 'e' }, seeded(1));
    g.stepRound(tw, round, 0.05, { fire: true, aim: -Math.PI / 2 }, seeded(1));
    g.stepRound(tw, round, 0.05, {}, seeded(1));
  }
  assert.equal(me.ab.e, 1);
  assert.equal(me.ult, g.CONFIG.ultKills);
  const stats = g.ensureStats({}, round);
  stats['ally:0'].credits = 0;
  assert.equal(g.buyItem(stats, round, me, 'leviathan'), true);
  assert.equal(me.weapon, 'leviathan');
});

// ── Mapas: Porto (meio), Canal (sem meio, portal), Refinaria (3 sites) ──

for (const id of ['porto', 'canal', 'refinaria', 'selva']) {
  test(`mapa ${id}: grade válida, tudo alcançável, papéis e campo de força no chão`, () => {
    const def = g.MAPS[id];
    const w = g.createWorld(def.rows(), def);
    assert.equal(w.width, g.MAP_W);
    assert.equal(w.height, g.MAP_H);
    for (const row of w.rows) for (const c of row) assert.ok(g.SOLID_TILES.includes(c) || g.FLOOR_TILES.includes(c) || g.WATER_TILES.includes(c), `tile '${c}'`);
    assert.ok(w.spawns.attack.length >= 6 && w.spawns.defense.length >= 5);
    for (const site of w.siteNames) assert.ok(w.sites[site].length > 10, site);
    // Todo chão alcançável a partir do ataque, sem portal.
    const start = w.spawns.attack[0];
    const seen = new Set([start.y * w.width + start.x]);
    const queue = [start];
    while (queue.length) {
      const { x, y } = queue.pop();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        const k = ny * w.width + nx;
        if (!g.isBlockedTile(w, nx, ny) && !seen.has(k)) { seen.add(k); queue.push({ x: nx, y: ny }); }
      }
    }
    for (let y = 0; y < w.height; y++) {
      for (let x = 0; x < w.width; x++) if (!g.isBlockedTile(w, x, y)) assert.ok(seen.has(y * w.width + x), `${id}: ${x},${y} isolado`);
    }
    for (const site of w.siteNames) {
      const t = w.sites[site][0];
      assert.ok(g.findPath(w, start.x, start.y, t.x, t.y), `${id}: caminho até ${site}`);
    }
    for (const role of def.roles) {
      assert.ok(def.holds[role] && def.holds[role].length, `${id}: papel ${role} sem ponto`);
      for (const p of def.holds[role]) assert.equal(g.isBlockedTile(w, p.x, p.y), false, `${id}: ponto ${role} ${p.x},${p.y}`);
    }
    for (const seg of def.barrier) {
      for (let x = seg.x1; x <= seg.x2; x++) assert.equal(g.isSolidTile(w, x, seg.y), false, `${id}: campo ${x},${seg.y}`);
    }
    // O campo de força prende a defesa: sem passar por ele, o spawn da
    // defesa não chega ao do ataque.
    w.barrierOn = true;
    const d = w.spawns.defense[0];
    const blocked = (tx, ty) => g.isBlockedTile(w, tx, ty) || w.barrier[ty * w.width + tx] === 1;
    const reach = new Set([d.y * w.width + d.x]);
    const q2 = [d];
    while (q2.length) {
      const { x, y } = q2.pop();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        const k = ny * w.width + nx;
        if (!blocked(nx, ny) && !reach.has(k)) { reach.add(k); q2.push({ x: nx, y: ny }); }
      }
    }
    assert.equal(reach.has(start.y * w.width + start.x), false, `${id}: defesa vaza o campo de força`);
  });
}

test('mapas: Porto e Canal com 2 sites, Refinaria com 3; só o Canal tem portal', () => {
  const sites = (id) => g.createWorld(g.MAPS[id].rows(), g.MAPS[id]);
  assert.deepEqual(Array.from(sites('porto').siteNames), ['A', 'B']);
  assert.deepEqual(Array.from(sites('canal').siteNames), ['A', 'B']);
  assert.deepEqual(Array.from(sites('refinaria').siteNames), ['A', 'B', 'C']);
  assert.equal(sites('porto').portals.length, 0);
  assert.equal(sites('canal').portals.length, 1);
  assert.equal(sites('refinaria').portals.length, 0);
});

test('Selva: água funda trava o passo, mas tiro e visão passam por cima', () => {
  const def = g.MAPS.selva;
  const w = g.createWorld(def.rows(), def);
  assert.deepEqual(Array.from(w.siteNames), ['A', 'B']);
  assert.equal(def.rain, true);
  let water = 0;
  for (let y = 0; y < w.height; y++) for (let x = 0; x < w.width; x++) if (g.isWaterTile(w, x, y)) {
    water++;
    assert.equal(g.isSolidTile(w, x, y), false, 'água não é parede');
    assert.equal(g.collides(w, x + 0.5, y + 0.5, g.CONFIG.agentRadius), true, `anda na água em ${x},${y}`);
  }
  assert.ok(water > 60, 'tem rio/lago: ' + water);
  // Da passarela de tábuas dá para ver (e atirar) por cima do rio.
  let crossed = false;
  for (let y = 0; y < w.height && !crossed; y++) {
    const m = /kw{4,}/.exec(w.rows[y]);
    if (!m) continue;
    const x0 = m.index + 0.5;
    const x1 = m.index + m[0].length - 0.5;
    assert.ok(g.lineOfSight(w, x0, y + 0.5, x1, y + 0.5), `visão cruza a água na linha ${y}`);
    crossed = true;
  }
  assert.ok(crossed, 'algum trecho de água entre dois chãos');
  // A água rasa do caminho alagado é chão normal.
  let shallow = 0;
  for (const row of w.rows) for (const c of row) if (c === 's') shallow++;
  assert.ok(shallow > 40, 'caminho alagado: ' + shallow);
});

test('Canal: sem meio — entre as rotas só o portal é curto', () => {
  const def = g.MAPS.canal;
  const w = g.createWorld(def.rows(), def);
  // Miolo inteiro sólido: nada liga as rotas pelo meio do mapa.
  for (let y = 6; y <= 24; y++) for (let x = 16; x <= 31; x++) assert.ok(g.isSolidTile(w, x, y), `meio aberto em ${x},${y}`);
  const without = g.findPath(w, 7, 22, 40, 22);
  const withPortal = g.findPath(w, 7, 22, 40, 22, w.portals);
  assert.ok(without.length >= 30, 'a pé: ' + without.length);
  assert.ok(withPortal.length <= 10, 'pelo portal: ' + withPortal.length);
});

test('Canal: portal teleporta só o ataque, uma vez por passagem', () => {
  const def = g.MAPS.canal;
  const w = g.createWorld(def.rows(), def);
  const round = g.createRound(w, { id: 1, playerSide: 'attack', rng: seeded(4) });
  g.stepRound(w, round, round.freeze + 0.01, {}, seeded(4));
  const [p, q] = w.portals[0];
  const atk = round.agents.find((a) => a.team === 'attack');
  const def2 = round.agents.find((a) => a.team === 'defense');
  atk.x = p.x + 0.5; atk.y = p.y + 0.5;
  def2.x = q.x + 0.5; def2.y = q.y + 0.6;
  round.events.length = 0;
  g.usePortals(w, round);
  assert.equal(atk.x, q.x + 0.5, 'atacante saiu na outra ponta');
  assert.equal(def2.x, q.x + 0.5, 'defensor não usa o portal');
  assert.equal(round.events.filter((e) => e.type === 'portal').length, 1);
  // Parado em cima da saída: não volta.
  round.elapsed += 10;
  g.usePortals(w, round);
  assert.equal(atk.x, q.x + 0.5);
  // Sai, espera o cooldown e entra de novo: volta.
  atk.x += 2; g.usePortals(w, round);
  atk.x = q.x + 0.5; round.elapsed += g.CONFIG.portalCooldown + 0.1;
  g.usePortals(w, round);
  assert.equal(atk.x, p.x + 0.5);
});

test('Refinaria: dá para plantar no site C', () => {
  const def = g.MAPS.refinaria;
  const w = g.createWorld(def.rows(), def);
  const round = g.createRound(w, { id: 1, playerSide: 'attack', rng: seeded(2) });
  g.stepRound(w, round, round.freeze + 0.01, {}, seeded(2));
  const me = round.agents.find((a) => a.isPlayer);
  for (const a of round.agents) if (a.team === 'defense') { a.x = 6.5; a.y = 27.5; }
  const t = w.sites.C[5];
  me.x = t.x + 0.5; me.y = t.y + 0.5;
  me.hasBomb = true;
  Object.assign(round.bomb, { state: 'carried', carrierId: me.id, x: me.x, y: me.y });
  assert.equal(g.actionFor(w, round, me), 'plant');
});

test('bipe da bomba fica mais rápido conforme o tempo acaba', () => {
  const { bombTime, bombBeepSlow, bombBeepFast } = g.CONFIG;
  assert.ok(Math.abs(g.bombBeepInterval(bombTime) - bombBeepSlow) < 1e-9);
  assert.ok(Math.abs(g.bombBeepInterval(0) - bombBeepFast) < 1e-9);
  let prev = Infinity;
  for (let t = bombTime; t >= 0; t -= 2.5) {
    const i = g.bombBeepInterval(t);
    assert.ok(i < prev, `intervalo cai com o tempo (t=${t})`);
    prev = i;
  }
});

test('arma no chão: quem morre deixa a arma com as balas exatas', () => {
  const round = liveRound('attack');
  const [a, b] = round.agents.filter((x) => x.team === 'defense');
  a.weapon = 'warden'; a.ammo = 17; a.reserve = 42;
  g.killAgent(round, a, round.agents.find((x) => x.isPlayer).id);
  assert.equal(round.drops.length, 1);
  assert.deepEqual([round.drops[0].weapon, round.drops[0].ammo, round.drops[0].reserve], ['warden', 17, 42]);
  // Só com a pistola: cai a pistola.
  b.weapon = 'sparrow'; b.ammo = 3; b.reserve = 8;
  g.killAgent(round, b, null);
  assert.deepEqual(Array.from(round.drops.map((d) => d.weapon)), ['warden', 'sparrow']);
});

test('arma no chão: o jogador pega com PEGAR; vai para a vaga do tipo dela (a da mesma vaga cai no lugar)', () => {
  const round = liveRound('attack');
  const me = player(round);
  for (const x of round.agents) if (x.bot) x.bot.think = 1e9;
  me.weapon = 'sparrow'; me.ammo = 5; me.reserve = 16;
  const foe = round.agents.find((x) => x.team === 'defense');
  foe.weapon = 'leviathan'; foe.ammo = 1; foe.reserve = 2;
  foe.x = me.x + 0.9; foe.y = me.y; // ao alcance de PEGAR, mas não em cima
  g.killAgent(round, foe, me.id);
  g.stepRound(world, round, 0.01, {}, seeded(1));
  assert.equal(me.weapon, 'sparrow', 'sem apertar PEGAR, nada muda');
  g.stepRound(world, round, 0.01, { pickup: true }, seeded(1));
  assert.deepEqual([me.weapon, me.ammo, me.reserve], ['leviathan', 1, 2]);
  // Não tinha principal: a pistola fica guardada, nada cai.
  assert.deepEqual([me.spare.weapon, me.spare.ammo, me.spare.reserve], ['sparrow', 5, 16]);
  assert.equal(round.drops.length, 0);
  // Outra principal no chão: troca a principal, e a Leviathan cai.
  g.placeDrop(round, { weapon: 'warden', ammo: 30, reserve: 60 }, me.x, me.y, 99);
  g.stepRound(world, round, 0.01, { pickup: true }, seeded(1));
  assert.equal(me.weapon, 'warden');
  assert.equal(me.spare.weapon, 'sparrow');
  assert.deepEqual(Array.from(round.drops, (d) => d.weapon), ['leviathan']);
  // Uma pistola: troca a pistola (a Sparrow cai), a principal continua.
  round.drops.length = 0;
  g.placeDrop(round, { weapon: 'deadeye', ammo: 8, reserve: 8 }, me.x, me.y, 99);
  g.stepRound(world, round, 0.01, { pickup: true }, seeded(1));
  assert.equal(me.weapon, 'deadeye');
  assert.equal(me.spare.weapon, 'warden');
  assert.deepEqual(Array.from(round.drops, (d) => d.weapon), ['sparrow']);
  // Longe demais: não pega.
  round.drops.length = 0;
  g.placeDrop(round, { weapon: 'tempest', ammo: 8, reserve: 8 }, me.x + 5, me.y, 99);
  g.stepRound(world, round, 0.01, { pickup: true }, seeded(1));
  assert.equal(me.weapon, 'deadeye');
});

test('só de pistola: passar por cima de uma arma principal já pega; com principal, não', () => {
  const round = liveRound('attack');
  const me = player(round);
  for (const x of round.agents) if (x !== me) { x.x = 3.5; x.y = 3.5; if (x.bot) x.bot.think = 1e9; }
  assert.equal(g.primaryOf(me), null);
  // Pistola no chão: não pega sozinho (só arma principal).
  g.placeDrop(round, { weapon: 'deadeye', ammo: 8, reserve: 8 }, me.x, me.y, 99);
  g.stepRound(world, round, 0.01, {}, seeded(1));
  assert.equal(me.weapon, 'sparrow');
  round.drops.length = 0;
  // Principal a 0,9 m: ainda não está em cima.
  g.placeDrop(round, { weapon: 'warden', ammo: 30, reserve: 60 }, me.x + 0.9, me.y, 99);
  g.stepRound(world, round, 0.01, {}, seeded(1));
  assert.equal(me.weapon, 'sparrow');
  // Passou por cima: pega sem apertar nada.
  me.x += 0.6;
  g.stepRound(world, round, 0.01, {}, seeded(1));
  assert.equal(me.weapon, 'warden');
  assert.equal(round.drops.length, 0);
  // Já com principal: outra no chão embaixo dele fica lá.
  g.placeDrop(round, { weapon: 'tempest', ammo: 25, reserve: 50 }, me.x, me.y, 99);
  g.stepRound(world, round, 0.01, {}, seeded(1));
  assert.equal(me.weapon, 'warden');
  assert.equal(round.drops.length, 1);
});

test('Orchid: 10 m de alcance; dano cheio até 2 m, cai em linha até 10% aos 10 m; as outras não caem', () => {
  const w = g.WEAPONS.hurricane;
  assert.equal(w.range, 10);
  assert.equal(g.shotDamage(w, 1), w.damage);
  assert.equal(g.shotDamage(w, 2), w.damage);
  assert.ok(Math.abs(g.shotDamage(w, 6) - w.damage * 0.55) < 1e-9);
  assert.ok(Math.abs(g.shotDamage(w, 10) - w.damage * 0.1) < 1e-9);
  assert.equal(g.shotDamage(g.WEAPONS.warden, 14), g.WEAPONS.warden.damage);
  // No tiro de verdade: alvo a ~6 m (conta até a borda dele) leva perto de 55%.
  const { round, me, foe } = abilityRound('faisca');
  me.weapon = 'hurricane'; me.ammo = 25; me.cooldown = 0; me.angle = 0;
  foe.x = me.x + 6; foe.y = me.y; foe.hp = 100; foe.armor = 0;
  g.tryFire(world, round, me, () => 0.5, 0);
  const took = (100 - foe.hp) / w.damage;
  assert.ok(took > 0.5 && took < 0.65, 'tirou ' + took);
  // A 11 m o tiro não chega.
  foe.x = me.x + 11; foe.hp = 100; me.cooldown = 0;
  g.tryFire(world, round, me, () => 0.5, 0);
  assert.equal(foe.hp, 100, 'não passa de 10 m');
});

test('Sunrise: 8 m, dano cheio até 2 m e 20% aos 8 m; a rajada abre o espalhamento e zera ao parar', () => {
  const w = g.WEAPONS.rattler;
  assert.equal(w.range, 8);
  assert.equal(g.shotDamage(w, 2), w.damage);
  assert.ok(Math.abs(g.shotDamage(w, 5) - w.damage * 0.6) < 1e-9);
  assert.ok(Math.abs(g.shotDamage(w, 8) - w.damage * 0.2) < 1e-9);
  const { round, me, foe } = abilityRound('faisca');
  foe.x = 3.5; foe.y = 3.5;
  me.weapon = 'rattler'; me.ammo = 18; me.angle = Math.PI / 2;
  const fire = () => { me.cooldown = 0; g.tryFire(world, round, me, () => 0.5, 0); };
  fire();
  assert.ok(Math.abs(me.spray - 0.01) < 1e-9, 'primeiro tiro sem abertura extra');
  for (let i = 0; i < 15; i++) { round.elapsed += 0.0625; fire(); }
  assert.ok(Math.abs(me.spray - 0.1) < 1e-9, 'teto de +0,1 rad: ' + me.spray);
  round.elapsed += 0.5;
  fire();
  assert.ok(Math.abs(me.spray - 0.01) < 1e-9, 'parou 0,5 s: zerou');
});

test('Tempest: semiautomática (tipo FAL), 1 tiro a cada 0,6 s, 50 de dano, 2000 de preço', () => {
  const t = g.WEAPONS.tempest;
  assert.deepEqual([t.price, t.interval, t.semi, t.damage], [2000, 0.6, true, 50]);
  const { round, me } = abilityRound('faisca');
  me.weapon = 'tempest'; me.ammo = 25; me.cooldown = 0;
  const shots = () => 25 - me.ammo;
  // Segurando o gatilho: só o primeiro tiro sai.
  for (let i = 0; i < 30; i++) g.applyPlayer(world, round, me, { fire: true, aim: Math.PI / 2 }, 0.05, seeded(1)), me.cooldown = Math.max(0, me.cooldown - 0.05);
  assert.equal(shots(), 1, 'segurar não dispara de novo');
  // Solta e aperta: sai outro (a cadência já passou).
  g.applyPlayer(world, round, me, { aim: Math.PI / 2 }, 0.05, seeded(1));
  g.applyPlayer(world, round, me, { fire: true, aim: Math.PI / 2 }, 0.05, seeded(1));
  assert.equal(shots(), 2);
  // Apertando rápido de novo antes de 0,6 s: não sai.
  g.applyPlayer(world, round, me, { aim: Math.PI / 2 }, 0.05, seeded(1));
  g.applyPlayer(world, round, me, { fire: true, aim: Math.PI / 2 }, 0.05, seeded(1));
  assert.equal(shots(), 2, 'respeita os 0,6 s');
});

test('arma no chão: o bot busca a de mais dano por perto e troca', () => {
  assert.ok(g.weaponScore('leviathan') > g.weaponScore('warden'));
  assert.equal(g.weaponScore('mule'), g.WEAPONS.mule.damage * g.WEAPONS.mule.pellets);
  const round = liveRound('defense');
  const bot = round.agents.find((x) => x.team === 'defense' && x.bot);
  // Ninguém à vista para não ter tiroteio: todo o resto longe, num canto.
  for (const x of round.agents) {
    if (x === bot) continue;
    x.x = 3.5; x.y = 3.5; if (x.bot) x.bot.think = 1e9;
  }
  bot.weapon = 'sparrow'; bot.ammo = 8; bot.reserve = 16;
  const fake = (weapon, dx) => g.dropWeapon(round, { id: 99, weapon, ammo: 4, reserve: 9 }, bot.x + dx, bot.y);
  fake('warden', 1.5);
  fake('leviathan', -1.5);
  fake('wasp', 0.3); // pistola fraca bem do lado: não interessa
  bot.bot.think = 0;
  for (let i = 0; i < 200 && bot.weapon === 'sparrow'; i++) g.stepRound(world, round, 0.02, {}, seeded(2));
  assert.equal(bot.weapon, 'leviathan');
  assert.deepEqual([bot.ammo, bot.reserve], [4, 9]);
  assert.equal(bot.spare.weapon, 'sparrow', 'a Sparrow ficou guardada como pistola');
});

test('Nevasca no Estande: boneco leva 50 na entrada, depois 10/s até 1, com os números de dano', () => {
  const tw = g.createWorld(g.buildTrainingRows());
  const round = g.createTrainingRound(tw, { playerAgent: 'nevoa' });
  const me = round.agents[0];
  const d = round.agents.find((a) => a.dummy);
  me.x = d.x + 1.5;
  me.y = d.y;
  assert.equal(g.useAbility(tw, round, me, 'x', seeded(1)), true);
  const shown = [];
  for (let t = 0; t < 4; t += 0.05) {
    g.stepRound(tw, round, 0.05, {}, seeded(2));
    for (const e of round.events) if (e.type === 'damage' && e.targetId === d.id) shown.push(e.amount);
    round.events.length = 0;
  }
  assert.ok(d.hp < 25 && d.hp > 5, '50 + cerca de 10 por segundo: ' + d.hp);
  assert.equal(shown[0], 50, JSON.stringify(shown));
  assert.ok(shown.length >= 3 && shown.slice(1).every((n) => n === 10), JSON.stringify(shown));
  for (let t = 0; t < 10; t += 0.05) g.stepRound(tw, round, 0.05, {}, seeded(3));
  assert.equal(Math.round(d.hp), 1, 'nunca mata');
});

test('Pulso Revelador: marcado dentro/atrás da Cortina é visto e alvejado pelo time da Aurora só por 3 s', () => {
  const { round, me, foe } = abilityRound('aurora');
  round.zones.push({ id: 99, kind: 'smoke', team: foe.team, ownerId: foe.id, x: 22.5, y: 15.5, r: 1.9, until: 1e9 });
  foe.x = 22.5; foe.y = 15.5; // dentro da Cortina
  const mate = round.agents.find((a) => a.team === me.team && a !== me);
  mate.x = 18.5; mate.y = 16.5; mate.angle = 0; mate.alive = true;
  assert.equal(g.visibleToTeam(world, round, me.team, foe), false);
  assert.equal(g.canSeeAgent(world, round, mate, foe, g.CONFIG.botFov), false);
  me.ab.q = 1;
  assert.equal(use(round, me, 'q'), true);
  assert.equal(g.visibleToTeam(world, round, me.team, foe), true);
  assert.equal(g.canSeeAgent(world, round, mate, foe, g.CONFIG.botFov), true, 'aliado vê e pode atirar');
  // O próprio time do marcado não ganha nada com isso.
  const foeMate = round.agents.find((a) => a.team === foe.team && a !== foe);
  assert.equal(g.revealedTo(round, foeMate.team, foe), false);
  for (let t = 0; t < 3.2; t += 0.05) { foe.x = 22.5; foe.y = 15.5; g.stepRound(world, round, 0.05, {}, seeded(3)); }
  foe.x = 22.5; foe.y = 15.5;
  assert.equal(g.visibleToTeam(world, round, me.team, foe), false, 'acabou: volta a ficar escondido');
  assert.equal(g.canSeeAgent(world, round, mate, foe, g.CONFIG.botFov), false);
  // Na borda de dentro da Cortina também some (a fumaça tapa o raio inteiro).
  foe.x = 22.5 + 1.8; foe.y = 15.5;
  assert.equal(g.clearSight(world, round, me.x, me.y, foe.x, foe.y), false);
});

test('desarme: barulho ao começar e de novo a cada recomeço', () => {
  const { round } = defuseSetup();
  const starts = () => round.events.filter((e) => e.type === 'defuseStart').length;
  let n = 0;
  const step = (t, action) => { for (let x = 0; x < t; x += 0.05) { round.events.length = 0; g.stepRound(world, round, 0.05, { action }, seeded(1)); n += starts(); } };
  step(1, true);
  assert.equal(n, 1, 'um barulho ao começar');
  step(0.2, false);
  step(1, true);
  assert.equal(n, 2, 'recomeçou: mesmo barulho');
});

test('quem morre: habilidades param (menos ultimates)', () => {
  const { round, me, foe } = abilityRound('nevoa');
  g.stepRound(world, round, 0.05, {}, seeded(3));
  me.ab.q = 3; me.ab.c = 1; me.ult = 5;
  me.placeAt = { x: me.x + 3, y: me.y };
  use(round, me, 'q');
  me.placeAt = null;
  use(round, me, 'c'); // Geada no ar
  use(round, me, 'x'); // Nevasca (ultimate)
  assert.ok(round.zones.some((z) => z.kind === 'smoke'));
  assert.ok(round.projectiles.some((p) => p.ownerId === me.id));
  g.applyDamage(round, foe, me, 999);
  assert.equal(me.alive, false);
  assert.equal(round.zones.some((z) => z.kind === 'smoke'), false, 'a Cortina some');
  assert.equal(round.projectiles.some((p) => p.ownerId === me.id), false, 'a Geada no ar some');
  // Ferrolho: objetos somem, a parede desce; o Pacificador (ultimate) continua.
  const r2 = abilityRound('ferrolho');
  g.stepRound(world, r2.round, 0.05, {}, seeded(3));
  const f = r2.me;
  f.ab.e = 1; f.ult = 5; f.angle = 0;
  use(r2.round, f, 'q');
  use(r2.round, f, 'e');
  use(r2.round, f, 'x');
  const wall = r2.round.devices.find((d) => d.kind === 'wall');
  g.applyDamage(r2.round, r2.foe, f, 999);
  // (só os do Ferrolho: os bots também usam habilidades no round)
  assert.deepEqual(Array.from(r2.round.devices.filter((d) => d.ownerId === f.id), (d) => d.kind), ['peacekeeper']);
  assert.ok(wall.tiles.every((t) => world.dynSolid[t.y * world.width + t.x] === 0), 'parede desceu');
});

test('bots: não veem quem está atrás deles (só bem colado); com arma de curto alcance chegam até o alcance', () => {
  const { round, me, foe } = abilityRound('faisca', 'attack');
  const bot = foe; // defensor
  bot.bot.think = 1e9;
  bot.x = 20.5; bot.y = 15.5; bot.angle = Math.PI; // olhando para o oeste
  me.x = bot.x + 5; me.y = bot.y; // atrás dele, a 5 m
  assert.equal(g.canSeeAgent(world, round, bot, me, g.CONFIG.botFov), false, 'de costas não vê');
  me.x = bot.x + 1; // quase encostado
  assert.equal(g.canSeeAgent(world, round, bot, me, g.CONFIG.botFov), true);
  me.x = bot.x + 2;
  assert.equal(g.canSeeAgent(world, round, bot, me, g.CONFIG.botFov), false, 'a 2 m de costas ainda não');
  // Vê o atacante longe, fora do alcance da Sparrow (8 m): chega perto e atira.
  bot.angle = 0;
  bot.weapon = 'sparrow';
  me.x = bot.x + 12; me.y = bot.y; me.hp = 100; me.armor = 0;
  bot.bot.think = 0;
  const x0 = bot.x;
  let hit = false;
  const rng = seeded(7);
  for (let t = 0; t < 4 && me.alive; t += 0.05) {
    me.x = Math.max(me.x, bot.x + 1); // o jogador parado lá
    g.stepRound(world, round, 0.05, {}, rng);
    if (me.hp < 100) hit = true;
  }
  assert.ok(bot.x - x0 > 2, 'se aproximou: ' + (bot.x - x0));
  assert.ok(hit, 'chegou no alcance e acertou: ' + JSON.stringify([bot.x - x0, me.x - bot.x, bot.ammo, bot.reload, bot.bot.reaction, bot.bot.targetId, me.id, bot.angle, bot.alive, round.phase]));
});

test('inventário: principal + pistola; TROCAR alterna; FACA dá 50 por golpe a cada 1,5 s', () => {
  const round = liveRound('attack');
  const me = player(round);
  for (const x of round.agents) if (x.bot) x.bot.think = 1e9;
  assert.equal(me.weapon, 'sparrow');
  assert.equal(me.spare, null, 'começa só com a pistola');
  g.equipGun(me, { weapon: 'warden', ammo: 30, reserve: 60 });
  assert.equal(me.weapon, 'warden');
  assert.equal(me.spare.weapon, 'sparrow');
  g.stepRound(world, round, 0.01, { swap: true }, seeded(1));
  assert.equal(me.weapon, 'sparrow', 'TROCAR: pistola na mão');
  assert.equal(me.spare.weapon, 'warden');
  g.stepRound(world, round, 0.01, { knife: true }, seeded(1));
  assert.equal(me.knifeOut, true);
  assert.equal(g.KNIFE.damage, 50);
  assert.equal(g.KNIFE.interval, 1.5);
  // Golpe: inimigo colado na frente.
  const foe = round.agents.find((x) => x.team === 'defense');
  foe.x = me.x + 1; foe.y = me.y; foe.hp = 100; foe.armor = 0;
  me.angle = 0; me.cooldown = 0;
  const ammo = me.ammo;
  g.stepRound(world, round, 0.01, { fire: true, aim: 0 }, seeded(1));
  assert.equal(foe.hp, 50, 'um golpe: 50');
  assert.equal(me.ammo, ammo, 'faca não gasta bala');
  g.stepRound(world, round, 1.0, { fire: true, aim: 0 }, seeded(1));
  assert.equal(foe.hp, 50, 'antes de 1,5 s não golpeia de novo');
  foe.x = me.x + 1; foe.y = me.y;
  for (let t = 0; t < 0.6; t += 0.05) g.stepRound(world, round, 0.05, { fire: true, aim: 0 }, seeded(1));
  assert.equal(foe.alive, false, 'segundo golpe: morreu');
  // Longe: não acerta.
  const foe2 = round.agents.find((x) => x.team === 'defense' && x.alive);
  foe2.x = me.x + 3; foe2.y = me.y; foe2.hp = 100;
  me.cooldown = 0;
  g.stepRound(world, round, 0.01, { fire: true, aim: 0 }, seeded(1));
  assert.equal(foe2.hp, 100);
  // TROCAR com a faca: volta para a arma.
  g.stepRound(world, round, 0.01, { swap: true }, seeded(1));
  assert.equal(me.knifeOut, false);
  assert.equal(me.weapon, 'sparrow');
});

test('morte: cai a principal (a pistola fica com o corpo); loja põe cada arma na sua vaga', () => {
  const round = liveRound('attack');
  const me = player(round);
  g.equipGun(me, { weapon: 'tempest', ammo: 10, reserve: 20 });
  g.stepRound(world, round, 0.01, { swap: true }, seeded(1)); // pistola na mão
  g.killAgent(round, me, null);
  assert.deepEqual(Array.from(round.drops, (d) => d.weapon), ['tempest']);
  // Loja: comprar pistola troca a pistola; principal troca a principal.
  const stats = g.ensureStats({}, round);
  const r2 = g.createRound(world, { id: 3, playerSide: 'attack', rng: seeded(4) });
  const p2 = player(r2);
  const st2 = g.ensureStats({}, r2);
  r2.phase = 'freeze';
  st2[p2.squad + ':' + p2.slot].credits = 9000;
  assert.equal(g.buyItem(st2, r2, p2, 'warden'), true);
  assert.equal(p2.weapon, 'warden');
  assert.equal(p2.spare.weapon, 'sparrow');
  assert.equal(g.buyItem(st2, r2, p2, 'deadeye'), true);
  assert.equal(g.sidearmOf(p2).weapon, 'deadeye');
  assert.equal(g.primaryOf(p2).weapon, 'warden');
  assert.equal(g.buyItem(st2, r2, p2, 'warden'), true, 'vende a principal');
  assert.equal(g.primaryOf(p2), null);
  assert.equal(st2[p2.squad + ':' + p2.slot].credits, 9000 - 800);
  // Leva as duas para o próximo round.
  g.buyItem(st2, r2, p2, 'tempest');
  g.keepLoadouts(st2, r2);
  const r3 = g.createRound(world, { id: 4, playerSide: 'attack', rng: seeded(5), loadouts: g.loadoutsFrom(st2) });
  const p3 = player(r3);
  assert.deepEqual([p3.weapon, p3.spare.weapon], ['tempest', 'deadeye']);
  assert.ok(stats);
});

test('bots: sem bala nas duas armas puxam a faca e correm para cima', () => {
  const round = liveRound('attack');
  const me = player(round);
  const bot = round.agents.find((x) => x.team === 'defense' && x.bot);
  for (const x of round.agents) {
    if (x === bot || x === me) continue;
    x.alive = false;
  }
  bot.x = 20.5; bot.y = 15.5; bot.angle = 0;
  me.x = 26.5; me.y = 15.5; me.hp = 100; me.armor = 0;
  g.equipGun(bot, { weapon: 'warden', ammo: 0, reserve: 0 });
  bot.spare = { weapon: 'sparrow', ammo: 0, reserve: 0 };
  bot.bot.think = 0;
  const x0 = bot.x;
  let hurt = false;
  for (let t = 0; t < 6 && me.alive; t += 0.05) {
    g.stepRound(world, round, 0.05, {}, seeded(3));
    if (me.hp < 100) hurt = true;
  }
  assert.equal(bot.knifeOut, true, 'puxou a faca');
  assert.ok(bot.x > x0 + 3, 'correu para cima: ' + (bot.x - x0));
  assert.ok(hurt, 'acertou facada');
});

test('Leviathan: 250 de dano e o tiro atravessa quem está enfileirado', () => {
  const round = liveRound('attack');
  const me = player(round);
  for (const x of round.agents) if (x.bot) x.bot.think = 1e9;
  const foes = round.agents.filter((x) => x.team === 'defense').slice(0, 2);
  assert.equal(g.WEAPONS.leviathan.damage, 250);
  me.x = 18.5; me.y = 15.5; me.angle = 0;
  g.equipGun(me, { weapon: 'leviathan', ammo: 1, reserve: 5 });
  me.cooldown = 0;
  foes[0].x = 21.5; foes[0].y = 15.5; foes[0].armor = 50;
  foes[1].x = 24.5; foes[1].y = 15.5; foes[1].armor = 0;
  assert.equal(g.tryFire(world, round, me, () => 0.5, 0), true);
  assert.equal(foes[0].alive, false, 'o primeiro morre (até com colete)');
  assert.equal(foes[1].alive, false, 'o de trás também');
});

test('fim do round: ainda dá para andar e pegar arma do chão (sem atirar)', () => {
  const round = liveRound('attack');
  const me = player(round);
  for (const x of round.agents) if (x.bot) x.bot.think = 1e9;
  kill(round, 'defense');
  g.stepRound(world, round, 0.01, {}, seeded(1));
  assert.equal(round.phase, 'ended');
  assert.equal(g.CONFIG.postRoundTime, 5);
  const x0 = me.x;
  const y0 = me.y;
  for (let i = 0; i < 10; i++) g.stepRound(world, round, 0.05, { move: { x: 1, y: 0 } }, seeded(1));
  for (let i = 0; i < 10; i++) g.stepRound(world, round, 0.05, { move: { x: -1, y: 0 } }, seeded(1));
  for (let i = 0; i < 10; i++) g.stepRound(world, round, 0.05, { move: { x: 0, y: 1 } }, seeded(1));
  assert.ok(Math.hypot(me.x - x0, me.y - y0) > 0.3, 'andou depois do fim');
  g.placeDrop(round, { weapon: 'warden', ammo: 30, reserve: 60 }, me.x, me.y, 99);
  g.stepRound(world, round, 0.01, { pickup: true }, seeded(1));
  assert.equal(me.weapon, 'warden', 'pegou a arma do chão');
  const ammo = me.ammo;
  me.cooldown = 0;
  g.stepRound(world, round, 0.05, { fire: true, aim: 0 }, seeded(1));
  assert.equal(me.ammo, ammo, 'não atira depois do fim');
});

test('bomba quase explodindo: ataque corre com 6 s, defesa com 5 s (a não ser que o desarme ainda dê tempo)', () => {
  const { round, p } = defuseSetup();
  const atk = round.agents.find((a) => a.team === 'attack');
  atk.alive = true; atk.hp = 100;
  const def = round.agents.find((a) => a.team === 'defense' && a.bot);
  round.bomb.timer = 6.5;
  assert.equal(g.bombFlee(round, atk), false);
  round.bomb.timer = 6;
  assert.equal(g.bombFlee(round, atk), true, 'ataque: 6 s');
  assert.equal(g.bombFlee(round, def), false, 'defesa ainda dá para desarmar');
  round.bomb.timer = 5;
  assert.equal(g.bombFlee(round, def), true, 'defesa: 5 s');
  // Quem já está desarmando com 2 s feitos fica até faltar menos de 3 s.
  round.bomb.defuserId = def.id; round.bomb.defuseProgress = 2;
  round.bomb.timer = 3.5;
  assert.equal(g.bombFlee(round, def), false);
  round.bomb.timer = 3;
  assert.equal(g.bombFlee(round, def), true);
  // O ponto de fuga fica fora do raio, em chão livre.
  const f = g.fleePoint(world, round, def);
  assert.ok(Math.hypot(f.x - round.bomb.x, f.y - round.bomb.y) > g.CONFIG.bombRadius);
  assert.equal(g.isSolidTile(world, Math.floor(f.x), Math.floor(f.y)), false);
  // O bot corre de verdade (para longe da bomba).
  round.bomb.defuserId = null; round.bomb.defuseProgress = 0; round.bomb.timer = 4.5;
  def.x = round.bomb.x + 1; def.y = round.bomb.y; def.bot.think = 0;
  p.alive = false;
  const d0 = Math.hypot(def.x - round.bomb.x, def.y - round.bomb.y);
  for (let i = 0; i < 30; i++) g.stepRound(world, round, 0.05, {}, seeded(1));
  assert.ok(Math.hypot(def.x - round.bomb.x, def.y - round.bomb.y) > d0 + 2, 'defesa correu para longe');
});

test('quem leva a bomba termina de plantar mesmo vendo inimigo', () => {
  const round = liveRound('defense');
  const carrier = round.agents.find((a) => a.hasBomb);
  teleport(carrier, world.sites.B[3]);
  const foe = player(round);
  foe.x = carrier.x + 3; foe.y = carrier.y;
  for (const a of round.agents) if (a.bot && a !== carrier) a.bot.think = 1e9;
  round.bomb.plantProgress = 0.5;
  for (let i = 0; i < 100 && round.bomb.state !== 'planted'; i++) g.stepRound(world, round, 0.05, {}, seeded(1));
  assert.equal(round.bomb.state, 'planted');
});

test('sem colisão entre agentes: dois no mesmo lugar não se empurram', () => {
  const round = liveRound('attack');
  for (const a of round.agents) if (a.bot) { a.bot.think = 1e9; a.bot.path = null; }
  const [a, b] = round.agents.filter((x) => x.team === 'attack' && x.bot);
  b.x = a.x; b.y = a.y;
  g.stepRound(world, round, 0.05, {}, seeded(1));
  assert.equal(Math.hypot(a.x - b.x, a.y - b.y), 0);
});
