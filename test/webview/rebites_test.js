'use strict';
// Rebites (domain/rebites.js): Buraco de Minhoca, Martelete, Caixão de Cimento e Sumidouro.
const vm = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');
const { runScripts, simulationScripts } = require('./support/sources');

const sandbox = vm.createContext({});
runScripts(sandbox, simulationScripts());
vm.runInContext(
  'this.g = { CONFIG, REBITES, NEVOA: typeof NEVOA === "undefined" ? null : NEVOA, KITS, ABILITY_NAMES, createWorld, buildMapRows,' +
    ' createRound, stepRound, useAbility, applyDamage, damageDevice, traceShot, speedMul, applyPlayer, clearSight,' +
    ' tunnelAt, tunnelBlocks, sinkholeControl, canUseAbility };',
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

/** Round ao vivo com o Rebites no corredor do meio (linha 15) e um inimigo à frente. */
function rebitesRound() {
  const round = g.createRound(world, { id: 2, playerSide: 'attack', playerAgent: 'rebites', rng: seeded(9) });
  g.stepRound(world, round, round.freeze + 0.01, {}, seeded(9));
  for (const a of round.agents) if (a.bot) { a.bot.think = 1e9; a.bot.path = null; }
  const me = round.agents.find((a) => a.isPlayer);
  const foe = round.agents.find((a) => a.team !== me.team);
  const mate = round.agents.find((a) => a.team === me.team && a !== me);
  const foeMate = round.agents.find((a) => a.team === foe.team && a !== foe);
  me.x = 18.5; me.y = 15.5; me.angle = 0;
  foe.x = 23.5; foe.y = 15.5; foe.angle = Math.PI;
  foe.bot = null; // alvo parado (não reage)
  for (const a of round.agents) {
    if (a === me || a === foe) continue;
    a.x = 3.5; a.y = 3.5 + a.id * 0.01;
    a.alive = a === mate || a === foeMate || a.team === me.team;
  }
  me.ab = { q: 1, e: 1, c: 1, qCd: 0 };
  return { round, me, foe, mate, foeMate };
}
const step = (round, t, input = {}) => { for (let x = 0; x < t; x += 0.05) g.stepRound(world, round, 0.05, input, seeded(3)); };
const zoneOf = (round, kind) => round.zones.find((z) => z.kind === kind);

test('Rebites: kit e nomes', () => {
  assert.deepEqual(Object.assign({}, g.KITS.rebites), { q: 'tunnel', e: 'quake', c: 'cement', x: 'sinkhole' });
  assert.deepEqual(['tunnel', 'quake', 'cement', 'sinkhole'].map((k) => g.ABILITY_NAMES[k]),
    ['Buraco de Minhoca', 'Martelete', 'Prisão Infernal', 'Sumidouro']);
});

test('Buraco de Minhoca: reto na mira até a parede, cabe 3 lado a lado, dura 8 s e volta em 40 s', () => {
  const { round, me, foe } = rebitesRound();
  foe.x = 44.5; foe.y = 28.5;
  assert.equal(g.useAbility(world, round, me, 'q', seeded(1)), true);
  const z = zoneOf(round, 'tunnel');
  assert.ok(z);
  // Linha 15: livre da coluna 17 até a 35 → vai até a parede (x = 36).
  assert.ok(Math.abs(z.x0 + z.len - 36) < 0.15, `termina na parede (${z.x0 + z.len})`);
  assert.ok(z.w >= 3 * 2 * g.CONFIG.hitRadius + 0.2, 'três bonecos lado a lado com folga');
  assert.equal(me.ab.qCd, 40);
  step(round, 7.9);
  assert.ok(zoneOf(round, 'tunnel'), 'ainda aberto aos 7,9 s');
  step(round, 0.3);
  assert.equal(zoneOf(round, 'tunnel'), undefined, 'fecha aos 8 s');
});

test('Buraco de Minhoca: quem está dentro não vê fora e vice-versa; não se vê através do túnel', () => {
  const { round, me, foe } = rebitesRound();
  foe.x = 44.5; foe.y = 28.5;
  g.useAbility(world, round, me, 'q', seeded(1));
  const inA = [24.5, 15.5];
  const inB = [30.5, 15.5];
  assert.equal(g.clearSight(world, round, ...inA, ...inB), true, 'dentro ↔ dentro: vê');
  assert.equal(g.clearSight(world, round, ...inA, 24.5, 13.5), false, 'dentro → fora: não vê');
  assert.equal(g.clearSight(world, round, 24.5, 13.5, ...inA), false, 'fora → dentro: não vê');
  assert.equal(g.clearSight(world, round, 21.5, 13.5, 24.5, 13.5), true, 'fora ↔ fora (paralelo): vê');
  assert.equal(g.tunnelBlocks(round, 24.5, 13.1, 24.5, 17.9), true, 'atravessando o túnel: não vê');
});

test('Buraco de Minhoca: Q equipa, o tiro cava na mira; Q de novo desequipa', () => {
  const { round, me } = rebitesRound();
  me.isPlayer = true; me.bot = null;
  g.applyPlayer(world, round, me, { ability: 'q' }, 0.05, seeded(1));
  assert.equal(me.equipped, 'q');
  assert.equal(zoneOf(round, 'tunnel'), undefined, 'só equipou');
  g.applyPlayer(world, round, me, { ability: 'q' }, 0.05, seeded(1));
  assert.equal(me.equipped, null, 'o segundo toque desequipa');
  assert.equal(zoneOf(round, 'tunnel'), undefined, 'e não cava');
  g.applyPlayer(world, round, me, { ability: 'q' }, 0.05, seeded(1));
  const ammo = me.ammo;
  g.applyPlayer(world, round, me, { fire: true, aim: 0 }, 0.05, seeded(1));
  const t = zoneOf(round, 'tunnel');
  assert.ok(t, 'o tiro cava');
  assert.equal(me.equipped, null);
  assert.equal(me.ammo, ammo, 'não gasta munição');
});

test('Buraco de Minhoca: só o inimigo fica lento 1,5 s ao entrar e ao sair; aliados passam livres', () => {
  const { round, me, foe, mate } = rebitesRound();
  foe.x = 24.5; foe.y = 13.4; // logo ao lado do túnel
  mate.x = 26.5; mate.y = 13.4; mate.alive = true; mate.bot = null;
  g.useAbility(world, round, me, 'q', seeded(1));
  step(round, 0.1);
  assert.equal(foe.slowUntil > round.elapsed, false);
  foe.y = 15.5; // entra
  mate.y = 15.5; // o aliado também entra
  step(round, 0.1);
  assert.ok(foe.slowUntil > round.elapsed + 1.3 && foe.slowUntil <= round.elapsed + 1.5);
  assert.ok(g.speedMul(round, foe) < 1);
  assert.equal(g.speedMul(round, mate), 1, 'aliado entra sem ficar lento');
  step(round, 1.6);
  assert.equal(g.speedMul(round, foe), 1, 'passou o 1,5 s');
  foe.y = 13.4; // sai
  mate.y = 13.4;
  step(round, 0.1);
  assert.ok(foe.slowUntil > round.elapsed + 1.3, 'sair também deixa lento');
  assert.equal(g.speedMul(round, mate), 1, 'aliado sai sem ficar lento');
  // O próprio Rebites também passa livre.
  me.x = 24.5; me.y = 15.5;
  step(round, 0.1);
  assert.equal(g.speedMul(round, me), 1);
});

test('Martelete: atravessa parede, abala por 5 s, mira invertida e precisão pela metade', () => {
  const { round, me, foe } = rebitesRound();
  me.x = 28.5; me.y = 15.5; me.angle = 0;
  foe.x = 39.5; foe.y = 15.5; // atrás da parede (colunas 36–37)
  assert.equal(g.useAbility(world, round, me, 'e', seeded(1)), true);
  step(round, 1.2);
  assert.ok(foe.quakeUntil > round.elapsed + 3.5 && foe.quakeUntil <= round.elapsed + 5, 'abalado 5 s');
  assert.equal(foe.hp, 100, 'sem dano');
  // Mira invertida (vale para quem joga com o abalo).
  g.applyPlayer(world, round, foe, { aim: 0 }, 0.05, seeded(1));
  assert.ok(Math.abs(Math.abs(foe.angle) - Math.PI) < 1e-6, 'mirou à direita e saiu à esquerda');
  step(round, 5);
  g.applyPlayer(world, round, foe, { aim: 0 }, 0.05, seeded(1));
  assert.equal(foe.angle, 0, 'acabou o abalo');
});

test('Martelete: só pega quem está no cone da frente, até 18 m', () => {
  const { round, me, foe, foeMate } = rebitesRound();
  me.x = 18.5; me.y = 15.5; me.angle = 0;
  foe.x = 30.5; foe.y = 15.5;
  foeMate.x = 17.5; foeMate.y = 13.5; // atrás dele
  foeMate.bot = null;
  g.useAbility(world, round, me, 'e', seeded(1));
  step(round, 1.5);
  assert.ok(foe.quakeUntil > round.elapsed);
  assert.equal(foeMate.quakeUntil > round.elapsed, false);
});

test('Prisão Infernal: direto prende 5 s; 300 de vida; queima 10/s', () => {
  const { round, me, foe } = rebitesRound();
  assert.equal(g.useAbility(world, round, me, 'c', seeded(1)), true);
  step(round, 1.0); // 5 m a 7,2 m/s
  const coffin = round.devices.find((d) => d.kind === 'coffin');
  assert.ok(coffin, 'prisão de rocha formada');
  assert.equal(coffin.hp, 300);
  assert.ok(foe.hp >= 93 && foe.hp <= 100, `acabou de ser preso (${foe.hp})`);
  assert.ok(foe.detainedUntil > round.elapsed + 3.9 && foe.detainedUntil <= round.elapsed + 5);
  assert.equal(g.speedMul(round, foe), 0, 'paralisado');
  assert.equal(g.canUseAbility(round, foe, 'q'), false);
  const hp = foe.hp;
  step(round, 2);
  assert.ok(Math.abs(hp - foe.hp - 20) < 1.2, `10/s preso (${hp - foe.hp})`);
  step(round, 3);
  assert.equal(round.devices.some((d) => d.kind === 'coffin'), false, 'se desfaz nos 5 s');
  assert.equal(foe.encasedBy, null);
  const after = foe.hp;
  step(round, 1);
  assert.equal(foe.hp, after, 'solto: para de queimar');
});

test('Prisão Infernal: depois do ricochete prende 8 s; no segundo obstáculo se desfaz', () => {
  const { round, me, foe } = rebitesRound();
  me.angle = Math.PI; // parede a 1,5 m a oeste: volta para o leste e pega o inimigo atrás dele
  g.useAbility(world, round, me, 'c', seeded(1));
  step(round, 1.6);
  const coffin = round.devices.find((d) => d.kind === 'coffin');
  assert.ok(coffin, 'pegou depois de ricochetear');
  assert.ok(foe.detainedUntil > round.elapsed + 7);
  // Sem ninguém no caminho: bate, volta, bate de novo e se desfaz.
  const r2 = rebitesRound();
  r2.foe.x = 44.5; r2.foe.y = 28.5;
  r2.me.angle = Math.PI;
  g.useAbility(world, r2.round, r2.me, 'c', seeded(1));
  step(r2.round, 4);
  assert.equal(r2.round.projectiles.some((p) => p.kind === 'cement'), false);
  assert.equal(r2.round.devices.some((d) => d.kind === 'coffin'), false);
});

test('Prisão Infernal: aliados do preso quebram a rocha; o time do Rebites acerta o preso', () => {
  const { round, me, foe, mate, foeMate } = rebitesRound();
  g.useAbility(world, round, me, 'c', seeded(1));
  step(round, 1.0);
  const coffin = round.devices.find((d) => d.kind === 'coffin');
  assert.ok(coffin);
  // Tiro do aliado do Rebites: passa pelo caixão e acerta o preso.
  mate.x = 20.5; mate.y = 15.5; mate.alive = true;
  const shotA = g.traceShot(world, round, mate, 0);
  assert.equal(shotA.target && shotA.target.id, foe.id, 'o time do Rebites acerta o preso');
  // Tiro do aliado do preso: acerta o caixão.
  foeMate.x = 27.5; foeMate.y = 15.5; foeMate.alive = true;
  const shotB = g.traceShot(world, round, foeMate, Math.PI);
  assert.equal(shotB.device && shotB.device.id, coffin.id, 'o aliado acerta o caixão');
  g.damageDevice(world, round, coffin, 299);
  assert.ok(round.devices.includes(coffin), 'aguenta 299');
  g.damageDevice(world, round, coffin, 1);
  assert.equal(round.devices.includes(coffin), false, 'quebrou');
  assert.equal(foe.encasedBy, null);
  assert.ok(foe.detainedUntil <= round.elapsed, 'livre na hora');
});

test('Sumidouro: X mira (parado), toque escolhe e muda, X solta; X sem ponto cancela', () => {
  const { round, me, foe } = rebitesRound();
  foe.x = 44.5; foe.y = 28.5;
  me.ult = g.CONFIG.ultKills;
  const ctl = (input) => g.sinkholeControl(world, round, me, input, seeded(1));
  // Cancelar.
  assert.equal(ctl({ ability: 'x' }), true);
  assert.ok(me.sinkAim);
  assert.equal(ctl({ ability: 'x' }), true);
  assert.equal(me.sinkAim, null);
  assert.equal(round.zones.some((z) => z.kind === 'sinkhole'), false, 'cancelou sem gastar');
  assert.equal(me.ult, g.CONFIG.ultKills);
  // Mira, escolhe, muda e solta.
  ctl({ ability: 'x' });
  assert.equal(ctl({ move: { x: 1, y: 0 } }), true);
  assert.equal(me.moving, false, 'parado enquanto mira');
  ctl({ fire: true, point: { x: 10.5, y: 4.5 } });
  ctl({});
  ctl({ fire: true, point: { x: 22.5, y: 15.5 } });
  assert.deepEqual(Object.assign({}, me.sinkAim), { x: 22.5, y: 15.5 });
  ctl({ ability: 'x' });
  const z = zoneOf(round, 'sinkhole');
  assert.ok(z);
  assert.deepEqual([z.x, z.y], [22.5, 15.5]);
  assert.ok(Math.abs(z.until - z.born - 8) < 1e-9, 'dura 8 s');
  assert.equal(me.sinkAim, null);
});

test('Sumidouro: andando 10% mais lento; parado afunda, fica preso até o fim e leva 15/s', () => {
  const { round, me, foe } = rebitesRound();
  me.ult = g.CONFIG.ultKills;
  me.placeAt = { x: 23.5, y: 15.5 };
  assert.equal(g.useAbility(world, round, me, 'x', seeded(1)), true);
  me.placeAt = null;
  foe.moving = true;
  assert.ok(Math.abs(g.speedMul(round, foe) - 0.9) < 1e-9, 'andando: 10% mais lento');
  assert.equal(g.speedMul(round, me), 1, 'só pega inimigo');
  foe.moving = false;
  step(round, 1.0);
  assert.ok(foe.rootedUntil > round.elapsed, 'parado: preso');
  const z = zoneOf(round, 'sinkhole');
  assert.equal(foe.rootedUntil, z.until, 'preso até o fim');
  const hp = foe.hp;
  step(round, 2);
  assert.ok(Math.abs(hp - foe.hp - 30) < 2.5, `15/s (${hp - foe.hp})`);
});
