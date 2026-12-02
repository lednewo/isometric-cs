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
    ' canSee, visibleToTeam, visionShape, hearsSound, fovOf, wallCorners, SOLID_TILES, FLOOR_TILES };',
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

function liveRound(playerSide, seed = 1) {
  const round = g.createRound(world, { id: 7, playerSide, rng: seeded(seed) });
  g.stepRound(world, round, g.CONFIG.freezeTime + 0.01, {}, seeded(seed));
  assert.equal(round.phase, 'live');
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

test('round: começa em freeze, 5x5, bomba com um atacante', () => {
  const round = g.createRound(world, { id: 1, playerSide: 'defense', rng: seeded(3) });
  assert.equal(round.phase, 'freeze');
  assert.equal(g.aliveCount(round, 'attack'), 5);
  assert.equal(g.aliveCount(round, 'defense'), 5);
  const carriers = round.agents.filter((a) => a.hasBomb);
  assert.equal(carriers.length, 1);
  assert.equal(carriers[0].team, 'attack');
  assert.equal(player(round).team, 'defense');
});

test('round: jogador atacante começa com a bomba', () => {
  const round = g.createRound(world, { id: 1, playerSide: 'attack', rng: seeded(4) });
  assert.equal(player(round).hasBomb, true);
});

test('freeze: ninguém se move', () => {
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
  for (let i = 0; i < 4; i++) g.applyDamage(round, killer, carrier);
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

// ── Visão (névoa de guerra) e som ───────────────────────────────────

test('visão: cone do jogador, percepção de perto e parede', () => {
  const round = liveRound('attack');
  const me = player(round);
  me.x = 23.5; me.y = 25.5; me.angle = -Math.PI / 2; // olhando para o norte do corredor
  assert.equal(g.canSee(world, me, 23.5, 18.5, g.fovOf(me)), true, 'à frente, no corredor');
  me.angle = Math.PI / 2; // de costas
  assert.equal(g.canSee(world, me, 23.5, 18.5, g.fovOf(me)), false, 'atrás, longe');
  assert.equal(g.canSee(world, me, 23.5, 23.5, g.fovOf(me)), true, 'atrás, mas colado (nearSense)');
  assert.equal(g.canSee(world, me, 23.5, 18.5, null), true, 'sem cone = 360°');
  assert.equal(g.canSee(world, me, 30.5, 25.5, null), false, 'parede bloqueia');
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
