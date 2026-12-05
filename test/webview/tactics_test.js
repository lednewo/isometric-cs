'use strict';
// Tática dos bots (domain/tactics.js): stage/execute, lurk, rotação, retake,
// tiro no desarme, som e cura da Aurora.
const vm = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');
const { runScripts, simulationScripts } = require('./support/sources');

const sandbox = vm.createContext({});
runScripts(sandbox, simulationScripts());
vm.runInContext(
  'this.g = { CONFIG, TACTICS, createWorld, buildMapRows, createRound, stepRound, chooseBotGoal, updateTactics,' +
    ' teamTactics, retakeReady, siteCenter, botSprayDefuse, botHoldsOnSound, botTacticalAbilities, applyDamage, healTarget, siteFloor, lineOfSight };',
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

/** Round só de bots, já na fase ao vivo, com os bots parados. */
function liveBots(id = 2) {
  const round = g.createRound(world, { id, playerSide: null, rng: seeded(4) });
  g.stepRound(world, round, round.freeze + 0.01, {}, seeded(4));
  for (const a of round.agents) { a.bot.think = 1e9; a.bot.path = null; }
  // A bomba já com um atacante (no começo ela fica no chão do spawn).
  const carrier = round.agents.find((a) => a.team === 'attack');
  carrier.hasBomb = true;
  Object.assign(round.bomb, { state: 'carried', carrierId: carrier.id, fresh: false });
  return round;
}
const near = (p, q, r) => Math.hypot(p.x - q.x, p.y - q.y) < r;

test('ataque: junta antes do site (stage) e só entra junto ou no tempo', () => {
  const round = liveBots(1);
  const t = g.teamTactics(world, round);
  assert.ok(t.attack, 'plano do ataque');
  const { stage, center } = t.attack;
  const d = Math.hypot(stage.x - center.x, stage.y - center.y);
  assert.ok(d > 3 && d < 12, `stage a ${d.toFixed(1)} m do site`);
  const bot = round.agents.find((a) => a.team === 'attack' && !a.hasBomb && a.id !== t.attack.lurkerId);
  assert.equal(t.attack.executing, false);
  const goal = g.chooseBotGoal(world, round, bot, seeded(1));
  assert.ok(near(goal, stage, 0.01), 'vai para o stage');
  // Todos no stage: entra.
  for (const a of round.agents) if (a.team === 'attack') { a.x = stage.x; a.y = stage.y; }
  round.elapsed += 0.01;
  g.updateTactics(world, round);
  assert.equal(t.attack.executing, true);
  const exec = g.chooseBotGoal(world, round, bot, seeded(1));
  assert.ok(!near(exec, stage, 0.01), 'agora vai para o site');
});

test('ataque: sem juntar todo mundo, entra quando o tempo do execute passa', () => {
  const round = liveBots(1);
  const t = g.teamTactics(world, round);
  round.time = g.CONFIG.roundTime - g.TACTICS.executeAt - 0.1;
  round.elapsed += 0.01;
  g.updateTactics(world, round);
  assert.equal(t.attack.executing, true);
});

test('ataque: em round par um bot faz lurk no outro site', () => {
  const round = liveBots(2);
  const t = g.teamTactics(world, round);
  assert.ok(t.attack.lurkerId != null);
  const lurker = round.agents[t.attack.lurkerId];
  const goal = g.chooseBotGoal(world, round, lurker, seeded(1));
  assert.ok(near(goal, t.attack.lurk, 0.01));
  const other = world.siteNames.find((s) => s !== t.attack.site);
  const c = g.siteCenter(world, other);
  assert.ok(Math.hypot(goal.x - c.x, goal.y - c.y) < 12, 'perto do outro site');
});

test('defesa: aliado morto no site chama rotação — o meio e o segundo do outro site vão; a âncora fica', () => {
  const round = liveBots(1);
  const def = round.agents.filter((a) => a.team === 'defense');
  const victim = def.find((a) => a.bot.role === 'A');
  const cA = g.siteCenter(world, 'A');
  victim.x = cA.x; victim.y = cA.y;
  g.applyDamage(round, round.agents[0], victim, 999);
  assert.equal(victim.alive, false);
  round.elapsed += 0.01;
  const t = g.updateTactics(world, round);
  assert.equal(t.defense.call.site, 'A');
  const mid = def.find((a) => a.bot.role === 'mid');
  const bAnchor = def.find((a) => a.bot.role === 'B' && a.bot.slot === 0);
  const bSecond = def.find((a) => a.bot.role === 'B' && a.bot.slot === 1);
  const toA = (a) => { const q = g.chooseBotGoal(world, round, a, seeded(1)); return Math.hypot(q.x - cA.x, q.y - cA.y) < 9; };
  assert.equal(toA(mid), true, 'meio roda');
  assert.equal(toA(bSecond), true, 'segundo do B roda');
  assert.equal(toA(bAnchor), false, 'âncora do B fica');
});

test('retake: com inimigo visto perto da bomba, espera; com pouca bomba, desarma de qualquer jeito', () => {
  const round = liveBots(1);
  const cB = g.siteCenter(world, 'B');
  Object.assign(round.bomb, { state: 'planted', x: cB.x, y: cB.y, timer: 25, carrierId: null, defuserId: null });
  round.intel.defense = { x: cB.x + 1, y: cB.y, t: round.elapsed };
  assert.equal(g.retakeReady(round), false);
  round.bomb.timer = g.TACTICS.retakeRush - 1;
  assert.equal(g.retakeReady(round), true);
  round.bomb.timer = 25;
  round.intel.defense.t -= g.TACTICS.retakeClear + 1;
  assert.equal(g.retakeReady(round), true, 'faz tempo que não vê ninguém');
});

test('pós-plant: ouviu o desarme → atira na direção da bomba mesmo sem ver', () => {
  const round = liveBots(1);
  const atk = round.agents.find((a) => a.team === 'attack');
  const bomb = g.siteFloor(world, 'B');
  Object.assign(round.bomb, { state: 'planted', x: bomb.x, y: bomb.y, timer: 25, defuserId: 7 });
  // Um tile do site que enxerga a bomba, a uns metros.
  const spot = world.sites.B.map((t) => ({ x: t.x + 0.5, y: t.y + 0.5 }))
    .find((p) => { const d = Math.hypot(p.x - bomb.x, p.y - bomb.y); return d > 3 && d < 6 && g.lineOfSight(world, p.x, p.y, bomb.x, bomb.y); });
  atk.x = spot.x; atk.y = spot.y; atk.angle = Math.atan2(bomb.y - spot.y, bomb.x - spot.x); atk.cooldown = 0; atk.reload = 0;
  atk.weapon = 'tempest'; atk.ammo = 25;
  let fired = false;
  for (let i = 0; i < 10 && !fired; i++) {
    assert.equal(g.botSprayDefuse(world, round, atk, 0.05, seeded(i)), true);
    fired = atk.ammo < 25;
  }
  assert.ok(fired, 'atirou');
  const goal = g.chooseBotGoal(world, round, atk, seeded(1));
  assert.ok(near(goal, round.bomb, 0.01), 'vai para cima da bomba');
});

test('som: passo de inimigo perto faz o bot parar e virar para o som', () => {
  const round = liveBots(1);
  const bot = round.agents.find((a) => a.team === 'defense');
  bot.bot.urgent = false;
  bot.angle = 0;
  bot.bot.heard = { x: bot.x, y: bot.y - 5, t: round.elapsed };
  assert.equal(g.botHoldsOnSound(round, bot, 0.5), true);
  assert.equal(bot.moving, false);
  assert.ok(bot.angle < 0, 'virou para o som (norte)');
  bot.bot.heard.t -= g.TACTICS.soundHoldTime + 0.1;
  assert.equal(g.botHoldsOnSound(round, bot, 0.05), false, 'passou o tempo: segue');
  bot.bot.heard = { x: bot.x, y: bot.y - 20, t: round.elapsed };
  assert.equal(g.botHoldsOnSound(round, bot, 0.05), false, 'som longe: não para');
});

test('Aurora: vai até o aliado ferido e cura com o Campo de Cura', () => {
  const round = liveBots(1);
  const aurora = round.agents.find((a) => a.kind === 'aurora' && a.team === 'defense');
  const ally = round.agents.find((a) => a.team === 'defense' && a !== aurora);
  aurora.ab.e = 2;
  ally.hp = 40;
  ally.x = aurora.x + 6; ally.y = aurora.y;
  assert.equal(g.healTarget(round, aurora), ally);
  const goal = g.chooseBotGoal(world, round, aurora, seeded(1));
  assert.ok(near(goal, ally, 0.01), 'vai até o aliado');
  ally.x = aurora.x + 0.5;
  g.botTacticalAbilities(world, round, aurora, seeded(1));
  assert.equal(aurora.ab.e, 1, 'usou o Campo de Cura');
  assert.ok(round.zones.some((z) => z.kind === 'heal' && z.ownerId === aurora.id));
});
