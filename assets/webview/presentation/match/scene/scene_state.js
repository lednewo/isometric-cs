'use strict';
// Cena: estado compartilhado, rótulos do HUD e entrada. Ordem de carga: index.html.

// ════════════════════════════════════════════════════════════════════
// Cena (Three.js + DOM). De presentation/ em diante nada roda no game_test.js
// (só na fumaça, test/webview/scene_smoke_test.js).
// ════════════════════════════════════════════════════════════════════

const COLORS = { attack: 0xf0a040, defense: 0x4aa8ff, wall: 0x56606e, wallTop: 0x6e7a8a, crate: 0x8a6a3e };
/**
 * Câmera da partida (ajustável em jogo com setCameraView):
 * - yaw: giro em volta do alvo, em radianos. 0 = olhando para o norte, de
 *   cima e de trás, como no Brawl Stars (o mapa fica "em pé" na tela);
 *   π/4 = a isométrica antiga (diagonal).
 * - pitch: inclinação, em graus acima do chão (90 = de cima, reto).
 * - fov: campo de visão vertical, em graus; 0 = ortográfica (sem perspectiva).
 * - view: quanto do chão cabe na altura da tela, em metros (o "zoom").
 */
const CAMERA = { yaw: 0, pitch: 60, fov: 30, view: 15 };
// Giro do lado do jogador (somado ao `CAMERA.yaw`): cada time olha "para a
// frente", do próprio spawn para o do outro — o ataque nasce ao sul (0) e a
// defesa ao norte (π, câmera virada 180°). Muda no startRound.
let sideYaw = 0;

/** Giro de verdade da câmera: o do lado + o ajuste. */
function cameraYaw() {
  return sideYaw + CAMERA.yaw;
}

/** Giro do lado: 0 se o spawn do time fica ao sul do spawn do outro, π se ao norte. */
function sideYawOf(w, side) {
  const my = w && w.spawns && w.spawns[side];
  const other = w && w.spawns && w.spawns[side === 'attack' ? 'defense' : 'attack'];
  if (!my || !my.length || !other || !other.length) return 0;
  const avg = (l) => l.reduce((s, p) => s + p.y, 0) / l.length;
  return avg(my) >= avg(other) ? 0 : Math.PI;
}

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

/** Nome do jogador na tabela e no feed (o Flutter manda o localizado). */
let playerName = 'Você';

const input = {
  move: { x: 0, y: 0 },
  aim: null,
  fire: false,
  action: false,
  reload: false,
  drop: false,
  pickup: false, // pegar a arma do chão (botão PEGAR / tecla V)
  swap: false, // trocar principal ↔ pistola (botão TROCAR / teclas 1 e 2)
  knife: false, // puxar/guardar a faca (botão FACA / tecla 3)
  tapPoint: null, // toque que posiciona uma habilidade (Cortina Gélida)
  ability: null,
  walkToggle: false, // botão ANDAR (toque liga/desliga); no PC, segurar Shift
  keys: new Set(),
  mouse: null,
  pointers: new Map(),
};

const hud = {};
const hudCache = {};
