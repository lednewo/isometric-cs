'use strict';
// Cena: estado compartilhado, rótulos do HUD e entrada. Ordem de carga: index.html.

// ════════════════════════════════════════════════════════════════════
// Cena (Three.js + DOM). De presentation/ em diante nada roda no game_test.js
// (só na fumaça, test/webview/scene_smoke_test.js).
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
