'use strict';
// Loop do jogo (para em pause e em segundo plano). Ordem de carga: index.html.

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
    input.swap = false;
    input.knife = false;
    input.ability = null;
    input.tapPoint = null;
    drainEvents();
    if (round.phase === 'ended' && !round.reported) {
      round.reported = true;
      awardRound(matchStats, round);
      keepLoadouts(matchStats, round);
      postMessage('roundEnded', { roundId: round.id, winner: round.winner, reason: round.reason });
      if (!window.AppBridge) scheduleStandaloneRound();
    }
  }
  syncScene(dt);
  updateHud();
  publishHudState(now);
  publishMinimap(now);
  publishWorldLabels(now);
  renderer.render(scene, camera);
}

function scheduleStandaloneRound() {
  clearTimeout(standaloneTimer);
  standaloneTimer = setTimeout(() => {
    startRound({ roundId: round.id + 1, playerSide: round.playerSide === 'attack' ? 'defense' : 'attack' });
  }, CONFIG.postRoundTime * 1000);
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
      // Passos fora da visão: só o som (sem marca no chão). Tiro fora da
      // visão ainda deixa a onda vermelha onde saiu.
      else if (firstPellet && hearsSound(world, round, focusAgent(), ev)) {
        spawnSoundPing(ev.x0, ev.y0, ev.type);
      }
    } else if (ev.type === 'portal') {
      // Clarão nas duas pontas (todos veem) e som na saída.
      if (mapArt && mapArt.portalFlash) { mapArt.portalFlash(ev.x0, ev.y0); mapArt.portalFlash(ev.x1, ev.y1); }
      playWorldSound('portal', ev.x1, ev.y1, focusAgent(), 14, 0.45, 1.2);
    } else if (ev.type === 'pacified') {
      const me = round.agents.find((a) => a.isPlayer);
      if (me && ev.ownerId === me.id) {
        flashBanner('pacified', { count: ev.count || 0 }, 2200);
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
    } else if (ev.type === 'slash') {
      // Facada: o boneco faz o golpe; som de lâmina (e do corte, se pegou).
      const src = round.agents[ev.id];
      const model = src && agentModels.get(src.team + ':' + src.kind);
      if (model && model.userData.slash) model.userData.slash();
      playWorldSound('slash', ev.x, ev.y, focusAgent(), 10, ev.hit ? 0.8 : 0.55, 1.2, AUDIO.maxVoices, ev.hit ? 0.85 : 1.1);
    } else if (ev.type === 'defuseStart') {
      playWorldSound('defuse', ev.x, ev.y, focusAgent(), 26, 0.85, 1.1, AUDIO.maxVoices + 2);
    } else if (ev.type === 'buzz' || ev.type === 'droneOut') {
      // Drone Libélula: asas batendo (quem estiver perto ouve).
      playWorldSound('buzz', ev.x, ev.y, focusAgent(), 14, 0.35, 1.3, AUDIO.maxVoices, 1);
    } else if (ev.type === 'dartOut') {
      playWorldSound('zap', ev.x, ev.y, focusAgent(), 14, 0.4, 1.2, AUDIO.maxVoices, 1.8);
    } else if (ev.type === 'birdOut') {
      playWorldSound('wind', ev.x, ev.y, focusAgent(), 18, 0.45, 1.2, AUDIO.maxVoices, 1.6);
    } else if (ev.type === 'inhibit') {
      playWorldSound('powerdown', ev.x, ev.y, focusAgent(), 30, 0.85, 1.1, AUDIO.maxVoices + 2);
    } else if (ev.type === 'claw') {
      vexClaw(ev);
      playWorldSound('slash', ev.x, ev.y, focusAgent(), 14, 0.7, 1.2, AUDIO.maxVoices, 0.7);
    } else if (ev.type === 'bearOut') {
      // Ursa Menor sai da bola rugindo (urso menor: rugido um pouco mais agudo).
      playWorldSound('roar', ev.x, ev.y, focusAgent(), 28, 0.9, 1.1, AUDIO.maxVoices + 2, 1.15);
      playWorldSound('chime', ev.x, ev.y, focusAgent(), 18, 0.35, 1.2, AUDIO.maxVoices, 0.7);
    } else if (ev.type === 'phase') {
      // Passo Fantasma: um sopro baixo ao sair e ao voltar (só quem está perto ouve).
      playWorldSound('wind', ev.x, ev.y, focusAgent(), 12, 0.5, 1.2, AUDIO.maxVoices, ev.on ? 1.6 : 0.9);
      playWorldSound('chime', ev.x, ev.y, focusAgent(), 12, 0.3, 1.2, AUDIO.maxVoices, ev.on ? 0.6 : 0.8);
    } else if (ev.type === 'bigBear' && ev.on) {
      playWorldSound('roar', ev.x, ev.y, focusAgent(), 30, 0.9, 1.1, AUDIO.maxVoices + 2, 0.85);
    } else if (ev.type === 'tunnel') {
      playWorldSound('rumble', ev.x, ev.y, focusAgent(), 22, 0.8, 1.1, AUDIO.maxVoices + 1);
    } else if (ev.type === 'stomp') {
      spawnQuakeCracks(ev);
      playWorldSound('thud', ev.x, ev.y, focusAgent(), 30, 0.9, 1.1, AUDIO.maxVoices + 1);
      playWorldSound('rumble', ev.x, ev.y, focusAgent(), 30, 0.5, 1.1, AUDIO.maxVoices, 1.3);
    } else if (ev.type === 'cementOut') {
      playWorldSound('wind', ev.x, ev.y, focusAgent(), 16, 0.4, 1.2, AUDIO.maxVoices, 0.8);
    } else if (ev.type === 'cementBounce') {
      playWorldSound('thud', ev.x, ev.y, focusAgent(), 16, 0.45, 1.2, AUDIO.maxVoices, 1.8);
    } else if (ev.type === 'encase') {
      playWorldSound('gloop', ev.x, ev.y, focusAgent(), 22, 0.7, 1.1, AUDIO.maxVoices + 1, 0.8);
      playWorldSound('thud', ev.x, ev.y, focusAgent(), 22, 0.7, 1.1, AUDIO.maxVoices + 1, 1.3);
    } else if (ev.type === 'coffinBreak' || ev.type === 'cementCrumble') {
      playWorldSound('thud', ev.x, ev.y, focusAgent(), 18, 0.55, 1.2, AUDIO.maxVoices, 2.2);
    } else if (ev.type === 'sinkhole' || ev.type === 'sunk') {
      playWorldSound('gloop', ev.x, ev.y, focusAgent(), 26, ev.type === 'sinkhole' ? 0.85 : 0.6, 1.1, AUDIO.maxVoices + 1);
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
      const killer = ev.killerId == null ? null : round.agents[ev.killerId];
      const victim = round.agents[ev.victimId];
      pushFeed(killer, victim);
    } else if (ev.type === 'exploded') {
      explosionMesh.position.set(ev.x, 0.3, ev.y);
      explosionMesh.userData.life = 0.9;
      explosionMesh.visible = true;
    } else if (ev.type === 'planted') {
      flashBanner('bombPlanted', {}, 1800);
    }
  }
}
