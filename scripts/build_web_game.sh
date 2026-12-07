#!/usr/bin/env bash
# Monta a versão web do jogo (menu, seleção e partida no navegador) em
# build/web_game/, pronta para hospedar como site estático (ex.: Firebase
# Hosting). O jogo é o mesmo da WebView (assets/webview/); o menu e o HUD do
# navegador ficam em web_game/ (no app, essas telas são do Flutter).
#
#   ./scripts/build_web_game.sh            # Three.js local (vendor/)
#   ./scripts/build_web_game.sh --cdn      # Three.js do jsDelivr (página menor)
#   OUT=/outra/pasta ./scripts/build_web_game.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC="$ROOT/assets/webview"
OUT="${OUT:-$ROOT/build/web_game}"
CDN=0
[[ "${1:-}" == "--cdn" ]] && CDN=1

rm -rf "$OUT" && mkdir -p "$OUT"
# Scripts do jogo (mesma árvore de pastas da WebView).
(cd "$SRC" && find . -name '*.js' -not -path './vendor/*' | while read -r f; do
  mkdir -p "$OUT/$(dirname "$f")"; cp "$f" "$OUT/$f"; done)
mkdir -p "$OUT/styles" && cp "$SRC/styles/hud.css" "$OUT/styles/"
if [[ $CDN == 0 ]]; then mkdir -p "$OUT/vendor" && cp "$SRC/vendor/three.min.js" "$OUT/vendor/"; fi
# Páginas e HUD do navegador.
cp "$ROOT/web_game/index.html" "$ROOT/web_game/selecao.html" "$ROOT/web_game/web_hud.js" "$ROOT/web_game/web_hud.css" "$OUT/"
# Imagens (armas, habilidades, agentes e miniaturas dos mapas).
mkdir -p "$OUT/img"
cp -r "$ROOT/assets/images/weapons" "$ROOT/assets/images/abilities" "$ROOT/assets/images/agents" "$OUT/img/"
cp "$ROOT"/assets/images/maps/map_*.png "$OUT/"

V=$(date +%s)
python3 - "$SRC/index.html" "$OUT" "$V" "$CDN" <<'PY'
import re, sys
src, out, v, cdn = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4] == '1'
s = open(src, encoding='utf-8').read()
three = 'https://cdn.jsdelivr.net/npm/three@0.159.0/build/three.min.js' if cdn else 'vendor/three.min.js'
bridge = f'''<script src="{three}"></script>
    <script src="web_hud.js"></script>
    <script>
      // Navegador: o HUD desta página faz o papel do Flutter, e a página de
      // fora (menu, rounds) recebe as mensagens também.
      window.AppBridge = {{ postMessage: (m) => {{ const msg = JSON.parse(m); WebHud.on(msg); if (parent !== window) parent.postMessage(Object.assign({{ from: 'jogo' }}, msg), '*'); }} }};
    </script>'''
assert '<script src="vendor/three.min.js"></script>' in s
s = s.replace('<script src="vendor/three.min.js"></script>', bridge)
s = s.replace('<link rel="stylesheet" href="styles/hud.css" />',
              f'<link rel="stylesheet" href="styles/hud.css?v={v}" />\n    <link rel="stylesheet" href="web_hud.css?v={v}" />')
# Cache: cada build pede os scripts de novo.
s = re.sub(r'src="((?:presentation|domain|config|data)/[a-z_/]+|main|[a-z_]+)\.js"', lambda m: f'src="{m.group(1)}.js?v={v}"', s)
open(out + '/jogo.html', 'w', encoding='utf-8').write(s)
for page in ('index.html',):
    p = out + '/' + page
    t = open(p, encoding='utf-8').read()
    t = re.sub(r'(jogo|selecao)\.html\?v=\d+', lambda m: f'{m.group(1)}.html?v={v}', t)
    open(p, 'w', encoding='utf-8').write(t)
PY
echo "web_game pronto em $OUT ($(find "$OUT" -type f | wc -l) arquivos)"
