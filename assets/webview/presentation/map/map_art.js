// ════════════════════════════════════════════════════════════════════
// Arte dos mapas. Script clássico carregado depois do three.min.js e antes
// do jogo; expõe o global `MapArt`.
//
// Cada mapa tem o seu tema (`THEMES`, escolhido por `world.map.id`):
//   porto     — porto industrial: cais, guindastes, navio, gaivotas.
//   canal     — bairro antigo de canal: tijolo, paralelepípedo, pontes,
//               barcos estreitos, árvores, patos.
//   refinaria — refinaria no deserto: tanques, torres, tubulações, tocha
//               de gás, fumaça e luz de fim de tarde.
//   selva     — clareiras na mata: muros de pedra com musgo, canteiros com
//               árvores, rio e lagos, pontes de tábuas, troncos caídos e
//               chuva a partida inteira (pingos, respingos, anéis na água
//               e nas poças).
// Mapas sem tema (Estande de Treino) usam o do Porto.
//
// Só visual: tudo que bloqueia (prédios, caixas, barris, contêineres) vem
// da grade do mapa (`world.rows`, domain/maps.js), que continua sendo a única fonte de
// colisão, tiro e visão. Enfeites 3D ficam em cima de tiles sólidos, nos
// telhados ou fora do mapa; no chão andável só há pintura na textura (fica
// embaixo da névoa de guerra). A pintura do chão segue o som do passo:
// '=' parece metal, '~' terra/grama/areia, '.' e ',' piso duro.
//
// Câmera: olha de sudeste (+x, +z) para noroeste. Coisas altas ficam ao
// norte/oeste do mapa para não esconder agentes; ao sul/leste, só coisa baixa.
//
// MapArt.build(THREE, scene, world, { isSolidTile, pixelRatio }) →
//   { update(dt, t, focus), portalFlash(x, y), ambience } — `focus` (x, z)
//   é para onde a câmera olha: a chuva cai em volta dele. — `ambience` traz céu e
//   luz do tema (a cena aplica nas luzes da cena).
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

  const pick = (list, r) => list[Math.floor(r * list.length) % list.length];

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

  const rgb = (p, v) => `rgb(${(p[0] + v) | 0},${(p[1] + v) | 0},${(p[2] + v) | 0})`;

  // ── Chão ────────────────────────────────────────────────────────────
  function speckle(ctx, px, py, x, y, n, dark, light, size) {
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = hash(x, y, 100 + i) < 0.5 ? dark : light;
      ctx.fillRect(px + hash(x, y, 200 + i) * PX, py + hash(x, y, 300 + i) * PX, size, size);
    }
  }

  function blot(ctx, cx, cy, r, color) {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }

  /**
   * Pintores de piso: cada um recebe a cor de base `p` ([r, g, b]) e
   * opções, e devolve (ctx, px, py, x, y) que pinta um tile.
   */
  const PAINT = {
    concrete: (p, o = {}) => (ctx, px, py, x, y) => { // placas 2×2
      ctx.fillStyle = rgb(p, (hash(x, y, 1) - 0.5) * 10);
      ctx.fillRect(px, py, PX, PX);
      speckle(ctx, px, py, x, y, 7, 'rgba(0,0,0,0.12)', 'rgba(255,255,255,0.07)', 2);
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      if (x % 2 === 0) ctx.fillRect(px, py, 1, PX);
      if (y % 2 === 0) ctx.fillRect(px, py, PX, 1);
      if (hash(x, y, 2) < (o.stainRate || 0.07)) {
        blot(ctx, px + hash(x, y, 14) * PX, py + hash(x, y, 15) * PX, PX * (0.35 + hash(x, y, 16) * 0.3), o.stain || 'rgba(50,38,25,0.18)');
      }
    },
    cobble: (p) => (ctx, px, py, x, y) => { // paralelepípedo em fiadas desencontradas
      ctx.fillStyle = rgb(p, -40);
      ctx.fillRect(px, py, PX, PX);
      for (let j = 0; j < 4; j++) {
        const off = (y * 4 + j) % 2 ? 4 : 0;
        for (let i = -1; i < 4; i++) {
          const x0 = Math.max(px, px + i * 8 + off + 1);
          const x1 = Math.min(px + PX, px + i * 8 + off + 7);
          if (x1 <= x0) continue;
          const sy = py + j * 8 + 1;
          ctx.fillStyle = rgb(p, (hash(x * 4 + i, y * 4 + j, 12) - 0.5) * 28);
          ctx.fillRect(x0, sy, x1 - x0, 6);
          ctx.fillStyle = 'rgba(255,255,255,0.12)';
          ctx.fillRect(x0, sy, x1 - x0, 1);
          ctx.fillStyle = 'rgba(0,0,0,0.18)';
          ctx.fillRect(x0, sy + 5, x1 - x0, 1);
        }
      }
      if (hash(x, y, 13) < 0.12) blot(ctx, px + hash(x, y, 14) * PX, py + hash(x, y, 15) * PX, PX * 0.4, 'rgba(70,115,55,0.3)'); // musgo
    },
    asphalt: (p, o = {}) => (ctx, px, py, x, y) => { // rachaduras e poças
      ctx.fillStyle = rgb(p, (hash(x, y, 1) - 0.5) * 8);
      ctx.fillRect(px, py, PX, PX);
      speckle(ctx, px, py, x, y, 14, 'rgba(0,0,0,0.18)', 'rgba(255,255,255,0.08)', 1.5);
      if (hash(x, y, 3) < (o.crack || 0.08)) {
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
      if (hash(x, y, 7) < (o.puddle || 0.03)) {
        ctx.fillStyle = o.puddleColor || 'rgba(28,48,66,0.6)';
        ctx.beginPath();
        ctx.ellipse(px + PX / 2, py + PX / 2, PX * 0.42, PX * 0.26, hash(x, y, 8) * 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = o.puddleShine || 'rgba(170,205,230,0.3)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(px + PX / 2 - 3, py + PX / 2 - 2, PX * 0.22, PX * 0.1, hash(x, y, 8) * 3, Math.PI, Math.PI * 1.7);
        ctx.stroke();
      }
    },
    plate: (p, o = {}) => (ctx, px, py, x, y) => { // chapa de aço xadrez com rebites
      ctx.fillStyle = rgb(p, (hash(x, y, 1) - 0.5) * 8);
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
      if (hash(x, y, 9) < (o.rust || 0.12)) {
        blot(ctx, px + hash(x, y, 10) * PX, py + hash(x, y, 11) * PX, PX * 0.5, o.rustColor || 'rgba(125,62,24,0.32)');
      }
    },
    dirt: (p) => (ctx, px, py, x, y) => { // terra batida com cascalho
      ctx.fillStyle = rgb(p, (hash(x, y, 1) - 0.5) * 12);
      ctx.fillRect(px, py, PX, PX);
      speckle(ctx, px, py, x, y, 16, 'rgba(40,28,16,0.35)', 'rgba(210,190,160,0.25)', 2.2);
    },
    grass: (p) => (ctx, px, py, x, y) => { // margem: terra com tufos de grama
      ctx.fillStyle = rgb(p, (hash(x, y, 1) - 0.5) * 12);
      ctx.fillRect(px, py, PX, PX);
      speckle(ctx, px, py, x, y, 10, 'rgba(40,30,16,0.3)', 'rgba(200,190,150,0.2)', 2);
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 12; i++) {
        const gx = px + hash(x, y, 400 + i) * PX;
        const gy = py + 3 + hash(x, y, 420 + i) * (PX - 3);
        ctx.strokeStyle = hash(x, y, 440 + i) < 0.5 ? 'rgba(96,140,58,0.85)' : 'rgba(128,168,74,0.8)';
        ctx.beginPath();
        ctx.moveTo(gx, gy);
        ctx.lineTo(gx - 1.5, gy - 4);
        ctx.moveTo(gx, gy);
        ctx.lineTo(gx + 1.5, gy - 3.5);
        ctx.stroke();
      }
    },
    mud: (p) => (ctx, px, py, x, y) => { // terra batida molhada com pedrinhas
      ctx.fillStyle = rgb(p, (hash(x, y, 1) - 0.5) * 14);
      ctx.fillRect(px, py, PX, PX);
      speckle(ctx, px, py, x, y, 14, 'rgba(40,26,14,0.4)', 'rgba(205,175,135,0.2)', 2);
      if (hash(x, y, 17) < 0.35) blot(ctx, px + hash(x, y, 18) * PX, py + hash(x, y, 19) * PX, PX * 0.45, 'rgba(30,20,12,0.3)');
      for (let i = 0; i < 3; i++) {
        if (hash(x, y, 60 + i) > 0.55) continue;
        ctx.fillStyle = hash(x, y, 63 + i) < 0.5 ? 'rgba(120,118,108,0.85)' : 'rgba(150,146,134,0.8)';
        ctx.beginPath();
        ctx.ellipse(px + hash(x, y, 66 + i) * PX, py + hash(x, y, 69 + i) * PX, 1.6 + hash(x, y, 72 + i) * 1.6, 1.2 + hash(x, y, 75 + i), hash(x, y, 78 + i) * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    jungle: (p) => (ctx, px, py, x, y) => { // mato fechado: capim, folhas caídas
      ctx.fillStyle = rgb(p, (hash(x, y, 1) - 0.5) * 16);
      ctx.fillRect(px, py, PX, PX);
      speckle(ctx, px, py, x, y, 8, 'rgba(18,36,10,0.4)', 'rgba(150,190,100,0.16)', 2);
      ctx.lineWidth = 1.4;
      const blades = ['rgba(70,120,48,0.9)', 'rgba(96,150,62,0.85)', 'rgba(44,88,34,0.9)'];
      for (let i = 0; i < 18; i++) {
        const gx = px + hash(x, y, 400 + i) * PX;
        const gy = py + 4 + hash(x, y, 420 + i) * (PX - 4);
        ctx.strokeStyle = blades[Math.floor(hash(x, y, 440 + i) * 3)];
        ctx.beginPath();
        ctx.moveTo(gx, gy);
        ctx.lineTo(gx - 1.6, gy - 4 - hash(x, y, 460 + i) * 2);
        ctx.moveTo(gx, gy);
        ctx.lineTo(gx + 1.4, gy - 3.6);
        ctx.stroke();
      }
      if (hash(x, y, 30) < 0.14) {
        ctx.fillStyle = 'rgba(150,112,48,0.75)'; // folha seca
        ctx.beginPath();
        ctx.ellipse(px + hash(x, y, 31) * PX, py + hash(x, y, 32) * PX, 3.2, 1.6, hash(x, y, 33) * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    planks: (p) => (ctx, px, py, x, y, world) => { // tábuas de ponte, atravessadas ao passo
      let across = 0;
      let along = 0;
      if (world) {
        const k = (ox, oy) => { const r = world.rows[y + oy]; return r && r[x + ox] === 'k'; };
        for (let i = 1; i < 6 && k(i, 0); i++) across++;
        for (let i = 1; i < 6 && k(-i, 0); i++) across++;
        for (let i = 1; i < 6 && k(0, i); i++) along++;
        for (let i = 1; i < 6 && k(0, -i); i++) along++;
      }
      const vertical = across > along; // passarela leste-oeste: tábuas em pé
      ctx.fillStyle = rgb(p, -30);
      ctx.fillRect(px, py, PX, PX);
      for (let i = 0; i < 4; i++) {
        const v = (hash(x * 4 + i, y, 50) - 0.5) * 26;
        ctx.fillStyle = rgb(p, v);
        if (vertical) ctx.fillRect(px + i * 8 + 0.5, py, 7, PX);
        else ctx.fillRect(px, py + i * 8 + 0.5, PX, 7);
        ctx.fillStyle = 'rgba(40,24,10,0.55)'; // prego
        if (vertical) { ctx.fillRect(px + i * 8 + 3, py + 3, 1.5, 1.5); ctx.fillRect(px + i * 8 + 3, py + PX - 5, 1.5, 1.5); }
        else { ctx.fillRect(px + 3, py + i * 8 + 3, 1.5, 1.5); ctx.fillRect(px + PX - 5, py + i * 8 + 3, 1.5, 1.5); }
      }
      speckle(ctx, px, py, x, y, 10, 'rgba(30,18,8,0.3)', 'rgba(255,230,190,0.12)', 1.5);
      if (hash(x, y, 51) < 0.3) blot(ctx, px + hash(x, y, 52) * PX, py + hash(x, y, 53) * PX, PX * 0.35, 'rgba(60,100,40,0.35)'); // limo
    },
    riverbed: (p, o = {}) => (ctx, px, py, x, y) => { // leito sob a água: lodo e seixos
      ctx.fillStyle = rgb(p, (hash(x, y, 1) - 0.5) * 12);
      ctx.fillRect(px, py, PX, PX);
      speckle(ctx, px, py, x, y, o.stones || 10, 'rgba(0,0,0,0.25)', 'rgba(200,190,160,0.25)', 2.4);
      if (hash(x, y, 2) < 0.4) blot(ctx, px + hash(x, y, 3) * PX, py + hash(x, y, 4) * PX, PX * 0.5, o.weed || 'rgba(50,90,40,0.35)');
    },
    sand: (p) => (ctx, px, py, x, y) => { // areia com ondulações e pedrinhas
      ctx.fillStyle = rgb(p, (hash(x, y, 1) - 0.5) * 10);
      ctx.fillRect(px, py, PX, PX);
      speckle(ctx, px, py, x, y, 18, 'rgba(110,72,36,0.25)', 'rgba(255,236,200,0.25)', 1.6);
      ctx.strokeStyle = 'rgba(120,84,44,0.28)';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 2; i++) {
        const ry = py + 8 + i * 14 + hash(x, y, 30 + i) * 4;
        ctx.beginPath();
        ctx.moveTo(px, ry);
        ctx.quadraticCurveTo(px + PX / 2, ry - 4, px + PX, ry);
        ctx.stroke();
      }
      if (hash(x, y, 33) < 0.2) {
        ctx.fillStyle = 'rgba(90,70,50,0.6)';
        ctx.fillRect(px + hash(x, y, 34) * PX, py + hash(x, y, 35) * PX, 3, 2);
      }
    },
  };

  /** Chão de base de um tile (sites, spawns e portais herdam um piso). */
  function floorKind(c, theme) {
    if (theme && theme.kind) return theme.kind(c);
    if (c === 'A' || c === 'T') return ',';
    if (c === 'B') return '=';
    return '.,=~'.includes(c) ? c : '.';
  }

  /** Poças do tema (chuva): posição, tamanho e giro fixos por tile. */
  function puddlesOf(world, solidAt, theme) {
    const out = [];
    const o = theme.puddles;
    if (!o) return out;
    for (let y = 0; y < world.height; y++) {
      for (let x = 0; x < world.width; x++) {
        if (solidAt(x, y) || !o.on.includes(floorKind(world.rows[y][x], theme))) continue;
        if (hash(x, y, 121) >= o.rate) continue;
        out.push({
          x: x + 0.3 + hash(x, y, 122) * 0.4, z: y + 0.3 + hash(x, y, 123) * 0.4,
          rx: 0.24 + hash(x, y, 124) * 0.22, rz: 0.15 + hash(x, y, 125) * 0.12, a: hash(x, y, 126) * Math.PI,
        });
      }
    }
    return out;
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

  function arrow(ctx, tx, ty, angle, label, color) {
    ctx.save();
    ctx.translate(tx * PX, ty * PX);
    ctx.fillStyle = color;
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

  function paintFloor(T, world, solidAt, lamps, theme) {
    const W = world.width;
    const H = world.height;
    const c = canvas(W * PX, H * PX);
    const ctx = c.getContext('2d');
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (solidAt(x, y)) {
          // Selva: o miolo dos muros é canteiro (aparece entre as árvores).
          if (theme.solidPaint) theme.solidPaint(ctx, x * PX, y * PX, x, y, world);
          else {
            ctx.fillStyle = theme.solidFloor;
            ctx.fillRect(x * PX, y * PX, PX, PX);
          }
          continue;
        }
        theme.floor[floorKind(world.rows[y][x], theme)](ctx, x * PX, y * PX, x, y, world);
      }
    }
    // Poças d'água (chuva): lâmina escura com reflexo do céu.
    for (const p of puddlesOf(world, solidAt, theme)) {
      ctx.save();
      ctx.translate(p.x * PX, p.z * PX);
      ctx.rotate(p.a);
      ctx.fillStyle = 'rgba(24,20,14,0.28)'; // borda molhada
      ctx.beginPath();
      ctx.ellipse(0, 0, p.rx * PX * 1.25, p.rz * PX * 1.3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = theme.puddles.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.rx * PX, p.rz * PX, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = theme.puddles.shine;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(-2, -1, p.rx * PX * 0.6, p.rz * PX * 0.45, 0, Math.PI, Math.PI * 1.7);
      ctx.stroke();
      ctx.restore();
    }
    // Marcações: vagas na garagem, piso quadriculado no spawn da defesa.
    for (let y = 0; y < H && theme.spawnMarks !== false; y++) {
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
      ctx.fillStyle = theme.siteLetter;
      ctx.fillText(site, cx * PX, cy * PX);
    }
    // Placas no chão apontando para os sites.
    for (const [x, y, a, label] of (world.map && world.map.arrows) || []) {
      if (!solidAt(Math.floor(x), Math.floor(y))) arrow(ctx, x, y, a, label, theme.arrow);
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
    for (const l of lamps) blot(ctx, l.fx * PX, l.fy * PX, PX * 2.4, theme.lampPool);
    ctx.globalCompositeOperation = 'source-over';

    const t = texture(T, c, false);
    t.anisotropy = 4;
    return t;
  }

  // ── Texturas dos volumes (em tons claros: a cor vem da instância) ──
  // Todas são criadas de novo a cada build: a cena descarta as do mapa
  // anterior ao trocar de mapa.
  const TEX = {
    panels(T) { // Porto: painéis pré-moldados
      const c = canvas(64, 64);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#d9d9d9';
      ctx.fillRect(0, 0, 64, 64);
      ctx.fillStyle = 'rgba(0,0,0,0.09)';
      for (let y = 6; y < 64; y += 8) ctx.fillRect(0, y, 64, 2);
      grime(ctx, 'rgba(40,30,20,0.35)');
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(0, 0, 64, 3);
      return texture(T, c, false);
    },
    brick(T) { // Canal: tijolo com uma janela por tile
      const c = canvas(64, 64);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#ececec';
      ctx.fillRect(0, 0, 64, 64);
      for (let row = 0; row < 11; row++) {
        const off = row % 2 ? 6 : 0;
        for (let i = -1; i < 6; i++) {
          const v = 190 + Math.floor(hash(i, row, 5) * 40);
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.fillRect(i * 12 + off + 1, row * 6 + 1, 10, 4);
        }
      }
      ctx.fillStyle = '#26303a'; // janela
      ctx.fillRect(22, 12, 20, 24);
      ctx.strokeStyle = '#f6f6f6';
      ctx.lineWidth = 2;
      ctx.strokeRect(22, 12, 20, 24);
      ctx.beginPath();
      ctx.moveTo(32, 12); ctx.lineTo(32, 36);
      ctx.moveTo(22, 24); ctx.lineTo(42, 24);
      ctx.stroke();
      ctx.fillStyle = 'rgba(160,200,230,0.35)';
      ctx.fillRect(24, 14, 6, 8);
      ctx.fillStyle = '#f0f0f0'; // peitoril
      ctx.fillRect(20, 37, 24, 3);
      grime(ctx, 'rgba(30,45,30,0.4)');
      return texture(T, c, false);
    },
    corrugated(T) { // Refinaria: chapa ondulada com escorrido de ferrugem
      const c = canvas(64, 64);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#dedede';
      ctx.fillRect(0, 0, 64, 64);
      for (let i = 0; i < 64; i += 6) {
        ctx.fillStyle = 'rgba(0,0,0,0.2)';
        ctx.fillRect(i, 0, 2, 64);
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(i + 3, 0, 1, 64);
      }
      for (let i = 0; i < 5; i++) {
        const x = hash(i, 1, 9) * 60;
        const g = ctx.createLinearGradient(0, 0, 0, 40);
        g.addColorStop(0, 'rgba(130,60,20,0.45)');
        g.addColorStop(1, 'rgba(130,60,20,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x, 3, 3, 40);
      }
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(0, 0, 64, 3);
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(0, 56, 64, 8);
      return texture(T, c, false);
    },
    gravel(T) { // laje com cascalho
      const c = canvas(64, 64);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#bdbdbd';
      ctx.fillRect(0, 0, 64, 64);
      for (let i = 0; i < 160; i++) {
        ctx.fillStyle = hash(i, 1, 3) < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.12)';
        ctx.fillRect(hash(i, 2, 3) * 64, hash(i, 3, 3) * 64, 2, 2);
      }
      return texture(T, c, false);
    },
    slate(T) { // telhas de ardósia
      const c = canvas(64, 64);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#a8a8a8';
      ctx.fillRect(0, 0, 64, 64);
      for (let row = 0; row < 8; row++) {
        const off = row % 2 ? 5 : 0;
        for (let i = -1; i < 7; i++) {
          const v = 140 + Math.floor(hash(i, row, 6) * 50);
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.fillRect(i * 10 + off + 1, row * 8 + 1, 8, 6);
        }
      }
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = 'rgba(80,120,60,0.35)'; // musgo
        ctx.fillRect(hash(i, 2, 6) * 56, hash(i, 3, 6) * 56, 8, 5);
      }
      return texture(T, c, false);
    },
    ribs(T, vertical, base) {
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
    },
    bark(T) { // casca de tronco: sulcos no comprimento e placas de musgo
      const c = canvas(64, 64);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#6b4529';
      ctx.fillRect(0, 0, 64, 64);
      for (let i = 0; i < 22; i++) {
        ctx.fillStyle = hash(i, 1, 180) < 0.5 ? 'rgba(40,24,12,0.55)' : 'rgba(140,100,64,0.35)';
        ctx.fillRect(hash(i, 2, 180) * 64, 0, 1.5 + hash(i, 3, 180) * 2, 64);
      }
      for (let i = 0; i < 9; i++) blot(ctx, hash(i, 4, 180) * 64, hash(i, 5, 180) * 64, 8 + hash(i, 6, 180) * 8, 'rgba(70,120,50,0.7)');
      return texture(T, c, true);
    },
    logEnd(T) { // ponta serrada: anéis do tronco
      const c = canvas(64, 64);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#5a3a22';
      ctx.fillRect(0, 0, 64, 64);
      for (let r = 30; r > 2; r -= 4) {
        ctx.fillStyle = r % 8 ? '#c89a62' : '#b0844f';
        ctx.beginPath();
        ctx.arc(32, 32, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(70,40,20,0.6)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(32, 32); ctx.lineTo(54, 20); ctx.stroke(); // rachadura
      return texture(T, c, false);
    },
    crate(T, base, edge) { // caixa de madeira
      const c = canvas(64, 64);
      const ctx = c.getContext('2d');
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, 64, 64);
      ctx.fillStyle = 'rgba(60,35,10,0.35)';
      for (let x = 0; x < 64; x += 16) ctx.fillRect(x, 0, 2, 64);
      ctx.strokeStyle = edge;
      ctx.lineWidth = 7;
      ctx.strokeRect(3.5, 3.5, 57, 57);
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(6, 6); ctx.lineTo(58, 58); ctx.stroke();
      return texture(T, c, false);
    },
    hazardCrate(T) { // caixa de aço amarela com faixa zebrada
      const c = canvas(64, 64);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#d4a829';
      ctx.fillRect(0, 0, 64, 64);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 26, 64, 12);
      ctx.clip();
      ctx.fillStyle = '#1e1e1e';
      for (let k = -16; k < 72; k += 12) {
        ctx.beginPath();
        ctx.moveTo(k, 38); ctx.lineTo(k + 6, 38); ctx.lineTo(k + 18, 26); ctx.lineTo(k + 12, 26);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      ctx.strokeStyle = '#6b5418';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, 60, 60);
      ctx.fillStyle = '#efe3b0';
      for (const [x, y] of [[6, 6], [56, 6], [6, 56], [56, 56]]) ctx.fillRect(x - 1, y - 1, 3, 3);
      return texture(T, c, false);
    },
    drum(T, stripe) { // tambor de aço
      const c = canvas(64, 64);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#e6e6e6';
      ctx.fillRect(0, 0, 64, 64);
      if (stripe) {
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.fillRect(0, 26, 64, 8);
      }
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(0, 14, 64, 4);
      ctx.fillRect(0, 46, 64, 4);
      ctx.fillStyle = 'rgba(80,50,20,0.25)';
      for (let i = 0; i < 6; i++) ctx.fillRect(hash(i, 5, 5) * 64, 50 + hash(i, 6, 5) * 14, 6, 3);
      return texture(T, c, false);
    },
    woodBarrel(T) { // barril de aduelas com aros
      const c = canvas(64, 64);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#e4e4e4';
      ctx.fillRect(0, 0, 64, 64);
      for (let x = 0; x < 64; x += 8) {
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.fillRect(x, 0, 1, 64);
        ctx.fillStyle = `rgba(0,0,0,${(hash(x, 1, 8) * 0.12).toFixed(2)})`;
        ctx.fillRect(x + 1, 0, 7, 64);
      }
      ctx.fillStyle = '#3a3a3a';
      for (const y of [8, 30, 52]) ctx.fillRect(0, y, 64, 4);
      return texture(T, c, false);
    },
  };

  function grime(ctx, color, size = 64) {
    const k = size / 64;
    const g = ctx.createLinearGradient(0, 40 * k, 0, size);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, color);
    ctx.fillStyle = g;
    ctx.fillRect(0, 40 * k, size, 24 * k);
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

  function waterTexture(T, base) {
    const c = canvas(128, 128);
    const ctx = c.getContext('2d');
    ctx.fillStyle = base;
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

  function sandTexture(T) {
    const c = canvas(128, 128);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#d8d8d8';
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = hash(i, 1, 70) < 0.5 ? 'rgba(90,60,30,0.16)' : 'rgba(255,255,255,0.2)';
      ctx.fillRect(hash(i, 2, 70) * 128, hash(i, 3, 70) * 128, 2, 2);
    }
    ctx.strokeStyle = 'rgba(100,70,40,0.18)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 14; i++) {
      const x = hash(i, 4, 70) * 128;
      const y = hash(i, 5, 70) * 128;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 14, y - 5, x + 30, y);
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

  const CONTAINER_COLORS = [0xc0392b, 0x2e86c1, 0xd68910, 0x1e8449, 0x7d3c98, 0xb9770e, 0x2c6e80];

  // ── Enfeites de telhado por tema ───────────────────────────────────
  // c = { cx, cz, h (altura do telhado), d (distância ao chão), r, x, y }
  // out = { boxes, cyl, fans, beacons, vents, flames }
  function roofPorto(c, out) { // ar-condicionado, exaustores, placas solares, caixa d'água, antena
    const { cx, cz, h, d, r, x, y } = c;
    if (r < 0.05) {
      out.boxes.push({ x: cx, y: h + 0.17, z: cz, w: 0.66, h: 0.34, d: 0.62, color: 0xc9ccd0 });
      out.fans.push({ x: cx, y: h + 0.36, z: cz, a: hash(x, y, 91) * 6, s: 6 + hash(x, y, 92) * 6 });
    } else if (r < 0.1) {
      out.cyl.push({ x: cx, y: h + 0.18, z: cz, w: 0.22, h: 0.36, d: 0.22, color: 0x9aa0a6 });
      out.cyl.push({ x: cx, y: h + 0.39, z: cz, w: 0.34, h: 0.06, d: 0.34, color: 0x7d8288 });
      out.vents.push({ x: cx, y: h + 0.45, z: cz });
    } else if (r < 0.14) {
      out.boxes.push({ x: cx, y: h + 0.25, z: cz, w: 0.86, h: 0.04, d: 0.62, rx: -0.4, color: 0x2a3d5c });
      out.boxes.push({ x: cx, y: h + 0.1, z: cz + 0.1, w: 0.06, h: 0.2, d: 0.06, color: 0x666666 });
    } else if (r < 0.165 && d >= 3) {
      out.cyl.push({ x: cx, y: h + 0.5, z: cz, w: 0.9, h: 0.8, d: 0.9, color: 0x8c6d4f });
      out.cyl.push({ x: cx, y: h + 0.95, z: cz, w: 0.95, h: 0.1, d: 0.95, color: 0x6b5139 });
    } else if (r < 0.178 && d >= 3) {
      out.cyl.push({ x: cx, y: h + 0.75, z: cz, w: 0.06, h: 1.5, d: 0.06, color: 0x55595e });
      out.beacons.push({ x: cx, y: h + 1.55, z: cz, p: hash(x, y, 93) * 3 });
    }
  }

  function roofCanal(c, out) { // chaminés com fumaça, jardineiras, claraboias, caixa d'água de madeira
    const { cx, cz, h, d, r } = c;
    if (r < 0.07) {
      out.boxes.push({ x: cx, y: h + 0.32, z: cz, w: 0.34, h: 0.64, d: 0.34, color: 0x8e4636 });
      out.boxes.push({ x: cx, y: h + 0.67, z: cz, w: 0.42, h: 0.08, d: 0.42, color: 0x6b6b6b });
      out.vents.push({ x: cx, y: h + 0.75, z: cz });
    } else if (r < 0.12) {
      out.boxes.push({ x: cx, y: h + 0.1, z: cz, w: 0.8, h: 0.2, d: 0.7, color: 0x7a5a3e });
      out.boxes.push({ x: cx, y: h + 0.26, z: cz, w: 0.72, h: 0.16, d: 0.62, color: 0x4f7d3a });
    } else if (r < 0.16) {
      out.boxes.push({ x: cx, y: h + 0.12, z: cz, w: 0.66, h: 0.1, d: 0.5, rx: -0.35, color: 0x9fc4d6 });
      out.boxes.push({ x: cx, y: h + 0.06, z: cz, w: 0.72, h: 0.1, d: 0.56, color: 0x5e5e5e });
    } else if (r < 0.185 && d >= 3) {
      out.cyl.push({ x: cx, y: h + 0.45, z: cz, w: 0.8, h: 0.7, d: 0.8, color: 0x6e4b30 });
      out.cyl.push({ x: cx, y: h + 0.86, z: cz, w: 0.86, h: 0.12, d: 0.86, color: 0x4a3322 });
    }
  }

  function roofRefinaria(c, out) { // tanques, tubos, chaminé com chama, ventoinha, antena
    const { cx, cz, h, d, r, x, y } = c;
    if (r < 0.06) {
      out.cyl.push({ x: cx, y: h + 0.42, z: cz, w: 0.62, h: 0.84, d: 0.62, color: 0xd8d4cc });
      out.cyl.push({ x: cx, y: h + 0.86, z: cz, w: 0.66, h: 0.06, d: 0.66, color: 0xb03a2e });
    } else if (r < 0.12) {
      out.cyl.push({ x: cx, y: h + 0.14, z: cz, w: 0.16, h: 1, d: 0.16, rz: Math.PI / 2, color: 0xb5b8ba });
      out.cyl.push({ x: cx, y: h + 0.14, z: cz + 0.22, w: 0.12, h: 1, d: 0.12, rz: Math.PI / 2, color: 0xd6a82a });
      out.boxes.push({ x: cx, y: h + 0.07, z: cz + 0.1, w: 0.12, h: 0.14, d: 0.5, color: 0x55595e });
    } else if (r < 0.15 && d >= 3) {
      out.cyl.push({ x: cx, y: h + 0.6, z: cz, w: 0.2, h: 1.2, d: 0.2, color: 0x6a6e72 });
      out.flames.push({ x: cx, y: h + 1.28, z: cz, p: hash(x, y, 94) * 6 });
    } else if (r < 0.18) {
      out.boxes.push({ x: cx, y: h + 0.17, z: cz, w: 0.66, h: 0.34, d: 0.62, color: 0xb8b2a6 });
      out.fans.push({ x: cx, y: h + 0.36, z: cz, a: hash(x, y, 91) * 6, s: 6 + hash(x, y, 92) * 6 });
    } else if (r < 0.19 && d >= 3) {
      out.cyl.push({ x: cx, y: h + 0.75, z: cz, w: 0.06, h: 1.5, d: 0.06, color: 0x55595e });
      out.beacons.push({ x: cx, y: h + 1.55, z: cz, p: hash(x, y, 93) * 3 });
    }
  }

  const LEAF_GREENS = [0x2f6b2a, 0x3d7f2f, 0x4d9437, 0x27592a, 0x356f2c];

  /** Árvore de copa redonda: tronco + 4 a 5 bolas de folha. */
  function jungleTree(out, x, z, s, seed) {
    out.cyl.push({ x, y: 0.75 * s, z, w: 0.22 * s, h: 1.5 * s, d: 0.22 * s, color: 0x5a3b22 });
    const n = 4 + Math.floor(hash(seed, 1, 150) * 2);
    for (let i = 0; i < n; i++) {
      const k = (0.5 + hash(seed, 10 + i, 150) * 0.35) * s;
      out.leaves.push({
        x: x + (hash(seed, 20 + i, 150) - 0.5) * 0.9 * s, y: (1.45 + hash(seed, 30 + i, 150) * 0.6) * s,
        z: z + (hash(seed, 40 + i, 150) - 0.5) * 0.9 * s, w: k * 2, h: k * 1.7, d: k * 2,
        ry: hash(seed, 50 + i, 150) * 3, color: pick(LEAF_GREENS, hash(seed, 60 + i, 150)),
      });
    }
  }

  /** Palmeira baixa / samambaia gigante: folhas em leque saindo do chão. */
  function junglePalm(out, x, z, s, seed) {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + hash(seed, 1, 151);
      out.fronds.push({
        x: x + Math.cos(a) * 0.32 * s, y: 0.38 * s, z: z + Math.sin(a) * 0.32 * s,
        w: 0.28 * s, h: 1.0 * s, d: 0.28 * s, rx: Math.sin(a) * 1.0, rz: -Math.cos(a) * 1.0,
        color: pick(LEAF_GREENS, hash(seed, 2 + i, 151)),
      });
    }
  }

  function roofSelva(c, out) { // canteiros no miolo dos muros: árvores, palmeiras e moitas
    const { cx, cz, r, x, y } = c;
    const jx = (hash(x, y, 152) - 0.5) * 0.3;
    const jz = (hash(x, y, 153) - 0.5) * 0.3;
    if (r < 0.4) jungleTree(out, cx + jx, cz + jz, 0.7 + hash(x, y, 154) * 0.3, x * 97 + y);
    else if (r < 0.78) junglePalm(out, cx + jx, cz + jz, 0.7 + hash(x, y, 155) * 0.3, x * 89 + y);
    else {
      out.leaves.push({ x: cx + jx, y: 0.25, z: cz + jz, w: 0.9, h: 0.55, d: 0.9, ry: r * 9, color: pick(LEAF_GREENS, hash(x, y, 156)) });
    }
  }

  // ── Exterior por tema (fora do mapa) ───────────────────────────────
  // kit: { T, scene, W, H, boxes(list), cyl(list), points, smoke, water,
  //        beacons }. Devolve update(dt, t) ou null.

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
            w: 2.4, h: 1.25, d: 1.95, color: pick(CONTAINER_COLORS, hash(i * 7 + k, row, 41)),
          });
        }
      }
    }
  }

  /** Porto: cais, água, guindastes e navio ao norte, pátio de contêineres a oeste, boias. */
  function exteriorPorto(kit) {
    const { T, scene, W, H } = kit;
    const yard = [];
    // Tampos um pouco abaixo do chão (y = 0) para não brigar no z-buffer.
    yard.push({ x: W / 2, y: -0.47, z: H / 2, w: W + 0.6, h: 0.9, d: H + 0.6, color: 0x4a5058 });
    yard.push({ x: W / 2, y: -0.5, z: -4, w: W + 0.6, h: 0.9, d: 8, color: 0x5a5f66 }); // cais norte
    yard.push({ x: -4, y: -0.505, z: H / 2 - 4, w: 8, h: 0.9, d: H + 8, color: 0x5a5f66 }); // cais oeste
    for (let i = 0; i < W; i += 3) yard.push({ x: i + 1, y: 0.06, z: -7.75, w: 0.3, h: 0.12, d: 0.3, color: 0xd9a21b }); // cabeços
    crane(yard, 12, -3.5);
    crane(yard, 34, -3.5);
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 3; j++) {
        const n = 1 + Math.floor(hash(i, j, 50) * 3);
        for (let k = 0; k < n; k++) {
          yard.push({
            x: -2 - j * 2.2, y: 0.62 + k * 1.25, z: 2 + i * 2.8,
            w: 1.9, h: 1.22, d: 2.5, color: pick(CONTAINER_COLORS, hash(i + k * 3, j, 51)),
          });
        }
      }
    }
    kit.boxes(yard);

    const shipBoxes = [];
    ship(shipBoxes, 6, -12.6, 34);
    const shipMesh = kit.boxes(shipBoxes);

    // Contêiner pendurado no guindaste (balança).
    const hook = new T.Group();
    const cable = new T.Mesh(new T.BoxGeometry(0.04, 3.6, 0.04), new T.MeshLambertMaterial({ color: 0x222222 }));
    cable.position.y = -1.8;
    const box = new T.Mesh(new T.BoxGeometry(2.4, 1.2, 1), new T.MeshLambertMaterial({ color: 0x2e86c1 }));
    box.position.y = -4.2;
    hook.add(cable, box);
    hook.position.set(34, 7.35, -9);
    scene.add(hook);

    const buoys = [];
    for (const [bx, bz] of [[W + 4, 6], [W + 6, 20], [20, H + 4], [36, H + 6], [W + 3, H + 3]]) {
      buoys.push({ x: bx, y: -0.45, z: bz, w: 0.6, h: 0.9, d: 0.6, color: 0xd0402c, bx, bz });
    }
    const buoyMesh = kit.cyl(buoys, 10);
    kit.water('#2a6f8a', 0x6aa6bd, 0.012, 0.02);

    const m4 = new T.Matrix4();
    const q = new T.Quaternion();
    const e = new T.Euler();
    const v = new T.Vector3();
    const buoyScale = new T.Vector3(0.6, 0.9, 0.6);
    return (dt, t) => {
      hook.rotation.x = Math.sin(t * 0.6) * 0.05;
      hook.rotation.z = Math.sin(t * 0.45 + 1) * 0.04;
      shipMesh.position.y = Math.sin(t * 0.5) * 0.06;
      buoys.forEach((b, i) => {
        m4.compose(v.set(b.bx, -0.45 + Math.sin(t * 1.3 + i) * 0.08, b.bz),
          q.setFromEuler(e.set(Math.sin(t + i) * 0.12, 0, Math.cos(t * 0.8 + i) * 0.12)), buoyScale);
        buoyMesh.setMatrixAt(i, m4);
      });
      buoyMesh.instanceMatrix.needsUpdate = true;
    };
  }

  /** Barco estreito de canal: 6 peças (casco, faixa, cabine, teto, proa, chaminé). */
  function narrowboat(boxes, cx, cz, len, alongX, i) {
    const hull = pick([0x1f4d3a, 0x7a1f24, 0x1d3557, 0x2b2b2b], hash(i, 1, 60));
    const cabin = pick([0xe8dcc0, 0xc9a24a, 0x9fb8a8, 0xd9c6a0], hash(i, 2, 60));
    const roof = pick([0x7a1f24, 0x1f4d3a, 0x3a3a3a], hash(i, 3, 60));
    const add = (list, o, along, side, ox, extra) => {
      list.push(Object.assign(alongX
        ? { x: cx + ox, z: cz, w: along, d: side }
        : { x: cx, z: cz + ox, w: side, d: along }, o, extra));
    };
    add(boxes, { y: -0.5, h: 0.62, color: hull }, len, 1.7, 0);
    add(boxes, { y: -0.17, h: 0.06, color: 0xd9a21b }, len + 0.02, 1.72, 0);
    add(boxes, { y: 0.08, h: 0.5, color: cabin }, len * 0.62, 1.3, -len * 0.08);
    add(boxes, { y: 0.36, h: 0.07, color: roof }, len * 0.66, 1.42, -len * 0.08);
    add(boxes, { y: -0.12, h: 0.12, color: 0x5a3d26 }, 1.1, 1.4, len * 0.38); // proa (convés)
    const sx = alongX ? cx - len * 0.28 : cx;
    const sz = alongX ? cz : cz - len * 0.28;
    boxes.push({ x: sx, y: 0.6, z: sz + (alongX ? 0.3 : 0), w: 0.12, h: 0.45, d: 0.12, color: 0x222222 }); // chaminé
  }

  /** Canal: margens de pedra, água verde, pontes, barcos, casarões e árvores além da água. */
  function exteriorCanal(kit) {
    const { T, scene, W, H } = kit;
    const stone = 0x6e665c;
    const coping = 0x9a9184;
    const boxes = [];
    const cyl = [];
    boxes.push({ x: W / 2, y: -0.47, z: H / 2, w: W + 0.6, h: 0.9, d: H + 0.6, color: 0x5b5750 });
    // Margens junto ao mapa (norte e oeste) e baixas ao sul/leste.
    boxes.push({ x: W / 2, y: -0.5, z: -1.5, w: W + 6, h: 0.9, d: 3, color: stone });
    boxes.push({ x: -1.5, y: -0.505, z: H / 2, w: 3, h: 0.9, d: H + 6, color: stone });
    boxes.push({ x: W / 2, y: -0.5, z: H + 1.65, w: W + 6, h: 0.9, d: 2.7, color: stone });
    boxes.push({ x: W + 1.65, y: -0.505, z: H / 2, w: 2.7, h: 0.9, d: H + 6, color: stone });
    boxes.push({ x: W / 2, y: -0.02, z: -2.9, w: W + 6, h: 0.12, d: 0.3, color: coping });
    boxes.push({ x: -2.9, y: -0.025, z: H / 2, w: 0.3, h: 0.12, d: H + 6, color: coping });
    boxes.push({ x: W / 2, y: -0.02, z: H + 2.9, w: W + 6, h: 0.12, d: 0.3, color: coping });
    boxes.push({ x: W + 2.9, y: -0.025, z: H / 2, w: 0.3, h: 0.12, d: H + 6, color: coping });
    // Margens de lá (norte e oeste), depois de 8 m de água.
    boxes.push({ x: W / 2 - 12, y: -0.5, z: -26, w: W + 70, h: 0.9, d: 30, color: stone });
    boxes.push({ x: -26, y: -0.505, z: H / 2 + 10, w: 30, h: 0.9, d: H + 40, color: stone });
    boxes.push({ x: W / 2, y: -0.02, z: -11.1, w: W + 30, h: 0.12, d: 0.3, color: coping });
    boxes.push({ x: -11.1, y: -0.025, z: H / 2 + 6, w: 0.3, h: 0.12, d: H + 30, color: coping });
    // Pontes em arco sobre o canal norte (rampas, tabuleiro, guarda-corpo).
    for (const bx of [9, 37]) {
      const deck = 0x8a6a4a;
      const rail = 0x2f5a4a;
      boxes.push({ x: bx, y: 0.75, z: -7, w: 2.2, h: 0.18, d: 3.2, color: deck });
      boxes.push({ x: bx, y: 0.36, z: -4.2, w: 2.2, h: 0.18, d: 2.8, rx: 0.28, color: deck });
      boxes.push({ x: bx, y: 0.36, z: -9.8, w: 2.2, h: 0.18, d: 2.8, rx: -0.28, color: deck });
      for (const s of [-1.05, 1.05]) {
        boxes.push({ x: bx + s, y: 1.25, z: -7, w: 0.08, h: 0.08, d: 3.2, color: rail });
        boxes.push({ x: bx + s, y: 0.86, z: -4.2, w: 0.08, h: 0.08, d: 2.8, rx: 0.28, color: rail });
        boxes.push({ x: bx + s, y: 0.86, z: -9.8, w: 0.08, h: 0.08, d: 2.8, rx: -0.28, color: rail });
        for (const pz of [-5.4, -7, -8.6]) boxes.push({ x: bx + s, y: 1.0, z: pz, w: 0.06, h: 0.5, d: 0.06, color: rail });
      }
      for (const pz of [-5.6, -8.4]) boxes.push({ x: bx, y: -0.1, z: pz, w: 1.8, h: 1.5, d: 0.4, color: 0x7d6f62 });
    }
    // Barcos estreitos atracados.
    narrowboat(boxes, 18, -6.2, 9, true, 0);
    narrowboat(boxes, 29, -7.8, 8, true, 1);
    narrowboat(boxes, -6.2, 9, 9, false, 2);
    narrowboat(boxes, -7.8, 22, 8, false, 3);
    const boatMesh = kit.boxes(boxes.splice(boxes.length - 24)); // 4 barcos × 6 peças balançam juntos
    // Casarões de tijolo do outro lado (altos, ao norte e a oeste).
    const houses = [];
    const brick = [0xb0553e, 0x9c4a3a, 0xc27b5a, 0x8a5a48, 0xc9ab84, 0x7f6a5c];
    const windows = [];
    for (let i = 0, x = -14; x < W + 10; i++, x += 6.2) {
      const h = 2.6 + hash(i, 1, 61) * 2.6;
      houses.push({ x, y: h / 2 - 0.05, z: -17.5, w: 5.6, h, d: 7, color: pick(brick, hash(i, 2, 61)) });
      for (let k = 0; k < 2; k++) if (hash(i, 3 + k, 61) < 0.6) windows.push({ x: x - 1.2 + k * 2.4, y: h * 0.62, z: -13.95 });
    }
    for (let i = 0, z = -6; z < H + 10; i++, z += 6.2) {
      const h = 2.6 + hash(i, 1, 62) * 2.6;
      houses.push({ x: -17.5, y: h / 2 - 0.05, z, w: 7, h, d: 5.6, color: pick(brick, hash(i, 2, 62)) });
      for (let k = 0; k < 2; k++) if (hash(i, 3 + k, 62) < 0.6) windows.push({ x: -13.95, y: h * 0.62, z: z - 1.2 + k * 2.4 });
    }
    const side = new T.MeshLambertMaterial({ map: TEX.brick(T) });
    const top = new T.MeshLambertMaterial({ map: TEX.slate(T) });
    const houseMesh = instanced(T, new T.BoxGeometry(1, 1, 1), [side, side, top, top, side, side], houses);
    scene.add(houseMesh);
    // Árvores nas margens de lá e postes de luz nas de cá.
    const trunks = [];
    const leaves = [];
    const greens = [0x4f7d3a, 0x5d8f44, 0x3f6b33, 0x6d9a4c];
    const tree = (x, z, i) => {
      const s = 0.8 + hash(i, 1, 63) * 0.5;
      trunks.push({ x, y: 0.65 * s, z, w: 0.24, h: 1.4 * s, d: 0.24, color: 0x5a3d26 });
      leaves.push({ x, y: 1.9 * s, z, w: 1.9 * s, h: 1.6 * s, d: 1.9 * s, ry: hash(i, 2, 63) * 3, color: pick(greens, hash(i, 3, 63)) });
      leaves.push({ x: x + 0.35, y: 2.6 * s, z: z - 0.2, w: 1.1 * s, h: 1.0 * s, d: 1.1 * s, ry: hash(i, 4, 63) * 3, color: pick(greens, hash(i, 5, 63)) });
    };
    for (let i = 0, x = -12; x < W + 8; i++, x += 3.6) tree(x + hash(i, 6, 63), -12.6, i);
    for (let i = 0, z = -9; z < H + 8; i++, z += 3.6) tree(-12.6, z + hash(i, 7, 63), i + 40);
    kit.cyl(trunks, 8);
    const leafMesh = instanced(T, new T.IcosahedronGeometry(0.5, 0), new T.MeshLambertMaterial({ flatShading: true }), leaves);
    scene.add(leafMesh);
    const lamps = [];
    for (let x = 4; x < W; x += 8) {
      cyl.push({ x, y: 0.8, z: -2.5, w: 0.08, h: 1.6, d: 0.08, color: 0x22302c });
      boxes.push({ x, y: 1.66, z: -2.5, w: 0.22, h: 0.26, d: 0.22, color: 0xfff0c8 });
      lamps.push({ x, y: 1.66, z: -2.5 });
    }
    for (let z = 4; z < H; z += 8) {
      cyl.push({ x: -2.5, y: 0.8, z, w: 0.08, h: 1.6, d: 0.08, color: 0x22302c });
      boxes.push({ x: -2.5, y: 1.66, z, w: 0.22, h: 0.26, d: 0.22, color: 0xfff0c8 });
      lamps.push({ x: -2.5, y: 1.66, z });
    }
    // Sul/leste: só cerca viva baixa e cabeços.
    for (let x = 1; x < W; x += 4) boxes.push({ x: x + 1.2, y: 0.18, z: H + 2.2, w: 2.6, h: 0.42, d: 0.6, color: 0x3f6b33 });
    for (let z = 1; z < H; z += 4) boxes.push({ x: W + 2.2, y: 0.18, z: z + 1.2, w: 0.6, h: 0.42, d: 2.6, color: 0x3f6b33 });
    kit.boxes(boxes);
    kit.cyl(cyl, 10);
    kit.points(lamps, 0xffd890, 40);
    kit.points(windows, 0xffc070, 30);
    kit.water('#2d5e52', 0x86b8a6, 0.02, 0.004);

    // Patos nadando ao sul e a leste (corpo + cabeça, instanciados).
    const ducks = [];
    for (let i = 0; i < 7; i++) {
      const south = i < 4;
      ducks.push({
        cx: south ? 6 + i * 11 : W + 6 + hash(i, 1, 64) * 3,
        cz: south ? H + 6 + hash(i, 1, 64) * 3 : 4 + (i - 4) * 10,
        rad: 0.8 + hash(i, 2, 64) * 1.2, sp: (0.2 + hash(i, 3, 64) * 0.2) * (i % 2 ? 1 : -1), a: hash(i, 4, 64) * 6,
      });
    }
    const duckBody = new T.InstancedMesh(new T.BoxGeometry(0.34, 0.16, 0.2), new T.MeshLambertMaterial({ color: 0x8b6b4a }), ducks.length);
    const duckHead = new T.InstancedMesh(new T.BoxGeometry(0.12, 0.13, 0.12), new T.MeshLambertMaterial({ color: 0x2f6b3a }), ducks.length);
    duckBody.frustumCulled = duckHead.frustumCulled = false;
    scene.add(duckBody, duckHead);
    const o = new T.Object3D();
    return (dt, t) => {
      boatMesh.position.y = Math.sin(t * 0.7) * 0.04;
      ducks.forEach((k, i) => {
        k.a += k.sp * dt;
        const x = k.cx + Math.cos(k.a) * k.rad;
        const z = k.cz + Math.sin(k.a) * k.rad;
        const yaw = -k.a - Math.PI / 2 + (k.sp > 0 ? 0 : Math.PI); // de frente para onde nada
        o.position.set(x, -0.66 + Math.sin(t * 2 + i) * 0.015, z);
        o.rotation.set(0, yaw, 0);
        o.updateMatrix();
        duckBody.setMatrixAt(i, o.matrix);
        o.position.set(x + Math.cos(yaw) * 0.16, -0.52, z - Math.sin(yaw) * 0.16);
        o.updateMatrix();
        duckHead.setMatrixAt(i, o.matrix);
      });
      duckBody.instanceMatrix.needsUpdate = true;
      duckHead.instanceMatrix.needsUpdate = true;
    };
  }

  /** Selva: mata fechada em volta, cabana do rádio, barracas, gerador, rio e barcos. */
  function exteriorSelva(kit) {
    const { T, scene, W, H } = kit;
    const out = { boxes: [], cyl: [], leaves: [], fronds: [], beacons: kit.beacons };
    // Chão da mata em volta (quatro faixas: não cobre o mapa).
    for (const [x, z, w, d] of [[W / 2, -12, W + 48, 24], [W / 2, H + 12, W + 48, 24], [-12, H / 2, 24, H], [W + 12, H / 2, 24, H]]) {
      out.boxes.push({ x, y: -0.47, z, w, h: 0.9, d, color: 0x2b4a22 });
    }
    // Cabana do rádio (atrás do A): painéis solares, antena parabólica e mastro.
    const hx = 6.5;
    const hz = -2.2;
    out.boxes.push({ x: hx, y: 0.8, z: hz, w: 3, h: 1.6, d: 2.4, color: 0xbfc6cc });
    out.boxes.push({ x: hx, y: 1.66, z: hz, w: 3.2, h: 0.12, d: 2.6, color: 0x7d868f });
    out.boxes.push({ x: hx + 0.4, y: 0.55, z: hz + 1.21, w: 0.7, h: 1.1, d: 0.04, color: 0x5a4632 }); // porta
    for (const dx of [-0.75, 0.75]) out.boxes.push({ x: hx + dx, y: 1.85, z: hz + 0.4, w: 1.2, h: 0.05, d: 0.8, rx: -0.35, color: 0x2a4a8a });
    out.cyl.push({ x: hx + 0.9, y: 2.0, z: hz - 0.6, w: 0.06, h: 0.6, d: 0.06, color: 0x888888 });
    out.cyl.push({ x: hx - 1.2, y: 2.6, z: hz - 0.8, w: 0.07, h: 2.4, d: 0.07, color: 0x6a6e72 });
    kit.beacons.push({ x: hx - 1.2, y: 3.85, z: hz - 0.8, p: 0.7 });
    const dish = new T.Mesh(new T.SphereGeometry(0.45, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2.6),
      new T.MeshLambertMaterial({ color: 0xe6e6e6, side: T.DoubleSide }));
    dish.position.set(hx + 0.9, 2.35, hz - 0.6);
    dish.rotation.x = 2.3;
    scene.add(dish);
    // Barracas de lona e tambores.
    const tents = [];
    const tent = (x, z, s, color) => tents.push({ x, y: 0.8 * s, z, w: 2.1 * s, h: 1.6 * s, d: 2.1 * s, ry: Math.PI / 4, color });
    tent(12, -2.2, 1, 0x6f7a4a);
    tent(30, H + 1.9, 0.85, 0x8c8a5a);
    tent(-2.2, 12, 0.9, 0x6f7a4a);
    for (const [x, z] of [[31.6, H + 2.3], [31.9, H + 1.6], [28.5, H + 2.4], [13.6, -1.4]]) {
      out.cyl.push({ x, y: 0.3, z, w: 0.44, h: 0.6, d: 0.44, color: 0x5a6a3a });
    }
    const tentMesh = instanced(T, new T.ConeGeometry(0.5 * Math.SQRT2, 1, 4), new T.MeshLambertMaterial({ flatShading: true }), tents);
    scene.add(tentMesh);
    // Gerador e caixas do B (do lado de fora, a leste).
    out.boxes.push({ x: W + 1.6, y: 0.5, z: 15, w: 1.2, h: 1, d: 1, color: 0xb7c0c9 });
    out.boxes.push({ x: W + 1.6, y: 1.05, z: 15.3, w: 0.12, h: 0.3, d: 0.12, color: 0x333333 });
    out.boxes.push({ x: W + 1.4, y: 0.45, z: 18.2, w: 0.9, h: 0.9, d: 0.9, color: 0x9a7048 });
    out.boxes.push({ x: W + 2.3, y: 0.45, z: 18.6, w: 0.9, h: 0.9, d: 0.9, color: 0x8a6440 });
    // Rio que sai por baixo do muro sul, com dois barcos atracados.
    const river = new T.Mesh(new T.PlaneGeometry(2.6, 14), new T.MeshPhongMaterial({ color: 0x245878, shininess: 80, specular: 0x88bbdd }));
    river.rotation.x = -Math.PI / 2;
    river.position.set(34, -0.02, H + 7);
    scene.add(river);
    const boats = [];
    const boat = (x, z, a) => {
      const c = Math.cos(a);
      const sn = Math.sin(a);
      const at = (ox, oz) => ({ x: x + ox * c + oz * sn, z: z - ox * sn + oz * c });
      boats.push(Object.assign({ y: 0.08, w: 1.6, h: 0.28, d: 0.6, ry: a, color: 0xd6d2c6 }, at(0, 0)));
      boats.push(Object.assign({ y: 0.2, w: 1.4, h: 0.1, d: 0.45, ry: a, color: 0x7a5a3a }, at(0, 0)));
      boats.push(Object.assign({ y: 0.35, w: 0.3, h: 0.32, d: 0.3, ry: a, color: 0x9aa3ad }, at(-0.55, 0)));
    };
    boat(33.6, H + 4.5, Math.PI / 2 + 0.15);
    boat(34.5, H + 8, Math.PI / 2 - 0.2);
    const boatMesh = kit.boxes(boats);
    // Mata: duas faixas de árvores e palmeiras (mais fechada longe do mapa).
    const clear = [[hx, hz, 2.8], [12, -2.2, 1.9], [30, H + 1.9, 2.4], [34, H + 5, 2], [W + 2, 16.5, 2.4], [-2.2, 12, 1.8]];
    for (let i = 0; i < 230; i++) {
      const side = i % 4;
      const t = hash(i, 1, 160);
      const far = i >= 90;
      const off = far ? 2.4 + hash(i, 2, 160) * 7 : 0.9 + hash(i, 2, 160) * 2.6;
      let x;
      let z;
      if (side === 0) { x = -off; z = t * (H + 10) - 5; }
      else if (side === 1) { x = W + off; z = t * (H + 10) - 5; }
      else if (side === 2) { x = t * (W + 10) - 5; z = -off; }
      else { x = t * (W + 10) - 5; z = H + off; }
      if (clear.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r)) continue;
      // Ao sul e a leste (perto da câmera), só palmeira baixa.
      const low = (side === 1 || side === 3) && !far;
      if (!low && hash(i, 3, 160) < 0.62) jungleTree(out, x, z, 1 + hash(i, 4, 160) * 0.7, i + 500);
      else junglePalm(out, x, z, 0.9 + hash(i, 5, 160) * 0.5, i + 900);
    }
    kit.boxes(out.boxes);
    kit.cyl(out.cyl, 8);
    kit.foliage(out.leaves, out.fronds);
    // Canoa no lago grande (o da esquerda), com remo; balança na água.
    const canoe = new T.Group();
    const wood = (c) => new T.MeshLambertMaterial({ color: c, side: T.DoubleSide });
    const hull = new T.Mesh(new T.SphereGeometry(1, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), wood(0x8a5a33));
    hull.scale.set(1.25, 0.32, 0.36);
    const rim = new T.Mesh(new T.TorusGeometry(1, 0.035, 6, 24), wood(0x5b3a1e));
    rim.rotation.x = Math.PI / 2;
    rim.scale.set(1.25, 0.36, 1);
    const bottom = new T.Mesh(new T.CircleGeometry(1, 20), wood(0x5b3a1e));
    bottom.rotation.x = -Math.PI / 2;
    bottom.scale.set(1.15, 0.3, 1);
    bottom.position.y = -0.12;
    const oar = new T.Mesh(new T.BoxGeometry(1.3, 0.04, 0.08), wood(0x9a6a3c));
    oar.position.set(0.2, 0.05, 0.25);
    oar.rotation.y = 0.5;
    canoe.add(hull, rim, bottom, oar);
    canoe.position.set(11, 0.14, 15.3);
    canoe.rotation.y = 0.35;
    scene.add(canoe);
    return (dt, t) => {
      canoe.position.y = 0.14 + Math.sin(t * 1.1) * 0.025;
      canoe.rotation.z = Math.sin(t * 0.9) * 0.04;
      canoe.rotation.y = 0.35 + Math.sin(t * 0.2) * 0.08;
      if (boatMesh) boatMesh.position.y = Math.sin(t * 0.8) * 0.03;
      if (tentMesh) tentMesh.scale.y = 1 + Math.sin(t * 2.3) * 0.006; // lona tremendo no vento
    };
  }

  /** Tanque de armazenamento: corpo, faixa, teto cônico, escada e mureta de contenção. */
  function storageTank(out, x, z, r, h, band) {
    out.cyl.push({ x, y: h / 2, z, w: r * 2, h, d: r * 2, color: 0xe2ddd0 });
    out.cyl.push({ x, y: h * 0.62, z, w: r * 2 + 0.04, h: 0.3, d: r * 2 + 0.04, color: band });
    out.cones.push({ x, y: h + 0.3, z, w: r * 2 + 0.08, h: 0.6, d: r * 2 + 0.08, color: 0xc9c4b8 });
    out.boxes.push({ x: x + r * 0.7, y: h / 2, z: z + r * 0.72, w: 0.22, h, d: 0.05, ry: -Math.PI / 4, color: 0x3a3d40 });
    const m = r + 0.8;
    out.boxes.push({ x, y: 0.17, z: z - m, w: m * 2, h: 0.34, d: 0.25, color: 0x9b8a72 });
    out.boxes.push({ x, y: 0.17, z: z + m, w: m * 2, h: 0.34, d: 0.25, color: 0x9b8a72 });
    out.boxes.push({ x: x - m, y: 0.17, z, w: 0.25, h: 0.34, d: m * 2, color: 0x9b8a72 });
    out.boxes.push({ x: x + m, y: 0.17, z, w: 0.25, h: 0.34, d: m * 2, color: 0x9b8a72 });
  }

  /** Coluna alta com plataformas (torre de destilação, chaminé). */
  function tower(out, x, z, r, h, bands) {
    out.cyl.push({ x, y: h / 2, z, w: r * 2, h, d: r * 2, color: 0xbfc3c6 });
    for (let y = 2.4; y < h - 0.5; y += 2.4) out.cyl.push({ x, y, z, w: r * 2 + 0.7, h: 0.1, d: r * 2 + 0.7, color: 0x8a8f94 });
    if (bands) for (let y = h - 1.2; y > h - 5; y -= 2) out.cyl.push({ x, y, z, w: r * 2 + 0.02, h: 0.9, d: r * 2 + 0.02, color: 0xc0392b });
    out.boxes.push({ x, y: h / 2, z: z + r + 0.02, w: 0.24, h, d: 0.05, color: 0x3a3d40 });
    out.beacons.push({ x, y: h + 0.15, z, p: hash(x | 0, z | 0, 65) * 3 });
  }

  /** Refinaria: chão de areia, tanques, esfera de gás, torres, tocha, tubovias e fumaça. */
  function exteriorRefinaria(kit) {
    const { T, scene, W, H } = kit;
    const out = { boxes: [], cyl: [], cones: [], beacons: kit.beacons };
    // Chão de areia em volta (sem água).
    const sandTex = sandTexture(T);
    sandTex.repeat.set(40, 40);
    const ground = new T.Mesh(new T.PlaneGeometry(240, 240), new T.MeshLambertMaterial({ map: sandTex, color: 0xb48d60 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(W / 2, -0.04, H / 2);
    scene.add(ground);
    out.boxes.push({ x: W / 2, y: -0.035, z: H / 2, w: W + 1.2, h: 0.02, d: H + 1.2, color: 0x6e6458 }); // calçada em volta
    // Tanques ao norte e a oeste; esfera de gás no meio do norte.
    storageTank(out, 5, -7.5, 3.0, 3.4, 0xc0392b);
    storageTank(out, 14.5, -8.5, 3.4, 4.0, 0x2e6fb8);
    storageTank(out, 33.5, -8.5, 3.4, 4.0, 0xc0392b);
    storageTank(out, 43, -7.5, 3.0, 3.4, 0x2e6fb8);
    storageTank(out, -7.5, 7, 2.6, 3.0, 0xd6a82a);
    storageTank(out, -7.5, 17, 2.6, 3.2, 0xc0392b);
    storageTank(out, -7.5, 27, 2.6, 3.0, 0x2e6fb8);
    const spheres = [{ x: 24, y: 3.4, z: -9.5, w: 5.4, h: 5.4, d: 5.4, color: 0xe8e4da }];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      out.boxes.push({ x: 24 + Math.cos(a) * 2.2, y: 1.1, z: -9.5 + Math.sin(a) * 2.2, w: 0.25, h: 2.2, d: 0.25, color: 0x8a8f94 });
    }
    // Torres de destilação e chaminé listrada, longe a noroeste.
    tower(out, -9, -10, 0.9, 12, false);
    tower(out, -5.5, -14, 0.7, 9.5, false);
    tower(out, -13, -5, 0.6, 8, false);
    tower(out, 31, -18, 0.6, 11, true);
    // Tocha de gás (flare).
    tower(out, 3, -15, 0.3, 12, true);
    // Tubovias junto às bordas norte e oeste.
    for (let x = -2; x <= W + 2; x += 4) {
      for (const oz of [-1.0, -1.8]) out.boxes.push({ x, y: 0.85, z: oz, w: 0.14, h: 1.7, d: 0.14, color: 0x6a6e72 });
      out.boxes.push({ x, y: 1.62, z: -1.4, w: 0.16, h: 0.12, d: 1.0, color: 0x6a6e72 });
    }
    for (let z = 2; z <= H + 2; z += 4) {
      for (const ox of [-1.0, -1.8]) out.boxes.push({ x: ox, y: 0.85, z, w: 0.14, h: 1.7, d: 0.14, color: 0x6a6e72 });
      out.boxes.push({ x: -1.4, y: 1.62, z, w: 1.0, h: 0.12, d: 0.16, color: 0x6a6e72 });
    }
    const pipeCols = [[0.28, 0xb9bcbe], [0.36, 0xd6a82a], [0.24, 0x8a4b2b]];
    pipeCols.forEach(([r, color], k) => {
      out.cyl.push({ x: W / 2, y: 1.84, z: -1.15 - k * 0.25, w: r, h: W + 4.4, d: r, rz: Math.PI / 2, color });
      out.cyl.push({ x: -1.15 - k * 0.25, y: 1.84, z: H / 2 + 0.5, w: r, h: H + 3.4, d: r, rx: Math.PI / 2, color });
    });
    // Sul/leste: dutos no chão e tambores (baixos).
    out.cyl.push({ x: W / 2, y: 0.22, z: H + 1.4, w: 0.44, h: W + 4, d: 0.44, rz: Math.PI / 2, color: 0x9a9ea2 });
    out.cyl.push({ x: W + 1.4, y: 0.22, z: H / 2, w: 0.44, h: H + 4, d: 0.44, rx: Math.PI / 2, color: 0x9a9ea2 });
    for (let x = 2; x < W; x += 5) out.boxes.push({ x, y: 0.06, z: H + 1.4, w: 0.3, h: 0.12, d: 0.9, color: 0x7a7066 });
    for (let z = 2; z < H; z += 5) out.boxes.push({ x: W + 1.4, y: 0.06, z, w: 0.9, h: 0.12, d: 0.3, color: 0x7a7066 });
    const drums = [];
    for (const [dx, dz] of [[W + 3, 5], [W + 3.8, 5.6], [W + 3.2, 6.4], [12, H + 3], [12.8, H + 3.5], [30, H + 3.2], [W + 3.4, 24]]) {
      drums.push({ x: dx, y: 0.45, z: dz, w: 0.8, h: 0.9, d: 0.8, color: pick([0x222222, 0xc0392b, 0xd6a82a, 0x2e6fb8], hash(dx | 0, dz | 0, 66)) });
    }
    kit.boxes(out.boxes);
    kit.cyl(out.cyl.concat(drums), 18);
    scene.add(instanced(T, new T.ConeGeometry(0.5, 1, 24), new T.MeshLambertMaterial(), out.cones));
    scene.add(instanced(T, new T.SphereGeometry(0.5, 20, 14), new T.MeshLambertMaterial(), spheres));

    // Chama da tocha: sprites aditivos que tremulam.
    const dot = softDot(T, 0.3);
    const flame = [0xff4a10, 0xff8a20, 0xffd870].map((color, i) => {
      const sp = new T.Sprite(new T.SpriteMaterial({ map: dot, color, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
      sp.position.set(3, 12.6 + i * 0.25, -15);
      sp.userData.base = 2.4 - i * 0.6;
      scene.add(sp);
      return sp;
    });
    // Fumaça escura saindo da chaminé e da torre maior.
    kit.smoke([{ x: 31, y: 11.2, z: -18 }, { x: -9, y: 12.2, z: -10 }], {
      color: 0x4a4440, opacity: 0.55, per: 6, life: 6, rise: 3.5, drift: [-0.9, -0.3], size: [0.9, 3.2],
    });
    return (dt, t) => {
      flame.forEach((sp, i) => {
        const f = 0.8 + 0.25 * Math.sin(t * 11 + i * 2) + 0.15 * Math.sin(t * 23 + i);
        sp.scale.set(sp.userData.base * 0.7 * f, sp.userData.base * 1.3 * f, 1);
        sp.position.x = 3 + Math.sin(t * 7 + i) * 0.08;
      });
    };
  }

  // ── Temas ──────────────────────────────────────────────────────────
  // ── Paredes e telhados dos prédios (128 px por tile) ────────────────
  // Desenhados em tons claros de cinza: a cor do prédio (cor da instância)
  // tinge por cima e o detalhe sobrevive. Cada tema tem 3 fachadas
  // (lisa, com janela, com porta/respiro), sorteadas por tile, e um
  // telhado que emenda sem costura de um tile para o outro. A textura da
  // fachada repete na vertical (um "andar" por 1,15 m) para não esticar nos
  // prédios mais altos.
  const FW = 128;
  const FACADE_PICK = [0.5, 0.8]; // < 0,5 lisa, < 0,8 janela, resto porta/respiro

  function wallCanvas(base) {
    const c = canvas(FW, FW);
    const ctx = c.getContext('2d');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, FW, FW);
    return { c, ctx };
  }

  /** Granulado fino (determinístico) para tirar o aspecto de cor chapada. */
  function grain(ctx, seed, n, alpha, size = 1.5) {
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = hash(i, seed, 1) < 0.5 ? `rgba(0,0,0,${alpha})` : `rgba(255,255,255,${alpha})`;
      ctx.fillRect(hash(i, seed, 2) * FW, hash(i, seed, 3) * FW, size, size);
    }
  }

  /** Escorridos de chuva/ferrugem que descem de `y0`. */
  function streaks(ctx, seed, n, y0, color, maxLen) {
    for (let i = 0; i < n; i++) {
      const x = 4 + hash(i, seed, 4) * (FW - 8);
      const len = maxLen * (0.4 + hash(i, seed, 5) * 0.6);
      const w = 2 + hash(i, seed, 6) * 4;
      const g = ctx.createLinearGradient(0, y0, 0, y0 + len);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, y0, w, len);
    }
  }

  function wallTex(T, c) { return texture(T, c, true); }

  /** Janela com moldura, vidro escuro, divisórias e reflexo. */
  function windowPane(ctx, x, y, w, h, cols, rows, frame) {
    ctx.fillStyle = 'rgba(0,0,0,0.28)'; // sombra do vão
    ctx.fillRect(x - 2, y - 2, w + 6, h + 6);
    ctx.fillStyle = frame;
    ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, '#2c3a46');
    g.addColorStop(1, '#18222b');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(190,220,240,0.22)'; // reflexo diagonal
    ctx.beginPath();
    ctx.moveTo(x + w * 0.1, y + h);
    ctx.lineTo(x + w * 0.45, y);
    ctx.lineTo(x + w * 0.6, y);
    ctx.lineTo(x + w * 0.25, y + h);
    ctx.fill();
    ctx.fillStyle = frame;
    for (let i = 1; i < cols; i++) ctx.fillRect(x + (w * i) / cols - 1.5, y, 3, h);
    for (let j = 1; j < rows; j++) ctx.fillRect(x, y + (h * j) / rows - 1.5, w, 3);
  }

  // Porto: painéis pré-moldados de concreto com juntas, parafusos e base.
  function portoWall(T, kind) {
    const { c, ctx } = wallCanvas('#d4d4d4');
    for (let i = 0; i < 2; i++) { // dois painéis por tile, tons levemente diferentes
      ctx.fillStyle = `rgba(${i ? 255 : 0},${i ? 255 : 0},${i ? 255 : 0},0.05)`;
      ctx.fillRect(i * 64, 0, 64, FW);
    }
    grain(ctx, 11, 700, 0.07);
    for (let i = 0; i < 40; i++) { // textura de forma (riscos verticais)
      ctx.fillStyle = 'rgba(0,0,0,0.035)';
      ctx.fillRect(hash(i, 12, 1) * FW, 0, 1, FW);
    }
    streaks(ctx, 13, 6, 4, 'rgba(40,36,30,0.22)', 70);
    for (const x of [0, 64]) { // juntas verticais
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.fillRect(x, 0, 2, FW);
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.fillRect(x + 2, 0, 1, FW);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; // junta horizontal (entre andares)
    ctx.fillRect(0, 0, FW, 2);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(0, 2, FW, 1);
    ctx.fillStyle = 'rgba(60,60,60,0.55)';
    for (const x of [7, 57, 71, 121]) for (const y of [9, 96]) ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
    if (kind === 1) {
      windowPane(ctx, 14, 30, 100, 30, 4, 1, '#e8e8e8');
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(10, 64, 108, 3); // peitoril
    } else if (kind === 2) {
      // Porta de enrolar (aço) com batentes zebrados.
      ctx.fillStyle = '#5a5e63';
      ctx.fillRect(26, 34, 76, 80);
      for (let y = 40; y < 114; y += 5) {
        ctx.fillStyle = 'rgba(255,255,255,0.32)';
        ctx.fillRect(30, y, 68, 2);
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.fillRect(30, y + 2, 68, 1);
      }
      ctx.fillStyle = '#a7abb0';
      ctx.fillRect(28, 34, 72, 7); // caixa da porta
      for (const x of [22, 100]) {
        ctx.fillStyle = '#e8e2c8';
        ctx.fillRect(x, 34, 6, 80);
        ctx.fillStyle = '#2a2a2a';
        for (let y = 36; y < 114; y += 10) ctx.fillRect(x, y, 6, 5);
      }
      ctx.fillStyle = '#f4f0dc'; // placa
      ctx.fillRect(48, 18, 32, 10);
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(52, 22, 24, 2);
    }
    ctx.fillStyle = '#9c9c9c'; // base (rodapé de concreto)
    ctx.fillRect(0, 114, FW, 14);
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.fillRect(0, 114, FW, 1);
    grime(ctx, 'rgba(40,30,20,0.3)', FW);
    return wallTex(T, c);
  }

  // Canal: tijolo aparente, janela de guilhotina, porta de madeira com
  // bandeira, cano de descida; embasamento de pedra.
  function canalWall(T, kind) {
    const { c, ctx } = wallCanvas('#e2e0dc');
    for (let row = 0; row < 14; row++) {
      const off = row % 2 ? 8 : 0;
      for (let i = -1; i < 9; i++) {
        const v = 160 + Math.floor(hash(i, row, 5) * 70);
        ctx.fillStyle = `rgb(${v},${v - 4},${v - 6})`;
        ctx.fillRect(i * 16 + off + 1, row * 8 + 1, 14, 6);
        ctx.fillStyle = 'rgba(255,255,255,0.15)';
        ctx.fillRect(i * 16 + off + 1, row * 8 + 1, 14, 1);
      }
    }
    grain(ctx, 21, 500, 0.08);
    if (kind === 1) {
      ctx.fillStyle = '#efece4'; // verga e peitoril de pedra
      ctx.fillRect(36, 14, 56, 7);
      windowPane(ctx, 42, 22, 44, 58, 2, 2, '#f4f4f0');
      ctx.fillStyle = '#efece4';
      ctx.fillRect(36, 82, 56, 6);
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(36, 88, 56, 2);
      ctx.fillStyle = 'rgba(90,140,70,0.85)'; // jardineira
      ctx.fillRect(40, 76, 48, 6);
      for (let i = 0; i < 10; i++) {
        ctx.fillStyle = hash(i, 22, 1) < 0.5 ? 'rgba(210,80,90,0.9)' : 'rgba(240,220,90,0.9)';
        ctx.fillRect(42 + hash(i, 22, 2) * 42, 72 + hash(i, 22, 3) * 4, 3, 3);
      }
    } else if (kind === 2) {
      ctx.fillStyle = '#efece4'; // arco de pedra
      ctx.beginPath();
      ctx.arc(64, 44, 26, Math.PI, 0);
      ctx.lineTo(90, 116);
      ctx.lineTo(38, 116);
      ctx.fill();
      ctx.fillStyle = '#26303a'; // bandeira (vidro em leque)
      ctx.beginPath();
      ctx.arc(64, 44, 20, Math.PI, 0);
      ctx.fill();
      ctx.strokeStyle = '#efece4';
      ctx.lineWidth = 2;
      for (let k = 1; k < 4; k++) {
        const a = Math.PI + (Math.PI * k) / 4;
        ctx.beginPath(); ctx.moveTo(64, 44); ctx.lineTo(64 + Math.cos(a) * 20, 44 + Math.sin(a) * 20); ctx.stroke();
      }
      ctx.fillStyle = '#3a4a44'; // porta de madeira pintada
      ctx.fillRect(44, 46, 40, 70);
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 2;
      ctx.strokeRect(49, 52, 13, 24); ctx.strokeRect(66, 52, 13, 24);
      ctx.strokeRect(49, 82, 13, 28); ctx.strokeRect(66, 82, 13, 28);
      ctx.fillStyle = '#e0c070';
      ctx.fillRect(76, 84, 3, 3); // maçaneta
    } else {
      ctx.fillStyle = '#3c4044'; // cano de descida com braçadeiras
      ctx.fillRect(108, 0, 6, FW);
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fillRect(109, 0, 1, FW);
      ctx.fillStyle = '#2a2d30';
      for (const y of [20, 64, 104]) ctx.fillRect(105, y, 12, 3);
      for (let i = 0; i < 26; i++) { // musgo/hera num canto
        ctx.fillStyle = hash(i, 23, 1) < 0.5 ? 'rgba(70,110,50,0.55)' : 'rgba(100,140,60,0.5)';
        ctx.beginPath();
        ctx.arc(8 + hash(i, 23, 2) * 30, 70 + hash(i, 23, 3) * 44, 3 + hash(i, 23, 4) * 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = '#b4aea4'; // embasamento de pedra
    ctx.fillRect(0, 116, FW, 12);
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(i * 22 + (hash(i, 24, 1) * 6 | 0), 116, 1.5, 12);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(0, 116, FW, 1);
    grime(ctx, 'rgba(30,45,30,0.35)', FW);
    return wallTex(T, c);
  }

  // Refinaria: chapa ondulada com emenda rebitada, ferrugem e rodapé sujo;
  // variações com veneziana + placa de aviso e com porta de correr.
  function refinariaWall(T, kind) {
    const { c, ctx } = wallCanvas('#dcdcdc');
    for (let x = 0; x < FW; x += 8) { // ondas: sombreado suave
      const g = ctx.createLinearGradient(x, 0, x + 8, 0);
      g.addColorStop(0, 'rgba(255,255,255,0.22)');
      g.addColorStop(0.5, 'rgba(0,0,0,0.16)');
      g.addColorStop(1, 'rgba(255,255,255,0.22)');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, 8, FW);
    }
    grain(ctx, 31, 400, 0.06);
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; // emenda horizontal com rebites
    ctx.fillRect(0, 62, FW, 3);
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.fillRect(0, 65, FW, 1);
    ctx.fillStyle = 'rgba(70,70,70,0.7)';
    for (let x = 4; x < FW; x += 16) { ctx.fillRect(x, 58, 2, 2); ctx.fillRect(x, 68, 2, 2); }
    streaks(ctx, 32, 7, 0, 'rgba(140,62,20,0.45)', 50);
    streaks(ctx, 33, 5, 66, 'rgba(140,62,20,0.4)', 40);
    if (kind === 1) {
      ctx.fillStyle = '#5c5f62'; // veneziana
      ctx.fillRect(18, 18, 48, 32);
      for (let y = 21; y < 48; y += 5) {
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillRect(20, y, 44, 2);
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.fillRect(20, y + 2, 44, 2);
      }
      ctx.fillStyle = '#f2c230'; // placa de aviso (triângulo)
      ctx.beginPath(); ctx.moveTo(96, 16); ctx.lineTo(114, 46); ctx.lineTo(78, 46); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#1e1e1e';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = '#1e1e1e';
      ctx.fillRect(94.5, 25, 3, 11);
      ctx.fillRect(94.5, 39, 3, 3);
      ctx.fillStyle = '#2e3236'; // tubo descendo pela parede
      ctx.fillRect(44, 50, 7, 78);
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fillRect(45, 50, 1.5, 78);
    } else if (kind === 2) {
      ctx.fillStyle = '#8a8e92'; // porta de correr com trilho e travessa em X
      ctx.fillRect(22, 26, 84, 90);
      for (let x = 22; x < 106; x += 6) {
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.fillRect(x, 26, 2, 90);
      }
      ctx.strokeStyle = '#5a5e62';
      ctx.lineWidth = 5;
      ctx.strokeRect(24, 28, 80, 86);
      ctx.beginPath(); ctx.moveTo(26, 30); ctx.lineTo(102, 112); ctx.moveTo(102, 30); ctx.lineTo(26, 112); ctx.stroke();
      ctx.fillStyle = '#2e3134';
      ctx.fillRect(14, 20, 100, 5); // trilho
      ctx.fillStyle = 'rgba(140,62,20,0.35)';
      ctx.fillRect(22, 104, 84, 12);
    }
    ctx.fillStyle = 'rgba(60,40,25,0.55)'; // rodapé sujo de areia e óleo
    ctx.fillRect(0, 118, FW, 10);
    grime(ctx, 'rgba(90,60,30,0.4)', FW);
    return wallTex(T, c);
  }

  // Telhados (emendam de um tile para o outro).
  function portoRoof(T) { // manta asfáltica em faixas, com remendos e cascalho
    const { c, ctx } = wallCanvas('#c6c6c6');
    for (let b = 0; b < 4; b++) {
      const v = (hash(b, 41, 1) - 0.5) * 0.1;
      ctx.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`;
      ctx.fillRect(0, b * 32, FW, 32);
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; // sobreposição da manta
      ctx.fillRect(0, b * 32 + 30, FW, 2);
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fillRect(0, b * 32 + 29, FW, 1);
    }
    grain(ctx, 42, 900, 0.1, 1.5);
    ctx.fillStyle = 'rgba(0,0,0,0.12)'; // remendos
    ctx.fillRect(20, 40, 26, 18);
    ctx.fillRect(78, 84, 30, 14);
    ctx.strokeStyle = 'rgba(0,0,0,0.2)';
    ctx.lineWidth = 1;
    ctx.strokeRect(20.5, 40.5, 26, 18);
    ctx.strokeRect(78.5, 84.5, 30, 14);
    blot(ctx, 92, 30, 18, 'rgba(40,40,40,0.18)'); // mancha d'água parada
    return texture(T, c, true);
  }

  function canalRoof(T) { // ardósia em escamas sobrepostas, com musgo
    const { c, ctx } = wallCanvas('#9a9a9a');
    for (let row = 0; row < 11; row++) {
      const off = row % 2 ? 8 : 0;
      for (let i = -1; i < 9; i++) {
        const v = 128 + Math.floor(hash(i, row, 6) * 60);
        const x = i * 16 + off;
        const y = row * 12 - 2;
        ctx.fillStyle = `rgb(${v},${v},${v + 4})`;
        ctx.fillRect(x + 1, y, 14, 14);
        ctx.fillStyle = 'rgba(0,0,0,0.35)'; // sombra da fiada de cima
        ctx.fillRect(x + 1, y + 12, 14, 2);
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        ctx.fillRect(x + 1, y, 14, 1);
      }
    }
    for (let i = 0; i < 10; i++) {
      blot(ctx, 10 + hash(i, 43, 1) * 108, 10 + hash(i, 43, 2) * 108, 5 + hash(i, 43, 3) * 7, 'rgba(80,125,55,0.5)');
    }
    grain(ctx, 44, 400, 0.08);
    return texture(T, c, true);
  }

  // Selva: muro de pedra irregular, com musgo no alto e cipó escorrendo.
  function selvaWall(T, kind) {
    const { c, ctx } = wallCanvas('#c8cbc6');
    let y = 0;
    for (let row = 0; y < FW; row++) {
      const h = 14 + Math.floor(hash(row, 1, 140) * 10);
      let x = -Math.floor(hash(row, 2, 140) * 20);
      for (let i = 0; x < FW; i++) {
        const w = 18 + Math.floor(hash(i, row, 141) * 22);
        const v = 150 + Math.floor(hash(i, row, 142) * 60);
        ctx.fillStyle = `rgb(${v},${v + 3},${v - 2})`;
        ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        ctx.fillRect(x + 1, y + 1, w - 2, 1.5);
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.fillRect(x + 1, y + h - 2.5, w - 2, 1.5);
        x += w;
      }
      y += h;
    }
    grain(ctx, 51, 600, 0.08);
    // Musgo: forte no alto, manchas pelas juntas e na base (umidade).
    for (let i = 0; i < 46; i++) {
      const my = Math.pow(hash(i, 52, 1), 1.9) * FW;
      ctx.fillStyle = pick(['rgba(78,128,56,0.8)', 'rgba(60,108,44,0.8)', 'rgba(104,150,70,0.7)', 'rgba(48,92,38,0.85)'], hash(i, 52, 2));
      ctx.beginPath();
      ctx.ellipse(hash(i, 52, 3) * FW, my, 4 + hash(i, 52, 4) * 10, 2.5 + hash(i, 52, 5) * 6, hash(i, 52, 6) * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 10; i++) blot(ctx, hash(i, 53, 1) * FW, FW - 4, 14 + hash(i, 53, 2) * 10, 'rgba(40,70,30,0.45)');
    streaks(ctx, 54, 8, 0, 'rgba(30,40,30,0.3)', 90); // escorrido da chuva
    if (kind >= 1) { // cipó pendurado
      ctx.strokeStyle = 'rgba(52,96,40,0.95)';
      ctx.lineWidth = 2.2;
      for (let i = 0; i < (kind === 2 ? 5 : 3); i++) {
        let vx = 10 + hash(i, kind, 55) * (FW - 20);
        let vy = 0;
        const len = 40 + hash(i, kind, 56) * 70;
        ctx.beginPath();
        ctx.moveTo(vx, vy);
        while (vy < len) {
          vy += 6;
          vx += (hash(i, Math.floor(vy), 57) - 0.5) * 5;
          ctx.lineTo(vx, vy);
          if (hash(i, Math.floor(vy), 58) < 0.45) {
            ctx.fillStyle = hash(i, Math.floor(vy), 59) < 0.5 ? '#4f8f3a' : '#3d7a30';
            ctx.fillRect(vx - 3, vy - 2, 4, 3);
          }
        }
        ctx.stroke();
      }
    }
    if (kind === 2) { // raiz saindo da junta e samambaia na base
      ctx.strokeStyle = 'rgba(92,62,36,0.9)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(30, FW); ctx.quadraticCurveTo(44, FW - 30, 70, FW - 36); ctx.stroke();
      ctx.fillStyle = '#3f7a30';
      for (let i = 0; i < 9; i++) {
        ctx.beginPath();
        ctx.ellipse(86 + (i - 4) * 4, FW - 8 - Math.abs(i - 4) * 2, 2.5, 9, (i - 4) * 0.28, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return wallTex(T, c);
  }

  function selvaRoof(T) { // topo do muro: pedra com tapete de musgo e folhas
    const { c, ctx } = wallCanvas('#a9b0aa');
    grain(ctx, 61, 500, 0.1, 2);
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = pick(['#6fa052', '#5f8f45', '#8fb86d', '#4c7d38'], hash(i, 62, 1));
      ctx.beginPath();
      ctx.ellipse(hash(i, 62, 2) * FW, hash(i, 62, 3) * FW, 5 + hash(i, 62, 4) * 14, 4 + hash(i, 62, 5) * 9, hash(i, 62, 6) * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 8; i++) blot(ctx, hash(i, 63, 1) * FW, hash(i, 63, 2) * FW, 10, 'rgba(20,30,25,0.35)'); // água empoçada
    return texture(T, c, true);
  }

  function refinariaRoof(T) { // telha de aço ondulada com emenda, ferrugem e areia acumulada
    const { c, ctx } = wallCanvas('#cbcbcb');
    for (let x = 0; x < FW; x += 8) {
      const g = ctx.createLinearGradient(x, 0, x + 8, 0);
      g.addColorStop(0, 'rgba(255,255,255,0.2)');
      g.addColorStop(0.5, 'rgba(0,0,0,0.18)');
      g.addColorStop(1, 'rgba(255,255,255,0.2)');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, 8, FW);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(0, 62, FW, 3);
    ctx.fillStyle = 'rgba(70,70,70,0.6)';
    for (let x = 4; x < FW; x += 16) ctx.fillRect(x, 60, 2, 2);
    for (let i = 0; i < 6; i++) {
      blot(ctx, 12 + hash(i, 45, 1) * 104, 12 + hash(i, 45, 2) * 104, 8 + hash(i, 45, 3) * 10, 'rgba(140,62,20,0.35)');
    }
    for (let i = 0; i < 4; i++) {
      blot(ctx, 16 + hash(i, 46, 1) * 96, 16 + hash(i, 46, 2) * 96, 14 + hash(i, 46, 3) * 10, 'rgba(235,200,150,0.3)');
    }
    grain(ctx, 47, 500, 0.07);
    return texture(T, c, true);
  }

  const THEMES = {
    porto: {
      floor: {
        '.': PAINT.concrete([108, 111, 114]),
        ',': PAINT.asphalt([60, 63, 68]),
        '=': PAINT.plate([86, 92, 100]),
        '~': PAINT.dirt([94, 77, 58]),
      },
      solidFloor: '#1b2026',
      siteLetter: 'rgba(240,196,64,0.32)',
      arrow: 'rgba(235,235,225,0.55)',
      lampPool: 'rgba(255,190,110,0.2)',
      lampColor: 0xffe2a8,
      lampGlow: 0xffb766,
      buildingColors: [0x8e949b, 0xa8775d, 0x6f8f92, 0xbcae92, 0x7f829e, 0x93a37a, 0x9c8a7a],
      facade: portoWall,
      roofTex: portoRoof,
      coping: 0xb9bdc2,
      crate: (T) => TEX.crate(T, '#b8894f', '#7a5428'),
      barrel: (T) => TEX.drum(T, false),
      barrelColors: [0xb8402e, 0x2e6fb8, 0xd6a82a, 0x3d8a4a],
      barrelLid: 0x9a9a9a,
      containerColors: CONTAINER_COLORS,
      roof: roofPorto,
      exterior: exteriorPorto,
      smoke: { color: 0xdfe6ee, opacity: 0.4 },
      birds: { n: 5, color: 0xf2f2f2, scale: 1, h: 4.5, speed: 1 },
      dust: { n: 260, color: 0xfff4dc, opacity: 0.35 },
      ambience: {
        background: 0x101820, sky: 0xe4ecff, ground: 0x2f3540, hemi: 1.55,
        sun: 0xfff0da, sunIntensity: 1.35, sunPosition: [-6, 12, 4], fog: [0.02, 0.035, 0.06],
      },
    },
    canal: {
      floor: {
        '.': PAINT.cobble([122, 114, 104]),
        ',': PAINT.asphalt([50, 56, 58], { puddle: 0.09, crack: 0.05, puddleColor: 'rgba(30,58,56,0.65)', puddleShine: 'rgba(190,230,215,0.35)' }),
        '=': PAINT.plate([66, 94, 84], { rust: 0.1, rustColor: 'rgba(110,70,30,0.3)' }),
        '~': PAINT.grass([88, 82, 56]),
      },
      solidFloor: '#1d2220',
      siteLetter: 'rgba(250,236,200,0.3)',
      arrow: 'rgba(245,240,225,0.55)',
      lampPool: 'rgba(255,220,150,0.2)',
      lampColor: 0xfff0c8,
      lampGlow: 0xffd890,
      buildingColors: [0xb0553e, 0x9c4a3a, 0xc27b5a, 0x8a5a48, 0xc9ab84, 0xa86a50, 0x7f6a5c],
      facade: canalWall,
      roofTex: canalRoof,
      coping: 0xd2c9b6,
      crate: (T) => TEX.crate(T, '#97704a', '#5e4024'),
      barrel: TEX.woodBarrel,
      barrelColors: [0x9a6a42, 0x8a5c38, 0xa8784c],
      barrelLid: 0x7a5636,
      containerColors: [0x2f5a4a, 0x7a2e26, 0x3a4d6b, 0x8a6a2a, 0x4f6b3a],
      roof: roofCanal,
      exterior: exteriorCanal,
      smoke: { color: 0xb8bcc0, opacity: 0.45 },
      birds: { n: 4, color: 0x8a8f99, scale: 0.8, h: 3.6, speed: 1.3 },
      dust: { n: 180, color: 0xeaffd0, opacity: 0.3 },
      ambience: {
        background: 0x0d1918, sky: 0xd4eee4, ground: 0x2c3a30, hemi: 1.5,
        sun: 0xe9f1ff, sunIntensity: 1.2, sunPosition: [-4, 12, 6], fog: [0.02, 0.05, 0.05],
      },
    },
    refinaria: {
      floor: {
        '.': PAINT.concrete([150, 138, 118], { stainRate: 0.14, stain: 'rgba(18,14,10,0.38)' }),
        ',': PAINT.asphalt([76, 70, 64], { puddle: 0.02, puddleColor: 'rgba(16,12,10,0.7)', puddleShine: 'rgba(160,120,200,0.35)' }),
        '=': PAINT.plate([116, 94, 74], { rust: 0.3, rustColor: 'rgba(140,60,20,0.4)' }),
        '~': PAINT.sand([170, 134, 90]),
      },
      solidFloor: '#241c16',
      siteLetter: 'rgba(255,120,40,0.32)',
      arrow: 'rgba(255,238,215,0.55)',
      lampPool: 'rgba(255,150,60,0.22)',
      lampColor: 0xffc070,
      lampGlow: 0xff9a40,
      buildingColors: [0xd8cdb4, 0xb7a88a, 0xc56a3a, 0x9aa1a3, 0xe0b060, 0x8f8f86, 0xa8563a],
      facade: refinariaWall,
      roofTex: refinariaRoof,
      coping: 0x8d9296,
      crate: TEX.hazardCrate,
      barrel: (T) => TEX.drum(T, true),
      barrelColors: [0x222222, 0xb8402e, 0x2e6fb8, 0x3d6b3a],
      barrelLid: 0x6a6a6a,
      containerColors: [0xe07a2a, 0xe8e4da, 0x8a8f94, 0xb8402e, 0x3a6b8a],
      roof: roofRefinaria,
      exterior: exteriorRefinaria,
      smoke: { color: 0x9a9088, opacity: 0.4 },
      birds: { n: 3, color: 0x2a2420, scale: 1.7, h: 7.5, speed: 0.6 },
      dust: { n: 360, color: 0xffc890, opacity: 0.42 },
      ambience: {
        background: 0x1a110b, sky: 0xffe3c2, ground: 0x3d2b1c, hemi: 1.4,
        sun: 0xffb27a, sunIntensity: 1.6, sunPosition: [-10, 8, 2], fog: [0.06, 0.035, 0.02],
      },
    },
    selva: {
      kind: (c) => ({ g: 'g', T: 'g', D: 'g', s: 's', k: 'k', w: 'w' })[c] || '.',
      floor: {
        '.': PAINT.mud([104, 78, 52]),
        g: PAINT.jungle([56, 90, 42]),
        s: PAINT.riverbed([96, 82, 58], { stones: 16 }),
        w: PAINT.riverbed([40, 74, 80], { weed: 'rgba(30,60,40,0.4)' }),
        k: PAINT.planks([130, 92, 56]),
      },
      solidFloor: '#263f20',
      solidPaint: PAINT.jungle([36, 62, 30]),
      spawnMarks: false,
      puddles: { on: '.g', rate: 0.16, color: 'rgba(84,104,108,0.85)', shine: 'rgba(205,225,232,0.45)' },
      wet: true,
      garden: true,
      wallH: 1.25,
      ivy: 0.5,
      siteLetter: 'rgba(255,225,190,0.34)',
      arrow: 'rgba(245,235,215,0.55)',
      lampPool: 'rgba(255,200,120,0.2)',
      lampColor: 0xffe0a0,
      lampGlow: 0xffc070,
      buildingColors: [0x9aa39a, 0x8f9a90, 0xa3aaa0, 0x8a948c, 0x98a294],
      facade: selvaWall,
      roofTex: selvaRoof,
      coping: 0x7f9a6e,
      crate: (T) => TEX.crate(T, '#8f6c44', '#523820'),
      barrel: (T) => TEX.drum(T, false),
      barrelColors: [0x5a6a3a],
      barrelLid: 0x55603a,
      containerColors: [0x4f6b3a],
      roof: roofSelva,
      exterior: exteriorSelva,
      smoke: { color: 0xc8d2d0, opacity: 0.35 },
      birds: { n: 0, color: 0x2a2a2a, scale: 1, h: 5, speed: 1 },
      dust: { n: 0, color: 0xffffff, opacity: 0 },
      water: {
        deep: { base: '#2f6878', tint: 0xb2d8de, opacity: 0.84, y: 0.02, flow: [0.02, 0.012] },
        shallow: { base: '#4f8796', tint: 0x9fd0dc, opacity: 0.5, y: 0.03, flow: [0.01, 0.025] },
      },
      rain: { n: 1300, area: 34, top: 9, speed: [13, 18], wind: [0.9, 0.5], len: 0.5, color: 0xb4cad6, opacity: 0.5 },
      ambience: {
        background: 0x0b1411, sky: 0xbfd2d6, ground: 0x24301f, hemi: 1.3,
        sun: 0xc9d8e2, sunIntensity: 0.75, sunPosition: [-4, 12, 6], fog: [0.04, 0.07, 0.07],
      },
    },
  };

  function themeFor(world) {
    return (world.map && THEMES[world.map.id]) || THEMES.porto;
  }

  // ── Chuva ──────────────────────────────────────────────────────────
  /**
   * Chuva em volta do ponto que a câmera olha: riscos caindo e, onde cada
   * pingo bate, um efeito conforme o chão — anel na água (funda ou rasa) e
   * nas poças, respingo (anelzinho + gotinhas pulando) na terra, no mato,
   * nas tábuas e no alto dos muros. Pools fixos: sem alocar por quadro.
   * Devolve tick(dt, focus).
   */
  function buildRain(T, scene, world, theme, heightAt, waterAt, puddles, pr) {
    const o = theme.rain;
    const W = world.width;
    const H = world.height;
    const N = o.n;
    const AREA = o.area;
    const HALF = AREA / 2;
    let seed = 4242;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const groundAt = (x, z) => {
      const tx = Math.floor(x);
      const tz = Math.floor(z);
      if (tx < 0 || tz < 0 || tx >= W || tz >= H) return 0;
      const h = heightAt[tz * W + tx];
      return h > 0 ? h : waterAt(tx, tz) ? 0.03 : 0;
    };

    // Riscos: um segmento por pingo (topo atrás no vento, ponta embaixo).
    const drops = new Float32Array(N * 4); // x, y, z, velocidade
    const pos = new Float32Array(N * 6);
    let fx = W / 2;
    let fz = H / 2;
    for (let i = 0; i < N; i++) {
      drops[i * 4] = fx + (rnd() - 0.5) * AREA;
      drops[i * 4 + 1] = rnd() * o.top;
      drops[i * 4 + 2] = fz + (rnd() - 0.5) * AREA;
      drops[i * 4 + 3] = o.speed[0] + rnd() * (o.speed[1] - o.speed[0]);
    }
    const lineGeo = new T.BufferGeometry();
    lineGeo.setAttribute('position', new T.BufferAttribute(pos, 3));
    const lines = new T.LineSegments(lineGeo, new T.LineBasicMaterial({
      color: o.color, transparent: true, opacity: o.opacity, depthWrite: false,
    }));
    lines.frustumCulled = false;
    lines.renderOrder = 3;
    scene.add(lines);

    // Anéis (água e poças; e o anelzinho do respingo): instanciados, cor
    // aditiva que apaga até preto = some.
    const RINGS = 520;
    const ringGeo = new T.RingGeometry(0.9, 1, 24).rotateX(-Math.PI / 2);
    const ringMesh = new T.InstancedMesh(ringGeo, new T.MeshBasicMaterial({
      color: 0xffffff, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    }), RINGS);
    ringMesh.frustumCulled = false;
    ringMesh.renderOrder = 2;
    const ring = new Float32Array(RINGS * 6); // x, y, z, vida, duração, tamanho
    const zero = new T.Matrix4().makeScale(0, 0, 0);
    const col = new T.Color();
    for (let i = 0; i < RINGS; i++) { ringMesh.setMatrixAt(i, zero); ringMesh.setColorAt(i, col.setRGB(0, 0, 0)); }
    scene.add(ringMesh);
    let ringNext = 0;
    const addRing = (x, y, z, size, life) => {
      for (let k = 0; k < RINGS; k++) {
        const i = (ringNext + k) % RINGS;
        if (ring[i * 6 + 3] > 0) continue;
        ring.set([x, y, z, life, life, size], i * 6);
        ringNext = (i + 1) % RINGS;
        return;
      }
    };

    // Gotinhas do respingo: pontos que saltam e caem.
    const SPL = 700;
    const spl = new Float32Array(SPL * 7); // x, y, z, vx, vy, vz, vida
    const splPos = new Float32Array(SPL * 3);
    const splCol = new Float32Array(SPL * 3);
    const splGeo = new T.BufferGeometry();
    splGeo.setAttribute('position', new T.BufferAttribute(splPos, 3));
    splGeo.setAttribute('color', new T.BufferAttribute(splCol, 3));
    const splPts = new T.Points(splGeo, new T.PointsMaterial({
      size: 2.6 * pr, sizeAttenuation: false, map: softDot(T, 0.4), color: 0xd6e8f0, vertexColors: true,
      transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    }));
    splPts.frustumCulled = false;
    splPts.renderOrder = 3;
    scene.add(splPts);
    let splNext = 0;
    const addSplash = (x, y, z) => {
      const n = 2 + Math.floor(rnd() * 3);
      for (let k = 0; k < n; k++) {
        const i = splNext;
        splNext = (splNext + 1) % SPL;
        const a = rnd() * Math.PI * 2;
        const sp = 0.5 + rnd() * 0.7;
        spl.set([x, y + 0.02, z, Math.cos(a) * sp, 1.4 + rnd() * 1.2, Math.sin(a) * sp, 0.22 + rnd() * 0.12], i * 7);
      }
    };

    // Onde o pingo caiu: água → anel grande; poça → anel médio; resto → respingo.
    const puddleAt = new Map();
    for (const p of puddles) puddleAt.set(Math.floor(p.z) * W + Math.floor(p.x), p);
    const land = (x, y, z) => {
      const tx = Math.floor(x);
      const tz = Math.floor(z);
      const inside = tx >= 0 && tz >= 0 && tx < W && tz < H;
      const water = inside && waterAt(tx, tz);
      if (water) { addRing(x, y + 0.005, z, water === 'deep' ? 0.2 : 0.16, 0.6); return; }
      const p = inside && puddleAt.get(tz * W + tx);
      if (p && Math.hypot((x - p.x) / p.rx, (z - p.z) / p.rz) < 1) { addRing(x, 0.012, z, 0.13, 0.5); return; }
      if (rnd() < 0.55) {
        addSplash(x, y, z);
        if (rnd() < 0.5) addRing(x, y + 0.008, z, 0.07, 0.18);
      }
    };

    const m4 = new T.Matrix4();
    const wx = o.wind[0];
    const wz = o.wind[1];
    let puddleClock = 0;
    return (dt, focus) => {
      dt = Math.min(dt, 0.1);
      if (focus) { fx = focus.x; fz = focus.z; }
      // Pingos.
      for (let i = 0; i < N; i++) {
        const b = i * 4;
        let x = drops[b];
        let y = drops[b + 1];
        let z = drops[b + 2];
        const v = drops[b + 3];
        y -= v * dt;
        x += wx * dt;
        z += wz * dt;
        // Mantém a nuvem de chuva em volta do foco (embrulha nas bordas).
        if (x - fx > HALF) x -= AREA; else if (x - fx < -HALF) x += AREA;
        if (z - fz > HALF) z -= AREA; else if (z - fz < -HALF) z += AREA;
        const g = groundAt(x, z);
        if (y <= g) {
          land(x, g, z);
          x = fx + (rnd() - 0.5) * AREA;
          z = fz + (rnd() - 0.5) * AREA;
          y = o.top * (0.85 + rnd() * 0.15);
        }
        drops[b] = x;
        drops[b + 1] = y;
        drops[b + 2] = z;
        const k = o.len / v;
        const p = i * 6;
        pos[p] = x - wx * k; pos[p + 1] = y + o.len; pos[p + 2] = z - wz * k;
        pos[p + 3] = x; pos[p + 4] = y; pos[p + 5] = z;
      }
      lineGeo.attributes.position.needsUpdate = true;
      // Poças sempre tremendo (além dos pingos que acertam em cheio).
      puddleClock += dt * 18;
      while (puddleClock >= 1 && puddles.length) {
        puddleClock -= 1;
        const p = puddles[Math.floor(rnd() * puddles.length)];
        if (Math.abs(p.x - fx) > HALF || Math.abs(p.z - fz) > HALF) continue;
        addRing(p.x + (rnd() - 0.5) * p.rx, 0.012, p.z + (rnd() - 0.5) * p.rz, 0.1 + rnd() * 0.05, 0.5);
      }
      // Anéis abrindo e sumindo.
      for (let i = 0; i < RINGS; i++) {
        const r = i * 6;
        if (ring[r + 3] <= 0) continue;
        ring[r + 3] -= dt;
        if (ring[r + 3] <= 0) {
          ringMesh.setMatrixAt(i, zero);
          ringMesh.setColorAt(i, col.setRGB(0, 0, 0));
          continue;
        }
        const k = 1 - ring[r + 3] / ring[r + 4];
        const sc = ring[r + 5] * (0.15 + 0.85 * Math.sqrt(k));
        m4.makeScale(sc, 1, sc);
        m4.setPosition(ring[r], ring[r + 1], ring[r + 2]);
        ringMesh.setMatrixAt(i, m4);
        const a = Math.pow(1 - k, 1.4) * 0.42;
        ringMesh.setColorAt(i, col.setRGB(a * 0.85, a * 0.95, a));
      }
      ringMesh.instanceMatrix.needsUpdate = true;
      ringMesh.instanceColor.needsUpdate = true;
      // Gotinhas.
      for (let i = 0; i < SPL; i++) {
        const q = i * 7;
        if (spl[q + 6] <= 0) { splCol[i * 3] = splCol[i * 3 + 1] = splCol[i * 3 + 2] = 0; continue; }
        spl[q + 6] -= dt;
        spl[q + 4] -= 9.8 * dt;
        spl[q] += spl[q + 3] * dt;
        spl[q + 1] = Math.max(0.01, spl[q + 1] + spl[q + 4] * dt);
        spl[q + 2] += spl[q + 5] * dt;
        splPos[i * 3] = spl[q]; splPos[i * 3 + 1] = spl[q + 1]; splPos[i * 3 + 2] = spl[q + 2];
        const a = Math.max(0, Math.min(1, spl[q + 6] / 0.15));
        splCol[i * 3] = splCol[i * 3 + 1] = splCol[i * 3 + 2] = a;
      }
      splGeo.attributes.position.needsUpdate = true;
      splGeo.attributes.color.needsUpdate = true;
    };
  }

  // ── Montagem ───────────────────────────────────────────────────────
  function build(T, scene, world, opts) {
    const W = world.width;
    const H = world.height;
    const theme = themeFor(world);
    const solidAt = (x, y) => opts.isSolidTile(world, x, y);
    const charAt = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? '#' : world.rows[y][x]);
    const pr = opts.pixelRatio || 1;
    const updaters = [];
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
    /** Fumaça: sprites que sobem e somem a partir de cada fonte. */
    const smoke = (sources, o) => {
      if (!sources.length) return;
      const mat = new T.SpriteMaterial({ map: softDot(T, 0.5), color: o.color, transparent: true, depthWrite: false, opacity: 0 });
      const puffs = [];
      for (let i = 0; i < sources.length * o.per; i++) {
        const sp = new T.Sprite(mat.clone());
        sp.visible = false;
        sp.userData = { life: 0, src: sources[i % sources.length], delay: i * (o.life / o.per) / sources.length };
        scene.add(sp);
        puffs.push(sp);
      }
      updaters.push((dt) => {
        for (const sp of puffs) {
          const u = sp.userData;
          if (u.delay > 0) { u.delay -= dt; continue; }
          if (u.life <= 0) { u.life = o.life; sp.visible = true; }
          u.life -= dt;
          const k = 1 - u.life / o.life;
          sp.position.set(u.src.x + k * o.drift[0], u.src.y + k * o.rise, u.src.z + k * o.drift[1]);
          sp.scale.setScalar(o.size[0] + k * (o.size[1] - o.size[0]));
          sp.material.opacity = o.opacity * Math.sin(Math.PI * Math.min(1, k));
          if (u.life <= 0) { sp.visible = false; u.delay = 0.4 + (sp.id % 5) * 0.3; }
        }
      });
    };
    const kit = {
      T, scene, W, H, points, smoke,
      beacons: [],
      boxes(list, mat) {
        const m = instanced(T, new T.BoxGeometry(1, 1, 1), mat || new T.MeshLambertMaterial(), list);
        if (m) scene.add(m);
        return m;
      },
      cyl(list, segs) {
        const m = instanced(T, new T.CylinderGeometry(0.5, 0.5, 1, segs || 12), new T.MeshLambertMaterial(), list);
        if (m) scene.add(m);
        return m;
      },
      /** Folhagem: bolas de folha (icosaedro) e folhas em leque (cone). */
      foliage(leaves, fronds) {
        const mat = new T.MeshLambertMaterial({ flatShading: true });
        const a = instanced(T, new T.IcosahedronGeometry(0.5, 0), mat, leaves || []);
        const b = instanced(T, new T.ConeGeometry(0.5, 1, 4), mat, fronds || []);
        if (a) scene.add(a);
        if (b) scene.add(b);
      },
      water(base, tint, sx, sz) {
        const tex = waterTexture(T, base);
        tex.repeat.set(30, 30);
        const water = new T.Mesh(new T.PlaneGeometry(240, 240), new T.MeshLambertMaterial({ map: tex, color: tint }));
        water.rotation.x = -Math.PI / 2;
        water.position.set(W / 2, -0.75, H / 2);
        scene.add(water);
        updaters.push((dt, t) => tex.offset.set((t * sx) % 1, (t * sz) % 1));
      },
    };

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
    const floorMap = paintFloor(T, world, solidAt, lamps, theme);
    // Chão molhado (chuva): brilho especular fraco.
    const floor = new T.Mesh(
      new T.PlaneGeometry(W, H),
      theme.wet
        ? new T.MeshPhongMaterial({ map: floorMap, shininess: 22, specular: 0x1c2a2a })
        : new T.MeshLambertMaterial({ map: floorMap }),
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
        // Selva: só a casca vira muro; o miolo é canteiro no chão (árvores).
        if (theme.garden && d >= 2) continue;
        const extra = [0, 0.45, 0.9, 1.5][Math.floor(hash(bx, by, 70) * 4)];
        const h = theme.wallH || (d <= 1 ? 1.15 : 1.15 + extra * Math.min(1, (d - 1) / 2));
        heightAt[y * W + x] = h;
        // Cor por prédio (lote), não por tile: o detalhe vem da textura.
        const base = new T.Color(pick(theme.buildingColors, hash(bx, by, 71)));
        base.multiplyScalar(0.94 + hash(bx, by, 72) * 0.1);
        const r = hash(x, y, 73);
        const kind = r < FACADE_PICK[0] ? 0 : r < FACADE_PICK[1] ? 1 : 2;
        buildings.push({ x: x + 0.5, y: h / 2, z: y + 0.5, w: 1, h, d: 1, color: base.getHex(), kind, tx: x, ty: y });
      }
    }
    // Um lote instanciado por (fachada, altura): a altura define quantas
    // vezes a fachada repete na vertical (um andar = 1,15 m), sem esticar.
    const roofMat = new T.MeshLambertMaterial({ map: theme.roofTex(T) });
    const sideMats = [0, 1, 2].map((k) => new T.MeshLambertMaterial({ map: theme.facade(T, k) }));
    const boxByHeight = new Map();
    const boxFor = (h) => {
      const key = h.toFixed(3);
      if (!boxByHeight.has(key)) {
        const geo = new T.BoxGeometry(1, 1, 1);
        const uv = geo.attributes.uv;
        // Faces laterais (+x, −x, +z, −z): 4 vértices cada, nos grupos 0, 1, 4 e 5.
        for (const face of [0, 1, 4, 5]) {
          for (let v = face * 4; v < face * 4 + 4; v++) uv.setY(v, uv.getY(v) * (h / 1.15));
        }
        uv.needsUpdate = true;
        boxByHeight.set(key, geo);
      }
      return boxByHeight.get(key);
    };
    const groups = new Map();
    for (const b of buildings) {
      const key = b.kind + ':' + b.h.toFixed(3);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(b);
    }
    for (const list of groups.values()) {
      const side = sideMats[list[0].kind];
      const m = instanced(T, boxFor(list[0].h), [side, side, roofMat, roofMat, side, side], list);
      if (m) scene.add(m);
    }

    // Parapeito: arremate fino em volta do telhado, onde o vizinho não é
    // prédio ou é mais baixo. Fica dentro do tile (nunca sobre o chão).
    const coping = [];
    const PW = 0.07;
    for (const b of buildings) {
      const { tx, ty, h } = b;
      const lower = (nx, ny) => nx < 0 || ny < 0 || nx >= W || ny >= H ||
        charAt(nx, ny) !== '#' || heightAt[ny * W + nx] < h - 0.01;
      const color = new T.Color(theme.coping).lerp(new T.Color(b.color), 0.25).getHex();
      const y = h + 0.035;
      if (lower(tx, ty - 1)) coping.push({ x: tx + 0.5, y, z: ty + PW / 2, w: 1, h: 0.07, d: PW, color });
      if (lower(tx, ty + 1)) coping.push({ x: tx + 0.5, y, z: ty + 1 - PW / 2, w: 1, h: 0.07, d: PW, color });
      if (lower(tx - 1, ty)) coping.push({ x: tx + PW / 2, y, z: ty + 0.5, w: PW, h: 0.07, d: 1, color });
      if (lower(tx + 1, ty)) coping.push({ x: tx + 1 - PW / 2, y, z: ty + 0.5, w: PW, h: 0.07, d: 1, color });
    }
    kit.boxes(coping);

    // Cobertura que bloqueia: caixas, barris e contêineres (enchem ~90% do tile).
    const crates = [];
    const barrels = [];
    const containers = [];
    const logs = [];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const ch = charAt(x, y);
        if (ch === 'x') {
          const tint = new T.Color(0xffffff).multiplyScalar(0.85 + hash(x, y, 80) * 0.2).getHex();
          crates.push({ x: x + 0.5, y: 0.43, z: y + 0.5, w: 0.92, h: 0.86, d: 0.92, ry: (hash(x, y, 81) - 0.5) * 0.12, color: tint });
          if (hash(x, y, 82) < 0.3) {
            crates.push({ x: x + 0.5, y: 1.13, z: y + 0.5, w: 0.62, h: 0.54, d: 0.62, ry: hash(x, y, 83) * 1.2, color: tint });
          }
        } else if (ch === 'l' && charAt(x - 1, y) !== 'l' && charAt(x, y - 1) !== 'l') {
          // Tronco caído: vizinhos 'l' viram um tronco só (deitado no eixo da fila).
          const horiz = charAt(x + 1, y) === 'l' || (charAt(x, y + 1) !== 'l' && hash(x, y, 86) < 0.5);
          let len = 1;
          while (charAt(horiz ? x + len : x, horiz ? y : y + len) === 'l') len++;
          logs.push({ x, y, len, horiz });
        } else if (ch === 'o') {
          barrels.push({ x: x + 0.5, y: 0.48, z: y + 0.5, w: 0.84, h: 0.96, d: 0.84, color: pick(theme.barrelColors, hash(x, y, 84)) });
        } else if (ch === 'n') {
          // Contêineres vizinhos formam um só (mesma cor).
          let ax = x;
          let ay = y;
          while (charAt(ax - 1, ay) === 'n') ax--;
          while (charAt(ax, ay - 1) === 'n') ay--;
          containers.push({ x: x + 0.5, y: 0.66, z: y + 0.5, w: 1, h: 1.32, d: 1, color: pick(theme.containerColors, hash(ax, ay, 85)) });
        }
      }
    }
    const crateMesh = instanced(T, new T.BoxGeometry(1, 1, 1), new T.MeshLambertMaterial({ map: theme.crate(T) }), crates);
    if (crateMesh) scene.add(crateMesh);
    const barrelSide = new T.MeshLambertMaterial({ map: theme.barrel(T) });
    const barrelLid = new T.MeshLambertMaterial({ color: theme.barrelLid });
    const barrelMesh = instanced(T, new T.CylinderGeometry(0.5, 0.5, 1, 14), [barrelSide, barrelLid, barrelLid], barrels);
    if (barrelMesh) scene.add(barrelMesh);
    if (logs.length) {
      const trunks = [];
      const moss = [];
      const twigs = [];
      for (const L of logs) {
        const len = L.len + 0.12;
        const cx = L.horiz ? L.x + L.len / 2 : L.x + 0.5;
        const cz = L.horiz ? L.y + 0.5 : L.y + L.len / 2;
        trunks.push({ x: cx, y: 0.36, z: cz, w: 0.74, h: len, d: 0.74, rz: L.horiz ? Math.PI / 2 : 0, rx: L.horiz ? 0 : Math.PI / 2,
          ry: L.horiz ? (hash(L.x, L.y, 87) - 0.5) * 0.06 : 0, color: 0xffffff });
        moss.push({ x: cx + (L.horiz ? (hash(L.x, L.y, 88) - 0.5) * 0.3 : 0), y: 0.7, z: cz + (L.horiz ? 0 : (hash(L.x, L.y, 88) - 0.5) * 0.3),
          w: L.horiz ? len * 0.55 : 0.42, h: 0.12, d: L.horiz ? 0.42 : len * 0.55, color: pick(LEAF_GREENS, hash(L.x, L.y, 89)) });
        const along = len * 0.25;
        twigs.push({ x: cx + (L.horiz ? along : 0.12), y: 0.8, z: cz + (L.horiz ? 0.12 : along), w: 0.12, h: 0.55, d: 0.12,
          rz: L.horiz ? -0.7 : 0, rx: L.horiz ? 0 : 0.7, color: 0x6b4529 });
      }
      const bark = new T.MeshLambertMaterial({ map: TEX.bark(T) });
      const rings = new T.MeshLambertMaterial({ map: TEX.logEnd(T) });
      const logMesh = instanced(T, new T.CylinderGeometry(0.47, 0.5, 1, 14), [bark, rings, rings], trunks);
      scene.add(logMesh);
      kit.cyl(twigs, 6);
      kit.foliage(moss, []);
    }
    const contSide = new T.MeshLambertMaterial({ map: TEX.ribs(T, true, '#e8e8e8') });
    const contTop = new T.MeshLambertMaterial({ map: TEX.ribs(T, false, '#d0d0d0') });
    const contMesh = instanced(T, new T.BoxGeometry(1, 1, 1), [contSide, contSide, contTop, contTop, contSide, contSide], containers);
    if (contMesh) scene.add(contMesh);

    // Enfeites de telhado do tema.
    const roof = { boxes: [], cyl: [], fans: [], beacons: kit.beacons, vents: [], flames: [], leaves: [], fronds: [] };
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const d = dist[y * W + x];
        if (charAt(x, y) !== '#' || d < 2) continue;
        theme.roof({ cx: x + 0.5, cz: y + 0.5, h: heightAt[y * W + x], d, r: hash(x, y, 90), x, y }, roof);
      }
    }
    // Selva: musgo e folhagem caindo por cima da casca dos muros.
    if (theme.ivy) {
      for (const b of buildings) {
        if (hash(b.tx, b.ty, 157) >= theme.ivy) continue;
        roof.leaves.push({
          x: b.x + (hash(b.tx, b.ty, 158) - 0.5) * 0.4, y: b.h + 0.09, z: b.z + (hash(b.tx, b.ty, 159) - 0.5) * 0.4,
          w: 0.56 + hash(b.tx, b.ty, 160) * 0.3, h: 0.22, d: 0.56 + hash(b.tx, b.ty, 161) * 0.3, ry: hash(b.tx, b.ty, 162) * 3,
          color: pick(LEAF_GREENS, hash(b.tx, b.ty, 163)),
        });
      }
    }
    kit.boxes(roof.boxes);
    kit.cyl(roof.cyl, 12);
    kit.foliage(roof.leaves, roof.fronds);

    // Água (Selva): lâmina animada sobre o leito pintado. Funda quase
    // opaca; rasa deixa ver o lodo (e os pés de quem atravessa).
    const waterAt = (x, y) => { const c = charAt(x, y); return c === 'w' ? 'deep' : c === 's' ? 'shallow' : null; };
    if (theme.water) {
      for (const kind of ['deep', 'shallow']) {
        const o = theme.water[kind];
        const pos = [];
        const uv = [];
        const idx = [];
        for (let y = 0; y < H; y++) {
          for (let x = 0; x < W; x++) {
            if (waterAt(x, y) !== kind) continue;
            const n = pos.length / 3;
            pos.push(x, o.y, y, x + 1, o.y, y, x + 1, o.y, y + 1, x, o.y, y + 1);
            uv.push(x / 3, -y / 3, (x + 1) / 3, -y / 3, (x + 1) / 3, -(y + 1) / 3, x / 3, -(y + 1) / 3);
            idx.push(n, n + 2, n + 1, n, n + 3, n + 2);
          }
        }
        if (!pos.length) continue;
        const geo = new T.BufferGeometry();
        geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
        geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
        geo.setIndex(idx);
        geo.computeVertexNormals();
        const tex = waterTexture(T, o.base);
        const mesh = new T.Mesh(geo, new T.MeshPhongMaterial({
          map: tex, color: o.tint, transparent: true, opacity: o.opacity, shininess: 80, specular: 0x9fc4d6, depthWrite: false,
        }));
        mesh.renderOrder = 1;
        scene.add(mesh);
        updaters.push((dt, t) => tex.offset.set((t * o.flow[0]) % 1, (t * o.flow[1]) % 1));
      }
      // Vitórias-régias na água funda, longe das margens.
      const pads = [];
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          if (waterAt(x, y) !== 'deep' || hash(x, y, 170) > 0.12) continue;
          pads.push({ x: x + 0.3 + hash(x, y, 171) * 0.4, y: 0.035, z: y + 0.3 + hash(x, y, 172) * 0.4, w: 0.34, h: 0.02, d: 0.34, ry: hash(x, y, 173) * 6, color: 0x4f8f3a });
        }
      }
      if (pads.length) scene.add(instanced(T, new T.CylinderGeometry(0.5, 0.5, 1, 10, 1, false, 0.4, Math.PI * 1.8), new T.MeshLambertMaterial(), pads));
      // Guarda-corpo baixo nas pontes de tábuas, do lado da água funda.
      const rails = [];
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          if (charAt(x, y) !== 'k') continue;
          for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
            if (waterAt(x + dx, y + dy) !== 'deep') continue;
            const px = x + 0.5 + dx * 0.46;
            const pz = y + 0.5 + dy * 0.46;
            rails.push({ x: px, y: 0.42, z: pz, w: dx ? 0.08 : 1, h: 0.07, d: dx ? 1 : 0.08, color: 0x6b4529 });
            rails.push({ x: px, y: 0.21, z: pz, w: 0.09, h: 0.42, d: 0.09, color: 0x5a3a22 });
          }
        }
      }
      kit.boxes(rails);
    }
    // Poças: lâmina brilhante por cima da pintura (reflete a luz).
    const puddles = puddlesOf(world, solidAt, theme);
    if (puddles.length) {
      const gloss = instanced(T, new T.CircleGeometry(0.5, 16).rotateX(-Math.PI / 2),
        new T.MeshPhongMaterial({ color: 0x70868e, shininess: 90, specular: 0x9fb6c0, transparent: true, opacity: 0.35, depthWrite: false }),
        puddles.map((p) => ({ x: p.x, y: 0.006, z: p.z, w: p.rx * 2, h: 1, d: p.rz * 2, ry: -p.a })));
      scene.add(gloss);
    }
    const rain = theme.rain ? buildRain(T, scene, world, theme, heightAt, waterAt, puddles, pr) : null;

    // Exterior do tema (cais, canal, refinaria...).
    const before = scene.children.length;
    const exteriorUpdate = theme.exterior(kit);
    if (exteriorUpdate) updaters.push(exteriorUpdate);
    // Corte do lado da câmera: o que fica fora do mapa, entre a câmera e a
    // borda, e é alto a ponto de tapar a borda (guindaste, torre...) é
    // cortado por um plano inclinado na linha de visão. Só vale para o
    // exterior e só do lado da câmera (dois planos com clipIntersection:
    // corta onde está fora do mapa E alto demais).
    const cutPlanes = [new T.Plane(), new T.Plane()];
    const cutMats = new Set();
    for (const o of scene.children.slice(before)) {
      o.traverse((m) => {
        if (!m.material) return;
        for (const mat of Array.isArray(m.material) ? m.material : [m.material]) cutMats.add(mat);
      });
    }
    for (const mat of cutMats) {
      mat.clippingPlanes = cutPlanes;
      mat.clipIntersection = true;
    }
    const cutKey = { yaw: NaN, pitch: NaN };
    /** Ajusta o corte para a câmera (giro em radianos, inclinação em graus). */
    function cut(yaw, pitch) {
      if (cutKey.yaw === yaw && cutKey.pitch === pitch) return;
      cutKey.yaw = yaw;
      cutKey.pitch = pitch;
      const ux = Math.sin(yaw); // do alvo para a câmera, no chão
      const uz = Math.cos(yaw);
      const cx = W / 2;
      const cz = H / 2;
      const edge = Math.abs(ux) * (W / 2) + Math.abs(uz) * (H / 2); // borda do mapa nessa direção
      const k = cx * ux + cz * uz + edge;
      const tan = Math.tan((Math.max(15, Math.min(89, pitch)) * Math.PI) / 180);
      const margin = 1.2; // até 1,2 m de altura nunca corta (muro baixo, chão, barco)
      // Fica onde y ≤ (distância para fora da borda) · tan(inclinação) + margem.
      cutPlanes[0].normal.set(tan * ux, -1, tan * uz);
      cutPlanes[0].constant = margin - tan * k;
      cutPlanes[0].normalize();
      // ...ou onde ainda está do lado de dentro da borda.
      cutPlanes[1].normal.set(-ux, 0, -uz);
      cutPlanes[1].constant = k;
      cutPlanes[1].normalize();
    }

    // Ventoinhas (giram), luminárias e antenas (brilho aditivo, sem luzes reais).
    const m4 = new T.Matrix4();
    const q = new T.Quaternion();
    const e = new T.Euler();
    const v = new T.Vector3();
    const one = new T.Vector3(1, 1, 1);
    if (roof.fans.length) {
      const fans = new T.InstancedMesh(new T.BoxGeometry(0.46, 0.03, 0.08), new T.MeshLambertMaterial({ color: 0x3b3f44 }), roof.fans.length * 2);
      // Matrizes mudam todo frame: o volume calculado no 1º render ficaria velho.
      fans.frustumCulled = false;
      scene.add(fans);
      updaters.push((dt) => {
        roof.fans.forEach((f, i) => {
          f.a += f.s * dt;
          for (let k = 0; k < 2; k++) {
            q.setFromEuler(e.set(0, f.a + k * Math.PI / 2, 0));
            m4.compose(v.set(f.x, f.y, f.z), q, one);
            fans.setMatrixAt(i * 2 + k, m4);
          }
        });
        fans.instanceMatrix.needsUpdate = true;
      });
    }
    const lampMesh = instanced(T, new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ color: theme.lampColor }),
      lamps.map((l) => ({ x: l.lx, y: 0.92, z: l.lz, w: 0.26, h: 0.1, d: 0.14 })));
    if (lampMesh) scene.add(lampMesh);
    if (lamps.length) {
      const glow = points(lamps.map((l) => ({ x: l.lx, y: 0.95, z: l.lz })), theme.lampGlow, 64);
      updaters.push((dt, t) => {
        const c = glow.geometry.attributes.color;
        lamps.forEach((l, i) => {
          let k = 0.85 + 0.15 * Math.sin(t * 2 + i);
          if (l.flicker && Math.sin(t * 13 + i * 7) * Math.sin(t * 3.1 + i) > 0.55) k = 0.15;
          c.setXYZ(i, k, k, k);
        });
        c.needsUpdate = true;
      });
    }
    if (kit.beacons.length) {
      const beacons = points(kit.beacons, 0xff3020, 26);
      updaters.push((dt, t) => {
        const c = beacons.geometry.attributes.color;
        kit.beacons.forEach((b, i) => {
          const k = (t + b.p) % 1.6 < 0.5 ? 1 : 0.08;
          c.setXYZ(i, k, k, k);
        });
        c.needsUpdate = true;
      });
    }
    // Chaminés com chama nos telhados (Refinaria): pontos que tremulam.
    if (roof.flames.length) {
      const flames = points(roof.flames, 0xff8a30, 24);
      updaters.push((dt, t) => {
        const c = flames.geometry.attributes.color;
        roof.flames.forEach((f, i) => {
          const k = 0.7 + 0.3 * Math.sin(t * 12 + f.p) * Math.sin(t * 5.3 + f.p * 2);
          c.setXYZ(i, k, k * 0.9, k * 0.7);
        });
        c.needsUpdate = true;
      });
    }

    // Vapor/fumaça saindo de alguns exaustores e chaminés.
    smoke(roof.vents.filter((_, i) => i % 3 === 0).slice(0, 8), {
      color: theme.smoke.color, opacity: theme.smoke.opacity, per: 3, life: 2.2, rise: 1.1, drift: [0.5, -0.3], size: [0.25, 1.05],
    });

    // Pássaros circulando bem acima do mapa (gaivotas, pombos, urubus).
    const birds = theme.birds;
    const wingGeo = new T.BoxGeometry(0.42, 0.02, 0.14);
    wingGeo.translate(0.21, 0, 0);
    const birdMat = new T.MeshLambertMaterial({ color: birds.color });
    const birdList = [];
    for (let i = 0; i < birds.n; i++) {
      const g = new T.Group();
      const body = new T.Mesh(new T.BoxGeometry(0.1, 0.08, 0.32), birdMat);
      const l = new T.Mesh(wingGeo, birdMat);
      const r = new T.Mesh(wingGeo, birdMat);
      r.rotation.y = Math.PI;
      g.add(body, l, r);
      g.scale.setScalar(birds.scale);
      g.userData = {
        cx: 8 + hash(i, 1, 30) * (W - 16), cz: 4 + hash(i, 2, 30) * (H - 8),
        rad: 5 + hash(i, 3, 30) * 7, h: birds.h + hash(i, 4, 30) * 2,
        sp: (0.25 + hash(i, 5, 30) * 0.2) * birds.speed * (i % 2 ? 1 : -1),
        a: hash(i, 6, 30) * 6.28, l, r,
      };
      scene.add(g);
      birdList.push(g);
    }
    updaters.push((dt, t) => {
      for (const b of birdList) {
        const u = b.userData;
        u.a += u.sp * dt;
        b.position.set(u.cx + Math.cos(u.a) * u.rad, u.h + Math.sin(t * 0.7 + u.cz) * 0.3, u.cz + Math.sin(u.a) * u.rad);
        b.rotation.y = -u.a + (u.sp > 0 ? 0 : Math.PI);
        // Urubus planam (asa quase parada); os outros batem asa.
        const flap = Math.sin(t * 9 * birds.speed + u.cx) * (birds.speed < 1 ? 0.12 : 0.55);
        u.l.rotation.z = flap;
        u.r.rotation.z = -flap;
      }
    });

    // Portais: anel, disco girando, coluna de luz e faíscas subindo.
    const portalEnds = [];
    for (const pair of world.portals || []) for (const p of pair) portalEnds.push({ x: p.x + 0.5, z: p.y + 0.5 });
    const portals = portalEnds.map((p) => {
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
    if (portals.length) {
      const sparkList = [];
      for (let i = 0; i < portalEnds.length * 14; i++) {
        const p = portalEnds[i % portalEnds.length];
        sparkList.push({ x: p.x, y: hash(i, 1, 44) * 1.8, z: p.z, a: hash(i, 2, 44) * 6.28, r: 0.15 + hash(i, 3, 44) * 0.28, home: p });
      }
      const sparks = points(sparkList, 0xd8c0ff, 7);
      updaters.push((dt, t) => {
        for (const p of portals) {
          p.flash = Math.max(0, p.flash - dt * 2.2);
          p.disc.rotation.y = -t * 2.4;
          const pulse = 0.85 + 0.15 * Math.sin(t * 4);
          p.ring.scale.setScalar(pulse + p.flash * 0.6);
          p.col.scale.set(1 + p.flash * 0.5, 1 + p.flash * 0.6, 1 + p.flash * 0.5);
          p.col.material.opacity = 0.4 + 0.15 * Math.sin(t * 3) + p.flash * 0.5;
        }
        const sp = sparks.geometry.attributes.position;
        sparkList.forEach((k, i) => {
          k.y = (k.y + dt * (0.5 + (i % 5) * 0.12)) % 1.9;
          const ang = k.a + t * 1.5;
          sp.setXYZ(i, k.home.x + Math.cos(ang) * k.r, k.y, k.home.z + Math.sin(ang) * k.r);
        });
        sp.needsUpdate = true;
      });
    }

    // Poeira no ar (pontinhos à deriva; pólen no Canal, areia na Refinaria).
    const N = theme.dust.n;
    const dust = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      dust[i * 3] = hash(i, 1, 20) * W;
      dust[i * 3 + 1] = 0.3 + hash(i, 2, 20) * 2.2;
      dust[i * 3 + 2] = hash(i, 3, 20) * H;
    }
    const dustGeo = new T.BufferGeometry();
    dustGeo.setAttribute('position', new T.BufferAttribute(dust, 3));
    const dustPts = new T.Points(dustGeo, new T.PointsMaterial({
      size: 3 * pr, sizeAttenuation: false, map: glowTex, color: theme.dust.color, transparent: true,
      opacity: theme.dust.opacity, depthWrite: false, blending: T.AdditiveBlending,
    }));
    dustPts.frustumCulled = false;
    scene.add(dustPts);
    updaters.push((dt, t) => {
      const dp = dustGeo.attributes.position;
      for (let i = 0; i < N; i++) {
        let x = dp.getX(i) + Math.sin(t * 0.3 + i) * 0.004 + 0.003;
        let z = dp.getZ(i) + Math.cos(t * 0.25 + i * 1.7) * 0.004 + 0.0015;
        if (x > W) x -= W;
        if (z > H) z -= H;
        dp.setXYZ(i, x, dp.getY(i) + Math.sin(t * 0.5 + i * 0.37) * 0.0015, z);
      }
      dp.needsUpdate = true;
    });

    function update(dt, t, focus) {
      for (const u of updaters) u(dt, t);
      if (rain) rain(dt, focus);
    }

    /** Clarão num portal (alguém passou): o mais perto de (x, y). */
    function portalFlash(x, y) {
      let best = null;
      let bestD = 1.5;
      for (const p of portals) {
        const d = Math.hypot(p.g.position.x - x, p.g.position.z - y);
        if (d < bestD) { bestD = d; best = p; }
      }
      if (best) best.flash = 1;
    }

    return { update, portalFlash, cut, ambience: theme.ambience };
  }

  return Object.freeze({ build, hash, themes: Object.freeze(Object.keys(THEMES)) });
})();
