'use strict';

// Estrutura de assets/webview: o que quebraria só no aparelho (tela em
// branco) e nenhum outro teste pega.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { root, scriptsOf, simulationScripts } = require('./support/sources');

const project = path.join(root, '../..');
const rel = (f) => path.relative(root, f).split(path.sep).join('/');

function filesUnder(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? filesUnder(full) : [full];
  });
}
const allFiles = filesUnder(root).map(rel);

// Scripts que existem de propósito sem serem carregados.
const NOT_LOADED = ['presentation/agents/drone_suporte.js'];

test('toda pasta de assets/webview com arquivo está no pubspec.yaml (o Flutter não inclui subpastas)', () => {
  const pubspec = fs.readFileSync(path.join(project, 'pubspec.yaml'), 'utf8');
  const declared = new Set([...pubspec.matchAll(/^\s+- assets\/webview\/(\S*)$/gm)].map((m) => m[1]));
  for (const f of allFiles) {
    const folder = f.includes('/') ? f.slice(0, f.lastIndexOf('/') + 1) : '';
    assert.ok(declared.has(folder), `pubspec.yaml precisa de "- assets/webview/${folder}" (por ${f})`);
  }
});

test('HTML ficam na raiz de assets/webview (no iOS a WebView só lê da pasta do HTML para baixo)', () => {
  assert.deepEqual(allFiles.filter((f) => f.endsWith('.html')).sort(), ['index.html', 'preview.html']);
});

test('todo src/href/url() dos HTML e CSS aponta para um arquivo que existe', () => {
  const sources = allFiles.filter((f) => f.endsWith('.html') || f.endsWith('.css'));
  for (const f of sources) {
    const text = fs.readFileSync(path.join(root, f), 'utf8');
    const refs = [
      ...[...text.matchAll(/(?:src|href)="([^"#][^"]*)"/g)].map((m) => m[1]),
      ...[...text.matchAll(/url\('([^'#][^']*)'\)/g)].map((m) => m[1]),
    ];
    for (const ref of refs) {
      const target = path.join(root, path.dirname(f), ref);
      assert.ok(fs.existsSync(target), `${f} → ${ref}`);
    }
  }
});

test('todo .js é carregado por uma página, uma vez', () => {
  // Cada página carrega o seu (o Three.js e os modelos servem às duas).
  for (const page of ['index.html', 'preview.html']) {
    const own = scriptsOf(page);
    assert.equal(new Set(own).size, own.length, `script repetido em ${page}`);
  }
  const loaded = [...scriptsOf('index.html'), ...scriptsOf('preview.html')];
  const js = allFiles.filter((f) => f.endsWith('.js'));
  for (const f of js) {
    if (NOT_LOADED.includes(f)) continue;
    assert.ok(loaded.includes(f), `${f} não está em nenhum <script> (index.html ou preview.html)`);
  }
});

test('simulação (config/, domain/) não toca na cena nem na página', () => {
  const scripts = simulationScripts();
  assert.ok(scripts.length > 5);
  for (const f of scripts) {
    const code = fs.readFileSync(path.join(root, f), 'utf8').replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(code, /\b(THREE|document|window)\b/, f);
  }
});

test('simulação vem antes da cena no index.html', () => {
  const s = scriptsOf();
  const lastSim = Math.max(...simulationScripts().map((f) => s.indexOf(f)));
  const firstScene = s.findIndex((f) => f.startsWith('presentation/match/') && !f.endsWith('shop_art.js'));
  assert.ok(lastSim < firstScene);
  assert.equal(s[s.length - 1], 'main.js', 'main.js é o último');
});
