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
  freezeTime: 4,
  roundTime: 100,
  bombTime: 40,
  plantTime: 3,
  defuseTime: 5,
  defuseRange: 1.3,
  pickupRange: 0.8,
  agentRadius: 0.32,
  hitRadius: 0.42,
  playerSpeed: 3.4,
  botSpeed: 3.1,
  hp: 100,
  damage: 26,
  fireInterval: 0.12,
  magSize: 25,
  reloadTime: 2,
  range: 18,
  viewRange: 16,
  botFov: 1.9,
  // Visão (névoa de guerra): meio-ângulo do cone do jogador e raio em que
  // qualquer agente percebe o que está colado nele, mesmo de costas.
  playerFov: 1.05,
  nearSense: 2.5,
  // Som: atravessa paredes. Um passo a cada `stepDistance` andados.
  stepDistance: 1.4,
  stepHearRange: 9,
  shotHearRange: 15,
  botReaction: 0.45,
  botTurnRate: 7,
  botSpread: 0.075,
  playerSpread: 0.03,
  moveSpreadBonus: 0.05,
  aimAssist: 0.16,
  intelTtl: 8,
});

const TEAMS = ['attack', 'defense'];
// Os 5 agentes: cada equipe tem um de cada (o jogador escolhe o dele).
const AGENT_KINDS = ['faisca', 'arpao', 'aurora', 'nevoa', 'ferrolho'];
const BOT_NAMES = {
  attack: ['Raposa', 'Lobo', 'Corvo', 'Tigre', 'Falcão'],
  defense: ['Urso', 'Cobra', 'Gavião', 'Pantera', 'Touro'],
};

// ── Mapa ───────────────────────────────────────────────────────────
// Uma grade de tiles é a única fonte da verdade: gera a malha, a colisão,
// o A* e a linha de visão. Tema: porto industrial.
// Sólidos (bloqueiam passagem, tiro e visão): '#' prédio, 'x' caixa,
// 'o' barril, 'n' contêiner.
// Chão: '.' concreto, ',' asfalto, '=' chapa de aço, '~' terra,
// 'A'/'B' bomb sites, 'T' spawn do ataque, 'C' spawn da defesa.
const SOLID_TILES = '#xon';
const FLOOR_TILES = '.,=~ABTC';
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
  const put = (c, list) => list.forEach(([x, y]) => { g[y][x] = c; });
  // Portaria (spawn da defesa) e cais norte, que liga A ↔ portaria ↔ B.
  rect(20, 2, 8, 4);
  rect(21, 2, 6, 2, 'C');
  rect(13, 3, 22, 2);
  // Site A: pátio de contêineres (asfalto). Site B: armazém (chapa de aço).
  rect(3, 3, 11, 9, ',');
  rect(4, 4, 8, 6, 'A');
  rect(34, 3, 11, 9, '=');
  rect(36, 4, 8, 6, 'B');
  // Garagem (spawn do ataque).
  rect(20, 25, 8, 5, ',');
  rect(21, 27, 6, 2, 'T');
  // Rota oeste: beco de terra da garagem até o pátio A.
  rect(4, 27, 17, 2, '~');
  rect(4, 11, 3, 18, '~');
  // Centro: corredor, praça e passagem para a portaria.
  rect(22, 16, 4, 10);
  rect(17, 12, 14, 5, ',');
  rect(18, 5, 2, 7);
  // Atalho da praça para a lateral leste do pátio A.
  rect(14, 13, 4, 2, ',');
  rect(14, 10, 2, 5, ',');
  // Galpões do B: da garagem para leste, sobem, sala e entrada do armazém.
  rect(27, 27, 16, 2, '=');
  rect(40, 18, 3, 11, '=');
  rect(35, 17, 9, 5, '=');
  rect(38, 11, 3, 7, '=');
  // Praça → galpões.
  rect(30, 15, 6, 3, ',');
  // Cobertura: caixas, contêineres e barris.
  put('x', [[5, 4], [11, 9], [42, 8], [42, 9], [20, 14], [27, 13], [5, 22], [37, 19], [20, 25]]);
  put('n', [[7, 6], [8, 6], [7, 7], [38, 6], [39, 6]]);
  put('o', [[12, 4], [16, 3], [31, 4], [27, 5], [6, 18], [4, 14], [12, 27], [34, 28], [29, 15],
    [25, 13], [36, 21], [43, 21], [27, 25], [25, 23], [41, 25]]);
  return g.map((row) => row.join(''));
}

function createWorld(rows) {
  const height = rows.length;
  const width = rows[0].length;
  const solid = new Uint8Array(width * height);
  const sites = { A: [], B: [] };
  const spawns = { attack: [], defense: [] };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const c = rows[y][x];
      if (SOLID_TILES.includes(c)) solid[y * width + x] = 1;
      if (c === 'A' || c === 'B') sites[c].push({ x, y });
      if (c === 'T') spawns.attack.push({ x, y });
      if (c === 'C') spawns.defense.push({ x, y });
    }
  }
  return { rows, width, height, solid, sites, spawns };
}

function isSolidTile(world, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= world.width || ty >= world.height) return true;
  return world.solid[ty * world.width + tx] === 1;
}

/** Caractere do piso em (x, y) — define o som do passo — ou null fora do mapa. */
function floorAt(world, x, y) {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= world.width || ty >= world.height) return null;
  return world.rows[ty][tx];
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
      if (!isSolidTile(world, tx, ty)) continue;
      const nx = Math.max(tx, Math.min(x, tx + 1));
      const ny = Math.max(ty, Math.min(y, ty + 1));
      if ((x - nx) ** 2 + (y - ny) ** 2 < r * r) return true;
    }
  }
  return false;
}

function moveAgent(world, a, dx, dy) {
  const r = CONFIG.agentRadius;
  if (!collides(world, a.x + dx, a.y, r)) a.x += dx;
  if (!collides(world, a.x, a.y + dy, r)) a.y += dy;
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

function createAgent(id, team, tile, isPlayer, name, kind) {
  return {
    id,
    team,
    name,
    kind,
    isPlayer,
    x: tile.x + 0.5,
    y: tile.y + 0.5,
    angle: Math.atan2(MAP_H / 2 - tile.y, MAP_W / 2 - tile.x),
    hp: CONFIG.hp,
    alive: true,
    ammo: CONFIG.magSize,
    reload: 0,
    cooldown: 0,
    hasBomb: false,
    moving: false,
    wantsAction: false,
    stepAcc: 0,
    bot: isPlayer ? null : {
      role: null, hold: null, siteGoal: null, guardGoal: null,
      goalKey: null, path: null, pathIdx: 0,
      targetId: null, reaction: 0, think: 0, stuck: 0, lastX: 0, lastY: 0,
    },
  };
}

/**
 * Agentes de uma equipe na ordem dos spawns: o escolhido pelo jogador vem
 * primeiro; os demais giram a cada round (sem usar o rng, para não mudar
 * a simulação).
 */
function teamKinds(first, roundId, teamIndex) {
  const k = AGENT_KINDS.length;
  const shift = ((roundId || 0) + teamIndex * 2) % k;
  const rotated = AGENT_KINDS.map((_, i) => AGENT_KINDS[(i + shift) % k]);
  if (!first) return rotated;
  return [first, ...rotated.filter((kind) => kind !== first)];
}

/**
 * Cria um round novo. `options`: { id, playerSide, playerAgent, rng }.
 * Ids dos agentes = índice em `agents` (0–4 ataque, 5–9 defesa).
 */
function createRound(world, options) {
  const rng = options.rng || Math.random;
  const agents = [];
  const playerAgent = AGENT_KINDS.includes(options.playerAgent) ? options.playerAgent : AGENT_KINDS[0];
  TEAMS.forEach((team, teamIndex) => {
    const tiles = shuffle(world.spawns[team], rng).slice(0, 5);
    const names = BOT_NAMES[team];
    const kinds = teamKinds(team === options.playerSide ? playerAgent : null, options.id, teamIndex);
    tiles.forEach((tile, i) => {
      // playerSide null = só bots (testes e simulação).
      const isPlayer = team === options.playerSide && i === 0;
      agents.push(createAgent(agents.length, team, tile, isPlayer, isPlayer ? options.playerName || 'Você' : names[i], kinds[i]));
    });
  });
  const plan = rng() < 0.5 ? 'A' : 'B';
  const attackers = agents.filter((a) => a.team === 'attack');
  const carrier = attackers.find((a) => a.isPlayer) || pick(attackers, rng);
  carrier.hasBomb = true;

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
    freeze: CONFIG.freezeTime,
    time: CONFIG.roundTime,
    elapsed: 0,
    plan,
    agents,
    bomb: {
      state: 'carried', carrierId: carrier.id, x: carrier.x, y: carrier.y, site: null,
      timer: 0, plantProgress: 0, defuseProgress: 0, defuserId: null,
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

function applyDamage(round, shooter, target) {
  if (!target.alive) return;
  target.hp -= CONFIG.damage;
  if (target.bot && target.bot.targetId == null) {
    target.angle = Math.atan2(shooter.y - target.y, shooter.x - target.x);
    target.bot.think = 0;
  }
  if (target.hp > 0) return;
  target.hp = 0;
  target.alive = false;
  target.wantsAction = false;
  target.moving = false;
  round.intel[target.team] = { x: shooter.x, y: shooter.y, t: round.elapsed };
  if (target.hasBomb) {
    target.hasBomb = false;
    const bomb = round.bomb;
    bomb.state = 'dropped';
    bomb.carrierId = null;
    bomb.x = target.x;
    bomb.y = target.y;
    bomb.plantProgress = 0;
  }
  round.events.push({ type: 'kill', killerId: shooter.id, victimId: target.id });
}

function startReload(a) {
  if (a.reload > 0 || a.ammo >= CONFIG.magSize) return;
  a.reload = CONFIG.reloadTime;
}

function traceShot(world, round, shooter, angle) {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let bestT = raycastWall(world, shooter.x, shooter.y, dx, dy, CONFIG.range);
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
  if (!a.alive || a.reload > 0 || a.cooldown > 0) return false;
  if (a.ammo <= 0) { startReload(a); return false; }
  a.ammo--;
  a.cooldown = CONFIG.fireInterval;
  const shot = traceShot(world, round, a, a.angle + (rng() - 0.5) * 2 * spread);
  round.events.push({
    type: 'shot', id: a.id, team: a.team, x0: a.x, y0: a.y,
    x1: a.x + shot.dx * shot.dist, y1: a.y + shot.dy * shot.dist,
  });
  if (shot.target) applyDamage(round, a, shot.target);
  if (a.ammo === 0) startReload(a);
  return true;
}

/** Meio-ângulo do cone de visão do agente (o jogador enxerga mais estreito que os bots). */
function fovOf(a) {
  return a.isPlayer ? CONFIG.playerFov : CONFIG.botFov;
}

/**
 * `viewer` enxerga o ponto (x, y)? Dentro do alcance, sem parede no meio e
 * dentro do cone de visão — ou colado nele (`nearSense`), mesmo de costas.
 * `halfFov` null ignora o cone (visão 360°).
 */
function canSee(world, viewer, x, y, halfFov) {
  const d = Math.hypot(x - viewer.x, y - viewer.y);
  if (d > CONFIG.viewRange) return false;
  if (halfFov != null && d > CONFIG.nearSense &&
      Math.abs(angleDiff(viewer.angle, Math.atan2(y - viewer.y, x - viewer.x))) > halfFov) return false;
  return lineOfSight(world, viewer.x, viewer.y, x, y);
}

function visibleEnemies(world, round, a, useFov) {
  const out = [];
  for (const e of round.agents) {
    if (!e.alive || e.team === a.team) continue;
    if (canSee(world, a, e.x, e.y, useFov ? CONFIG.botFov : null)) out.push({ e, d: Math.hypot(e.x - a.x, e.y - a.y) });
  }
  out.sort((p, q) => p.d - q.d);
  return out.map((p) => p.e);
}

/**
 * Algum agente vivo de `team` enxerga `target`? Visão compartilhada pela
 * equipe, cada um com o seu cone (usado pela névoa de guerra da cena).
 */
function visibleToTeam(world, round, team, target) {
  for (const a of round.agents) {
    if (!a.alive || a.team !== team) continue;
    if (canSee(world, a, target.x, target.y, fovOf(a))) return true;
  }
  return false;
}

/**
 * Quinas da grade onde o contorno das paredes muda de direção (vértice com
 * 1 ou 3 tiles sólidos em volta, ou 2 na diagonal). Calculado uma vez por mundo.
 */
function wallCorners(world) {
  if (world.corners) return world.corners;
  const out = [];
  for (let vy = 1; vy < world.height; vy++) {
    for (let vx = 1; vx < world.width; vx++) {
      const a = isSolidTile(world, vx - 1, vy - 1);
      const b = isSolidTile(world, vx, vy - 1);
      const c = isSolidTile(world, vx - 1, vy);
      const d = isSolidTile(world, vx, vy);
      const n = a + b + c + d;
      if (n === 1 || n === 3 || (n === 2 && a === d)) out.push({ x: vx, y: vy });
    }
  }
  world.corners = out;
  return out;
}

/**
 * Contorno exato da área que o agente enxerga, ordenado pelo ângulo: raios
 * uniformes no arco (a cada `arcStep` rad) mais dois raios rentes a cada
 * quina de parede ao alcance, para a sombra sair reta e sem serrilhado.
 * halfFov = π dá o círculo inteiro. Não inclui a origem.
 */
function visionShape(world, x, y, angle, halfFov, range, arcStep = 0.04) {
  const rel = [];
  const n = Math.max(2, Math.ceil((2 * halfFov) / arcStep));
  for (let i = 0; i <= n; i++) rel.push(-halfFov + (2 * halfFov * i) / n);
  const eps = 1e-4;
  for (const c of wallCorners(world)) {
    const dx = c.x - x;
    const dy = c.y - y;
    if (Math.abs(dx) > range || Math.abs(dy) > range || dx * dx + dy * dy > range * range) continue;
    const r = angleDiff(angle, Math.atan2(dy, dx));
    if (r - eps >= -halfFov) rel.push(r - eps);
    if (r + eps <= halfFov) rel.push(r + eps);
  }
  rel.sort((p, q) => p - q);
  const pts = [];
  for (const r of rel) {
    const dx = Math.cos(angle + r);
    const dy = Math.sin(angle + r);
    const d = raycastWall(world, x, y, dx, dy, range);
    pts.push({ x: x + dx * d, y: y + dy * d });
  }
  return pts;
}

/**
 * `listener` ouve o evento de som (`shot` ou `step`) sem ver quem o fez?
 * Som atravessa parede; só conta inimigo fora da visão da equipe.
 */
function hearsSound(world, round, listener, ev) {
  if (!listener || ev.team === listener.team) return false;
  const range = ev.type === 'shot' ? CONFIG.shotHearRange : ev.type === 'step' ? CONFIG.stepHearRange : 0;
  const x = ev.type === 'shot' ? ev.x0 : ev.x;
  const y = ev.type === 'shot' ? ev.y0 : ev.y;
  if (Math.hypot(x - listener.x, y - listener.y) > range) return false;
  const source = round.agents[ev.id];
  return !(source && source.alive && visibleToTeam(world, round, listener.team, source));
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
    if (bomb.state === 'dropped' && nearestBotTo(round, 'attack', bomb) === a) return { x: bomb.x, y: bomb.y };
    if (bomb.state === 'planted') {
      if (!b.guardGoal) b.guardGoal = guardSpot(world, bomb, rng);
      return b.guardGoal;
    }
    return { x: b.siteGoal.x + 0.5, y: b.siteGoal.y + 0.5 };
  }
  if (bomb.state === 'planted') return { x: bomb.x, y: bomb.y };
  // Rotação: com contato recente longe do seu ponto, vai para o ponto de
  // defesa mais próximo do contato (não corre direto para o inimigo).
  const intel = round.intel.defense;
  if (intel && round.elapsed - intel.t < CONFIG.intelTtl &&
      Math.hypot(b.hold.x - intel.x, b.hold.y - intel.y) > 10) {
    let best = b.hold;
    let bestD = Infinity;
    for (const list of Object.values(DEFENSE_HOLDS)) {
      for (const p of list) {
        const d = Math.hypot(p.x - intel.x, p.y - intel.y);
        if (d < bestD) { bestD = d; best = p; }
      }
    }
    return { x: best.x + 0.5, y: best.y + 0.5 };
  }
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

  const target = b.targetId != null ? round.agents[b.targetId] : null;
  a.wantsAction = false;
  if (target && target.alive) {
    b.reaction -= dt;
    a.moving = false;
    const desired = Math.atan2(target.y - a.y, target.x - a.x);
    a.angle = rotateToward(a.angle, desired, CONFIG.botTurnRate * dt);
    if (b.reaction <= 0 && Math.abs(angleDiff(a.angle, desired)) < 0.12) {
      tryFire(world, round, a, rng, CONFIG.botSpread);
    }
    return;
  }
  if (actionFor(world, round, a)) {
    a.wantsAction = true;
    a.moving = false;
    return;
  }
  if (a.ammo < CONFIG.magSize * 0.4) startReload(a);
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
      if (a.alive && a.team === 'attack' && Math.hypot(a.x - bomb.x, a.y - bomb.y) <= CONFIG.pickupRange) {
        a.hasBomb = true;
        bomb.state = 'carried';
        bomb.carrierId = a.id;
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
    round.events.push({ type: 'exploded', x: bomb.x, y: bomb.y });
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
    round.freeze -= dt;
    if (round.freeze <= 0) round.phase = 'live';
    return;
  }
  round.elapsed += dt;
  if (round.bomb.state !== 'planted') round.time = Math.max(0, round.time - dt);
  for (const a of round.agents) {
    if (!a.alive) continue;
    a.cooldown = Math.max(0, a.cooldown - dt);
    if (a.reload > 0) {
      a.reload -= dt;
      if (a.reload <= 0) { a.reload = 0; a.ammo = CONFIG.magSize; }
    }
  }
  for (const a of round.agents) {
    if (!a.alive) continue;
    const px = a.x;
    const py = a.y;
    if (a.isPlayer) applyPlayer(world, round, a, input, dt, rng);
    else updateBot(world, round, a, dt, rng);
    // Passos: quem anda faz barulho (só o deslocamento próprio, não o empurrão).
    if (a.moving) {
      a.stepAcc += Math.hypot(a.x - px, a.y - py);
      if (a.stepAcc >= CONFIG.stepDistance) {
        a.stepAcc -= CONFIG.stepDistance;
        round.events.push({ type: 'step', id: a.id, team: a.team, x: a.x, y: a.y });
      }
    }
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
let playerRing = null;
// Névoa de guerra: canvas do tamanho do mapa, escuro onde a equipe não vê.
// O canvas guarda só a máscara (branco = visível); a cor e a borda suave
// saem de um shader, que desfoca a máscara na GPU (igual em Android e iOS).
const FOG_PX = 10;
const FOG_ALPHA = 0.72;
const FOG_VERT = `varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FOG_FRAG = `uniform sampler2D uMask;
uniform vec2 uTexel;
uniform vec3 uColor;
uniform float uAlpha;
varying vec2 vUv;
float at(vec2 o) { return texture2D(uMask, vUv + o * uTexel).r; }
void main() {
  float m = at(vec2(0.0)) * 0.2;
  m += (at(vec2(2.0, 0.0)) + at(vec2(-2.0, 0.0)) + at(vec2(0.0, 2.0)) + at(vec2(0.0, -2.0))) * 0.12;
  m += (at(vec2(1.6, 1.6)) + at(vec2(-1.6, -1.6)) + at(vec2(1.6, -1.6)) + at(vec2(-1.6, 1.6))) * 0.08;
  gl_FragColor = vec4(uColor, uAlpha * (1.0 - smoothstep(0.0, 1.0, m)));
}`;
let fog = null; // { canvas, ctx, texture, mesh }
const soundPings = [];
// Contorno de visão por agente: só recalcula quando ele anda ou gira.
const visionCache = new Map();
const agentModels = new Map(); // 'equipe:agente' → modelo 3D (agent_models.js)
const teamRings = [];
let chosenAgent = AGENT_KINDS[0]; // agente do jogador (startRound.playerAgent)
const raycaster = typeof THREE !== 'undefined' ? new THREE.Raycaster() : null;
const groundPlane = typeof THREE !== 'undefined' ? new THREE.Plane(new THREE.Vector3(0, 1, 0), 0) : null;

const labels = {
  you: 'Você',
  plant: 'PLANTAR',
  defuse: 'DESARMAR',
  planting: 'Plantando a bomba…',
  defusing: 'Desarmando…',
  freeze: 'Prepare-se',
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
};

const input = {
  move: { x: 0, y: 0 },
  aim: null,
  fire: false,
  action: false,
  reload: false,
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

let mapArt = null; // arte do mapa (map_art.js); sem ele, o visual simples abaixo

function buildMap() {
  if (typeof MapArt !== 'undefined') {
    mapArt = MapArt.build(THREE, scene, world, { isSolidTile, pixelRatio: Math.min(window.devicePixelRatio || 1, 2) });
    return;
  }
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
      if (c !== '#' && SOLID_TILES.includes(c)) crates.push([x, y]);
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

function spawnTracer(ev) {
  let line = tracers.find((t) => t.userData.life <= 0);
  if (!line) {
    if (tracers.length >= 40) return;
    line = createTracer();
    tracers.push(line);
  }
  const pos = line.geometry.attributes.position;
  pos.setXYZ(0, ev.x0, 0.72, ev.y0);
  pos.setXYZ(1, ev.x1, 0.72, ev.y1);
  pos.needsUpdate = true;
  line.material.color.setHex(ev.team === 'attack' ? 0xffd08a : 0xa8dcff);
  line.userData.life = 0.07;
}

function buildFog() {
  const canvas = document.createElement('canvas');
  canvas.width = world.width * FOG_PX;
  canvas.height = world.height * FOG_PX;
  const texture = new THREE.CanvasTexture(canvas);
  // Reenviada todo frame: sem mipmaps, para o upload ficar barato.
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(world.width, world.height),
    new THREE.ShaderMaterial({
      uniforms: {
        uMask: { value: texture },
        uTexel: { value: new THREE.Vector2(1 / canvas.width, 1 / canvas.height) },
        uColor: { value: new THREE.Color(0.02, 0.035, 0.06) },
        uAlpha: { value: FOG_ALPHA },
      },
      vertexShader: FOG_VERT,
      fragmentShader: FOG_FRAG,
      transparent: true,
      depthWrite: false,
    }),
  );
  mesh.rotation.x = -Math.PI / 2;
  // Logo acima do chão: escurece o piso; paredes e caixas ficam por cima.
  mesh.position.set(world.width / 2, 0.03, world.height / 2);
  mesh.visible = false;
  scene.add(mesh);
  fog = { canvas, ctx: canvas.getContext('2d'), texture, mesh };
}

/**
 * Pinta na máscara a área `pts` (com a origem, se `fromOrigin`), clara no
 * centro e apagando em gradiente até `range`: o fim do alcance não é um corte seco.
 */
function fillShape(ctx, x, y, pts, fromOrigin, range, solid) {
  if (pts.length < 2) return;
  const cx = x * FOG_PX;
  const cy = y * FOG_PX;
  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, range * FOG_PX);
  grad.addColorStop(0, '#fff');
  grad.addColorStop(solid, '#fff');
  grad.addColorStop(1, '#000');
  ctx.fillStyle = grad;
  ctx.beginPath();
  if (fromOrigin) ctx.moveTo(cx, cy);
  else ctx.moveTo(pts[0].x * FOG_PX, pts[0].y * FOG_PX);
  for (const p of pts) ctx.lineTo(p.x * FOG_PX, p.y * FOG_PX);
  ctx.closePath();
  ctx.fill();
}

/** Redesenha a máscara da névoa: o cone e o círculo de cada aliado vivo (união = máximo). */
function updateFog(team) {
  const viewers = round ? round.agents.filter((a) => a.alive && a.team === team) : [];
  // Sem ninguém da equipe vivo (espectador do fim do round): sem névoa.
  fog.mesh.visible = viewers.length > 0;
  if (!fog.mesh.visible) return;
  const { ctx, canvas } = fog;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = 'lighten';
  for (const a of viewers) {
    let v = visionCache.get(a.id);
    if (!v || Math.abs(v.x - a.x) > 0.01 || Math.abs(v.y - a.y) > 0.01 || Math.abs(angleDiff(v.angle, a.angle)) > 0.004) {
      v = {
        x: a.x, y: a.y, angle: a.angle,
        cone: visionShape(world, a.x, a.y, a.angle, fovOf(a), CONFIG.viewRange, a.isPlayer ? 0.025 : 0.05),
        near: visionShape(world, a.x, a.y, 0, Math.PI, CONFIG.nearSense, 0.12),
      };
      visionCache.set(a.id, v);
    }
    fillShape(ctx, v.x, v.y, v.cone, true, CONFIG.viewRange, 0.7);
    fillShape(ctx, v.x, v.y, v.near, false, CONFIG.nearSense, 0.55);
  }
  ctx.globalCompositeOperation = 'source-over';
  fog.texture.needsUpdate = true;
}

/** Onda no chão onde um inimigo fora da visão atirou ou pisou (vista através da parede). */
function spawnSoundPing(x, y, kind) {
  let ping = soundPings.find((p) => p.userData.life <= 0);
  if (!ping) {
    if (soundPings.length >= 30) return;
    ping = new THREE.Mesh(
      new THREE.RingGeometry(0.78, 1, 28).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthTest: false, depthWrite: false }),
    );
    ping.renderOrder = 10;
    scene.add(ping);
    soundPings.push(ping);
  }
  const shot = kind === 'shot';
  ping.position.set(x, 0.05, y);
  ping.material.color.setHex(shot ? 0xff4a3a : 0xffe2b0);
  ping.userData.life = ping.userData.max = shot ? 0.8 : 0.6;
  ping.userData.size = shot ? 1.4 : 0.8;
  ping.userData.alpha = shot ? 0.9 : 0.55;
  ping.visible = true;
}

// ── Áudio (Web Audio) ──────────────────────────────────────────────
// Os sons vêm de sounds.js (global GameSounds, data URL). O contexto só
// toca depois de um gesto do usuário (regra de autoplay do iOS/Android),
// por isso `unlockAudio` roda no primeiro toque/tecla. Sem Web Audio ou
// sem sounds.js, o jogo segue mudo.
const AUDIO = Object.freeze({
  maxVoices: 24,
  shotVolume: 0.5,
  ownShotVolume: 0.42,
  muffleHz: 900,
  // Passos: inimigo bem audível, aliado discreto, o próprio bem baixinho.
  // O volume cresce com a proximidade (curva `stepFalloff`, até stepHearRange).
  stepVolume: 0.6,
  allyStepVolume: 0.26,
  ownStepVolume: 0.16,
  stepFalloff: 1.2,
  stepVariants: 4,
});

// Som do passo por piso: concreto/asfalto secos, chapa metálica, terra com cascalho.
const STEP_SURFACE = Object.freeze({
  '.': 'concrete', ',': 'concrete', A: 'concrete', T: 'concrete', C: 'concrete',
  '=': 'metal', B: 'metal', '~': 'dirt',
});

/**
 * Sintetiza um passo (mono, picos em ±0,9): duas batidas curtas
 * (calcanhar e ponta), ruído filtrado com decaimento rápido e um baque
 * grave. `kind`: concrete | metal | dirt; `seed` gera variações.
 */
function synthStep(kind, sampleRate, seed) {
  let st = (seed * 2654435761) >>> 0 || 1;
  const rnd = () => { st = (st * 1664525 + 1013904223) >>> 0; return st / 4294967296; };
  const len = Math.floor(sampleRate * (kind === 'metal' ? 0.3 : kind === 'dirt' ? 0.2 : 0.16));
  const out = new Float32Array(len);
  const hits = [[0, 1], [0.026 + rnd() * 0.014, 0.55 + rnd() * 0.25]];
  const cutoff = kind === 'metal' ? 2600 : kind === 'dirt' ? 3200 : 1500 + rnd() * 400;
  const a = 1 - Math.exp((-2 * Math.PI * cutoff) / sampleRate);
  const aLow = 1 - Math.exp((-2 * Math.PI * 260) / sampleRate);
  // Terra: grãos de cascalho espalhados nos primeiros ~120 ms.
  const grains = [];
  if (kind === 'dirt') for (let i = 0; i < 46; i++) grains.push([Math.pow(rnd(), 1.7) * 0.12, 0.3 + rnd() * 0.7]);
  const partials = kind === 'metal'
    ? [[430, 0.32], [1130, 0.22], [1870, 0.15], [2960, 0.09]].map(([f, g]) => [f * (0.96 + rnd() * 0.08), g, 0.08 + rnd() * 0.06])
    : [];
  const thumpF = (kind === 'dirt' ? 70 : 85) * (0.9 + rnd() * 0.2);
  let lp = 0;
  let low = 0;
  let peak = 1e-6;
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    const n = rnd() * 2 - 1;
    let env = 0;
    for (const [t0, amp] of hits) if (t >= t0) env += amp * Math.exp(-(t - t0) / (kind === 'dirt' ? 0.03 : 0.018));
    for (const [t0, amp] of grains) if (t >= t0 && t - t0 < 0.01) env += amp * Math.exp(-(t - t0) / 0.0018);
    lp += a * (n * env - lp);
    low += aLow * (lp - low);
    let v = kind === 'dirt' ? lp - low * 0.8 : lp; // terra: tira o grave, sobra o "crec"
    for (const [t0, amp] of hits) {
      if (t < t0) continue;
      const u = t - t0;
      v += amp * 0.55 * Math.sin(2 * Math.PI * thumpF * u) * Math.exp(-u / 0.022);
      for (const [f, g, dec] of partials) v += amp * g * Math.sin(2 * Math.PI * f * u) * Math.exp(-u / dec);
    }
    out[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  // Fim sem estalo + normalização.
  const fade = Math.floor(sampleRate * 0.01);
  for (let i = 0; i < len; i++) {
    out[i] = (out[i] / peak) * 0.9 * (i > len - fade ? (len - i) / fade : 1);
  }
  return out;
}
const audio = { ctx: null, buffers: {}, voices: 0 };

function initAudio() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx || typeof GameSounds === 'undefined') return;
  try { audio.ctx = new Ctx(); } catch (_) { return; }
  // Passos gerados aqui mesmo (sem arquivo): algumas variações por piso.
  for (const kind of ['concrete', 'metal', 'dirt']) {
    for (let v = 0; v < AUDIO.stepVariants; v++) {
      const data = synthStep(kind, audio.ctx.sampleRate, v * 31 + kind.length);
      const buf = audio.ctx.createBuffer(1, data.length, audio.ctx.sampleRate);
      buf.getChannelData(0).set(data);
      audio.buffers['step-' + kind + '-' + v] = buf;
    }
  }
  for (const [name, url] of Object.entries(GameSounds)) {
    const comma = url.indexOf(',');
    if (comma < 0) continue;
    const bin = atob(url.slice(comma + 1));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    // Forma com callbacks: funciona também nos Safari antigos.
    audio.ctx.decodeAudioData(bytes.buffer, (buf) => { audio.buffers[name] = buf; }, () => {});
  }
}

function unlockAudio() {
  if (audio.ctx && audio.ctx.state === 'suspended' && !paused) audio.ctx.resume();
}

/**
 * Toca um som do mundo em (x, y), ouvido por `listener`: volume cai com a
 * distância até `range`, lado esquerdo/direito segue a tela isométrica e,
 * com parede no meio, sai abafado.
 */
function playWorldSound(name, x, y, listener, range, volume, falloff = 1.6, maxVoices = AUDIO.maxVoices) {
  const ctx = audio.ctx;
  const buffer = audio.buffers[name];
  if (!ctx || !buffer || ctx.state !== 'running' || audio.voices >= maxVoices || !listener) return;
  const dx = x - listener.x;
  const dy = y - listener.y;
  const d = Math.hypot(dx, dy);
  if (d > range) return;
  const gain = volume * Math.pow(1 - d / range, falloff);
  if (gain < 0.01) return;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = 0.94 + Math.random() * 0.12; // variação: rajada não soa robótica
  let node = src;
  if (d > 0.5 && !lineOfSight(world, listener.x, listener.y, x, y)) {
    const muffle = ctx.createBiquadFilter();
    muffle.type = 'lowpass';
    muffle.frequency.value = AUDIO.muffleHz;
    node.connect(muffle);
    node = muffle;
  }
  const g = ctx.createGain();
  g.gain.value = gain;
  node.connect(g);
  node = g;
  if (ctx.createStereoPanner) {
    const pan = ctx.createStereoPanner();
    // Mundo → tela: x da tela = (x − y)/√2 (inverso de screenToWorldVector).
    pan.pan.value = Math.max(-1, Math.min(1, ((dx - dy) / Math.SQRT2) / 10));
    node.connect(pan);
    node = pan;
  }
  node.connect(ctx.destination);
  audio.voices++;
  src.onended = () => { audio.voices--; };
  src.start();
}

/** Passo com som do piso; mais alto quanto mais perto de quem a câmera segue. */
function playStep(ev, source) {
  const listener = focusAgent();
  if (!listener || !source) return;
  const surface = STEP_SURFACE[floorAt(world, ev.x, ev.y)] || 'concrete';
  const name = 'step-' + surface + '-' + Math.floor(Math.random() * AUDIO.stepVariants);
  const volume = source === listener ? AUDIO.ownStepVolume
    : source.team === listener.team ? AUDIO.allyStepVolume : AUDIO.stepVolume;
  // Deixa folga de vozes para os tiros.
  playWorldSound(name, ev.x, ev.y, listener, CONFIG.stepHearRange, volume, AUDIO.stepFalloff, AUDIO.maxVoices - 6);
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

  scene.add(new THREE.HemisphereLight(0xe4ecff, 0x2f3540, 1.55));
  const sun = new THREE.DirectionalLight(0xfff0da, 1.35); // sol de fim de tarde
  sun.position.set(-6, 12, 4);
  scene.add(sun);

  buildMap();
  buildFog();
  initAudio();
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
  cameraTarget = new THREE.Vector3(24, 0, 26);

  ['top', 'timer', 'objective', 'feed', 'center-text', 'progress', 'banner', 'hp', 'ammo', 'alive-attack', 'alive-defense']
    .forEach((id) => { hud[id] = document.getElementById('hud-' + id); });
  hud.action = document.getElementById('btn-action');
  hud.reload = document.getElementById('btn-reload');
  hud.stickMove = document.getElementById('stick-move');
  hud.stickAim = document.getElementById('stick-aim');
  for (const team of TEAMS) {
    hud['alive-' + team].innerHTML = '<span></span>'.repeat(5);
  }

  window.addEventListener('resize', resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe(container);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stopLoop();
      if (audio.ctx && audio.ctx.state === 'running') audio.ctx.suspend();
    } else { resize(); startLoop(); unlockAudio(); }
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
    drainEvents();
    if (round.phase === 'ended' && !round.reported) {
      round.reported = true;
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
    if (ev.type === 'shot' || ev.type === 'step') {
      // Tiro de quem a equipe vê: traçante. De quem não vê: só o som.
      const source = round.agents[ev.id];
      const seen = !source || source.team === round.playerSide || visibleToTeam(world, round, round.playerSide, source);
      if (ev.type === 'step') playStep(ev, source);
      if (ev.type === 'shot') {
        const listener = focusAgent();
        const own = !!source && source.isPlayer;
        playWorldSound('shot', ev.x0, ev.y0, listener, CONFIG.shotHearRange * 1.6,
          own ? AUDIO.ownShotVolume : AUDIO.shotVolume);
      }
      if (ev.type === 'shot' && seen) spawnTracer(ev);
      else if (hearsSound(world, round, focusAgent(), ev)) {
        spawnSoundPing(ev.type === 'shot' ? ev.x0 : ev.x, ev.type === 'shot' ? ev.y0 : ev.y, ev.type);
      }
    } else if (ev.type === 'kill') {
      const killer = round.agents[ev.killerId];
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

function pushFeed(killer, victim) {
  const row = document.createElement('div');
  const color = (team) => (team === 'attack' ? '#f0a040' : '#4aa8ff');
  const killerSpan = document.createElement('span');
  killerSpan.style.color = color(killer.team);
  killerSpan.textContent = killer.name;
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

function syncScene(dt) {
  updateCamera(Math.min(1, dt * 8));
  if (mapArt) mapArt.update(dt, performance.now() / 1000);
  for (const t of tracers) {
    if (t.userData.life <= 0) continue;
    t.userData.life -= dt;
    t.material.opacity = Math.max(0, t.userData.life / 0.07);
  }
  if (explosionMesh.userData.life > 0) {
    explosionMesh.userData.life -= dt;
    const k = 1 - Math.max(0, explosionMesh.userData.life) / 0.9;
    explosionMesh.scale.setScalar(0.5 + k * 7);
    explosionMesh.material.opacity = 0.85 * (1 - k);
    explosionMesh.visible = explosionMesh.userData.life > 0;
  }
  for (const p of soundPings) {
    if (p.userData.life <= 0) continue;
    p.userData.life -= dt;
    const k = 1 - Math.max(0, p.userData.life) / p.userData.max;
    p.scale.setScalar(0.2 + k * p.userData.size);
    p.material.opacity = p.userData.alpha * (1 - k);
    p.visible = p.userData.life > 0;
  }
  if (!round) return;
  const myTeam = round.playerSide;
  updateFog(myTeam);
  // Equipe toda morta: o espectador vê o mapa inteiro.
  const teamBlind = aliveCount(round, myTeam) === 0;
  for (const model of agentModels.values()) model.visible = false;
  round.agents.forEach((a, i) => {
    let m = agentMeshes[i];
    const model = agentModels.get(a.team + ':' + a.kind);
    if (model) {
      m.visible = false;
      m = model;
    }
    const visible = a.team === myTeam || !a.alive || teamBlind || visibleToTeam(world, round, myTeam, a);
    m.visible = visible;
    const ring = teamRings[i];
    ring.visible = visible && a.alive && !a.isPlayer;
    if (ring.visible) {
      ring.material = ring.userData.mats[a.team];
      ring.position.set(a.x, 0.04, a.y);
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
  if (player) playerRing.position.set(player.x, 0.04, player.y);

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
    else if (bomb.state === 'dropped') objective = labels.bombDropped;
    else if (player && player.hasBomb) objective = format(labels.objectiveAttack, { site: round.plan });
    else objective = format(labels.objectiveAttackSupport, { site: round.plan });
  } else {
    objective = planted ? format(labels.objectiveDefuse, { site: siteName }) : labels.objectiveDefense;
  }
  setText('objective', hud.objective, objective);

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

  if (player) {
    setText('hp', hud.hp, player.alive ? '✚ ' + Math.max(0, Math.ceil(player.hp)) : '');
    setText('ammo', hud.ammo, !player.alive ? '' : player.reload > 0 ? labels.reloading : player.ammo + ' / ' + CONFIG.magSize);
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
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); unlockAudio(); el.setPointerCapture(e.pointerId); on(); });
    el.addEventListener('pointerup', (e) => { e.stopPropagation(); off(); });
    el.addEventListener('pointercancel', (e) => { e.stopPropagation(); off(); });
  };
  hold(hud.action, () => { input.action = true; }, () => { input.action = false; });
  hold(hud.reload, () => { input.reload = true; }, () => {});

  window.addEventListener('keydown', (e) => {
    unlockAudio();
    input.keys.add(e.code);
    if (e.code === 'KeyR') input.reload = true;
  });
  window.addEventListener('keyup', (e) => input.keys.delete(e.code));
  window.addEventListener('blur', clearInput);
}

function onPointerDown(e) {
  e.preventDefault();
  unlockAudio();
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
  if (!p) return;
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
  return { move, aim, fire, action: input.action || k.has('KeyE'), reload: input.reload };
}

// ── Comandos Flutter → JS (validam tudo, ignoram o desconhecido) ────
function startRound(payload) {
  const id = payload?.roundId;
  const side = payload?.playerSide;
  if (!Number.isInteger(id) || (side !== 'attack' && side !== 'defense')) return;
  // Opcional: agente do jogador. Fica valendo para os próximos rounds.
  if (AGENT_KINDS.includes(payload.playerAgent)) chosenAgent = payload.playerAgent;
  clearTimeout(standaloneTimer);
  round = createRound(world, { id, playerSide: side, playerAgent: chosenAgent, rng: Math.random, playerName: labels.you });
  for (const model of agentModels.values()) delete model.userData.prev;
  for (const t of tracers) { t.userData.life = 0; t.material.opacity = 0; }
  for (const p of soundPings) { p.userData.life = 0; p.visible = false; }
  visionCache.clear();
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
  unlockAudio();
}

function pause() {
  paused = true;
  clearInput();
  stopLoop();
  if (audio.ctx && audio.ctx.state === 'running') audio.ctx.suspend();
}

function resume() {
  if (!paused) return;
  paused = false;
  startLoop();
  unlockAudio();
}

function setLabels(payload) {
  if (!payload || typeof payload !== 'object') return;
  for (const key of Object.keys(labels)) {
    if (typeof payload[key] === 'string') labels[key] = payload[key];
  }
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
