'use strict';
// Mapa Praia (domain/maps.js + domain/ferries.js): água, balsas e pontes.
const vm = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');
const { runScripts, simulationScripts } = require('./support/sources');

const sandbox = vm.createContext({});
runScripts(sandbox, simulationScripts());
vm.runInContext(
  'this.g = { CONFIG, MAPS, createWorld, createRound, stepRound, ferryRect, ferryAt, ferryDocked, isWaterTile, isDeepWater,' +
    ' moveAgent, collides, lineOfSight, findPath, updateFerries, siteAt, placeDrop };',
  sandbox,
);
const g = sandbox.g;
const world = g.createWorld(g.MAPS.praia.rows(), g.MAPS.praia);

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

test('Praia: rio no meio, riacho com 3 pontes, 3 balsas e os dois bombs', () => {
  assert.deepEqual(Array.from(world.siteNames), ['A', 'B']);
  assert.equal(world.ferries.length, 3);
  assert.equal(g.isWaterTile(world, 24, 6), true, 'rio');
  assert.equal(g.isWaterTile(world, 10, 22), true, 'riacho');
  // Pontes: só três passagens pelo riacho.
  const crossings = [];
  for (let x = 0; x < world.width; x++) if (world.rows[22][x] === '=') crossings.push(x);
  assert.deepEqual(crossings, [3, 4, 5, 22, 23, 24, 25, 42, 43, 44]);
  // A defesa nasce no píer, no meio do rio.
  for (const t of world.spawns.defense) assert.ok(t.x >= 21 && t.x <= 26 && t.y <= 2);
});

test('água: não bloqueia tiro nem visão, mas ninguém anda nela fora da balsa', () => {
  // Do porto oeste ao porto leste, por cima da água.
  assert.equal(g.lineOfSight(world, 16, 12.5, 32, 12.5), true);
  world.ferryT = 0; // balsa do píer encostada no píer (y 4 a 7)
  assert.equal(g.collides(world, 24, 5.5, g.CONFIG.agentRadius), false, 'em cima da balsa');
  assert.equal(g.collides(world, 24, 8.5, g.CONFIG.agentRadius), true, 'no rio, logo depois da balsa');
  assert.equal(g.collides(world, 18.5, 6.5, g.CONFIG.agentRadius), true, 'no meio do rio, sem balsa');
  assert.equal(g.collides(world, 10.5, 22.5, g.CONFIG.agentRadius), true, 'no riacho');
  assert.equal(g.collides(world, 4.5, 22.5, g.CONFIG.agentRadius), false, 'na ponte');
  // Pedras nas margens: bloqueiam a visão entre o bomb e o rio.
  assert.equal(g.lineOfSight(world, 12.5, 5.5, 18.5, 5.5), false);
});

test('balsa: para 2 s na doca, atravessa em 3 s e volta; leva quem está em cima', () => {
  const f = world.ferries[0];
  assert.equal(g.ferryDocked(f, 1), 0, 'parada no píer');
  assert.equal(g.ferryDocked(f, 3.5), null, 'atravessando');
  assert.equal(g.ferryDocked(f, 6), 1, 'parada no flutuante');
  assert.equal(g.ferryDocked(f, 9), null, 'voltando');
  assert.equal(g.ferryDocked(f, 10.5), 0, 'de volta');
  const round = g.createRound(world, { id: 1, playerSide: 'defense', rng: seeded(2) });
  world.ferryT = 0;
  const me = round.agents.find((a) => a.isPlayer);
  me.x = 24; me.y = 5.5;
  const drop = g.placeDrop(round, { weapon: 'deadeye', ammo: 5, reserve: 10 }, 23.2, 6.2, me.id);
  const r0 = g.ferryRect(f, 0);
  for (let t = 0; t < 5; t += 0.05) g.updateFerries(world, round, 0.05);
  const r1 = g.ferryRect(f, world.ferryT);
  assert.ok(Math.abs(r1.y - r0.y - 3) < 1e-6, 'andou 3 m');
  assert.ok(Math.abs(me.y - 8.5) < 1e-6, 'o agente foi junto: ' + me.y);
  assert.ok(Math.abs(drop.y - 9.2) < 1e-6, 'a arma no chão também');
  // Desce no flutuante com a balsa encostada.
  g.moveAgent(world, me, 0, 2.5);
  assert.ok(me.y > 10, 'desceu no flutuante: ' + me.y);
});

test('bots da defesa usam as balsas e chegam aos bombs; o ataque passa pelas pontes', () => {
  const round = g.createRound(world, { id: 3, playerSide: 'attack', rng: seeded(5), freeze: 40 });
  const me = round.agents.find((a) => a.isPlayer);
  me.alive = false;
  const rng = seeded(9);
  let rode = 0;
  for (let t = 0; t < 39; t += 0.05) {
    g.stepRound(world, round, 0.05, {}, rng);
    for (const a of round.agents) if (a.alive && g.ferryAt(world, a.x, a.y)) rode++;
  }
  assert.ok(rode > 0, 'alguém andou de balsa');
  const def = round.agents.filter((a) => a.team === 'defense' && a.alive);
  for (const a of def) {
    assert.equal(g.isWaterTile(world, Math.floor(a.x), Math.floor(a.y)) && !g.ferryAt(world, a.x, a.y), false, 'ninguém na água');
  }
  // Na fase de compra a defesa já chegou aos dois bombs.
  assert.ok(def.some((a) => g.siteAt(world, a.x, a.y) === 'A' || a.x > 33), 'alguém no A');
  assert.ok(def.some((a) => g.siteAt(world, a.x, a.y) === 'B' || a.x < 14), 'alguém no B');
  // O ataque chega a cada bomb, e todo caminho cruza o riacho por uma ponte.
  const s = world.spawns.attack[0];
  for (const site of ['A', 'B']) {
    const t = world.sites[site][0];
    const path = g.findPath(world, s.x, s.y, t.x, t.y);
    assert.ok(path && path.length);
    for (const p of path) assert.equal(g.isDeepWater(world, Math.floor(p.x), Math.floor(p.y)), false);
  }
});
