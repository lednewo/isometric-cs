'use strict';
// Visão de dentro da Cortina Gélida e da Nevasca. Ordem de carga: index.html.

// ── Visão de dentro da Cortina Gélida e da Nevasca ───────────────────
// Dentro da Cortina: só se vê o interior dela, o resto da tela fica preto.
// Dentro da Nevasca: a visão cai para 10% (um círculo pequeno em volta de
// você), o resto fica azul-gelo — menos para a Névoa, que vê a zona inteira
// e o resto preto (como a Viper no Poço). Desenhado por cima da cena.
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
  if (storm && storm.ownerId === me.id) {
    // A Névoa na própria Nevasca: a zona toda limpa, o resto preto.
    g.fillStyle = 'rgb(4, 6, 9)';
    g.fillRect(0, 0, rect.width, rect.height);
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = '#000';
    g.beginPath();
    const reach = stormReach(round, storm);
    const lift = toScreen(0, 1.9, 0, rect);
    const base = toScreen(0, 0, 0, rect);
    const ux = lift.x - base.x;
    const uy = lift.y - base.y;
    const poly = (pts) => {
      // Mesma orientação em todos, para o preenchimento juntar tudo.
      let area = 0;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const q = pts[(i + 1) % pts.length];
        area += p.x * q.y - q.x * p.y;
      }
      const list = area < 0 ? pts.slice().reverse() : pts;
      g.moveTo(list[0].x, list[0].y);
      for (let i = 1; i < list.length; i++) g.lineTo(list[i].x, list[i].y);
      g.closePath();
    };
    for (const [k, dist] of storm.tiles) {
      if (dist > reach) continue;
      const tx = k % world.width;
      const ty = Math.floor(k / world.width);
      const b = [toScreen(tx, 0, ty, rect), toScreen(tx + 1, 0, ty, rect), toScreen(tx + 1, 0, ty + 1, rect), toScreen(tx, 0, ty + 1, rect)];
      const t = b.map((p) => ({ x: p.x + ux, y: p.y + uy }));
      poly(b);
      poly(t);
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        poly([b[i], b[j], t[j], t[i]]);
      }
    }
    g.fill('nonzero');
    g.globalCompositeOperation = 'source-over';
    return;
  }
  // Centro e raio do "buraco" na tela (o que dá para ver).
  const cx = orb ? orb.x : me.x;
  const cy = orb ? orb.y : me.y;
  const r = orb ? orb.r : CONFIG.viewRange * ICE.stormSight;
  const c = toScreen(cx, 0.6, cy, rect);
  const e1 = toScreen(cx + r / Math.SQRT2, 0.6, cy - r / Math.SQRT2, rect); // ponto na horizontal da tela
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

function focusAgent() {
  if (!round) return null;
  const player = round.agents.find((a) => a.isPlayer);
  if (player && player.alive) return player;
  return round.agents.find((a) => a.alive && a.team === round.playerSide) ||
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
  camera.position.set(cameraTarget.x + CAMERA_OFFSET.x, CAMERA_OFFSET.y, cameraTarget.z + CAMERA_OFFSET.z);
  camera.lookAt(cameraTarget);
}
