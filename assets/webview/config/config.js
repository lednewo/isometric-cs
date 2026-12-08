'use strict';

// ════════════════════════════════════════════════════════════════════
// Isometric CS — números do round (CONFIG), equipes e agentes.
//
// Organização de assets/webview (ver docs/visao-do-projeto.md):
// - config/ e domain/: simulação do round (movimento, tiro, bots, vida,
//   bomba, cronômetros). Não toca na cena nem na página, para rodar em
//   `node --test` (test/webview/game_test.js).
// - presentation/: cena Three.js, HUD do round, áudio e controles.
// - main.js: inicia a cena e avisa o Flutter.
// O Flutter é dono da partida: placar, troca de lados, prorrogação, menus.
// Os scripts são clássicos e dividem o mesmo escopo global; a ordem de
// carga está no index.html.
// ════════════════════════════════════════════════════════════════════

const CONFIG = Object.freeze({
  // Fase de compra antes de cada round (parado no spawn, loja aberta).
  freezeTime: 15,
  firstFreezeTime: 20,
  roundTime: 100,
  // Depois que o round acaba: tempo para andar e pegar arma do chão antes do
  // próximo (o Flutter espera o mesmo tanto: MatchCubit.roundOverDelay).
  postRoundTime: 5,
  bombTime: 30,
  // Bipe da bomba plantada: intervalo entre bipes (s) com o timer cheio e
  // no fim. Encurta com o tempo que falta (curva `bombBeepCurve`).
  bombBeepSlow: 1.0,
  bombBeepFast: 0.1,
  bombBeepCurve: 1.5,
  plantTime: 5,
  defuseTime: 5,
  // Desarme em dois níveis (como no Valorant): passou da metade, parar não
  // perde o meio feito — recomeça de 2,5 s.
  defuseHalf: 2.5,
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
  autoPickupRange: 0.6, // só de pistola: passar por cima de uma arma principal já pega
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
  moveSpreadMax: 0.144, // rad (~8,3°) com IMP 1 e multiplicador 1 (+20% em 06/12/2026)
  intelTtl: 8,
  // Pontos de combate (placar de abates).
  killScore: 100,
  assistScore: 25,
  deathScore: -20,
  // Economia (créditos de cada jogador; somam de um round para o outro).
  startCredits: 800, // round de pistola (início de cada metade)
  // Desempate (depois do 7x7): todo round recomeça com 5000 créditos, sem
  // nada comprado, e todo mundo a 2 abates da ultimate.
  overtimeCredits: 5000,
  overtimeUltLeft: 2,
  winCredits: 1800, // +20% (era 1500)
  lossCredits: 1440, // +20% (era 1200)
  killCredits: 240, // +20% (era 200)
  deathCredits: 50, // quem morre no round ganha um pouco
  assistCredits: 50,
  // Rounds por metade (igual a MatchProgress.roundsPerHalf no Flutter). Na
  // troca de lado a economia recomeça; no desempate (depois do 7x7, round
  // 15 em diante) o dinheiro é infinito.
  halfRounds: 7,
  // Habilidades: a assinatura (Q) é grátis, 1 uso, e recarrega em 20 s; a
  // 2ª (E) e a 3ª (C) são compradas na loja; a ultimate (X) carrega com abates.
  signatureCooldown: 20,
  abilityPrices: { e: 200, c: 500 },
  ultKills: 5,
});

const TEAMS = ['attack', 'defense'];
// Os 5 agentes: cada equipe tem um de cada (o jogador escolhe o dele).
const AGENT_KINDS = ['faisca', 'arpao', 'aurora', 'nevoa', 'ferrolho', 'vex', 'rebites', 'xereta'];
// Nomes por esquadrão (o do jogador e o adversário), não por lado: assim cada
// bot é o mesmo a partida inteira, mesmo depois da troca de lados.
const SQUAD_NAMES = {
  ally: ['Raposa', 'Lobo', 'Corvo', 'Tigre', 'Falcão'],
  enemy: ['Urso', 'Cobra', 'Gavião', 'Pantera', 'Touro'],
};
const AGENT_NAMES = { faisca: 'Faísca', arpao: 'Arpão', aurora: 'Aurora', nevoa: 'Névoa', ferrolho: 'Ferrolho', vex: 'Vex', rebites: 'Bedrock', xereta: 'Xereta' };
