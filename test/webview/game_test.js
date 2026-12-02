'use strict';

// Testes da simulação do round (assets/webview/game.js) sem WebGL nem DOM.
// Executar: node --test test/webview/*.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');

const src = fs.readFileSync(path.join(__dirname, '../../assets/webview/game.js'), 'utf8');
const cut = src.indexOf('\ntry {\n  initializeScene();');
assert.ok(cut > 0, 'game.js precisa terminar com o bloco try { initializeScene(); ... }');
const sandbox = {};
vm.runInNewContext(
  src.slice(0, cut) +
    '\n;this.g = { CONFIG, buildMapRows, createWorld, isSolidTile, siteAt, findPath, lineOfSight,' +
    ' raycastWall, createRound, stepRound, actionFor, applyDamage, traceShot, screenToWorldVector,' +
    ' collides, aliveCount, DEFENSE_HOLDS, MAP_W, MAP_H, endRound, AGENT_KINDS,' +
    ' ensureStats, recordKill, rankSquad, killAgent,' +
    ' awardRound, startRoundEconomy,' +
    ' WEAPONS, ARMORS, buyItem, botBuy, keepLoadouts, loadoutsFrom,' +
    ' DEFENSE_BARRIER, chooseBotGoal, DEFENSE_HOLDS: DEFENSE_HOLDS,' +
    ' economyFor, resetEconomy };',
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
  for (let t = 0; t < 5.2 && round.phase !== 'ended'; t += 0.05) {
    g.stepRound(world, round, 0.05, { action: true }, seeded(1));
  }
  assert.equal(round.winner, 'defense');
  assert.equal(round.reason, 'defuse');
});

test('desarme: soltar zera o progresso', () => {
  const { round } = defuseSetup();
  g.stepRound(world, round, 3, { action: true }, seeded(1));
  assert.ok(round.bomb.defuseProgress >= 3);
  g.stepRound(world, round, 0.05, { action: false }, seeded(1));
  assert.equal(round.bomb.defuseProgress, 0);
  g.stepRound(world, round, 0.05, { action: true }, seeded(1));
  assert.ok(round.bomb.defuseProgress < 0.1);
});

test('desarme concluído no mesmo tick da explosão: defesa vence', () => {
  const { round } = defuseSetup();
  g.stepRound(world, round, 4.9, { action: true }, seeded(1));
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

test('cada equipe tem os 5 agentes e o jogador fica com o escolhido', () => {
  for (const [side, pick, id] of [['attack', 'nevoa', 1], ['defense', 'ferrolho', 6], ['attack', undefined, 3]]) {
    const round = g.createRound(world, { id, playerSide: side, playerAgent: pick, rng: seeded(id) });
    for (const team of ['attack', 'defense']) {
      const kinds = round.agents.filter((a) => a.team === team).map((a) => a.kind).sort();
      assert.deepEqual(Array.from(kinds), Array.from(g.AGENT_KINDS).sort(), team);
    }
    const player = round.agents.find((a) => a.isPlayer);
    assert.equal(player.kind, pick || 'faisca');
  }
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

test('economia: começa com 1000, +1200 vitória, +800 derrota, +200 abate, +50 assistência, acumula', () => {
  const stats = {};
  // Round 1: ataque vence; o jogador faz 1 abate e o a1 dá a assistência.
  let round = liveRound('attack');
  g.startRoundEconomy(stats);
  g.ensureStats(stats, round);
  const row = (a) => stats[a.squad + ':' + a.slot];
  const [p, a1] = round.agents.filter((a) => a.team === 'attack');
  const d1 = round.agents.find((a) => a.team === 'defense');
  assert.equal(row(p).credits, 1000);
  g.applyDamage(round, a1, d1);
  d1.hp = 1;
  g.applyDamage(round, p, d1);
  for (const ev of round.events) if (ev.type === 'kill') g.recordKill(stats, round, ev);
  g.endRound(round, 'attack', 'elimination');
  g.awardRound(stats, round);
  g.awardRound(stats, round); // segunda chamada não paga de novo
  assert.equal(row(p).credits, 1000 + 200 + 1200);
  assert.equal(row(a1).credits, 1000 + 50 + 1200);
  assert.equal(row(d1).credits, 1000 + 800);
  assert.equal(row(p).lastGain, 1400);

  // Round 2 (mesma partida): acumula; agora o ataque perde.
  g.startRoundEconomy(stats);
  assert.equal(row(p).shownGain, 1400);
  assert.equal(row(p).lastGain, 0);
  round = g.createRound(world, { id: 8, playerSide: 'attack', rng: seeded(3) });
  g.ensureStats(stats, round);
  g.endRound(round, 'defense', 'time');
  g.awardRound(stats, round);
  const me = round.agents.find((a) => a.isPlayer);
  assert.equal(stats[me.squad + ':' + me.slot].credits, 2400 + 800);
  // Defensores do round 1 venceram este: 1800 + 1200.
  assert.equal(stats['enemy:0'].credits, 1000 + 800 + 1200);
});

function freezeRound(opts = {}) {
  const round = g.createRound(world, { id: 3, playerSide: 'attack', rng: seeded(4), ...opts });
  const stats = g.ensureStats({}, round);
  const player = round.agents.find((a) => a.isPlayer);
  return { round, stats, player, row: stats[player.squad + ':' + player.slot] };
}

test('loja: preços do arsenal e coletes 500/50 e 1000/100', () => {
  assert.deepEqual([g.WEAPONS.sparrow.damage, g.WEAPONS.sparrow.mag], [18, 15]);
  assert.deepEqual([g.WEAPONS.wasp.damage, g.WEAPONS.wasp.mag], [26, 12]);
  assert.equal(g.WEAPONS.falcon.damage, 50);
  assert.deepEqual(
    Object.fromEntries(Object.entries(g.WEAPONS).map(([k, w]) => [k, w.price])),
    { sparrow: 0, wasp: 450, deadeye: 800, rattler: 950, hurricane: 1600, warden: 2200, tempest: 2900,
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
  assert.equal(row.credits, 1100);
  assert.equal(player.ammo, g.WEAPONS.tempest.mag);
  g.buyItem(stats, round, player, 'warden'); // troca: devolve a Tempest
  assert.equal(row.credits, 1800);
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
  p.weapon = 'tempest'; p.armor = 37.4;
  a1.weapon = 'warden'; a1.armor = 50; a1.alive = false;
  g.keepLoadouts(stats, round);
  const next = g.createRound(world, { id: 4, playerSide: 'attack', rng: seeded(5), loadouts: g.loadoutsFrom(stats) });
  const np = next.agents.find((a) => a.isPlayer);
  const na1 = next.agents.find((a) => a.squad === a1.squad && a.slot === a1.slot);
  assert.deepEqual([np.weapon, np.armor, np.ammo], ['tempest', 37, 25]);
  assert.deepEqual([na1.weapon, na1.armor], ['sparrow', 0]);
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
  assert.deepEqual([bots[0].weapon, bots[0].armor, rowOf(bots[0]).credits], ['tempest', 100, 100]);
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

test('economia: recomeça na troca de lado e fica infinita no desempate', () => {
  assert.deepEqual({ ...g.economyFor(1) }, { reset: false, infinite: false });
  assert.deepEqual({ ...g.economyFor(6) }, { reset: false, infinite: false });
  assert.deepEqual({ ...g.economyFor(7) }, { reset: true, infinite: false });
  assert.deepEqual({ ...g.economyFor(12) }, { reset: false, infinite: false });
  assert.deepEqual({ ...g.economyFor(13) }, { reset: false, infinite: true });
  assert.deepEqual({ ...g.economyFor(20) }, { reset: false, infinite: true });

  const { round, stats, row } = freezeRound();
  Object.assign(row, { credits: 6400, weapon: 'tempest', armor: 80, k: 9, d: 2, a: 3, score: 935 });
  g.resetEconomy(stats);
  assert.deepEqual([row.credits, row.weapon, row.armor], [1000, 'sparrow', 0]);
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
    assert.deepEqual([a.weapon, a.armor], ['tempest', 100], a.name);
  }
});
