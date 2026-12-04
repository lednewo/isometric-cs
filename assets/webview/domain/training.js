'use strict';
// Estande de Treino: sala, bonecos e o round de treino. Ordem de carga: index.html.

// ── Estande de Treino ──────────────────────────────────────────────
// Sala grande aberta com algumas coberturas; bonecos parados a várias
// distâncias do ponto de partida (para testar alcance e habilidades).
function buildTrainingRows() {
  const g = Array.from({ length: MAP_H }, () => Array(MAP_W).fill('#'));
  for (let y = 3; y <= 28; y++) for (let x = 3; x <= 44; x++) g[y][x] = '.';
  for (let x = 21; x <= 26; x++) g[27][x] = 'T';
  // Coberturas: caixas e um muro baixo para testar paredes e linha de visão.
  [[10, 20], [11, 20], [37, 14], [37, 15], [16, 10], [31, 10]].forEach(([x, y]) => { g[y][x] = 'x'; });
  for (let x = 6; x <= 11; x++) g[13][x] = '#';
  return g.map((row) => row.join(''));
}

// Bonecos: distâncias de 5 a 20 m na frente, um grupo junto (área), um
// atrás do muro e um longe (precisão).
const TRAINING_DUMMIES = Object.freeze([
  { x: 24, y: 22 }, { x: 18, y: 17 }, { x: 30, y: 17 }, { x: 24, y: 12 },
  { x: 36, y: 21 }, { x: 37.2, y: 22 }, { x: 35.8, y: 22.8 },
  { x: 8.5, y: 11 }, { x: 24, y: 5 },
]);

/** Round do Estande de Treino: só o jogador e os bonecos, sem bomba nem tempo. */
function createTrainingRound(world, options) {
  if (world.dynSolid) world.dynSolid.fill(0);
  else world.dynSolid = new Uint8Array(world.width * world.height);
  const kind = AGENT_KINDS.includes(options.playerAgent) ? options.playerAgent : AGENT_KINDS[0];
  const spawn = { x: 23, y: 27 };
  const agents = [createAgent(0, 'attack', spawn, true, options.playerName || 'Você', kind, 'ally', 0)];
  agents[0].angle = -Math.PI / 2;
  TRAINING_DUMMIES.forEach((p, i) => {
    const d = createAgent(agents.length, 'defense', { x: p.x - 0.5, y: p.y - 0.5 }, false, 'Boneco ' + (i + 1), 'dummy', 'enemy', i);
    d.bot = null;
    d.dummy = true;
    d.home = { x: p.x, y: p.y };
    agents.push(d);
  });
  // Habilidades infinitas: todas prontas sempre.
  Object.assign(agents[0].ab, { q: 1, e: 1, c: 1 });
  agents[0].ult = CONFIG.ultKills;
  return {
    id: options.id || 1,
    mode: 'training',
    playerSide: 'attack',
    phase: 'live',
    freeze: 0,
    time: Infinity,
    elapsed: 0,
    plan: 'A',
    agents,
    bomb: { state: 'none', carrierId: null, x: -10, y: -10, site: null, timer: 0, plantProgress: 0, defuseProgress: 0, defuseSaved: 0, defusing: false, defuserId: null, fresh: false, blockId: null, blockUntil: 0 },
    intel: { attack: null, defense: null },
    winner: null,
    reason: null,
    reported: true,
    events: [],
    infiniteCredits: true,
    zones: [],
    devices: [],
    drops: [], // armas no chão (de quem morreu ou trocou)
    projectiles: [], // habilidades em voo (Relâmpago, Geada)
    nextObjId: 1,
  };
}

/** Bonecos: ficam parados virados para o jogador; morrem e voltam em 1,5 s. */
function updateDummies(round) {
  const p = round.agents.find((a) => a.isPlayer);
  for (const d of round.agents) {
    if (!d.dummy) continue;
    if (p) d.angle = Math.atan2(p.y - d.y, p.x - d.x);
    if (d.alive) continue;
    if (!d.respawnAt) d.respawnAt = round.elapsed + 1.5;
    if (round.elapsed >= d.respawnAt) {
      Object.assign(d, {
        alive: true, hp: CONFIG.hp, armor: 0, x: d.home.x, y: d.home.y, respawnAt: 0, hitBy: [],
        blindUntil: 0, confusedUntil: 0, slowUntil: 0, markedUntil: 0, markedBy: null, silencedUntil: 0,
        blizDecay: 0, blizIn: false, blizLeftAt: null,
      });
      round.events.push({ type: 'dummyReset', agentId: d.id });
    }
  }
  // Habilidades infinitas no treino: tudo volta a ficar pronto.
  if (p) {
    Object.assign(p.ab, { q: chargesOf(p.kind, 'q'), qCd: 0, e: chargesOf(p.kind, 'e'), c: chargesOf(p.kind, 'c') });
    p.ult = CONFIG.ultKills;
    if (WEAPONS[p.weapon]) p.reserve = WEAPONS[p.weapon].reserve; // munição reserva sem fim no treino
    if (p.spare) p.spare.reserve = WEAPONS[p.spare.weapon].reserve;
  }
}
