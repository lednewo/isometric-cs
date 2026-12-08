'use strict';
// HUD de navegador SÓ PARA A PRÉVIA (no app, a interface é do Flutter).
// Lê as mensagens que o jogo manda ao Flutter (hudState, shopState,
// scoreState, hudEvent) e desenha um HUD simples com os botões, que mandam
// os mesmos comandos do Flutter (App.input / App.buy).
(function () {
  const S = { hud: null, shop: null, score: null, shopOpen: false, scoreOpen: false, feed: [], walk: false };
  const OBJ = {
    attack: (o) => `PLANTE A BOMBA NO ${o.site}`, attackSupport: (o) => `ATAQUE O ${o.site}`,
    protect: (o) => `PROTEJA A BOMBA (${o.site})`, defuse: (o) => `DESARME A BOMBA (${o.site})`,
    defense: (o) => `DEFENDA ${(o.sites || []).join(' / ')}`, bombPickup: () => 'PEGUE A BOMBA',
    bombDropped: () => 'A BOMBA CAIU', training: () => 'ESTANDE DE TREINO',
  };
  const STATUS = { clone: 'CLONE', detained: 'PARALISADO', chilled: 'GELADO', blind: 'CEGO', confused: 'CONFUSO', slow: 'LENTO', silenced: 'SILENCIADO' };
  const BANNER = {
    bombPlanted: () => 'BOMBA PLANTADA', ultReady: () => 'ULTIMATE PRONTA!',
    pacified: (e) => (e.count ? `${e.count} PARALISADO${e.count > 1 ? 'S' : ''}` : 'NINGUÉM PARALISADO'),
    map: (e) => (e.name || e.map || '').toUpperCase(),
  };
  const CAT = { pistols: 'PISTOLAS', smgs: 'SUBMETRALHADORAS', shotguns: 'ESCOPETAS', rifles: 'FUZIS', snipers: 'PRECISÃO', armor: 'COLETES', abilities: 'HABILIDADES' };
  const app = () => window.App;
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  let root;
  function el(html) { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; }
  function ensure() {
    if (root) return;
    root = el('<div id="webhud"></div>');
    document.body.appendChild(root);
    // Botões: o toque não vai para a cena (joystick).
    root.addEventListener('pointerdown', (e) => { if (e.target.closest('[data-b]')) e.stopPropagation(); });
    root.addEventListener('pointerdown', onDown);
    root.addEventListener('pointerup', onUp);
    root.addEventListener('pointercancel', onUp);
  }
  function onDown(e) {
    const b = e.target.closest('[data-b]');
    if (!b || !app()) return;
    e.preventDefault();
    const k = b.dataset.b;
    if (k === 'action') { app().input({ button: 'action', down: true }); b.setPointerCapture(e.pointerId); return; }
    if (k.startsWith('ab-')) app().input({ button: 'ability', slot: k.slice(3) });
    else if (k === 'walk') { S.walk = !S.walk; app().input({ button: 'walk', on: S.walk }); }
    else if (k === 'shop') { S.shopOpen = !S.shopOpen; }
    else if (k === 'score') { S.scoreOpen = !S.scoreOpen; }
    else if (k.startsWith('buy-')) app().buy({ item: k.slice(4) });
    else app().input({ button: k });
    render();
  }
  function onUp(e) {
    const b = e.target.closest('[data-b="action"]');
    if (b && app()) app().input({ button: 'action', down: false });
  }

  function render() {
    ensure();
    const h = S.hud;
    if (!h) { root.innerHTML = ''; return; }
    const p = h.player;
    const alive = !!p && p.alive;
    const live = h.phase === 'live';
    const parts = [];
    // Topo: placar de vivos, cronômetro, objetivo.
    parts.push(`<div class="top"><span class="atk">${h.aliveAttack ?? ''}</span>
      <b class="${h.bombPlanted ? 'bomb' : ''}">${h.bombPlanted ? '• • •' : h.timer == null ? '' : Math.floor(h.timer / 60) + ':' + String(h.timer % 60).padStart(2, '0')}</b>
      <span class="def">${h.aliveDefense ?? ''}</span></div>`);
    if (h.objective && OBJ[h.objective.kind] && !h.spectating) parts.push(`<div class="obj">${esc(OBJ[h.objective.kind](h.objective))}</div>`);
    if (h.spectating) parts.push(`<div class="obj">ASSISTINDO: ${esc(h.spectating)}</div>`);
    // Feed e faixa.
    parts.push(`<div class="feed">${S.feed.map((f) => `<div><span class="${f.killer ? f.killer.team : ''}">${esc(f.killer ? f.killer.name : '💥')}</span> ✕ <span class="${f.victim.team}">${esc(f.victim.name)}</span></div>`).join('')}</div>`);
    if (S.banner) parts.push(`<div class="banner">${esc(S.banner)}</div>`);
    // Efeitos de tela.
    const fx = h.effects || {};
    if (fx.blind > 0) parts.push(`<div class="blind" style="opacity:${fx.blind}"></div>`);
    if (fx.frost) parts.push('<div class="frost"></div>');
    if (fx.shock) parts.push('<div class="shock"></div>');
    if (alive) {
      // Vida, colete, créditos.
      parts.push(`<div class="vitals"><b>♥ ${p.hp}</b>${p.armor ? `<span>⛨ ${p.armor}</span>` : ''}
        ${h.infiniteCredits ? '<i>∞</i>' : `<i>${h.credits ?? 0}${h.creditsGain ? ` <em>+${h.creditsGain}</em>` : ''}</i>`}
        ${(h.statuses || []).map((s) => `<u>${STATUS[s.kind] || s.kind}${s.seconds ? ' ' + s.seconds + 's' : ''}</u>`).join('')}</div>`);
      parts.push(`<div class="ammo"><small>${esc(p.knife ? 'FACA' : p.weaponName)}${p.spareWeapon && !p.knife ? ` · <em>${esc(p.spareWeapon)}</em>` : ''}</small>
        <b>${p.knife ? 'FACA' : p.reloading ? 'RECARREGANDO' : p.ammo + ' / ' + p.reserve}</b></div>`);
      // Habilidades.
      const ab = h.abilities;
      if (ab) {
        parts.push(`<div class="abil">${ab.slots.map((s) => {
          let sub;
          if (s.slot === 'x') sub = s.active ? (s.cooldown ? s.cooldown + 's' : s.beam ? 'ATIVA' : 'TOQUE: RAIO') : s.ready ? 'PRONTA' : `FALTAM ${s.needed - s.kills}`;
          else sub = s.ready ? (s.charges > 1 ? `PRONTA ×${s.charges}` : 'PRONTA') : s.cooldown ? s.cooldown + 's' : '—';
          return `<button data-b="ab-${s.slot}" class="${s.ready && !ab.silenced ? 'on' : ''} ${s.equipped ? 'eq' : ''} ${s.slot === 'x' ? 'ult' : ''}">
            <span>${s.slot.toUpperCase()}</span><b>${esc(s.name)}</b><i>${esc(sub)}</i></button>`;
        }).join('')}</div>`);
      }
      // Botões.
      if (live && h.action) parts.push(`<button data-b="action" class="round act ${h.actionActive ? 'on' : ''}">${h.action === 'plant' ? 'PLANTAR' : 'DESARMAR'}</button>`);
      if (h.progress) parts.push(`<div class="prog"><div style="width:${Math.round(h.progress.value * 100)}%"></div></div>`);
      parts.push('<button data-b="reload" class="round r">R</button>');
      parts.push(`<button data-b="knife" class="round knife ${p.knife ? 'on' : ''}">FACA</button>`);
      if (p.spareWeapon || p.knife) parts.push('<button data-b="swap" class="round swap">⇄</button>');
      if (h.canDropBomb) parts.push('<button data-b="drop" class="pill drop">SOLTAR BOMBA</button>');
      if (h.pickupWeapon) parts.push(`<button data-b="pickup" class="pill pick">PEGAR ${esc(h.pickupWeapon.toUpperCase())}</button>`);
      parts.push(`<button data-b="walk" class="pill walk ${S.walk ? 'on' : ''}">ANDAR</button>`);
      if (h.canShop) parts.push(`<button data-b="shop" class="pill shopb">${S.shopOpen ? 'FECHAR LOJA' : 'LOJA (B)'}</button>`);
    }
    // Morto assistindo um aliado: vida, munição e habilidades dele (só para
    // ver) e o PRÓXIMO para trocar de aliado.
    const v = h.viewed;
    if (!alive && v) {
      parts.push(`<div class="vitals"><b>♥ ${v.hp}</b>${v.armor ? `<span>⛨ ${v.armor}</span>` : ''}</div>`);
      parts.push(`<div class="ammo"><small>${esc(v.knife ? 'FACA' : v.weaponName)}</small><b>${v.knife ? 'FACA' : v.reloading ? 'RECARREGANDO' : v.ammo + ' / ' + v.reserve}</b></div>`);
      const ab = h.abilities;
      if (ab) parts.push(`<div class="abil spec">${ab.slots.map((s) => {
        const sub = s.slot === 'x' ? (s.ready ? 'PRONTA' : `FALTAM ${s.needed - s.kills}`) : s.ready ? 'PRONTA' : s.cooldown ? s.cooldown + 's' : '—';
        return `<button class="${s.ready ? 'on' : ''} ${s.slot === 'x' ? 'ult' : ''}" tabindex="-1"><span>${s.slot.toUpperCase()}</span><b>${esc(s.name)}</b><i>${esc(sub)}</i></button>`;
      }).join('')}</div>`);
      if (h.canSpectateNext) parts.push('<button data-b="spectate" class="pill spectate">PRÓXIMO ›</button>');
    }
    parts.push('<button data-b="score" class="pill scoreb">PLACAR</button>');
    if (h.equippedAbility) parts.push(`<div class="equip">${esc(h.equippedAbility)} — toque/clique para usar</div>`);
    // Loja.
    if (S.shopOpen && h.canShop && S.shop) {
      const sh = S.shop;
      parts.push(`<div class="panel shop"><h3>LOJA <span>${sh.infinite ? '∞' : sh.credits}</span></h3>
        ${sh.nextMinimum != null ? `<p class="next">Próximo round: ${sh.nextMinimum} (mínimo, se perder)</p>` : ''}
        <div class="cats">${sh.categories.map((c) => `<section><h4>${CAT[c.cat] || c.cat}</h4>${c.items.map((it) =>
          `<button data-b="buy-${it.id}" class="${it.owned ? 'own' : ''} ${it.poor ? 'poor' : ''}"><span class="art">${it.kind === 'ability' ? `<img src="img/abilities/${it.ability}.svg" alt="">${it.slot ? `<em>${it.slot.toUpperCase()}</em>` : ''}` : `<img src="img/weapons/${it.id}.svg" alt="">`}</span><b>${esc(it.name || (it.kind === 'armor' ? 'Colete ' + it.value : it.id))}</b><i>${it.price}</i></button>`).join('')}</section>`).join('')}</div></div>`);
    }
    // Placar.
    if (S.scoreOpen && S.score) {
      const row = (r) => `<tr class="${r.isPlayer ? 'me' : ''}"><td>${esc(r.name)}</td><td>${esc(r.agent)}</td><td>${r.score}</td><td>${r.k}</td><td>${r.d}</td><td>${r.a}</td><td>${r.credits ?? ''}</td></tr>`;
      parts.push(`<div class="panel score"><table><tr><th>JOGADOR</th><th>CAMPEÃO</th><th>PC</th><th>A</th><th>M</th><th>AS</th><th>$</th></tr>
        ${S.score.ally.map(row).join('')}<tr><td colspan="7" class="sep"></td></tr>${S.score.enemy.map(row).join('')}</table></div>`);
    }
    root.innerHTML = parts.join('');
    document.body.classList.toggle('panelopen', !!((S.shopOpen && h && h.canShop) || S.scoreOpen));
  }

  let bannerTimer = null;
  function onEvent(ev) {
    if (!ev) return;
    if (ev.kind === 'kill') { S.feed.push(ev); if (S.feed.length > 5) S.feed.shift(); setTimeout(() => { S.feed.shift(); render(); }, 5000); }
    else if (ev.kind === 'banner') {
      S.banner = BANNER[ev.banner] ? BANNER[ev.banner](ev) : '';
      clearTimeout(bannerTimer);
      bannerTimer = setTimeout(() => { S.banner = null; render(); }, ev.ms || 2000);
    } else if (ev.kind === 'shop') S.shopOpen = ev.open === 'toggle' ? !S.shopOpen : !!ev.open;
    else if (ev.kind === 'scoreboard') S.scoreOpen = !!ev.open;
    else if (ev.kind === 'clear') { S.feed = []; S.banner = null; }
    render();
  }

  // ── Minimapa (o mesmo desenho do Flutter: centro em você, girado 45°) ──
  const MM = { side: 160, scale: 4.6, map: null, base: null, cv: null };
  const TILE = { '#': '#1c222b', x: '#7a5c3a', s: '#8a5236', p: '#6a4c9c', d: '#5c5546', w: '#1d6f86' };
  function mmBase(map) {
    const c = document.createElement('canvas');
    c.width = Math.ceil(map.width * MM.scale) + 2;
    c.height = Math.ceil(map.height * MM.scale) + 2;
    const g = c.getContext('2d');
    for (let ty = 0; ty < map.height; ty++) {
      const row = map.rows[ty];
      for (let tx = 0; tx < map.width; tx++) {
        const ch = row[tx];
        if (ch === ' ') continue;
        g.fillStyle = TILE[ch] || '#58616e';
        g.fillRect(Math.floor(tx * MM.scale), Math.floor(ty * MM.scale), Math.ceil(MM.scale) + 1, Math.ceil(MM.scale) + 1);
      }
    }
    return c;
  }
  function arrow(g, a, color, size) {
    g.save();
    g.translate(a.x * MM.scale, a.y * MM.scale);
    g.rotate(a.a);
    g.beginPath();
    g.moveTo(7 * size, 0); g.lineTo(-5 * size, -5.2 * size); g.lineTo(-2.4 * size, 0); g.lineTo(-5 * size, 5.2 * size); g.closePath();
    g.fillStyle = color; g.fill();
    g.lineWidth = 1.4; g.strokeStyle = '#0b0d10'; g.stroke();
    g.restore();
  }
  function drawMinimap(st) {
    if (!MM.cv) {
      MM.cv = document.createElement('canvas');
      MM.cv.id = 'webmm';
      MM.cv.width = MM.side * 2; MM.cv.height = MM.side * 2;
      document.body.appendChild(MM.cv);
    }
    const g = MM.cv.getContext('2d');
    const side = MM.side;
    g.setTransform(2, 0, 0, 2, 0, 0);
    g.clearRect(0, 0, side, side);
    g.save();
    g.beginPath(); g.arc(side / 2, side / 2, side / 2 - 1, 0, Math.PI * 2); g.clip();
    g.fillStyle = st.dark ? '#000' : '#0b0d10'; g.fillRect(0, 0, side, side);
    if (st.dark || !MM.base) { g.restore(); return; }
    g.save();
    g.translate(side / 2, side / 2);
    const yaw = st.yaw ?? Math.PI / 4;
    g.rotate(yaw);
    g.translate(-st.fx * MM.scale, -st.fy * MM.scale);
    g.drawImage(MM.base, 0, 0);
    if (st.storm) {
      g.fillStyle = 'rgba(150,215,255,0.45)';
      for (const k of st.storm) g.fillRect((k % MM.map.width) * MM.scale, Math.floor(k / MM.map.width) * MM.scale, MM.scale + 0.3, MM.scale + 0.3);
    }
    for (const p of st.peace || []) {
      const rgb = p.ally ? '63,208,201' : '255,90,60';
      g.beginPath(); g.arc(p.x * MM.scale, p.y * MM.scale, p.r * MM.scale, 0, Math.PI * 2);
      g.fillStyle = `rgba(${rgb},${(p.holding ? 0.1 : 0.2) * p.blink})`; g.fill();
      g.lineWidth = 1.6; g.strokeStyle = `rgba(${rgb},${0.95 * p.blink})`;
      if (p.holding) g.setLineDash([4, 3]);
      g.stroke(); g.setLineDash([]);
    }
    if (st.steps && st.player) {
      g.beginPath(); g.arc(st.player.x * MM.scale, st.player.y * MM.scale, st.steps.r * MM.scale, 0, Math.PI * 2);
      g.fillStyle = `rgba(255,90,78,${0.12 * st.steps.fade})`; g.fill();
      g.lineWidth = 1.5; g.strokeStyle = `rgba(255,90,78,${0.9 * st.steps.fade})`; g.stroke();
    }
    if (st.bomb) {
      g.fillStyle = st.bomb.defused ? '#3fd0c9' : `rgba(255,70,60,${st.bomb.blink})`;
      g.fillRect(st.bomb.x * MM.scale - 3.5, st.bomb.y * MM.scale - 3.5, 7, 7);
    }
    for (const a of st.allies || []) arrow(g, a, '#4aa8ff', 0.85);
    if (st.player) {
      const me = st.player;
      g.save();
      g.translate(me.x * MM.scale, me.y * MM.scale); g.rotate(me.a);
      const grad = g.createRadialGradient(0, 0, 0, 0, 0, 38);
      grad.addColorStop(0, 'rgba(62,224,107,0.38)'); grad.addColorStop(1, 'rgba(62,224,107,0)');
      g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 38, -0.6, 0.6); g.closePath(); g.fillStyle = grad; g.fill();
      g.restore();
      arrow(g, me, '#3ee06b', 1.15);
    }
    g.restore();
    // Letras dos sites, em pé.
    g.font = '700 12px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const site of MM.map.sites || []) {
      const dx = (site.x - st.fx) * MM.scale;
      const dy = (site.y - st.fy) * MM.scale;
      const yaw = st.yaw ?? Math.PI / 4;
      const x = side / 2 + dx * Math.cos(yaw) - dy * Math.sin(yaw);
      const y = side / 2 + dx * Math.sin(yaw) + dy * Math.cos(yaw);
      g.lineWidth = 3; g.strokeStyle = '#0b0d10'; g.strokeText(site.site, x, y);
      g.fillStyle = '#ffd9c8'; g.fillText(site.site, x, y);
    }
    g.restore();
  }

  // ── Números de dano (Estande) e contagem do Pacificador, presos ao mundo ──
  let labelsEl = null;
  function drawLabels(labels) {
    if (!labelsEl) { labelsEl = document.createElement('div'); labelsEl.id = 'weblabels'; document.body.appendChild(labelsEl); }
    labelsEl.innerHTML = labels.map((l) => {
      const style = `left:${(l.x * 100).toFixed(2)}%;top:${(l.y * 100).toFixed(2)}%;opacity:${l.alpha ?? 1}`;
      const cls = l.kind === 'peace' ? `peace ${l.enemy ? 'enemy' : 'ally'}` : `dmg ${l.big ? 'big' : ''}`;
      return `<span class="${cls}" style="${style}">${esc(String(l.text))}</span>`;
    }).join('');
  }

  window.WebHud = {
    on(msg) {
      if (msg.type === 'worldLabels') { drawLabels(msg.labels || []); return; }
      if (msg.type === 'mapInfo') { MM.map = msg.map; MM.base = mmBase(msg.map); return; }
      if (msg.type === 'minimap') { if (msg.state) drawMinimap(msg.state); return; }
      if (msg.type === 'hudState') { S.hud = msg.state; if (!S.hud || !S.hud.canShop) S.shopOpen = false; render(); }
      else if (msg.type === 'shopState') { S.shop = msg.state; render(); }
      else if (msg.type === 'scoreState') { S.score = msg.state; if (S.scoreOpen) render(); }
      else if (msg.type === 'hudEvent') onEvent(msg.event);
    },
  };
})();


// ── Prévia: painel para ajustar a câmera (só na prévia web) ──
(function cameraPanel() {
  const KEY = 'icsCamera';
  const box = document.createElement('div');
  box.id = 'cam-panel';
  box.innerHTML = `
    <button id="cam-toggle">CÂMERA</button>
    <div id="cam-body" hidden>
      <label>Inclinação <b data-v="pitch"></b><input type="range" data-k="pitch" min="30" max="90" step="1"></label>
      <label>Perspectiva (FOV) <b data-v="fov"></b><input type="range" data-k="fov" min="0" max="70" step="1"></label>
      <label>Zoom (metros na tela) <b data-v="view"></b><input type="range" data-k="view" min="8" max="30" step="0.5"></label>
      <label>Giro extra (o time já olha para a frente) <b data-v="yaw"></b><input type="range" data-k="yaw" min="-180" max="180" step="5"></label>
      <div class="cam-row"><button data-preset="bs">Brawl Stars</button><button data-preset="iso">Isométrica antiga</button></div>
      <div id="cam-out"></div>
    </div>`;
  const css = document.createElement('style');
  css.textContent = `#cam-panel{position:fixed;top:54px;right:10px;z-index:50;font:12px sans-serif;color:#eef}
    #cam-panel button{background:#1b2430;color:#eef;border:1px solid #3a4a5c;border-radius:6px;padding:5px 9px;font-weight:700;cursor:pointer}
    #cam-body{margin-top:6px;background:rgba(10,14,20,.88);border:1px solid #3a4a5c;border-radius:8px;padding:10px;width:230px}
    #cam-body label{display:block;margin-bottom:8px}#cam-body b{float:right;color:#ffd27a}
    #cam-body input{width:100%}.cam-row{display:flex;gap:6px;margin:4px 0 8px}
    #cam-out{font-family:monospace;background:#0b0f14;padding:6px;border-radius:5px;user-select:all;white-space:pre}`;
  document.head.appendChild(css);
  const mount = () => {
    if (!window.App || !App.camera) { setTimeout(mount, 300); return; }
    document.body.appendChild(box);
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (_) { /* sem storage */ }
    let cam = App.camera(saved || {});
    const show = () => {
      const deg = Math.round((cam.yaw * 180) / Math.PI);
      const vals = { pitch: cam.pitch + '°', fov: cam.fov ? cam.fov + '°' : '0 (ortográfica)', view: cam.view + ' m', yaw: deg + '°' };
      for (const el of box.querySelectorAll('[data-v]')) el.textContent = vals[el.dataset.v];
      for (const el of box.querySelectorAll('input[data-k]')) el.value = el.dataset.k === 'yaw' ? deg : cam[el.dataset.k];
      box.querySelector('#cam-out').textContent = `inclinação ${cam.pitch}°\nFOV ${cam.fov}°\nzoom ${cam.view} m\ngiro ${deg}°`;
      try { localStorage.setItem(KEY, JSON.stringify(cam)); } catch (_) { /* sem storage */ }
    };
    for (const el of box.querySelectorAll('input[data-k]')) {
      el.addEventListener('input', () => {
        const k = el.dataset.k;
        const v = Number(el.value);
        cam = App.camera({ [k]: k === 'yaw' ? (v * Math.PI) / 180 : v });
        show();
      });
    }
    const presets = { bs: { yaw: 0, pitch: 50, fov: 40, view: 18 }, iso: { yaw: Math.PI / 4, pitch: 50, fov: 0, view: 15 } };
    for (const b of box.querySelectorAll('[data-preset]')) b.addEventListener('click', () => { cam = App.camera(presets[b.dataset.preset]); show(); });
    box.querySelector('#cam-toggle').addEventListener('click', () => { const b = box.querySelector('#cam-body'); b.hidden = !b.hidden; });
    // Os controles não podem virar toque/clique no jogo.
    for (const ev of ['pointerdown', 'mousedown', 'touchstart', 'keydown']) box.addEventListener(ev, (e) => e.stopPropagation());
    show();
  };
  mount();
})();
