// Gera as miniaturas da seleção de mapa (assets/images/maps/map_<id>.png) a
// partir dos próprios mapas do jogo (assets/webview/domain/maps.js), numa vista isométrica achatada com
// as paredes em pé (o desenho fica aqui; o jogo só lê os PNGs). Rode depois de mudar um mapa:
//
//   npm i --no-save @napi-rs/canvas
//   node scripts/gerar_miniaturas_mapas.js
//
// Não é usado pelo app em tempo de execução; só gera os PNGs.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createCanvas } = require('@napi-rs/canvas');

const root = path.join(__dirname, '..', 'assets', 'webview');
const { simulationScripts, runScripts } = require('../test/webview/support/sources');
// Desenho isométrico da miniatura (roda no mesmo contexto da simulação: config/ e domain/).
const THUMB_CODE = String.raw`
const THUMB = {
  size: 150, // lado do minimapa na tela (px)
  scale: 6, // px por metro, ao longo da diagonal (≈ 25 m de mapa à vista)
  tilt: 0.62, // achatamento vertical da vista isométrica
  wallH: 0.55, // altura das paredes (m): baixa, para o chão aparecer
  res: 2, // resolução do desenho (tela retina)
  margin: 6,
  ox: 0, // deslocamento da vista (centro em quem a câmera segue)
  oy: 0,
};

/** Ponto do mundo no desenho do mapa inteiro (minimapBase), em px. */
function thumbPoint(x, y, h = 0) {
  return {
    x: THUMB.margin + ((x - y) / Math.SQRT2 + world.height / Math.SQRT2) * THUMB.scale,
    y: THUMB.margin + (THUMB.wallH * THUMB.scale) + ((x + y) / Math.SQRT2) * THUMB.scale * THUMB.tilt - h * THUMB.scale,
  };
}

function buildThumbnail() {
  const span = (world.width + world.height) / Math.SQRT2 * THUMB.scale;
  const c = document.createElement('canvas');
  const w = span + 2 * THUMB.margin;
  const h = span * THUMB.tilt + THUMB.wallH * THUMB.scale + 2 * THUMB.margin;
  c.width = Math.ceil(w * THUMB.res);
  c.height = Math.ceil(h * THUMB.res);
  const g = c.getContext('2d');
  g.scale(THUMB.res, THUMB.res);
  const solidAt = (x, y) => isSolidTile(world, x, y);
  const quad = (pts, fill) => {
    g.beginPath();
    g.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
    g.closePath();
    g.fillStyle = fill; g.fill();
    g.lineWidth = 0.6; g.strokeStyle = fill; g.stroke(); // sem frestas
  };
  // Chão.
  for (let ty = 0; ty < world.height; ty++) {
    for (let tx = 0; tx < world.width; tx++) {
      if (solidAt(tx, ty)) continue;
      const ch = world.rows[ty][tx];
      quad([thumbPoint(tx, ty), thumbPoint(tx + 1, ty), thumbPoint(tx + 1, ty + 1), thumbPoint(tx, ty + 1)],
        SITE_TILES.includes(ch) ? '#8a5034' : ch === '~' ? '#5a5242' : ch === 'P' ? '#6a4c9c'
          : ch === 'w' ? '#2f6f92' : ch === 's' ? '#5f93a6' : ch === 'k' ? '#7a5a3a' : ch === 'g' ? '#46603a' : '#4a5361');
    }
  }
  // Paredes em pé, de trás para a frente (a câmera olha de +x,+y). Só as
  // que encostam no chão: o miolo das paredes de fora fica vazio.
  const walls = [];
  for (let ty = 0; ty < world.height; ty++) {
    for (let tx = 0; tx < world.width; tx++) {
      if (!solidAt(tx, ty)) continue;
      let edge = false;
      for (let dy = -1; dy <= 1 && !edge; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = tx + dx; const ny = ty + dy;
          if (nx >= 0 && ny >= 0 && nx < world.width && ny < world.height && !solidAt(nx, ny)) { edge = true; break; }
        }
      }
      if (edge) walls.push({ tx, ty });
    }
  }
  walls.sort((a, b) => a.tx + a.ty - (b.tx + b.ty) || a.tx - b.tx);
  const H = THUMB.wallH;
  for (const { tx, ty } of walls) {
    const crate = world.rows[ty][tx] !== '#';
    const hh = crate ? H * 0.6 : H;
    const p = (x, y, z) => thumbPoint(x, y, z);
    // Face +x (direita, de frente para a câmera) e face +y (esquerda).
    quad([p(tx + 1, ty, 0), p(tx + 1, ty + 1, 0), p(tx + 1, ty + 1, hh), p(tx + 1, ty, hh)], crate ? '#5c4630' : '#56606e');
    quad([p(tx, ty + 1, 0), p(tx + 1, ty + 1, 0), p(tx + 1, ty + 1, hh), p(tx, ty + 1, hh)], crate ? '#4a3826' : '#454e5b');
    quad([p(tx, ty, hh), p(tx + 1, ty, hh), p(tx + 1, ty + 1, hh), p(tx, ty + 1, hh)], crate ? '#a07b4c' : '#8a96a6');
  }
  // Letras dos bomb sites.
  g.font = '700 11px "Chakra Petch", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const site of Object.keys(world.sites)) {
    const tiles = world.sites[site];
    if (!tiles || !tiles.length) continue;
    const cx = tiles.reduce((sum, t) => sum + t.x + 0.5, 0) / tiles.length;
    const cy = tiles.reduce((sum, t) => sum + t.y + 0.5, 0) / tiles.length;
    const pt = thumbPoint(cx, cy);
    g.lineWidth = 3; g.strokeStyle = '#0b0d10cc'; g.strokeText(site, pt.x, pt.y);
    g.fillStyle = '#ffd9c8'; g.fillText(site, pt.x, pt.y);
  }
  return c;
}

`;

const ctx = { console, Math, document: { createElement: () => createCanvas(10, 10) } };
vm.createContext(ctx);
runScripts(ctx, simulationScripts());
vm.runInContext(`var world = null;\n${THUMB_CODE}`, ctx);

for (const id of vm.runInContext('MAP_IDS', ctx)) {
  const base = vm.runInContext(`
    THUMB.scale = 7; THUMB.res = 2; THUMB.wallH = 0.8;
    world = createWorld(MAPS['${id}'].rows(), MAPS['${id}']);
    buildThumbnail();`, ctx);
  const file = path.join(__dirname, '..', 'assets', 'images', 'maps', `map_${id}.png`);
  fs.writeFileSync(file, base.toBuffer('image/png'));
  console.log(file, base.width + 'x' + base.height);
}
