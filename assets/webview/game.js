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
  bombTime: 30,
  // Bipe da bomba plantada: intervalo entre bipes (s) com o timer cheio e
  // no fim. Encurta com o tempo que falta (curva `bombBeepCurve`).
  bombBeepSlow: 1.0,
  bombBeepFast: 0.1,
  bombBeepCurve: 1.5,
  plantTime: 5,
  defuseTime: 6,
  // Desarme em dois níveis (como no Valorant): passou da metade, parar não
  // perde o meio feito — recomeça de 3 s.
  defuseHalf: 3,
  // Raio da explosão: 10% maior que os 7,5 m do efeito antigo. Mata qualquer
  // agente dentro dele, das duas equipes, mesmo atrás de parede.
  bombRadius: 8.25,
  defuseRange: 1.3,
  pickupRange: 0.8,
  // Com o jogador no ataque, os bots esperam este tempo antes de buscar a
  // bomba no começo do round (dá a chance de o jogador pegar).
  bombGrabDelay: 4,
  // Armas no chão: alcance para pegar (jogador) e até onde o bot vai buscar.
  weaponPickupRange: 1.1,
  botPickupRange: 12,
  // Quem soltou a bomba não pega de volta logo em seguida.
  bombDropBlock: 1.5,
  agentRadius: 0.32,
  hitRadius: 0.42,
  playerSpeed: 3.4,
  botSpeed: 3.1,
  hp: 100,
  viewRange: 16,
  // Cone de visão dos bots igual ao do jogador: de costas, não veem.
  botFov: 1.05,
  // Bots só percebem de costas quem está quase encostado neles.
  botNearSense: 1.2,
  // Quanto tempo o bot lembra onde viu o inimigo pela última vez (vai procurar).
  botSearchMemory: 5,
  // Visão (névoa de guerra): meio-ângulo do cone do jogador e raio em que
  // qualquer agente percebe o que está colado nele, mesmo de costas.
  playerFov: 1.05,
  nearSense: 2.5,
  // Som: atravessa paredes. Um passo a cada `stepDistance` andados.
  stepDistance: 1.4,
  stepHearRange: 9,
  // Portal (mapa Canal): raio de entrada e espera até poder usar de novo.
  portalRadius: 0.45,
  portalCooldown: 2,
  shotHearRange: 15, // padrão; cada arma tem o seu alcance de som (WEAPONS.sound)
  // Andar devagar (Shift / botão ANDAR): sem som de passo, mais lento e
  // com só uma parte da imprecisão por movimento.
  walkSpeed: 0.55,
  walkInaccuracy: 0.35,
  // Bots que ouvem um inimigo viram para o som por alguns segundos.
  botHearMemory: 3,
  botReaction: 0.45,
  botTurnRate: 7,
  botSpread: 0.075,
  playerSpread: 0, // o desvio da arma (WEAPONS.spread) soma em cima
  // IMP: imprecisão por movimentação (0 a 1). Andando, o desvio ganha
  // IMP × moveSpreadMax × multiplicador da arma (WEAPONS.moveSpread).
  moveInaccuracy: 0.8,
  moveSpreadMax: 0.12, // rad (~6,9°) com IMP 1 e multiplicador 1
  intelTtl: 8,
  // Pontos de combate (placar de abates).
  killScore: 100,
  assistScore: 25,
  deathScore: -20,
  // Economia (créditos de cada jogador; somam de um round para o outro).
  startCredits: 800, // round de pistola (início de cada metade)
  winCredits: 1500,
  lossCredits: 1200,
  killCredits: 200,
  deathCredits: 50, // quem morre no round ganha um pouco
  assistCredits: 50,
  // Rounds por metade (igual a MatchProgress.roundsPerHalf no Flutter). Na
  // troca de lado a economia recomeça; no desempate (depois do 7x7, round
  // 15 em diante) o dinheiro é infinito.
  halfRounds: 7,
  // Habilidades: a assinatura (Q) é grátis, 1 uso, e recarrega em 20 s; a
  // 2ª (E) e a 3ª (C) são compradas na loja; a ultimate (X) carrega com abates.
  signatureCooldown: 20,
  abilityPrices: { e: 200, c: 300 },
  ultKills: 5,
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
  // Valores da planilha "Balanceamento das armas" (cadência → interval = 1/tiros
  // por segundo; desvio em graus → spread em radianos). O id fica; o nome muda.
  sparrow: { name: 'Sparrow', cat: 'pistol', price: 0, damage: 16, interval: 0.1481, range: 8, mag: 8, reserve: 16, reload: 1.5, spread: 0.06, moveSpread: 1, sound: 12, tier: 0 },
  wasp: { name: 'Hawk', cat: 'pistol', price: 450, damage: 22.4, interval: 0.1481, range: 13, mag: 10, reserve: 20, reload: 1.5, spread: 0.03, moveSpread: 1, sound: 12, tier: 1 },
  deadeye: { name: 'Deadeye', cat: 'pistol', price: 800, damage: 40, interval: 0.25, range: 60, mag: 8, reserve: 8, reload: 2, spread: 0.0349, moveSpread: 1, sound: 15, tier: 2 },
  rattler: { name: 'Sunrise', cat: 'smg', price: 950, damage: 20, interval: 0.0625, range: 9, mag: 18, reserve: 36, reload: 2, spread: 0.0349, moveSpread: 1, sound: 13, tier: 3 },
  hurricane: { name: 'Orchid', cat: 'smg', price: 1600, damage: 18.4, interval: 0.075, range: 15, mag: 25, reserve: 50, reload: 2.2, spread: 0.0314, moveSpread: 1, sound: 14, tier: 4 },
  warden: { name: 'Hálux', cat: 'rifle', price: 2900, damage: 30.4, interval: 0.0909, range: 20, mag: 30, reserve: 60, reload: 2.2, spread: 0.0314, moveSpread: 1, sound: 16, tier: 5 },
  tempest: { name: 'Tempest', cat: 'rifle', price: 2900, damage: 32, interval: 0.1026, range: 25, mag: 25, reserve: 50, reload: 2.4, spread: 0.0436, moveSpread: 1, sound: 16, tier: 6 },
  mule: { name: 'Scorpion', cat: 'shotgun', price: 900, damage: 13.6, pellets: 12, interval: 0.9091, range: 5, mag: 5, reserve: 10, reload: 2.5, spread: 0.1745, moveSpread: 1, sound: 15, tier: 2 },
  thunder: { name: 'Thunder', cat: 'shotgun', price: 1850, damage: 13.6, pellets: 10, interval: 0.2857, range: 6, mag: 5, reserve: 10, reload: 2.5, spread: 0.1396, moveSpread: 1, sound: 15, tier: 4 },
  falcon: { name: 'Falcon', cat: 'sniper', price: 1100, damage: 80.8, interval: 0.6667, range: 30, mag: 1, reserve: 10, reload: 2.5, spread: 0.0262, moveSpread: 1, sound: 20, tier: 3 },
  leviathan: { name: 'Leviathan', cat: 'sniper', price: 4700, damage: 150, interval: 1.6667, range: 60, mag: 1, reserve: 5, reload: 3, spread: 0.0051, moveSpread: 1, sound: 24, tier: 6 },
});
// Coletes: absorvem o dano antes da vida.
const ARMORS = Object.freeze({
  lightarmor: { price: 500, value: 50 },
  heavyarmor: { price: 1000, value: 100 },
});
const DEFAULT_WEAPON = 'sparrow';
const weaponOf = (a) => WEAPONS[a.weapon] || WEAPONS[DEFAULT_WEAPON];

// ── Mapas ──────────────────────────────────────────────────────────
// Uma grade de tiles é a única fonte da verdade: gera a malha, a colisão,
// o A* e a linha de visão. Três mapas (cada um com o seu tema visual no
// map_art.js: Porto, Canal e Refinaria), sorteados
// no começo de cada partida (`MAPS`).
// Sólidos (bloqueiam passagem, tiro e visão): '#' prédio, 'x' caixa,
// 'o' barril, 'n' contêiner.
// Chão: '.' concreto, ',' asfalto, '=' chapa de aço, '~' terra,
// 'A'/'B'/'C' bomb sites, 'T' spawn do ataque, 'D' spawn da defesa,
// 'P' portal (par de tiles; teleporta só o ataque).
const SOLID_TILES = '#xon';
const FLOOR_TILES = '.,=~ABCTDP';
const SITE_TILES = 'ABC';
const MAP_W = 48;
const MAP_H = 32;

function mapGrid() {
  const g = Array.from({ length: MAP_H }, () => Array(MAP_W).fill('#'));
  const rect = (x, y, w, h, c = '.') => {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) g[yy][xx] = c;
  };
  const put = (c, list) => list.forEach(([x, y]) => { g[y][x] = c; });
  return { g, rect, put };
}

const DEFENSE_HOLDS = Object.freeze({
  A: [{ x: 5, y: 10 }, { x: 12, y: 7 }],
  B: [{ x: 36, y: 10 }, { x: 43, y: 9 }],
  mid: [{ x: 18, y: 9 }],
});

/** Porto: 2 sites e um meio (praça) com acesso aos dois. */
function buildMapRows() {
  const { g, rect, put } = mapGrid();
  // Portaria (spawn da defesa) e cais norte, que liga A ↔ portaria ↔ B.
  rect(20, 2, 8, 4);
  rect(21, 2, 6, 2, 'D');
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
  put('o', [[12, 4], [16, 3], [31, 4], [27, 5], [6, 18], [4, 14], [12, 27], [34, 28], [30, 17],
    [25, 13], [36, 21], [43, 21], [27, 25], [25, 23], [41, 25]]);
  return g.map((row) => row.join(''));
}

// Campo de força da fase de compra: fecha as saídas do lado da defesa para o
// meio. Na fase de compra a defesa já anda até os sites; o ataque espera no
// spawn. Segmentos horizontais: tiles x1..x2 da linha y.
const DEFENSE_BARRIER = Object.freeze([
  { x1: 4, x2: 6, y: 12 },
  { x1: 14, x2: 15, y: 12 },
  { x1: 18, x2: 19, y: 11 },
  { x1: 38, x2: 40, y: 12 },
]);

/**
 * Canal: 2 sites e SEM meio. Cada site tem a sua rota (oeste → A, leste → B)
 * e o único atalho entre as rotas é o par de portais, que só o ataque usa.
 * A defesa gira pela passarela norte, atrás dos sites.
 */
function buildCanalRows() {
  const { g, rect, put } = mapGrid();
  // Eclusa (spawn da defesa) e passarela norte ligando A ↔ eclusa ↔ B.
  rect(20, 2, 8, 4);
  rect(21, 2, 6, 2, 'D');
  rect(14, 4, 20, 2);
  // Site A (noroeste, asfalto) e B (nordeste, chapa).
  rect(3, 3, 12, 10, ',');
  rect(4, 4, 9, 7, 'A');
  rect(33, 3, 12, 10, '=');
  rect(35, 4, 9, 7, 'B');
  // Garagem (spawn do ataque).
  rect(19, 25, 10, 5, ',');
  rect(20, 27, 8, 2, 'T');
  // Rota oeste: margem de terra, casa de bombas e duas entradas do A.
  rect(6, 27, 13, 2, '~');
  rect(6, 13, 3, 16, '~');
  rect(4, 17, 7, 5);
  rect(11, 19, 4, 2);
  rect(13, 13, 2, 8);
  // Rota leste: galpão de chapa e duas entradas do B.
  rect(29, 27, 13, 2, '=');
  rect(39, 13, 3, 16, '=');
  rect(37, 17, 7, 5);
  rect(33, 19, 4, 2);
  rect(33, 13, 2, 8);
  // Portais nas salas das duas rotas.
  put('P', [[7, 19], [40, 19]]);
  put('x', [[5, 5], [11, 9], [12, 9], [36, 9], [37, 9], [42, 5], [5, 17], [42, 17], [14, 27], [33, 27]]);
  put('n', [[8, 7], [9, 7], [38, 7], [39, 7]]);
  put('o', [[16, 4], [31, 5], [7, 24], [40, 23], [4, 21], [43, 21], [13, 15], [34, 15], [20, 25], [27, 25]]);
  return g.map((row) => row.join(''));
}

/**
 * Refinaria: 3 sites. A (oeste), B (leste) e C (norte, colado na sala de
 * controle da defesa); um meio (pátio) dá acesso ao A, ao B e à sala.
 */
function buildRefinariaRows() {
  const { g, rect, put } = mapGrid();
  // Site C (norte) e sala de controle (spawn da defesa) logo abaixo.
  rect(16, 2, 16, 6);
  rect(18, 3, 12, 4, 'C');
  rect(22, 8, 4, 2);
  rect(20, 10, 8, 4);
  rect(21, 11, 6, 2, 'D');
  // Site A (oeste) e B (leste), ligados ao C pelo norte e à sala de controle.
  rect(3, 6, 11, 10, ',');
  rect(4, 7, 8, 7, 'A');
  rect(34, 6, 11, 10, '=');
  rect(36, 7, 8, 7, 'B');
  rect(12, 4, 4, 3, ',');
  rect(32, 4, 4, 3, '=');
  rect(14, 11, 6, 2);
  rect(28, 11, 6, 2);
  // Garagem (spawn do ataque) e meio: corredor, pátio e ligações.
  rect(19, 26, 10, 4, ',');
  rect(20, 27, 8, 2, 'T');
  rect(22, 18, 4, 8);
  rect(17, 16, 14, 3, ',');
  rect(10, 16, 7, 2, ',');
  rect(31, 16, 7, 2, '=');
  rect(23, 14, 2, 2);
  // Rotas laterais.
  rect(5, 27, 14, 2, '~');
  rect(5, 16, 3, 13, '~');
  rect(29, 27, 14, 2, '=');
  rect(40, 16, 3, 13, '=');
  put('x', [[6, 8], [10, 12], [37, 12], [41, 8], [18, 17], [29, 17], [22, 4], [25, 5], [6, 22], [41, 22]]);
  put('n', [[8, 10], [9, 10], [38, 10], [39, 10]]);
  put('o', [[16, 5], [31, 5], [12, 14], [35, 17], [22, 21], [25, 24], [14, 28], [33, 27], [19, 26], [28, 26]]);
  return g.map((row) => row.join(''));
}

/**
 * Os mapas da partida. Cada um: grade (`rows`), pontos de defesa por papel
 * (`holds`), papéis dos 5 bots da defesa (`roles`, sorteados no round),
 * campo de força (`barrier`), para onde bot parado olha (`watch`) e setas
 * pintadas no chão (`arrows`: [x, y, ângulo, site]).
 */
const MAPS = Object.freeze({
  porto: Object.freeze({
    id: 'porto', name: 'Porto', rows: buildMapRows,
    holds: DEFENSE_HOLDS,
    roles: ['A', 'A', 'B', 'B', 'mid'],
    barrier: DEFENSE_BARRIER,
    watch: { attack: { x: 24, y: 3 }, defense: { x: 24, y: 28 } },
    arrows: [
      [19.6, 14.6, Math.PI, 'A'], [28.4, 14.2, 0, 'B'],
      [21.2, 26.2, Math.PI, 'A'], [26.6, 26.2, 0, 'B'],
      [15.0, 4.3, Math.PI, 'A'], [33.0, 3.8, 0, 'B'],
      [5.5, 25.0, -Math.PI / 2, 'A'], [41.5, 23.4, -Math.PI / 2, 'B'],
    ],
  }),
  canal: Object.freeze({
    id: 'canal', name: 'Canal', rows: buildCanalRows,
    holds: Object.freeze({
      A: [{ x: 7, y: 12 }, { x: 13, y: 11 }],
      B: [{ x: 40, y: 12 }, { x: 34, y: 11 }],
      rot: [{ x: 24, y: 5 }],
    }),
    roles: ['A', 'A', 'B', 'B', 'rot'],
    barrier: Object.freeze([
      { x1: 6, x2: 8, y: 13 }, { x1: 13, x2: 14, y: 13 },
      { x1: 39, x2: 41, y: 13 }, { x1: 33, x2: 34, y: 13 },
    ]),
    watch: { attack: { x: 24, y: 4 }, defense: { x: 24, y: 28 } },
    arrows: [
      [20.6, 26.0, Math.PI, 'A'], [27.4, 26.0, 0, 'B'],
      [7.5, 15.0, -Math.PI / 2, 'A'], [40.5, 15.0, -Math.PI / 2, 'B'],
      [18.0, 5.0, Math.PI, 'A'], [29.0, 5.0, 0, 'B'],
    ],
  }),
  refinaria: Object.freeze({
    id: 'refinaria', name: 'Refinaria', rows: buildRefinariaRows,
    holds: Object.freeze({
      A: [{ x: 6, y: 14 }, { x: 12, y: 13 }],
      B: [{ x: 41, y: 14 }, { x: 35, y: 13 }],
      C: [{ x: 24, y: 7 }],
    }),
    roles: ['A', 'A', 'B', 'B', 'C'],
    barrier: Object.freeze([
      { x1: 5, x2: 7, y: 16 }, { x1: 10, x2: 13, y: 16 },
      { x1: 40, x2: 42, y: 16 }, { x1: 34, x2: 37, y: 16 },
      { x1: 23, x2: 24, y: 14 },
    ]),
    watch: { attack: { x: 24, y: 6 }, defense: { x: 24, y: 27 } },
    arrows: [
      [20.6, 26.3, Math.PI, 'A'], [27.4, 26.3, 0, 'B'],
      [19.5, 16.6, Math.PI, 'A'], [28.5, 16.6, 0, 'B'], [24.0, 15.0, -Math.PI / 2, 'C'],
      [6.5, 20.0, -Math.PI / 2, 'A'], [41.5, 20.0, -Math.PI / 2, 'B'],
    ],
  }),
});
const MAP_IDS = Object.freeze(Object.keys(MAPS));

// Estande de Treino: sem sites, sem campo de força.
const TRAINING_MAP = Object.freeze({
  id: 'treino', name: 'Estande', rows: null, holds: {}, roles: [], barrier: [],
  watch: { attack: { x: 24, y: 3 }, defense: { x: 24, y: 28 } }, arrows: [],
});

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
    p.reserve = weaponOf(p).reserve; // munição reserva sem fim no treino
  }
}

/** Mundo a partir da grade. `map`: definição de `MAPS` (padrão: Porto). */
function createWorld(rows, map = MAPS.porto) {
  const height = rows.length;
  const width = rows[0].length;
  const solid = new Uint8Array(width * height);
  const sites = {};
  const spawns = { attack: [], defense: [] };
  const portalTiles = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const c = rows[y][x];
      if (SOLID_TILES.includes(c)) solid[y * width + x] = 1;
      if (SITE_TILES.includes(c)) (sites[c] || (sites[c] = [])).push({ x, y });
      if (c === 'T') spawns.attack.push({ x, y });
      if (c === 'D') spawns.defense.push({ x, y });
      if (c === 'P') portalTiles.push({ x, y });
    }
  }
  // Portais em pares, na ordem da grade (o mapa traz 0 ou 2).
  const portals = [];
  for (let i = 0; i + 1 < portalTiles.length; i += 2) portals.push([portalTiles[i], portalTiles[i + 1]]);
  const barrier = new Uint8Array(width * height);
  for (const seg of map.barrier) {
    for (let x = seg.x1; x <= seg.x2; x++) barrier[seg.y * width + x] = 1;
  }
  // barrierOn: o campo de força bloqueia o movimento (só na fase de compra).
  return {
    rows, width, height, solid, sites, siteNames: Object.keys(sites).sort(), spawns, portals,
    map, barrier, barrierOn: false,
  };
}

function isBarrierTile(world, tx, ty) {
  if (!world.barrierOn || !world.barrier) return false;
  if (tx < 0 || ty < 0 || tx >= world.width || ty >= world.height) return false;
  return world.barrier[ty * world.width + tx] === 1;
}

function isSolidTile(world, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= world.width || ty >= world.height) return true;
  const i = ty * world.width + tx;
  // dynSolid: paredes de habilidade (Calafetar), por round.
  return world.solid[i] === 1 || (!!world.dynSolid && world.dynSolid[i] === 1);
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
  return SITE_TILES.includes(c) ? c : null;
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
/**
 * A* em grade. `portals` (opcional, pares de tiles): cada ponta liga à
 * outra com custo 1 — só o ataque passa a caminhar por eles.
 */
function findPath(world, sx, sy, gx, gy, portals) {
  const w = world.width;
  const start = sy * w + sx;
  const goal = gy * w + gx;
  if (isSolidTile(world, gx, gy) || isSolidTile(world, sx, sy)) return null;
  if (start === goal) return [];
  const g = new Float32Array(w * world.height).fill(Infinity);
  const came = new Int32Array(w * world.height).fill(-1);
  const closed = new Uint8Array(w * world.height);
  const heap = [];
  const jump = new Map();
  if (portals) for (const [p, q] of portals) { jump.set(p.y * w + p.x, q.y * w + q.x); jump.set(q.y * w + q.x, p.y * w + p.x); }
  const h = (i) => {
    if (jump.size) return 0; // com atalho a heurística deixaria de ser admissível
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
    const far = jump.get(cur);
    if (far != null && g[cur] + 1 < g[far]) {
      g[far] = g[cur] + 1;
      came[far] = cur;
      push(far, g[far] + h(far));
    }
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
    bought: { weapon: null, armor: null, e: 0, c: 0 },
    // Habilidades: q = assinatura (recarrega), e/c = compradas, ult = abates.
    ab: { q: chargesOf(kind, 'q'), qCd: 0, e: loadout && loadout.e > 0 ? loadout.e : 0, c: loadout && loadout.c > 0 ? loadout.c : 0 },
    ult: loadout && loadout.ult > 0 ? Math.min(CONFIG.ultKills, loadout.ult) : 0,
    // Efeitos (tempo do round em que acabam).
    slowUntil: 0, slowMul: 1, blindUntil: 0, confusedUntil: 0, markedUntil: 0,
    silencedUntil: 0, clone: null,
    // Curto Circuito: fim da ultimate e se o raio está na mão (no lugar da arma).
    voltUntil: 0, beam: false, beamAt: -1, beamEnd: null,
    // Habilidade preparada (o próximo tiro a usa) e trava do gatilho.
    equipped: null, fireLock: false,
    alive: true,
    ammo: WEAPONS[weapon].mag,
    reserve: WEAPONS[weapon].reserve,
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
  if (world.dynSolid) world.dynSolid.fill(0);
  else world.dynSolid = new Uint8Array(world.width * world.height);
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
  const siteNames = world.siteNames;
  const plan = siteNames[Math.min(siteNames.length - 1, Math.floor(rng() * siteNames.length))];
  const attackers = agents.filter((a) => a.team === 'attack');
  pick(attackers, rng); // mantém a sequência do rng (antes sorteava o portador)

  const holds = world.map.holds;
  const roles = shuffle(world.map.roles, rng);
  const holdsTaken = {};
  agents.forEach((a) => {
    if (!a.bot) return;
    if (a.team === 'attack') {
      a.bot.siteGoal = pick(world.sites[plan], rng);
    } else {
      const role = roles[a.id - 5];
      a.bot.role = role;
      const taken = holdsTaken[role] || 0;
      holdsTaken[role] = taken + 1;
      a.bot.hold = holds[role][taken % holds[role].length];
    }
    a.bot.think = rng() * 0.15;
  });

  return {
    id: options.id,
    playerSide: options.playerSide,
    phase: 'freeze',
    freeze: Number.isFinite(options.freeze) ? options.freeze : CONFIG.freezeTime,
    infiniteCredits: !!options.infiniteCredits,
    // Habilidades em campo: zonas (fumaça, cura...) e objetos (canhão, parede, mina).
    zones: [],
    devices: [],
    drops: [], // armas no chão (de quem morreu ou trocou)
    projectiles: [], // habilidades em voo (Relâmpago, Geada)
    nextObjId: 1,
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
  // Paralisado (Pacificador): não planta nem desarma.
  if (a.silencedUntil > round.elapsed || a.detainedUntil > round.elapsed) return null;
  const bomb = round.bomb;
  if (a.team === 'attack' && a.hasBomb && bomb.state === 'carried' && siteAt(world, a.x, a.y)) return 'plant';
  if (a.team === 'defense' && bomb.state === 'planted' &&
      Math.hypot(a.x - bomb.x, a.y - bomb.y) <= CONFIG.defuseRange) return 'defuse';
  return null;
}

function applyDamage(round, shooter, target, amount) {
  if (!target.alive) return;
  let dmg = amount == null ? weaponOf(shooter).damage : amount;
  // Clone de Água (ultimate do Arpão): se o clone morreria, só ele morre e o
  // Arpão volta para onde ativou.
  if (target.clone && dmg >= target.hp + (target.armor || 0)) {
    endClone(round, target, true);
    return;
  }
  // Número de dano em cima do alvo (mostrado no Estande de Treino).
  round.events.push({ type: 'damage', targetId: target.id, amount: dmg });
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
  killAgent(round, target, shooter.team !== target.team ? shooter.id : null);
}

/** Morte de um agente. `killerId` null = morto pela explosão da bomba. */
function killAgent(round, target, killerId) {
  // Ultimate: cada abate conta um ponto (até 5).
  if (killerId != null) {
    const killer = round.agents[killerId];
    if (killer && killer.team !== target.team) killer.ult = Math.min(CONFIG.ultKills, killer.ult + 1);
  }
  target.deathX = target.x;
  target.deathY = target.y;
  target.clone = null;
  endAbilitiesOf(round, target);
  target.hp = 0;
  target.alive = false;
  target.wantsAction = false;
  target.moving = false;
  if (target.hasBomb) dropBomb(round, target, false);
  // A arma cai junto do corpo, com as balas que tinha (bonecos de treino não).
  if (!target.dummy) dropWeapon(round, target, target.x, target.y);
  // Assistência: quem acertou o alvo nesta vida, sem ser quem matou nem aliado dele.
  // Morte pela bomba não dá assistência.
  const assistIds = killerId == null ? []
    : target.hitBy.filter((id) => id !== killerId && round.agents[id].team !== target.team);
  target.hitBy = [];
  round.events.push({ type: 'kill', killerId, victimId: target.id, assistIds });
}

/**
 * Quem morre: as habilidades dele param na hora (fumaças, campos, rastros,
 * objetos, projéteis no ar). As ultimates seguem as próprias regras
 * (Nevasca, Pacificador).
 */
function endAbilitiesOf(round, a) {
  const world = round.world;
  if (round.zones) round.zones = round.zones.filter((z) => z.ownerId !== a.id || z.kind === 'blizzard');
  if (round.projectiles) round.projectiles = round.projectiles.filter((p) => p.ownerId !== a.id);
  for (const dv of (round.devices || []).slice()) {
    if (dv.ownerId !== a.id || dv.kind === 'peacekeeper') continue;
    if (dv.kind === 'wall' && world) removeWall(world, round, dv);
    else if (dv.kind === 'decoy') endDecoy(world, round, dv, false);
    else round.devices = round.devices.filter((d) => d !== dv);
  }
}

// ── Armas no chão ───────────────────────────────────────────────────
// Quem morre deixa cair a arma que tinha na mão (a principal; se só tinha a
// pistola, a pistola), com o tambor e o pente exatamente como estavam.
// Qualquer um pega e troca: a arma que tinha cai no lugar.

/** Força de uma arma para os bots escolherem: dano de um disparo (× bagos). */
function weaponScore(id) {
  const w = WEAPONS[id];
  return w ? w.damage * (w.pellets || 1) : 0;
}

function dropWeapon(round, a, x, y) {
  if (!WEAPONS[a.weapon]) return null;
  const id = round.nextObjId++;
  const drop = {
    id, weapon: a.weapon, ammo: a.ammo, reserve: a.reserve, x, y,
    // Cai virada para um lado qualquer (fixo por arma, sem sorteio).
    angle: (id * 2.399963) % (Math.PI * 2),
    ownerId: a.id,
  };
  round.drops.push(drop);
  round.events.push({ type: 'weaponDrop', dropId: id, weapon: a.weapon, x, y });
  return drop;
}

/** A arma no chão mais perto de `a`, dentro do alcance de pegar. */
function nearestDrop(round, a, range = CONFIG.weaponPickupRange) {
  let best = null;
  let bestD = range;
  for (const d of round.drops) {
    const dist = Math.hypot(d.x - a.x, d.y - a.y);
    if (dist <= bestD) { best = d; bestD = dist; }
  }
  return best;
}

/** Pega a arma do chão e deixa a sua no lugar (troca). */
function pickupWeapon(round, a, drop) {
  const i = round.drops.indexOf(drop);
  if (i < 0 || !a.alive) return false;
  round.drops.splice(i, 1);
  dropWeapon(round, a, drop.x, drop.y);
  a.weapon = drop.weapon;
  a.ammo = drop.ammo;
  a.reserve = drop.reserve;
  a.reload = 0;
  a.cooldown = Math.max(a.cooldown || 0, 0.25); // tempo de pôr a arma na mão
  if (a.bot) { a.bot.dropGoal = null; a.bot.goalKey = null; }
  round.events.push({ type: 'pickup', id: a.id, weapon: a.weapon });
  return true;
}

/** Bot: a melhor arma no chão (mais dano que a dele) que vale ir buscar. */
function botDropGoal(round, a) {
  if (round.phase !== 'live' || a.hasBomb) return null;
  const mine = weaponScore(a.weapon);
  let best = null;
  for (const d of round.drops) {
    if (weaponScore(d.weapon) <= mine) continue;
    if (Math.hypot(d.x - a.x, d.y - a.y) > CONFIG.botPickupRange) continue;
    // Um colega já vai buscar esta (e está mais perto): deixa para ele.
    const rival = round.agents.find((o) => o !== a && o.alive && o.bot && o.bot.dropGoal === d.id
      && Math.hypot(d.x - o.x, d.y - o.y) <= Math.hypot(d.x - a.x, d.y - a.y));
    if (rival) continue;
    if (!best || weaponScore(d.weapon) > weaponScore(best.weapon)
      || (weaponScore(d.weapon) === weaponScore(best.weapon)
        && Math.hypot(d.x - a.x, d.y - a.y) < Math.hypot(best.x - a.x, best.y - a.y))) best = d;
  }
  return best;
}

// ── Habilidades ─────────────────────────────────────────────────────
// Cada agente: q = assinatura (grátis, recarrega), e = 200, c = 300,
// x = ultimate (5 abates). Mira = direção para onde o agente olha.
const KITS = Object.freeze({
  faisca: { q: 'dash', e: 'decoy', c: 'orb', x: 'voltage' },
  aurora: { q: 'reveal', e: 'healfield', c: 'quickdose', x: 'revive' },
  nevoa: { q: 'smoke', e: 'coldfront', c: 'pit', x: 'storm' },
  ferrolho: { q: 'turret', e: 'wall', c: 'mine', x: 'peacekeeper' },
  arpao: { q: 'surge', e: 'waterbomb', c: 'dive', x: 'clone' },
});
const ABILITY_NAMES = Object.freeze({
  dash: 'Investida', decoy: 'Impedância', orb: 'Relâmpago', voltage: 'Curto Circuito',
  reveal: 'Pulso Revelador', healfield: 'Campo de Cura', quickdose: 'Dose Rápida', revive: 'Benevolência',
  smoke: 'Cortina Gélida', coldfront: 'Frente Fria', pit: 'Geada', storm: 'Nevasca',
  turret: 'Trabuco', wall: 'Calafetar', mine: 'Mina Tectônica', peacekeeper: 'Pacificador',
  surge: 'Ressaca', waterbomb: 'Hidrocanhão', dive: 'Mergulho', clone: 'Clone de Água',
});

/**
 * Regras de cada habilidade além do padrão (1 carga; a assinatura recarrega
 * em `signatureCooldown`). `charges`: cargas por round/compra; `recharge`:
 * segundos para a assinatura voltar (null = não volta no round);
 * `instant`: usa ao tocar, sem precisar atirar; `place`: usa no ponto que o
 * jogador toca/clica na tela.
 */
const ABILITY_INFO = Object.freeze({
  voltage: { instant: true },
  healfield: { charges: 2 },
  smoke: { charges: 3, recharge: null, place: true },
  turret: { recharge: null }, // volta só 25 s depois de destruído
  dive: { place: true }, // toca/clica onde vai sair (dentro do alcance)
});

// Arpão: Ressaca (sonar que empurra), Hidrocanhão (a onda da Frente Fria,
// de água, com dano), Mergulho (atravessa paredes) e Clone de Água.
const ARPAO = Object.freeze({
  hydroDmg: 70,
  diveRange: 5,
  tideTime: 10, tidePulse: 0.5, tideRange: 12, tideArc: 0.4, tideSpeed: 24, tidePush: 3, tideConfuse: 3,
});

// Ferrolho: Trabuco (como a torreta da Killjoy), Calafetar e Pacificador.
const FERROLHO = Object.freeze({
  turretHp: 100, turretDmg: 5, turretRate: 0.1, turretBurst: 3, turretPause: 1, turretRange: 14, turretArc: Math.PI / 2, turretBack: 25,
  wallTiles: 5, wallHp: 600, wallTime: 20,
  peaceHp: 100, peaceCount: 10, peaceR: 10.4, peaceTime: 10,
});

// Névoa: orbe de visão (Cortina), onda fria, campo de geada e Nevasca.
const ICE = Object.freeze({
  orbR: 1.9, orbTime: 20,
  waveSpeed: 15, waveRange: 30, chill: 20, chillTime: 5, fireSlow: 1.6,
  fieldR: 2.2, fieldTime: 6, fieldDps: 20,
  // Nevasca = Poço Peçonhento da Viper, em gelo: ao entrar o inimigo perde
  // na hora até 50 de vida (decaimento), depois 10/s, sem nunca morrer disso
  // (fica no mínimo com 1). Ao sair, o decaimento segura 2,5 s e a vida volta
  // aos poucos. A Névoa pode ficar 15 s fora (volta a encher quando entra).
  stormR: 5.6, stormGrow: 2.8, stormFuel: 15, stormEntry: 50, stormDps: 10, stormFloor: 1,
  stormLinger: 2.5, stormRegen: 10, stormSight: 0.1,
});

// Campo de Cura (Aurora): anda com ela e cura cada aliado dentro (não ela).
const HEALFIELD = Object.freeze({ r: 1.7, time: 5, perAlly: 40 });
function abilityInfo(id) {
  return ABILITY_INFO[id] || {};
}
function chargesOf(kind, slot) {
  const id = KITS[kind] && KITS[kind][slot];
  return (id && abilityInfo(id).charges) || 1;
}

// Curto Circuito (ultimate da Faísca): 10 s, +30% de velocidade, raio na mão.
const VOLTAGE = Object.freeze({ time: 10, speed: 1.3, dps: 82.8, range: 11 });

function speedMul(round, a) {
  if (a.detainedUntil > round.elapsed) return 0; // Pacificador: paralisado
  const base = a.slowUntil > round.elapsed ? a.slowMul : 1;
  return base * (a.voltUntil > round.elapsed ? VOLTAGE.speed : 1);
}

function slow(round, a, mul, seconds) {
  a.slowMul = Math.min(a.slowUntil > round.elapsed ? a.slowMul : 1, mul);
  a.slowUntil = Math.max(a.slowUntil, round.elapsed + seconds);
}

/** Ponto na mira, até `maxDist` ou um pouco antes da primeira parede. */
function aimPoint(world, a, maxDist) {
  const dx = Math.cos(a.angle);
  const dy = Math.sin(a.angle);
  const t = Math.max(0, Math.min(maxDist, raycastWall(world, a.x, a.y, dx, dy, maxDist) - 0.35));
  return { x: a.x + dx * t, y: a.y + dy * t, dx, dy, dist: t };
}

function enemiesOf(round, a) {
  return round.agents.filter((e) => e.alive && e.team !== a.team);
}

function fx(round, data) {
  round.events.push(Object.assign({ type: 'fx' }, data));
}

function addZone(round, zone) {
  zone.id = round.nextObjId++;
  zone.hit = new Set();
  round.zones.push(zone);
  return zone;
}

/** Move em linha até `dist`, parando na parede (usado no dash e no mergulho). */
/**
 * Tiles de chão ligados aos spawns (sem contar paredes de habilidade): o
 * Mergulho não pode sair num canto fechado fora do jogo.
 */
function reachableTiles(world) {
  if (world.reach) return world.reach;
  const reach = new Uint8Array(world.width * world.height);
  const starts = [...(world.spawns ? world.spawns.attack : []), ...(world.spawns ? world.spawns.defense : [])];
  if (!starts.length) { reach.fill(1); world.reach = reach; return reach; }
  const queue = [];
  for (const p of starts) {
    const k = Math.floor(p.y) * world.width + Math.floor(p.x);
    if (!reach[k]) { reach[k] = 1; queue.push(k); }
  }
  while (queue.length) {
    const k = queue.pop();
    const x = k % world.width;
    const y = Math.floor(k / world.width);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= world.width || ny >= world.height) continue;
      const nk = ny * world.width + nx;
      if (reach[nk] || world.solid[nk] === 1) continue;
      reach[nk] = 1;
      queue.push(nk);
    }
  }
  world.reach = reach;
  return reach;
}

/**
 * Onde o Mergulho sai: o ponto livre mais perto do alvo (no máximo 5 m),
 * voltando pela linha até quem mergulhou. Paredes no meio não importam.
 */
function diveSpot(world, a, tx, ty) {
  let dx = tx - a.x;
  let dy = ty - a.y;
  const d = Math.hypot(dx, dy);
  if (d > ARPAO.diveRange) { dx *= ARPAO.diveRange / d; dy *= ARPAO.diveRange / d; }
  const reach = reachableTiles(world);
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.1));
  for (let i = n; i >= 1; i--) {
    const x = a.x + (dx * i) / n;
    const y = a.y + (dy * i) / n;
    const k = Math.floor(y) * world.width + Math.floor(x);
    if (x < 0 || y < 0 || x >= world.width || y >= world.height || !reach[k]) continue;
    if (!collides(world, x, y, CONFIG.agentRadius)) return { x, y };
  }
  return null;
}

function travel(world, a, dx, dy, dist) {
  const steps = Math.ceil(dist / 0.2);
  const path = [{ x: a.x, y: a.y }];
  for (let i = 0; i < steps; i++) {
    const bx = a.x;
    const by = a.y;
    moveAgent(world, a, dx * (dist / steps), dy * (dist / steps));
    if (Math.hypot(a.x - bx, a.y - by) < 0.01) break;
    path.push({ x: a.x, y: a.y });
  }
  return path;
}

/**
 * Tiles de chão alcançáveis a partir de (x, y) andando até `r` metros
 * (a Nevasca "se molda" às paredes). Map: índice do tile → distância.
 */
function stormTiles(world, x, y, r) {
  const out = new Map();
  const sx = Math.floor(x);
  const sy = Math.floor(y);
  if (isSolidTile(world, sx, sy)) return out;
  const queue = [[sx, sy, 0]];
  out.set(sy * world.width + sx, 0);
  while (queue.length) {
    const [cx, cy, d] = queue.shift();
    for (const [dx, dy, cost] of [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]]) {
      const nx = cx + dx;
      const ny = cy + dy;
      const nd = d + cost;
      if (nd > r || isSolidTile(world, nx, ny)) continue;
      if (dx && dy && (isSolidTile(world, cx + dx, cy) || isSolidTile(world, cx, cy + dy))) continue;
      const k = ny * world.width + nx;
      if (out.has(k) && out.get(k) <= nd) continue;
      out.set(k, nd);
      queue.push([nx, ny, nd]);
    }
  }
  return out;
}

/** Raio que a Nevasca já cobriu (cresce do centro até o tamanho todo). */
function stormReach(round, z) {
  return Math.min(1, (round.elapsed - z.born) / ICE.stormGrow) * ICE.stormR;
}

/** A Nevasca (se houver) que cobre o ponto (x, y) agora. */
function blizzardAt(round, x, y) {
  if (!round.zones || !round.world) return null;
  const k = Math.floor(y) * round.world.width + Math.floor(x);
  for (const z of round.zones) {
    if (z.kind !== 'blizzard') continue;
    const d = z.tiles.get(k);
    if (d != null && d <= stormReach(round, z)) return z;
  }
  return null;
}

/**
 * A Nevasca corta a visão entre (x0, y0) e (x1, y1)? De fora não se vê
 * dentro (nem através), de dentro não se vê fora, e dentro a visão vai só
 * a 10% do alcance normal.
 */
function blizzardBlocks(round, x0, y0, x1, y1, viewer) {
  if (!round.zones || !round.zones.some((z) => z.kind === 'blizzard')) return false;
  const inA = blizzardAt(round, x0, y0);
  const inB = blizzardAt(round, x1, y1);
  // A Névoa dentro da própria Nevasca vê a zona inteira com clareza (e nada
  // fora dela), como a Viper no Poço.
  if (viewer && inA && inA.ownerId === viewer.id) return inB !== inA;
  if (inA && inB) return Math.hypot(x1 - x0, y1 - y0) > CONFIG.viewRange * ICE.stormSight;
  if (inA || inB) return true;
  const len = Math.hypot(x1 - x0, y1 - y0);
  const n = Math.ceil(len / 0.4);
  for (let i = 1; i < n; i++) {
    if (blizzardAt(round, x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n)) return true;
  }
  return false;
}

/** Frente Fria pegou o agente: tiro mais lento, -20 de vida que volta em 5 s. */
function chill(round, e) {
  const now = round.elapsed;
  e.fireSlowUntil = Math.max(e.fireSlowUntil || 0, now + ICE.chillTime);
  e.frostUntil = Math.max(e.frostUntil || 0, now + ICE.chillTime);
  if (!(e.chillDebt > 0) && e.hp > ICE.chill) {
    e.hp -= ICE.chill;
    e.chillDebt = ICE.chill;
  }
  if (e.chillDebt > 0) e.chillUntil = now + ICE.chillTime;
}

/** Lança um projétil de habilidade na mira (Relâmpago, Geada). */
function launch(round, a, opts) {
  const p = Object.assign({
    id: round.nextObjId++, team: a.team, ownerId: a.id,
    x: a.x + Math.cos(a.angle) * 0.5, y: a.y + Math.sin(a.angle) * 0.5,
    dx: Math.cos(a.angle), dy: Math.sin(a.angle), traveled: 0, born: round.elapsed, stopped: false,
  }, opts);
  round.projectiles.push(p);
  return p;
}

/** Relâmpago explode: cega por 3 s quem estiver olhando para a orbe (a dona também). */
function detonateOrb(world, round, p) {
  round.projectiles = round.projectiles.filter((q) => q !== p);
  for (const e of round.agents) {
    if (!e.alive) continue;
    if (Math.hypot(e.x - p.x, e.y - p.y) > 16) continue;
    if (canSee(world, round, e, p.x, p.y, fovOf(e))) e.blindUntil = Math.max(e.blindUntil, round.elapsed + 3);
  }
  fx(round, { fx: 'flash', color: 0xe8fbff, x: p.x, y: p.y, r: 3 });
}

/**
 * Tocar de novo numa habilidade que já está no ar (Relâmpago): age nela.
 * Retorna true se usou o toque.
 */
function recastAbility(world, round, a, slot) {
  const orb = round.projectiles.find((p) => p.kind === 'orb' && p.ownerId === a.id && p.slot === slot);
  if (orb) { detonateOrb(world, round, orb); return true; }
  // Nevasca no ar: tocar de novo na ultimate dissipa antes (como a Viper).
  const storm = slot === 'x' && round.zones.find((z) => z.kind === 'blizzard' && z.ownerId === a.id && z.until > round.elapsed);
  if (storm) { storm.until = round.elapsed; a.equipped = null; return true; }
  // Curto Circuito ativo: a ultimate põe ou tira o raio da mão.
  if (slot === 'x' && a.voltUntil > round.elapsed) {
    a.beam = !a.beam;
    a.equipped = null;
    return true;
  }
  return false;
}

/** Raio da mão (Curto Circuito): dano contínuo no primeiro alvo da mira. */
function fireBeam(world, round, a, dt) {
  const dx = Math.cos(a.angle);
  const dy = Math.sin(a.angle);
  let bestT = raycastWall(world, a.x, a.y, dx, dy, VOLTAGE.range);
  let target = null;
  let device = null;
  const r2 = CONFIG.hitRadius * CONFIG.hitRadius;
  for (const t of round.agents) {
    if (!t.alive || t.team === a.team) continue;
    const ox = t.x - a.x;
    const oy = t.y - a.y;
    const proj = ox * dx + oy * dy;
    const perp2 = ox * ox + oy * oy - proj * proj;
    if (proj < 0 || perp2 > r2) continue;
    const hit = proj - Math.sqrt(r2 - perp2);
    if (hit < bestT) { bestT = hit; target = t; }
  }
  for (const dv of round.devices) {
    if (dv.team === a.team || !shootable(dv)) continue;
    const ox = dv.x - a.x;
    const oy = dv.y - a.y;
    const proj = ox * dx + oy * dy;
    const perp2 = ox * ox + oy * oy - proj * proj;
    if (proj < 0 || perp2 > 0.25) continue;
    const hit = proj - Math.sqrt(0.25 - perp2);
    if (hit < bestT) { bestT = hit; target = null; device = dv; }
  }
  const amount = VOLTAGE.dps * dt;
  if (target) applyDamage(round, a, target, amount);
  else if (device) damageDevice(world, round, device, amount);
  else hitWallTile(world, round, a.x + dx * (bestT + 0.05), a.y + dy * (bestT + 0.05), amount);
  a.beamAt = round.elapsed;
  a.beamEnd = { x: a.x + dx * bestT, y: a.y + dy * bestT };
  // Barulho do raio: conta como tiro para quem ouve (a cada 0,25 s).
  if (!(round.elapsed - (a.beamSoundAt || -1) < 0.25)) {
    a.beamSoundAt = round.elapsed;
    round.events.push({ type: 'shot', id: a.id, shooterId: a.id, pellet: 0, team: a.team, x0: a.x, y0: a.y, x1: a.beamEnd.x, y1: a.beamEnd.y, hear: 14, beam: true });
  }
}

/** Objetos de habilidade que levam tiro (de quem é do outro time). */
function shootable(dv) {
  return dv.kind === 'turret' || dv.kind === 'decoy' || dv.kind === 'peacekeeper';
}

/**
 * Usa uma habilidade do agente. `slot`: 'q' | 'e' | 'c' | 'x'.
 * Retorna true se usou (gasta a carga, a recarga ou a ultimate).
 */
function useAbility(world, round, a, slot, rng) {
  const kit = KITS[a.kind];
  const id = kit && kit[slot];
  if (!id || !a.alive || round.phase !== 'live') return false;
  if (a.silencedUntil > round.elapsed || a.detainedUntil > round.elapsed) return false; // paralisado
  if (slot === 'x' ? a.ult < CONFIG.ultKills : a.ab[slot] <= 0) return false;
  if (!ABILITY_FX[id](world, round, a, rng || Math.random)) return false;
  if (slot === 'x') a.ult = 0;
  else {
    a.ab[slot] -= 1;
    // Assinatura: volta depois de um tempo (a não ser que a regra diga outra coisa).
    const recharge = 'recharge' in abilityInfo(id) ? abilityInfo(id).recharge : CONFIG.signatureCooldown;
    if (slot === 'q' && a.ab.q <= 0 && recharge != null) a.ab.qCd = recharge;
  }
  round.events.push({ type: 'ability', agentId: a.id, id, slot });
  return true;
}

const ABILITY_FX = {
  // ── Faísca ──
  // Investida: dash de 8 m na mira com choques; deixa círculos de
  // curto-circuito no caminho (dano em quem pisar, 2 s).
  dash(world, round, a) {
    const dx = Math.cos(a.angle);
    const dy = Math.sin(a.angle);
    const path = travel(world, a, dx, dy, 8);
    for (let i = 0; i < path.length; i += 5) addZone(round, { kind: 'trail', team: a.team, ownerId: a.id, x: path[i].x, y: path[i].y, r: 1.05, until: round.elapsed + 2 });
    const last = path[path.length - 1];
    if (path.length % 5 !== 1) addZone(round, { kind: 'trail', team: a.team, ownerId: a.id, x: last.x, y: last.y, r: 1.05, until: round.elapsed + 2 });
    fx(round, { fx: 'zap', color: 0x3fd0c9, x0: path[0].x, y0: path[0].y, x1: a.x, y1: a.y });
    return true;
  },
  // Impedância: um clone idêntico da Faísca anda reto (para onde ela olhava)
  // por 10 s. Tem 1 de vida; se morrer, cega por 3 s quem estiver vendo.
  decoy(world, round, a) {
    round.devices.push({
      id: round.nextObjId++, kind: 'decoy', team: a.team, ownerId: a.id, agentKind: a.kind,
      x: a.x + Math.cos(a.angle) * 0.4, y: a.y + Math.sin(a.angle) * 0.4, angle: a.angle,
      hp: 1, until: round.elapsed + 10, moving: true,
    });
    return true;
  },
  // Relâmpago: orbe elétrica que sai da mão, mais lenta que o tiro. Tocar de
  // novo na habilidade explode: quem estiver olhando para ela fica cego 3 s.
  orb(world, round, a) {
    launch(round, a, { kind: 'orb', speed: 7.2, maxDist: 22, life: 6, slot: 'c' });
    return true;
  },
  // Curto Circuito (ultimate): 10 s com +30% de velocidade. Tocar de novo
  // na ultimate troca a arma pelo raio da mão (72 de dano por segundo).
  voltage(world, round, a) {
    a.voltUntil = round.elapsed + VOLTAGE.time;
    a.beam = !!a.bot; // o bot já sai com o raio na mão
    a.equipped = null;
    fx(round, { fx: 'burst', color: 0x3fd0c9, x: a.x, y: a.y, r: 1.6 });
    return true;
  },

  // ── Aurora ──
  // Pulso em cone (14 m, atravessa paredes): marca os inimigos por 3 s.
  reveal(world, round, a) {
    for (const e of enemiesOf(round, a)) {
      const d = Math.hypot(e.x - a.x, e.y - a.y);
      if (d <= 14 && Math.abs(angleDiff(a.angle, Math.atan2(e.y - a.y, e.x - a.x))) < 0.55) {
        e.markedUntil = round.elapsed + 3;
        e.markedBy = a.team;
        round.intel[a.team] = { x: e.x, y: e.y, t: round.elapsed };
      }
    }
    fx(round, { fx: 'cone', color: 0x3fd0c9, x: a.x, y: a.y, angle: a.angle, r: 14 });
    return true;
  },
  // Campo de Cura: círculo no pé da Aurora que anda junto com ela (5 s).
  // Cada aliado dentro recebe até 40 de vida por campo (ela não se cura).
  healfield(world, round, a) {
    addZone(round, { kind: 'heal', team: a.team, ownerId: a.id, followId: a.id, x: a.x, y: a.y, r: HEALFIELD.r, until: round.elapsed + HEALFIELD.time, healed: new Map() });
    return true;
  },
  // Dose Rápida: cura 50 de vida na própria Aurora.
  quickdose(world, round, a) {
    if (a.hp >= CONFIG.hp) return false;
    a.hp = Math.min(CONFIG.hp, a.hp + 50);
    fx(round, { fx: 'burst', color: 0x7ee08a, x: a.x, y: a.y, r: 1.2 });
    return true;
  },
  // Benevolência (ultimate): revive o aliado caído mais perto, onde morreu,
  // com a vida cheia, sem colete, com a arma que tinha e as habilidades que
  // não tinha usado.
  revive(world, round, a) {
    let best = null;
    for (const f of round.agents) {
      if (f.alive || f.team !== a.team || f.deathX == null) continue;
      if (!best || Math.hypot(f.deathX - a.x, f.deathY - a.y) < Math.hypot(best.deathX - a.x, best.deathY - a.y)) best = f;
    }
    if (!best) return false;
    Object.assign(best, { alive: true, hp: CONFIG.hp, armor: 0, x: best.deathX, y: best.deathY, hitBy: [], moving: false });
    // A arma dele: se ainda está no chão, volta como estava; se alguém pegou,
    // volta a mesma arma, cheia.
    const own = round.drops.findIndex((d) => d.ownerId === best.id);
    if (own >= 0) {
      const d = round.drops.splice(own, 1)[0];
      Object.assign(best, { weapon: d.weapon, ammo: d.ammo, reserve: d.reserve });
    } else {
      Object.assign(best, { ammo: weaponOf(best).mag, reserve: weaponOf(best).reserve });
    }
    best.reload = 0;
    if (best.bot) best.bot.think = 0;
    fx(round, { fx: 'burst', color: 0x7ee08a, x: best.x, y: best.y, r: 2 });
    return true;
  },

  // ── Névoa ──
  // Cortina Gélida: orbe de vórtice gelado no ponto que o jogador tocar
  // (até dentro de estrutura). Fecha a visão dos dois lados por 20 s; tiro
  // atravessa. 3 cargas, não voltam no round.
  smoke(world, round, a) {
    const p = a.placeAt || aimPoint(world, a, 10);
    addZone(round, { kind: 'smoke', team: a.team, ownerId: a.id, x: p.x, y: p.y, r: ICE.orbR, until: round.elapsed + ICE.orbTime });
    return true;
  },
  // Frente Fria: rajada de vento gelado que avança 30 m no formato da visão
  // (bloqueada por paredes). Quem é pego atira mais devagar e perde 20 de
  // vida por 5 s (que voltam depois); com 20 ou menos, não perde nada.
  coldfront(world, round, a) {
    launch(round, a, { kind: 'wave', speed: ICE.waveSpeed, maxDist: ICE.waveRange, x: a.x, y: a.y, ox: a.x, oy: a.y, angle: a.angle, hit: new Set() });
    round.events.push({ type: 'wind', x: a.x, y: a.y });
    return true;
  },
  // Geada: bola de neve (mesma velocidade do Relâmpago). Ao bater em algo,
  // abre um círculo gelado: 20 de dano por segundo e lentidão.
  pit(world, round, a) {
    launch(round, a, { kind: 'snowball', speed: 9, maxDist: 20 });
    return true;
  },
  // Nevasca (ultimate, o Poço Peçonhento da Viper em gelo): tempestade que
  // se espalha pelo chão a partir da Névoa, seguindo as paredes. Ninguém vê
  // através dela; dentro, a visão cai 90% — menos para a Névoa, que vê a
  // zona inteira (e nada fora). Inimigos dentro levam decaimento (veja
  // ICE), ficam sem minimap e não revelam ninguém. Dura enquanto a Névoa
  // está dentro; fora, 15 s (enche de novo quando ela volta). Acaba se ela
  // morrer ou tocar de novo na ultimate.
  storm(world, round, a) {
    const tiles = stormTiles(world, a.x, a.y, ICE.stormR);
    addZone(round, {
      kind: 'blizzard', team: a.team, ownerId: a.id, x: a.x, y: a.y, r: ICE.stormR, until: Infinity,
      tiles, born: round.elapsed, fuel: ICE.stormFuel,
    });
    return true;
  },

  // ── Ferrolho ──
  // Trabuco: canhão que atira sozinho (dano e cadência da torreta da
  // Killjoy) num arco de 180° para onde foi posto. Tem 100 de vida; se for
  // destruído, volta a ficar disponível só 25 s depois. O Ferrolho ouve os
  // tiros dele de qualquer lugar do mapa.
  turret(world, round, a) {
    const p = aimPoint(world, a, 1.2);
    round.devices.push({
      id: round.nextObjId++, kind: 'turret', team: a.team, ownerId: a.id, x: p.x, y: p.y,
      hp: FERROLHO.turretHp, cd: 0.6, angle: a.angle, facing: a.angle, born: round.elapsed,
    });
    return true;
  },
  // Calafetar: o mecanismo cai no chão e ergue uma parede de até 5 blocos
  // (menor se o lugar for apertado) por 20 s, com 600 de vida.
  wall(world, round, a) {
    const p = aimPoint(world, a, 1.8);
    const cx = Math.floor(p.x);
    const cy = Math.floor(p.y);
    // Perpendicular à mira: se mira mais na horizontal, a parede fica em pé (eixo y).
    const vertical = Math.abs(Math.cos(a.angle)) > Math.abs(Math.sin(a.angle));
    const free = (tx, ty) => !isSolidTile(world, tx, ty)
      && !round.agents.some((x) => x.alive && Math.floor(x.x) === tx && Math.floor(x.y) === ty);
    if (!free(cx, cy)) return false;
    const tiles = [{ x: cx, y: cy }];
    // Cresce do centro para os dois lados até 5 blocos, parando na parede.
    const half = (FERROLHO.wallTiles - 1) / 2;
    for (const dir of [-1, 1]) {
      for (let k = 1; k <= half; k++) {
        const tx = vertical ? cx : cx + dir * k;
        const ty = vertical ? cy + dir * k : cy;
        if (!free(tx, ty)) break;
        tiles.push({ x: tx, y: ty });
      }
    }
    for (const t of tiles) world.dynSolid[t.y * world.width + t.x] = 1;
    round.devices.push({
      id: round.nextObjId++, kind: 'wall', team: a.team, ownerId: a.id, tiles, hp: FERROLHO.wallHp,
      until: round.elapsed + FERROLHO.wallTime, born: round.elapsed, cx: cx + 0.5, cy: cy + 0.5, vertical,
    });
    return true;
  },
  // Mina invisível: quando um inimigo chega perto, salta nele e explode (atinge quem está do lado).
  mine(world, round, a) {
    const p = aimPoint(world, a, 1);
    round.devices.push({ id: round.nextObjId++, kind: 'mine', team: a.team, ownerId: a.id, x: p.x, y: p.y, armAt: round.elapsed + 1, triggerAt: 0, targetId: null });
    return true;
  },
  // Pacificador (ultimate, como a da Killjoy): mecanismo no chão que conta
  // 10 s (todos veem) e paralisa os inimigos no raio por 10 s, sem arma na
  // mão. Tem 100 de vida: dá para destruir antes.
  peacekeeper(world, round, a) {
    round.devices.push({
      id: round.nextObjId++, kind: 'peacekeeper', team: a.team, ownerId: a.id, x: a.x, y: a.y,
      hp: FERROLHO.peaceHp, fireAt: round.elapsed + FERROLHO.peaceCount, r: FERROLHO.peaceR,
    });
    round.events.push({ type: 'peaceArmed', x: a.x, y: a.y, ownerId: a.id });
    return true;
  },

  // ── Arpão ──
  // Ressaca: solta no chão, onde está, virada para onde olha. Por 10 s manda
  // 2 pulsos de onda por segundo nessa direção (sonar, 12 m): cada pulso
  // empurra forte quem pega (3 m) e deixa confuso por 3 s.
  surge(world, round, a) {
    round.devices.push({
      id: round.nextObjId++, kind: 'tide', team: a.team, ownerId: a.id, x: a.x, y: a.y, angle: a.angle,
      born: round.elapsed, until: round.elapsed + ARPAO.tideTime, nextPulse: round.elapsed, pulses: [],
    });
    return true;
  },
  // Hidrocanhão: o mesmo arremesso da Frente Fria (onda de 30 m no cone da
  // visão, bloqueada por paredes), mas de água: 70 de dano em quem pega e
  // estoura onde bate.
  waterbomb(world, round, a) {
    const end = Math.min(ICE.waveRange, raycastWall(world, a.x, a.y, Math.cos(a.angle), Math.sin(a.angle), ICE.waveRange));
    launch(round, a, {
      kind: 'wave', effect: 'hydro', speed: ICE.waveSpeed, maxDist: ICE.waveRange,
      x: a.x, y: a.y, ox: a.x, oy: a.y, angle: a.angle, hit: new Set(), burstAt: end,
    });
    round.events.push({ type: 'wind', water: true, x: a.x, y: a.y });
    return true;
  },
  // Mergulho: afunda e sai no ponto tocado/clicado (até 5 m), atravessando
  // paredes, o Calafetar e caixas. Sem ponto (bot), 5 m à frente.
  dive(world, round, a) {
    const x0 = a.x;
    const y0 = a.y;
    const t = a.placeAt || { x: a.x + Math.cos(a.angle) * ARPAO.diveRange, y: a.y + Math.sin(a.angle) * ARPAO.diveRange };
    const spot = diveSpot(world, a, t.x, t.y);
    if (!spot) return false;
    a.x = spot.x;
    a.y = spot.y;
    fx(round, { fx: 'splash', color: 0x3fb4ff, x: x0, y: y0, r: 1.2 });
    fx(round, { fx: 'splash', color: 0x3fb4ff, x: a.x, y: a.y, r: 1.2 });
    round.events.push({ type: 'splash', x: x0, y: y0 }, { type: 'splash', x: a.x, y: a.y });
    return true;
  },
  // Ultimate: 10 s como clone de água. Se o clone morrer, só ele morre e o
  // Arpão volta para onde ativou (com a vida de antes). No fim também volta.
  clone(world, round, a) {
    a.clone = { x: a.x, y: a.y, hp: a.hp, armor: a.armor, until: round.elapsed + 10 };
    return true;
  },
};

function endClone(round, a, died) {
  const c = a.clone;
  if (!c) return;
  fx(round, { fx: 'burst', color: 0x3fd0c9, x: a.x, y: a.y, r: 1.4 });
  a.x = c.x;
  a.y = c.y;
  a.hp = c.hp;
  a.armor = c.armor;
  a.clone = null;
  a.hitBy = [];
  round.events.push({ type: 'cloneEnd', agentId: a.id, died });
}

/**
 * Fim do clone da Impedância. Morto a tiro: clarão que cega por 3 s quem
 * estiver olhando para o clone (a dona também). No fim do tempo: só se desfaz.
 */
function endDecoy(world, round, dv, killed) {
  round.devices = round.devices.filter((d) => d !== dv);
  if (killed) {
    for (const e of round.agents) {
      if (!e.alive) continue;
      if (canSee(world, round, e, dv.x, dv.y, fovOf(e))) e.blindUntil = Math.max(e.blindUntil, round.elapsed + 3);
    }
    fx(round, { fx: 'flash', color: 0xe8fbff, x: dv.x, y: dv.y, r: 2.4 });
  }
  round.events.push({ type: 'decoyEnd', id: dv.id, x: dv.x, y: dv.y, killed });
}

function removeWall(world, round, dv) {
  for (const t of dv.tiles) world.dynSolid[t.y * world.width + t.x] = 0;
  round.devices = round.devices.filter((d) => d !== dv);
  fx(round, { fx: 'burst', color: 0x9aa3af, x: dv.tiles[0].x + 0.5, y: dv.tiles[0].y + 0.5, r: 1.2 });
}

function damageDevice(world, round, dv, amount) {
  dv.hp -= amount;
  if (dv.hp > 0) return;
  if (dv.kind === 'wall') removeWall(world, round, dv);
  else if (dv.kind === 'decoy') endDecoy(world, round, dv, true);
  else {
    // Trabuco destruído: volta a ficar disponível 25 s depois.
    const owner = round.agents[dv.ownerId];
    if (dv.kind === 'turret' && owner) { owner.ab.q = 0; owner.ab.qCd = FERROLHO.turretBack; }
    round.devices = round.devices.filter((d) => d !== dv);
    fx(round, { fx: 'burst', color: 0xf26a21, x: dv.x, y: dv.y, r: 1 });
  }
}

/** Tiro que parou num bloco de parede de habilidade: dano nela. */
function hitWallTile(world, round, x, y, amount) {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  for (const dv of round.devices || []) {
    if (dv.kind === 'wall' && dv.tiles.some((t) => t.x === tx && t.y === ty)) {
      damageDevice(world, round, dv, amount);
      return;
    }
  }
}

/** Projéteis de habilidade: andam, batem na parede (ou num inimigo) e agem. */
function updateProjectiles(world, round, dt) {
  for (const p of round.projectiles.slice()) {
    if (p.kind === 'orb' && round.elapsed - p.born >= p.life) { detonateOrb(world, round, p); continue; }
    // Orbe de bot: explode quando algum inimigo estiver olhando para ela.
    if (p.kind === 'orb' && round.agents[p.ownerId] && round.agents[p.ownerId].bot && round.elapsed - p.born > 0.5
      && round.agents.some((e) => e.alive && e.team !== p.team && Math.hypot(e.x - p.x, e.y - p.y) < 14
        && canSee(world, round, e, p.x, p.y, fovOf(e)))) { detonateOrb(world, round, p); continue; }
    if (p.kind === 'wave') { updateWave(world, round, p, dt); continue; }
    if (p.stopped) continue;
    const step = p.speed * dt;
    const wall = raycastWall(world, p.x, p.y, p.dx, p.dy, step + 0.25);
    let hitAgent = null;
    if (p.kind !== 'orb') {
      hitAgent = round.agents.find((e) => e.alive && e.team !== p.team
        && segmentCircle(p.x, p.y, p.x + p.dx * step, p.y + p.dy * step, e.x, e.y, CONFIG.hitRadius));
    }
    if (wall <= step + 0.2 || hitAgent || p.traveled + step >= p.maxDist) {
      const t = Math.max(0, Math.min(step, wall - 0.25));
      p.x += p.dx * (hitAgent ? Math.min(step, Math.hypot(hitAgent.x - p.x, hitAgent.y - p.y)) : t);
      p.y += p.dy * (hitAgent ? Math.min(step, Math.hypot(hitAgent.x - p.x, hitAgent.y - p.y)) : t);
      p.stopped = true;
      if (PROJECTILE_HIT[p.kind]) PROJECTILE_HIT[p.kind](world, round, p, hitAgent);
      continue;
    }
    p.x += p.dx * step;
    p.y += p.dy * step;
    p.traveled += step;
  }
}

/**
 * Frente Fria: a frente da onda avança e pega quem ela alcança, dentro do
 * cone da visão de quem lançou e sem parede no caminho.
 */
function updateWave(world, round, p, dt) {
  const prev = p.traveled;
  p.traveled = Math.min(p.maxDist, p.traveled + p.speed * dt);
  for (const e of round.agents) {
    if (!e.alive || e.team === p.team || p.hit.has(e.id)) continue;
    const d = Math.hypot(e.x - p.ox, e.y - p.oy);
    if (d < prev - 0.6 || d > p.traveled + 0.4) continue;
    if (d > 0.6 && Math.abs(angleDiff(p.angle, Math.atan2(e.y - p.oy, e.x - p.ox))) > CONFIG.playerFov) continue;
    if (!lineOfSight(world, p.ox, p.oy, e.x, e.y)) continue;
    p.hit.add(e.id);
    if (p.effect === 'hydro') {
      applyDamage(round, round.agents[p.ownerId], e, ARPAO.hydroDmg);
      fx(round, { fx: 'splash', color: 0x3fb4ff, x: e.x, y: e.y, r: 1 });
    } else chill(round, e);
  }
  p.x = p.ox + Math.cos(p.angle) * p.traveled;
  p.y = p.oy + Math.sin(p.angle) * p.traveled;
  // Hidrocanhão: a água estoura onde bate (parede) ou no fim do alcance.
  if (p.effect === 'hydro' && p.burstAt != null && p.traveled >= p.burstAt) {
    const bx = p.ox + Math.cos(p.angle) * Math.max(0, p.burstAt - 0.3);
    const by = p.oy + Math.sin(p.angle) * Math.max(0, p.burstAt - 0.3);
    fx(round, { fx: 'splash', color: 0x3fb4ff, x: bx, y: by, r: 2 });
    round.events.push({ type: 'splash', big: true, x: bx, y: by });
    p.burstAt = null;
  }
  if (p.traveled >= p.maxDist) round.projectiles = round.projectiles.filter((q) => q !== p);
}

/**
 * Ressaca: solta um pulso a cada 0,5 s; cada pulso corre 12 m no cone para
 * onde ela foi virada e empurra (3 m) e confunde (3 s) quem pega.
 */
function updateTide(world, round, dv) {
  const now = round.elapsed;
  while (dv.nextPulse <= now && dv.nextPulse < dv.until) {
    dv.pulses.push({ born: dv.nextPulse, r: 0, hit: new Set() });
    round.events.push({ type: 'sonar', x: dv.x, y: dv.y, ownerId: dv.ownerId });
    dv.nextPulse += ARPAO.tidePulse;
  }
  for (const pl of dv.pulses) {
    const prev = pl.r;
    pl.r = Math.min(ARPAO.tideRange, (now - pl.born) * ARPAO.tideSpeed);
    for (const e of round.agents) {
      if (!e.alive || e.team === dv.team || pl.hit.has(e.id)) continue;
      const d = Math.hypot(e.x - dv.x, e.y - dv.y);
      if (d < prev - 0.6 || d > pl.r + 0.4) continue;
      const ang = Math.atan2(e.y - dv.y, e.x - dv.x);
      if (d > 0.6 && Math.abs(angleDiff(dv.angle, ang)) > ARPAO.tideArc) continue;
      if (!lineOfSight(world, dv.x, dv.y, e.x, e.y)) continue;
      pl.hit.add(e.id);
      const pa = d > 0.6 ? ang : dv.angle;
      travel(world, e, Math.cos(pa), Math.sin(pa), ARPAO.tidePush);
      e.confusedUntil = Math.max(e.confusedUntil || 0, now + ARPAO.tideConfuse);
    }
  }
  dv.pulses = dv.pulses.filter((pl) => pl.r < ARPAO.tideRange);
  if (now >= dv.until && !dv.pulses.length) round.devices = round.devices.filter((d) => d !== dv);
}

/** O que cada projétil faz ao parar. A orbe só para e espera a detonação. */
const PROJECTILE_HIT = {
  // Geada: círculo gelado onde a bola de neve bateu.
  snowball(world, round, p) {
    round.projectiles = round.projectiles.filter((q) => q !== p);
    addZone(round, { kind: 'frostfield', team: p.team, ownerId: p.ownerId, x: p.x, y: p.y, r: ICE.fieldR, until: round.elapsed + ICE.fieldTime });
    fx(round, { fx: 'burst', color: 0xe8f8ff, x: p.x, y: p.y, r: 1.4 });
  },
};

/**
 * Nevasca: enquanto a Névoa está dentro, dura; fora, gasta 15 s de fôlego
 * (que enche de novo quando ela volta). Acaba se ela morrer. Inimigos dentro
 * levam o decaimento da Viper: na entrada, até 50 na hora; depois 10/s,
 * nunca abaixo de 1. Saiu: segura 2,5 s e a vida perdida volta aos poucos.
 */
function updateBlizzards(round, dt) {
  const now = round.elapsed;
  for (const z of round.zones) {
    if (z.kind !== 'blizzard' || z.until <= now) continue;
    const owner = round.agents[z.ownerId];
    if (!owner || !owner.alive) { z.until = now; continue; }
    if (blizzardAt(round, owner.x, owner.y) === z) z.fuel = ICE.stormFuel;
    else {
      z.fuel -= dt;
      if (z.fuel <= 0) z.until = now;
    }
  }
  for (const e of round.agents) {
    if (!e.alive) { e.blizDecay = 0; e.blizIn = false; e.blizShow = 0; continue; }
    const z = blizzardAt(round, e.x, e.y);
    if (z && z.until > now && e.team !== z.team) {
      e.frostUntil = Math.max(e.frostUntil || 0, now + 0.4);
      let take = ICE.stormDps * dt;
      let entry = 0;
      if (!e.blizIn) {
        e.blizIn = true;
        entry = Math.max(0, ICE.stormEntry - (e.blizDecay || 0));
      }
      const room = Math.max(0, e.hp - ICE.stormFloor);
      entry = Math.min(entry, room);
      take = Math.min(take, room - entry);
      e.hp -= entry + take;
      e.blizDecay = (e.blizDecay || 0) + entry + take;
      e.blizLeftAt = null;
      // Números de dano: o golpe da entrada e depois a cada 10.
      if (entry >= 0.5) round.events.push({ type: 'damage', targetId: e.id, amount: Math.round(entry), storm: true });
      e.blizShow = (e.blizShow || 0) + take;
      if (e.blizShow >= ICE.stormDps - 1e-6 || (take === 0 && e.blizShow >= 0.5)) {
        round.events.push({ type: 'damage', targetId: e.id, amount: Math.round(e.blizShow), storm: true });
        e.blizShow = 0;
      }
    } else {
      if (e.blizIn) { e.blizIn = false; e.blizLeftAt = now; e.blizShow = 0; }
      if (e.blizDecay > 0 && e.blizLeftAt != null && now - e.blizLeftAt >= ICE.stormLinger) {
        const back = Math.min(e.blizDecay, ICE.stormRegen * dt);
        e.hp = Math.min(CONFIG.hp, e.hp + back);
        e.blizDecay -= back;
        if (e.blizDecay < 1e-6) { e.blizDecay = 0; e.blizLeftAt = null; }
      }
    }
  }
}

/** Inimigo de quem tem a Nevasca em volta dele (fica sem minimap). */
function inEnemyStorm(round, a) {
  if (!a || !a.alive) return false;
  const z = blizzardAt(round, a.x, a.y);
  return !!z && z.until > round.elapsed && z.team !== a.team;
}

/** Atualiza recargas, zonas, objetos e o clone. Chamado a cada passo do round. */
function updateAbilities(world, round, dt, rng) {
  const now = round.elapsed;
  for (const a of round.agents) {
    if (a.ab.q <= 0 && a.ab.qCd > 0) {
      a.ab.qCd -= dt;
      if (a.ab.qCd <= 0) { a.ab.qCd = 0; a.ab.q = chargesOf(a.kind, 'q'); }
    }
    if (a.clone && now >= a.clone.until) endClone(round, a, false);
    if (a.voltUntil && now >= a.voltUntil) { a.voltUntil = 0; a.beam = false; }
    // Frente Fria: os 20 de vida voltam depois de 5 s.
    if (a.chillDebt > 0 && now >= a.chillUntil) {
      if (a.alive) a.hp = Math.min(CONFIG.hp, a.hp + a.chillDebt);
      a.chillDebt = 0;
    }
  }
  updateProjectiles(world, round, dt);
  // Zonas que andam com o dono (Campo de Cura): somem se ele morrer.
  for (const z of round.zones) {
    if (z.followId == null) continue;
    const f = round.agents[z.followId];
    if (!f || !f.alive) { z.until = now; continue; }
    z.x = f.x;
    z.y = f.y;
  }
  // Zonas
  for (const z of round.zones) {
    for (const e of round.agents) {
      if (!e.alive || Math.hypot(e.x - z.x, e.y - z.y) > z.r) continue;
      const owner = round.agents[z.ownerId];
      const enemy = e.team !== z.team;
      if (z.kind === 'heal' && !enemy && e.id !== z.ownerId) {
        // Até 40 por aliado em cada campo, distribuídos nos 5 s.
        const done = z.healed.get(e.id) || 0;
        const add = Math.min(HEALFIELD.perAlly / HEALFIELD.time * dt, HEALFIELD.perAlly - done, CONFIG.hp - e.hp);
        if (add > 0) { e.hp += add; z.healed.set(e.id, done + add); }
      }
      else if (z.kind === 'trail' && enemy) applyDamage(round, owner, e, 25 * dt);
      else if (z.kind === 'frostfield' && enemy) {
        applyDamage(round, owner, e, ICE.fieldDps * dt);
        slow(round, e, 0.6, 0.3);
        e.frostUntil = Math.max(e.frostUntil || 0, now + 0.4);
      }
    }
  }
  updateBlizzards(round, dt);
  round.zones = round.zones.filter((z) => z.until > now);
  // Objetos
  for (const dv of round.devices.slice()) {
    if (dv.kind === 'wall') {
      if (now >= dv.until) removeWall(world, round, dv);
    } else if (dv.kind === 'decoy') {
      // Anda reto na velocidade de um agente; para na parede. Some em 10 s.
      if (now >= dv.until) { endDecoy(world, round, dv, false); continue; }
      const step = CONFIG.playerSpeed * dt;
      const nx = dv.x + Math.cos(dv.angle) * step;
      const ny = dv.y + Math.sin(dv.angle) * step;
      if (!collides(world, nx, ny, CONFIG.agentRadius)) { dv.x = nx; dv.y = ny; dv.moving = true; } else dv.moving = false;
    } else if (dv.kind === 'turret') {
      dv.cd -= dt;
      const owner = round.agents[dv.ownerId];
      let target = null;
      let bestD = FERROLHO.turretRange;
      for (const e of round.agents) {
        if (!e.alive || e.team === dv.team) continue;
        const d = Math.hypot(e.x - dv.x, e.y - dv.y);
        // Só no arco de 180° para onde o Trabuco foi posto.
        if (Math.abs(angleDiff(dv.facing, Math.atan2(e.y - dv.y, e.x - dv.x))) > FERROLHO.turretArc) continue;
        if (d < bestD && clearSight(world, round, dv.x, dv.y, e.x, e.y)) { bestD = d; target = e; }
      }
      if (target) dv.angle = Math.atan2(target.y - dv.y, target.x - dv.x);
      if (target && dv.cd <= 0 && now - dv.born > 0.8) {
        // Rajada: 3 tiros seguidos (0,1 s entre eles) e 1 s até a próxima.
        dv.shots = (dv.shots || 0) + 1;
        if (dv.shots >= FERROLHO.turretBurst) { dv.shots = 0; dv.cd = FERROLHO.turretPause; }
        else dv.cd = FERROLHO.turretRate;
        // Som de tiro: quem estiver perto ouve; o Ferrolho ouve de qualquer lugar.
        round.events.push({ type: 'shot', team: dv.team, ownerId: dv.ownerId, turret: true, x0: dv.x, y0: dv.y, x1: target.x, y1: target.y, hear: 14 });
        if (rng() < 0.85) applyDamage(round, owner, target, FERROLHO.turretDmg);
      }
    } else if (dv.kind === 'tide') {
      updateTide(world, round, dv);
    } else if (dv.kind === 'peacekeeper') {
      if (now < dv.fireAt) continue;
      // Pacificação: todo inimigo no raio (paredes não protegem) fica
      // paralisado por 10 s, sem arma na mão.
      let count = 0;
      for (const e of round.agents) {
        if (!e.alive || e.team === dv.team || Math.hypot(e.x - dv.x, e.y - dv.y) > dv.r) continue;
        e.detainedUntil = now + FERROLHO.peaceTime;
        e.equipped = null;
        e.beam = false;
        e.wantsAction = false;
        e.moving = false;
        count++;
      }
      round.devices = round.devices.filter((d) => d !== dv);
      fx(round, { fx: 'pacify', color: 0x3fd0c9, x: dv.x, y: dv.y, r: dv.r });
      round.events.push({ type: 'pacified', ownerId: dv.ownerId, count, x: dv.x, y: dv.y });
    } else if (dv.kind === 'mine') {
      if (now < dv.armAt) continue;
      if (!dv.triggerAt) {
        const e = round.agents.find((x) => x.alive && x.team !== dv.team && Math.hypot(x.x - dv.x, x.y - dv.y) < 1.6);
        if (e) { dv.triggerAt = now + 0.4; dv.targetId = e.id; }
      } else if (now >= dv.triggerAt) {
        // Gruda no alvo e explode: atinge quem estiver do lado (qualquer equipe).
        const t = round.agents[dv.targetId];
        const cx = t ? t.x : dv.x;
        const cy = t ? t.y : dv.y;
        const owner = round.agents[dv.ownerId];
        for (const e of round.agents) {
          if (e.alive && Math.hypot(e.x - cx, e.y - cy) <= 2.5) applyDamage(round, owner, e, 80);
        }
        round.devices = round.devices.filter((d) => d !== dv);
        fx(round, { fx: 'burst', color: 0xf26a21, x: cx, y: cy, r: 2.5 });
        // Explosão: o Ferrolho ouve de qualquer lugar do mapa.
        round.events.push({ type: 'boom', x: cx, y: cy, ownerId: dv.ownerId, hear: 22 });
      }
    }
  }
}

/** Uso simples das habilidades pelos bots. */
function botAbilities(world, round, a, target, rng) {
  const kit = KITS[a.kind];
  if (!kit || rng() > 0.12) return;
  const try_ = (slot) => (a.ab[slot] > 0 || (slot === 'x' && a.ult >= CONFIG.ultKills)) && useAbility(world, round, a, slot, rng);
  const hurt = a.hp < 55;
  if (target && a.kind === 'nevoa' && a.ab.q > 0 && (hurt || rng() < 0.3)) {
    // Cortina Gélida entre ela e o inimigo (fecha a linha de tiro).
    a.placeAt = { x: (a.x + target.x) / 2, y: (a.y + target.y) / 2 };
    const used = try_('q');
    a.placeAt = null;
    if (used) return;
  }
  if (target) {
    // Com alvo na mira: habilidades de ataque.
    const offense = { faisca: ['x', 'c', 'e'], aurora: ['q'], nevoa: ['x', 'e', 'c'], ferrolho: ['q'], arpao: ['e', 'q'] }[a.kind] || [];
    for (const slot of offense) if (try_(slot)) return;
  }
  if (a.kind === 'aurora') {
    if (hurt && try_('c')) return;
    // Campo de Cura: aliados feridos colados nela.
    const near = round.agents.filter((f) => f.alive && f.team === a.team && f !== a && f.hp < 70
      && Math.hypot(f.x - a.x, f.y - a.y) < HEALFIELD.r);
    if (near.length && try_('e')) return;
    if (round.agents.some((f) => !f.alive && f.team === a.team)) try_('x');
  }
  if (a.kind === 'ferrolho') {
    if (!round.devices.some((d) => d.kind === 'mine' && d.ownerId === a.id) && try_('c')) return;
    // Pacificador: bomba plantada perto, ou 2+ inimigos à vista.
    const seen = visibleEnemies(world, round, a, true).filter((e) => Math.hypot(e.x - a.x, e.y - a.y) < FERROLHO.peaceR);
    if ((round.bomb.state === 'planted' && Math.hypot(round.bomb.x - a.x, round.bomb.y - a.y) < 8) || seen.length >= 2) try_('x');
    if (target && try_('e')) return;
  }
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
      // Habilidades compradas e não usadas (ficam mesmo se morrer) e abates da ultimate.
      e: 0, c: 0, ult: 0,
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
 * pontos de combate, e +200 por abate, +50 por assistência e +50 por
 * morrer nos créditos.
 */
function recordKill(stats, round, ev) {
  const row = (id) => stats[statKey(round.agents[id])];
  const victim = row(ev.victimId);
  victim.d += 1;
  victim.score += CONFIG.deathScore;
  victim.credits += CONFIG.deathCredits;
  victim.lastGain += CONFIG.deathCredits;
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
 * Fim do round: +1500 para quem venceu, +1200 para quem perdeu (vivo ou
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
    row.e = a.ab.e;
    row.c = a.ab.c;
    row.ult = a.ult;
  }
}

/** Equipamento de cada vaga para o `createRound`. */
function loadoutsFrom(stats) {
  const out = {};
  for (const [key, row] of Object.entries(stats)) {
    out[key] = { weapon: row.weapon, armor: row.armor, e: row.e, c: row.c, ult: row.ult };
  }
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
    row.e = 0;
    row.c = 0;
    row.ult = 0; // virou de lado: os pontos de ultimate zeram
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
  // No Estande de Treino dá para comprar a qualquer hora.
  if (!round || !a.alive || (round.phase !== 'freeze' && round.mode !== 'training')) return false;
  const row = stats[statKey(a)];
  if (!row) return false;
  // Desempate: dinheiro infinito (nada custa, nada é devolvido).
  const price = (item) => (round.infiniteCredits ? 0 : item.price);
  const weapon = WEAPONS[itemId];
  const armor = ARMORS[itemId];
  // Habilidades compradas: 'ab_e' (200) e 'ab_c' (300). Cada compra enche
  // as cargas da habilidade (1, ou mais: Campo de Cura tem 2).
  if (itemId === 'ab_e' || itemId === 'ab_c') {
    const slot = itemId.slice(3);
    const cost = round.infiniteCredits ? 0 : CONFIG.abilityPrices[slot];
    const full = chargesOf(a.kind, slot);
    if (a.bought[slot] > 0) {
      // Vende o que foi comprado neste round.
      row.credits += cost;
      a.ab[slot] = a.bought['had' + slot] || 0;
      a.bought[slot] = 0;
    } else {
      if (a.ab[slot] >= full || row.credits < cost) return false;
      row.credits -= cost;
      a.bought['had' + slot] = a.ab[slot];
      a.ab[slot] = full;
      a.bought[slot] = 1; // comprado neste round (dá para vender)
    }
    row[slot] = a.ab[slot];
    return true;
  }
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
    a.reserve = weaponOf(a).reserve;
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
    // Com o que sobrar: as duas habilidades compradas.
    if (round.infiniteCredits || row.credits >= 300) buyItem(stats, round, a, 'ab_c');
    if (round.infiniteCredits || row.credits >= 200) buyItem(stats, round, a, 'ab_e');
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
  if (a.reload > 0 || a.ammo >= w.mag || a.reserve <= 0) return;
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
  // Objetos inimigos também levam tiro (Trabuco, clone da Impedância, Pacificador).
  let device = null;
  for (const dv of round.devices || []) {
    if (!shootable(dv) || dv.team === shooter.team) continue;
    const ox = dv.x - shooter.x;
    const oy = dv.y - shooter.y;
    const proj = ox * dx + oy * dy;
    if (proj < 0) continue;
    const perp2 = ox * ox + oy * oy - proj * proj;
    if (perp2 > 0.25) continue;
    const hit = proj - Math.sqrt(0.25 - perp2);
    if (hit < bestT) { bestT = hit; best = null; device = dv; }
  }
  return { target: best, device, dist: bestT, dx, dy };
}

function tryFire(world, round, a, rng, spread) {
  if (round.phase !== 'live') return false;
  if (!a.alive || a.reload > 0 || a.cooldown > 0) return false;
  if (a.ammo <= 0) { startReload(a); return false; }
  const w = weaponOf(a);
  a.ammo--;
  // Frente Fria: atira mais devagar por um tempo.
  a.cooldown = w.interval * (a.fireSlowUntil > round.elapsed ? ICE.fireSlow : 1);
  // Desvio da arma; andando, soma a imprecisão por movimentação (IMP).
  const dev = spread + w.spread
    + (a.moving ? CONFIG.moveInaccuracy * (a.walking ? CONFIG.walkInaccuracy : 1)
      * CONFIG.moveSpreadMax * (w.moveSpread || 1) : 0);
  // Escopeta: vários bagos, cada um com o próprio desvio.
  for (let i = 0; i < (w.pellets || 1); i++) {
    const shot = traceShot(world, round, a, a.angle + (rng() - 0.5) * 2 * dev);
    if (i < 3) {
      round.events.push({
        type: 'shot', id: a.id, shooterId: a.id, pellet: i, team: a.team, x0: a.x, y0: a.y, hear: w.sound,
        x1: a.x + shot.dx * shot.dist, y1: a.y + shot.dy * shot.dist,
      });
    }
    if (shot.target) applyDamage(round, a, shot.target, w.damage);
    else if (shot.device) damageDevice(world, round, shot.device, w.damage);
    else hitWallTile(world, round, a.x + shot.dx * (shot.dist + 0.05), a.y + shot.dy * (shot.dist + 0.05), w.damage);
  }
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
 * Fumaça também corta a visão. `halfFov` null ignora o cone (visão 360°).
 */
function canSee(world, round, viewer, x, y, halfFov) {
  const d = Math.hypot(x - viewer.x, y - viewer.y);
  if (d > CONFIG.viewRange) return false;
  if (halfFov != null && d > (viewer.bot ? CONFIG.botNearSense : CONFIG.nearSense) &&
      Math.abs(angleDiff(viewer.angle, Math.atan2(y - viewer.y, x - viewer.x))) > halfFov) return false;
  return clearSight(world, round, viewer.x, viewer.y, x, y, viewer);
}

/**
 * Marcado pelo Pulso Revelador da equipe `team`, e só enquanto dura (3 s):
 * para essa equipe, a Cortina e a Nevasca não escondem esse agente.
 */
function revealedTo(round, team, e) {
  return e.markedUntil > round.elapsed && e.markedBy === team;
}

/** canSee de um agente: o revelado pelo Pulso aparece através da fumaça (paredes ainda tapam). */
function canSeeAgent(world, round, viewer, e, halfFov) {
  if (!revealedTo(round, viewer.team, e)) return canSee(world, round, viewer, e.x, e.y, halfFov);
  const d = Math.hypot(e.x - viewer.x, e.y - viewer.y);
  if (d > CONFIG.viewRange) return false;
  if (halfFov != null && d > (viewer.bot ? CONFIG.botNearSense : CONFIG.nearSense) &&
      Math.abs(angleDiff(viewer.angle, Math.atan2(e.y - viewer.y, e.x - viewer.x))) > halfFov) return false;
  return lineOfSight(world, viewer.x, viewer.y, e.x, e.y);
}

function visibleEnemies(world, round, a, useFov) {
  const out = [];
  // Cego (Clarão Estático, Frente Fria): não vê ninguém.
  if (a.blindUntil > round.elapsed) return out;
  for (const e of round.agents) {
    if (!e.alive || e.team === a.team) continue;
    if (canSeeAgent(world, round, a, e, useFov ? CONFIG.botFov : null)) out.push({ e, d: Math.hypot(e.x - a.x, e.y - a.y) });
  }
  out.sort((p, q) => p.d - q.d);
  return out.map((p) => p.e);
}

/**
 * Algum agente vivo de `team` enxerga `target`? Visão compartilhada pela
 * equipe, cada um com o seu cone (usado pela névoa de guerra da cena).
 */
function visibleToTeam(world, round, team, target) {
  // Marcado pelo Pulso Revelador: o time de quem marcou vê, só enquanto dura.
  if (target.team !== team && revealedTo(round, team, target)) return true;
  for (const a of round.agents) {
    if (!a.alive || a.team !== team) continue;
    if (a.blindUntil > round.elapsed) continue;
    if (canSee(world, round, a, target.x, target.y, fovOf(a))) return true;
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
      // Só a grade fixa: paredes de habilidade (dynSolid) são temporárias.
      const at = (tx, ty) => world.solid[ty * world.width + tx];
      const a = at(vx - 1, vy - 1);
      const b = at(vx, vy - 1);
      const c = at(vx - 1, vy);
      const d = at(vx, vy);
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

/** Bots que ouvem um passo ou tiro inimigo (sem ver) guardam de onde veio. */
function botsHear(world, round, from) {
  for (let i = from; i < round.events.length; i++) {
    const ev = round.events[i];
    if (ev.type !== 'step' && !(ev.type === 'shot' && !ev.pellet)) continue;
    for (const b of round.agents) {
      if (!b.alive || !b.bot || !hearsSound(world, round, b, ev)) continue;
      b.bot.heard = { x: ev.type === 'shot' ? ev.x0 : ev.x, y: ev.type === 'shot' ? ev.y0 : ev.y, t: round.elapsed };
    }
  }
}

/**
 * `listener` ouve o evento de som (`shot` ou `step`) sem ver quem o fez?
 * Som atravessa parede; só conta inimigo fora da visão da equipe.
 */
function hearsSound(world, round, listener, ev) {
  if (!listener) return false;
  // O Ferrolho ouve o Trabuco e a mina dele de qualquer lugar.
  if (ev.ownerId != null && ev.ownerId === listener.id) return true;
  if (ev.team === listener.team) return false;
  const range = ev.type === 'shot' ? ev.hear || CONFIG.shotHearRange : ev.type === 'step' ? CONFIG.stepHearRange : 0;
  const x = ev.type === 'shot' ? ev.x0 : ev.x;
  const y = ev.type === 'shot' ? ev.y0 : ev.y;
  if (Math.hypot(x - listener.x, y - listener.y) > range) return false;
  const source = round.agents[ev.id];
  return !(source && source.alive && visibleToTeam(world, round, listener.team, source));
}

/** Linha de visão que também é cortada pela fumaça (Cortina Gélida). */
function clearSight(world, round, x0, y0, x1, y1, viewer) {
  return lineOfSight(world, x0, y0, x1, y1) && !smokeBlocks(round, x0, y0, x1, y1) && !blizzardBlocks(round, x0, y0, x1, y1, viewer);
}

function smokeBlocks(round, x0, y0, x1, y1) {
  if (!round.zones) return false;
  for (const z of round.zones) {
    if (z.kind !== 'smoke') continue;
    // Os dois dentro da mesma Cortina: se veem (só o interior é visível).
    if (Math.hypot(x0 - z.x, y0 - z.y) < z.r && Math.hypot(x1 - z.x, y1 - z.y) < z.r) continue;
    if (segmentCircle(x0, y0, x1, y1, z.x, z.y, z.r)) return true;
  }
  return false;
}

/** O segmento (x0,y0)-(x1,y1) passa a menos de r de (cx,cy)? */
function segmentCircle(x0, y0, x1, y1, cx, cy, r) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((cx - x0) * dx + (cy - y0) * dy) / len2));
  return Math.hypot(x0 + dx * t - cx, y0 + dy * t - cy) < r;
}

function applyPlayer(world, round, a, input, dt, rng) {
  if (typeof input.aim === 'number' && Number.isFinite(input.aim)) {
    a.angle = input.aim; // sem ajuda de mira: o tiro vai para onde o jogador mira
  }
  if (input.drop) dropBomb(round, a, true);
  // Pegar a arma do chão (botão PEGAR / tecla V): troca pela que tem na mão.
  if (input.pickup && round.phase === 'live') {
    const d = nearestDrop(round, a);
    if (d) pickupWeapon(round, a, d);
  }
  a.wantsAction = !!input.action && actionFor(world, round, a) !== null;
  if (input.reload) startReload(a);
  // Confuso (Ressaca, Fosso do Diabo): o movimento sai invertido.
  const flip = a.confusedUntil > round.elapsed ? -1 : 1;
  const mx = (input.move ? input.move.x : 0) * flip;
  const my = (input.move ? input.move.y : 0) * flip;
  // Tocar na habilidade só prepara (ou cancela); o próximo "tiro" a usa.
  // Habilidade que já está no ar (Relâmpago) ou ativa (Curto Circuito): o
  // toque age nela. Instantânea (ultimate da Faísca): usa na hora.
  if (input.ability && round.phase === 'live' && recastAbility(world, round, a, input.ability)) {
    // já usou o toque
  } else if (input.ability && abilityInfo(KITS[a.kind] && KITS[a.kind][input.ability]).instant) {
    if (canUseAbility(round, a, input.ability)) useAbility(world, round, a, input.ability, rng);
  } else if (input.ability) toggleEquip(round, a, input.ability);
  if (a.equipped && !canUseAbility(round, a, a.equipped)) a.equipped = null;
  const mag = Math.min(1, Math.hypot(mx, my));
  a.moving = !a.wantsAction && mag > 0.05;
  a.walking = a.moving && !!input.walk;
  if (a.moving) {
    const walk = a.walking ? CONFIG.walkSpeed : 1;
    const k = (CONFIG.playerSpeed * speedMul(round, a) * walk * dt * mag) / Math.hypot(mx, my);
    moveAgent(world, a, mx * k, my * k);
  }
  if (!input.fire) a.fireLock = false;
  const held = a.detainedUntil > round.elapsed; // Pacificador: sem arma na mão
  if (held) {
    // paralisado: não atira nem usa habilidade
  } else if (input.fire && a.equipped && !a.fireLock && round.phase === 'live') {
    // Atirar com a habilidade preparada: usa a habilidade (não gasta munição).
    // As de posicionar (Cortina Gélida) vão no ponto tocado/clicado.
    a.placeAt = input.point && Number.isFinite(input.point.x) ? { x: input.point.x, y: input.point.y } : null;
    useAbility(world, round, a, a.equipped, rng);
    a.placeAt = null;
    a.equipped = null;
    a.fireLock = true; // a arma só volta a atirar depois de soltar o gatilho
  } else if (input.fire && !a.wantsAction && !a.fireLock && !a.equipped && a.beam && a.voltUntil > round.elapsed) {
    fireBeam(world, round, a, dt); // Curto Circuito: raio contínuo enquanto segura
  } else if (input.fire && !a.wantsAction && !a.fireLock && !a.equipped) {
    tryFire(world, round, a, rng, CONFIG.playerSpread);
  }
}

/** A habilidade do slot pode ser usada agora? */
function canUseAbility(round, a, slot) {
  if (!a.alive || round.phase !== 'live' || a.silencedUntil > round.elapsed || a.detainedUntil > round.elapsed) return false;
  if (!KITS[a.kind] || !KITS[a.kind][slot]) return false;
  return slot === 'x' ? a.ult >= CONFIG.ultKills : a.ab[slot] > 0;
}

/** Prepara a habilidade (ou cancela, tocando de novo na mesma). */
function toggleEquip(round, a, slot) {
  if (a.equipped === slot) a.equipped = null;
  else if (canUseAbility(round, a, slot)) a.equipped = slot;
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
  b.path = findPath(world, st.x, st.y, gt.x, gt.y, a.team === 'attack' ? world.portals : null) || [];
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
  // Arma melhor no chão por perto: vai pegar (menos quem tem de desarmar).
  const mustDefuse = a.team === 'defense' && bomb.state === 'planted' && nearestBotTo(round, 'defense', bomb) === a;
  const drop = mustDefuse ? null : botDropGoal(round, a);
  b.dropGoal = drop ? drop.id : null;
  if (drop) return { x: drop.x, y: drop.y };
  if (a.team === 'attack') {
    // Bomba no chão: o bot mais perto vai buscar. No começo do round, se o
    // jogador ataca, os bots esperam um pouco para ele poder pegar primeiro.
    const waitPlayer = bomb.fresh && round.playerSide === 'attack' && round.elapsed < CONFIG.bombGrabDelay;
    if (bomb.state === 'dropped' && !waitPlayer && nearestBotTo(round, 'attack', bomb) === a) return { x: bomb.x, y: bomb.y };
    if (bomb.state === 'planted') {
      if (!b.guardGoal) b.guardGoal = guardSpot(world, bomb, rng);
      return b.guardGoal;
    }
    // Perdeu o inimigo de vista há pouco e ele estava perto: vai procurar.
    const seen = b.lastSeen && round.elapsed - b.lastSeen.t < CONFIG.botSearchMemory ? b.lastSeen : null;
    if (seen && Math.hypot(seen.x - a.x, seen.y - a.y) < 10) return { x: seen.x, y: seen.y };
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
  // Zona fixa do papel sorteado no round (`roles` do mapa).
  return { x: b.hold.x + 0.5, y: b.hold.y + 0.5 };
}


function followPath(world, round, a, dt) {
  const b = a.bot;
  a.moving = false;
  if (!b.path || b.pathIdx >= b.path.length) {
    // Parado: olha para o último som inimigo que ouviu; senão, para o
    // lado de onde o inimigo costuma vir (`watch` do mapa).
    const heard = b.heard && round.elapsed - b.heard.t < CONFIG.botHearMemory ? b.heard : null;
    const seen = b.lastSeen && round.elapsed - b.lastSeen.t < CONFIG.botSearchMemory ? b.lastSeen : null;
    const w = heard || seen || world.map.watch[a.team];
    a.angle = rotateToward(a.angle, Math.atan2(w.y - a.y, w.x - a.x), CONFIG.botTurnRate * (heard ? 0.8 : 0.3) * dt);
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
  const step = Math.min(d, CONFIG.botSpeed * (a.speedNow || 1) * dt);
  const flip = a.confusedNow ? -1 : 1;
  moveAgent(world, a, ((wp.x - a.x) / d) * step * flip, ((wp.y - a.y) / d) * step * flip);
  a.angle = rotateToward(a.angle, Math.atan2(wp.y - a.y, wp.x - a.x), CONFIG.botTurnRate * dt);
  a.moving = true;
}

function updateBot(world, round, a, dt, rng) {
  const b = a.bot;
  // Pacificador: paralisado, sem arma na mão.
  if (a.detainedUntil > round.elapsed) { a.moving = false; a.wantsAction = false; return; }
  b.think -= dt;
  if (b.think <= 0) {
    b.think = 0.15;
    const enemy = visibleEnemies(world, round, a, true)[0] || null;
    if (enemy) {
      if (b.targetId !== enemy.id) {
        b.targetId = enemy.id;
        // Quem está parado "segurando o ângulo" reage mais rápido.
        b.reaction = CONFIG.botReaction * (0.7 + rng() * 0.6) * (a.moving ? 1.25 : 0.7);
        // Já esperava o inimigo ali (ouviu o som): reage mais rápido.
        const h = b.heard;
        if (h && round.elapsed - h.t < CONFIG.botHearMemory && Math.hypot(enemy.x - h.x, enemy.y - h.y) < 4) b.reaction *= 0.6;
      }
      round.intel[a.team] = { x: enemy.x, y: enemy.y, t: round.elapsed };
      b.lastSeen = { x: enemy.x, y: enemy.y, t: round.elapsed };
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
    // Defesa antes do plant: segura o ângulo e espera (não vai para cima).
    const holding = a.team === 'defense' && round.bomb.state !== 'planted';
    if (dist > range * 0.9 && holding) {
      // fora do alcance da arma: fica parado mirando, esperando chegar
    } else if (dist > range * 0.9) {
      // Arma de alcance curto: chega mais perto antes de atirar.
      const k = (CONFIG.botSpeed * dt) / dist;
      moveAgent(world, a, (target.x - a.x) * k, (target.y - a.y) * k);
      a.moving = true;
    } else if (b.reaction <= 0 && Math.abs(angleDiff(a.angle, desired)) < 0.12) {
      botAbilities(world, round, a, target, rng);
      if (a.beam && a.voltUntil > round.elapsed) fireBeam(world, round, a, dt);
      else tryFire(world, round, a, rng, CONFIG.botSpread);
    }
    return;
  }
  // Sem inimigo à vista: atira em objeto inimigo que estiver vendo (clone,
  // Trabuco, Pacificador, Calafetar).
  const obj = round.phase === 'live' && !(a.blindUntil > round.elapsed) ? botObjectTarget(world, round, a) : null;
  if (obj) {
    a.moving = false;
    const desired = Math.atan2(obj.y - a.y, obj.x - a.x);
    a.angle = rotateToward(a.angle, desired, CONFIG.botTurnRate * dt);
    if (Math.abs(angleDiff(a.angle, desired)) < 0.12) {
      if (a.beam && a.voltUntil > round.elapsed) fireBeam(world, round, a, dt);
      else tryFire(world, round, a, rng, CONFIG.botSpread);
    }
    return;
  }
  if (round.phase === 'live') botAbilities(world, round, a, null, rng);
  if (actionFor(world, round, a)) {
    a.wantsAction = true;
    a.moving = false;
    return;
  }
  if (b.dropGoal != null) {
    const d = round.drops.find((x) => x.id === b.dropGoal);
    if (d && Math.hypot(d.x - a.x, d.y - a.y) <= CONFIG.weaponPickupRange) {
      pickupWeapon(round, a, d);
      return;
    }
  }
  if (a.ammo < weaponOf(a).mag * 0.4) startReload(a);
  followPath(world, round, a, dt);
}

/** Objeto inimigo à vista para o bot atirar (o mais perto, no alcance da arma). */
function botObjectTarget(world, round, a) {
  if (a.detainedUntil > round.elapsed) return null;
  const range = Math.min(weaponOf(a).range, CONFIG.viewRange);
  let best = null;
  let bestD = range;
  for (const dv of round.devices) {
    if (dv.team === a.team) continue;
    let x = dv.x;
    let y = dv.y;
    if (dv.kind === 'wall') {
      // Mira no bloco da parede mais perto.
      let tb = null;
      for (const t of dv.tiles) {
        const d = Math.hypot(t.x + 0.5 - a.x, t.y + 0.5 - a.y);
        if (!tb || d < tb.d) tb = { x: t.x + 0.5, y: t.y + 0.5, d };
      }
      if (!tb) continue;
      x = tb.x; y = tb.y;
      const d = tb.d;
      // A parede tapa a si mesma: basta ver até a frente dela.
      const fx_ = x - ((x - a.x) / d) * 0.6;
      const fy_ = y - ((y - a.y) / d) * 0.6;
      if (d < bestD && canSee(world, round, a, fx_, fy_, CONFIG.botFov)) { best = { x, y, dv }; bestD = d; }
      continue;
    }
    if (!shootable(dv)) continue;
    const d = Math.hypot(x - a.x, y - a.y);
    if (d < bestD && canSee(world, round, a, x, y, CONFIG.botFov)) { best = { x, y, dv }; bestD = d; }
  }
  return best;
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

/** Intervalo até o próximo bipe da bomba plantada: mais curto quanto menos tempo falta. */
function bombBeepInterval(timer) {
  const k = Math.max(0, Math.min(1, timer / CONFIG.bombTime));
  return CONFIG.bombBeepFast + (CONFIG.bombBeepSlow - CONFIG.bombBeepFast) * Math.pow(k, CONFIG.bombBeepCurve);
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
    // Parou: volta para o nível salvo (0, ou a metade se já tinha passado dela).
    if (bomb.defuseProgress >= CONFIG.defuseHalf) bomb.defuseSaved = CONFIG.defuseHalf;
    bomb.defuseProgress = bomb.defuseSaved || 0;
    bomb.defusing = false;
  }
  bomb.defuserId = defuser ? defuser.id : null;
  if (defuser) {
    // Começou (ou recomeçou) a desarmar: barulho de desarme, todas as vezes.
    if (!bomb.defusing) {
      bomb.defusing = true;
      round.events.push({ type: 'defuseStart', x: bomb.x, y: bomb.y, defuserId: defuser.id });
    }
    bomb.defuseProgress += dt;
    if (bomb.defuseProgress >= CONFIG.defuseHalf) bomb.defuseSaved = CONFIG.defuseHalf;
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
  if (round.phase === 'ended' || round.mode === 'training') return;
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
      if (a.isPlayer) applyPlayer(world, round, a, { move: input.move, aim: input.aim, walk: input.walk }, dt, rng);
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
  const soundFrom = round.events.length; // sons deste passo: os bots ouvem
  round.elapsed += dt;
  if (round.bomb.state !== 'planted') round.time = Math.max(0, round.time - dt);
  for (const a of round.agents) {
    if (!a.alive) continue;
    a.cooldown = Math.max(0, a.cooldown - dt);
    if (a.reload > 0) {
      a.reload -= dt;
      if (a.reload <= 0) {
        // Recarga tira do pente reserva; sem reserva, a arma fica vazia.
        const take = Math.min(weaponOf(a).mag - a.ammo, a.reserve);
        a.reload = 0; a.ammo += take; a.reserve -= take;
      }
    }
  }
  round.world = world;
  for (const a of round.agents) {
    // Velocidade e confusão do momento (usados no caminho dos bots).
    a.speedNow = speedMul(round, a);
    a.confusedNow = a.confusedUntil > round.elapsed;
  }
  for (const a of round.agents) {
    if (!a.alive) continue;
    const px = a.x;
    const py = a.y;
    if (a.isPlayer) applyPlayer(world, round, a, input, dt, rng);
    else if (a.bot) updateBot(world, round, a, dt, rng);
    // Passos: quem corre faz barulho (só o deslocamento próprio, não o
    // empurrão). Andando devagar (Shift / ANDAR) não sai som.
    if (a.moving && !a.walking) {
      a.stepAcc += Math.hypot(a.x - px, a.y - py);
      if (a.stepAcc >= CONFIG.stepDistance) {
        a.stepAcc -= CONFIG.stepDistance;
        a.lastStepAt = round.elapsed;
        round.events.push({ type: 'step', id: a.id, team: a.team, x: a.x, y: a.y });
      }
    }
  }
  botsHear(world, round, soundFrom);
  separateAgents(world, round);
  usePortals(world, round);
  updateAbilities(world, round, dt, rng);
  if (round.mode === 'training') updateDummies(round);
  updateBomb(world, round, dt);
  checkRoundEnd(round);
}

/**
 * Portais (Canal): atacante vivo que pisa numa ponta sai na outra. Para usar
 * de novo, precisa sair de cima do portal e esperar `portalCooldown`.
 */
function usePortals(world, round) {
  if (!world.portals || !world.portals.length) return;
  const r = CONFIG.portalRadius;
  for (const a of round.agents) {
    if (!a.alive || a.team !== 'attack' || a.kind === 'dummy') continue;
    if (a.portalLock) {
      if (Math.hypot(a.x - a.portalLock.x, a.y - a.portalLock.y) > r + 0.35) a.portalLock = null;
      else continue;
    }
    if (a.portalReady > round.elapsed) continue;
    for (const pair of world.portals) {
      for (let k = 0; k < 2; k++) {
        const from = pair[k];
        const to = pair[1 - k];
        if (Math.hypot(a.x - (from.x + 0.5), a.y - (from.y + 0.5)) > r) continue;
        const x0 = a.x;
        const y0 = a.y;
        a.x = to.x + 0.5;
        a.y = to.y + 0.5;
        a.portalLock = { x: a.x, y: a.y };
        a.portalReady = round.elapsed + CONFIG.portalCooldown;
        if (a.bot) { a.bot.path = null; a.bot.goalKey = null; a.bot.think = 0; }
        round.events.push({ type: 'portal', id: a.id, team: a.team, x0, y0, x1: a.x, y1: a.y });
        break;
      }
      if (a.portalLock) break;
    }
  }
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
// Campo de força da fase de compra (`barrier` do mapa) e os efeitos de toque.
let barrierGroup = null;
const barrierSegs = [];
const barrierFx = [];
let barrierTime = 0;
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
let matchStats = {}; // K/D/A e pontos de combate da partida (zera no round 1)
let scoreOpen = false;
let shopOpen = false;
const raycaster = typeof THREE !== 'undefined' ? new THREE.Raycaster() : null;
const groundPlane = typeof THREE !== 'undefined' ? new THREE.Plane(new THREE.Vector3(0, 1, 0), 0) : null;

const labels = {
  you: 'Você',
  walk: 'ANDAR',
  plant: 'PLANTAR',
  defuse: 'DESARMAR',
  planting: 'Plantando a bomba…',
  defusing: 'Desarmando…',
  freeze: 'Fase de compra',
  objectiveAttack: 'Leve a bomba ao site {site} e plante',
  objectiveAttackSupport: 'Apoie o plant no site {site}',
  objectiveDefense: 'Defenda os sites {sites}',
  objectiveDefuse: 'Bomba no site {site}: desarme!',
  objectiveProtect: 'Proteja a bomba no site {site}',
  bombDropped: 'A bomba caiu! Recupere-a',
  spectating: 'Você morreu — assistindo {name}',
  reloading: 'Recarregando',
  bombPlanted: 'Bomba plantada!',
  roundOver: 'Fim do round',
  bombKill: 'BOMBA',
  dropBomb: 'SOLTAR BOMBA',
  pickupWeapon: 'PEGAR',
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
  trainingObjective: 'Estande de Treino · dinheiro e habilidades infinitos',
  shopAbilities: 'HABILIDADES',
  abilityReady: 'PRONTA',
  abilityActive: 'ATIVA',
  abilityTapForBeam: 'TOQUE: RAIO',
  abilityEquipped: '{name} preparada: atire para usar',
  ultLabel: 'ULT',
  ultKillsLeft: 'FALTAM {n}',
  ultKillsLeftOne: 'FALTA 1',
  ultReadyBanner: 'ULTIMATE PRONTA!',
  shopNextRound: 'PRÓXIMO ROUND: {n} (mínimo, se perder)',
  summaryTitle: 'PLACAR FINAL',
  matchMvp: 'MVP DA PARTIDA',
  teamMvp: 'MVP DA EQUIPE',
  statusBlind: 'CEGO',
  statusConfused: 'CONFUSO',
  statusSlow: 'LENTO',
  statusSilenced: 'SEM HABILIDADES',
  statusOvercharge: 'SOBRECARGA',
  statusClone: 'CLONE DE ÁGUA',
  statusDetained: 'PARALISADO',
  statusChilled: 'GELADO',
  pacified: '{n} INIMIGOS PARALISADOS',
  pacifiedOne: '1 INIMIGO PARALISADO',
  pacifiedNone: 'NENHUM INIMIGO PARALISADO',
};

const input = {
  move: { x: 0, y: 0 },
  aim: null,
  fire: false,
  action: false,
  reload: false,
  drop: false,
  pickup: false, // pegar a arma do chão (botão PEGAR / tecla V)
  tapPoint: null, // toque que posiciona uma habilidade (Cortina Gélida)
  ability: null,
  walkToggle: false, // botão ANDAR (toque liga/desliga); no PC, segurar Shift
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
      if (SITE_TILES.includes(c)) color = (x + y) % 2 ? '#5a4a35' : '#56462f';
      if (c === 'T') color = '#4a3d2e';
      if (c === 'D') color = '#2e3d4f';
      if (c === 'P') color = '#3a2e5a';
      ctx.fillStyle = color;
      ctx.fillRect(x * px, y * px, px, px);
    }
  }
  ctx.font = `bold ${px * 4}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffcc6633';
  if (world.training) {
    // Estande de Treino: linhas de distância a partir do ponto de partida.
    ctx.strokeStyle = '#ffffff22';
    ctx.lineWidth = 2;
    ctx.fillStyle = '#ffffff55';
    ctx.font = `bold ${px * 1.2}px sans-serif`;
    for (const m of [5, 10, 15, 20]) {
      const y = (27.5 - m) * px;
      ctx.beginPath();
      ctx.moveTo(3 * px, y);
      ctx.lineTo(45 * px, y);
      ctx.stroke();
      ctx.fillText(m + ' m', 4.5 * px, y - px * 0.6);
    }
  }
  for (const site of world.siteNames) {
    const tiles = world.sites[site];
    const cx = tiles.reduce((s, t) => s + t.x, 0) / tiles.length + 0.5;
    const cy = tiles.reduce((s, t) => s + t.y, 0) / tiles.length + 0.5;
    ctx.fillText(site, cx * px, cy * px);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  return texture;
}

let mapGroup = null;
let mapArt = null; // arte do mapa (map_art.js); sem ele, o visual simples abaixo
let hemiLight = null;
let sunLight = null;

// Céu e luz padrão (Porto). Cada mapa pode trazer os seus (`mapArt.ambience`).
const DEFAULT_AMBIENCE = Object.freeze({
  background: 0x101820, sky: 0xe4ecff, ground: 0x2f3540, hemi: 1.55,
  sun: 0xfff0da, sunIntensity: 1.35, sunPosition: [-6, 12, 4], fog: [0.02, 0.035, 0.06],
});

/** Aplica céu, luzes e cor da névoa de guerra do mapa (ou o padrão). */
function applyAmbience(a) {
  const amb = Object.assign({}, DEFAULT_AMBIENCE, a || {});
  if (scene) scene.background = new THREE.Color(amb.background);
  if (hemiLight) {
    hemiLight.color.setHex(amb.sky);
    hemiLight.groundColor.setHex(amb.ground);
    hemiLight.intensity = amb.hemi;
  }
  if (sunLight) {
    sunLight.color.setHex(amb.sun);
    sunLight.intensity = amb.sunIntensity;
    sunLight.position.set(amb.sunPosition[0], amb.sunPosition[1], amb.sunPosition[2]);
  }
  if (fog) fog.mesh.material.uniforms.uColor.value.setRGB(amb.fog[0], amb.fog[1], amb.fog[2]);
}

/**
 * Troca o mapa (sorteio da partida, ou Estande de Treino): refaz a malha do
 * chão e das paredes e o campo de força. `map`: definição de `MAPS`.
 */
function setWorld(rows, training, map) {
  world = createWorld(rows, map || (training ? TRAINING_MAP : MAPS.porto));
  world.training = !!training;
  if (barrierGroup) {
    scene.remove(barrierGroup);
    barrierSegs.length = 0;
    createBarrier();
  }
  visionCache.clear();
  if (mapGroup) {
    scene.remove(mapGroup);
    mapGroup.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of mats) { if (m.map) m.map.dispose(); m.dispose(); }
    });
  }
  buildMap();
  minimapBase = null; // o minimapa redesenha o mapa novo
}

function buildMap() {
  mapGroup = new THREE.Group();
  scene.add(mapGroup);
  const addToMap = (o) => mapGroup.add(o);
  if (typeof MapArt !== 'undefined') {
    mapArt = MapArt.build(THREE, mapGroup, world, { isSolidTile, pixelRatio: Math.min(window.devicePixelRatio || 1, 2) });
    applyAmbience(mapArt.ambience);
    return;
  }
  mapArt = null;
  applyAmbience(null);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(world.width, world.height),
    new THREE.MeshLambertMaterial({ map: buildFloorTexture() }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(world.width / 2, 0, world.height / 2);
  addToMap(floor);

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
  addToMap(wallMesh);

  const crateMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.92, 0.8, 0.92),
    new THREE.MeshLambertMaterial({ color: COLORS.crate }),
    crates.length,
  );
  crates.forEach(([x, y], i) => {
    matrix.makeTranslation(x + 0.5, 0.4, y + 0.5);
    crateMesh.setMatrixAt(i, matrix);
  });
  addToMap(crateMesh);

  // Teto escuro sobre a massa sólida para o mapa "recortado" se destacar.
  const roof = new THREE.Mesh(
    new THREE.PlaneGeometry(world.width + 40, world.height + 40),
    new THREE.MeshBasicMaterial({ color: 0x101820 }),
  );
  roof.rotation.x = -Math.PI / 2;
  roof.position.set(world.width / 2, -0.01, world.height / 2);
  addToMap(roof);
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
  // Bipe da bomba plantada: ouvido longe, abafado atrás de parede, e o
  // tom sobe um pouco (`beepPitchRise`) conforme o tempo acaba.
  beepVolume: 0.3,
  beepRange: 40,
  beepFalloff: 0.9,
  beepPitchRise: 0.15,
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

/** Som do portal: tom que sobe com vibrato + sopro de ruído (~0,6 s). */
function synthPortal(sampleRate) {
  const len = Math.floor(sampleRate * 0.6);
  const out = new Float32Array(len);
  let st = 12345;
  let lp = 0;
  let phase = 0;
  let peak = 1e-6;
  const a = 1 - Math.exp((-2 * Math.PI * 1800) / sampleRate);
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    const k = t / 0.6;
    const env = Math.min(1, t / 0.04) * Math.pow(1 - k, 1.5);
    const f = 280 + 1100 * k * k + 40 * Math.sin(2 * Math.PI * 9 * t);
    phase += (2 * Math.PI * f) / sampleRate;
    st = (st * 1664525 + 1013904223) >>> 0;
    lp += a * ((st / 4294967296) * 2 - 1 - lp);
    const v = env * (0.55 * Math.sin(phase) + 0.25 * Math.sin(phase * 2.01) + 0.6 * lp);
    out[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  for (let i = 0; i < len; i++) out[i] = (out[i] / peak) * 0.85;
  return out;
}

/** Bipe da bomba: tom eletrônico curto (~0,1 s), quase quadrado, ataque rápido. */
function synthBeep(sampleRate) {
  const len = Math.floor(sampleRate * 0.11);
  const out = new Float32Array(len);
  const f = 1900;
  let peak = 1e-6;
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    const env = Math.min(1, t / 0.003) * (t < 0.07 ? 1 : Math.exp(-(t - 0.07) / 0.012));
    const w = 2 * Math.PI * f * t;
    const v = env * (0.62 * Math.sin(w) + 0.22 * Math.sin(3 * w) + 0.1 * Math.sin(5 * w));
    out[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  for (let i = 0; i < len; i++) out[i] = (out[i] / peak) * 0.8;
  return out;
}

/** Estalo elétrico (Investida, raio do Curto Circuito): ruído picotado agudo. */
function synthZap(sampleRate) {
  const len = Math.floor(sampleRate * 0.28);
  const out = new Float32Array(len);
  let st = 777;
  let hp = 0;
  let prev = 0;
  let peak = 1e-6;
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    st = (st * 1664525 + 1013904223) >>> 0;
    const n = (st / 4294967296) * 2 - 1;
    hp = 0.6 * (hp + n - prev);
    prev = n;
    // Rajadas curtas de faísca + zumbido de 120 Hz.
    const gate = Math.sin(2 * Math.PI * 38 * t) > -0.2 ? 1 : 0.25;
    const env = Math.min(1, t / 0.005) * Math.exp(-t / 0.12);
    const v = env * (0.8 * hp * gate + 0.35 * Math.sign(Math.sin(2 * Math.PI * 120 * t)));
    out[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  for (let i = 0; i < len; i++) out[i] = (out[i] / peak) * 0.8;
  return out;
}

/** Vento gelado (Frente Fria): sopro de ruído filtrado que cresce e some (~1,4 s). */
function synthWind(sampleRate) {
  const len = Math.floor(sampleRate * 1.4);
  const out = new Float32Array(len);
  let st = 4242;
  let lp = 0;
  let lp2 = 0;
  let peak = 1e-6;
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    const k = t / 1.4;
    st = (st * 1664525 + 1013904223) >>> 0;
    const n = (st / 4294967296) * 2 - 1;
    // Corte que sobe e desce: o "uuuush" do vento.
    const cut = 500 + 1600 * Math.sin(Math.PI * k) + 300 * Math.sin(2 * Math.PI * 3 * t);
    const a = 1 - Math.exp((-2 * Math.PI * cut) / sampleRate);
    lp += a * (n - lp);
    lp2 += a * (lp - lp2);
    const env = Math.sin(Math.PI * Math.min(1, k * 1.15)) ** 1.5;
    out[i] = lp2 * env;
    peak = Math.max(peak, Math.abs(out[i]));
  }
  for (let i = 0; i < len; i++) out[i] = (out[i] / peak) * 0.8;
  return out;
}

/** Explosão curta (Mina Tectônica): estouro de ruído grave que decai. */
function synthBoom(sampleRate) {
  const len = Math.floor(sampleRate * 0.9);
  const out = new Float32Array(len);
  let st = 9001;
  let lp = 0;
  let peak = 1e-6;
  const a = 1 - Math.exp((-2 * Math.PI * 420) / sampleRate);
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    st = (st * 1664525 + 1013904223) >>> 0;
    lp += a * ((st / 4294967296) * 2 - 1 - lp);
    const env = Math.min(1, t / 0.004) * Math.exp(-t / 0.22);
    const v = env * (1.4 * lp + 0.8 * Math.sin(2 * Math.PI * (55 + 40 * Math.exp(-t / 0.08)) * t));
    out[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  for (let i = 0; i < len; i++) out[i] = (out[i] / peak) * 0.9;
  return out;
}

/** Acionamento do Pacificador: dois tons eletrônicos subindo (~0,7 s). */
function synthChime(sampleRate) {
  const len = Math.floor(sampleRate * 0.7);
  const out = new Float32Array(len);
  let peak = 1e-6;
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    const f = t < 0.22 ? 660 : 990;
    const t0 = t < 0.22 ? t : t - 0.22;
    const env = Math.min(1, t0 / 0.01) * Math.exp(-t0 / (t < 0.22 ? 0.12 : 0.25));
    const w = 2 * Math.PI * f * t;
    const v = env * (Math.sin(w) + 0.35 * Math.sin(2 * w) + 0.15 * Math.sin(3.01 * w));
    out[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  for (let i = 0; i < len; i++) out[i] = (out[i] / peak) * 0.75;
  return out;
}

/** Água espirrando (Mergulho, Hidrocanhão): ruído que fecha + bolhas. */
function synthSplash(sampleRate) {
  const len = Math.floor(sampleRate * 0.6);
  const out = new Float32Array(len);
  let lp = 0;
  let peak = 1e-6;
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    const env = Math.min(1, t / 0.008) * Math.exp(-t / 0.16);
    const k = 0.5 * Math.exp(-t / 0.2) + 0.04; // o filtro vai fechando
    lp += k * (rnd() - lp);
    // Bolhas: pios curtos subindo.
    const b = Math.sin(2 * Math.PI * (300 + 900 * ((t * 7) % 1)) * t) * Math.exp(-((t * 7) % 1) * 6) * 0.25 * Math.exp(-t / 0.3);
    const v = env * lp * 3 + b;
    out[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  for (let i = 0; i < len; i++) out[i] = (out[i] / peak) * 0.8;
  return out;
}

/** Ping de sonar (Ressaca): tom que cai um pouco, com eco. */
function synthSonar(sampleRate) {
  const len = Math.floor(sampleRate * 0.9);
  const out = new Float32Array(len);
  let peak = 1e-6;
  let ph = 0;
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    const f = 1150 - 250 * Math.min(1, t / 0.5);
    ph += (2 * Math.PI * f) / sampleRate;
    const env = Math.min(1, t / 0.005) * Math.exp(-t / 0.18) + 0.35 * Math.exp(-Math.abs(t - 0.32) / 0.06) * (t > 0.3 ? 1 : 0);
    const v = env * Math.sin(ph);
    out[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  for (let i = 0; i < len; i++) out[i] = (out[i] / peak) * 0.6;
  return out;
}

/** Desarme da bomba: cliques de ferramenta + tom eletrônico subindo. */
function synthDefuse(sampleRate) {
  const len = Math.floor(sampleRate * 1.1);
  const out = new Float32Array(len);
  let peak = 1e-6;
  let seed = 11;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    // 4 cliques metálicos
    let v = 0;
    for (const c of [0, 0.12, 0.24, 0.36]) {
      const tc = t - c;
      if (tc >= 0 && tc < 0.05) v += rnd() * Math.exp(-tc / 0.008) * 1.2 + Math.sin(2 * Math.PI * 3200 * tc) * Math.exp(-tc / 0.012) * 0.6;
    }
    // tom que sobe (o painel do desarme ligando)
    if (t > 0.42) {
      const tt = t - 0.42;
      const f = 520 + 900 * Math.min(1, tt / 0.5);
      v += Math.sin(2 * Math.PI * f * tt) * Math.min(1, tt / 0.02) * Math.exp(-tt / 0.35) * 0.7
        * (0.6 + 0.4 * Math.sign(Math.sin(2 * Math.PI * 14 * tt)));
    }
    out[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  for (let i = 0; i < len; i++) out[i] = (out[i] / peak) * 0.75;
  return out;
}

/** Guarda um som sintetizado no banco de sons. */
function storeSynth(name, data) {
  const buf = audio.ctx.createBuffer(1, data.length, audio.ctx.sampleRate);
  buf.getChannelData(0).set(data);
  audio.buffers[name] = buf;
}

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
  const portal = synthPortal(audio.ctx.sampleRate);
  const portalBuf = audio.ctx.createBuffer(1, portal.length, audio.ctx.sampleRate);
  portalBuf.getChannelData(0).set(portal);
  audio.buffers.portal = portalBuf;
  const beep = synthBeep(audio.ctx.sampleRate);
  const beepBuf = audio.ctx.createBuffer(1, beep.length, audio.ctx.sampleRate);
  beepBuf.getChannelData(0).set(beep);
  audio.buffers.beep = beepBuf;
  storeSynth('zap', synthZap(audio.ctx.sampleRate));
  storeSynth('wind', synthWind(audio.ctx.sampleRate));
  storeSynth('boom', synthBoom(audio.ctx.sampleRate));
  storeSynth('chime', synthChime(audio.ctx.sampleRate));
  storeSynth('splash', synthSplash(audio.ctx.sampleRate));
  storeSynth('sonar', synthSonar(audio.ctx.sampleRate));
  storeSynth('defuse', synthDefuse(audio.ctx.sampleRate));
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
function playWorldSound(name, x, y, listener, range, volume, falloff = 1.6, maxVoices = AUDIO.maxVoices, rate = 0) {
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
  // Variação: rajada não soa robótica (`rate` fixa o tom, p. ex. o bipe da bomba).
  src.playbackRate.value = rate || 0.94 + Math.random() * 0.12;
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

  // Cores e intensidades vêm do mapa (applyAmbience).
  hemiLight = new THREE.HemisphereLight(0xe4ecff, 0x2f3540, 1.55);
  scene.add(hemiLight);
  sunLight = new THREE.DirectionalLight(0xfff0da, 1.35);
  sunLight.position.set(-6, 12, 4);
  scene.add(sunLight);

  buildMap();
  buildFog();
  applyAmbience(mapArt && mapArt.ambience); // a névoa só existe depois do buildFog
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
  bombMesh = buildBombModel();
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
  hud.summary = document.getElementById('hud-summary');
  hud.shopBtn = document.getElementById('btn-shop');
  hud.drop = document.getElementById('btn-drop');
  hud.pickup = document.getElementById('btn-pickup');
  hud.abilities = document.getElementById('hud-abilities');
  hud.blind = document.getElementById('hud-blind');
  hud.ultBar = document.getElementById('hud-ultbar');
  hud.frost = document.getElementById('hud-frost');
  hud.vision = document.getElementById('hud-vision');
  hud.shock = document.getElementById('hud-shock');
  hud.dmg = document.getElementById('hud-dmg');
  hud.shop = document.getElementById('hud-shop');
  hud.walk = document.getElementById('btn-walk');
  hud.minimap = document.getElementById('hud-minimap');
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
    input.drop = false;
    input.pickup = false;
    input.ability = null;
    input.tapPoint = null;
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
  drawMinimap(now);
  renderer.render(scene, camera);
}

function scheduleStandaloneRound() {
  clearTimeout(standaloneTimer);
  standaloneTimer = setTimeout(() => {
    startRound({ roundId: round.id + 1, playerSide: round.playerSide === 'attack' ? 'defense' : 'attack' });
  }, 3500);
}

/**
 * Alcance do som: o dono do Trabuco e da mina ouve de qualquer lugar do
 * mapa (baixinho quando está longe).
 */
function ownerRange(ev, listener, range) {
  if (!listener || ev.ownerId == null || ev.ownerId !== listener.id) return range;
  const x = ev.x0 != null ? ev.x0 : ev.x;
  const y = ev.y0 != null ? ev.y0 : ev.y;
  return Math.max(range, Math.hypot(x - listener.x, y - listener.y) * 1.25 + 4);
}

function drainEvents() {
  for (const ev of round.events.splice(0)) {
    if (ev.type === 'shot' || ev.type === 'step') {
      // Tiro de quem a equipe vê: traçante. De quem não vê: só o som.
      const source = round.agents[ev.id];
      const seen = !source || source.team === round.playerSide || visibleToTeam(world, round, round.playerSide, source);
      if (ev.type === 'step') playStep(ev, source);
      // Escopeta: vários bagos num disparo, um som só.
      const firstPellet = ev.type === 'shot' && !ev.pellet;
      if (firstPellet) {
        const listener = focusAgent();
        const own = !!source && source.isPlayer;
        playWorldSound(ev.beam ? 'zap' : 'shot', ev.x0, ev.y0, listener, ownerRange(ev, listener, (ev.hear || CONFIG.shotHearRange) * 1.6),
          own ? AUDIO.ownShotVolume : AUDIO.shotVolume);
      }
      if (ev.type === 'shot' && seen && !ev.beam) spawnTracer(ev);
      else if ((ev.type === 'step' || firstPellet) && hearsSound(world, round, focusAgent(), ev)) {
        spawnSoundPing(ev.type === 'shot' ? ev.x0 : ev.x, ev.type === 'shot' ? ev.y0 : ev.y, ev.type);
      }
    } else if (ev.type === 'portal') {
      // Clarão nas duas pontas (todos veem) e som na saída.
      if (mapArt && mapArt.portalFlash) { mapArt.portalFlash(ev.x0, ev.y0); mapArt.portalFlash(ev.x1, ev.y1); }
      playWorldSound('portal', ev.x1, ev.y1, focusAgent(), 14, 0.45, 1.2);
    } else if (ev.type === 'pacified') {
      const me = round.agents.find((a) => a.isPlayer);
      if (me && ev.ownerId === me.id) {
        flashBanner(ev.count === 1 ? labels.pacifiedOne : ev.count ? format(labels.pacified, { n: ev.count }) : labels.pacifiedNone, 2200);
      }
      playWorldSound('chime', ev.x, ev.y, focusAgent(), 40, 0.7, 0.6, AUDIO.maxVoices, 0.8);
    } else if (ev.type === 'peaceArmed') {
      playWorldSound('chime', ev.x, ev.y, focusAgent(), 30, 0.55, 0.8);
    } else if (ev.type === 'boom') {
      const listener = focusAgent();
      playWorldSound('boom', ev.x, ev.y, listener, ownerRange(ev, listener, ev.hear || 22), 0.7, 1.1);
    } else if (ev.type === 'wind') {
      if (ev.water) playWorldSound('splash', ev.x, ev.y, focusAgent(), 30, 0.6, 0.8);
      playWorldSound('wind', ev.x, ev.y, focusAgent(), 30, ev.water ? 0.35 : 0.55, 0.8);
    } else if (ev.type === 'splash') {
      playWorldSound('splash', ev.x, ev.y, focusAgent(), ev.big ? 26 : 18, ev.big ? 0.75 : 0.55, 1.1);
    } else if (ev.type === 'defuseStart') {
      playWorldSound('defuse', ev.x, ev.y, focusAgent(), 26, 0.85, 1.1, AUDIO.maxVoices + 2);
    } else if (ev.type === 'sonar') {
      playWorldSound('sonar', ev.x, ev.y, focusAgent(), 22, 0.4, 1.2, AUDIO.maxVoices);
    } else if (ev.type === 'barrierHit') {
      spawnBarrierFx(ev);
    } else if (ev.type === 'fx') {
      spawnAbilityFx(ev);
      if (ev.fx === 'zap') playWorldSound('zap', ev.x1, ev.y1, focusAgent(), 16, 0.5, 1.2);
      if (ev.fx === 'flash') playWorldSound('zap', ev.x, ev.y, focusAgent(), 18, 0.6, 1.2, AUDIO.maxVoices, 0.7);
    } else if (ev.type === 'damage' && round.mode === 'training') {
      showDamage(ev);
      const dm = agentModels.get('dummy:' + ev.targetId);
      if (dm && dm.userData.hit) dm.userData.hit();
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
  ['shopAbilities', ['ab_e', 'ab_c']],
];

function setShop(open) {
  const player = round && round.agents.find((a) => a.isPlayer);
  shopOpen = !!open && !!player && player.alive && (round.phase === 'freeze' || round.mode === 'training');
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
    if (id === 'ab_e' || id === 'ab_c') {
      // Habilidade comprada do agente do jogador (uma carga).
      const slot = id.slice(3);
      const price = infinite ? 0 : CONFIG.abilityPrices[slot];
      const owned = player.ab[slot] > 0;
      const poor = !owned && credits < price;
      const name = ABILITY_NAMES[KITS[player.kind][slot]];
      const tag = owned ? labels.shopOwned : String(CONFIG.abilityPrices[slot]);
      return `<button type="button" class="it ab${owned ? ' own' : ''}${poor ? ' poor' : ''}" data-item="${id}">
        <span class="th"><span class="key">${slot.toUpperCase()}</span></span><b>${escapeHtml(name)}</b><i>${escapeHtml(tag)}</i></button>`;
    }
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
    ${infinite ? '' : `<p class="next">${escapeHtml(labels.shopNextRound.replace('{n}', String(nextRoundMinimum(row))))}</p>`}
    <p class="hint">${escapeHtml(labels.shopHint)}</p></div>`;
}

// ── Barra de habilidades ──────────────────────────────────────────
function updateAbilityBar(player) {
  const kit = player && KITS[player.kind];
  const show = !!kit && player.alive && round.phase !== 'ended';
  if (hudCache.abShow !== show) {
    hudCache.abShow = show;
    hud.abilities.style.display = show ? 'flex' : 'none';
  }
  if (!show) return;
  const volt = player.voltUntil > round.elapsed;
  const state = ['q', 'e', 'c', 'x'].map((slot) => {
    if (slot === 'x') return volt ? (player.beam ? 'beam' : 'volt') : Math.min(player.ult, CONFIG.ultKills) + '/' + CONFIG.ultKills;
    if (slot === 'q' && player.ab.q <= 0) return player.ab.qCd > 0 ? Math.ceil(player.ab.qCd) + 's' : '0';
    return String(player.ab[slot]);
  });
  const key = player.kind + '|' + state.join('|') + '|' + (player.silencedUntil > round.elapsed) + '|' + player.equipped;
  if (hudCache.abBar === key) return;
  hudCache.abBar = key;
  hud.abilities.innerHTML = ['q', 'e', 'c', 'x'].map((slot, i) => {
    const ready = slot === 'x' ? player.ult >= CONFIG.ultKills || volt : player.ab[slot] > 0;
    // Mais de uma carga: mostra quantas (×3, ×2).
    const count = slot !== 'x' && player.ab[slot] > 1 ? ' ×' + player.ab[slot] : '';
    const left = CONFIG.ultKills - Math.min(player.ult, CONFIG.ultKills);
    const sub = slot === 'x' ? (volt ? (player.beam ? labels.abilityActive : labels.abilityTapForBeam)
      : ready ? labels.abilityReady : left === 1 ? labels.ultKillsLeftOne : labels.ultKillsLeft.replace('{n}', String(left))) :
      slot === 'q' && !ready ? (state[i] === '0' ? '—' : state[i]) : ready ? labels.abilityReady + count : '—';
    const cls = 'ab' + (slot === 'x' ? ' ult' : '') + (ready && player.silencedUntil <= round.elapsed ? ' on' : '') +
      (slot === 'x' && ready && !volt ? ' ready' : '') +
      (player.equipped === slot || (slot === 'x' && volt && player.beam) ? ' eq' : '');
    // Ultimate: uma bolinha por abate (cheia = já tem).
    const pips = slot === 'x' && !volt ? `<span class="pips">${Array.from({ length: CONFIG.ultKills },
      (_, k) => `<span${k < Math.min(player.ult, CONFIG.ultKills) ? ' class="f"' : ''}></span>`).join('')}</span>` : '';
    return `<div class="${cls}" data-slot="${slot}" role="button"><span class="key">${slot.toUpperCase()}</span>` +
      `<b>${escapeHtml(ABILITY_NAMES[KITS[player.kind][slot]])}</b>${pips}<i>${escapeHtml(sub)}</i></div>`;
  }).join('');
}

/** Ultimate ficou pronta: aviso no meio da tela (uma vez por vez que enche). */
function checkUltReady(player) {
  const ready = !!player && player.alive && player.ult >= CONFIG.ultKills && round.mode !== 'training';
  const key = round.id + ':' + (player ? player.id : '');
  if (ready && hudCache.ultReady !== key) {
    hudCache.ultReady = key;
    flashBanner(labels.ultReadyBanner, 2200);
  } else if (!ready && hudCache.ultReady === key) hudCache.ultReady = null;
}

// ── Habilidades na cena: zonas, objetos e efeitos ─────────────────
const zoneMeshes = new Map();
const deviceMeshes = new Map();
const abilityFx = [];
const markRings = [];
let cloneMarker = null;
const ZONE_STYLE = {
  smoke: { color: 0xdbe9f5, opacity: 0.9, h: 2.3 },
  heal: { color: 0x7ee08a, opacity: 0.32, h: 0.06 },
  frostfield: { color: 0xbfe8ff, opacity: 0.5, h: 0.06 },
  blizzard: { color: 0xf4f8fb, opacity: 0.6, h: 2.2 },
  lockdown: { color: 0xf26a21, opacity: 0.22, h: 0.06 },
  trail: { color: 0x3fd0c9, opacity: 0.42, h: 0.05 },
};

function disposeMesh(obj) {
  obj.traverse((o) => {
    if (o.geometry && !o.userData.sharedGeo) o.geometry.dispose();
    if (o.material && o.userData.ownMat) o.material.dispose();
  });
}

// Textura de vórtice para a Cortina Gélida (espiral azul-gelo), feita uma vez.
let vortexTex = null;
function vortexTexture() {
  if (vortexTex) return vortexTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#cfeefa';
  g.fillRect(0, 0, 128, 128);
  for (let k = 0; k < 7; k++) {
    g.strokeStyle = k % 2 ? 'rgba(120,190,230,0.75)' : 'rgba(255,255,255,0.9)';
    g.lineWidth = 6 - k * 0.5;
    g.beginPath();
    for (let x = 0; x <= 128; x += 4) {
      const y = 64 + Math.sin((x / 128) * Math.PI * 2 + k) * (14 + k * 6);
      if (x === 0) g.moveTo(x, (y + k * 18) % 128); else g.lineTo(x, (y + k * 18) % 128);
    }
    g.stroke();
  }
  vortexTex = new THREE.CanvasTexture(c);
  vortexTex.wrapS = vortexTex.wrapT = THREE.RepeatWrapping;
  return vortexTex;
}

/**
 * Nevasca: um bloco por tile coberto (cresce do centro), com o mesmo
 * vórtice denso da Cortina Gélida, em azul-gelo (o Poço da Viper em gelo). De fora não se vê nada
 * dentro; quem está dentro a vê oca (os blocos somem para ele e fica a
 * neve caindo + a tela branca além de 10% da visão).
 */
function makeBlizzardMesh(z) {
  const tiles = [...z.tiles.entries()];
  const geo = new THREE.BoxGeometry(1.02, 2.6, 1.02);
  const mat = new THREE.MeshLambertMaterial({ map: vortexTexture(), color: 0xb4e2ff, emissive: 0x2f6f9a, transparent: true, opacity: 1, depthWrite: false });
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, tiles.length));
  mesh.userData.ownMat = true;
  mesh.userData.tiles = tiles;
  mesh.frustumCulled = false;
  const g = new THREE.Group();
  g.add(mesh);
  g.userData.mat = mat;
  g.userData.base = 1;
  g.userData.blizzard = mesh;
  g.userData.dummy = new THREE.Object3D();
  // Neve caindo e girando por cima da tempestade.
  const n = Math.min(900, tiles.length * 5);
  const pos = new Float32Array(n * 3);
  const snow = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0xffffff, size: 0.09, transparent: true, opacity: 0.95, depthWrite: false }));
  snow.geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  snow.userData.ownMat = true;
  snow.userData.seed = tiles.map(([k]) => k);
  snow.frustumCulled = false;
  g.add(snow);
  g.userData.snow = snow;
  return g;
}

function makeZoneMesh(z) {
  if (z.kind === 'blizzard') return makeBlizzardMesh(z);
  if (z.kind === 'smoke') {
    // Cortina Gélida: uma casca só, densa (de fora não se vê nada dentro).
    // Quem está dentro vê a orbe oca, como a smoke do Omen: some a casca de
    // fora e fica só a parede de dentro, clarinha, no fundo.
    const g = new THREE.Group();
    const mat = new THREE.MeshLambertMaterial({ map: vortexTexture(), color: 0xe6f6ff, emissive: 0x4a7f9f, transparent: true, opacity: 1, depthWrite: false });
    const shell = new THREE.Mesh(new THREE.SphereGeometry(z.r, 28, 18), mat);
    shell.position.y = z.r * 0.75;
    shell.userData.ownMat = true;
    const innerMat = new THREE.MeshLambertMaterial({ map: vortexTexture(), color: 0xe6f6ff, emissive: 0x4a7f9f, transparent: true, opacity: 0.35, side: THREE.BackSide, depthWrite: false });
    const wall = new THREE.Mesh(new THREE.SphereGeometry(z.r, 28, 18), innerMat);
    wall.position.y = z.r * 0.75;
    wall.userData.ownMat = true;
    wall.visible = false;
    g.add(shell, wall);
    g.userData.mat = mat;
    g.userData.base = 1;
    g.userData.spin = shell;
    g.userData.shell = shell;
    g.userData.wall = wall;
    return g;
  }
  const st = ZONE_STYLE[z.kind];
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: st.color, transparent: true, opacity: st.opacity, depthWrite: false });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(z.r, z.r, st.h, 28, 1), mat);
  body.position.y = st.h / 2;
  body.userData.ownMat = true;
  g.add(body);
  const edge = new THREE.Mesh(new THREE.RingGeometry(z.r - 0.08, z.r, 32), new THREE.MeshBasicMaterial({ color: st.color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
  edge.rotation.x = -Math.PI / 2;
  edge.position.y = 0.04;
  edge.userData.ownMat = true;
  g.add(edge);
  g.userData.mat = mat;
  g.userData.base = st.opacity;
  return g;
}

// Pacificador: cúpula holográfica do tamanho da área (13 m). Todo mundo vê
// durante a contagem, através de paredes, para o inimigo saber a margem.
const peaceDomes = new Map(); // id do Pacificador → cúpula
function makePeaceDome(r, color, preview) {
  const g = new THREE.Group();
  const fill = new THREE.Mesh(new THREE.SphereGeometry(r, 40, 14, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: preview ? 0.04 : 0.08, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  fill.userData.ownMat = true;
  const grid = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshBasicMaterial({ color, wireframe: true, transparent: true, opacity: preview ? 0.18 : 0.3, depthWrite: false, blending: THREE.AdditiveBlending }));
  grid.userData.ownMat = true;
  const edge = new THREE.Mesh(new THREE.RingGeometry(r - 0.18, r, 72),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: preview ? 0.5 : 0.85, side: THREE.DoubleSide, depthWrite: false }));
  edge.rotation.x = -Math.PI / 2;
  edge.position.y = 0.05;
  edge.userData.ownMat = true;
  // Faixa de "varredura" que sobe e desce pela cúpula.
  const scan = new THREE.Mesh(new THREE.TorusGeometry(r, 0.06, 4, 72),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: preview ? 0.25 : 0.55, depthWrite: false }));
  scan.rotation.x = Math.PI / 2;
  scan.userData.ownMat = true;
  g.add(fill, grid, edge, scan);
  g.userData = { fill, grid, edge, scan, r };
  // Achatada (a câmera é de cima): a margem no chão é o que importa, e uma
  // cúpula de 13 m de altura cobriria a tela toda.
  g.scale.y = 0.4;
  g.renderOrder = 5;
  return g;
}
function animatePeaceDome(d, t, left) {
  // Pisca mais rápido perto do fim da contagem.
  const speed = 2 + Math.max(0, 10 - left) * 0.9;
  const pulse = 0.75 + 0.25 * Math.sin(t * speed);
  d.userData.grid.material.opacity = 0.3 * pulse;
  d.userData.edge.material.opacity = 0.6 + 0.35 * pulse;
  d.userData.grid.rotation.y = t * 0.15;
  const k = (t * 0.45) % 1; // altura da varredura (0 = chão, 1 = topo)
  const ang = k * Math.PI / 2;
  d.userData.scan.position.y = Math.sin(ang) * d.userData.r;
  d.userData.scan.scale.setScalar(Math.max(0.05, Math.cos(ang)));
}

function makeDeviceMesh(dv) {
  if (dv.kind === 'turret' && AgentModels && AgentModels.trabuco) {
    const m = AgentModels.trabuco();
    m.userData.sharedRoot = true;
    return m;
  }
  const g = new THREE.Group();
  const add = (geo, mat, x, y, z, parent = g) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.userData.ownMat = true;
    parent.add(m);
    return m;
  };
  if (dv.kind === 'wall') {
    // Calafetar: blocos que sobem do chão (escala animada) + o mecanismo
    // que o Ferrolho jogou, no meio.
    const mat = new THREE.MeshLambertMaterial({ color: 0x8a95a5 });
    const glow = new THREE.MeshBasicMaterial({ color: 0x3fd0c9 });
    const blocks = new THREE.Group();
    for (const t of dv.tiles) {
      add(new THREE.BoxGeometry(0.98, 1.5, 0.98), mat, t.x + 0.5, 0.75, t.y + 0.5, blocks);
      add(new THREE.BoxGeometry(1.0, 0.12, 1.0), glow, t.x + 0.5, 1.2, t.y + 0.5, blocks);
      add(new THREE.BoxGeometry(0.06, 1.2, 1.0), glow, t.x + 0.5, 0.65, t.y + 0.5, blocks).rotation.y = dv.vertical ? 0 : Math.PI / 2;
    }
    g.add(blocks);
    g.userData.blocks = blocks;
    const puck = new THREE.Group();
    add(new THREE.CylinderGeometry(0.3, 0.34, 0.12, 12), new THREE.MeshLambertMaterial({ color: 0x3a414c }), 0, 0.06, 0, puck);
    add(new THREE.TorusGeometry(0.24, 0.035, 6, 20), glow, 0, 0.13, 0, puck).rotation.x = Math.PI / 2;
    puck.position.set(dv.cx, 0, dv.cy);
    g.add(puck);
    g.userData.puck = puck;
  } else if (dv.kind === 'mine') {
    // Mina Tectônica: disco blindado com 4 garras e um LED que pisca.
    const dark = new THREE.MeshLambertMaterial({ color: 0x2a2f38 });
    add(new THREE.CylinderGeometry(0.24, 0.3, 0.1, 12), dark, 0, 0.05, 0);
    add(new THREE.CylinderGeometry(0.16, 0.2, 0.08, 10), new THREE.MeshLambertMaterial({ color: 0x5d6673 }), 0, 0.13, 0);
    for (let k = 0; k < 4; k++) {
      const claw = add(new THREE.BoxGeometry(0.08, 0.05, 0.2), dark, Math.cos(k * Math.PI / 2) * 0.3, 0.04, Math.sin(k * Math.PI / 2) * 0.3);
      claw.rotation.y = -k * Math.PI / 2 + Math.PI / 2;
    }
    g.userData.led = add(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3020 }), 0, 0.19, 0);
  } else if (dv.kind === 'tide') {
    // Ressaca: emissor no chão (disco + concha virada para onde manda as
    // ondas) e os arcos de sonar que correm para a frente.
    const dark = new THREE.MeshLambertMaterial({ color: 0x1c2a36 });
    const glow = new THREE.MeshBasicMaterial({ color: 0x4fc3ff });
    const body = new THREE.Group();
    add(new THREE.CylinderGeometry(0.34, 0.4, 0.14, 16), dark, 0, 0.07, 0, body);
    const core = add(new THREE.SphereGeometry(0.14, 12, 8), glow, 0, 0.24, 0, body);
    const dish = add(new THREE.CylinderGeometry(0.32, 0.12, 0.16, 16, 1, true), new THREE.MeshLambertMaterial({ color: 0x2f6f9a, side: THREE.DoubleSide }), 0.16, 0.3, 0, body);
    dish.rotation.z = -Math.PI / 2;
    // Poça d'água em volta.
    const pool = add(new THREE.CircleGeometry(0.8, 28), new THREE.MeshBasicMaterial({ color: 0x1f8fe0, transparent: true, opacity: 0.35, depthWrite: false }), 0, 0.03, 0, body);
    pool.rotation.x = -Math.PI / 2;
    g.add(body);
    const arcs = [];
    for (let k = 0; k < 3; k++) {
      const arc = new THREE.Group();
      for (const [inner, h, o, col] of [[0.86, 0.08, 0.8, 0x4fc3ff], [0.93, 0.5, 0.45, 0xa8e4ff]]) {
        const ring = add(new THREE.RingGeometry(inner, 1, 40, 1, -ARPAO.tideArc, ARPAO.tideArc * 2),
          new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: o, side: THREE.DoubleSide, depthWrite: false }), 0, h, 0, arc);
        ring.rotation.x = -Math.PI / 2;
        ring.userData.base = o;
      }
      arc.visible = false;
      g.add(arc);
      arcs.push(arc);
    }
    // Faixa fraca no chão marcando a área (12 m no cone).
    const lane = add(new THREE.RingGeometry(0.4, ARPAO.tideRange, 40, 1, -ARPAO.tideArc, ARPAO.tideArc * 2),
      new THREE.MeshBasicMaterial({ color: 0x4fc3ff, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false }), 0, 0.02, 0);
    lane.rotation.x = -Math.PI / 2;
    g.userData.core = core;
    g.userData.arcs = arcs;
    g.userData.body = body;
  } else if (dv.kind === 'peacekeeper') {
    // Pacificador: base, anel de energia que gira e haste com luz.
    const dark = new THREE.MeshLambertMaterial({ color: 0x2a2f38 });
    add(new THREE.CylinderGeometry(0.34, 0.42, 0.2, 14), dark, 0, 0.1, 0);
    add(new THREE.CylinderGeometry(0.2, 0.26, 0.5, 12), new THREE.MeshLambertMaterial({ color: 0x5d6673 }), 0, 0.45, 0);
    const ring = add(new THREE.TorusGeometry(0.36, 0.05, 8, 28), new THREE.MeshBasicMaterial({ color: 0x3fd0c9 }), 0, 0.55, 0);
    ring.rotation.x = Math.PI / 2;
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6), dark, 0, 0.95, 0);
    g.userData.tip = add(new THREE.SphereGeometry(0.08, 10, 8), new THREE.MeshBasicMaterial({ color: 0xf26a21 }), 0, 1.22, 0);
    g.userData.ring = ring;
  }
  return g;
}

// Água espirrando: gotas que sobem e caem + anel na água (Mergulho,
// Hidrocanhão). Cada uma some em ~1 s.
const splashes = [];
function spawnSplash(ev) {
  if (splashes.length >= 12) { const old = splashes.shift(); scene.remove(old); disposeMesh(old); }
  const g = new THREE.Group();
  const n = Math.round(40 * (ev.r || 1));
  const pos = new Float32Array(n * 3);
  const vel = [];
  for (let i = 0; i < n; i++) {
    const ang = Math.random() * Math.PI * 2;
    const sp = (0.8 + Math.random() * 2.2) * (ev.r || 1);
    vel.push([Math.cos(ang) * sp, 2.5 + Math.random() * 3.5, Math.sin(ang) * sp]);
  }
  const drops = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0xbfe9ff, size: 0.13, transparent: true, opacity: 0.95, depthWrite: false }));
  drops.geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  drops.frustumCulled = false;
  drops.userData.ownMat = true;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 1, 40),
    new THREE.MeshBasicMaterial({ color: ev.color || 0x3fb4ff, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.06;
  ring.userData.ownMat = true;
  // Buraco de água no chão (poça escura) que se fecha.
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.55, 28),
    new THREE.MeshBasicMaterial({ color: 0x0b3a5c, transparent: true, opacity: 0.85, depthWrite: false }));
  hole.rotation.x = -Math.PI / 2;
  hole.position.y = 0.04;
  hole.userData.ownMat = true;
  // Coluna de água que sobe e desce.
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.42, 1, 14, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x6fcfff, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }));
  column.userData.ownMat = true;
  g.add(drops, ring, hole, column);
  g.position.set(ev.x, 0, ev.y);
  g.userData = { life: 1, r: ev.r || 1, vel, drops, ring, hole, column };
  scene.add(g);
  splashes.push(g);
}
function updateSplashes(dt) {
  for (let i = splashes.length - 1; i >= 0; i--) {
    const g = splashes[i];
    const u = g.userData;
    u.life -= dt;
    const age = 1 - u.life;
    if (u.life <= 0) { scene.remove(g); disposeMesh(g); splashes.splice(i, 1); continue; }
    const pos = u.drops.geometry.attributes.position;
    for (let k = 0; k < u.vel.length; k++) {
      const v = u.vel[k];
      const y = Math.max(0, v[1] * age - 4.9 * age * age);
      pos.setXYZ(k, v[0] * age * 0.6, y, v[2] * age * 0.6);
    }
    pos.needsUpdate = true;
    u.drops.material.opacity = 0.95 * Math.min(1, u.life * 2);
    const rr = 0.3 + age * 1.6 * u.r;
    u.ring.scale.set(rr, rr, 1);
    u.ring.material.opacity = 0.8 * u.life;
    u.hole.scale.setScalar(Math.max(0.01, u.r * (1 - age * 0.9)));
    u.hole.material.opacity = 0.85 * u.life;
    const h = Math.max(0.01, Math.sin(Math.min(1, age * 2.2) * Math.PI) * 1.6 * u.r);
    u.column.scale.set(u.r, h, u.r);
    u.column.position.y = h / 2;
    u.column.material.opacity = 0.7 * u.life;
  }
}

function makeCloneAnchor() {
  const g = new THREE.Group();
  const own = (m) => { m.userData.ownMat = true; g.add(m); return m; };
  const pool = own(new THREE.Mesh(new THREE.CircleGeometry(0.9, 36),
    new THREE.MeshBasicMaterial({ color: 0x1f8fe0, transparent: true, opacity: 0.55, depthWrite: false })));
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.03;
  const tex = vortexTexture();
  const column = own(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.5, 1.7, 20, 1, true),
    new THREE.MeshBasicMaterial({ map: tex, color: 0x6fcfff, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false })));
  column.position.y = 0.85;
  const crest = own(new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.06, 8, 28),
    new THREE.MeshBasicMaterial({ color: 0xe6f7ff, transparent: true, opacity: 0.8, depthWrite: false })));
  crest.rotation.x = Math.PI / 2;
  const ripples = [0, 1, 2].map(() => {
    const r = own(new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 40),
      new THREE.MeshBasicMaterial({ color: 0x8fd8ff, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false })));
    r.rotation.x = -Math.PI / 2;
    r.position.y = 0.05;
    return r;
  });
  const n = 40;
  const bubbles = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0xe6f7ff, size: 0.1, transparent: true, opacity: 0.9, depthWrite: false }));
  bubbles.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  bubbles.frustumCulled = false;
  own(bubbles);
  g.userData = { pool, column, crest, ripples, bubbles };
  scene.add(g);
  return g;
}
function animateCloneAnchor(g, c, t) {
  const u = g.userData;
  g.position.set(c.x, 0, c.y);
  u.column.rotation.y = t * 2.2;
  u.column.scale.set(1 + 0.06 * Math.sin(t * 5), 1 + 0.08 * Math.sin(t * 3), 1 + 0.06 * Math.sin(t * 5));
  u.crest.position.y = 1.7 + 0.08 * Math.sin(t * 4);
  u.crest.rotation.z = t * 3;
  u.ripples.forEach((r, k) => {
    const ph = (t * 0.6 + k / 3) % 1;
    r.scale.setScalar(0.4 + ph * 1.4);
    r.material.opacity = 0.5 * (1 - ph);
  });
  const pos = u.bubbles.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const ph = (i * 0.618 + t * 0.5) % 1;
    const ang = i * 2.4 + t * 1.5;
    const rr = 0.18 + ((i * 0.37) % 1) * 0.3;
    pos.setXYZ(i, Math.cos(ang) * rr, ph * 1.9, Math.sin(ang) * rr);
  }
  pos.needsUpdate = true;
}

function spawnAbilityFx(ev) {
  if (ev.fx === 'zap') { spawnZap(ev); return; }
  if (ev.fx === 'splash') { spawnSplash(ev); return; }
  if (ev.fx === 'pacify') { spawnPacifyRing(ev); return; }
  if (ev.fx === 'flash') ev = Object.assign({}, ev, { fx: 'burst', r: ev.r || 3 });
  let fxObj = abilityFx.find((f) => f.userData.life <= 0 && f.userData.kind === ev.fx);
  if (!fxObj) {
    if (abilityFx.length >= 24) return;
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    let geo;
    if (ev.fx === 'burst') geo = new THREE.SphereGeometry(1, 16, 10);
    else if (ev.fx === 'cone') geo = new THREE.CircleGeometry(1, 24, -0.55, 1.1);
    else geo = new THREE.BoxGeometry(1, 0.12, 1);
    fxObj = new THREE.Mesh(geo, mat);
    fxObj.userData.kind = ev.fx;
    scene.add(fxObj);
    abilityFx.push(fxObj);
  }
  fxObj.material.color.setHex(ev.color || 0xffffff);
  fxObj.userData.life = fxObj.userData.max = ev.fx === 'burst' ? 0.5 : 0.45;
  fxObj.userData.r = ev.r || 1;
  fxObj.visible = true;
  fxObj.rotation.set(0, 0, 0);
  fxObj.scale.set(1, 1, 1);
  if (ev.fx === 'burst') {
    fxObj.position.set(ev.x, 0.6, ev.y);
  } else if (ev.fx === 'cone') {
    fxObj.position.set(ev.x, 0.08, ev.y);
    fxObj.rotation.set(-Math.PI / 2, 0, -ev.angle);
    fxObj.scale.set(ev.r, ev.r, 1);
  } else {
    // Linha (dash, onda, rajada, salto) entre dois pontos.
    const len = Math.hypot(ev.x1 - ev.x0, ev.y1 - ev.y0) || 0.1;
    fxObj.position.set((ev.x0 + ev.x1) / 2, ev.fx === 'arc' ? 0.9 : 0.35, (ev.y0 + ev.y1) / 2);
    fxObj.rotation.y = -Math.atan2(ev.y1 - ev.y0, ev.x1 - ev.x0);
    fxObj.scale.set(len, ev.wide ? 6 : 2, ev.wide ? 1.8 : 0.35);
  }
}

function syncAbilityScene(dt) {
  if (!round) return;
  const t = round.elapsed;
  const myTeam = round.playerSide || 'attack';
  // Zonas
  const zoneIds = new Set();
  const viewer = focusAgent();
  const insideOrb = viewer && viewer.alive ? round.zones.find((z) => z.kind === 'smoke' && Math.hypot(viewer.x - z.x, viewer.y - z.y) < z.r) : null;
  for (const z of round.zones) {
    zoneIds.add(z.id);
    let m = zoneMeshes.get(z.id);
    if (!m) { m = makeZoneMesh(z); zoneMeshes.set(z.id, m); scene.add(m); }
    m.position.set(z.kind === 'blizzard' ? 0 : z.x, 0, z.kind === 'blizzard' ? 0 : z.y);
    const left = z.until - t;
    const fadeOut = Math.min(1, left / 0.6);
    if (m.userData.shell) {
      // Cortina: sem pulsar (densa o tempo todo); oca para quem está dentro.
      const inside = insideOrb && insideOrb.id === z.id;
      m.userData.shell.visible = !inside;
      m.userData.wall.visible = inside;
      m.userData.mat.opacity = fadeOut;
      m.userData.wall.material.opacity = 0.35 * fadeOut;
      m.userData.wall.rotation.y = t * 1.7;
    } else if (m.userData.blizzard) {
      // Nevasca: densa o tempo todo; oca para quem está dentro dela.
      m.userData.mat.opacity = fadeOut;
      m.userData.mat.map.offset.x = t * 0.15;
      m.userData.blizzard.visible = !(viewer && viewer.alive && blizzardAt(round, viewer.x, viewer.y) === z);
    } else {
      m.userData.mat.opacity = m.userData.base * fadeOut * (0.9 + 0.1 * Math.sin(t * 4));
    }
    if (m.userData.spin) { m.userData.spin.rotation.y = t * 1.7; m.userData.mat.map.offset.x = t * 0.15; }
    if (m.userData.blizzard) {
      // Só os tiles que a tempestade já alcançou; neve subindo e descendo.
      const inst = m.userData.blizzard;
      const reach = stormReach(round, z);
      const d = m.userData.dummy;
      inst.userData.tiles.forEach(([k, dist], i) => {
        const on = dist <= reach;
        const tx = k % world.width;
        const ty = Math.floor(k / world.width);
        const wob = 0.93 + 0.07 * Math.sin(t * 2 + k);
        d.position.set(tx + 0.5, on ? 1.1 * wob : -5, ty + 0.5);
        d.scale.set(1, on ? wob : 0.01, 1);
        d.updateMatrix();
        inst.setMatrixAt(i, d.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
      const snow = m.userData.snow;
      if (snow) {
        const pos = snow.geometry.attributes.position;
        const keys = snow.userData.seed;
        for (let i = 0; i < pos.count; i++) {
          const k = keys[i % keys.length];
          const dist = z.tiles.get(k);
          const tx = k % world.width;
          const ty = Math.floor(k / world.width);
          const ph = (i * 0.618) % 1;
          const fall = (ph + t * 0.35) % 1;
          const on = dist <= reach;
          pos.setXYZ(i, tx + ((i * 0.37) % 1) + Math.sin(t * 2 + i) * 0.25, on ? 2.8 * (1 - fall) : -5, ty + ((i * 0.71) % 1) + Math.cos(t * 1.7 + i) * 0.25);
        }
        pos.needsUpdate = true;
      }
    }
  }
  for (const [id, m] of zoneMeshes) {
    if (!zoneIds.has(id)) { scene.remove(m); disposeMesh(m); zoneMeshes.delete(id); }
  }
  // Objetos (minas só aparecem para o time de quem colocou)
  const devIds = new Set();
  for (const dv of round.devices) {
    devIds.add(dv.id);
    let m = deviceMeshes.get(dv.id);
    if (!m) { m = makeDeviceMesh(dv); deviceMeshes.set(dv.id, m); scene.add(m); }
    if (dv.kind === 'turret') {
      m.position.set(dv.x, 0, dv.y);
      m.rotation.y = Math.PI / 2 - dv.angle;
      if (m.userData.animate) m.userData.animate(dt);
    } else if (dv.kind === 'mine') {
      m.position.set(dv.x, 0, dv.y);
      m.visible = dv.team === myTeam;
      if (m.userData.led) m.userData.led.visible = Math.sin(t * 6) > 0;
    } else if (dv.kind === 'wall') {
      // Sobe do chão em 0,45 s depois que o mecanismo cai.
      const k = Math.max(0.02, Math.min(1, (t - (dv.born || 0) - 0.15) / 0.45));
      if (m.userData.blocks) m.userData.blocks.scale.set(1, k, 1);
    } else if (dv.kind === 'tide') {
      // Ressaca: todos veem as ondas; o emissor, quem tem visão dele.
      m.position.set(dv.x, 0, dv.y);
      m.rotation.y = -dv.angle;
      m.userData.body.visible = visibleToMe(dv.x, dv.y, dv.team);
      const fade = Math.min(1, (dv.until - t) / 0.6 + 0.3);
      m.userData.core.scale.setScalar(1 + 0.35 * Math.max(0, Math.sin((t - dv.born) * Math.PI * 2 / ARPAO.tidePulse)));
      m.userData.arcs.forEach((arc, k) => {
        const pl = dv.pulses[k];
        arc.visible = !!pl;
        if (!pl) return;
        const r = Math.max(0.3, pl.r);
        const k2 = 1 - pl.r / ARPAO.tideRange;
        arc.children.forEach((ring, j) => {
          const rr = Math.max(0.2, r - j * 0.35);
          ring.scale.set(rr, rr, 1);
          ring.material.opacity = ring.userData.base * (0.25 + 0.75 * k2) * fade;
        });
      });
    } else if (dv.kind === 'peacekeeper') {
      m.position.set(dv.x, 0, dv.y);
      m.visible = visibleToMe(dv.x, dv.y, dv.team);
      const left = dv.fireAt - t;
      let dome = peaceDomes.get(dv.id);
      if (!dome) {
        dome = makePeaceDome(dv.r, dv.team === myTeam ? 0x3fd0c9 : 0xff5a3c, false);
        scene.add(dome);
        peaceDomes.set(dv.id, dome);
      }
      dome.position.set(dv.x, 0, dv.y);
      animatePeaceDome(dome, t, left);
      if (m.userData.ring) m.userData.ring.rotation.z = t * (2 + (10 - left) * 0.8);
      if (m.userData.tip) m.userData.tip.visible = Math.sin(t * (4 + (10 - left) * 1.5)) > 0;
    }
  }
  for (const [id, m] of deviceMeshes) {
    if (!devIds.has(id)) { scene.remove(m); if (!m.userData.sharedRoot) disposeMesh(m); deviceMeshes.delete(id); }
  }
  for (const [id, d] of peaceDomes) {
    if (!devIds.has(id)) { scene.remove(d); disposeMesh(d); peaceDomes.delete(id); }
  }
  // Efeitos rápidos
  for (const f of abilityFx) {
    if (f.userData.life <= 0) { f.visible = false; continue; }
    f.userData.life -= dt;
    const k = 1 - Math.max(0, f.userData.life) / f.userData.max;
    if (f.userData.kind === 'burst') f.scale.setScalar(f.userData.r * (0.3 + 0.7 * k));
    f.material.opacity = 0.75 * (1 - k);
  }
  // Inimigos marcados (anel vermelho) e Sobrecarga (anel amarelo)
  round.agents.forEach((a, i) => {
    let ring = markRings[i];
    if (!ring) {
      ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 6), new THREE.MeshBasicMaterial({ color: 0xff4040, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2;
      scene.add(ring);
      markRings[i] = ring;
    }
    const marked = a.alive && a.team !== myTeam && a.markedUntil > t;
    const boosted = a.alive && a.boostUntil > t;
    ring.visible = marked || boosted;
    if (ring.visible) {
      ring.material.color.setHex(marked ? 0xff4040 : 0xffd24a);
      ring.position.set(a.x, 0.05, a.y);
      ring.rotation.z = t * 2;
    }
  });
  // Clone de água: marca o ponto para onde o Arpão volta (poça, coluna de
  // água girando, bolhas e ondinhas no chão).
  const cloned = round.agents.find((a) => a.alive && a.clone && (a.team === myTeam || a.isPlayer));
  if (!cloneMarker) cloneMarker = makeCloneAnchor();
  cloneMarker.visible = !!cloned;
  if (cloned) animateCloneAnchor(cloneMarker, cloned.clone, t);
}

// ── Raios elétricos (Faísca) ────────────────────────────────────────
// Linha em zigue-zague que se refaz a cada quadro: dá o tremido do raio.
// Duas linhas por raio: miolo claro e brilho na cor da Faísca.
const FAISCA_TEAL = 0x3fd0c9;
const FAISCA_ORANGE = 0xf26a21;

function makeBolt(color, points = 9) {
  const g = new THREE.Group();
  for (const [c, o] of [[0xe8fbff, 1], [color, 0.75]]) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(points * 3), 3));
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false }));
    line.userData.ownMat = true;
    line.frustumCulled = false;
    g.add(line);
  }
  g.userData.points = points;
  scene.add(g);
  return g;
}

/** Refaz o zigue-zague do raio entre a e b (vetores {x,y,z}, em metros). */
function shapeBolt(bolt, a, b, jitter) {
  const n = bolt.userData.points;
  bolt.children.forEach((line, k) => {
    const pos = line.geometry.attributes.position;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const j = i === 0 || i === n - 1 ? 0 : jitter * (k ? 1.4 : 1);
      pos.setXYZ(i, a.x + (b.x - a.x) * t + (Math.random() - 0.5) * j,
        a.y + (b.y - a.y) * t + (Math.random() - 0.5) * j,
        a.z + (b.z - a.z) * t + (Math.random() - 0.5) * j);
    }
    pos.needsUpdate = true;
  });
  bolt.visible = true;
}

// Onda do Pacificador: anel azul-elétrico que se abre até o raio todo.
const pacifyRings = [];
function spawnPacifyRing(ev) {
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64),
    new THREE.MeshBasicMaterial({ color: 0x3fd0c9, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(ev.x, 0.15, ev.y);
  ring.userData.life = 0.9;
  ring.userData.r = ev.r;
  scene.add(ring);
  pacifyRings.push(ring);
}

const zaps = []; // raios curtos da Investida (somem em ~0,45 s)
function spawnZap(ev) {
  const len = Math.hypot(ev.x1 - ev.x0, ev.y1 - ev.y0);
  for (let k = 0; k < 4; k++) {
    let z = zaps.find((q) => q.userData.life <= 0);
    if (!z) { if (zaps.length >= 16) return; z = makeBolt(k % 2 ? FAISCA_ORANGE : FAISCA_TEAL, 14); zaps.push(z); }
    z.userData.life = 0.45;
    z.userData.ev = ev;
    z.userData.h = 0.4 + k * 0.25;
    z.userData.len = len;
  }
}

const decoyModels = new Map(); // id do clone → modelo (cópia da Faísca)
const projMeshes = new Map(); // id do projétil → mesh
const beamBolts = new Map(); // id do agente → raio do Curto Circuito
const handOrbs = new Map(); // id do agente → esfera de energia na mão
const stunBolts = new Map(); // id do agente → choque em volta de quem está paralisado
const blindBalls = new Map(); // id do agente → esfera preta no rosto de quem está cego
const frostAuras = new Map(); // id do agente → casca de gelo em quem foi pego pelo frio

/** Brilho do Clone de Água: troca os materiais do modelo por cópias que brilham. */
function setCloneGlow(model, on, t) {
  if (!model) return;
  let glow = model.userData.cloneGlow;
  if (on && !glow) {
    glow = model.userData.cloneGlow = { mats: [], aura: null };
    model.traverse((o) => {
      if (!o.isMesh || !o.material || Array.isArray(o.material) || !o.material.emissive) return;
      const orig = o.material;
      const m = orig.clone();
      m.emissive.setHex(0x1aa8f0);
      o.material = m;
      glow.mats.push([o, orig, m]);
    });
    glow.aura = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 1.5, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x6fd6ff, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.aura.position.y = 0.75;
    glow.aura.userData.ownMat = true;
    glow.aura.userData.cloneAura = true;
    model.add(glow.aura);
  }
  if (!glow) return;
  if (on) {
    const k = 0.5 + 0.2 * Math.sin(t * 6);
    for (const [, , m] of glow.mats) m.emissiveIntensity = k;
    glow.aura.material.opacity = 0.16 + 0.08 * Math.sin(t * 6);
    return;
  }
  for (const [o, orig, m] of glow.mats) { if (o.material === m) o.material = orig; m.dispose(); }
  if (glow.aura) { model.remove(glow.aura); glow.aura.geometry.dispose(); glow.aura.material.dispose(); }
  model.userData.cloneGlow = null;
}
const headTops = new Map(); // modelo → altura do topo da cabeça (m)

/** Altura do topo do boneco (calculada uma vez por modelo). */
function headTopOf(model) {
  if (!model) return 1.05;
  if (!headTops.has(model)) {
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    headTops.set(model, Math.max(0.6, box.max.y - model.position.y));
  }
  return headTops.get(model);
}
const trailSparks = new Map(); // id da zona de rastro → raios entre os círculos
const fading = []; // clones que estão se desfazendo
let boltTmpA = null;
let boltTmpB = null;

/** Modelo do clone: o mesmo agente, com materiais próprios (para sumir sozinho). */
function makeDecoyModel(dv) {
  const build = typeof AgentModels !== 'undefined' && AgentModels[dv.agentKind];
  const m = build ? build() : new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.2, 10), new THREE.MeshLambertMaterial({ color: 0x4a5260 }));
  m.traverse((o) => {
    if (o.material) { o.material = o.material.clone(); o.material.transparent = true; o.userData.ownMat = true; }
  });
  if (m.userData && m.userData.weaponRig && AgentModels.equip) {
    const owner = round.agents[dv.ownerId];
    if (owner) AgentModels.equip(m, owner.weapon);
  }
  scene.add(m);
  return m;
}

function setModelOpacity(m, k) {
  m.traverse((o) => {
    if (!o.material) return;
    if (o.userData.baseOpacity == null) o.userData.baseOpacity = o.material.opacity;
    o.material.opacity = o.userData.baseOpacity * k;
  });
}

function makeProjMesh(p) {
  const g = new THREE.Group();
  if (p.kind === 'orb') {
    // Raio globular: núcleo branco, casca azul-elétrica e faíscas laranja.
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 10),
      new THREE.MeshBasicMaterial({ color: FAISCA_TEAL, transparent: true, opacity: 0.45, depthWrite: false }));
    [core, shell].forEach((m) => { m.userData.ownMat = true; g.add(m); });
    g.userData.bolts = [makeBolt(FAISCA_TEAL, 5), makeBolt(FAISCA_ORANGE, 5)];
  } else if (p.kind === 'wave') {
    // Frente Fria: frente de vento gelado em arco (o cone da visão) que se
    // abre — três faixas de névoa em alturas diferentes + riscos de vento.
    // Hidrocanhão (Arpão): a mesma frente, de água azul, com spray.
    const water = p.effect === 'hydro';
    const g2 = new THREE.Group();
    const bands = [];
    const layers = water ? [[0.72, 0.2, 0.75, 0x1f8fe0], [0.84, 0.6, 0.55, 0x4fb8ff], [0.92, 1.0, 0.4, 0xbfe9ff]]
      : [[0.8, 0.25, 0.5, 0xe8f7ff], [0.88, 0.7, 0.38, 0xe8f7ff], [0.93, 1.15, 0.25, 0xe8f7ff]];
    for (const [inner, h, o, col] of layers) {
      const geo = new THREE.RingGeometry(inner, 1, 48, 1, -CONFIG.playerFov, CONFIG.playerFov * 2);
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: o, side: THREE.DoubleSide, depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      m.position.y = h;
      m.userData.ownMat = true;
      m.userData.base = o;
      g2.add(m);
      bands.push(m);
    }
    // Riscos de vento: segmentos curtos ao longo do arco, que correm junto.
    const N = 36;
    const streakGeo = new THREE.BufferGeometry();
    streakGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3));
    const streaks = new THREE.LineSegments(streakGeo, new THREE.LineBasicMaterial({ color: water ? 0xd8f3ff : 0xffffff, transparent: true, opacity: 0.85, depthWrite: false }));
    streaks.userData.ownMat = true;
    streaks.frustumCulled = false;
    g2.add(streaks);
    if (water) {
      // Spray: gotas que voam por cima da frente.
      const n = 90;
      const spray = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0xe6f7ff, size: 0.12, transparent: true, opacity: 0.9, depthWrite: false }));
      spray.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      spray.userData.ownMat = true;
      spray.frustumCulled = false;
      g2.add(spray);
      g2.userData.spray = spray;
    }
    g2.rotation.y = -p.angle;
    g2.userData.wave = bands;
    g2.userData.streaks = streaks;
    scene.add(g2);
    return g2;
  } else {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 8), new THREE.MeshLambertMaterial({ color: 0xf4fbff, emissive: 0x6fa8c8 }));
    m.userData.ownMat = true;
    g.add(m);
  }
  scene.add(g);
  return g;
}

/** Esfera de energia que fica na mão no lugar da arma (Curto Circuito). */
function makeHandOrb() {
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 8),
    new THREE.MeshBasicMaterial({ color: FAISCA_TEAL, transparent: true, opacity: 0.5, depthWrite: false }));
  [core, shell].forEach((m) => { m.userData.ownMat = true; g.add(m); });
  g.userData.shell = shell;
  scene.add(g);
  return g;
}

function visibleToMe(x, y, team) {
  const myTeam = round.playerSide || 'attack';
  if (team === myTeam || aliveCount(round, myTeam) === 0) return true;
  return round.agents.some((a) => a.alive && a.team === myTeam && !(a.blindUntil > round.elapsed)
    && canSee(world, round, a, x, y, fovOf(a)));
}

// Prévia de onde a Cortina Gélida vai cair (mouse, no PC).
let placeMarker = null;
let peacePreview = null;
/** O Ferrolho segurando o Pacificador: a área que vai pegar, em volta dele. */
function holdingPeacekeeper(a) {
  return !!a && a.alive && a.equipped === 'x' && KITS[a.kind] && KITS[a.kind].x === 'peacekeeper';
}
// Mergulho preparado: círculo do alcance (5 m) em volta do Arpão e, no PC,
// a poça onde ele vai sair (seguindo o mouse).
let diveRing = null;
let diveSpotMark = null;
function syncDivePreview(me) {
  const on = !!me && me.alive && !!me.equipped && KITS[me.kind] && KITS[me.kind][me.equipped] === 'dive';
  if (!on) {
    if (diveRing) diveRing.visible = false;
    if (diveSpotMark) diveSpotMark.visible = false;
    return;
  }
  const t = round.elapsed;
  if (!diveRing) {
    diveRing = new THREE.Group();
    const edge = new THREE.Mesh(new THREE.RingGeometry(ARPAO.diveRange - 0.08, ARPAO.diveRange, 72),
      new THREE.MeshBasicMaterial({ color: 0x4fc3ff, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
    const fill = new THREE.Mesh(new THREE.CircleGeometry(ARPAO.diveRange, 72),
      new THREE.MeshBasicMaterial({ color: 0x1f8fe0, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false }));
    const wave = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64),
      new THREE.MeshBasicMaterial({ color: 0xa8e4ff, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }));
    for (const m of [edge, fill, wave]) { m.rotation.x = -Math.PI / 2; diveRing.add(m); }
    edge.position.y = 0.05; fill.position.y = 0.03; wave.position.y = 0.04;
    diveRing.userData.wave = wave;
    scene.add(diveRing);
  }
  diveRing.position.set(me.x, 0, me.y);
  // Ondinha que corre do centro até a borda.
  const k = (t * 0.8) % 1;
  diveRing.userData.wave.scale.setScalar(Math.max(0.05, k * ARPAO.diveRange));
  diveRing.userData.wave.material.opacity = 0.5 * (1 - k);
  diveRing.visible = true;
  const pt = input.mouse ? screenToGround(input.mouse.x, input.mouse.y) : null;
  const spot = pt ? diveSpot(world, me, pt.x, pt.y) : null;
  if (!spot) { if (diveSpotMark) diveSpotMark.visible = false; return; }
  if (!diveSpotMark) {
    diveSpotMark = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.45, 32),
      new THREE.MeshBasicMaterial({ color: 0xe6f7ff, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
    diveSpotMark.rotation.x = -Math.PI / 2;
    scene.add(diveSpotMark);
  }
  diveSpotMark.position.set(spot.x, 0.06, spot.y);
  diveSpotMark.scale.setScalar(1 + 0.15 * Math.sin(t * 6));
  diveSpotMark.visible = true;
}

function syncPlaceMarker() {
  const me = round && round.agents.find((a) => a.isPlayer);
  if (holdingPeacekeeper(me)) {
    if (!peacePreview) { peacePreview = makePeaceDome(FERROLHO.peaceR, 0x3fd0c9, true); scene.add(peacePreview); }
    peacePreview.position.set(me.x, 0, me.y);
    peacePreview.userData.scan.position.y = 0.3;
    peacePreview.visible = true;
  } else if (peacePreview) peacePreview.visible = false;
  syncDivePreview(me);
  const on = !!me && me.alive && !!me.equipped && !!input.mouse
    && KITS[me.kind] && KITS[me.kind][me.equipped] === 'smoke';
  if (!on) { if (placeMarker) placeMarker.visible = false; return; }
  const pt = screenToGround(input.mouse.x, input.mouse.y);
  if (!pt) return;
  if (!placeMarker) {
    placeMarker = new THREE.Mesh(new THREE.SphereGeometry(ICE.orbR, 18, 12),
      new THREE.MeshBasicMaterial({ color: 0xcfeefa, transparent: true, opacity: 0.25, depthWrite: false, wireframe: true }));
    scene.add(placeMarker);
  }
  placeMarker.position.set(pt.x, ICE.orbR * 0.75, pt.y);
  placeMarker.visible = true;
}

function syncFaiscaScene(dt) {
  if (!round) return;
  if (!boltTmpA) { boltTmpA = new THREE.Vector3(); boltTmpB = new THREE.Vector3(); }
  const t = round.elapsed;
  updateSplashes(dt);
  for (let i = pacifyRings.length - 1; i >= 0; i--) {
    const r = pacifyRings[i];
    r.userData.life -= dt;
    const k = 1 - Math.max(0, r.userData.life) / 0.9;
    r.scale.setScalar(0.5 + k * r.userData.r);
    r.material.opacity = 0.8 * (1 - k);
    if (r.userData.life <= 0) { scene.remove(r); r.geometry.dispose(); r.material.dispose(); pacifyRings.splice(i, 1); }
  }
  // Raios da Investida: correm ao longo do caminho do dash.
  for (const z of zaps) {
    if (z.userData.life <= 0) { z.visible = false; continue; }
    z.userData.life -= dt;
    const ev = z.userData.ev;
    shapeBolt(z, { x: ev.x0, y: z.userData.h, z: ev.y0 }, { x: ev.x1, y: z.userData.h * 0.8, z: ev.y1 }, 0.5);
    z.children.forEach((l) => { l.material.opacity = Math.max(0, z.userData.life / 0.45); });
  }
  // Curto-circuito entre os círculos da Investida.
  const trails = round.zones.filter((zz) => zz.kind === 'trail');
  const seen = new Set();
  for (const zz of trails) {
    seen.add(zz.id);
    let bolt = trailSparks.get(zz.id);
    if (!bolt) { bolt = makeBolt(zz.id % 2 ? FAISCA_ORANGE : FAISCA_TEAL, 7); trailSparks.set(zz.id, bolt); }
    const next = trails.find((o) => o.ownerId === zz.ownerId && o.id > zz.id);
    const ang = t * 9 + zz.id;
    const a = { x: zz.x + Math.cos(ang) * zz.r * 0.8, y: 0.12, z: zz.y + Math.sin(ang) * zz.r * 0.8 };
    const b = next ? { x: next.x, y: 0.12, z: next.y } : { x: zz.x - Math.cos(ang) * zz.r * 0.8, y: 0.12, z: zz.y - Math.sin(ang) * zz.r * 0.8 };
    if (Math.random() < 0.7) shapeBolt(bolt, a, b, 0.35); else bolt.visible = false;
  }
  for (const [id, bolt] of trailSparks) {
    if (!seen.has(id)) { scene.remove(bolt); disposeMesh(bolt); trailSparks.delete(id); }
  }
  // Clones da Impedância.
  const live = new Set();
  for (const dv of round.devices) {
    if (dv.kind !== 'decoy') continue;
    live.add(dv.id);
    let m = decoyModels.get(dv.id);
    if (!m) { m = makeDecoyModel(dv); decoyModels.set(dv.id, m); }
    m.visible = visibleToMe(dv.x, dv.y, dv.team);
    m.position.set(dv.x, 0, dv.y);
    m.rotation.set(0, Math.PI / 2 - dv.angle, 0, 'YXZ');
    if (m.userData.animate) m.userData.animate(dt, dv.moving ? CONFIG.playerSpeed : 0, true);
    // Fica inteiro até o fim: só se desfaz quando sai do jogo (abaixo).
  }
  for (const [id, m] of decoyModels) {
    if (live.has(id)) continue;
    decoyModels.delete(id);
    // Se desfaz de onde estava, sem piscar: só some quem já estava à vista.
    if (m.visible) fading.push({ m, life: 0.6 });
    else { scene.remove(m); disposeMesh(m); }
  }
  for (let i = fading.length - 1; i >= 0; i--) {
    const f = fading[i];
    f.life -= dt;
    f.m.scale.set(1 + (0.6 - f.life) * 0.6, Math.max(0.05, f.life / 0.6), 1 + (0.6 - f.life) * 0.6);
    setModelOpacity(f.m, Math.max(0, f.life / 0.6));
    if (f.life <= 0) { scene.remove(f.m); disposeMesh(f.m); fading.splice(i, 1); }
  }
  // Projéteis (Relâmpago, Geada).
  const projIds = new Set();
  for (const p of round.projectiles) {
    projIds.add(p.id);
    let m = projMeshes.get(p.id);
    if (!m) { m = makeProjMesh(p); projMeshes.set(p.id, m); }
    if (m.userData.wave) {
      // A onda nasce em quem lançou e o arco cresce até 30 m, sumindo no fim.
      const r = Math.max(0.5, p.traveled);
      const fade = 1 - p.traveled / p.maxDist;
      m.position.set(p.ox, 0, p.oy);
      m.userData.wave.forEach((b, k) => {
        const rr = Math.max(0.4, r - k * 0.6);
        b.scale.set(rr, rr, 1);
        b.material.opacity = b.userData.base * fade + 0.03;
      });
      const pos = m.userData.streaks.geometry.attributes.position;
      const n = pos.count / 2;
      for (let i = 0; i < n; i++) {
        const ang = -CONFIG.playerFov + (2 * CONFIG.playerFov * ((i * 0.618 + t * 0.07) % 1));
        const rr = Math.max(0.3, r - ((i * 0.37) % 1) * 1.6);
        const h = 0.2 + ((i * 0.53) % 1) * 1.2;
        const len = 0.5 + ((i * 0.29) % 1) * 0.8;
        // No grupo girado, +x local aponta para onde a onda vai.
        pos.setXYZ(i * 2, Math.cos(ang) * rr, h, Math.sin(ang) * rr);
        pos.setXYZ(i * 2 + 1, Math.cos(ang) * (rr - len), h, Math.sin(ang) * (rr - len));
      }
      pos.needsUpdate = true;
      m.userData.streaks.material.opacity = 0.85 * fade;
      if (m.userData.spray) {
        const sp = m.userData.spray.geometry.attributes.position;
        for (let i = 0; i < sp.count; i++) {
          const ang = -CONFIG.playerFov + 2 * CONFIG.playerFov * ((i * 0.618) % 1);
          const ph = (i * 0.37 + t * 2.3) % 1; // cada gota sobe e cai
          const rr = Math.max(0.3, r - 0.2 - ph * 1.4);
          sp.setXYZ(i, Math.cos(ang) * rr, 0.2 + Math.sin(ph * Math.PI) * (0.8 + ((i * 0.71) % 1) * 0.9), Math.sin(ang) * rr);
        }
        sp.needsUpdate = true;
        m.userData.spray.material.opacity = 0.9 * fade;
      }
      m.visible = true;
      continue;
    }
    const h = p.kind === 'orb' ? 1.0 + Math.sin(t * 5) * 0.08 : 0.9;
    m.position.set(p.x, h, p.y);
    m.visible = visibleToMe(p.x, p.y, p.team);
    if (m.userData.bolts) {
      m.userData.bolts.forEach((bolt, k) => {
        if (!m.visible || Math.random() < 0.35) { bolt.visible = false; return; }
        const a1 = Math.random() * Math.PI * 2;
        const a2 = a1 + Math.PI * (0.6 + Math.random() * 0.8);
        shapeBolt(bolt, { x: p.x + Math.cos(a1) * 0.4, y: h + (Math.random() - 0.5) * 0.4, z: p.y + Math.sin(a1) * 0.4 },
          { x: p.x + Math.cos(a2) * 0.4, y: h + (Math.random() - 0.5) * 0.4, z: p.y + Math.sin(a2) * 0.4 }, 0.12 + k * 0.05);
      });
      m.children[1].scale.setScalar(1 + 0.15 * Math.sin(t * 20));
    }
  }
  for (const [id, m] of projMeshes) {
    if (projIds.has(id)) continue;
    if (m.userData.bolts) m.userData.bolts.forEach((b) => { scene.remove(b); disposeMesh(b); });
    scene.remove(m); disposeMesh(m); projMeshes.delete(id);
  }
  // Curto Circuito: arma some, esfera na mão; raio enquanto atira.
  for (const a of round.agents) {
    const model = agentModels.get(a.team + ':' + a.kind);
    const volt = a.alive && a.voltUntil > t && a.beam;
    const held = a.alive && a.detainedUntil > t;
    const rig = model && model.userData.weaponRig;
    if (rig && rig.gun) rig.gun.visible = !volt && !held;
    let orb = handOrbs.get(a.id);
    if (volt && !orb) { orb = makeHandOrb(); handOrbs.set(a.id, orb); }
    if (orb) {
      orb.visible = volt && !!model && model.visible;
      if (orb.visible) {
        const mz = muzzleOf(a.id);
        if (mz) orb.position.copy(mz); else orb.position.set(a.x + Math.cos(a.angle) * 0.4, 0.9, a.y + Math.sin(a.angle) * 0.4);
        orb.userData.shell.scale.setScalar(1 + 0.2 * Math.sin(t * 25 + a.id));
      }
    }
    // Cego (Relâmpago, Impedância): esfera preta no rosto, como no Valorant.
    const blind = a.alive && a.blindUntil > t;
    let ball = blindBalls.get(a.id);
    if (blind && !ball) {
      ball = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12),
        new THREE.MeshBasicMaterial({ color: 0x050608, transparent: true, opacity: 0.92, depthWrite: false }));
      ball.userData.ownMat = true;
      scene.add(ball);
      blindBalls.set(a.id, ball);
    }
    if (ball) {
      const bm = a.dummy ? agentModels.get('dummy:' + a.id) : model;
      ball.visible = blind && !!bm && bm.visible;
      if (ball.visible) {
        const left = a.blindUntil - t;
        ball.position.set(a.x, headTopOf(bm) - 0.2, a.y);
        ball.scale.setScalar(1 + 0.06 * Math.sin(t * 9));
        ball.material.opacity = 0.92 * Math.min(1, left / 0.4); // some no fim
      }
    }
    // Gelado (Frente Fria, Geada, Nevasca): casca azul-gelo em volta do corpo,
    // para quem lançou ver que pegou.
    const frozen = a.alive && (a.frostUntil > t || a.chillDebt > 0);
    let aura = frostAuras.get(a.id);
    if (frozen && !aura) {
      aura = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 1.3, 14, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
      aura.userData.ownMat = true;
      scene.add(aura);
      frostAuras.set(a.id, aura);
    }
    if (aura) {
      const am = a.dummy ? agentModels.get('dummy:' + a.id) : model;
      aura.visible = frozen && !!am && am.visible;
      if (aura.visible) {
        aura.position.set(a.x, 0.65, a.y);
        aura.material.opacity = 0.28 + 0.1 * Math.sin(t * 5 + a.id);
      }
    }
    // Clone de Água: o boneco controlado brilha em azul-água para todo mundo
    // (o inimigo sabe que é o clone).
    setCloneGlow(model, a.alive && !!a.clone, t);
    // Paralisado (Pacificador): choques em volta do corpo.
    let stun = stunBolts.get(a.id);
    if (held && !stun) { stun = makeBolt(FAISCA_TEAL, 6); stunBolts.set(a.id, stun); }
    if (stun) {
      if (held && model && model.visible && Math.random() < 0.8) {
        const a1 = Math.random() * Math.PI * 2;
        const a2 = a1 + 1 + Math.random() * 2;
        shapeBolt(stun, { x: a.x + Math.cos(a1) * 0.35, y: 0.2 + Math.random() * 1.1, z: a.y + Math.sin(a1) * 0.35 },
          { x: a.x + Math.cos(a2) * 0.35, y: 0.2 + Math.random() * 1.1, z: a.y + Math.sin(a2) * 0.35 }, 0.18);
      } else stun.visible = false;
    }
    let bolt = beamBolts.get(a.id);
    const firing = volt && t - a.beamAt < 0.08 && a.beamEnd;
    if (firing && !bolt) { bolt = makeBolt(FAISCA_TEAL, 12); beamBolts.set(a.id, bolt); }
    if (bolt) {
      if (firing && orb && orb.visible) {
        shapeBolt(bolt, { x: orb.position.x, y: orb.position.y, z: orb.position.z }, { x: a.beamEnd.x, y: 0.9, z: a.beamEnd.y }, 0.45);
      } else bolt.visible = false;
    }
  }
}

// ── Números de dano (Estande de Treino) ───────────────────────────
// Danos seguidos no mesmo alvo somam num número só (como o tiro de escopeta).
const damageTexts = [];
let dmgVec = null;
function showDamage(ev) {
  const t = round.elapsed;
  let item = damageTexts.find((d) => d.targetId === ev.targetId && t - d.last < 0.45 && d.age < 0.6);
  if (!item) {
    if (damageTexts.length >= 24) damageTexts.shift().el.remove();
    const el = document.createElement('div');
    el.className = 'dmg';
    hud.dmg.append(el);
    item = { targetId: ev.targetId, total: 0, last: t, age: 0, el, x: 0, y: 0 };
    damageTexts.push(item);
  }
  item.total += ev.amount;
  item.last = t;
  item.age = 0;
  const a = round.agents[ev.targetId];
  if (a) { item.x = a.x; item.y = a.y; }
  item.el.textContent = String(Math.max(1, Math.round(item.total)));
  item.el.className = item.total >= 50 ? 'dmg big' : 'dmg';
}

// ── Visão de dentro da Cortina Gélida e da Nevasca ───────────────────
// Dentro da Cortina: só se vê o interior dela, o resto da tela fica preto.
// Dentro da Nevasca: a visão cai para 10% (um círculo pequeno em volta de
// você), o resto fica azul-gelo — menos para a Névoa, que vê a zona inteira
// e o resto preto (como a Viper no Poço). Desenhado por cima da cena.
let visionVec = null;
function toScreen(x, h, y, rect) {
  visionVec.set(x, h, y).project(camera);
  return { x: (visionVec.x * 0.5 + 0.5) * rect.width, y: (-visionVec.y * 0.5 + 0.5) * rect.height };
}

function syncInsideVision() {
  const el = hud.vision;
  if (!el || !round) return;
  const me = focusAgent();
  const orb = me && me.alive ? round.zones.find((z) => z.kind === 'smoke' && Math.hypot(me.x - z.x, me.y - z.y) < z.r) : null;
  const storm = me && me.alive && !orb ? blizzardAt(round, me.x, me.y) : null;
  const on = !!(orb || storm);
  if (hudCache.vision !== on) { hudCache.vision = on; el.style.display = on ? 'block' : 'none'; }
  if (!on || !el.getContext) return;
  if (!visionVec) visionVec = new THREE.Vector3();
  const rect = container.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.round(rect.width * dpr);
  const h = Math.round(rect.height * dpr);
  if (el.width !== w || el.height !== h) { el.width = w; el.height = h; }
  const g = el.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, rect.width, rect.height);
  if (storm && storm.ownerId === me.id) {
    // A Névoa na própria Nevasca: a zona toda limpa, o resto preto.
    g.fillStyle = 'rgb(4, 6, 9)';
    g.fillRect(0, 0, rect.width, rect.height);
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = '#000';
    g.beginPath();
    const reach = stormReach(round, storm);
    const lift = toScreen(0, 1.9, 0, rect);
    const base = toScreen(0, 0, 0, rect);
    const ux = lift.x - base.x;
    const uy = lift.y - base.y;
    const poly = (pts) => {
      // Mesma orientação em todos, para o preenchimento juntar tudo.
      let area = 0;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const q = pts[(i + 1) % pts.length];
        area += p.x * q.y - q.x * p.y;
      }
      const list = area < 0 ? pts.slice().reverse() : pts;
      g.moveTo(list[0].x, list[0].y);
      for (let i = 1; i < list.length; i++) g.lineTo(list[i].x, list[i].y);
      g.closePath();
    };
    for (const [k, dist] of storm.tiles) {
      if (dist > reach) continue;
      const tx = k % world.width;
      const ty = Math.floor(k / world.width);
      const b = [toScreen(tx, 0, ty, rect), toScreen(tx + 1, 0, ty, rect), toScreen(tx + 1, 0, ty + 1, rect), toScreen(tx, 0, ty + 1, rect)];
      const t = b.map((p) => ({ x: p.x + ux, y: p.y + uy }));
      poly(b);
      poly(t);
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        poly([b[i], b[j], t[j], t[i]]);
      }
    }
    g.fill('nonzero');
    g.globalCompositeOperation = 'source-over';
    return;
  }
  // Centro e raio do "buraco" na tela (o que dá para ver).
  const cx = orb ? orb.x : me.x;
  const cy = orb ? orb.y : me.y;
  const r = orb ? orb.r : CONFIG.viewRange * ICE.stormSight;
  const c = toScreen(cx, 0.6, cy, rect);
  const e1 = toScreen(cx + r / Math.SQRT2, 0.6, cy - r / Math.SQRT2, rect); // ponto na horizontal da tela
  const radius = Math.max(20, Math.hypot(e1.x - c.x, e1.y - c.y));
  const grad = g.createRadialGradient(c.x, c.y, radius * 0.82, c.x, c.y, radius * 1.12);
  const color = orb ? '4,6,9' : '196,226,246';
  grad.addColorStop(0, `rgba(${color},0)`);
  grad.addColorStop(1, `rgba(${color},${orb ? 1 : 0.97})`);
  g.fillStyle = grad;
  g.fillRect(0, 0, rect.width, rect.height);
}

// Contagem do Pacificador em cima dele (quem vê o objeto vê a contagem).
const peaceLabels = new Map();
let peaceVec = null;
function syncPeaceLabels() {
  if (!hud.dmg || !round) return;
  if (!peaceVec) peaceVec = new THREE.Vector3();
  const rect = container.getBoundingClientRect();
  const live = new Set();
  for (const dv of round.devices) {
    if (dv.kind !== 'peacekeeper') continue;
    live.add(dv.id);
    let el = peaceLabels.get(dv.id);
    if (!el) {
      el = document.createElement('div');
      el.className = 'pk' + (dv.team === (round.playerSide || 'attack') ? '' : ' enemy');
      hud.dmg.append(el);
      peaceLabels.set(dv.id, el);
    }
    const show = visibleToMe(dv.x, dv.y, dv.team);
    el.style.display = show ? 'block' : 'none';
    if (!show) continue;
    el.textContent = String(Math.max(0, Math.ceil(dv.fireAt - round.elapsed)));
    peaceVec.set(dv.x, 1.8, dv.y).project(camera);
    const sx = (peaceVec.x * 0.5 + 0.5) * rect.width;
    const sy = (-peaceVec.y * 0.5 + 0.5) * rect.height;
    el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -50%)`;
  }
  for (const [id, el] of peaceLabels) {
    if (!live.has(id)) { el.remove(); peaceLabels.delete(id); }
  }
}

function updateDamageTexts(dt) {
  if (!damageTexts.length) return;
  if (!dmgVec) dmgVec = new THREE.Vector3();
  const rect = container.getBoundingClientRect();
  for (let i = damageTexts.length - 1; i >= 0; i--) {
    const d = damageTexts[i];
    d.age += dt;
    if (d.age > 1.1) { d.el.remove(); damageTexts.splice(i, 1); continue; }
    dmgVec.set(d.x, 1.6 + d.age * 0.8, d.y).project(camera);
    const sx = (dmgVec.x * 0.5 + 0.5) * rect.width;
    const sy = (-dmgVec.y * 0.5 + 0.5) * rect.height;
    d.el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -50%)`;
    d.el.style.opacity = String(Math.min(1, (1.1 - d.age) / 0.4));
  }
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

/**
 * Fim de partida (o Flutter chama `showMatchSummary`): placar geral das duas
 * equipes, MVP da partida (melhor do time que venceu) e MVP da equipe
 * (melhor do time que perdeu), como no Valorant.
 */
function matchMvps(stats, won) {
  const winners = rankSquad(stats, won ? 'ally' : 'enemy');
  const losers = rankSquad(stats, won ? 'enemy' : 'ally');
  return { match: winners[0] || null, team: losers[0] || null };
}

function showMatchSummary(payload) {
  if (!hud.summary || !matchStats) return;
  const won = !!payload?.playerWon;
  const ps = Number.isInteger(payload?.playerScore) ? payload.playerScore : null;
  const es = Number.isInteger(payload?.enemyScore) ? payload.enemyScore : null;
  setShop(false);
  setScoreboard(false);
  const mvp = matchMvps(matchStats, won);
  const card = (label, r, cls) => !r ? '' : `<div class="mvp ${cls}"><i>${escapeHtml(label)}</i>
    <span class="ag ag-${escapeHtml(r.kind)}">${escapeHtml(AGENT_NAMES[r.kind] || r.kind)}</span>
    <b>${escapeHtml(r.name)}</b><small>${r.score} · ${r.k}/${r.d}/${r.a}</small></div>`;
  const table = (squad, title) => {
    const rows = rankSquad(matchStats, squad).map((r, i) => {
      const star = r === mvp.match ? ' ★' : r === mvp.team ? ' ☆' : '';
      return `<tr class="${r.isPlayer ? 'me' : ''}"><td class="n">${i + 1}</td>
        <td><span class="ag ag-${escapeHtml(r.kind)}">${escapeHtml(AGENT_NAMES[r.kind] || r.kind)}</span></td>
        <td class="nm">${escapeHtml(r.name)}${star}</td><td class="pc">${r.score}</td>
        <td>${r.k}</td><td>${r.d}</td><td>${r.a}</td></tr>`;
    }).join('');
    return `<section><h3 class="${squad}">${escapeHtml(title)}</h3><table>
      <thead><tr><th></th><th></th><th class="nm">${escapeHtml(labels.scorePlayer)}</th>
      <th class="pc">${escapeHtml(labels.scoreCombat)}</th><th>${escapeHtml(labels.scoreKills)}</th>
      <th>${escapeHtml(labels.scoreDeaths)}</th><th>${escapeHtml(labels.scoreAssists)}</th></tr></thead>
      <tbody>${rows}</tbody></table></section>`;
  };
  hud.summary.innerHTML = `<div class="panel ${won ? 'won' : 'lost'}">
    <h2>${escapeHtml(labels.summaryTitle)}${ps != null && es != null ? ` <span>${ps} : ${es}</span>` : ''}</h2>
    <div class="mvps">${card(labels.matchMvp, mvp.match, 'm')}${card(labels.teamMvp, mvp.team, 't')}</div>
    ${table('ally', labels.scoreAllies)}${table('enemy', labels.scoreEnemies)}</div>`;
  hud.summary.style.display = 'flex';
}

function hideMatchSummary() {
  if (hud.summary) { hud.summary.style.display = 'none'; hud.summary.innerHTML = ''; }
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
  // Celular deitado (tela baixa): 3 linhas, para não encostar nas habilidades.
  const maxRows = container.clientHeight && container.clientHeight < 430 ? 3 : 4;
  while (hud.feed.children.length > maxRows) hud.feed.lastChild.remove();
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
  for (const seg of world.map.barrier) {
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

// ── Bomba (cena) ───────────────────────────────────────────────────
// Modelo low-poly: estojo de metal com duas cargas presas por fitas, um
// módulo de controle com visor (contagem em dígitos), teclado, fios
// coloridos e uma antena com LED. Plantada, o LED acende a cada bipe (que
// fica mais rápido com o tempo, `bombBeepInterval`), com brilho no chão e
// uma onda curta. No chão (solta), brilho âmbar fraco; desarmada, verde.
// O grupo gira 45° para ficar de frente para a câmera isométrica.
const bombFx = { round: null, next: 0, flash: 0, wave: 0, text: null };

function bombDisplayTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const tex = new THREE.CanvasTexture(c);
  tex.userData = { canvas: c, ctx: c.getContext('2d') };
  return tex;
}

function drawBombDisplay(tex, text, color) {
  const g = tex.userData.ctx;
  if (!g) return;
  g.fillStyle = '#0a0d0b';
  g.fillRect(0, 0, 128, 64);
  g.strokeStyle = '#3a4048';
  g.lineWidth = 4;
  g.strokeRect(2, 2, 124, 60);
  g.font = 'bold 40px monospace';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.shadowColor = color;
  g.shadowBlur = 10;
  g.fillStyle = color;
  g.fillText(text, 64, 34);
  g.shadowBlur = 0;
  tex.needsUpdate = true;
}

function bombGlowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function buildBombModel() {
  const group = new THREE.Group();
  const model = new THREE.Group();
  model.rotation.y = Math.PI / 4;
  group.add(model);
  const lam = (color) => new THREE.MeshLambertMaterial({ color });
  const add = (geo, mat, x, y, z, parent = model) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  // Estojo.
  add(new THREE.BoxGeometry(0.5, 0.05, 0.34), lam(0x2a2e35), 0, 0.025, 0);
  add(new THREE.BoxGeometry(0.46, 0.012, 0.3), lam(0x4a5058), 0, 0.056, 0);
  // Duas cargas deitadas, presas por duas fitas escuras.
  const chargeGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.44, 14);
  chargeGeo.rotateZ(Math.PI / 2);
  const chargeMat = lam(0xc27a3c);
  add(chargeGeo, chargeMat, 0, 0.13, -0.08);
  add(chargeGeo, chargeMat, 0, 0.13, 0.08);
  const capGeo = new THREE.CylinderGeometry(0.072, 0.072, 0.03, 14);
  capGeo.rotateZ(Math.PI / 2);
  const capMat = lam(0x5b6068);
  for (const x of [-0.225, 0.225]) for (const z of [-0.08, 0.08]) add(capGeo, capMat, x, 0.13, z);
  const bandMat = lam(0x17191d);
  for (const x of [-0.15, 0.15]) add(new THREE.BoxGeometry(0.045, 0.15, 0.32), bandMat, x, 0.13, 0);
  // Módulo de controle em cima: visor na frente, teclado atrás.
  add(new THREE.BoxGeometry(0.22, 0.07, 0.19), lam(0x353a42), 0, 0.235, 0);
  add(new THREE.BoxGeometry(0.2, 0.012, 0.17), lam(0x23272d), 0, 0.274, 0);
  const display = bombDisplayTexture();
  const screen = add(new THREE.PlaneGeometry(0.17, 0.085), new THREE.MeshBasicMaterial({ map: display }), 0, 0.282, 0.035);
  screen.rotation.x = -Math.PI / 2;
  const keyGeo = new THREE.BoxGeometry(0.032, 0.014, 0.022);
  const keyMat = lam(0x9aa1aa);
  for (let i = 0; i < 4; i++) add(keyGeo, keyMat, -0.06 + i * 0.04, 0.285, -0.048);
  // Fios coloridos do módulo até as cargas.
  const wires = [[0xd8342b, -0.05], [0xf0c419, 0], [0x2f7fd8, 0.05]];
  for (const [color, z] of wires) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.11, 0.24, z),
      new THREE.Vector3(-0.17, 0.25, z * 1.4),
      new THREE.Vector3(-0.2, 0.2, z * 1.8),
      new THREE.Vector3(-0.19, 0.17, z * 2),
    ]);
    add(new THREE.TubeGeometry(curve, 10, 0.009, 5), lam(color), 0, 0, 0);
  }
  // Antena com LED na ponta.
  add(new THREE.CylinderGeometry(0.008, 0.01, 0.17, 6), lam(0x15171a), 0.085, 0.355, -0.06);
  const ledMat = new THREE.MeshBasicMaterial({ color: 0x401010 });
  add(new THREE.SphereGeometry(0.026, 10, 8), ledMat, 0.085, 0.45, -0.06);
  // Brilho no chão e onda do bipe (somados à cena, sem luz extra).
  const glowMat = new THREE.MeshBasicMaterial({
    map: bombGlowTexture(), color: 0xff3020, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const glow = add(new THREE.PlaneGeometry(1.8, 1.8), glowMat, 0, 0.03, 0, group);
  glow.rotation.x = -Math.PI / 2;
  const waveMat = new THREE.MeshBasicMaterial({
    color: 0xff3a2a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const waveGeo = new THREE.RingGeometry(0.92, 1, 40);
  waveGeo.rotateX(-Math.PI / 2);
  const wave = add(waveGeo, waveMat, 0, 0.035, 0, group);
  wave.visible = false;
  group.userData = { display, ledMat, glowMat, wave, waveMat };
  return group;
}

/** Bipe e LED da bomba plantada: o próximo bipe sai quando o timer passa de `bombFx.next`. */
function bombBeep(bomb) {
  if (bomb.state !== 'planted') { bombFx.round = null; return false; }
  if (bombFx.round !== round) { bombFx.round = round; bombFx.next = bomb.timer; }
  if (bomb.timer > bombFx.next) return false;
  bombFx.next = bomb.timer - bombBeepInterval(bomb.timer);
  const k = Math.max(0, Math.min(1, bomb.timer / CONFIG.bombTime));
  playWorldSound('beep', bomb.x, bomb.y, focusAgent(), AUDIO.beepRange, AUDIO.beepVolume,
    AUDIO.beepFalloff, AUDIO.maxVoices, 1 + AUDIO.beepPitchRise * (1 - k));
  return true;
}

function syncBomb(dt, bomb) {
  const u = bombMesh.userData;
  const shown = bomb.state === 'dropped' || bomb.state === 'planted' || bomb.state === 'defused';
  bombMesh.visible = shown;
  if (bombBeep(bomb)) { bombFx.flash = 1; bombFx.wave = 1; }
  bombFx.flash = Math.max(0, bombFx.flash - dt / 0.14);
  bombFx.wave = Math.max(0, bombFx.wave - dt / 0.6);
  if (!shown) return;
  bombMesh.position.set(bomb.x, 0, bomb.y);
  const t = performance.now() / 1000;
  let text;
  let color;
  if (bomb.state === 'planted') {
    // Sem números: o visor só pisca junto com o bipe.
    text = bombFx.flash > 0.3 ? '• • •' : '';
    color = '#ff3b2f';
    const f = bombFx.flash;
    u.ledMat.color.setRGB(0.3 + 0.7 * f, 0.05 + 0.25 * f, 0.05 + 0.2 * f);
    u.glowMat.color.setHex(0xff3020);
    // Fundo pulsa mais forte conforme o tempo acaba.
    const urgency = 1 - Math.max(0, Math.min(1, bomb.timer / CONFIG.bombTime));
    u.glowMat.opacity = 0.12 + 0.18 * urgency + 0.6 * f;
  } else if (bomb.state === 'defused') {
    text = '- - -';
    color = '#3fe08a';
    u.ledMat.color.setHex(0x3fe08a);
    u.glowMat.color.setHex(0x2fd07a);
    u.glowMat.opacity = 0.3;
  } else {
    text = '--:--';
    color = '#a8402f';
    const blink = 0.5 + 0.5 * Math.sin(t * 3);
    u.ledMat.color.setRGB(0.25 + 0.5 * blink, 0.12 + 0.25 * blink, 0.02);
    u.glowMat.color.setHex(0xffa030);
    u.glowMat.opacity = 0.1 + 0.12 * blink;
  }
  if (bombFx.text !== text + color) {
    bombFx.text = text + color;
    drawBombDisplay(u.display, text, color);
  }
  u.wave.visible = bomb.state === 'planted' && bombFx.wave > 0;
  if (u.wave.visible) {
    const k = 1 - bombFx.wave;
    u.wave.scale.setScalar(0.3 + 1.6 * k);
    u.waveMat.opacity = 0.7 * bombFx.wave;
  }
}

// ── Armas no chão (3D) ──────────────────────────────────────────────
// Cada arma caída vira o modelo dela deitado de lado no chão. A que você
// pode pegar ganha um anel branco que pulsa.
const dropMeshes = new Map();
let dropRing = null;

function dropMeshFor(d) {
  let m = typeof AgentModels !== 'undefined' && AgentModels.droppedGun ? AgentModels.droppedGun(d.weapon) : null;
  if (!m) { // sem agent_models.js: uma caixinha no lugar
    m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.14), new THREE.MeshLambertMaterial({ color: 0x2a2f38 }));
    m.position.y = 0.04;
    const g = new THREE.Group(); g.add(m); m = g;
  }
  m.rotation.y = -d.angle;
  m.position.set(d.x, 0, d.y);
  scene.add(m);
  return m;
}

function syncDrops(t) {
  const live = new Set();
  for (const d of round ? round.drops : []) {
    live.add(d.id);
    if (!dropMeshes.has(d.id)) dropMeshes.set(d.id, dropMeshFor(d));
  }
  for (const [id, m] of dropMeshes) {
    if (live.has(id)) continue;
    scene.remove(m);
    m.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    dropMeshes.delete(id);
  }
  if (!dropRing) {
    dropRing = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.42, 28),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false }));
    dropRing.rotation.x = -Math.PI / 2;
    scene.add(dropRing);
  }
  const player = round && round.agents.find((a) => a.isPlayer);
  const near = player && player.alive && round.phase === 'live' ? nearestDrop(round, player) : null;
  dropRing.visible = !!near;
  if (near) {
    dropRing.position.set(near.x, 0.03, near.y);
    dropRing.material.opacity = 0.45 + 0.3 * Math.sin(t * 6);
  }
}

function syncScene(dt) {
  updateCamera(Math.min(1, dt * 8));
  if (mapArt) mapArt.update(dt, performance.now() / 1000);
  updateBarrier(dt);
  syncAbilityScene(dt);
  syncFaiscaScene(dt);
  syncPlaceMarker();
  syncPeaceLabels();
  syncInsideVision();
  syncDrops(performance.now() / 1000);
  updateDamageTexts(dt);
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
    let model = agentModels.get(a.dummy ? 'dummy:' + a.id : a.team + ':' + a.kind);
    if (!model && a.dummy && typeof AgentModels !== 'undefined' && AgentModels.dummy) {
      model = AgentModels.dummy();
      model.visible = false;
      scene.add(model);
      agentModels.set('dummy:' + a.id, model);
    }
    if (model) {
      m.visible = false;
      m = model;
      // Arma comprada na mão do boneco (uma ou duas mãos conforme o tipo).
      if (!a.dummy && model.userData.weaponId !== a.weapon && AgentModels.equip) AgentModels.equip(model, a.weapon);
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
    if (m.userData.pack) m.userData.pack.visible = a.alive && a.hasBomb;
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

  syncBomb(dt, round.bomb);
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

// ── Minimapa ────────────────────────────────────────────────────────
// Como o do Valorant: mapa visto de cima, você sempre no centro, e o mapa
// anda por baixo de você. Fica girado como a câmera (45°), então "para
// cima" no minimapa é "para cima" na tela. Seta verde com o cone de visão =
// você; setas azuis = aliados vivos; bomba: o ataque vê sempre, a defesa só
// depois de plantada. Círculo vermelho = até onde os inimigos ouvem os seus
// passos (some quando você anda com Shift / ANDAR).
let minimapBase = null;
let minimapAt = 0;
const MINI = {
  size: 160, // diâmetro do minimapa na tela (px)
  scale: 4.6, // px por metro (≈ 35 m de mapa à vista)
  res: 2, // resolução do desenho (tela retina)
};

/** O mapa inteiro visto de cima, desenhado uma vez (1 tile = scale px). */
function buildMinimapBase() {
  const k = MINI.scale * MINI.res;
  const c = document.createElement('canvas');
  c.width = Math.ceil(world.width * k);
  c.height = Math.ceil(world.height * k);
  const g = c.getContext('2d');
  const solid = (x, y) => isSolidTile(world, x, y);
  for (let ty = 0; ty < world.height; ty++) {
    for (let tx = 0; tx < world.width; tx++) {
      const ch = world.rows[ty][tx];
      let color;
      if (solid(tx, ty)) {
        let edge = false; // só a casca das paredes; o miolo fica vazio
        for (let dy = -1; dy <= 1 && !edge; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = tx + dx; const ny = ty + dy;
            if (nx >= 0 && ny >= 0 && nx < world.width && ny < world.height && !solid(nx, ny)) { edge = true; break; }
          }
        }
        if (!edge) continue;
        color = ch === '#' ? '#1c222b' : '#7a5c3a'; // parede / caixa
      } else {
        color = SITE_TILES.includes(ch) ? '#8a5236' : ch === 'P' ? '#6a4c9c' : ch === '~' ? '#5c5546' : '#58616e';
      }
      g.fillStyle = color;
      // Um tico maior que o tile: sem frestas entre eles.
      g.fillRect(Math.floor(tx * k), Math.floor(ty * k), Math.ceil(k) + 1, Math.ceil(k) + 1);
    }
  }
  return c;
}

/** Centro de cada bomb site (as letras são escritas em pé, por cima). */
function minimapSites() {
  return Object.keys(world.sites).map((site) => {
    const tiles = world.sites[site] || [];
    if (!tiles.length) return null;
    return {
      site,
      x: tiles.reduce((sum, t) => sum + t.x + 0.5, 0) / tiles.length,
      y: tiles.reduce((sum, t) => sum + t.y + 0.5, 0) / tiles.length,
    };
  }).filter(Boolean);
}

/** Ponto do mundo na tela do minimapa, com `cx,cy` no centro. */
function miniPoint(x, y, cx, cy) {
  const dx = (x - cx) * MINI.scale;
  const dy = (y - cy) * MINI.scale;
  // Mesma rotação da câmera: o eixo x do mundo desce para a direita.
  return { x: MINI.size / 2 + (dx - dy) / Math.SQRT2, y: MINI.size / 2 + (dx + dy) / Math.SQRT2 };
}

/** Seta de um agente, já no plano girado do mapa (unidades em metros). */
function miniArrow(g, a, color, size) {
  g.save();
  g.translate(a.x * MINI.scale, a.y * MINI.scale);
  g.rotate(a.angle);
  g.scale(size, size);
  g.beginPath();
  g.moveTo(7, 0); g.lineTo(-5, -5.2); g.lineTo(-2.4, 0); g.lineTo(-5, 5.2); g.closePath();
  g.fillStyle = color; g.fill();
  g.lineWidth = 1.4 / size; g.lineJoin = 'round'; g.strokeStyle = '#0b0d10'; g.stroke();
  g.restore();
}

function drawMinimap(now) {
  const el = hud.minimap;
  if (!el || !round || !world) return;
  if (now - minimapAt < 33) return; // ~30 quadros por segundo
  minimapAt = now;
  if (!minimapBase) minimapBase = buildMinimapBase();
  const S = MINI.size;
  if (el.width !== S * MINI.res) { el.width = el.height = S * MINI.res; }
  const g = el.getContext('2d');
  g.setTransform(MINI.res, 0, 0, MINI.res, 0, 0);
  g.clearRect(0, 0, S, S);
  const player = round.agents.find((a) => a.isPlayer);
  const focus = (player && player.alive ? player : focusAgent()) || player;
  if (!focus) return;
  const side = player ? player.team : round.playerSide;
  // Recorte redondo: tudo o que passa da borda some.
  g.save();
  g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 1, 0, Math.PI * 2); g.clip();
  g.fillStyle = '#0b0d10'; g.fillRect(0, 0, S, S);
  const stormHere = player && player.alive && blizzardAt(round, player.x, player.y);
  if (stormHere && stormHere.until > round.elapsed) {
    // Dentro da Nevasca (de quem for, a Névoa também): minimap todo preto.
    g.fillStyle = '#000';
    g.fillRect(0, 0, S, S);
    g.restore();
    return;
  }
  // Plano do mapa: centro em quem você segue, girado como a câmera.
  g.save();
  g.translate(S / 2, S / 2);
  g.rotate(Math.PI / 4);
  g.translate(-focus.x * MINI.scale, -focus.y * MINI.scale);
  g.drawImage(minimapBase, 0, 0, world.width * MINI.scale, world.height * MINI.scale);
  // Nevasca: o time da Névoa vê a área no minimap.
  for (const z of round.zones) {
    if (z.kind !== 'blizzard' || z.team !== side || z.until <= round.elapsed) continue;
    const reach = stormReach(round, z);
    g.fillStyle = 'rgba(150, 215, 255, 0.45)';
    for (const [k, dist] of z.tiles) {
      if (dist > reach) continue;
      g.fillRect((k % world.width) * MINI.scale, Math.floor(k / world.width) * MINI.scale, MINI.scale + 0.3, MINI.scale + 0.3);
    }
  }
  // Pacificador: a área enquanto o Ferrolho segura a ultimate e durante a
  // contagem (todo mundo vê; azul-piscina é do seu time, laranja do inimigo).
  const peaceArea = (x, y, r, ally, holding, left) => {
    const blink = holding ? 1 : 0.6 + 0.4 * Math.sin(now / Math.max(60, left * 40));
    const rgb = ally ? '63, 208, 201' : '255, 90, 60';
    g.beginPath();
    g.arc(x * MINI.scale, y * MINI.scale, r * MINI.scale, 0, Math.PI * 2);
    g.fillStyle = `rgba(${rgb}, ${(holding ? 0.1 : 0.2) * blink})`; g.fill();
    g.lineWidth = 1.6; g.strokeStyle = `rgba(${rgb}, ${0.95 * blink})`;
    if (holding) g.setLineDash([4, 3]);
    g.stroke();
    g.setLineDash([]);
  };
  if (holdingPeacekeeper(player)) peaceArea(player.x, player.y, FERROLHO.peaceR, true, true, 0);
  for (const dv of round.devices) {
    if (dv.kind === 'peacekeeper') peaceArea(dv.x, dv.y, dv.r, dv.team === side, false, dv.fireAt - round.elapsed);
  }
  // Passos: enquanto você faz barulho, o círculo mostra até onde se ouve.
  if (player && player.alive && player.lastStepAt != null && round.elapsed - player.lastStepAt < 0.6) {
    const fade = 1 - (round.elapsed - player.lastStepAt) / 0.6;
    g.beginPath();
    g.arc(player.x * MINI.scale, player.y * MINI.scale, CONFIG.stepHearRange * MINI.scale, 0, Math.PI * 2);
    g.fillStyle = `rgba(255, 90, 78, ${0.12 * fade})`; g.fill();
    g.lineWidth = 1.5; g.strokeStyle = `rgba(255, 90, 78, ${0.9 * fade})`; g.stroke();
  }
  // Bomba: o ataque sabe onde está; a defesa só vê depois de plantada.
  const bomb = round.bomb;
  if (bomb.state !== 'none' && bomb.state !== 'exploded' && (side === 'attack' || bomb.state === 'planted' || bomb.state === 'defused')) {
    const carrier = bomb.state === 'carried' ? round.agents.find((a) => a.id === bomb.carrierId) : null;
    const bx = (carrier ? carrier.x : bomb.x) * MINI.scale;
    const by = (carrier ? carrier.y : bomb.y) * MINI.scale;
    const blink = bomb.state === 'planted' ? 0.55 + 0.45 * Math.sin(now / 140) : 1;
    g.fillStyle = bomb.state === 'defused' ? '#3fd0c9' : `rgba(255, 70, 60, ${blink})`;
    g.lineWidth = 1.2; g.strokeStyle = '#0b0d10';
    g.fillRect(bx - 3.5, by - 3.5, 7, 7); g.strokeRect(bx - 3.5, by - 3.5, 7, 7);
  }
  for (const a of round.agents) {
    if (!a.alive || a.isPlayer || a.dummy || a.team !== side) continue;
    if (inEnemyStorm(round, a)) continue; // dentro da Nevasca inimiga: some do minimap
    miniArrow(g, a, '#4aa8ff', 0.85);
  }
  if (player && player.alive) {
    // Cone de visão, como no Valorant.
    g.save();
    g.translate(player.x * MINI.scale, player.y * MINI.scale);
    g.rotate(player.angle);
    const cone = g.createRadialGradient(0, 0, 0, 0, 0, 38);
    cone.addColorStop(0, 'rgba(62, 224, 107, 0.38)');
    cone.addColorStop(1, 'rgba(62, 224, 107, 0)');
    g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 38, -0.6, 0.6); g.closePath();
    g.fillStyle = cone; g.fill();
    g.restore();
    miniArrow(g, player, '#3ee06b', 1.15);
  }
  g.restore();
  // Letras dos bomb sites, sempre em pé.
  g.font = '700 12px "Chakra Petch", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const s of minimapSites()) {
    const pt = miniPoint(s.x, s.y, focus.x, focus.y);
    g.lineWidth = 3; g.strokeStyle = '#0b0d10'; g.strokeText(s.site, pt.x, pt.y);
    g.fillStyle = '#ffd9c8'; g.fillText(s.site, pt.x, pt.y);
  }
  g.restore();
}

function updateHud() {
  if (!round) return;
  const bomb = round.bomb;
  const player = round.agents.find((a) => a.isPlayer);
  const planted = bomb.state === 'planted';
  // Bomba plantada: sem contagem na tela (só o bipe diz quanto falta).
  const timerValue = round.phase === 'freeze' ? round.freeze : round.time;
  setText('timer', hud.timer, planted ? '• • •' : formatTime(timerValue));
  const timerClass = planted ? 'bomb' : '';
  if (hudCache.timerClass !== timerClass) { hudCache.timerClass = timerClass; hud.timer.className = timerClass; }

  for (const team of TEAMS) {
    const alive = aliveCount(round, team);
    if (hudCache['alive' + team] !== alive) {
      hudCache['alive' + team] = alive;
      [...hud['alive-' + team].children].forEach((s, i) => { s.className = i < alive ? 'on' : ''; });
    }
  }

  const training = round.mode === 'training';
  if (hudCache.training !== training) {
    hudCache.training = training;
    hud.top.style.display = training ? 'none' : '';
    hud.scoreBtn.style.display = training ? 'none' : '';
    container.classList.toggle('training', training);
  }
  let objective;
  const siteName = bomb.site || round.plan;
  if (training) {
    objective = labels.trainingObjective;
  } else if (round.playerSide === 'attack') {
    if (planted) objective = format(labels.objectiveProtect, { site: siteName });
    else if (bomb.state === 'dropped') objective = bomb.fresh ? labels.bombPickup : labels.bombDropped;
    else if (player && player.hasBomb) objective = format(labels.objectiveAttack, { site: round.plan });
    else objective = format(labels.objectiveAttackSupport, { site: round.plan });
  } else {
    objective = planted ? format(labels.objectiveDefuse, { site: siteName })
      : format(labels.objectiveDefense, { sites: world.siteNames.join(' / ') });
  }
  setText('objective', hud.objective, objective);
  // Botão de soltar a bomba: só para quem está com ela.
  const carrying = !!player && player.alive && player.hasBomb && round.phase === 'live';
  if (hudCache.drop !== carrying) {
    hudCache.drop = carrying;
    hud.drop.style.display = carrying ? 'flex' : 'none';
  }
  // Botão de pegar arma: aparece perto de uma arma no chão, com o nome dela.
  const near = player && player.alive && round.phase === 'live' ? nearestDrop(round, player) : null;
  const pickText = near ? `${labels.pickupWeapon} ${WEAPONS[near.weapon].name.toUpperCase()}` : '';
  if (hudCache.pickup !== pickText) {
    hudCache.pickup = pickText;
    hud.pickup.style.display = near ? 'flex' : 'none';
    hud.pickup.textContent = pickText;
  }
  // Botão da loja só na fase de compra; a loja fecha quando o round começa.
  const buying = (round.phase === 'freeze' || training) && !!player && player.alive;
  if (hudCache.shopBtn !== buying) {
    hudCache.shopBtn = buying;
    hud.shopBtn.style.display = buying ? 'flex' : 'none';
  }
  if (shopOpen && !buying) setShop(false);

  let center = '';
  let progress = -1;
  const statuses = [];
  if (player && player.alive && round.phase === 'live') {
    const t = round.elapsed;
    if (player.clone) statuses.push(labels.statusClone + ' ' + Math.ceil(player.clone.until - t) + 's');
    if (player.detainedUntil > t) statuses.push(labels.statusDetained + ' ' + Math.ceil(player.detainedUntil - t) + 's');
    if (player.chillDebt > 0) statuses.push(labels.statusChilled);
    if (player.blindUntil > t) statuses.push(labels.statusBlind);
    if (player.confusedUntil > t) statuses.push(labels.statusConfused);
    if (player.slowUntil > t) statuses.push(labels.statusSlow);
    if (player.silencedUntil > t) statuses.push(labels.statusSilenced);
  }
  if (player && player.alive && player.equipped) {
    statuses.unshift(format(labels.abilityEquipped, { name: ABILITY_NAMES[KITS[player.kind][player.equipped]] }));
  }
  if (round.phase === 'freeze') center = labels.freeze;
  else if (statuses.length) center = statuses.join(' · ');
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
  updateAbilityBar(player);
  checkUltReady(player);
  const blind = player && player.alive ? Math.max(0, Math.min(1, (player.blindUntil - round.elapsed) / 0.6)) : 0;
  if (hudCache.blind !== blind) { hudCache.blind = blind; hud.blind.style.opacity = String(blind * 0.96); }
  // Bordas da tela: gelo (Frente Fria, Geada, Nevasca) e choque (Pacificador).
  const frost = player && player.alive && player.frostUntil > round.elapsed;
  const shock = player && player.alive && player.detainedUntil > round.elapsed;
  if (hudCache.frost !== frost && hud.frost) { hudCache.frost = frost; hud.frost.style.opacity = frost ? '1' : '0'; }
  if (hudCache.shock !== shock && hud.shock) { hudCache.shock = shock; hud.shock.style.opacity = shock ? '1' : '0'; }
  // Barra de descarga da ultimate (Curto Circuito), embaixo, no centro.
  const volt = player && player.alive && player.voltUntil > round.elapsed ? (player.voltUntil - round.elapsed) / VOLTAGE.time : 0;
  const voltKey = volt > 0 ? Math.round(volt * 200) : 0;
  if (hudCache.volt !== voltKey && hud.ultBar) {
    hudCache.volt = voltKey;
    hud.ultBar.style.display = volt > 0 ? 'block' : 'none';
    if (hud.ultBar.firstElementChild) hud.ultBar.firstElementChild.style.width = (volt * 100).toFixed(1) + '%';
  }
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
    setText('ammo', hud.ammo, !player.alive ? '' : player.reload > 0 ? labels.reloading : player.ammo + ' / ' + player.reserve);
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
  hold(hud.drop, () => { input.drop = true; }, () => {});
  hold(hud.pickup, () => { input.pickup = true; }, () => {});
  hold(hud.walk, () => {
    input.walkToggle = !input.walkToggle;
    hud.walk.classList.toggle('on', input.walkToggle);
  }, () => {});
  // Barra de habilidades: toque no botão usa na direção da mira.
  hud.abilities.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const el = e.target && e.target.closest ? e.target.closest('[data-slot]') : null;
    if (el) input.ability = el.dataset.slot;
  });
  // Placar: toque no ícone abre/fecha; toque no painel fecha. Tab no teclado.
  hold(hud.scoreBtn, () => setScoreboard(!scoreOpen), () => {});
  // Toque (click) e não pointerdown: arrastar para rolar o painel não fecha nem compra.
  hud.score.addEventListener('pointerdown', (e) => { e.stopPropagation(); });
  hud.score.addEventListener('click', (e) => { e.stopPropagation(); setScoreboard(false); });
  // Loja: só na fase de compra. Toque num item compra (ou vende); fora do painel fecha.
  hold(hud.shopBtn, () => setShop(!shopOpen), () => {});
  hud.shop.addEventListener('pointerdown', (e) => { e.stopPropagation(); });
  hud.shop.addEventListener('click', (e) => {
    e.stopPropagation();
    const el = e.target && e.target.closest ? e.target.closest('[data-item],[data-close],.panel') : null;
    if (!el || el.dataset.close != null) { setShop(false); return; }
    if (el.dataset.item) shopBuy(el.dataset.item);
  });

  window.addEventListener('keydown', (e) => {
    unlockAudio();
    input.keys.add(e.code);
    if (e.code === 'KeyR') input.reload = true;
    if (e.code === 'KeyG') input.drop = true;
    if (e.code === 'KeyV') input.pickup = true;
    const slot = { KeyQ: 'q', KeyE: 'e', KeyC: 'c', KeyX: 'x' }[e.code];
    if (slot && !e.repeat) input.ability = slot;
    if (e.code === 'Tab') { e.preventDefault(); setScoreboard(true); }
    if (e.code === 'KeyB' && !e.repeat) setShop(!shopOpen);
  });
  window.addEventListener('keyup', (e) => {
    input.keys.delete(e.code);
    if (e.code === 'Tab') setScoreboard(false);
  });
  window.addEventListener('blur', clearInput);
}

/** Ponto do chão (mundo) sob uma posição da tela, ou null. */
function screenToGround(clientX, clientY) {
  const rect = container.getBoundingClientRect();
  const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const hit = new THREE.Vector3();
  return raycaster.ray.intersectPlane(groundPlane, hit) ? { x: hit.x, y: hit.z } : null;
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
  // Habilidade de posicionar preparada (Cortina Gélida): o toque escolhe o
  // ponto do mapa, em vez de abrir um joystick.
  const me = round && round.agents.find((a) => a.isPlayer);
  if (me && me.equipped && abilityInfo(KITS[me.kind] && KITS[me.kind][me.equipped]).place) {
    const pt = screenToGround(e.clientX, e.clientY);
    if (pt) { input.tapPoint = pt; return; }
  }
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
  input.pickup = false;
  input.ability = null;
  input.tapPoint = null;
  if (input.mouse) input.mouse.down = false;
  if (hud.stickMove) { hud.stickMove.style.display = 'none'; hud.stickAim.style.display = 'none'; }
}

function readInput() {
  let sx = 0;
  let sy = 0;
  let aim = null;
  let fire = false;
  let point = null; // ponto do chão sob o mouse ou o toque (habilidades de posicionar)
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
    if (raycaster.ray.intersectPlane(groundPlane, hit)) {
      aim = Math.atan2(hit.z - player.y, hit.x - player.x);
      point = { x: hit.x, y: hit.z };
    }
    if (input.mouse.down) fire = true;
  }
  // Toque na tela com habilidade de posicionar preparada: usa ali.
  if (input.tapPoint) { point = input.tapPoint; fire = true; }
  const move = screenToWorldVector(sx, sy);
  const mag = Math.hypot(move.x, move.y);
  if (mag > 1) { move.x /= mag; move.y /= mag; }
  // Teclado: Q/E/C/X habilidades; F planta/desarma.
  // Andar devagar e sem som: segurar Shift, ou o botão ANDAR ligado.
  const walk = input.walkToggle || k.has('ShiftLeft') || k.has('ShiftRight');
  return { move, aim, fire, walk, action: input.action || k.has('KeyF'), reload: input.reload, drop: input.drop, pickup: input.pickup, ability: input.ability, point };
}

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
  ensureStats(matchStats, round);
  botBuy(matchStats, round);
  setShop(true);
  if (scoreOpen) renderScoreboard();
  for (const model of agentModels.values()) delete model.userData.prev;
  for (const t of tracers) { t.userData.life = 0; t.material.opacity = 0; }
  for (const p of soundPings) { p.userData.life = 0; p.visible = false; }
  visionCache.clear();
  for (const f of abilityFx) f.userData.life = 0;
  explosionMesh.userData.life = 0;
  explosionMesh.visible = false;
  hud.feed.textContent = '';
  hud.banner.textContent = '';
  if (newMatch) flashBanner(MAPS[currentMapId].name, 2200); // nome do mapa sorteado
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
  if (AGENT_KINDS.includes(payload?.playerAgent)) chosenAgent = payload.playerAgent;
  clearTimeout(standaloneTimer);
  if (!world.training) setWorld(buildTrainingRows(), true, TRAINING_MAP);
  hideMatchSummary();
  round = createTrainingRound(world, { playerAgent: chosenAgent, playerName: labels.you });
  matchStats = {};
  ensureStats(matchStats, round);
  for (const model of agentModels.values()) delete model.userData.prev;
  for (const t of tracers) { t.userData.life = 0; t.material.opacity = 0; }
  for (const f of abilityFx) f.userData.life = 0;
  for (const d of damageTexts.splice(0)) d.el.remove();
  hud.feed.textContent = '';
  hud.banner.textContent = '';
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

function setLabels(payload) {
  if (!payload || typeof payload !== 'object') return;
  for (const key of Object.keys(labels)) {
    if (typeof payload[key] === 'string') labels[key] = payload[key];
  }
  if (hud.scoreBtn) hud.scoreBtn.setAttribute('aria-label', labels.scoreButton);
  if (hud.shopBtn) hud.shopBtn.setAttribute('aria-label', labels.shopButton);
  if (hud.drop) hud.drop.textContent = labels.dropBomb;
  hudCache.pickup = null; // o texto do PEGAR é refeito com o rótulo novo
  const walkLabel = document.getElementById('btn-walk-label');
  if (walkLabel) walkLabel.textContent = labels.walk;
  if (scoreOpen) renderScoreboard();
  if (shopOpen) renderShop();
  Object.keys(hudCache).forEach((k) => delete hudCache[k]);
}

// ── Fim do arquivo: mantenha SEMPRE nesta forma (ver guia, seção 10) ──
try {
  initializeScene();
  window.App = Object.freeze({ startRound, startTraining, pause, resume, setLabels, setInsets, showMatchSummary });
  postMessage('ready');
} catch (error) {
  postMessage('error', { message: String(error) });
}
