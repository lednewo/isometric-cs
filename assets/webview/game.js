'use strict';

// ════════════════════════════════════════════════════════════════════
// Isometric CS — simulação do round + cena Three.js.
//
// Divisão de responsabilidades (ver docs/guia-flutter-threejs-webview.md):
// - Este arquivo é dono de TUDO que acontece dentro de um round: movimento,
//   tiro, bots, vida, bomba, cronômetros e o HUD do round.
// - O Flutter é dono da partida: placar, troca de lados, prorrogação, menus.
// - A parte de simulação (até "Cena") não toca em THREE nem em document para
//   poder ser testada com `node --test` (test/webview/game_test.js).
// ════════════════════════════════════════════════════════════════════

const CONFIG = Object.freeze({
  // Fase de compra antes de cada round (parado no spawn, loja aberta).
  freezeTime: 15,
  firstFreezeTime: 20,
  roundTime: 100,
  bombTime: 40,
  plantTime: 3,
  defuseTime: 5,
  // Raio da explosão: 10% maior que os 7,5 m do efeito antigo. Mata qualquer
  // agente dentro dele, das duas equipes, mesmo atrás de parede.
  bombRadius: 8.25,
  defuseRange: 1.3,
  pickupRange: 0.8,
  // Com o jogador no ataque, os bots esperam este tempo antes de buscar a
  // bomba no começo do round (dá a chance de o jogador pegar).
  bombGrabDelay: 4,
  // Quem soltou a bomba não pega de volta logo em seguida.
  bombDropBlock: 1.5,
  agentRadius: 0.32,
  hitRadius: 0.42,
  playerSpeed: 3.4,
  botSpeed: 3.1,
  hp: 100,
  viewRange: 16,
  botFov: 1.9,
  botReaction: 0.45,
  botTurnRate: 7,
  botSpread: 0.075,
  playerSpread: 0, // o desvio da arma (WEAPONS.spread) soma em cima
  moveSpreadBonus: 0.05,
  aimAssist: 0.16,
  intelTtl: 8,
  // Pontos de combate (placar de abates).
  killScore: 100,
  assistScore: 25,
  deathScore: -20,
  // Economia (créditos de cada jogador; somam de um round para o outro).
  startCredits: 1000,
  winCredits: 1200,
  lossCredits: 800,
  killCredits: 200,
  assistCredits: 50,
  // Rounds por metade (igual a MatchProgress.roundsPerHalf no Flutter). Na
  // troca de lado a economia recomeça; no desempate (depois do 6x6, round
  // 13 em diante) o dinheiro é infinito.
  halfRounds: 6,
});

const TEAMS = ['attack', 'defense'];
// Os 5 agentes: cada equipe tem um de cada (o jogador escolhe o dele).
const AGENT_KINDS = ['faisca', 'arpao', 'aurora', 'nevoa', 'ferrolho'];
// Nomes por esquadrão (o do jogador e o adversário), não por lado: assim cada
// bot é o mesmo a partida inteira, mesmo depois da troca de lados.
const SQUAD_NAMES = {
  ally: ['Raposa', 'Lobo', 'Corvo', 'Tigre', 'Falcão'],
  enemy: ['Urso', 'Cobra', 'Gavião', 'Pantera', 'Touro'],
};
const AGENT_NAMES = { faisca: 'Faísca', arpao: 'Arpão', aurora: 'Aurora', nevoa: 'Névoa', ferrolho: 'Ferrolho' };

// ── Arsenal (loja) ─────────────────────────────────────────────────
// Números da página do arsenal; o balanceamento fino vem depois.
// interval = 1 / cadência; pellets > 1 = escopeta (dano por bago).
const WEAPONS = Object.freeze({
  // Sparrow e Wasp trocaram os status: a Wasp é mais cara, então é a mais forte.
  sparrow: { name: 'Sparrow', cat: 'pistol', price: 0, damage: 18, interval: 0.111, range: 8, mag: 15, reload: 1.5, spread: 0.06, tier: 0 },
  wasp: { name: 'Wasp', cat: 'pistol', price: 450, damage: 26, interval: 0.25, range: 10, mag: 12, reload: 1.5, spread: 0.03, tier: 1 },
  deadeye: { name: 'Deadeye', cat: 'pistol', price: 800, damage: 55, interval: 0.625, range: 16, mag: 6, reload: 2, spread: 0.02, tier: 2 },
  rattler: { name: 'Rattler', cat: 'smg', price: 950, damage: 22, interval: 0.083, range: 9, mag: 20, reload: 2, spread: 0.05, tier: 3 },
  hurricane: { name: 'Hurricane', cat: 'smg', price: 1600, damage: 25, interval: 0.077, range: 12, mag: 30, reload: 2.2, spread: 0.04, tier: 4 },
  warden: { name: 'Warden', cat: 'rifle', price: 2200, damage: 40, interval: 0.222, range: 20, mag: 20, reload: 2.2, spread: 0.02, tier: 5 },
  tempest: { name: 'Tempest', cat: 'rifle', price: 2900, damage: 36, interval: 0.111, range: 18, mag: 25, reload: 2.4, spread: 0.035, tier: 6 },
  mule: { name: 'Mule', cat: 'shotgun', price: 900, damage: 9, pellets: 12, interval: 0.91, range: 5, mag: 5, reload: 2.5, spread: 0.22, tier: 2 },
  thunder: { name: 'Thunder', cat: 'shotgun', price: 1850, damage: 7, pellets: 10, interval: 0.333, range: 6, mag: 7, reload: 2.5, spread: 0.2, tier: 4 },
  falcon: { name: 'Falcon', cat: 'sniper', price: 1100, damage: 50, interval: 1, range: 30, mag: 5, reload: 2.5, spread: 0.008, tier: 3 },
  leviathan: { name: 'Leviathan', cat: 'sniper', price: 4700, damage: 150, interval: 1.67, range: 60, mag: 5, reload: 3, spread: 0.005, tier: 6 },
});
// Coletes: absorvem o dano antes da vida.
const ARMORS = Object.freeze({
  lightarmor: { price: 500, value: 50 },
  heavyarmor: { price: 1000, value: 100 },
});
const DEFAULT_WEAPON = 'sparrow';
const weaponOf = (a) => WEAPONS[a.weapon] || WEAPONS[DEFAULT_WEAPON];

// ── Mapa ───────────────────────────────────────────────────────────
// Uma grade de tiles é a única fonte da verdade: gera a malha, a colisão,
// o A* e a linha de visão. '#' parede, 'x' caixa (bloqueia), '.' chão,
// 'A'/'B' bomb sites, 'T' spawn do ataque, 'C' spawn da defesa.
const MAP_W = 48;
const MAP_H = 32;

const DEFENSE_HOLDS = Object.freeze({
  A: [{ x: 5, y: 10 }, { x: 12, y: 7 }],
  B: [{ x: 36, y: 10 }, { x: 43, y: 9 }],
  mid: [{ x: 18, y: 9 }],
});

function buildMapRows() {
  const g = Array.from({ length: MAP_H }, () => Array(MAP_W).fill('#'));
  const rect = (x, y, w, h, c = '.') => {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) g[yy][xx] = c;
  };
  // Spawn da defesa + corredor que liga A ↔ spawn ↔ B.
  rect(20, 2, 8, 4);
  rect(21, 2, 6, 2, 'C');
  rect(13, 3, 22, 2);
  // Bomb site A (noroeste) e B (nordeste).
  rect(3, 3, 11, 9);
  rect(4, 4, 8, 6, 'A');
  rect(34, 3, 11, 9);
  rect(36, 4, 8, 6, 'B');
  // Spawn do ataque (sul).
  rect(20, 25, 8, 5);
  rect(21, 27, 6, 2, 'T');
  // "Long" do A: sai do spawn para oeste e sobe até o site.
  rect(4, 27, 17, 2);
  rect(4, 11, 3, 18);
  // Meio: corredor, praça e janela para o spawn da defesa.
  rect(22, 16, 4, 10);
  rect(17, 12, 14, 5);
  rect(18, 5, 2, 7);
  // "Short" do A: da praça até a lateral leste do site.
  rect(14, 13, 4, 2);
  rect(14, 10, 2, 5);
  // Túneis do B: do spawn para leste, sobem, sala e entrada do site.
  rect(27, 27, 16, 2);
  rect(40, 18, 3, 11);
  rect(35, 17, 9, 5);
  rect(38, 11, 3, 7);
  // Meio → túneis do B.
  rect(30, 15, 6, 3);
  // Caixas de cobertura.
  [[7, 6], [8, 6], [7, 7], [5, 4], [11, 9], [38, 6], [39, 6], [42, 8], [42, 9],
   [20, 14], [27, 13], [5, 22], [37, 19]].forEach(([x, y]) => { g[y][x] = 'x'; });
  return g.map((row) => row.join(''));
}

// Campo de força da fase de compra: fecha as saídas do lado da defesa para o
// meio (long do A, short do A, janela do meio e acesso ao B). Na fase de
// compra a defesa já anda até os sites; o ataque espera no spawn.
const DEFENSE_BARRIER = Object.freeze([
  { x1: 4, x2: 6, y: 12 },
  { x1: 14, x2: 15, y: 12 },
  { x1: 18, x2: 19, y: 11 },
  { x1: 38, x2: 40, y: 12 },
]);

function createWorld(rows) {
  const height = rows.length;
  const width = rows[0].length;
  const solid = new Uint8Array(width * height);
  const sites = { A: [], B: [] };
  const spawns = { attack: [], defense: [] };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const c = rows[y][x];
      if (c === '#' || c === 'x') solid[y * width + x] = 1;
      if (c === 'A' || c === 'B') sites[c].push({ x, y });
      if (c === 'T') spawns.attack.push({ x, y });
      if (c === 'C') spawns.defense.push({ x, y });
    }
  }
  const barrier = new Uint8Array(width * height);
  for (const seg of DEFENSE_BARRIER) {
    for (let x = seg.x1; x <= seg.x2; x++) barrier[seg.y * width + x] = 1;
  }
  // barrierOn: o campo de força bloqueia o movimento (só na fase de compra).
  return { rows, width, height, solid, sites, spawns, barrier, barrierOn: false };
}

function isBarrierTile(world, tx, ty) {
  if (!world.barrierOn || !world.barrier) return false;
  if (tx < 0 || ty < 0 || tx >= world.width || ty >= world.height) return false;
  return world.barrier[ty * world.width + tx] === 1;
}

function isSolidTile(world, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= world.width || ty >= world.height) return true;
  return world.solid[ty * world.width + tx] === 1;
}

function siteAt(world, x, y) {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= world.width || ty >= world.height) return null;
  const c = world.rows[ty][tx];
  return c === 'A' || c === 'B' ? c : null;
}

// ── Geometria ──────────────────────────────────────────────────────
function collides(world, x, y, r) {
  const minX = Math.floor(x - r);
  const maxX = Math.floor(x + r);
  const minY = Math.floor(y - r);
  const maxY = Math.floor(y + r);
  for (let ty = minY; ty <= maxY; ty++) {
    for (let tx = minX; tx <= maxX; tx++) {
      if (!isSolidTile(world, tx, ty) && !isBarrierTile(world, tx, ty)) continue;
      const nx = Math.max(tx, Math.min(x, tx + 1));
      const ny = Math.max(ty, Math.min(y, ty + 1));
      if ((x - nx) ** 2 + (y - ny) ** 2 < r * r) return true;
    }
  }
  return false;
}

function moveAgent(world, a, dx, dy) {
  const r = CONFIG.agentRadius;
  const nx = a.x + dx;
  const ny = a.y + dy;
  if (!collides(world, nx, a.y, r)) a.x = nx;
  if (!collides(world, a.x, ny, r)) a.y = ny;
  // Bateu no campo de força? Guarda o ponto de contato para o efeito visual.
  if (world.barrierOn && (a.x !== nx || a.y !== ny)) {
    const tx = Math.floor(nx);
    const ty = Math.floor(ny + Math.sign(dy) * r);
    for (const y of [ty, Math.floor(ny)]) {
      if (isBarrierTile(world, tx, y)) {
        a.barrierHit = { x: nx, y: dy > 0 ? y : y + 1 };
        break;
      }
    }
  }
}

/** Distância até a primeira parede na direção (dx, dy) normalizada (DDA). */
function raycastWall(world, x0, y0, dx, dy, maxDist) {
  let tx = Math.floor(x0);
  let ty = Math.floor(y0);
  if (isSolidTile(world, tx, ty)) return 0;
  const stepX = dx > 0 ? 1 : -1;
  const stepY = dy > 0 ? 1 : -1;
  const tDeltaX = dx !== 0 ? Math.abs(1 / dx) : Infinity;
  const tDeltaY = dy !== 0 ? Math.abs(1 / dy) : Infinity;
  let tMaxX = dx > 0 ? (tx + 1 - x0) / dx : dx < 0 ? (x0 - tx) / -dx : Infinity;
  let tMaxY = dy > 0 ? (ty + 1 - y0) / dy : dy < 0 ? (y0 - ty) / -dy : Infinity;
  for (;;) {
    let t;
    if (tMaxX < tMaxY) { t = tMaxX; tMaxX += tDeltaX; tx += stepX; } else { t = tMaxY; tMaxY += tDeltaY; ty += stepY; }
    if (t >= maxDist) return maxDist;
    if (isSolidTile(world, tx, ty)) return t;
  }
}

function lineOfSight(world, x0, y0, x1, y1) {
  const d = Math.hypot(x1 - x0, y1 - y0);
  if (d < 1e-6) return true;
  return raycastWall(world, x0, y0, (x1 - x0) / d, (y1 - y0) / d, d) >= d;
}

function angleDiff(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function rotateToward(from, to, maxStep) {
  const d = angleDiff(from, to);
  if (Math.abs(d) <= maxStep) return to;
  return from + Math.sign(d) * maxStep;
}

// ── A* em grade (8 direções, sem cortar quina) ─────────────────────
function findPath(world, sx, sy, gx, gy) {
  const w = world.width;
  const start = sy * w + sx;
  const goal = gy * w + gx;
  if (isSolidTile(world, gx, gy) || isSolidTile(world, sx, sy)) return null;
  if (start === goal) return [];
  const g = new Float32Array(w * world.height).fill(Infinity);
  const came = new Int32Array(w * world.height).fill(-1);
  const closed = new Uint8Array(w * world.height);
  const heap = [];
  const h = (i) => {
    const dx = Math.abs((i % w) - gx);
    const dy = Math.abs(Math.floor(i / w) - gy);
    return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
  };
  const push = (i, f) => {
    heap.push([f, i]);
    let c = heap.length - 1;
    while (c > 0) {
      const p = (c - 1) >> 1;
      if (heap[p][0] <= heap[c][0]) break;
      [heap[p], heap[c]] = [heap[c], heap[p]];
      c = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let p = 0;
      for (;;) {
        const l = p * 2 + 1;
        const r = l + 1;
        let m = p;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === p) break;
        [heap[p], heap[m]] = [heap[m], heap[p]];
        p = m;
      }
    }
    return top;
  };
  g[start] = 0;
  push(start, h(start));
  while (heap.length) {
    const [, cur] = pop();
    if (cur === goal) break;
    if (closed[cur]) continue;
    closed[cur] = 1;
    const cx = cur % w;
    const cy = Math.floor(cur / w);
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        if (!ox && !oy) continue;
        const nx = cx + ox;
        const ny = cy + oy;
        if (isSolidTile(world, nx, ny)) continue;
        if (ox && oy && (isSolidTile(world, cx + ox, cy) || isSolidTile(world, cx, cy + oy))) continue;
        const ni = ny * w + nx;
        const cost = g[cur] + (ox && oy ? Math.SQRT2 : 1);
        if (cost < g[ni]) {
          g[ni] = cost;
          came[ni] = cur;
          push(ni, cost + h(ni));
        }
      }
    }
  }
  if (came[goal] === -1) return null;
  const path = [];
  for (let i = goal; i !== start; i = came[i]) path.push({ x: (i % w) + 0.5, y: Math.floor(i / w) + 0.5 });
  return path.reverse();
}

// ── Round ──────────────────────────────────────────────────────────
function shuffle(list, rng) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function pick(list, rng) {
  return list[Math.floor(rng() * list.length)];
}

function createAgent(id, team, tile, isPlayer, name, kind, squad, slot, loadout) {
  const weapon = loadout && WEAPONS[loadout.weapon] ? loadout.weapon : DEFAULT_WEAPON;
  return {
    id,
    team,
    name,
    kind,
    isPlayer,
    // Identidade na partida (igual em todos os rounds): esquadrão + vaga.
    squad,
    slot,
    // Quem já acertou este agente nesta vida (para as assistências).
    hitBy: [],
    x: tile.x + 0.5,
    y: tile.y + 0.5,
    angle: Math.atan2(MAP_H / 2 - tile.y, MAP_W / 2 - tile.x),
    hp: CONFIG.hp,
    armor: loadout && loadout.armor > 0 ? loadout.armor : 0,
    weapon,
    // O que foi comprado neste round (para vender de volta na fase de compra).
    bought: { weapon: null, armor: null },
    alive: true,
    ammo: WEAPONS[weapon].mag,
    reload: 0,
    cooldown: 0,
    hasBomb: false,
    moving: false,
    wantsAction: false,
    bot: isPlayer ? null : {
      role: null, hold: null, siteGoal: null, guardGoal: null,
      goalKey: null, path: null, pathIdx: 0,
      targetId: null, reaction: 0, think: 0, stuck: 0, lastX: 0, lastY: 0,
    },
  };
}

/**
 * Agentes de um esquadrão por vaga: o escolhido pelo jogador vem primeiro; os
 * demais seguem uma ordem fixa, então a escalação não muda durante a partida
 * (sem usar o rng, para não mudar a simulação).
 */
function teamKinds(first, squadIndex) {
  const k = AGENT_KINDS.length;
  const shift = (squadIndex * 2) % k;
  const rotated = AGENT_KINDS.map((_, i) => AGENT_KINDS[(i + shift) % k]);
  if (!first) return rotated;
  return [first, ...rotated.filter((kind) => kind !== first)];
}

/**
 * Cria um round novo. `options`: { id, playerSide, playerAgent, rng,
 * freeze (s de fase de compra), loadouts ({'esquadrão:vaga': {weapon, armor}}) }.
 * Ids dos agentes = índice em `agents` (0–4 ataque, 5–9 defesa).
 */
function createRound(world, options) {
  const rng = options.rng || Math.random;
  const agents = [];
  let bombTile = null;
  const playerAgent = AGENT_KINDS.includes(options.playerAgent) ? options.playerAgent : AGENT_KINDS[0];
  TEAMS.forEach((team) => {
    const shuffled = shuffle(world.spawns[team], rng);
    const tiles = shuffled.slice(0, 5);
    // A bomba começa no chão, num tile livre do spawn do ataque.
    if (team === 'attack') bombTile = shuffled[5] || shuffled[0];
    // Esquadrão do jogador = o lado dele; playerSide null (testes) = ataque.
    const squad = team === (options.playerSide || 'attack') ? 'ally' : 'enemy';
    const names = SQUAD_NAMES[squad];
    const kinds = teamKinds(team === options.playerSide ? playerAgent : null, squad === 'ally' ? 0 : 1);
    tiles.forEach((tile, i) => {
      // playerSide null = só bots (testes e simulação).
      const isPlayer = team === options.playerSide && i === 0;
      const name = isPlayer ? options.playerName || 'Você' : names[i];
      const loadout = options.loadouts && options.loadouts[squad + ':' + i];
      agents.push(createAgent(agents.length, team, tile, isPlayer, name, kinds[i], squad, i, loadout));
    });
  });
  const plan = rng() < 0.5 ? 'A' : 'B';
  const attackers = agents.filter((a) => a.team === 'attack');
  pick(attackers, rng); // mantém a sequência do rng (antes sorteava o portador)

  const roles = shuffle(['A', 'A', 'B', 'B', 'mid'], rng);
  const holdsTaken = { A: 0, B: 0, mid: 0 };
  agents.forEach((a) => {
    if (!a.bot) return;
    if (a.team === 'attack') {
      a.bot.siteGoal = pick(world.sites[plan], rng);
    } else {
      const role = roles[a.id - 5];
      a.bot.role = role;
      a.bot.hold = DEFENSE_HOLDS[role][holdsTaken[role]++ % DEFENSE_HOLDS[role].length];
    }
    a.bot.think = rng() * 0.15;
  });

  return {
    id: options.id,
    playerSide: options.playerSide,
    phase: 'freeze',
    freeze: Number.isFinite(options.freeze) ? options.freeze : CONFIG.freezeTime,
    infiniteCredits: !!options.infiniteCredits,
    time: CONFIG.roundTime,
    elapsed: 0,
    plan,
    agents,
    bomb: {
      // Começa no chão perto do ataque: quem passar por cima pega.
      state: 'dropped', carrierId: null, x: bombTile.x + 0.5, y: bombTile.y + 0.5, site: null,
      timer: 0, plantProgress: 0, defuseProgress: 0, defuserId: null,
      fresh: true, blockId: null, blockUntil: 0,
    },
    intel: { attack: null, defense: null },
    winner: null,
    reason: null,
    reported: false,
    events: [],
  };
}

function endRound(round, winner, reason) {
  if (round.phase === 'ended') return; // trava: um round termina uma única vez
  round.phase = 'ended';
  round.winner = winner;
  round.reason = reason;
  round.events.push({ type: 'roundEnded', winner, reason });
}

function aliveCount(round, team) {
  let n = 0;
  for (const a of round.agents) if (a.alive && a.team === team) n++;
  return n;
}

/** 'plant', 'defuse' ou null: a ação de objetivo disponível para o agente. */
function actionFor(world, round, a) {
  if (!a.alive || round.phase !== 'live') return null;
  const bomb = round.bomb;
  if (a.team === 'attack' && a.hasBomb && bomb.state === 'carried' && siteAt(world, a.x, a.y)) return 'plant';
  if (a.team === 'defense' && bomb.state === 'planted' &&
      Math.hypot(a.x - bomb.x, a.y - bomb.y) <= CONFIG.defuseRange) return 'defuse';
  return null;
}

function applyDamage(round, shooter, target, amount) {
  if (!target.alive) return;
  let dmg = amount == null ? weaponOf(shooter).damage : amount;
  // O colete absorve primeiro.
  const absorbed = Math.min(target.armor || 0, dmg);
  target.armor -= absorbed;
  dmg -= absorbed;
  target.hp -= dmg;
  if (!target.hitBy.includes(shooter.id)) target.hitBy.push(shooter.id);
  if (target.bot && target.bot.targetId == null) {
    target.angle = Math.atan2(shooter.y - target.y, shooter.x - target.x);
    target.bot.think = 0;
  }
  if (target.hp > 0) return;
  round.intel[target.team] = { x: shooter.x, y: shooter.y, t: round.elapsed };
  killAgent(round, target, shooter.id);
}

/** Morte de um agente. `killerId` null = morto pela explosão da bomba. */
function killAgent(round, target, killerId) {
  target.hp = 0;
  target.alive = false;
  target.wantsAction = false;
  target.moving = false;
  if (target.hasBomb) dropBomb(round, target, false);
  // Assistência: quem acertou o alvo nesta vida, sem ser quem matou nem aliado dele.
  // Morte pela bomba não dá assistência.
  const assistIds = killerId == null ? []
    : target.hitBy.filter((id) => id !== killerId && round.agents[id].team !== target.team);
  target.hitBy = [];
  round.events.push({ type: 'kill', killerId, victimId: target.id, assistIds });
}

// ── Placar de abates (K/D/A e pontos de combate da partida) ───────
// As estatísticas somam os rounds; a chave é esquadrão + vaga, que não muda
// na partida. Sem DOM: testável em node.

function statKey(a) {
  return a.squad + ':' + a.slot;
}

/** Garante uma linha para cada agente do round e atualiza nome e agente. */
function ensureStats(stats, round) {
  for (const a of round.agents) {
    const key = statKey(a);
    const row = stats[key] || (stats[key] = {
      squad: a.squad, slot: a.slot, k: 0, d: 0, a: 0, score: 0,
      credits: CONFIG.startCredits, lastGain: 0,
      // Equipamento que segue para o próximo round (quem sobrevive mantém).
      weapon: DEFAULT_WEAPON, armor: 0,
    });
    row.team = a.team;
    row.name = a.name;
    row.kind = a.kind;
    row.isPlayer = a.isPlayer;
  }
  return stats;
}

/**
 * Soma um evento `kill` do round: +100 abate, +25 assistência, -20 morte nos
 * pontos de combate, e +200 por abate, +50 por assistência nos créditos.
 */
function recordKill(stats, round, ev) {
  const row = (id) => stats[statKey(round.agents[id])];
  const victim = row(ev.victimId);
  victim.d += 1;
  victim.score += CONFIG.deathScore;
  if (ev.killerId != null) {
    const killer = row(ev.killerId);
    killer.k += 1;
    killer.score += CONFIG.killScore;
    killer.credits += CONFIG.killCredits;
    killer.lastGain += CONFIG.killCredits;
  }
  for (const id of ev.assistIds || []) {
    const helper = row(id);
    helper.a += 1;
    helper.score += CONFIG.assistScore;
    helper.credits += CONFIG.assistCredits;
    helper.lastGain += CONFIG.assistCredits;
  }
}

/**
 * Fim do round: +1200 para quem venceu, +800 para quem perdeu (vivo ou
 * morto). Chamar uma vez por round. `lastGain` guarda o total ganho no round
 * (abates + assistências + resultado) para o HUD mostrar no round seguinte.
 */
function awardRound(stats, round) {
  if (!round.winner || round.economyDone) return;
  round.economyDone = true;
  for (const a of round.agents) {
    const row = stats[statKey(a)];
    if (!row) continue;
    const gain = a.team === round.winner ? CONFIG.winCredits : CONFIG.lossCredits;
    row.credits += gain;
    row.lastGain += gain;
  }
}

/**
 * Fim do round: quem sobreviveu leva a arma e o colete que sobrou para o
 * próximo round; quem morreu volta para a Sparrow, sem colete.
 */
function keepLoadouts(stats, round) {
  for (const a of round.agents) {
    const row = stats[statKey(a)];
    if (!row) continue;
    row.weapon = a.alive ? a.weapon : DEFAULT_WEAPON;
    row.armor = a.alive ? Math.max(0, Math.round(a.armor)) : 0;
  }
}

/** Equipamento de cada vaga para o `createRound`. */
function loadoutsFrom(stats) {
  const out = {};
  for (const [key, row] of Object.entries(stats)) out[key] = { weapon: row.weapon, armor: row.armor };
  return out;
}

/**
 * Troca de lado: créditos e equipamento recomeçam (1000 e Sparrow sem
 * colete). Abates, mortes, assistências e pontos de combate continuam.
 */
function resetEconomy(stats) {
  for (const row of Object.values(stats)) {
    row.credits = CONFIG.startCredits;
    row.lastGain = 0;
    row.shownGain = 0;
    row.weapon = DEFAULT_WEAPON;
    row.armor = 0;
  }
}

/** Economia do round pelo número do round na partida. */
function economyFor(matchRound) {
  const h = CONFIG.halfRounds;
  return {
    reset: matchRound === h + 1,
    infinite: Number.isInteger(matchRound) && matchRound > h * 2,
  };
}

/**
 * Compra (ou venda) na fase de compra. Tocar de novo no item comprado neste
 * round devolve o dinheiro. Comprar outra arma devolve a comprada antes.
 * Retorna true se algo mudou.
 */
function buyItem(stats, round, a, itemId) {
  if (!round || round.phase !== 'freeze' || !a.alive) return false;
  const row = stats[statKey(a)];
  if (!row) return false;
  // Desempate: dinheiro infinito (nada custa, nada é devolvido).
  const price = (item) => (round.infiniteCredits ? 0 : item.price);
  const weapon = WEAPONS[itemId];
  const armor = ARMORS[itemId];
  if (weapon) {
    const prev = a.bought.weapon;
    if (prev && a.weapon === itemId) {
      // Vende: volta a arma de antes.
      row.credits += price(weapon);
      a.weapon = prev;
      a.bought.weapon = null;
    } else {
      if (a.weapon === itemId) return false;
      const refund = prev ? price(WEAPONS[a.weapon]) : 0;
      if (row.credits + refund < price(weapon)) return false;
      row.credits += refund - price(weapon);
      if (!prev) a.bought.weapon = a.weapon;
      a.weapon = itemId;
      if (a.bought.weapon === itemId) a.bought.weapon = null;
    }
    a.ammo = weaponOf(a).mag;
    a.reload = 0;
    row.weapon = a.weapon;
    return true;
  }
  if (armor) {
    const prev = a.bought.armor;
    const current = prev ? ARMORS[prev.id] : null;
    if (current && prev.id === itemId) {
      row.credits += price(armor);
      a.armor = prev.before;
      a.bought.armor = null;
    } else {
      const before = prev ? prev.before : a.armor;
      if (!prev && a.armor >= armor.value) return false; // já tem colete igual ou melhor
      const refund = current ? price(current) : 0;
      if (row.credits + refund < price(armor)) return false;
      row.credits += refund - price(armor);
      a.armor = armor.value;
      a.bought.armor = { id: itemId, before };
    }
    row.armor = a.armor;
    return true;
  }
  return false;
}

/**
 * Compra dos bots no começo do round, pelo dinheiro que têm: o melhor fuzil
 * e colete que cabem, sem trocar uma arma que já é melhor.
 */
const BOT_BUYS = [
  [3900, 'tempest', 'heavyarmor'],
  [2700, 'warden', 'lightarmor'],
  [2100, 'hurricane', 'lightarmor'],
  [1450, 'rattler', 'lightarmor'],
  [1300, 'deadeye', 'lightarmor'],
  [500, null, 'lightarmor'],
];
function botBuy(stats, round) {
  for (const a of round.agents) {
    if (!a.bot) continue;
    const row = stats[statKey(a)];
    if (!row) continue;
    const credits = round.infiniteCredits ? Infinity : row.credits;
    const plan = BOT_BUYS.find(([cost]) => credits >= cost);
    if (!plan) continue;
    const [, weapon, armor] = plan;
    if (weapon && WEAPONS[weapon].tier > weaponOf(a).tier) buyItem(stats, round, a, weapon);
    if (armor) buyItem(stats, round, a, armor);
  }
}

/** Começo de round: zera o ganho do round (o HUD já mostrou o anterior). */
function startRoundEconomy(stats) {
  for (const row of Object.values(stats)) {
    row.shownGain = row.lastGain;
    row.lastGain = 0;
  }
}

/** Linhas de um esquadrão, da maior pontuação de combate para a menor. */
function rankSquad(stats, squad) {
  return Object.values(stats)
    .filter((r) => r.squad === squad)
    .sort((x, y) => y.score - x.score || y.k - x.k || x.d - y.d || x.slot - y.slot);
}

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
  const w = weaponOf(a);
  if (a.reload > 0 || a.ammo >= w.mag) return;
  a.reload = w.reload;
}

function traceShot(world, round, shooter, angle) {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let bestT = raycastWall(world, shooter.x, shooter.y, dx, dy, weaponOf(shooter).range);
  let best = null;
  const r2 = CONFIG.hitRadius * CONFIG.hitRadius;
  for (const t of round.agents) {
    if (!t.alive || t.team === shooter.team) continue;
    const ox = t.x - shooter.x;
    const oy = t.y - shooter.y;
    const proj = ox * dx + oy * dy;
    if (proj < 0) continue;
    const perp2 = ox * ox + oy * oy - proj * proj;
    if (perp2 > r2) continue;
    const hit = proj - Math.sqrt(r2 - perp2);
    if (hit < bestT) { bestT = hit; best = t; }
  }
  return { target: best, dist: bestT, dx, dy };
}

function tryFire(world, round, a, rng, spread) {
  if (round.phase !== 'live') return false;
  if (!a.alive || a.reload > 0 || a.cooldown > 0) return false;
  if (a.ammo <= 0) { startReload(a); return false; }
  const w = weaponOf(a);
  a.ammo--;
  a.cooldown = w.interval;
  // Escopeta: vários bagos, cada um com o próprio desvio.
  for (let i = 0; i < (w.pellets || 1); i++) {
    const shot = traceShot(world, round, a, a.angle + (rng() - 0.5) * 2 * (spread + w.spread));
    if (i < 3) {
      round.events.push({
        type: 'shot', team: a.team, shooterId: a.id, x0: a.x, y0: a.y,
        x1: a.x + shot.dx * shot.dist, y1: a.y + shot.dy * shot.dist,
      });
    }
    if (shot.target) applyDamage(round, a, shot.target, w.damage);
  }
  if (a.ammo === 0) startReload(a);
  return true;
}

function visibleEnemies(world, round, a, useFov) {
  const out = [];
  for (const e of round.agents) {
    if (!e.alive || e.team === a.team) continue;
    const d = Math.hypot(e.x - a.x, e.y - a.y);
    if (d > CONFIG.viewRange) continue;
    if (useFov && d > 2.5 && Math.abs(angleDiff(a.angle, Math.atan2(e.y - a.y, e.x - a.x))) > CONFIG.botFov) continue;
    if (lineOfSight(world, a.x, a.y, e.x, e.y)) out.push({ e, d });
  }
  out.sort((p, q) => p.d - q.d);
  return out.map((p) => p.e);
}

/** Algum agente vivo de `team` enxerga `target`? (usado para esconder inimigos). */
function visibleToTeam(world, round, team, target) {
  for (const a of round.agents) {
    if (!a.alive || a.team !== team) continue;
    if (Math.hypot(target.x - a.x, target.y - a.y) > CONFIG.viewRange) continue;
    if (lineOfSight(world, a.x, a.y, target.x, target.y)) return true;
  }
  return false;
}

/** Ajuda de mira: puxa levemente para o inimigo visível mais alinhado. */
function assistAim(world, round, a, angle) {
  let best = angle;
  let bestDiff = CONFIG.aimAssist;
  for (const e of visibleEnemies(world, round, a, false)) {
    const d = Math.abs(angleDiff(angle, Math.atan2(e.y - a.y, e.x - a.x)));
    if (d < bestDiff) { bestDiff = d; best = Math.atan2(e.y - a.y, e.x - a.x); }
  }
  return best;
}

function applyPlayer(world, round, a, input, dt, rng) {
  if (typeof input.aim === 'number' && Number.isFinite(input.aim)) {
    a.angle = input.fire ? assistAim(world, round, a, input.aim) : input.aim;
  }
  if (input.drop) dropBomb(round, a, true);
  a.wantsAction = !!input.action && actionFor(world, round, a) !== null;
  if (input.reload) startReload(a);
  const mx = input.move ? input.move.x : 0;
  const my = input.move ? input.move.y : 0;
  const mag = Math.min(1, Math.hypot(mx, my));
  a.moving = !a.wantsAction && mag > 0.05;
  if (a.moving) {
    const k = (CONFIG.playerSpeed * dt * mag) / Math.hypot(mx, my);
    moveAgent(world, a, mx * k, my * k);
  }
  if (input.fire && !a.wantsAction) {
    tryFire(world, round, a, rng, CONFIG.playerSpread + (a.moving ? CONFIG.moveSpreadBonus : 0));
  }
}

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
  b.path = findPath(world, st.x, st.y, gt.x, gt.y) || [];
  b.pathIdx = 0;
  b.stuck = 0;
}

function guardSpot(world, bomb, rng) {
  for (let i = 0; i < 20; i++) {
    const x = Math.floor(bomb.x + (rng() - 0.5) * 8);
    const y = Math.floor(bomb.y + (rng() - 0.5) * 8);
    if (!isSolidTile(world, x, y) && lineOfSight(world, x + 0.5, y + 0.5, bomb.x, bomb.y)) return { x: x + 0.5, y: y + 0.5 };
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
  if (a.team === 'attack') {
    // Bomba no chão: o bot mais perto vai buscar. No começo do round, se o
    // jogador ataca, os bots esperam um pouco para ele poder pegar primeiro.
    const waitPlayer = bomb.fresh && round.playerSide === 'attack' && round.elapsed < CONFIG.bombGrabDelay;
    if (bomb.state === 'dropped' && !waitPlayer && nearestBotTo(round, 'attack', bomb) === a) return { x: bomb.x, y: bomb.y };
    if (bomb.state === 'planted') {
      if (!b.guardGoal) b.guardGoal = guardSpot(world, bomb, rng);
      return b.guardGoal;
    }
    return { x: b.siteGoal.x + 0.5, y: b.siteGoal.y + 0.5 };
  }
  // Bomba plantada: todos vão para cima dela. O bot mais perto desarma
  // (se o jogador não estiver desarmando) e os outros protegem em volta.
  if (bomb.state === 'planted') {
    const player = round.agents.find((x) => x.isPlayer);
    const playerDefusing = player && player.alive && bomb.defuserId === player.id;
    if (!playerDefusing && nearestBotTo(round, 'defense', bomb) === a) return { x: bomb.x, y: bomb.y };
    if (!b.guardGoal) b.guardGoal = guardSpot(world, bomb, rng);
    return b.guardGoal;
  }
  // Zona fixa: 2 no A, 2 no B e 1 no meio (papéis sorteados no round).
  return { x: b.hold.x + 0.5, y: b.hold.y + 0.5 };
}

// Para onde um bot parado olha: o lado de onde o inimigo costuma vir.
const WATCH_POINTS = Object.freeze({ attack: { x: 24, y: 3 }, defense: { x: 24, y: 28 } });

function followPath(world, a, dt) {
  const b = a.bot;
  a.moving = false;
  if (!b.path || b.pathIdx >= b.path.length) {
    const w = WATCH_POINTS[a.team];
    a.angle = rotateToward(a.angle, Math.atan2(w.y - a.y, w.x - a.x), CONFIG.botTurnRate * 0.3 * dt);
    return;
  }
  let wp = b.path[b.pathIdx];
  let d = Math.hypot(wp.x - a.x, wp.y - a.y);
  if (d < 0.2) {
    b.pathIdx++;
    if (b.pathIdx >= b.path.length) return;
    wp = b.path[b.pathIdx];
    d = Math.hypot(wp.x - a.x, wp.y - a.y);
  }
  const step = Math.min(d, CONFIG.botSpeed * dt);
  moveAgent(world, a, ((wp.x - a.x) / d) * step, ((wp.y - a.y) / d) * step);
  a.angle = rotateToward(a.angle, Math.atan2(wp.y - a.y, wp.x - a.x), CONFIG.botTurnRate * dt);
  a.moving = true;
}

function updateBot(world, round, a, dt, rng) {
  const b = a.bot;
  b.think -= dt;
  if (b.think <= 0) {
    b.think = 0.15;
    const enemy = visibleEnemies(world, round, a, true)[0] || null;
    if (enemy) {
      if (b.targetId !== enemy.id) {
        b.targetId = enemy.id;
        // Quem está parado "segurando o ângulo" reage mais rápido.
        b.reaction = CONFIG.botReaction * (0.7 + rng() * 0.6) * (a.moving ? 1.25 : 0.7);
      }
      round.intel[a.team] = { x: enemy.x, y: enemy.y, t: round.elapsed };
    } else {
      b.targetId = null;
    }
    setBotGoal(world, a, chooseBotGoal(world, round, a, rng));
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
  const target = b.targetId != null && round.phase === 'live' ? round.agents[b.targetId] : null;
  a.wantsAction = false;
  if (target && target.alive) {
    b.reaction -= dt;
    a.moving = false;
    const desired = Math.atan2(target.y - a.y, target.x - a.x);
    a.angle = rotateToward(a.angle, desired, CONFIG.botTurnRate * dt);
    const dist = Math.hypot(target.x - a.x, target.y - a.y);
    const range = weaponOf(a).range;
    if (dist > range * 0.9) {
      // Arma de alcance curto: chega mais perto antes de atirar.
      const k = (CONFIG.botSpeed * dt) / dist;
      moveAgent(world, a, (target.x - a.x) * k, (target.y - a.y) * k);
      a.moving = true;
    } else if (b.reaction <= 0 && Math.abs(angleDiff(a.angle, desired)) < 0.12) {
      tryFire(world, round, a, rng, CONFIG.botSpread);
    }
    return;
  }
  if (actionFor(world, round, a)) {
    a.wantsAction = true;
    a.moving = false;
    return;
  }
  if (a.ammo < weaponOf(a).mag * 0.4) startReload(a);
  followPath(world, a, dt);
}

function separateAgents(world, round) {
  const min = CONFIG.agentRadius * 2;
  const list = round.agents;
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (!p.alive) continue;
    for (let j = i + 1; j < list.length; j++) {
      const q = list[j];
      if (!q.alive) continue;
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d >= min) continue;
      const nx = d > 1e-4 ? dx / d : 1;
      const ny = d > 1e-4 ? dy / d : 0;
      const push = (min - d) / 2;
      if (!p.wantsAction) moveAgent(world, p, -nx * push, -ny * push);
      if (!q.wantsAction) moveAgent(world, q, nx * push, ny * push);
    }
  }
}

function updateBomb(world, round, dt) {
  const bomb = round.bomb;
  if (bomb.state === 'dropped') {
    for (const a of round.agents) {
      if (!a.alive || a.team !== 'attack') continue;
      if (a.id === bomb.blockId && round.elapsed < bomb.blockUntil) continue;
      if (Math.hypot(a.x - bomb.x, a.y - bomb.y) <= CONFIG.pickupRange) {
        a.hasBomb = true;
        bomb.state = 'carried';
        bomb.carrierId = a.id;
        bomb.fresh = false;
        bomb.blockId = null;
        break;
      }
    }
  }
  if (bomb.state === 'carried') {
    const carrier = round.agents[bomb.carrierId];
    bomb.x = carrier.x;
    bomb.y = carrier.y;
    if (carrier.wantsAction && actionFor(world, round, carrier) === 'plant') {
      bomb.plantProgress += dt;
      if (bomb.plantProgress >= CONFIG.plantTime) {
        bomb.state = 'planted';
        bomb.site = siteAt(world, carrier.x, carrier.y);
        bomb.timer = CONFIG.bombTime;
        bomb.carrierId = null;
        carrier.hasBomb = false;
        carrier.wantsAction = false;
        round.events.push({ type: 'planted', site: bomb.site });
      }
    } else {
      bomb.plantProgress = 0;
    }
    return;
  }
  if (bomb.state !== 'planted') return;

  // Desarme é contínuo: soltar o botão, se afastar ou morrer zera o progresso.
  let defuser = bomb.defuserId != null ? round.agents[bomb.defuserId] : null;
  if (!defuser || !defuser.wantsAction || actionFor(world, round, defuser) !== 'defuse') {
    defuser = round.agents.find((a) => a.team === 'defense' && a.wantsAction &&
      actionFor(world, round, a) === 'defuse') || null;
    bomb.defuseProgress = 0;
  }
  bomb.defuserId = defuser ? defuser.id : null;
  if (defuser) {
    bomb.defuseProgress += dt;
    // Desarme concluído vence a explosão no mesmo tick.
    if (bomb.defuseProgress >= CONFIG.defuseTime) {
      bomb.state = 'defused';
      endRound(round, 'defense', 'defuse');
      return;
    }
  }
  bomb.timer -= dt;
  if (bomb.timer <= 0) {
    bomb.timer = 0;
    bomb.state = 'exploded';
    round.events.push({ type: 'exploded', x: bomb.x, y: bomb.y, radius: CONFIG.bombRadius });
    for (const a of round.agents) {
      if (a.alive && Math.hypot(a.x - bomb.x, a.y - bomb.y) <= CONFIG.bombRadius) killAgent(round, a, null);
    }
    endRound(round, 'attack', 'bomb');
  }
}

function checkRoundEnd(round) {
  if (round.phase === 'ended') return;
  const planted = round.bomb.state === 'planted';
  const aliveA = aliveCount(round, 'attack');
  const aliveD = aliveCount(round, 'defense');
  // Defesa eliminada: ataque vence. Ataque eliminado com a bomba plantada:
  // o round continua até o desarme ou a explosão (regra do CS).
  if (aliveD === 0 && (aliveA > 0 || planted)) endRound(round, 'attack', 'elimination');
  else if (aliveA === 0 && !planted) endRound(round, 'defense', 'elimination');
  else if (!planted && round.time <= 0) endRound(round, 'defense', 'time');
}

/**
 * Avança a simulação em `dt` segundos. `input` é o comando do jogador:
 * { move: {x, y} (mundo, |v| ≤ 1), aim: ângulo|null, fire, action, reload }.
 */
function stepRound(world, round, dt, input, rng) {
  if (round.phase === 'ended') return;
  input = input || {};
  const player = round.agents.find((a) => a.isPlayer);
  if (round.phase === 'freeze') {
    if (player && player.alive && typeof input.aim === 'number' && Number.isFinite(input.aim)) player.angle = input.aim;
    // Fase de compra: a defesa já se posiciona (presa atrás do campo de
    // força); o ataque espera parado no spawn. Ninguém atira.
    world.barrierOn = true;
    for (const a of round.agents) {
      if (!a.alive || a.team !== 'defense') continue;
      if (a.isPlayer) applyPlayer(world, round, a, { move: input.move, aim: input.aim }, dt, rng);
      else updateBot(world, round, a, dt, rng);
    }
    separateAgents(world, round);
    for (const a of round.agents) {
      if (!a.barrierHit) continue;
      const t = round.freeze;
      // Um efeito a cada 0,35 s por agente, enquanto ele empurra a parede.
      if (!(a.barrierFxAt - t < 0.35)) {
        round.events.push({ type: 'barrierHit', agentId: a.id, x: a.barrierHit.x, y: a.barrierHit.y });
        a.barrierFxAt = t;
      }
      a.barrierHit = null;
    }
    round.freeze -= dt;
    if (round.freeze <= 0) {
      round.phase = 'live';
      world.barrierOn = false;
    }
    return;
  }
  world.barrierOn = false;
  round.elapsed += dt;
  if (round.bomb.state !== 'planted') round.time = Math.max(0, round.time - dt);
  for (const a of round.agents) {
    if (!a.alive) continue;
    a.cooldown = Math.max(0, a.cooldown - dt);
    if (a.reload > 0) {
      a.reload -= dt;
      if (a.reload <= 0) { a.reload = 0; a.ammo = weaponOf(a).mag; }
    }
  }
  for (const a of round.agents) {
    if (!a.alive) continue;
    if (a.isPlayer) applyPlayer(world, round, a, input, dt, rng);
    else updateBot(world, round, a, dt, rng);
  }
  separateAgents(world, round);
  updateBomb(world, round, dt);
  checkRoundEnd(round);
}

/** Converte um vetor de tela (x→direita, y→baixo) em vetor do mundo isométrico. */
function screenToWorldVector(sx, sy) {
  return { x: (sx + sy) / Math.SQRT2, y: (sy - sx) / Math.SQRT2 };
}

// ════════════════════════════════════════════════════════════════════
// Cena (Three.js + DOM). Daqui para baixo nada é exercitado em Node.
// ════════════════════════════════════════════════════════════════════

const COLORS = { attack: 0xf0a040, defense: 0x4aa8ff, wall: 0x56606e, wallTop: 0x6e7a8a, crate: 0x8a6a3e };
const CAMERA_OFFSET = { x: 9, y: 15, z: 9 };
const VIEW_HEIGHT = 15;

let renderer, scene, camera, container, world;
let round = null;
let paused = false;
let rafId = 0;
let lastTime = 0;
let cameraTarget = null;
let standaloneTimer = 0;
const agentMeshes = [];
const tracers = [];
let bombMesh = null;
let explosionMesh = null;
// Campo de força da fase de compra (DEFENSE_BARRIER) e os efeitos de toque.
let barrierGroup = null;
const barrierSegs = [];
const barrierFx = [];
let barrierTime = 0;
let playerRing = null;
const agentModels = new Map(); // 'equipe:agente' → modelo 3D (agent_models.js)
const teamRings = [];
let chosenAgent = AGENT_KINDS[0]; // agente do jogador (startRound.playerAgent)
let matchStats = {}; // K/D/A e pontos de combate da partida (zera no round 1)
let scoreOpen = false;
let shopOpen = false;
const raycaster = typeof THREE !== 'undefined' ? new THREE.Raycaster() : null;
const groundPlane = typeof THREE !== 'undefined' ? new THREE.Plane(new THREE.Vector3(0, 1, 0), 0) : null;

const labels = {
  you: 'Você',
  plant: 'PLANTAR',
  defuse: 'DESARMAR',
  planting: 'Plantando a bomba…',
  defusing: 'Desarmando…',
  freeze: 'Fase de compra',
  objectiveAttack: 'Leve a bomba ao site {site} e plante',
  objectiveAttackSupport: 'Apoie o plant no site {site}',
  objectiveDefense: 'Defenda os sites A e B',
  objectiveDefuse: 'Bomba no site {site}: desarme!',
  objectiveProtect: 'Proteja a bomba no site {site}',
  bombDropped: 'A bomba caiu! Recupere-a',
  spectating: 'Você morreu — assistindo {name}',
  reloading: 'Recarregando',
  bombPlanted: 'Bomba plantada!',
  roundOver: 'Fim do round',
  bombKill: 'BOMBA',
  dropBomb: 'SOLTAR BOMBA',
  bombPickup: 'Passe por cima da bomba para pegar',
  scoreTitle: 'PLACAR',
  scoreAllies: 'SEU TIME',
  scoreEnemies: 'INIMIGOS',
  scorePlayer: 'JOGADOR',
  scoreCombat: 'PONTOS',
  scoreKills: 'K',
  scoreDeaths: 'D',
  scoreAssists: 'A',
  scoreButton: 'Placar',
  scoreCredits: 'CRÉDITOS',
  credits: 'CRÉDITOS',
  shopTitle: 'LOJA',
  shopButton: 'Loja',
  shopFree: 'GRÁTIS',
  shopOwned: 'EQUIPADO',
  shopHint: 'Toque de novo no que comprou neste round para vender.',
  catPistols: 'PISTOLAS',
  catSmgs: 'SUBMETRALHADORAS',
  catRifles: 'FUZIS',
  catShotguns: 'ESCOPETAS',
  catSnipers: 'PRECISÃO',
  catArmor: 'COLETES',
  armorLight: 'Colete leve',
  armorHeavy: 'Colete pesado',
  armor: 'Colete',
};

const input = {
  move: { x: 0, y: 0 },
  aim: null,
  fire: false,
  action: false,
  reload: false,
  drop: false,
  keys: new Set(),
  mouse: null,
  pointers: new Map(),
};

const hud = {};
const hudCache = {};

// ── JS → Flutter ───────────────────────────────────────────────────
function postMessage(type, data = {}) {
  if (window.AppBridge?.postMessage) {
    window.AppBridge.postMessage(JSON.stringify({ type, ...data }));
  }
}

function toWorld3(x, y, h = 0) {
  return new THREE.Vector3(x, h, y);
}

function buildFloorTexture() {
  const px = 16;
  const canvas = document.createElement('canvas');
  canvas.width = world.width * px;
  canvas.height = world.height * px;
  const ctx = canvas.getContext('2d');
  for (let y = 0; y < world.height; y++) {
    for (let x = 0; x < world.width; x++) {
      const c = world.rows[y][x];
      let color = (x + y) % 2 ? '#3b4048' : '#383d45';
      if (c === 'A' || c === 'B') color = (x + y) % 2 ? '#5a4a35' : '#56462f';
      if (c === 'T') color = '#4a3d2e';
      if (c === 'C') color = '#2e3d4f';
      ctx.fillStyle = color;
      ctx.fillRect(x * px, y * px, px, px);
    }
  }
  ctx.font = `bold ${px * 4}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffcc6633';
  for (const site of ['A', 'B']) {
    const tiles = world.sites[site];
    const cx = tiles.reduce((s, t) => s + t.x, 0) / tiles.length + 0.5;
    const cy = tiles.reduce((s, t) => s + t.y, 0) / tiles.length + 0.5;
    ctx.fillText(site, cx * px, cy * px);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  return texture;
}

function buildMap() {
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(world.width, world.height),
    new THREE.MeshLambertMaterial({ map: buildFloorTexture() }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(world.width / 2, 0, world.height / 2);
  scene.add(floor);

  const walls = [];
  const crates = [];
  for (let y = 0; y < world.height; y++) {
    for (let x = 0; x < world.width; x++) {
      const c = world.rows[y][x];
      if (c === 'x') crates.push([x, y]);
      if (c !== '#') continue;
      // Só paredes que encostam em chão viram bloco; o miolo fica escuro.
      let edge = false;
      for (let oy = -1; oy <= 1 && !edge; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          if (!isSolidTile(world, x + ox, y + oy)) { edge = true; break; }
        }
      }
      if (edge) walls.push([x, y]);
    }
  }
  const matrix = new THREE.Matrix4();
  const wallMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1.1, 1),
    new THREE.MeshLambertMaterial({ color: COLORS.wall }),
    walls.length,
  );
  walls.forEach(([x, y], i) => {
    matrix.makeTranslation(x + 0.5, 0.55, y + 0.5);
    wallMesh.setMatrixAt(i, matrix);
  });
  scene.add(wallMesh);

  const crateMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.92, 0.8, 0.92),
    new THREE.MeshLambertMaterial({ color: COLORS.crate }),
    crates.length,
  );
  crates.forEach(([x, y], i) => {
    matrix.makeTranslation(x + 0.5, 0.4, y + 0.5);
    crateMesh.setMatrixAt(i, matrix);
  });
  scene.add(crateMesh);

  // Teto escuro sobre a massa sólida para o mapa "recortado" se destacar.
  const roof = new THREE.Mesh(
    new THREE.PlaneGeometry(world.width + 40, world.height + 40),
    new THREE.MeshBasicMaterial({ color: 0x101820 }),
  );
  roof.rotation.x = -Math.PI / 2;
  roof.position.set(world.width / 2, -0.01, world.height / 2);
  scene.add(roof);
}

function createAgentMesh() {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.85, 10), bodyMat);
  body.position.y = 0.43;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), new THREE.MeshLambertMaterial({ color: 0xe8c9a8 }));
  head.position.y = 1.02;
  const gun = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.55), new THREE.MeshLambertMaterial({ color: 0x222222 }));
  gun.position.set(0.14, 0.72, 0.3);
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.16), new THREE.MeshLambertMaterial({ color: 0xc0392b }));
  pack.position.set(0, 0.6, -0.3);
  group.add(body, head, gun, pack);
  group.userData = { bodyMat, pack };
  scene.add(group);
  return group;
}

function createTracer() {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
  const material = new THREE.LineBasicMaterial({ color: 0xfff2a8, transparent: true, opacity: 0 });
  const line = new THREE.Line(geometry, material);
  line.frustumCulled = false;
  line.userData.life = 0;
  scene.add(line);
  return line;
}

let muzzleTmp = null;
/** Boca do cano da arma do atirador (modelo 3D visível), ou null. */
function muzzleOf(id) {
  if (!muzzleTmp) muzzleTmp = new THREE.Vector3();
  const a = round && round.agents[id];
  const model = a && agentModels.get(a.team + ':' + a.kind);
  if (!model || !model.visible || !model.userData.muzzle) return null;
  model.updateMatrixWorld(true);
  return model.userData.muzzle.getWorldPosition(muzzleTmp);
}

function spawnTracer(ev) {
  let line = tracers.find((t) => t.userData.life <= 0);
  if (!line) {
    if (tracers.length >= 40) return;
    line = createTracer();
    tracers.push(line);
  }
  const pos = line.geometry.attributes.position;
  // O tiro sai da ponta da arma (não do peito do boneco).
  const m = ev.shooterId != null ? muzzleOf(ev.shooterId) : null;
  if (m) {
    pos.setXYZ(0, m.x, m.y, m.z);
    pos.setXYZ(1, ev.x1, m.y, ev.y1);
  } else {
    pos.setXYZ(0, ev.x0, 0.72, ev.y0);
    pos.setXYZ(1, ev.x1, 0.72, ev.y1);
  }
  pos.needsUpdate = true;
  line.material.color.setHex(ev.team === 'attack' ? 0xffd08a : 0xa8dcff);
  line.userData.life = 0.07;
}

function initializeScene() {
  container = document.getElementById('scene');
  world = createWorld(buildMapRows());
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x101820);
  camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 100);

  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  container.prepend(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x2a2f38, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.3);
  sun.position.set(-6, 12, 4);
  scene.add(sun);

  buildMap();
  for (let i = 0; i < 10; i++) agentMeshes.push(createAgentMesh());
  agentMeshes.forEach((m) => { m.visible = false; });
  // Cada equipe tem um de cada agente: 10 modelos montados uma vez só.
  // Sem agent_models.js, todos usam o boneco genérico.
  if (typeof AgentModels !== 'undefined') {
    for (const team of TEAMS) {
      for (const kind of AGENT_KINDS) {
        if (typeof AgentModels[kind] !== 'function') continue;
        const model = AgentModels[kind]();
        model.visible = false;
        scene.add(model);
        agentModels.set(team + ':' + kind, model);
      }
    }
  }
  // Anel no chão com a cor da equipe (os modelos não mudam de cor).
  const ringGeo = new THREE.RingGeometry(0.3, 0.36, 24);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMats = {
    attack: new THREE.MeshBasicMaterial({ color: COLORS.attack, transparent: true, opacity: 0.75, depthWrite: false }),
    defense: new THREE.MeshBasicMaterial({ color: COLORS.defense, transparent: true, opacity: 0.75, depthWrite: false }),
  };
  for (let i = 0; i < 10; i++) {
    const ring = new THREE.Mesh(ringGeo, ringMats.attack);
    ring.userData.mats = ringMats;
    ring.visible = false;
    scene.add(ring);
    teamRings.push(ring);
  }
  if (typeof location !== 'undefined' && location.search) {
    const q = new URLSearchParams(location.search).get('agente');
    if (AGENT_KINDS.includes(q)) chosenAgent = q;
  }
  bombMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.18, 0.26),
    new THREE.MeshLambertMaterial({ color: 0xc0392b, emissive: 0x000000 }),
  );
  bombMesh.visible = false;
  scene.add(bombMesh);
  playerRing = new THREE.Mesh(
    new THREE.RingGeometry(0.38, 0.48, 24),
    new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.85 }),
  );
  explosionMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1, 20, 14),
    new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0 }),
  );
  explosionMesh.visible = false;
  explosionMesh.userData.life = 0;
  scene.add(explosionMesh);
  playerRing.rotation.x = -Math.PI / 2;
  playerRing.visible = false;
  scene.add(playerRing);
  createBarrier();
  cameraTarget = new THREE.Vector3(24, 0, 26);

  ['top', 'timer', 'objective', 'feed', 'center-text', 'progress', 'banner', 'hp', 'ammo', 'credits', 'alive-attack', 'alive-defense']
    .forEach((id) => { hud[id] = document.getElementById('hud-' + id); });
  hud.action = document.getElementById('btn-action');
  hud.reload = document.getElementById('btn-reload');
  hud.stickMove = document.getElementById('stick-move');
  hud.stickAim = document.getElementById('stick-aim');
  hud.scoreBtn = document.getElementById('btn-score');
  hud.score = document.getElementById('hud-score');
  hud.shopBtn = document.getElementById('btn-shop');
  hud.drop = document.getElementById('btn-drop');
  hud.shop = document.getElementById('hud-shop');
  for (const team of TEAMS) {
    hud['alive-' + team].innerHTML = '<span></span>'.repeat(5);
  }

  window.addEventListener('resize', resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe(container);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopLoop();
    else { resize(); startLoop(); }
  });
  window.addEventListener('pageshow', resize);
  renderer.domElement.addEventListener('webglcontextlost', (e) => e.preventDefault());
  renderer.domElement.addEventListener('webglcontextrestored', renderOnce);
  resize();
  bindInput();
  startLoop();

  // Aberto direto no navegador (sem o Flutter): joga rounds avulsos.
  setTimeout(() => {
    if (!window.AppBridge) startRound({ roundId: 1, playerSide: 'attack' });
  }, 400);
}

function resize() {
  const { clientWidth: w, clientHeight: h } = container;
  if (!w || !h) return; // iOS pode nascer com tamanho 0
  renderer.setSize(w, h, false);
  const aspect = w / h;
  const viewH = aspect < 1 ? VIEW_HEIGHT * 1.4 : VIEW_HEIGHT;
  camera.left = (-viewH * aspect) / 2;
  camera.right = (viewH * aspect) / 2;
  camera.top = viewH / 2;
  camera.bottom = -viewH / 2;
  camera.updateProjectionMatrix();
  renderOnce();
}

function renderOnce() {
  if (!renderer) return;
  updateCamera(1);
  renderer.render(scene, camera);
}

// ── Loop (contínuo durante o jogo; para em pause e em segundo plano) ──
function startLoop() {
  if (rafId || paused || document.hidden) return;
  lastTime = performance.now();
  rafId = requestAnimationFrame(frame);
}

function stopLoop() {
  if (rafId) cancelAnimationFrame(rafId);
  rafId = 0;
}

function frame(now) {
  rafId = requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;
  if (round) {
    stepRound(world, round, dt, readInput(), Math.random);
    input.reload = false;
    input.drop = false;
    drainEvents();
    if (round.phase === 'ended' && !round.reported) {
      round.reported = true;
      awardRound(matchStats, round);
      keepLoadouts(matchStats, round);
      if (scoreOpen) renderScoreboard();
      postMessage('roundEnded', { roundId: round.id, winner: round.winner, reason: round.reason });
      if (!window.AppBridge) scheduleStandaloneRound();
    }
  }
  syncScene(dt);
  updateHud();
  renderer.render(scene, camera);
}

function scheduleStandaloneRound() {
  clearTimeout(standaloneTimer);
  standaloneTimer = setTimeout(() => {
    startRound({ roundId: round.id + 1, playerSide: round.playerSide === 'attack' ? 'defense' : 'attack' });
  }, 3500);
}

function drainEvents() {
  for (const ev of round.events.splice(0)) {
    if (ev.type === 'shot') {
      spawnTracer(ev);
    } else if (ev.type === 'barrierHit') {
      spawnBarrierFx(ev);
    } else if (ev.type === 'kill') {
      recordKill(matchStats, round, ev);
      if (scoreOpen) renderScoreboard();
      const killer = ev.killerId == null ? null : round.agents[ev.killerId];
      const victim = round.agents[ev.victimId];
      pushFeed(killer, victim);
    } else if (ev.type === 'exploded') {
      explosionMesh.position.set(ev.x, 0.3, ev.y);
      explosionMesh.userData.life = 0.9;
      explosionMesh.visible = true;
    } else if (ev.type === 'planted') {
      flashBanner(labels.bombPlanted, 1800);
    } else if (ev.type === 'roundEnded' && !window.AppBridge) {
      flashBanner(labels.roundOver + ' — ' + ev.winner + ' (' + ev.reason + ')', 3000);
    }
  }
}

// ── Loja (fase de compra) ──────────────────────────────────────────
const SHOP_CATS = [
  ['catPistols', ['sparrow', 'wasp', 'deadeye']],
  ['catSmgs', ['rattler', 'hurricane']],
  ['catRifles', ['warden', 'tempest']],
  ['catShotguns', ['mule', 'thunder']],
  ['catSnipers', ['falcon', 'leviathan']],
  ['catArmor', ['lightarmor', 'heavyarmor']],
];

function setShop(open) {
  const player = round && round.agents.find((a) => a.isPlayer);
  shopOpen = !!open && !!player && player.alive && round.phase === 'freeze';
  hud.shop.style.display = shopOpen ? 'flex' : 'none';
  hud.shopBtn.setAttribute('aria-expanded', String(shopOpen));
  if (shopOpen) renderShop();
}

function shopBuy(itemId) {
  const player = round && round.agents.find((a) => a.isPlayer);
  if (player && buyItem(matchStats, round, player, itemId)) {
    renderShop();
    if (scoreOpen) renderScoreboard();
  }
}

function itemArt(id) {
  const art = window.SHOP_ART && window.SHOP_ART[id];
  return art ? `<svg viewBox="${art[0]}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${art[1]}</svg>` : '';
}

function renderShop() {
  const player = round && round.agents.find((a) => a.isPlayer);
  const row = player && matchStats[statKey(player)];
  if (!row) return;
  const infinite = round.infiniteCredits;
  const credits = infinite ? Infinity : row.credits;
  const item = (id) => {
    const w = WEAPONS[id];
    const ar = ARMORS[id];
    const price = w ? w.price : ar.price;
    const name = w ? w.name : labels[id === 'lightarmor' ? 'armorLight' : 'armorHeavy'];
    let owned;
    let refund = 0;
    if (w) {
      owned = player.weapon === id;
      if (player.bought.weapon) refund = WEAPONS[player.weapon].price;
    } else {
      owned = player.bought.armor ? player.bought.armor.id === id : player.armor >= ar.value;
      if (player.bought.armor) refund = ARMORS[player.bought.armor.id].price;
    }
    const poor = !owned && credits + refund < price;
    const tag = owned ? labels.shopOwned : price === 0 ? labels.shopFree : String(price);
    const extra = ar ? ` +${ar.value}` : '';
    return `<button type="button" class="it${owned ? ' own' : ''}${poor ? ' poor' : ''}" data-item="${id}">
      <span class="th">${itemArt(id)}</span><b>${escapeHtml(name)}${extra}</b><i>${escapeHtml(tag)}</i></button>`;
  };
  hud.shop.innerHTML = `<div class="panel" role="dialog" aria-label="${escapeHtml(labels.shopTitle)}">
    <header><h2>${escapeHtml(labels.shopTitle)}</h2><span class="cr">${escapeHtml(labels.credits)} ${infinite ? '∞' : credits}</span>
    <button type="button" class="x" data-close aria-label="✕">✕</button></header>
    <div class="cats">${SHOP_CATS.map(([cat, ids]) =>
      `<section><h3>${escapeHtml(labels[cat])}</h3>${ids.map(item).join('')}</section>`).join('')}</div>
    <p class="hint">${escapeHtml(labels.shopHint)}</p></div>`;
}

function setScoreboard(open) {
  scoreOpen = open;
  hud.score.style.display = open ? 'flex' : 'none';
  hud.scoreBtn.setAttribute('aria-expanded', String(open));
  if (open) renderScoreboard();
}

const escapeHtml = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Desenha o placar: seu time em cima, o adversário embaixo, cada um por pontos. */
function renderScoreboard() {
  if (!round) return;
  const allySide = round.playerSide || 'attack';
  const color = (team) => (team === 'attack' ? '#f0a040' : '#4aa8ff');
  const table = (squad, title, team) => {
    const rows = rankSquad(matchStats, squad).map((r, i) => `
      <tr class="${r.isPlayer ? 'me' : ''}">
        <td class="n">${i + 1}</td>
        <td><span class="ag ag-${escapeHtml(r.kind)}">${escapeHtml(AGENT_NAMES[r.kind] || r.kind)}</span></td>
        <td class="nm">${escapeHtml(r.name)}</td>
        <td class="pc">${r.score}</td><td>${r.k}</td><td>${r.d}</td><td>${r.a}</td>
        <td class="cr">${squad !== 'ally' ? '—' : round.infiniteCredits ? '∞' : r.credits}</td>
      </tr>`).join('');
    return `<section><h3 style="color:${color(team)}">${escapeHtml(title)}</h3><table>
      <thead><tr><th></th><th></th><th class="nm">${escapeHtml(labels.scorePlayer)}</th>
      <th class="pc">${escapeHtml(labels.scoreCombat)}</th><th>${escapeHtml(labels.scoreKills)}</th>
      <th>${escapeHtml(labels.scoreDeaths)}</th><th>${escapeHtml(labels.scoreAssists)}</th>
      <th class="cr">${escapeHtml(labels.scoreCredits)}</th></tr></thead>
      <tbody>${rows}</tbody></table></section>`;
  };
  hud.score.innerHTML = `<div class="panel"><h2>${escapeHtml(labels.scoreTitle)}</h2>` +
    table('ally', labels.scoreAllies, allySide) +
    table('enemy', labels.scoreEnemies, allySide === 'attack' ? 'defense' : 'attack') + '</div>';
}

function pushFeed(killer, victim) {
  const row = document.createElement('div');
  const color = (team) => (team === 'attack' ? '#f0a040' : '#4aa8ff');
  const killerSpan = document.createElement('span');
  // Sem matador = explosão da bomba.
  killerSpan.style.color = killer ? color(killer.team) : '#ff7a1a';
  killerSpan.textContent = killer ? killer.name : labels.bombKill;
  const victimSpan = document.createElement('span');
  victimSpan.style.color = color(victim.team);
  victimSpan.textContent = victim.name;
  row.append(killerSpan, ' ▸ ', victimSpan);
  hud.feed.prepend(row);
  while (hud.feed.children.length > 4) hud.feed.lastChild.remove();
  setTimeout(() => row.remove(), 5000);
}

let bannerTimer = 0;
function flashBanner(text, ms) {
  hud.banner.textContent = text;
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => { hud.banner.textContent = ''; }, ms);
}

function focusAgent() {
  if (!round) return null;
  const player = round.agents.find((a) => a.isPlayer);
  if (player && player.alive) return player;
  return round.agents.find((a) => a.alive && a.team === round.playerSide) ||
    round.agents.find((a) => a.alive) || player;
}

function updateCamera(lerp) {
  const focus = focusAgent();
  if (focus) {
    const tx = focus.x;
    const tz = focus.y;
    cameraTarget.x += (tx - cameraTarget.x) * lerp;
    cameraTarget.z += (tz - cameraTarget.z) * lerp;
  }
  camera.position.set(cameraTarget.x + CAMERA_OFFSET.x, CAMERA_OFFSET.y, cameraTarget.z + CAMERA_OFFSET.z);
  camera.lookAt(cameraTarget);
}

// ── Campo de força ────────────────────────────────────────────────
// Textura de hexágonos desenhada num canvas (sem arquivo de imagem).
function hexTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 56;
  const g = c.getContext('2d');
  g.strokeStyle = 'rgba(190, 235, 255, 0.95)';
  g.lineWidth = 2;
  const hex = (cx, cy, r) => {
    g.beginPath();
    for (let i = 0; i <= 6; i++) {
      const ang = (Math.PI / 3) * i;
      const x = cx + r * Math.cos(ang);
      const y = cy + r * Math.sin(ang);
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.stroke();
  };
  for (const [x, y] of [[16, 14], [48, 14], [0, 42], [32, 42], [64, 42], [16, 70], [48, 70], [16, -14], [48, -14]]) hex(x, y, 16);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createBarrier() {
  barrierGroup = new THREE.Group();
  barrierGroup.visible = false;
  const hex = hexTexture();
  const H = 1.7;
  for (const seg of DEFENSE_BARRIER) {
    const w = seg.x2 - seg.x1 + 1;
    const cx = (seg.x1 + seg.x2 + 1) / 2;
    const fieldMat = new THREE.MeshBasicMaterial({ color: 0x2f8fff, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false });
    const field = new THREE.Mesh(new THREE.PlaneGeometry(w, H), fieldMat);
    field.position.set(cx, H / 2, seg.y);
    const map = hex.clone();
    map.needsUpdate = true;
    map.repeat.set(w * 1.6, H * 1.6);
    const gridMat = new THREE.MeshBasicMaterial({
      map, color: 0x8fd8ff, transparent: true, opacity: 0.5, side: THREE.DoubleSide,
      depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const grid = new THREE.Mesh(new THREE.PlaneGeometry(w, H), gridMat);
    grid.position.set(cx, H / 2, seg.y + 0.01);
    // Bordas acesas embaixo e em cima.
    const edgeMat = new THREE.MeshBasicMaterial({ color: 0xa8e4ff });
    const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, 0.06), edgeMat);
    top.position.set(cx, H, seg.y);
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, 0.12), edgeMat);
    base.position.set(cx, 0.05, seg.y);
    barrierGroup.add(field, grid, top, base);
    barrierSegs.push({ seg, fieldMat, gridMat, map, flash: 0 });
  }
  scene.add(barrierGroup);
}

/** Alguém tentou atravessar: onda no ponto do toque e clarão no trecho. */
function spawnBarrierFx(ev) {
  let fx = barrierFx.find((f) => f.userData.life <= 0);
  if (!fx) {
    if (barrierFx.length >= 16) return;
    fx = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0xd2f1ff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    fx.add(new THREE.Mesh(new THREE.RingGeometry(0.1, 0.17, 6), mat));
    fx.add(new THREE.Mesh(new THREE.RingGeometry(0.05, 0.09, 6), mat));
    fx.userData.mat = mat;
    fx.userData.life = 0;
    scene.add(fx);
    barrierFx.push(fx);
  }
  fx.position.set(ev.x, 0.85, ev.y);
  fx.userData.life = 0.5;
  for (const b of barrierSegs) {
    if (ev.x >= b.seg.x1 - 0.5 && ev.x <= b.seg.x2 + 1.5 && Math.abs(ev.y - b.seg.y) < 1.1) b.flash = 1;
  }
}

function updateBarrier(dt) {
  if (!barrierGroup) return;
  const on = !!round && round.phase === 'freeze';
  barrierGroup.visible = on;
  barrierTime += dt;
  for (const b of barrierSegs) {
    b.flash = Math.max(0, b.flash - dt * 2.5);
    const pulse = 0.5 + 0.5 * Math.sin(barrierTime * 3);
    b.fieldMat.opacity = 0.22 + 0.06 * pulse + 0.35 * b.flash;
    b.gridMat.opacity = 0.4 + 0.15 * pulse + 0.5 * b.flash;
    b.map.offset.y = (barrierTime * 0.12) % 1;
  }
  for (const fx of barrierFx) {
    if (fx.userData.life <= 0) { fx.visible = false; continue; }
    fx.userData.life -= dt;
    const k = 1 - Math.max(0, fx.userData.life) / 0.5;
    fx.visible = true;
    fx.scale.setScalar(1 + k * 5);
    fx.children[1].scale.setScalar(1 + k * 3);
    fx.userData.mat.opacity = 0.95 * (1 - k);
  }
}

function syncScene(dt) {
  updateCamera(Math.min(1, dt * 8));
  updateBarrier(dt);
  for (const t of tracers) {
    if (t.userData.life <= 0) continue;
    t.userData.life -= dt;
    t.material.opacity = Math.max(0, t.userData.life / 0.07);
  }
  if (explosionMesh.userData.life > 0) {
    explosionMesh.userData.life -= dt;
    const k = 1 - Math.max(0, explosionMesh.userData.life) / 0.9;
    explosionMesh.scale.setScalar(0.5 + k * (CONFIG.bombRadius - 0.5));
    explosionMesh.material.opacity = 0.85 * (1 - k);
    explosionMesh.visible = explosionMesh.userData.life > 0;
  }
  if (!round) return;
  const myTeam = round.playerSide;
  for (const model of agentModels.values()) model.visible = false;
  round.agents.forEach((a, i) => {
    let m = agentMeshes[i];
    const model = agentModels.get(a.team + ':' + a.kind);
    if (model) {
      m.visible = false;
      m = model;
      // Arma comprada na mão do boneco (uma ou duas mãos conforme o tipo).
      if (model.userData.weaponId !== a.weapon && AgentModels.equip) AgentModels.equip(model, a.weapon);
    }
    const visible = a.team === myTeam || !a.alive || visibleToTeam(world, round, myTeam, a);
    m.visible = visible;
    const ring = teamRings[i];
    ring.visible = visible && a.alive && !a.isPlayer;
    if (ring.visible) {
      ring.material = ring.userData.mats[a.team];
      ring.position.set(a.x, 0.02, a.y);
    }
    if (!visible) return;
    m.position.set(a.x, a.alive ? 0 : 0.15, a.y);
    m.rotation.set(a.alive ? 0 : Math.PI / 2, Math.PI / 2 - a.angle, 0, 'YXZ');
    if (m.userData.bodyMat) m.userData.bodyMat.color.setHex(a.alive ? COLORS[a.team] : 0x4a4a4a);
    m.userData.pack.visible = a.alive && a.hasBomb;
    if (m.userData.animate) {
      // Velocidade medida pelo deslocamento: anima a caminhada sem tocar na simulação.
      const prev = m.userData.prev || (m.userData.prev = { x: a.x, y: a.y });
      const dist = Math.hypot(a.x - prev.x, a.y - prev.y);
      const speed = dt > 0 && dist < 1 ? dist / dt : 0;
      prev.x = a.x; prev.y = a.y;
      m.userData.animate(dt, speed, a.alive);
    }
  });
  const player = round.agents.find((a) => a.isPlayer);
  playerRing.visible = !!player && player.alive;
  if (player) playerRing.position.set(player.x, 0.02, player.y);

  const bomb = round.bomb;
  bombMesh.visible = bomb.state === 'dropped' || bomb.state === 'planted' || bomb.state === 'defused';
  bombMesh.position.set(bomb.x, 0.09, bomb.y);
  const blink = bomb.state === 'planted' && Math.floor(performance.now() / (bomb.timer < 10 ? 150 : 450)) % 2 === 0;
  bombMesh.material.emissive.setHex(blink ? 0xff2200 : 0x000000);
}

function setText(key, el, text) {
  if (hudCache[key] === text) return;
  hudCache[key] = text;
  el.textContent = text;
}

function format(template, values) {
  return template.replace(/\{(\w+)\}/g, (_, k) => (values[k] != null ? values[k] : ''));
}

function formatTime(t) {
  const s = Math.ceil(t);
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

function updateHud() {
  if (!round) return;
  const bomb = round.bomb;
  const player = round.agents.find((a) => a.isPlayer);
  const planted = bomb.state === 'planted';
  const timerValue = round.phase === 'freeze' ? round.freeze : planted ? bomb.timer : round.time;
  setText('timer', hud.timer, formatTime(timerValue));
  const timerClass = planted ? 'bomb' : '';
  if (hudCache.timerClass !== timerClass) { hudCache.timerClass = timerClass; hud.timer.className = timerClass; }

  for (const team of TEAMS) {
    const alive = aliveCount(round, team);
    if (hudCache['alive' + team] !== alive) {
      hudCache['alive' + team] = alive;
      [...hud['alive-' + team].children].forEach((s, i) => { s.className = i < alive ? 'on' : ''; });
    }
  }

  let objective;
  const siteName = bomb.site || round.plan;
  if (round.playerSide === 'attack') {
    if (planted) objective = format(labels.objectiveProtect, { site: siteName });
    else if (bomb.state === 'dropped') objective = bomb.fresh ? labels.bombPickup : labels.bombDropped;
    else if (player && player.hasBomb) objective = format(labels.objectiveAttack, { site: round.plan });
    else objective = format(labels.objectiveAttackSupport, { site: round.plan });
  } else {
    objective = planted ? format(labels.objectiveDefuse, { site: siteName }) : labels.objectiveDefense;
  }
  setText('objective', hud.objective, objective);
  // Botão de soltar a bomba: só para quem está com ela.
  const carrying = !!player && player.alive && player.hasBomb && round.phase === 'live';
  if (hudCache.drop !== carrying) {
    hudCache.drop = carrying;
    hud.drop.style.display = carrying ? 'flex' : 'none';
  }
  // Botão da loja só na fase de compra; a loja fecha quando o round começa.
  const buying = round.phase === 'freeze' && !!player && player.alive;
  if (hudCache.shopBtn !== buying) {
    hudCache.shopBtn = buying;
    hud.shopBtn.style.display = buying ? 'flex' : 'none';
  }
  if (shopOpen && !buying) setShop(false);

  let center = '';
  let progress = -1;
  if (round.phase === 'freeze') center = labels.freeze;
  else if (player && !player.alive && round.phase !== 'ended') {
    const f = focusAgent();
    center = f && f.alive ? format(labels.spectating, { name: f.name }) : '';
  }
  if (bomb.state === 'carried' && bomb.plantProgress > 0 && bomb.carrierId === player?.id) {
    center = labels.planting;
    progress = bomb.plantProgress / CONFIG.plantTime;
  } else if (planted && bomb.defuseProgress > 0 && bomb.defuserId === player?.id) {
    center = labels.defusing;
    progress = bomb.defuseProgress / CONFIG.defuseTime;
  }
  setText('center', hud['center-text'], center);
  hud.progress.style.display = progress >= 0 ? 'block' : 'none';
  if (progress >= 0) hud.progress.firstChild.style.width = Math.min(100, progress * 100) + '%';

  const me = player ? matchStats[statKey(player)] : null;
  if (me) {
    // No tempo de preparação mostra quanto entrou no round anterior.
    const gain = round.phase === 'freeze' && me.shownGain > 0 ? '  +' + me.shownGain : '';
    setText('credits', hud.credits, labels.credits + ' ' + (round.infiniteCredits ? '∞' : me.credits + gain));
  }
  if (player) {
    // Canto de baixo: vida, colete (sempre, mesmo zerado) e a arma equipada.
    const hp = Math.max(0, Math.ceil(player.hp));
    const armor = Math.max(0, Math.ceil(player.armor));
    const w = weaponOf(player);
    const vitals = player.alive ? hp + '|' + armor + '|' + player.weapon + '|' + labels.armor : '';
    if (hudCache.vitals !== vitals) {
      hudCache.vitals = vitals;
      hud.hp.innerHTML = !player.alive ? '' :
        `<span class="v hp">✚ ${hp}</span>` +
        `<span class="v ar${armor > 0 ? '' : ' off'}" aria-label="${escapeHtml(labels.armor)}">◈ ${armor}</span>` +
        `<span class="v wp">${itemArt(player.weapon)}<b>${escapeHtml(w.name.toUpperCase())}</b></span>`;
    }
    setText('ammo', hud.ammo, !player.alive ? '' : player.reload > 0 ? labels.reloading : player.ammo + ' / ' + w.mag);
  }
  const action = player ? actionFor(world, round, player) : null;
  const showAction = !!action;
  if (hudCache.actionShown !== showAction) {
    hudCache.actionShown = showAction;
    hud.action.style.display = showAction ? 'flex' : 'none';
    if (!showAction) input.action = false;
  }
  if (action) setText('actionLabel', hud.action, action === 'plant' ? labels.plant : labels.defuse);
  hud.action.classList.toggle('active', input.action);
}

// ── Controles (tudo no JS: o caminho quente nunca cruza a ponte) ────
const STICK_RADIUS = 55;

function bindInput() {
  container.addEventListener('pointerdown', onPointerDown);
  container.addEventListener('pointermove', onPointerMove);
  container.addEventListener('pointerup', onPointerUp);
  container.addEventListener('pointercancel', onPointerUp);
  container.addEventListener('contextmenu', (e) => e.preventDefault());

  const hold = (el, on, off) => {
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); el.setPointerCapture(e.pointerId); on(); });
    el.addEventListener('pointerup', (e) => { e.stopPropagation(); off(); });
    el.addEventListener('pointercancel', (e) => { e.stopPropagation(); off(); });
  };
  hold(hud.action, () => { input.action = true; }, () => { input.action = false; });
  hold(hud.reload, () => { input.reload = true; }, () => {});
  hold(hud.drop, () => { input.drop = true; }, () => {});
  // Placar: toque no ícone abre/fecha; toque no painel fecha. Tab no teclado.
  hold(hud.scoreBtn, () => setScoreboard(!scoreOpen), () => {});
  hud.score.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); setScoreboard(false); });
  // Loja: só na fase de compra. Toque num item compra (ou vende); fora do painel fecha.
  hold(hud.shopBtn, () => setShop(!shopOpen), () => {});
  hud.shop.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const el = e.target && e.target.closest ? e.target.closest('[data-item],[data-close],.panel') : null;
    if (!el || el.dataset.close != null) { setShop(false); return; }
    if (el.dataset.item) shopBuy(el.dataset.item);
  });

  window.addEventListener('keydown', (e) => {
    input.keys.add(e.code);
    if (e.code === 'KeyR') input.reload = true;
    if (e.code === 'KeyG') input.drop = true;
    if (e.code === 'Tab') { e.preventDefault(); setScoreboard(true); }
    if (e.code === 'KeyB' && !e.repeat) setShop(!shopOpen);
  });
  window.addEventListener('keyup', (e) => {
    input.keys.delete(e.code);
    if (e.code === 'Tab') setScoreboard(false);
  });
  window.addEventListener('blur', clearInput);
}

function onPointerDown(e) {
  e.preventDefault();
  if (e.pointerType === 'mouse') {
    input.mouse = { x: e.clientX, y: e.clientY, down: e.button === 0 };
    return;
  }
  container.setPointerCapture(e.pointerId);
  const rect = container.getBoundingClientRect();
  const role = e.clientX - rect.left < rect.width / 2 ? 'move' : 'aim';
  for (const p of input.pointers.values()) if (p.role === role) return; // um dedo por stick
  const p = { role, ox: e.clientX, oy: e.clientY, vx: 0, vy: 0, left: rect.left, top: rect.top };
  input.pointers.set(e.pointerId, p);
  const el = role === 'move' ? hud.stickMove : hud.stickAim;
  el.style.left = e.clientX - rect.left + 'px';
  el.style.top = e.clientY - rect.top + 'px';
  el.style.display = 'block';
  el.firstChild.style.transform = '';
}

function onPointerMove(e) {
  if (e.pointerType === 'mouse') {
    if (input.mouse) { input.mouse.x = e.clientX; input.mouse.y = e.clientY; } else input.mouse = { x: e.clientX, y: e.clientY, down: false };
    return;
  }
  const p = input.pointers.get(e.pointerId);
  if (!p) {
    // Dedo que já estava na tela quando o round virou (o clearInput do
    // startRound o soltou): volta a valer como um toque novo, de onde está.
    // Sem isso o jogador ficava parado até tirar o dedo e tocar de novo.
    if (round && !paused && e.buttons !== 0) onPointerDown(e);
    return;
  }
  let dx = e.clientX - p.ox;
  let dy = e.clientY - p.oy;
  const d = Math.hypot(dx, dy);
  if (d > STICK_RADIUS) { dx *= STICK_RADIUS / d; dy *= STICK_RADIUS / d; }
  p.vx = dx / STICK_RADIUS;
  p.vy = dy / STICK_RADIUS;
  const el = p.role === 'move' ? hud.stickMove : hud.stickAim;
  el.firstChild.style.transform = `translate(${dx}px, ${dy}px)`;
}

function onPointerUp(e) {
  if (e.pointerType === 'mouse') {
    if (input.mouse) input.mouse.down = false;
    return;
  }
  const p = input.pointers.get(e.pointerId);
  if (!p) return;
  input.pointers.delete(e.pointerId);
  (p.role === 'move' ? hud.stickMove : hud.stickAim).style.display = 'none';
}

function clearInput() {
  input.pointers.clear();
  input.keys.clear();
  input.action = false;
  input.reload = false;
  input.drop = false;
  if (input.mouse) input.mouse.down = false;
  if (hud.stickMove) { hud.stickMove.style.display = 'none'; hud.stickAim.style.display = 'none'; }
}

function readInput() {
  let sx = 0;
  let sy = 0;
  let aim = null;
  let fire = false;
  for (const p of input.pointers.values()) {
    if (p.role === 'move') { sx = p.vx; sy = p.vy; }
    if (p.role === 'aim' && Math.hypot(p.vx, p.vy) > 0.2) {
      const v = screenToWorldVector(p.vx, p.vy);
      aim = Math.atan2(v.y, v.x);
      fire = Math.hypot(p.vx, p.vy) > 0.55;
    }
  }
  const k = input.keys;
  if (k.has('KeyW') || k.has('ArrowUp')) sy -= 1;
  if (k.has('KeyS') || k.has('ArrowDown')) sy += 1;
  if (k.has('KeyA') || k.has('ArrowLeft')) sx -= 1;
  if (k.has('KeyD') || k.has('ArrowRight')) sx += 1;
  const player = round && round.agents.find((a) => a.isPlayer);
  if (input.mouse && player) {
    const rect = container.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((input.mouse.x - rect.left) / rect.width) * 2 - 1,
      -((input.mouse.y - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(ndc, camera);
    const hit = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(groundPlane, hit)) aim = Math.atan2(hit.z - player.y, hit.x - player.x);
    if (input.mouse.down) fire = true;
  }
  const move = screenToWorldVector(sx, sy);
  const mag = Math.hypot(move.x, move.y);
  if (mag > 1) { move.x /= mag; move.y /= mag; }
  return { move, aim, fire, action: input.action || k.has('KeyE'), reload: input.reload, drop: input.drop };
}

// ── Comandos Flutter → JS (validam tudo, ignoram o desconhecido) ────
function startRound(payload) {
  const id = payload?.roundId;
  const side = payload?.playerSide;
  if (!Number.isInteger(id) || (side !== 'attack' && side !== 'defense')) return;
  // Opcional: agente do jogador. Fica valendo para os próximos rounds.
  if (AGENT_KINDS.includes(payload.playerAgent)) chosenAgent = payload.playerAgent;
  clearTimeout(standaloneTimer);
  // Partida nova (round 1 da partida, ou id 1 fora do app): zera placar,
  // créditos e equipamento; o primeiro round tem fase de compra mais longa.
  const matchRound = payload.matchRound;
  const newMatch = matchRound === 1 || (!Number.isInteger(matchRound) && id === 1);
  if (newMatch) matchStats = {};
  const economy = economyFor(matchRound);
  if (economy.reset) resetEconomy(matchStats);
  round = createRound(world, {
    id, playerSide: side, playerAgent: chosenAgent, rng: Math.random, playerName: labels.you,
    freeze: newMatch ? CONFIG.firstFreezeTime : CONFIG.freezeTime,
    loadouts: loadoutsFrom(matchStats),
    infiniteCredits: economy.infinite,
  });
  startRoundEconomy(matchStats);
  ensureStats(matchStats, round);
  botBuy(matchStats, round);
  setShop(true);
  if (scoreOpen) renderScoreboard();
  for (const model of agentModels.values()) delete model.userData.prev;
  for (const t of tracers) { t.userData.life = 0; t.material.opacity = 0; }
  explosionMesh.userData.life = 0;
  explosionMesh.visible = false;
  hud.feed.textContent = '';
  hud.banner.textContent = '';
  Object.keys(hudCache).forEach((k) => delete hudCache[k]);
  clearInput();
  const focus = focusAgent();
  if (focus) cameraTarget.set(focus.x, 0, focus.y);
  paused = false;
  startLoop();
}

function pause() {
  paused = true;
  clearInput();
  stopLoop();
}

function resume() {
  if (!paused) return;
  paused = false;
  startLoop();
}

function setLabels(payload) {
  if (!payload || typeof payload !== 'object') return;
  for (const key of Object.keys(labels)) {
    if (typeof payload[key] === 'string') labels[key] = payload[key];
  }
  if (hud.scoreBtn) hud.scoreBtn.setAttribute('aria-label', labels.scoreButton);
  if (hud.shopBtn) hud.shopBtn.setAttribute('aria-label', labels.shopButton);
  if (hud.drop) hud.drop.textContent = labels.dropBomb;
  if (scoreOpen) renderScoreboard();
  if (shopOpen) renderShop();
  Object.keys(hudCache).forEach((k) => delete hudCache[k]);
}

// ── Fim do arquivo: mantenha SEMPRE nesta forma (ver guia, seção 10) ──
try {
  initializeScene();
  window.App = Object.freeze({ startRound, pause, resume, setLabels });
  postMessage('ready');
} catch (error) {
  postMessage('error', { message: String(error) });
}
