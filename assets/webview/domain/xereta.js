'use strict';
// Xereta (gato ninja batedor). Por enquanto só a ultimate. Ordem de carga: index.html.

// Passo Fantasma (X), como a ultimate do Yoru: o Xereta sai desta dimensão
// por 12 s. Ninguém o vê (nem aliados nem inimigos), ele fica 30% mais rápido
// e nada o acerta, mas também não atira, não usa faca nem habilidade, não
// planta, não desarma e não pega nada: só olha (o que ele vê, o time vê).
// X de novo volta antes. Quando volta, pode ser visto e morto de novo.
const XERETA = Object.freeze({ phaseTime: 12, phaseSpeed: 1.3 });

/** O agente está fora desta dimensão (Passo Fantasma)? */
function phased(round, a) {
  return !!a && a.alive && a.phaseUntil > round.elapsed;
}

/** Liga o Passo Fantasma (ignorado se já estiver fora). */
function startPhase(round, a) {
  if (phased(round, a)) return false;
  a.phaseUntil = round.elapsed + XERETA.phaseTime;
  a.phaseOn = true;
  a.equipped = null;
  a.wantsAction = false;
  a.reload = 0;
  clearPhaseEffects(round, a);
  round.events.push({ type: 'phase', agentId: a.id, team: a.team, on: true, x: a.x, y: a.y });
  return true;
}

/** Volta para esta dimensão (no fim do tempo ou X de novo). */
function endPhase(round, a) {
  if (!a.phaseOn) return false;
  a.phaseOn = false;
  a.phaseUntil = 0;
  round.events.push({ type: 'phase', agentId: a.id, team: a.team, on: false, x: a.x, y: a.y });
  return true;
}

/** Fora de fase nada pega: limpa lentidão, cegueira, marcas e paralisias. */
function clearPhaseEffects(round, a) {
  const now = round.elapsed;
  for (const k of ['slowUntil', 'blindUntil', 'confusedUntil', 'markedUntil', 'silencedUntil', 'detainedUntil',
    'quakeUntil', 'rootedUntil', 'fireSlowUntil', 'frostUntil']) {
    if (a[k] > now) a[k] = now;
  }
}

/** Por passo: acaba o Passo Fantasma no tempo e mantém o Xereta intocável. */
function updatePhases(round) {
  for (const a of round.agents) {
    if (!a.phaseOn) continue;
    if (!a.alive || round.elapsed >= a.phaseUntil) endPhase(round, a);
    else clearPhaseEffects(round, a);
  }
}
