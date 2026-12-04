'use strict';
// Início da cena. Carregado por último, depois de todos os outros scripts.

// ── Mantenha SEMPRE nesta forma (ver guia, seção 10) ──
try {
  initializeScene();
  window.App = Object.freeze({ startRound, startTraining, pause, resume, setLabels, setInsets, showMatchSummary, input: playerInput, buy });
  postMessage('ready');
} catch (error) {
  postMessage('error', { message: String(error) });
}
