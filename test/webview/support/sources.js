'use strict';

// Arquivos da WebView na ordem em que o index.html carrega (a única fonte
// dessa ordem). Os testes rodam cada arquivo num script separado do mesmo
// contexto, como o navegador: assim uma função usada antes do arquivo que a
// declara quebra aqui também, e não só no app.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '../../../assets/webview');

/** `src` dos <script> de uma página (relativos a assets/webview). */
function scriptsOf(page = 'index.html') {
  const html = fs.readFileSync(path.join(root, page), 'utf8');
  return [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]);
}

/** Simulação do round: só config/ e domain/ (sem THREE nem document). */
function simulationScripts() {
  return scriptsOf().filter((s) => s.startsWith('config/') || s.startsWith('domain/'));
}

/** Roda os arquivos em ordem, cada um como um script, no contexto dado. */
function runScripts(context, files) {
  for (const file of files) {
    const code = fs.readFileSync(path.join(root, file), 'utf8');
    new vm.Script(code, { filename: file }).runInContext(context);
  }
}

module.exports = { root, scriptsOf, simulationScripts, runScripts };
