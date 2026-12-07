'use strict';
// Vex (domain/abilities.js): Drone Libélula, Pássaro Inibidor, Ursa Menor e Ursa Maior.
const vm = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');
const { runScripts, simulationScripts } = require('./support/sources');

const sandbox = vm.createContext({});
runScripts(sandbox, simulationScripts());
vm.runInContext(
  'this.g = { CONFIG, VEX, FERROLHO, KITS, ABILITY_NAMES, createWorld, buildMapRows, createRound, stepRound, useAbility,' +
    ' recastAbility, droneOf, visibleToTeam, applyDamage, damageDevice, traceShot, tryFire, speedMul, applyPlayer,' +
    ' isSolidTile, canUseAbility, collides, raycastWall };',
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

/** Round ao vivo com o jogador de Vex na praça do meio e um inimigo à frente. */
function vexRound() {
  const round = g.createRound(world, { id: 2, playerSide: 'attack', playerAgent: 'vex', rng: seeded(9) });
  g.stepRound(world, round, round.freeze + 0.01, {}, seeded(9));
  for (const a of round.agents) if (a.bot) { a.bot.think = 1e9; a.bot.path = null; }
  const me = round.agents.find((a) => a.isPlayer);
  const foe = round.agents.find((a) => a.team !== me.team);
  me.x = 18.5; me.y = 15.5; me.angle = 0;
  foe.x = 23.5; foe.y = 15.5; foe.angle = Math.PI;
  foe.bot = null; // alvo parado (não reage)
  for (const a of round.agents) if (a !== me && a !== foe) { a.x = 3.5; a.y = 3.5 + a.id * 0.01; a.alive = a.team === me.team; }
  me.ab = { q: 1, e: 1, c: 1, qCd: 0 };
  return { round, me, foe };
}
const step = (round, t, input = {}) => { for (let x = 0; x < t; x += 0.05) g.stepRound(world, round, 0.05, input, seeded(3)); };

test('Vex: kit e nomes', () => {
  assert.deepEqual(Object.assign({}, g.KITS.vex), { q: 'dragonfly', e: 'inhibitor', c: 'bear', x: 'bigbear' });
  assert.deepEqual(['dragonfly', 'inhibitor', 'bear', 'bigbear'].map((k) => g.ABILITY_NAMES[k]),
    ['Drone Libélula', 'Pássaro Inibidor', 'Ursa Menor', 'Ursa Maior']);
  assert.equal(g.VEX.inhibitR, g.FERROLHO.peaceR * 0.5, 'raio = 50% do Pacificador');
});

test('Drone: Vex parado, drone voa por cima das paredes, o time vê, dardo marca 10 s', () => {
  const { round, me, foe } = vexRound();
  foe.x = 44.5; foe.y = 28.5; // longe (o round não pode acabar)
  step(round, 0.1, { move: { x: 0, y: 0 } });
  assert.equal(g.useAbility(world, round, me, 'q', seeded(1)), true);
  const dv = g.droneOf(round, me);
  assert.ok(dv);
  assert.equal(dv.hp, 60);
  // Começa logo ao sul de uma parede, para ter de passar por cima dela.
  let spot = null;
  for (let y = 8; y < 26 && !spot; y++) {
    for (let x = 4; x < 44 && !spot; x++) {
      if (!g.isSolidTile(world, x, y) && g.isSolidTile(world, x, y - 1)) spot = { x: x + 0.5, y: y + 0.5 };
    }
  }
  dv.x = spot.x; dv.y = spot.y;
  // Movimento vai para o drone; o Vex não sai do lugar.
  const x0 = me.x;
  let crossedWall = false;
  for (let i = 0; i < 40; i++) {
    g.stepRound(world, round, 0.05, { move: { x: 0, y: -1 }, aim: -Math.PI / 2 }, seeded(3));
    if (g.isSolidTile(world, Math.floor(dv.x), Math.floor(dv.y))) crossedWall = true;
  }
  assert.equal(me.x, x0);
  assert.equal(me.moving, false);
  assert.ok(dv.y < spot.y - 5, 'o drone andou ' + (spot.y - dv.y).toFixed(1) + ' m');
  assert.ok(crossedWall, 'passou por cima de parede');
  // O que o drone vê, o time vê.
  foe.hp = 100;
  foe.x = dv.x; foe.y = dv.y - 4;
  if (!g.isSolidTile(world, Math.floor(dv.x), Math.floor(dv.y)) && !g.isSolidTile(world, Math.floor(foe.x), Math.floor(foe.y))) {
    assert.equal(g.visibleToTeam(world, round, me.team, foe), true);
  }
  // Dardo: marca o inimigo por 10 s.
  dv.x = 18.5; dv.y = 15.5; dv.angle = 0;
  dv.until = round.elapsed + 20; // o teste passa dos 5 s do drone
  foe.x = 23.5; foe.y = 15.5;
  g.stepRound(world, round, 0.05, { fire: true, aim: 0 }, seeded(3));
  step(round, 0.6);
  assert.ok(foe.markedUntil > round.elapsed + 9, 'marcado');
  assert.equal(foe.markedBy, me.team);
  // Próximo dardo só 3 s depois.
  const marks = () => round.projectiles.filter((p) => p.kind === 'dart').length;
  g.stepRound(world, round, 0.05, { fire: true, aim: 0 }, seeded(3));
  g.stepRound(world, round, 0.05, {}, seeded(3));
  g.stepRound(world, round, 0.05, { fire: true, aim: 0 }, seeded(3));
  assert.equal(marks(), 0, 'ainda recarregando');
  step(round, 2.4);
  g.stepRound(world, round, 0.05, { fire: true, aim: 0 }, seeded(3));
  assert.equal(marks(), 1, 'atirou de novo depois de 3 s');
});

test('Drone: dura 5 s; cancelar devolve em 30 s; destruído (60 de vida) volta em 50 s', () => {
  const { round, me } = vexRound();
  assert.equal(g.useAbility(world, round, me, 'q', seeded(1)), true);
  step(round, 4.8);
  assert.ok(g.droneOf(round, me), 'ainda voando aos 4,8 s');
  step(round, 0.3);
  assert.equal(g.droneOf(round, me), null, 'explodiu sozinho aos 5 s');
  assert.equal(me.droneId, null);
  // Cancelar com o mesmo botão.
  me.ab.q = 1; me.ab.qCd = 0;
  g.useAbility(world, round, me, 'q', seeded(1));
  assert.equal(g.recastAbility(world, round, me, 'q'), true);
  assert.equal(g.droneOf(round, me), null);
  assert.ok(me.ab.qCd > 29 && me.ab.qCd <= 30);
  // Destruído: 50 s.
  me.ab.q = 1; me.ab.qCd = 0;
  g.useAbility(world, round, me, 'q', seeded(1));
  const dv = g.droneOf(round, me);
  g.damageDevice(world, round, dv, 59);
  assert.ok(g.droneOf(round, me), 'aguenta 59');
  g.damageDevice(world, round, dv, 1);
  assert.equal(g.droneOf(round, me), null);
  assert.equal(me.ab.qCd, 50);
});

test('Pássaro Inibidor: voa na mira, o segundo toque explode e tranca as habilidades por 15 s no raio', () => {
  const { round, me, foe } = vexRound();
  foe.ab = { q: 1, e: 1, c: 1 };
  assert.equal(g.useAbility(world, round, me, 'e', seeded(1)), true);
  const bird = round.projectiles.find((p) => p.kind === 'bird');
  assert.equal(bird.speed, 7.2);
  step(round, 0.4);
  assert.ok(bird.x > me.x + 2, 'voou para a frente');
  assert.equal(g.recastAbility(world, round, me, 'e'), true);
  assert.equal(round.projectiles.includes(bird), false);
  assert.ok(Math.hypot(foe.x - bird.x, foe.y - bird.y) <= g.VEX.inhibitR);
  assert.ok(Math.abs(foe.silencedUntil - (round.elapsed + 15)) < 0.01);
  assert.equal(g.canUseAbility(round, foe, 'q'), false, 'trancado');
  assert.equal(foe.hp, 100, 'não dá dano');
  assert.ok(round.events.some((e) => e.type === 'inhibit' && e.count === 1));
  assert.ok(round.events.some((e) => e.type === 'fx' && e.fx === 'inhibit' && e.r === g.VEX.inhibitR), 'cúpula verde');
  step(round, 15.1);
  assert.equal(g.canUseAbility(round, foe, 'q'), true, 'destrancou');
});

test('Ursa Menor: 80 de vida, velocidade do jogador, caça o mais perto e arranha 25/s; morre a tiro e ao Trabuco', () => {
  const { round, me, foe } = vexRound();
  foe.x = 26.5; foe.armor = 0; foe.hp = 100; foe.blindUntil = 1e9;
  assert.equal(g.useAbility(world, round, me, 'c', seeded(1)), true);
  const bear = round.devices.find((d) => d.kind === 'bear');
  assert.equal(bear.hp, 80);
  const x0 = bear.x;
  step(round, 0.5);
  const speed = (bear.x - x0) / 0.5;
  assert.ok(Math.abs(speed - g.CONFIG.playerSpeed) < 0.4, 'velocidade ' + speed.toFixed(2));
  step(round, 3);
  assert.ok(foe.hp < 100 && foe.hp > 0, 'arranhou: ' + foe.hp.toFixed(1));
  const hp = foe.hp;
  step(round, 1);
  assert.ok(Math.abs(hp - foe.hp - 25) < 2, '25 por segundo: ' + (hp - foe.hp).toFixed(1));
  assert.ok(round.events.some((e) => e.type === 'claw') || bear.clawAt > 0);
  // Tiro do inimigo acerta a ursa (ela é maior que um agente).
  const shot = g.traceShot(world, round, foe, Math.atan2(bear.y - foe.y, bear.x - foe.x));
  assert.equal(shot.device, bear);
  assert.ok(Math.abs(bear.until - bear.born - 10) < 1e-9, 'fica 10 s');
  g.damageDevice(world, round, bear, 79);
  assert.ok(round.devices.includes(bear));
  g.damageDevice(world, round, bear, 1);
  assert.equal(round.devices.includes(bear), false, 'morreu');
  // Trabuco inimigo também mira na ursa.
  me.ab.c = 1;
  g.useAbility(world, round, me, 'c', seeded(1));
  const bear2 = round.devices.find((d) => d.kind === 'bear');
  foe.x = 44.5; foe.y = 28.5; foe.hp = 1e6; // longe: a ursa vai atrás, o Trabuco fica com ela na mira
  round.devices.push({ id: 999, kind: 'turret', team: foe.team, ownerId: foe.id, x: bear2.x + 4, y: bear2.y, hp: 100, cd: 0, angle: Math.PI, facing: Math.PI, born: -5 });
  bear2.x = bear2.x; // parada (sem inimigo vivo para caçar)
  for (let i = 0; i < 40; i++) g.stepRound(world, round, 0.05, {}, () => 0.1);
  assert.ok(bear2.hp < 80 || !round.devices.includes(bear2), 'o Trabuco acertou a ursa: ' + bear2.hp);
});

test('Ursa Maior: colete de 480, 80% de velocidade e cadência, rastro de fogo 15/s, desliga no botão', () => {
  const { round, me, foe } = vexRound();
  me.ult = 5; me.armor = 50;
  const base = g.speedMul(round, me);
  assert.equal(g.useAbility(world, round, me, 'x', seeded(1)), true);
  assert.equal(me.armor, 530);
  assert.ok(Math.abs(g.speedMul(round, me) - base * 0.8) < 1e-9);
  // Cadência: o intervalo entre tiros fica 1/0,8.
  me.cooldown = 0; me.reload = 0; me.ammo = 10;
  g.tryFire(world, round, me, seeded(1), 0);
  const interval = me.cooldown;
  me.bigBear = null;
  me.cooldown = 0;
  g.tryFire(world, round, me, seeded(1), 0);
  assert.ok(Math.abs(interval - me.cooldown / 0.8) < 1e-9);
  me.bigBear = { armor: 50, born: round.elapsed, last: null };
  // Rastro: andando deixa fogo verde; inimigo em cima leva 15/s.
  for (let i = 0; i < 20; i++) g.stepRound(world, round, 0.05, { move: { x: 0, y: 1 } }, seeded(3));
  const fires = round.zones.filter((z) => z.kind === 'greenfire');
  assert.ok(fires.length >= 2, 'rastro: ' + fires.length);
  foe.x = fires[0].x; foe.y = fires[0].y; foe.armor = 0; foe.hp = 100; foe.blindUntil = 1e9; foe.angle = 0;
  step(round, 1);
  assert.ok(Math.abs(100 - foe.hp - 15) < 1.5, '15/s: ' + (100 - foe.hp).toFixed(1));
  // Dura 8 s sozinha.
  me.bigBear.until = round.elapsed + 0.2;
  step(round, 0.3);
  assert.equal(me.bigBear, null, 'acabou nos 8 s');
  assert.equal(me.armor, 50);
  g.useAbility(world, round, me, 'x', seeded(1)) || (me.ult = 5, g.useAbility(world, round, me, 'x', seeded(1)));
  assert.ok(Math.abs(me.bigBear.until - me.bigBear.born - 8) < 1e-9);
  // Desliga no botão: o colete extra vai embora.
  me.armor = 600;
  assert.equal(g.recastAbility(world, round, me, 'x'), true);
  assert.equal(me.bigBear, null);
  assert.equal(me.armor, 50);
  assert.ok(Math.abs(g.speedMul(round, me) - base) < 1e-9);
});

test('Ursa Menor: some sozinha depois de 10 s', () => {
  const { round, me, foe } = vexRound();
  foe.x = 44.5; foe.y = 28.5; foe.hp = 1e6;
  assert.equal(g.useAbility(world, round, me, 'c', seeded(1)), true);
  const bear = round.devices.find((d) => d.kind === 'bear');
  step(round, 9.5);
  assert.ok(round.devices.includes(bear), 'ainda em campo aos 9,5 s');
  step(round, 0.7);
  assert.equal(round.devices.includes(bear), false, 'sumiu aos 10 s');
});

test('bots atiram na Ursa Menor inimiga até ela morrer: colada vem antes do inimigo à vista, mesmo pelas costas', () => {
  const { round, me, foe } = vexRound();
  // Um bot inimigo de verdade no lugar do alvo parado, de costas para a ursa, com fuzil.
  const bot = round.agents.find((a) => a.team === foe.team && a !== foe && a.bot);
  foe.alive = false;
  Object.assign(bot, { alive: true, x: foe.x, y: foe.y, weapon: 'tempest', ammo: 30, reserve: 300, hp: 1e6, armor: 0, angle: 0 });
  bot.bot.think = 0;
  bot.bot.path = null;
  const foeX = foe.x;
  const foeY = foe.y;
  g.useAbility(world, round, me, 'c', seeded(1));
  const bear = round.devices.find((d) => d.kind === 'bear');
  bear.x = foeX - 3; bear.y = foeY; // atrás do bot, a 3 m
  // O Vex à vista, na frente do bot: mesmo assim a ursa colada vem primeiro.
  me.x = foeX + 7; me.y = foeY; me.hp = 1e6;
  let alive = 0;
  for (let t = 0; t < 9.5 && round.devices.includes(bear); t += 0.05) {
    g.stepRound(world, round, 0.05, {}, seeded(7));
    alive += 0.05;
  }
  assert.equal(round.devices.includes(bear), false, 'a ursa morreu a tiro antes dos 10 s (durou ' + alive.toFixed(1) + ' s)');
});

test('Ursa Menor colada na parede: nasce no chão livre, empurra o Vex e não fica presa', () => {
  const { round, me, foe } = vexRound();
  // Vex encostado numa parede, olhando para ela.
  let found = false;
  for (let y = 3; y < 29 && !found; y++) {
    for (let x = 3; x < 45 && !found; x++) {
      if (g.isSolidTile(world, x, y) || !g.isSolidTile(world, x + 1, y)) continue;
      me.x = x + 0.68; me.y = y + 0.5; me.angle = 0;
      if (!g.collides(world, me.x, me.y, g.CONFIG.agentRadius)) found = true;
    }
  }
  assert.ok(found);
  assert.equal(g.useAbility(world, round, me, 'c', seeded(1)), true);
  const bear = round.devices.find((d) => d.kind === 'bear');
  assert.equal(g.collides(world, bear.x, bear.y, 0.45), false, 'nasce fora da parede');
  assert.ok(Math.hypot(me.x - bear.x, me.y - bear.y) >= 0.45 + g.CONFIG.agentRadius - 0.05, 'empurrou o Vex');
  foe.x = me.x - 6; foe.y = me.y;
  if (g.isSolidTile(world, Math.floor(foe.x), Math.floor(foe.y))) { foe.x = me.x; foe.y = me.y + 4; }
  const b0 = { x: bear.x, y: bear.y };
  step(round, 1);
  assert.ok(Math.hypot(bear.x - b0.x, bear.y - b0.y) > 0.5, 'andou atrás do inimigo');
});
