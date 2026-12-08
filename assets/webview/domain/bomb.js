'use strict';
// Bomba: bipe, plantar/desarmar, explosão e fim do round. Ordem de carga: index.html.

/** Intervalo até o próximo bipe da bomba plantada: mais curto quanto menos tempo falta. */
function bombBeepInterval(timer) {
  const k = Math.max(0, Math.min(1, timer / CONFIG.bombTime));
  return CONFIG.bombBeepFast + (CONFIG.bombBeepSlow - CONFIG.bombBeepFast) * Math.pow(k, CONFIG.bombBeepCurve);
}

function updateBomb(world, round, dt) {
  const bomb = round.bomb;
  if (bomb.state === 'dropped') {
    for (const a of round.agents) {
      if (!a.alive || a.team !== 'attack' || phased(round, a)) continue;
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
      if (a.alive && !phased(round, a) && Math.hypot(a.x - bomb.x, a.y - bomb.y) <= CONFIG.bombRadius) killAgent(round, a, null);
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
