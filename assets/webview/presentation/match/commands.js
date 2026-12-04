'use strict';
// Comandos Flutter → JS (validam tudo, ignoram o desconhecido). Ordem de carga: index.html.

// ── Comandos Flutter → JS (validam tudo, ignoram o desconhecido) ────
let currentMapId = null;

/** Mapa da partida: o pedido (se válido) ou um sorteio entre `MAP_IDS`. */
function chooseMap(requested) {
  if (MAPS[requested]) return requested;
  if (typeof location !== 'undefined' && location.search) {
    const q = new URLSearchParams(location.search).get('mapa');
    if (MAPS[q]) return q;
  }
  return MAP_IDS[Math.floor(Math.random() * MAP_IDS.length)];
}

let currentMatchRound = null;

/**
 * Créditos mínimos no próximo round: o que sobra agora + o pagamento da
 * derrota. Se o próximo round começa a outra metade, é o valor inicial.
 */
function nextRoundMinimum(row) {
  if (currentMatchRound != null && economyFor(currentMatchRound + 1).reset) return CONFIG.startCredits;
  return row.credits + CONFIG.lossCredits;
}

function startRound(payload) {
  const id = payload?.roundId;
  const side = payload?.playerSide;
  if (!Number.isInteger(id) || (side !== 'attack' && side !== 'defense')) return;
  resetHudState();
  // Opcional: agente do jogador. Fica valendo para os próximos rounds.
  if (AGENT_KINDS.includes(payload.playerAgent)) chosenAgent = payload.playerAgent;
  clearTimeout(standaloneTimer);
  // Partida nova (round 1 da partida, ou id 1 fora do app): zera placar,
  // créditos e equipamento; o primeiro round tem fase de compra mais longa.
  const matchRound = payload.matchRound;
  currentMatchRound = Number.isInteger(matchRound) ? matchRound : null;
  hideMatchSummary();
  const newMatch = matchRound === 1 || (!Number.isInteger(matchRound) && id === 1);
  // Mapa: sorteado no começo da partida e mantido até o fim dela.
  // `payload.map` (ou ?mapa= no navegador) força um mapa específico.
  if (newMatch || !currentMapId || world.training) currentMapId = chooseMap(payload.map);
  if (world.training || world.map.id !== currentMapId) {
    const def = MAPS[currentMapId];
    setWorld(def.rows(), false, def);
  }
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
  publishMapInfo(); // grade do minimapa (Flutter)
  ensureStats(matchStats, round);
  botBuy(matchStats, round);
  setShop(true); // a loja abre na fase de compra (Flutter)
  for (const model of agentModels.values()) delete model.userData.prev;
  for (const t of tracers) { t.userData.life = 0; t.material.opacity = 0; }
  for (const p of soundPings) { p.userData.life = 0; p.visible = false; }
  visionCache.clear();
  for (const f of abilityFx) f.userData.life = 0;
  explosionMesh.userData.life = 0;
  explosionMesh.visible = false;
  hudEvent({ kind: 'clear' }); // feed e faixa do round anterior saem
  if (newMatch) flashBanner('map', { map: currentMapId }, 2200); // nome do mapa sorteado
  Object.keys(hudCache).forEach((k) => delete hudCache[k]);
  clearInput();
  const focus = focusAgent();
  if (focus) cameraTarget.set(focus.x, 0, focus.y);
  paused = false;
  startLoop();
  unlockAudio();
}

/**
 * Estande de Treino: sala com bonecos parados, sem rounds nem bomba; loja
 * a qualquer hora, dinheiro e habilidades infinitos. `payload`: { playerAgent }.
 */
function startTraining(payload) {
  resetHudState();
  if (AGENT_KINDS.includes(payload?.playerAgent)) chosenAgent = payload.playerAgent;
  clearTimeout(standaloneTimer);
  if (!world.training) setWorld(buildTrainingRows(), true, TRAINING_MAP);
  hideMatchSummary();
  round = createTrainingRound(world, { playerAgent: chosenAgent, playerName: labels.you });
  publishMapInfo();
  matchStats = {};
  ensureStats(matchStats, round);
  for (const model of agentModels.values()) delete model.userData.prev;
  for (const t of tracers) { t.userData.life = 0; t.material.opacity = 0; }
  for (const f of abilityFx) f.userData.life = 0;
  for (const d of damageTexts.splice(0)) d.el.remove();
  hudEvent({ kind: 'clear' });
  Object.keys(hudCache).forEach((k) => delete hudCache[k]);
  setShop(false);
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
  if (audio.ctx && audio.ctx.state === 'running') audio.ctx.suspend();
}

function resume() {
  if (!paused) return;
  paused = false;
  startLoop();
  unlockAudio();
}

/**
 * Áreas seguras vindas do Flutter (notch, barras do sistema), em px CSS:
 * `{top, right, bottom, left, bar?}`. `bar` = altura que o Flutter ocupa no
 * topo, no meio (placar da partida, botão Sair do treino); o HUD desce
 * por ela. Somam com `env(safe-area-inset-*)` no CSS (vale o maior), porque
 * nem toda WebView Android informa o recorte da câmera. Valor inválido é
 * ignorado.
 */
const INSET_KEYS = ['top', 'right', 'bottom', 'left', 'bar'];
function setInsets(payload) {
  if (!payload || typeof payload !== 'object') return;
  const root = document.documentElement;
  if (!root || !root.style || !root.style.setProperty) return;
  for (const key of INSET_KEYS) {
    const v = payload[key];
    if (typeof v !== 'number' || !Number.isFinite(v)) continue;
    root.style.setProperty('--inset-' + key, Math.round(Math.max(0, Math.min(200, v))) + 'px');
  }
}

/** Compra/venda na loja do Flutter: `{item}` (id do arsenal, `ab_e`, `ab_c`). */
function buy(payload) {
  if (!payload || typeof payload !== 'object' || paused) return;
  shopBuy(payload);
}

/**
 * Botões do Flutter (`input`): `{button: 'action', down}` segura/solta
 * plantar/desarmar; `reload`, `drop`, `pickup` são um toque; `{button:
 * 'walk', on}` liga/desliga o andar sem som; `{button: 'ability', slot}`
 * toca na habilidade (q, e, c, x). O resto é ignorado.
 */
function playerInput(payload) {
  if (!payload || typeof payload !== 'object' || paused) return;
  switch (payload.button) {
    case 'action':
      if (typeof payload.down === 'boolean') input.action = payload.down;
      break;
    case 'reload':
    case 'drop':
    case 'pickup':
      input[payload.button] = true;
      break;
    case 'walk':
      if (typeof payload.on === 'boolean') input.walkToggle = payload.on;
      break;
    case 'ability':
      // Prepara (ou cancela) a habilidade; o próximo tiro usa na mira.
      if (['q', 'e', 'c', 'x'].includes(payload.slot)) input.ability = payload.slot;
      break;
  }
}

function setLabels(payload) {
  if (!payload || typeof payload !== 'object') return;
  for (const key of Object.keys(labels)) {
    if (typeof payload[key] === 'string') labels[key] = payload[key];
  }
  Object.keys(hudCache).forEach((k) => delete hudCache[k]);
}
