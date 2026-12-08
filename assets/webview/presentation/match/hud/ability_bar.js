'use strict';
// Barra de habilidades e aviso da ultimate. Ordem de carga: index.html.

// ── Barra de habilidades (desenhada no Flutter) ─────────────────────
/**
 * Barra de habilidades para o Flutter (`hudState.abilities`): só dados, sem
 * texto. `null` quando não aparece (morto, fim do round).
 */
function abilityBarOf(player) {
  const kit = player && KITS[player.kind];
  if (!kit || !player.alive || round.phase === 'ended') return null;
  const t = round.elapsed;
  const volt = player.voltUntil > t;
  const bear = !!player.bigBear; // Ursa Maior ligada
  const phase = player.phaseUntil > t; // Passo Fantasma ligado
  // Vaga sem habilidade (Xereta: só a ultimate) não aparece na barra.
  const slots = ['q', 'e', 'c', 'x'].filter((slot) => kit[slot]).map((slot) => {
    const id = kit[slot];
    const base = { slot, ability: id, name: ABILITY_NAMES[id], equipped: player.equipped === slot };
    if (slot === 'x') {
      const kills = Math.min(player.ult, CONFIG.ultKills);
      return { ...base, kills, needed: CONFIG.ultKills, ready: kills >= CONFIG.ultKills || volt || bear || phase,
        active: volt || bear || phase, beam: (volt && !!player.beam) || bear || phase,
        // Passo Fantasma: segundos até voltar para esta dimensão.
        cooldown: phase ? Math.ceil(player.phaseUntil - t) : null };
    }
    const charges = player.ab[slot];
    // Faísca de ultimate ligada: Investida infinita (pronta a cada 0,5 s).
    if (slot === 'q' && voltDash(round, player, id)) {
      return { ...base, charges, ready: t >= (player.dashReadyAt || 0), cooldown: null };
    }
    return { ...base, charges, ready: charges > 0,
      // Assinatura gasta: segundos até voltar (null = não volta).
      cooldown: slot === 'q' && charges <= 0 && player.ab.qCd > 0 ? Math.ceil(player.ab.qCd) : null };
  });
  const silenced = player.silencedUntil > t;
  // Pássaro Inibidor: habilidades trancadas, com a contagem regressiva.
  return { silenced, silencedLeft: silenced ? Math.ceil(player.silencedUntil - t) : null, slots };
}

/** Ultimate ficou pronta: aviso no meio da tela (uma vez por vez que enche). */
function checkUltReady(player) {
  const ready = !!player && player.alive && player.ult >= CONFIG.ultKills && round.mode !== 'training';
  const key = round.id + ':' + (player ? player.id : '');
  if (ready && hudCache.ultReady !== key) {
    hudCache.ultReady = key;
    flashBanner('ultReady', {}, 2200);
  } else if (!ready && hudCache.ultReady === key) hudCache.ultReady = null;
}
