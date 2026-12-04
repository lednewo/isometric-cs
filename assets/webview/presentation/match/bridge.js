'use strict';
// JS → Flutter (AppBridge). Ordem de carga: index.html.

// ── JS → Flutter ───────────────────────────────────────────────────
function postMessage(type, data = {}) {
  if (window.AppBridge?.postMessage) {
    window.AppBridge.postMessage(JSON.stringify({ type, ...data }));
  }
}
