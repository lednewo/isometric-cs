// Gera as miniaturas da seleção de mapa (assets/webview/map_<id>.png) a
// partir dos próprios mapas do game.js, com o mesmo desenho do minimapa
// (vista isométrica achatada, paredes em pé). Rode depois de mudar um mapa:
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
const src = fs.readFileSync(path.join(root, 'game.js'), 'utf8');
const cut = src.indexOf('\n// ════════════════════════════════════════════════════════════════════\n// Cena');
const mini = src.slice(src.indexOf('// ── Minimapa'), src.indexOf('function updateHud() {'))
  .replace('let minimapBase', 'var minimapBase');

const ctx = { console, Math, document: { createElement: () => createCanvas(10, 10) } };
vm.createContext(ctx);
vm.runInContext(`${src.slice(0, cut)}\n${mini}\nvar world = null;`, ctx);

for (const id of vm.runInContext('MAP_IDS', ctx)) {
  const base = vm.runInContext(`
    MINI.scale = 7; MINI.res = 2; MINI.wallH = 0.8;
    world = createWorld(MAPS['${id}'].rows(), MAPS['${id}']);
    buildMinimapBase();`, ctx);
  const file = path.join(root, `map_${id}.png`);
  fs.writeFileSync(file, base.toBuffer('image/png'));
  console.log(file, base.width + 'x' + base.height);
}
