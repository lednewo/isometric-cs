'use strict';
// Xereta (domain/xereta.js): Passo Fantasma (por enquanto só a ultimate).
const vm = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');
const { runScripts, simulationScripts } = require('./support/sources');

const sandbox = vm.createContext({});
runScripts(sandbox, simulationScripts());
vm.runInContext(
  'this.g = { CONFIG, XERETA, KITS, ABILITY_NAMES, createWorld, buildMapRows, createRound, stepRound, useAbility,' +
    ' recastAbility, phased, visibleToTeam, visibleEnemies, applyDamage, traceShot, tryFire, speedMul, applyPlayer,' +
    ' canUseAbility, actionFor, buyItem, chargesOf };',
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

/** Round ao vivo com o jogador de Xereta, um aliado e um inimigo à frente. */
function xeretaRound() {
  const round = g.createRound(world, { id: 3, playerSide: 'attack', playerAgent: 'xereta', rng: seeded(5) });
  g.stepRound(world, round, round.freeze + 0.01, {}, seeded(5));
  for (const a of round.agents) if (a.bot) { a.bot.think = 1e9; a.bot.path = null; }
  const me = round.agents.find((a) => a.isPlayer);
  const foe = round.agents.find((a) => a.team !== me.team);
  const ally = round.agents.find((a) => a.team === me.team && a !== me);
  me.x = 18.5; me.y = 15.5; me.angle = 0;
  foe.x = 23.5; foe.y = 15.5; foe.angle = Math.PI;
  ally.x = 16.5; ally.y = 15.5; ally.angle = 0;
  for (const a of round.agents) if (a !== me && a !== foe && a !== ally) { a.x = 3.5; a.y = 3.5 + a.id * 0.01; a.alive = a.team === me.team; }
  me.ult = g.CONFIG.ultKills;
  return { round, me, foe, ally };
}

test('Xereta: só a ultimate (Q, E e C vazios, nada para comprar)', () => {
  assert.deepEqual({ ...g.KITS.xereta }, { q: null, e: null, c: null, x: 'phase' });
  assert.equal(g.ABILITY_NAMES.phase, 'Passo Fantasma');
  assert.equal(g.chargesOf('xereta', 'q'), 0);
  const { round, me } = xeretaRound();
  assert.equal(g.canUseAbility(round, me, 'q'), false);
  assert.equal(g.canUseAbility(round, me, 'x'), true);
});

test('Passo Fantasma: some para todos, +30% de velocidade e nada acerta', () => {
  const { round, me, foe, ally } = xeretaRound();
  const base = g.speedMul(round, me);
  g.applyPlayer(world, round, me, { ability: 'x' }, 0.016, seeded(1));
  assert.equal(g.phased(round, me), true, 'X liga na hora');
  assert.equal(me.ult, 0);
  assert.ok(Math.abs(g.speedMul(round, me) - base * 1.3) < 1e-9);
  // Ninguém vê: nem o inimigo, nem o próprio time.
  assert.equal(g.visibleToTeam(world, round, foe.team, me), false);
  assert.equal(g.visibleToTeam(world, round, ally.team, me), false);
  assert.deepEqual(g.visibleEnemies(world, round, foe, false).map((e) => e.id).includes(me.id), false);
  // Mas ele vê (o que ele vê, o time vê).
  assert.equal(g.visibleToTeam(world, round, me.team, foe), true);
  // Tiro passa e dano direto não pega.
  const shot = g.traceShot(world, round, foe, Math.PI);
  assert.notEqual(shot.target, me);
  g.applyDamage(round, foe, me, 500);
  assert.equal(me.alive, true);
  assert.equal(me.hp, g.CONFIG.hp);
});

test('Passo Fantasma: não atira, não usa habilidade, não planta nem pega nada', () => {
  const { round, me, foe } = xeretaRound();
  g.useAbility(world, round, me, 'x', seeded(2));
  me.cooldown = 0;
  const ammo = me.ammo;
  assert.equal(g.tryFire(world, round, me, seeded(3), 0), false);
  g.applyPlayer(world, round, me, { fire: true }, 0.016, seeded(3));
  assert.equal(me.ammo, ammo);
  assert.equal(foe.hp, g.CONFIG.hp);
  me.hasBomb = true;
  round.bomb.state = 'carried';
  round.bomb.carrierId = me.id;
  assert.equal(g.actionFor(world, round, me), null);
  me.knifeOut = true;
  assert.equal(g.tryFire(world, round, me, seeded(3), 0), false);
});

test('Passo Fantasma: dura 12 s (X de novo volta antes) e depois pode morrer', () => {
  const { round, me, foe } = xeretaRound();
  g.useAbility(world, round, me, 'x', seeded(2));
  const until = round.elapsed + g.XERETA.phaseTime;
  for (let t = 0; t < g.XERETA.phaseTime - 0.2; t += 0.1) g.stepRound(world, round, 0.1, {}, seeded(4));
  assert.equal(g.phased(round, me), true);
  assert.ok(round.elapsed < until);
  for (let t = 0; t < 0.4; t += 0.1) g.stepRound(world, round, 0.1, {}, seeded(4));
  assert.equal(g.phased(round, me), false, 'voltou');
  foe.x = me.x + 3; foe.y = me.y; foe.angle = Math.PI;
  assert.equal(g.visibleToTeam(world, round, foe.team, me), true, 'de volta: o inimigo vê');
  g.applyDamage(round, foe, me, 500);
  assert.equal(me.alive, false, 'de volta: pode ser morto');

  // X de novo: volta antes do tempo.
  const r2 = xeretaRound();
  g.useAbility(world, r2.round, r2.me, 'x', seeded(2));
  g.stepRound(world, r2.round, 0.5, {}, seeded(4));
  g.applyPlayer(world, r2.round, r2.me, { ability: 'x' }, 0.016, seeded(1));
  assert.equal(g.phased(r2.round, r2.me), false);
});
