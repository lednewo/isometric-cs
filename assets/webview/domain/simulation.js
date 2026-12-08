'use strict';
// Passo da simulação do round, portais e conversão de tela. Ordem de carga: index.html.

/**
 * Avança a simulação em `dt` segundos. `input` é o comando do jogador:
 * { move: {x, y} (mundo, |v| ≤ 1), aim: ângulo|null, fire, action, reload }.
 */
function stepRound(world, round, dt, input, rng) {
  input = input || {};
  const player = round.agents.find((a) => a.isPlayer);
  if (round.phase === 'ended') {
    // Fim do round (bomba explodiu, desarme, eliminação ou tempo): ainda dá
    // para andar e pegar arma do chão por `postRoundTime` (5 s) até o próximo
    // round começar. Ninguém atira nem usa habilidade.
    world.barrierOn = false;
    if (player && player.alive) {
      applyPlayer(world, round, player, {
        move: input.move, aim: input.aim, walk: input.walk, pickup: input.pickup,
        swap: input.swap, knife: input.knife, reload: input.reload,
      }, dt, rng);
    }
    return;
  }
  if (round.phase === 'freeze') {
    if (player && player.alive && typeof input.aim === 'number' && Number.isFinite(input.aim)) player.angle = input.aim;
    // Fase de compra: os dois times já andam, cada um preso atrás do seu
    // campo de força (a defesa nas saídas para o meio, o ataque na saída do
    // spawn). Ninguém atira.
    world.barrierOn = true;
    for (const a of round.agents) {
      if (!a.alive) continue;
      if (a.isPlayer) applyPlayer(world, round, a, { move: input.move, aim: input.aim, walk: input.walk }, dt, rng);
      else updateBot(world, round, a, dt, rng);
    }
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
        const take = Math.min((WEAPONS[a.weapon] || weaponOf(a)).mag - a.ammo, a.reserve);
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
    if (a.moving && !a.walking && !phased(round, a)) { // fora de fase: passos sem som
      a.stepAcc += Math.hypot(a.x - px, a.y - py);
      if (a.stepAcc >= CONFIG.stepDistance) {
        a.stepAcc -= CONFIG.stepDistance;
        a.lastStepAt = round.elapsed;
        round.events.push({ type: 'step', id: a.id, team: a.team, x: a.x, y: a.y });
      }
    }
  }
  botsHear(world, round, soundFrom);
  // Sem colisão entre agentes (como no Valorant ninguém empurra ninguém):
  // um passa pelo outro, então ninguém fica preso no começo do round.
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

/**
 * Converte um vetor de tela (x→direita, y→baixo) em vetor do mundo, para a
 * câmera girada `yaw` em volta do alvo (0 = olhando para o norte, como no
 * Brawl Stars; π/4 = isométrica: x = (sx + sy)/√2, y = (sy − sx)/√2).
 */
function screenToWorldVector(sx, sy, yaw = Math.PI / 4) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return { x: sx * c + sy * s, y: sy * c - sx * s };
}
