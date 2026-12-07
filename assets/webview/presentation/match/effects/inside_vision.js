'use strict';
// Visão de dentro da Cortina Gélida e da Nevasca. Ordem de carga: index.html.

// ── Visão de dentro da Cortina Gélida e da Nevasca ───────────────────
// Dentro da Cortina: só se vê o interior dela, o resto da tela fica preto.
// Dentro da Nevasca: a visão cai para 10% (um círculo pequeno em volta de
// você), o resto fica azul-gelo — para todos, a Névoa e os aliados também.
// Desenhado por cima da cena.
let visionVec = null;
function toScreen(x, h, y, rect) {
  visionVec.set(x, h, y).project(camera);
  return { x: (visionVec.x * 0.5 + 0.5) * rect.width, y: (-visionVec.y * 0.5 + 0.5) * rect.height };
}

function syncInsideVision() {
  const el = hud.vision;
  if (!el || !round) return;
  const me = focusAgent();
  const orb = me && me.alive ? round.zones.find((z) => z.kind === 'smoke' && Math.hypot(me.x - z.x, me.y - z.y) < z.r) : null;
  const storm = me && me.alive && !orb ? blizzardAt(round, me.x, me.y) : null;
  const on = !!(orb || storm);
  if (hudCache.vision !== on) { hudCache.vision = on; el.style.display = on ? 'block' : 'none'; }
  if (!on || !el.getContext) return;
  if (!visionVec) visionVec = new THREE.Vector3();
  const rect = container.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.round(rect.width * dpr);
  const h = Math.round(rect.height * dpr);
  if (el.width !== w || el.height !== h) { el.width = w; el.height = h; }
  const g = el.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, rect.width, rect.height);
  // Centro e raio do "buraco" na tela (o que dá para ver).
  const cx = orb ? orb.x : me.x;
  const cy = orb ? orb.y : me.y;
  const r = orb ? orb.r : CONFIG.viewRange * ICE.stormSight;
  const c = toScreen(cx, 0.6, cy, rect);
  const right = screenToWorldVector(1, 0, cameraYaw()); // direção "direita da tela" no chão
  const e1 = toScreen(cx + r * right.x, 0.6, cy + r * right.y, rect); // ponto na horizontal da tela
  const radius = Math.max(20, Math.hypot(e1.x - c.x, e1.y - c.y));
  const grad = g.createRadialGradient(c.x, c.y, radius * 0.82, c.x, c.y, radius * 1.12);
  const color = orb ? '4,6,9' : '196,226,246';
  grad.addColorStop(0, `rgba(${color},0)`);
  grad.addColorStop(1, `rgba(${color},${orb ? 1 : 0.97})`);
  g.fillStyle = grad;
  g.fillRect(0, 0, rect.width, rect.height);
}

// Feed de abates e faixas do meio da tela: o Flutter mostra (`hudEvent`).
// Só dados; o texto vem do l10n do Flutter.
function hudEvent(event) {
  postMessage('hudEvent', { event });
}

/** Abate no feed. Sem matador = explosão da bomba. */
function pushFeed(killer, victim) {
  hudEvent({
    kind: 'kill',
    killer: killer ? { name: killer.name, team: killer.team } : null,
    victim: { name: victim.name, team: victim.team },
  });
}

/** Faixa no meio da tela por `ms` ms: `map`, `pacified`, `bombPlanted`, `roundOver`, `ultReady`. */
function flashBanner(banner, data, ms) {
  hudEvent({ kind: 'banner', banner, ...data, ms });
}

// Morto: o jogador assiste um aliado vivo e troca com o botão PRÓXIMO
// (`spectateNext`, comando `input {button: 'spectate'}`).
let spectateId = null;

/** Aliados vivos que o jogador morto pode assistir (na ordem do time). */
function spectateList() {
  if (!round) return [];
  return round.agents.filter((a) => a.alive && a.team === round.playerSide && !a.isPlayer && !a.dummy);
}

/** Passa para o próximo aliado vivo (volta ao primeiro no fim da lista). */
function spectateNext() {
  const list = spectateList();
  if (!list.length) return;
  const i = list.indexOf(focusAgent());
  spectateId = list[(i + 1) % list.length].id;
}

function focusAgent() {
  if (!round) return null;
  const player = round.agents.find((a) => a.isPlayer);
  if (player && player.alive) return player;
  const chosen = spectateId != null && round.agents.find((a) => a.id === spectateId);
  if (chosen && chosen.alive && chosen.team === round.playerSide && !chosen.isPlayer) return chosen;
  return round.agents.find((a) => a.alive && a.team === round.playerSide && !a.isPlayer) ||
    round.agents.find((a) => a.alive) || player;
}

function updateCamera(lerp) {
  const focus = focusAgent();
  if (focus) {
    // Pilotando o Drone Libélula: a câmera segue o drone.
    const drone = focus.droneId != null && round ? droneOf(round, focus) : null;
    // Mirando o Sumidouro: a câmera abre o mapa inteiro.
    const wide = rebitesCamera(focus);
    const tx = wide ? wide.x : drone ? drone.x : focus.x;
    const tz = wide ? wide.z : drone ? drone.y : focus.y;
    cameraTarget.x += (tx - cameraTarget.x) * lerp;
    cameraTarget.z += (tz - cameraTarget.z) * lerp;
  }
  const o = cameraOffset();
  camera.position.set(cameraTarget.x + o.x, o.y, cameraTarget.z + o.z);
  camera.lookAt(cameraTarget);
}
