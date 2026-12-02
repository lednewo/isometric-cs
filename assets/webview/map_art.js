// ════════════════════════════════════════════════════════════════════
// Arte do mapa (tema: porto industrial). Script clássico carregado depois
// do three.min.js e antes do game.js; expõe o global `MapArt`.
//
// Só visual: tudo que bloqueia (prédios, caixas, barris, contêineres) vem
// da grade do game.js (`world.rows`), que continua sendo a única fonte de
// colisão, tiro e visão. Enfeites 3D ficam em cima de tiles sólidos, nos
// telhados ou fora do mapa (cais, água, guindastes, navio); no chão
// andável só há pintura na textura (fica embaixo da névoa de guerra).
//
// Câmera: olha de sudeste (+x, +z) para noroeste. Coisas altas ficam ao
// norte/oeste do mapa para não esconder agentes.
//
// MapArt.build(THREE, scene, world, { isSolidTile, pixelRatio }) →
//   { update(dt, t) } — animação ambiente, chamada todo frame pela cena.
// ════════════════════════════════════════════════════════════════════
var MapArt = (function () {
  'use strict';

  const PX = 32; // pixels por tile na textura do chão

  /** Ruído determinístico em [0, 1) por (x, y, canal). */
  function hash(x, y, s) {
    let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 982451653)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function canvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function texture(T, c, repeat) {
    const t = new T.CanvasTexture(c);
    if (T.SRGBColorSpace) t.colorSpace = T.SRGBColorSpace;
    if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; }
    return t;
  }

  // ── Chão ────────────────────────────────────────────────────────────
  function speckle(ctx, px, py, x, y, n, dark, light, size) {
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = hash(x, y, 100 + i) < 0.5 ? dark : light;
      ctx.fillRect(px + hash(x, y, 200 + i) * PX, py + hash(x, y, 300 + i) * PX, size, size);
    }
  }

  const TILE_PAINTERS = {
    '.'(ctx, px, py, x, y) { // concreto em placas 2×2
      const v = (hash(x, y, 1) - 0.5) * 10;
      ctx.fillStyle = `rgb(${108 + v},${111 + v},${114 + v})`;
      ctx.fillRect(px, py, PX, PX);
      speckle(ctx, px, py, x, y, 7, 'rgba(0,0,0,0.12)', 'rgba(255,255,255,0.07)', 2);
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      if (x % 2 === 0) ctx.fillRect(px, py, 1, PX);
      if (y % 2 === 0) ctx.fillRect(px, py, PX, 1);
      if (hash(x, y, 2) < 0.07) blot(ctx, px + PX / 2, py + PX / 2, PX * 0.45, 'rgba(50,38,25,0.18)');
    },
    ','(ctx, px, py, x, y) { // asfalto com rachaduras e poças
      const v = (hash(x, y, 1) - 0.5) * 8;
      ctx.fillStyle = `rgb(${60 + v},${63 + v},${68 + v})`;
      ctx.fillRect(px, py, PX, PX);
      speckle(ctx, px, py, x, y, 14, 'rgba(0,0,0,0.18)', 'rgba(255,255,255,0.08)', 1.5);
      if (hash(x, y, 3) < 0.08) {
        ctx.strokeStyle = 'rgba(18,18,22,0.7)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        let cx = px + hash(x, y, 4) * PX;
        let cy = py + hash(x, y, 5) * PX;
        ctx.moveTo(cx, cy);
        for (let i = 0; i < 4; i++) {
          cx += (hash(x, y, 6 + i) - 0.5) * PX * 0.8;
          cy += (hash(x, y, 16 + i) - 0.5) * PX * 0.8;
          ctx.lineTo(cx, cy);
        }
        ctx.stroke();
      }
      if (hash(x, y, 7) < 0.03) {
        ctx.fillStyle = 'rgba(28,48,66,0.6)';
        ctx.beginPath();
        ctx.ellipse(px + PX / 2, py + PX / 2, PX * 0.42, PX * 0.26, hash(x, y, 8) * 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(170,205,230,0.3)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(px + PX / 2 - 3, py + PX / 2 - 2, PX * 0.22, PX * 0.1, hash(x, y, 8) * 3, Math.PI, Math.PI * 1.7);
        ctx.stroke();
      }
    },
    '='(ctx, px, py, x, y) { // chapa de aço xadrez com rebites
      const v = (hash(x, y, 1) - 0.5) * 8;
      ctx.fillStyle = `rgb(${86 + v},${92 + v},${100 + v})`;
      ctx.fillRect(px, py, PX, PX);
      ctx.lineWidth = 1.5;
      for (let j = 0; j < 4; j++) {
        for (let i = 0; i < 4; i++) {
          const cx = px + i * 8 + 4;
          const cy = py + j * 8 + 4;
          const d = (i + j) % 2 ? 2.4 : -2.4;
          ctx.strokeStyle = 'rgba(0,0,0,0.22)';
          ctx.beginPath(); ctx.moveTo(cx - 2.4, cy - d + 1); ctx.lineTo(cx + 2.4, cy + d + 1); ctx.stroke();
          ctx.strokeStyle = 'rgba(255,255,255,0.14)';
          ctx.beginPath(); ctx.moveTo(cx - 2.4, cy - d); ctx.lineTo(cx + 2.4, cy + d); ctx.stroke();
        }
      }
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.fillRect(px, py, PX, 1);
      ctx.fillRect(px, py, 1, PX);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(px, py + PX - 1, PX, 1);
      ctx.fillRect(px + PX - 1, py, 1, PX);
      ctx.fillStyle = 'rgba(200,205,210,0.35)';
      for (const [rx, ry] of [[3, 3], [PX - 5, 3], [3, PX - 5], [PX - 5, PX - 5]]) ctx.fillRect(px + rx, py + ry, 2, 2);
      if (hash(x, y, 9) < 0.12) blot(ctx, px + hash(x, y, 10) * PX, py + hash(x, y, 11) * PX, PX * 0.5, 'rgba(125,62,24,0.32)');
    },
    '~'(ctx, px, py, x, y) { // terra batida com cascalho
      const v = (hash(x, y, 1) - 0.5) * 12;
      ctx.fillStyle = `rgb(${94 + v},${77 + v},${58 + v})`;
      ctx.fillRect(px, py, PX, PX);
      speckle(ctx, px, py, x, y, 16, 'rgba(40,28,16,0.35)', 'rgba(210,190,160,0.25)', 2.2);
    },
  };

  function blot(ctx, cx, cy, r, color) {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }

  /** Chão de base de um tile (sites, spawns e portais herdam um piso). */
  function floorKind(c) {
    if (c === 'A' || c === 'T') return ',';
    if (c === 'B') return '=';
    return TILE_PAINTERS[c] ? c : '.';
  }

  function hazardBand(ctx, x, y, w, h) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.fillStyle = 'rgba(222,176,40,0.85)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(20,20,20,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let k = -PX; k < PX * 2; k += 9) {
      ctx.moveTo(x + k, y + h + PX);
      ctx.lineTo(x + k + PX * 2, y + h - PX);
    }
    ctx.stroke();
    ctx.restore();
  }

  function arrow(ctx, tx, ty, angle, label) {
    ctx.save();
    ctx.translate(tx * PX, ty * PX);
    ctx.fillStyle = 'rgba(235,235,225,0.55)';
    ctx.font = `900 ${PX * 1.1}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, -PX * 0.75);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(-PX * 0.9, -PX * 0.12);
    ctx.lineTo(PX * 0.35, -PX * 0.12);
    ctx.lineTo(PX * 0.35, -PX * 0.38);
    ctx.lineTo(PX * 0.95, 0);
    ctx.lineTo(PX * 0.35, PX * 0.38);
    ctx.lineTo(PX * 0.35, PX * 0.12);
    ctx.lineTo(-PX * 0.9, PX * 0.12);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function paintFloor(T, world, solidAt, lamps) {
    const W = world.width;
    const H = world.height;
    const c = canvas(W * PX, H * PX);
    const ctx = c.getContext('2d');
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (solidAt(x, y)) {
          ctx.fillStyle = '#1b2026';
          ctx.fillRect(x * PX, y * PX, PX, PX);
          continue;
        }
        TILE_PAINTERS[floorKind(world.rows[y][x])](ctx, x * PX, y * PX, x, y);
      }
    }
    // Marcações: vagas na garagem, piso quadriculado na portaria.
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const ch = world.rows[y][x];
        if (ch === 'T') {
          ctx.fillStyle = 'rgba(235,235,235,0.55)';
          ctx.fillRect(x * PX + 1, y * PX + 4, 3, PX - 8);
        } else if (ch === 'D' && (x + y) % 2) {
          ctx.fillStyle = 'rgba(255,255,255,0.07)';
          ctx.fillRect(x * PX, y * PX, PX, PX);
        }
      }
    }
    // Sites: faixa zebrada na borda e a letra pintada no chão.
    const band = PX * 0.2;
    for (const site of world.siteNames || Object.keys(world.sites)) {
      const tiles = world.sites[site];
      for (const { x, y } of tiles) {
        const other = (ox, oy) => {
          const nx = x + ox;
          const ny = y + oy;
          return nx < 0 || ny < 0 || nx >= W || ny >= H || world.rows[ny][nx] !== site;
        };
        if (other(0, -1) && !solidAt(x, y - 1)) hazardBand(ctx, x * PX, y * PX, PX, band);
        if (other(0, 1) && !solidAt(x, y + 1)) hazardBand(ctx, x * PX, (y + 1) * PX - band, PX, band);
        if (other(-1, 0) && !solidAt(x - 1, y)) hazardBand(ctx, x * PX, y * PX, band, PX);
        if (other(1, 0) && !solidAt(x + 1, y)) hazardBand(ctx, (x + 1) * PX - band, y * PX, band, PX);
      }
      const cx = tiles.reduce((s, t) => s + t.x, 0) / tiles.length + 0.5;
      const cy = tiles.reduce((s, t) => s + t.y, 0) / tiles.length + 0.5;
      ctx.font = `900 ${PX * 4.2}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(240,196,64,0.32)';
      ctx.fillText(site, cx * PX, cy * PX);
    }
    // Placas no chão apontando para os sites.
    for (const [x, y, a, label] of (world.map && world.map.arrows) || []) {
      if (!solidAt(Math.floor(x), Math.floor(y))) arrow(ctx, x, y, a, label);
    }
    // Plataforma pintada sob cada portal.
    for (const pair of world.portals || []) {
      for (const p of pair) {
        const cx = (p.x + 0.5) * PX;
        const cy = (p.y + 0.5) * PX;
        blot(ctx, cx, cy, PX * 1.3, 'rgba(150,90,255,0.45)');
        ctx.strokeStyle = 'rgba(210,180,255,0.8)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, cy, PX * 0.62, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    // Estande de Treino: linhas de distância a partir do ponto de partida.
    if (world.training) {
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 2;
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.font = `bold ${PX * 1.2}px sans-serif`;
      ctx.textAlign = 'left';
      for (const m of [5, 10, 15, 20]) {
        const y = (27.5 - m) * PX;
        ctx.beginPath();
        ctx.moveTo(3 * PX, y);
        ctx.lineTo(45 * PX, y);
        ctx.stroke();
        ctx.fillText(m + ' m', 3.6 * PX, y - PX * 0.6);
      }
    }
    // Sombra de contato junto às paredes (oclusão ambiente pintada).
    const ao = PX * 0.45;
    const strip = (x0, y0, x1, y1, rx, ry, rw, rh) => {
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, 'rgba(0,0,0,0.45)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(rx, ry, rw, rh);
    };
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (solidAt(x, y)) continue;
        const px = x * PX;
        const py = y * PX;
        if (solidAt(x, y - 1)) strip(px, py, px, py + ao, px, py, PX, ao);
        if (solidAt(x, y + 1)) strip(px, py + PX, px, py + PX - ao, px, py + PX - ao, PX, ao);
        if (solidAt(x - 1, y)) strip(px, py, px + ao, py, px, py, ao, PX);
        if (solidAt(x + 1, y)) strip(px + PX, py, px + PX - ao, py, px + PX - ao, py, ao, PX);
      }
    }
    // Poças de luz das luminárias.
    ctx.globalCompositeOperation = 'lighter';
    for (const l of lamps) blot(ctx, l.fx * PX, l.fy * PX, PX * 2.4, 'rgba(255,190,110,0.2)');
    ctx.globalCompositeOperation = 'source-over';

    const t = texture(T, c, false);
    t.anisotropy = 4;
    return t;
  }

  // ── Texturas dos volumes (em tons claros: a cor vem da instância) ──
  function facadeTexture(T) {
    const c = canvas(64, 64);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#d9d9d9';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = 'rgba(0,0,0,0.09)';
    for (let y = 6; y < 64; y += 8) ctx.fillRect(0, y, 64, 2);
    const g = ctx.createLinearGradient(0, 40, 0, 64);
    g.addColorStop(0, 'rgba(40,30,20,0)');
    g.addColorStop(1, 'rgba(40,30,20,0.35)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 40, 64, 24);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(0, 0, 64, 3);
    return texture(T, c, false);
  }

  function roofTexture(T) {
    const c = canvas(64, 64);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#bdbdbd';
    ctx.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = hash(i, 1, 3) < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.12)';
      ctx.fillRect(hash(i, 2, 3) * 64, hash(i, 3, 3) * 64, 2, 2);
    }
    return texture(T, c, false);
  }

  function crateTexture(T) {
    const c = canvas(64, 64);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#b8894f';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = 'rgba(60,35,10,0.35)';
    for (let x = 0; x < 64; x += 16) ctx.fillRect(x, 0, 2, 64);
    ctx.strokeStyle = '#7a5428';
    ctx.lineWidth = 7;
    ctx.strokeRect(3.5, 3.5, 57, 57);
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(6, 6); ctx.lineTo(58, 58); ctx.stroke();
    return texture(T, c, false);
  }

  function ribTexture(T, vertical, base) {
    const c = canvas(64, 64);
    const ctx = c.getContext('2d');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 64; i += 8) {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      if (vertical) ctx.fillRect(i, 0, 3, 64); else ctx.fillRect(0, i, 64, 3);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      if (vertical) ctx.fillRect(i + 4, 0, 1, 64); else ctx.fillRect(0, i + 4, 64, 1);
    }
    return texture(T, c, false);
  }

  function barrelTexture(T) {
    const c = canvas(64, 64);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#e6e6e6';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(0, 14, 64, 4);
    ctx.fillRect(0, 46, 64, 4);
    ctx.fillStyle = 'rgba(80,50,20,0.25)';
    for (let i = 0; i < 6; i++) ctx.fillRect(hash(i, 5, 5) * 64, 50 + hash(i, 6, 5) * 14, 6, 3);
    return texture(T, c, false);
  }

  function softDot(T, inner) {
    const c = canvas(64, 64);
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(inner, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return new T.CanvasTexture(c);
  }

  function swirlTexture(T) {
    const c = canvas(128, 128);
    const ctx = c.getContext('2d');
    ctx.translate(64, 64);
    for (let arm = 0; arm < 3; arm++) {
      ctx.beginPath();
      for (let i = 0; i <= 60; i++) {
        const k = i / 60;
        const a = arm * (Math.PI * 2 / 3) + k * Math.PI * 2.2;
        const r = 6 + k * 56;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r); else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 7;
      ctx.stroke();
    }
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 64);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-64, -64, 128, 128);
    return new T.CanvasTexture(c);
  }

  function columnTexture(T) {
    const c = canvas(8, 64);
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(255,255,255,0.9)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 8, 64);
    return new T.CanvasTexture(c);
  }

  function waterTexture(T) {
    const c = canvas(128, 128);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#2a6f8a';
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 70; i++) {
      ctx.strokeStyle = hash(i, 7, 7) < 0.5 ? 'rgba(255,255,255,0.16)' : 'rgba(0,20,40,0.2)';
      ctx.lineWidth = 1.5;
      const x = hash(i, 8, 7) * 128;
      const y = hash(i, 9, 7) * 128;
      const w = 8 + hash(i, 10, 7) * 18;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + w / 2, y - 3, x + w, y);
      ctx.stroke();
    }
    return texture(T, c, true);
  }

  // ── Lotes instanciados (um draw call por tipo) ─────────────────────
  function instanced(T, geometry, material, items) {
    if (!items.length) return null;
    const mesh = new T.InstancedMesh(geometry, material, items.length);
    const m = new T.Matrix4();
    const q = new T.Quaternion();
    const e = new T.Euler();
    const p = new T.Vector3();
    const s = new T.Vector3();
    const col = new T.Color();
    items.forEach((b, i) => {
      e.set(b.rx || 0, b.ry || 0, b.rz || 0);
      q.setFromEuler(e);
      p.set(b.x, b.y, b.z);
      s.set(b.w, b.h, b.d);
      m.compose(p, q, s);
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, col.set(b.color != null ? b.color : 0xffffff));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    return mesh;
  }

  const BUILDING_COLORS = [0x8e949b, 0xa8775d, 0x6f8f92, 0xbcae92, 0x7f829e, 0x93a37a, 0x9c8a7a];
  const CONTAINER_COLORS = [0xc0392b, 0x2e86c1, 0xd68910, 0x1e8449, 0x7d3c98, 0xb9770e, 0x2c6e80];
  const BARREL_COLORS = [0xb8402e, 0x2e6fb8, 0xd6a82a, 0x3d8a4a];

  // ── Cais, guindastes, navio (fora do mapa, ao norte/oeste) ─────────
  function crane(boxes, cx, cz) {
    const Y = 0xd9a21b;
    for (const [ox, oz] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) {
      boxes.push({ x: cx + ox, y: 3.5, z: cz + oz, w: 0.28, h: 7, d: 0.28, color: Y });
    }
    for (const yy of [2.4, 4.8]) {
      boxes.push({ x: cx, y: yy, z: cz - 1.6, w: 3.4, h: 0.18, d: 0.18, color: Y });
      boxes.push({ x: cx, y: yy, z: cz + 1.6, w: 3.4, h: 0.18, d: 0.18, color: Y });
      boxes.push({ x: cx - 1.6, y: yy, z: cz, w: 0.18, h: 0.18, d: 3.4, color: Y });
      boxes.push({ x: cx + 1.6, y: yy, z: cz, w: 0.18, h: 0.18, d: 3.4, color: Y });
    }
    boxes.push({ x: cx, y: 7.15, z: cz, w: 3.8, h: 0.4, d: 3.8, color: Y });
    boxes.push({ x: cx, y: 7.6, z: cz - 6.5, w: 0.55, h: 0.5, d: 16, color: Y }); // lança sobre a água
    boxes.push({ x: cx, y: 7.9, z: cz + 2.6, w: 1.6, h: 0.9, d: 1.4, color: 0x5d6168 }); // contrapeso
    boxes.push({ x: cx + 0.55, y: 6.6, z: cz - 2.4, w: 1.0, h: 0.8, d: 1.0, color: 0xe8e8e8 }); // cabine
    boxes.push({ x: cx + 0.55, y: 6.65, z: cz - 2.92, w: 0.8, h: 0.35, d: 0.04, color: 0x24364a });
    for (const ox of [-1.6, 1.6]) boxes.push({ x: cx + ox, y: 0.08, z: cz, w: 0.35, h: 0.16, d: 4, color: 0x3a3a3a });
  }

  function ship(boxes, x0, z0, len) {
    boxes.push({ x: x0 + len / 2, y: -0.2, z: z0, w: len, h: 2.4, d: 7, color: 0x23344d });
    boxes.push({ x: x0 + len / 2, y: -1.0, z: z0, w: len + 0.05, h: 0.6, d: 7.05, color: 0x8e2b25 });
    boxes.push({ x: x0 + len / 2, y: 1.05, z: z0, w: len, h: 0.12, d: 7, color: 0x6b6f75 });
    boxes.push({ x: x0 - 0.9, y: -0.2, z: z0, w: 1.8, h: 2.4, d: 4.5, color: 0x23344d, ry: Math.PI / 4 });
    // Ponte de comando e chaminé na popa.
    const bx = x0 + len - 2.2;
    boxes.push({ x: bx, y: 2.6, z: z0, w: 3, h: 3, d: 5.6, color: 0xeeeeee });
    boxes.push({ x: bx - 1.52, y: 3.5, z: z0, w: 0.05, h: 0.5, d: 5, color: 0x1f2d3d });
    boxes.push({ x: bx + 0.4, y: 4.7, z: z0 + 1, w: 1, h: 1.4, d: 1, color: 0xc0392b });
    // Contêineres empilhados no convés.
    for (let i = 0; i < Math.floor((len - 6) / 2.6); i++) {
      for (let row = -1; row <= 1; row++) {
        const n = 1 + Math.floor(hash(i, row, 40) * 3);
        for (let k = 0; k < n; k++) {
          boxes.push({
            x: x0 + 1.6 + i * 2.6, y: 1.75 + k * 1.3, z: z0 + row * 2.1,
            w: 2.4, h: 1.25, d: 1.95, color: CONTAINER_COLORS[Math.floor(hash(i * 7 + k, row, 41) * CONTAINER_COLORS.length)],
          });
        }
      }
    }
  }

  // ── Montagem ───────────────────────────────────────────────────────
  function build(T, scene, world, opts) {
    const W = world.width;
    const H = world.height;
    const solidAt = (x, y) => opts.isSolidTile(world, x, y);
    const charAt = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? '#' : world.rows[y][x]);
    const pr = opts.pixelRatio || 1;
    const anim = { fans: null, fanList: [], glow: null, lamps: [], beacons: null, beaconList: [], puffs: [], vents: [], birds: [], dust: null, water: null, hook: null };

    // Distância (Chebyshev) de cada prédio até o chão mais próximo.
    const dist = new Int16Array(W * H).fill(-1);
    const queue = [];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (!solidAt(x, y)) { dist[y * W + x] = 0; queue.push(x, y); }
      }
    }
    for (let qi = 0; qi < queue.length; qi += 2) {
      const x = queue[qi];
      const y = queue[qi + 1];
      const d = dist[y * W + x];
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const nx = x + ox;
          const ny = y + oy;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H || dist[ny * W + nx] >= 0) continue;
          dist[ny * W + nx] = d + 1;
          queue.push(nx, ny);
        }
      }
    }

    // Luminárias nas faces de parede que a câmera vê (sul e leste).
    const lamps = [];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (charAt(x, y) !== '#' || hash(x, y, 60) > 0.3) continue;
        let face = null;
        if (!solidAt(x, y + 1) && y + 1 < H) face = { fx: x + 0.5, fy: y + 1.15, lx: x + 0.5, lz: y + 1.07 };
        else if (!solidAt(x + 1, y) && x + 1 < W) face = { fx: x + 1.15, fy: y + 0.5, lx: x + 1.07, lz: y + 0.5 };
        if (!face || lamps.some((l) => Math.abs(l.fx - face.fx) < 5 && Math.abs(l.fy - face.fy) < 5)) continue;
        face.flicker = hash(x, y, 61) < 0.2;
        lamps.push(face);
      }
    }

    // Chão pintado.
    const floor = new T.Mesh(
      new T.PlaneGeometry(W, H),
      new T.MeshLambertMaterial({ map: paintFloor(T, world, solidAt, lamps) }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(W / 2, 0, H / 2);
    scene.add(floor);

    // Prédios: cada lote 7×6 é um prédio com cor própria; quem está longe
    // do chão cresce em terraços (nunca alto colado no corredor).
    const buildings = [];
    const heightAt = new Float32Array(W * H);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (charAt(x, y) !== '#') continue;
        const bx = Math.floor(x / 7);
        const by = Math.floor(y / 6);
        const d = dist[y * W + x];
        const extra = [0, 0.45, 0.9, 1.5][Math.floor(hash(bx, by, 70) * 4)];
        const h = d <= 1 ? 1.15 : 1.15 + extra * Math.min(1, (d - 1) / 2);
        heightAt[y * W + x] = h;
        const base = new T.Color(BUILDING_COLORS[Math.floor(hash(bx, by, 71) * BUILDING_COLORS.length)]);
        base.multiplyScalar(0.92 + hash(x, y, 72) * 0.12);
        buildings.push({ x: x + 0.5, y: h / 2, z: y + 0.5, w: 1, h, d: 1, color: base.getHex() });
      }
    }
    const side = new T.MeshLambertMaterial({ map: facadeTexture(T) });
    const top = new T.MeshLambertMaterial({ map: roofTexture(T) });
    const bMesh = instanced(T, new T.BoxGeometry(1, 1, 1), [side, side, top, top, side, side], buildings);
    if (bMesh) scene.add(bMesh);

    // Cobertura que bloqueia: caixas, barris e contêineres (enchem ~90% do tile).
    const crates = [];
    const barrels = [];
    const containers = [];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const ch = charAt(x, y);
        if (ch === 'x') {
          const tint = new T.Color(0xffffff).multiplyScalar(0.85 + hash(x, y, 80) * 0.2).getHex();
          crates.push({ x: x + 0.5, y: 0.43, z: y + 0.5, w: 0.92, h: 0.86, d: 0.92, ry: (hash(x, y, 81) - 0.5) * 0.12, color: tint });
          if (hash(x, y, 82) < 0.3) {
            crates.push({ x: x + 0.5, y: 1.13, z: y + 0.5, w: 0.62, h: 0.54, d: 0.62, ry: hash(x, y, 83) * 1.2, color: tint });
          }
        } else if (ch === 'o') {
          barrels.push({ x: x + 0.5, y: 0.48, z: y + 0.5, w: 0.84, h: 0.96, d: 0.84, color: BARREL_COLORS[Math.floor(hash(x, y, 84) * BARREL_COLORS.length)] });
        } else if (ch === 'n') {
          // Contêineres vizinhos formam um só (mesma cor).
          let ax = x;
          let ay = y;
          while (charAt(ax - 1, ay) === 'n') ax--;
          while (charAt(ax, ay - 1) === 'n') ay--;
          containers.push({ x: x + 0.5, y: 0.66, z: y + 0.5, w: 1, h: 1.32, d: 1, color: CONTAINER_COLORS[Math.floor(hash(ax, ay, 85) * CONTAINER_COLORS.length)] });
        }
      }
    }
    const crateMesh = instanced(T, new T.BoxGeometry(1, 1, 1), new T.MeshLambertMaterial({ map: crateTexture(T) }), crates);
    if (crateMesh) scene.add(crateMesh);
    const barrelSide = new T.MeshLambertMaterial({ map: barrelTexture(T) });
    const barrelLid = new T.MeshLambertMaterial({ color: 0x9a9a9a });
    const barrelMesh = instanced(T, new T.CylinderGeometry(0.5, 0.5, 1, 14), [barrelSide, barrelLid, barrelLid], barrels);
    if (barrelMesh) scene.add(barrelMesh);
    const contSide = new T.MeshLambertMaterial({ map: ribTexture(T, true, '#e8e8e8') });
    const contTop = new T.MeshLambertMaterial({ map: ribTexture(T, false, '#d0d0d0') });
    const contMesh = instanced(T, new T.BoxGeometry(1, 1, 1), [contSide, contSide, contTop, contTop, contSide, contSide], containers);
    if (contMesh) scene.add(contMesh);

    // Telhados: ar-condicionado com ventoinha, exaustores, placas solares,
    // caixas d'água e antenas com luz piscando.
    const roofBoxes = [];
    const roofCyl = [];
    const fans = [];
    const beacons = [];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const d = dist[y * W + x];
        if (charAt(x, y) !== '#' || d < 2) continue;
        const h = heightAt[y * W + x];
        const r = hash(x, y, 90);
        const cx = x + 0.5;
        const cz = y + 0.5;
        if (r < 0.05) {
          roofBoxes.push({ x: cx, y: h + 0.17, z: cz, w: 0.66, h: 0.34, d: 0.62, color: 0xc9ccd0 });
          fans.push({ x: cx, y: h + 0.36, z: cz, a: hash(x, y, 91) * 6, s: 6 + hash(x, y, 92) * 6 });
        } else if (r < 0.1) {
          roofCyl.push({ x: cx, y: h + 0.18, z: cz, w: 0.22, h: 0.36, d: 0.22, color: 0x9aa0a6 });
          roofCyl.push({ x: cx, y: h + 0.39, z: cz, w: 0.34, h: 0.06, d: 0.34, color: 0x7d8288 });
          anim.vents.push({ x: cx, y: h + 0.45, z: cz });
        } else if (r < 0.14) {
          roofBoxes.push({ x: cx, y: h + 0.25, z: cz, w: 0.86, h: 0.04, d: 0.62, rx: -0.4, color: 0x2a3d5c });
          roofBoxes.push({ x: cx, y: h + 0.1, z: cz + 0.1, w: 0.06, h: 0.2, d: 0.06, color: 0x666666 });
        } else if (r < 0.165 && d >= 3) {
          roofCyl.push({ x: cx, y: h + 0.5, z: cz, w: 0.9, h: 0.8, d: 0.9, color: 0x8c6d4f });
          roofCyl.push({ x: cx, y: h + 0.95, z: cz, w: 0.95, h: 0.1, d: 0.95, color: 0x6b5139 });
        } else if (r < 0.178 && d >= 3) {
          roofCyl.push({ x: cx, y: h + 0.75, z: cz, w: 0.06, h: 1.5, d: 0.06, color: 0x55595e });
          beacons.push({ x: cx, y: h + 1.55, z: cz, p: hash(x, y, 93) * 3 });
        }
      }
    }

    // Exterior: cais (laje), água, guindastes e navio ao norte, pátio de
    // contêineres a oeste, boias ao sul/leste (baixas: não escondem nada).
    const yard = [];
    // Tampos um pouco abaixo do chão (y = 0) para não brigar no z-buffer.
    yard.push({ x: W / 2, y: -0.47, z: H / 2, w: W + 0.6, h: 0.9, d: H + 0.6, color: 0x4a5058 });
    yard.push({ x: W / 2, y: -0.5, z: -4, w: W + 0.6, h: 0.9, d: 8, color: 0x5a5f66 }); // cais norte
    yard.push({ x: -4, y: -0.5, z: H / 2 - 4, w: 8, h: 0.9, d: H + 8, color: 0x5a5f66 }); // cais oeste
    for (let i = 0; i < W; i += 3) yard.push({ x: i + 1, y: 0.06, z: -7.75, w: 0.3, h: 0.12, d: 0.3, color: 0xd9a21b }); // cabeços
    crane(yard, 12, -3.5);
    crane(yard, 34, -3.5);
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 3; j++) {
        const n = 1 + Math.floor(hash(i, j, 50) * 3);
        for (let k = 0; k < n; k++) {
          yard.push({
            x: -2 - j * 2.2, y: 0.62 + k * 1.25, z: 2 + i * 2.8,
            w: 1.9, h: 1.22, d: 2.5, color: CONTAINER_COLORS[Math.floor(hash(i + k * 3, j, 51) * CONTAINER_COLORS.length)],
          });
        }
      }
    }
    const yardMesh = instanced(T, new T.BoxGeometry(1, 1, 1), new T.MeshLambertMaterial(), yard.concat(roofBoxes));
    if (yardMesh) scene.add(yardMesh);
    const cylMesh = instanced(T, new T.CylinderGeometry(0.5, 0.5, 1, 12), new T.MeshLambertMaterial(), roofCyl);
    if (cylMesh) scene.add(cylMesh);

    const shipBoxes = [];
    ship(shipBoxes, 6, -12.6, 34);
    const shipMesh = instanced(T, new T.BoxGeometry(1, 1, 1), new T.MeshLambertMaterial(), shipBoxes);
    scene.add(shipMesh);
    anim.ship = shipMesh;

    // Contêiner pendurado no guindaste (balança).
    const hook = new T.Group();
    const cable = new T.Mesh(new T.BoxGeometry(0.04, 3.6, 0.04), new T.MeshLambertMaterial({ color: 0x222222 }));
    cable.position.y = -1.8;
    const box = new T.Mesh(new T.BoxGeometry(2.4, 1.2, 1), new T.MeshLambertMaterial({ color: 0x2e86c1 }));
    box.position.y = -4.2;
    hook.add(cable, box);
    hook.position.set(34, 7.35, -9);
    scene.add(hook);
    anim.hook = hook;

    const buoys = [];
    for (const [bx, bz] of [[W + 4, 6], [W + 6, 20], [20, H + 4], [36, H + 6], [W + 3, H + 3]]) {
      buoys.push({ x: bx, y: -0.45, z: bz, w: 0.6, h: 0.9, d: 0.6, color: 0xd0402c, bx, bz });
    }
    const buoyMesh = instanced(T, new T.CylinderGeometry(0.5, 0.5, 1, 10), new T.MeshLambertMaterial(), buoys);
    scene.add(buoyMesh);
    anim.buoys = { mesh: buoyMesh, list: buoys };

    const waterTex = waterTexture(T);
    waterTex.repeat.set(30, 30);
    const water = new T.Mesh(new T.PlaneGeometry(240, 240), new T.MeshLambertMaterial({ map: waterTex, color: 0x6aa6bd }));
    water.rotation.x = -Math.PI / 2;
    water.position.set(W / 2, -0.75, H / 2);
    scene.add(water);
    anim.water = waterTex;

    // Ventoinhas (giram), luminárias e antenas (brilho aditivo, sem luzes reais).
    if (fans.length) {
      anim.fans = new T.InstancedMesh(new T.BoxGeometry(0.46, 0.03, 0.08), new T.MeshLambertMaterial({ color: 0x3b3f44 }), fans.length * 2);
      anim.fanList = fans;
      // Matrizes mudam todo frame: o volume calculado no 1º render ficaria velho.
      anim.fans.frustumCulled = false;
      scene.add(anim.fans);
    }
    const lampMesh = instanced(T, new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ color: 0xffe2a8 }),
      lamps.map((l) => ({ x: l.lx, y: 0.92, z: l.lz, w: 0.26, h: 0.1, d: 0.14 })));
    if (lampMesh) scene.add(lampMesh);
    const glowTex = softDot(T, 0.25);
    const points = (list, color, size) => {
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(list.flatMap((p) => [p.x, p.y, p.z]), 3));
      geo.setAttribute('color', new T.Float32BufferAttribute(list.flatMap(() => [1, 1, 1]), 3));
      const mat = new T.PointsMaterial({
        size: size * pr, sizeAttenuation: false, map: glowTex, color, vertexColors: true,
        transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      });
      const pts = new T.Points(geo, mat);
      pts.frustumCulled = false;
      scene.add(pts);
      return pts;
    };
    if (lamps.length) {
      anim.glow = points(lamps.map((l) => ({ x: l.lx, y: 0.95, z: l.lz })), 0xffb766, 64);
      anim.lamps = lamps;
    }
    if (beacons.length) {
      anim.beacons = points(beacons, 0xff3020, 26);
      anim.beaconList = beacons;
    }

    // Vapor saindo de alguns exaustores.
    const puffMat = new T.SpriteMaterial({ map: softDot(T, 0.5), color: 0xdfe6ee, transparent: true, depthWrite: false, opacity: 0 });
    anim.vents = anim.vents.filter((_, i) => i % 3 === 0).slice(0, 8);
    for (let i = 0; i < anim.vents.length * 3; i++) {
      const sp = new T.Sprite(puffMat.clone());
      sp.visible = false;
      sp.userData = { life: 0, vent: anim.vents[i % anim.vents.length], delay: i * 0.7 };
      scene.add(sp);
      anim.puffs.push(sp);
    }

    // Gaivotas circulando bem acima do mapa.
    const wingGeo = new T.BoxGeometry(0.42, 0.02, 0.14);
    wingGeo.translate(0.21, 0, 0);
    const birdMat = new T.MeshLambertMaterial({ color: 0xf2f2f2 });
    for (let i = 0; i < 5; i++) {
      const g = new T.Group();
      const body = new T.Mesh(new T.BoxGeometry(0.1, 0.08, 0.32), birdMat);
      const l = new T.Mesh(wingGeo, birdMat);
      const r = new T.Mesh(wingGeo, birdMat);
      r.rotation.y = Math.PI;
      g.add(body, l, r);
      g.userData = {
        cx: 8 + hash(i, 1, 30) * (W - 16), cz: 4 + hash(i, 2, 30) * (H - 8),
        rad: 5 + hash(i, 3, 30) * 7, h: 4.5 + hash(i, 4, 30) * 2, sp: (0.25 + hash(i, 5, 30) * 0.2) * (i % 2 ? 1 : -1),
        a: hash(i, 6, 30) * 6.28, l, r,
      };
      scene.add(g);
      anim.birds.push(g);
    }

    // Portais: anel, disco girando, coluna de luz e faíscas subindo.
    const portalEnds = [];
    for (const pair of world.portals || []) for (const p of pair) portalEnds.push({ x: p.x + 0.5, z: p.y + 0.5 });
    anim.portals = portalEnds.map((p) => {
      const g = new T.Group();
      g.position.set(p.x, 0, p.z);
      const add = { transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide };
      const ring = new T.Mesh(new T.RingGeometry(0.36, 0.48, 32).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0xc9a2ff, ...add }));
      ring.position.y = 0.06;
      const disc = new T.Mesh(new T.CircleGeometry(0.4, 32).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: swirlTexture(T), color: 0x9a6bff, ...add }));
      disc.position.y = 0.05;
      const col = new T.Mesh(new T.CylinderGeometry(0.42, 0.46, 1.8, 24, 1, true), new T.MeshBasicMaterial({ map: columnTexture(T), color: 0xa77dff, ...add, opacity: 0.55 }));
      col.position.y = 0.9;
      g.add(ring, disc, col);
      scene.add(g);
      return { g, ring, disc, col, flash: 0 };
    });
    if (portalEnds.length) {
      const sparks = [];
      for (let i = 0; i < portalEnds.length * 14; i++) {
        const p = portalEnds[i % portalEnds.length];
        sparks.push({ x: p.x, y: hash(i, 1, 44) * 1.8, z: p.z, a: hash(i, 2, 44) * 6.28, r: 0.15 + hash(i, 3, 44) * 0.28, home: p });
      }
      anim.sparkList = sparks;
      anim.sparks = points(sparks, 0xd8c0ff, 7);
    }

    // Poeira no ar (pontinhos à deriva).
    const N = 260;
    const dust = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      dust[i * 3] = hash(i, 1, 20) * W;
      dust[i * 3 + 1] = 0.3 + hash(i, 2, 20) * 2.2;
      dust[i * 3 + 2] = hash(i, 3, 20) * H;
    }
    const dustGeo = new T.BufferGeometry();
    dustGeo.setAttribute('position', new T.BufferAttribute(dust, 3));
    const dustPts = new T.Points(dustGeo, new T.PointsMaterial({
      size: 3 * pr, sizeAttenuation: false, map: glowTex, color: 0xfff4dc, transparent: true,
      opacity: 0.35, depthWrite: false, blending: T.AdditiveBlending,
    }));
    dustPts.frustumCulled = false;
    scene.add(dustPts);
    anim.dust = dustPts;

    const m4 = new T.Matrix4();
    const q = new T.Quaternion();
    const e = new T.Euler();
    const v = new T.Vector3();
    const one = new T.Vector3(1, 1, 1);
    const buoyScale = new T.Vector3(0.6, 0.9, 0.6);

    function update(dt, t) {
      for (const p of anim.portals || []) {
        p.flash = Math.max(0, p.flash - dt * 2.2);
        p.disc.rotation.y = -t * 2.4;
        const pulse = 0.85 + 0.15 * Math.sin(t * 4);
        p.ring.scale.setScalar(pulse + p.flash * 0.6);
        p.col.scale.set(1 + p.flash * 0.5, 1 + p.flash * 0.6, 1 + p.flash * 0.5);
        p.col.material.opacity = 0.4 + 0.15 * Math.sin(t * 3) + p.flash * 0.5;
      }
      if (anim.sparks) {
        const sp = anim.sparks.geometry.attributes.position;
        anim.sparkList.forEach((k, i) => {
          k.y = (k.y + dt * (0.5 + (i % 5) * 0.12)) % 1.9;
          const ang = k.a + t * 1.5;
          sp.setXYZ(i, k.home.x + Math.cos(ang) * k.r, k.y, k.home.z + Math.sin(ang) * k.r);
        });
        sp.needsUpdate = true;
      }
      anim.water.offset.set((t * 0.012) % 1, (t * 0.02) % 1);
      if (anim.fans) {
        anim.fanList.forEach((f, i) => {
          f.a += f.s * dt;
          for (let k = 0; k < 2; k++) {
            e.set(0, f.a + k * Math.PI / 2, 0);
            q.setFromEuler(e);
            m4.compose(v.set(f.x, f.y, f.z), q, one);
            anim.fans.setMatrixAt(i * 2 + k, m4);
          }
        });
        anim.fans.instanceMatrix.needsUpdate = true;
      }
      if (anim.glow) {
        const c = anim.glow.geometry.attributes.color;
        anim.lamps.forEach((l, i) => {
          let k = 0.85 + 0.15 * Math.sin(t * 2 + i);
          if (l.flicker && Math.sin(t * 13 + i * 7) * Math.sin(t * 3.1 + i) > 0.55) k = 0.15;
          c.setXYZ(i, k, k, k);
        });
        c.needsUpdate = true;
      }
      if (anim.beacons) {
        const c = anim.beacons.geometry.attributes.color;
        anim.beaconList.forEach((b, i) => {
          const k = (t + b.p) % 1.6 < 0.5 ? 1 : 0.08;
          c.setXYZ(i, k, k, k);
        });
        c.needsUpdate = true;
      }
      for (const sp of anim.puffs) {
        const u = sp.userData;
        if (u.delay > 0) { u.delay -= dt; continue; }
        if (u.life <= 0) { u.life = 2.2; sp.visible = true; }
        u.life -= dt;
        const k = 1 - u.life / 2.2;
        sp.position.set(u.vent.x + k * 0.5, u.vent.y + k * 1.1, u.vent.z - k * 0.3);
        sp.scale.setScalar(0.25 + k * 0.8);
        sp.material.opacity = 0.4 * Math.sin(Math.PI * Math.min(1, k));
        if (u.life <= 0) { sp.visible = false; u.delay = 0.4 + (sp.id % 5) * 0.3; }
      }
      for (const b of anim.birds) {
        const u = b.userData;
        u.a += u.sp * dt;
        b.position.set(u.cx + Math.cos(u.a) * u.rad, u.h + Math.sin(t * 0.7 + u.cz) * 0.3, u.cz + Math.sin(u.a) * u.rad);
        b.rotation.y = -u.a + (u.sp > 0 ? 0 : Math.PI);
        const flap = Math.sin(t * 9 + u.cx) * 0.55;
        u.l.rotation.z = flap;
        u.r.rotation.z = -flap;
      }
      const dp = anim.dust.geometry.attributes.position;
      for (let i = 0; i < N; i++) {
        let x = dp.getX(i) + Math.sin(t * 0.3 + i) * 0.004 + 0.003;
        let z = dp.getZ(i) + Math.cos(t * 0.25 + i * 1.7) * 0.004 + 0.0015;
        if (x > W) x -= W;
        if (z > H) z -= H;
        dp.setXYZ(i, x, dp.getY(i) + Math.sin(t * 0.5 + i * 0.37) * 0.0015, z);
      }
      dp.needsUpdate = true;
      anim.hook.rotation.x = Math.sin(t * 0.6) * 0.05;
      anim.hook.rotation.z = Math.sin(t * 0.45 + 1) * 0.04;
      anim.ship.position.y = Math.sin(t * 0.5) * 0.06;
      anim.buoys.list.forEach((b, i) => {
        m4.compose(v.set(b.bx, -0.45 + Math.sin(t * 1.3 + i) * 0.08, b.bz),
          q.setFromEuler(e.set(Math.sin(t + i) * 0.12, 0, Math.cos(t * 0.8 + i) * 0.12)), buoyScale);
        anim.buoys.mesh.setMatrixAt(i, m4);
      });
      anim.buoys.mesh.instanceMatrix.needsUpdate = true;
    }

    /** Clarão num portal (alguém passou): o mais perto de (x, y). */
    function portalFlash(x, y) {
      let best = null;
      let bestD = 1.5;
      for (const p of anim.portals || []) {
        const d = Math.hypot(p.g.position.x - x, p.g.position.z - y);
        if (d < bestD) { bestD = d; best = p; }
      }
      if (best) best.flash = 1;
    }

    return { update, portalFlash };
  }

  return Object.freeze({ build, hash });
})();
