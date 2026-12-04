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

// Contagem do Pacificador em cima dele (quem vê o objeto vê a contagem).
const peaceLabels = new Map();
let peaceVec = null;
function syncPeaceLabels() {
  if (!hud.dmg || !round) return;
  if (!peaceVec) peaceVec = new THREE.Vector3();
  const rect = container.getBoundingClientRect();
  const live = new Set();
  for (const dv of round.devices) {
    if (dv.kind !== 'peacekeeper') continue;
    live.add(dv.id);
    let el = peaceLabels.get(dv.id);
    if (!el) {
      el = document.createElement('div');
      el.className = 'pk' + (dv.team === (round.playerSide || 'attack') ? '' : ' enemy');
      hud.dmg.append(el);
      peaceLabels.set(dv.id, el);
    }
    const show = visibleToMe(dv.x, dv.y, dv.team);
    el.style.display = show ? 'block' : 'none';
    if (!show) continue;
    el.textContent = String(Math.max(0, Math.ceil(dv.fireAt - round.elapsed)));
    peaceVec.set(dv.x, 1.8, dv.y).project(camera);
    const sx = (peaceVec.x * 0.5 + 0.5) * rect.width;
    const sy = (-peaceVec.y * 0.5 + 0.5) * rect.height;
    el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -50%)`;
  }
  for (const [id, el] of peaceLabels) {
    if (!live.has(id)) { el.remove(); peaceLabels.delete(id); }
  }
}

function updateDamageTexts(dt) {
  if (!damageTexts.length) return;
  if (!dmgVec) dmgVec = new THREE.Vector3();
  const rect = container.getBoundingClientRect();
  for (let i = damageTexts.length - 1; i >= 0; i--) {
    const d = damageTexts[i];
    d.age += dt;
    if (d.age > 1.1) { d.el.remove(); damageTexts.splice(i, 1); continue; }
    dmgVec.set(d.x, 1.6 + d.age * 0.8, d.y).project(camera);
    const sx = (dmgVec.x * 0.5 + 0.5) * rect.width;
    const sy = (-dmgVec.y * 0.5 + 0.5) * rect.height;
    d.el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -50%)`;
    d.el.style.opacity = String(Math.min(1, (1.1 - d.age) / 0.4));
  }
}

const escapeHtml = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * Fim de partida (o Flutter chama `showMatchSummary`): placar geral das duas
 * equipes, MVP da partida (melhor do time que venceu) e MVP da equipe
 * (melhor do time que perdeu), como no Valorant.
 */
function matchMvps(stats, won) {
  const winners = rankSquad(stats, won ? 'ally' : 'enemy');
  const losers = rankSquad(stats, won ? 'enemy' : 'ally');
  return { match: winners[0] || null, team: losers[0] || null };
}

function showMatchSummary(payload) {
  if (!hud.summary || !matchStats) return;
  const won = !!payload?.playerWon;
  const ps = Number.isInteger(payload?.playerScore) ? payload.playerScore : null;
  const es = Number.isInteger(payload?.enemyScore) ? payload.enemyScore : null;
  setShop(false);
  setScoreboard(false);
  const mvp = matchMvps(matchStats, won);
  const card = (label, r, cls) => !r ? '' : `<div class="mvp ${cls}"><i>${escapeHtml(label)}</i>
    <span class="ag ag-${escapeHtml(r.kind)}">${escapeHtml(AGENT_NAMES[r.kind] || r.kind)}</span>
    <b>${escapeHtml(r.name)}</b><small>${r.score} · ${r.k}/${r.d}/${r.a}</small></div>`;
  const table = (squad, title) => {
    const rows = rankSquad(matchStats, squad).map((r, i) => {
      const star = r === mvp.match ? ' ★' : r === mvp.team ? ' ☆' : '';
      return `<tr class="${r.isPlayer ? 'me' : ''}"><td class="n">${i + 1}</td>
        <td><span class="ag ag-${escapeHtml(r.kind)}">${escapeHtml(AGENT_NAMES[r.kind] || r.kind)}</span></td>
        <td class="nm">${escapeHtml(r.name)}${star}</td><td class="pc">${r.score}</td>
        <td>${r.k}</td><td>${r.d}</td><td>${r.a}</td></tr>`;
    }).join('');
    return `<section><h3 class="${squad}">${escapeHtml(title)}</h3><table>
      <thead><tr><th></th><th></th><th class="nm">${escapeHtml(labels.scorePlayer)}</th>
      <th class="pc">${escapeHtml(labels.scoreCombat)}</th><th>${escapeHtml(labels.scoreKills)}</th>
      <th>${escapeHtml(labels.scoreDeaths)}</th><th>${escapeHtml(labels.scoreAssists)}</th></tr></thead>
      <tbody>${rows}</tbody></table></section>`;
  };
  hud.summary.innerHTML = `<div class="panel ${won ? 'won' : 'lost'}">
    <h2>${escapeHtml(labels.summaryTitle)}${ps != null && es != null ? ` <span>${ps} : ${es}</span>` : ''}</h2>
    <div class="mvps">${card(labels.matchMvp, mvp.match, 'm')}${card(labels.teamMvp, mvp.team, 't')}</div>
    ${table('ally', labels.scoreAllies)}${table('enemy', labels.scoreEnemies)}</div>`;
  hud.summary.style.display = 'flex';
}

function hideMatchSummary() {
  if (hud.summary) { hud.summary.style.display = 'none'; hud.summary.innerHTML = ''; }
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
    const tx = focus.x;
    const tz = focus.y;
    cameraTarget.x += (tx - cameraTarget.x) * lerp;
    cameraTarget.z += (tz - cameraTarget.z) * lerp;
  }
  camera.position.set(cameraTarget.x + CAMERA_OFFSET.x, CAMERA_OFFSET.y, cameraTarget.z + CAMERA_OFFSET.z);
  camera.lookAt(cameraTarget);
}
