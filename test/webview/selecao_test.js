// Tela de seleção de agentes (assets/webview/selecao.html, com
// styles/selecao.css e presentation/agent_select/selecao.js), aberta pelo
// Flutter na WebView. Verificações estáticas: roda sem rede e fala com o app.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { root: dir } = require('./support/sources');

const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
const page = read('selecao.html');
const cssFile = 'styles/selecao.css';
const css = read(cssFile);
const js = read('presentation/agent_select/selecao.js');
// As verificações de conteúdo olham a página inteira (HTML + CSS + JS).
const html = page + css + js;
const config = read('config/config.js');
const maps = read('domain/maps.js');

test('selecao.html não depende de rede', () => {
  const urls = html.match(/(?:src|href)\s*=\s*["']https?:/g) || [];
  assert.deepEqual(urls, []);
  assert.doesNotMatch(html, /url\(['"]?https?:/);
});

test('fontes referenciadas existem em assets/webview/fonts', () => {
  const fonts = [...css.matchAll(/url\('([^']+\.ttf)'\)/g)].map((m) => m[1]);
  assert.equal(fonts.length, 3);
  for (const f of fonts) {
    assert.ok(fs.existsSync(path.join(dir, path.dirname(cssFile), f)), f);
  }
});

test('tem os 5 agentes do config.js e avisa o app', () => {
  const kinds = JSON.parse(config.match(/const AGENT_KINDS = (\[[^\]]+\]);/)[1].replace(/'/g, '"'));
  for (const k of kinds) assert.match(html, new RegExp(`id:'${k}'`));
  assert.match(html, /type: 'agentLocked', agent: current\.id/);
  assert.match(html, /notifyApp\(\{ type: 'ready' \}\)/);
  assert.match(html, /window\.AppBridge\.postMessage/);
});

test('seleção de mapa: os mapas do domain/maps.js, com miniatura, e o mapa vai para o app', () => {
  const ids = [...maps.slice(maps.indexOf('const MAPS = Object.freeze({')).matchAll(/^ {2}(\w+): Object\.freeze\(\{\n {4}id: '(\w+)'/gm)]
    .map((m) => m[2]);
  assert.deepEqual(ids, ['porto', 'canal', 'refinaria']);
  for (const id of ids) {
    assert.match(html, new RegExp(`id: '${id}'`), id);
    assert.ok(fs.existsSync(path.join(dir, `images/maps/map_${id}.png`)), `miniatura map_${id}.png`);
  }
  assert.match(html, /type: 'agentLocked', agent: current\.id, map: chosenMap/);
});

test('galeria AGENTES: setMode("agents") tira cronômetro e TRAVAR e não deixa travar', () => {
  assert.match(html, /mode === 'agents' \? mode : 'offline-bots'/);
  assert.match(html, /stage\.classList\.toggle\('gallery', gameMode === 'agents'\)/);
  assert.match(html, /#stage\.gallery \.timer,#stage\.gallery #lock/);
  assert.match(html, /if \(locked \|\| gameMode === 'agents'\) return;/);
});
