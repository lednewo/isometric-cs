---
generated_at: 2026-09-28
source_commit: b320e36
source_state: clean
verified_at: 2026-09-28
updated_at: 2026-09-28
status: current
related_plans: []
---

# Guia: app Flutter + cena Three.js local em WebView

> **Resumo:** Receita reaproveitável para qualquer app Flutter que precise de uma cena 3D (ou canvas pesado) feita em Three.js, com controles nativos no Flutter. A cena roda numa `WebView` com arquivos do bundle (sem internet). Duas vias assimétricas: **Flutter → JS** por `runJavaScript('window.App.comando(json)')` e **JS → Flutter** por um canal de mensagens com JSON `{type, ...}`. Este guia não depende de nenhum projeto específico: traz decisões, esqueleto mínimo copiável, padrões e checklist.

Foi extraído do app `mug_paint` (pintar uma caneca 3D). Onde citar "o exemplo", é só ilustração; nada aqui exige aquele código.

## 1. Quando usar (e quando não)

**Use WebView + Three.js quando:**
- Precisa de 3D/WebGL com material, luz, raycast, exportar GLB/USDZ, e não quer escrever renderer nativo.
- Precisa do mesmo comportamento em iOS e Android sem plugin nativo por plataforma.
- O ecossistema JS já resolve o problema (exporters, codecs, bibliotecas de geometria).

**Pense duas vezes quando:**
- O 3D é trivial (um modelo girando): pacotes Flutter de 3D/`model_viewer` podem bastar.
- Precisa de 60 fps com física pesada ou integração profunda com sensores: a WebView tem teto de desempenho e ciclo de vida imprevisível (iOS suspende JS em segundo plano).
- O caminho quente do app exigiria falar com o Flutter a cada frame: a ponte é assíncrona e serializa em texto.

**Custos que você assume:** duas linguagens, uma ponte por mensagens, estado espelhado nos dois lados, testes em dois runtimes, validação no aparelho para gesto e GPU.

## 2. Princípios de projeto (o que faz dar certo)

1. **JS = mecanismo, Flutter = política.** O JS sabe renderizar, detectar toque, gerar binários. O Flutter decide o que é permitido (planos, limites), o que aparece (UI, textos localizados), o que persiste e como compartilha. O JS nunca pergunta "posso?" ao Flutter.
2. **O caminho quente nunca cruza a ponte.** Gesto → atualização da cena → render acontecem inteiros no JS. Só eventos "grossos" (mudou algo, terminou uma exportação) atravessam.
3. **O dado mora onde é usado.** O outro lado guarda só um reflexo suficiente para a UI (ex.: `canUndo`, não a pilha inteira).
4. **Um único ponto de saída** Flutter → JS (o gateway) e **um único ponto de entrada** JS → Flutter (o handler de mensagens). Nada de `runJavaScript` espalhado.
5. **Contrato tolerante.** Cada lado valida tipos e ignora o que não conhece. Um lado mais novo/velho não derruba o outro.
6. **Falha isolada.** Erro de uma operação (exportar, carregar) não derruba a superfície; só erro de inicialização mostra a tela de erro.

## 3. Estrutura de arquivos sugerida

```
assets/webview/
  index.html          # casca: <main id="scene"> + scripts na ordem
  three.min.js        # Three.js embarcado (script clássico, com licença)
  app.js              # sua lógica: cena, gestos, window.App, postMessage
  (outros .js)        # exporters, muxers etc., como scripts clássicos
lib/.../feature/
  view/feature_view.dart            # cria WebView, canal, recebe mensagens
  feature_web_gateway.dart          # Flutter → JS
  view_model/feature_cubit.dart     # estado e decisões
  widgets/feature_surface.dart      # loading / erro sobre a WebView
test/webview/app_test.js            # node:test da lógica JS
test/.../feature_web_gateway_test.dart
pubspec.yaml                        # assets: - assets/webview/
```

Declare as **pastas** no `pubspec.yaml`, não arquivo a arquivo: todo `.js` novo numa pasta declarada entra sozinho. Atenção: o Flutter **não inclui subpastas** — cada subpasta (`assets/webview/domain/`, …) precisa da sua linha. E mantenha o HTML na raiz de `assets/webview/` (no iOS a WebView só lê da pasta do HTML para baixo).

## 4. Esqueleto mínimo

### 4.1 `assets/webview/index.html`

```html
<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport"
          content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
    <style>
      html, body, #scene { width: 100%; height: 100%; margin: 0; overflow: hidden;
                           background: #101820; /* = cor de fundo da WebView no Flutter */ }
      #scene { touch-action: none; }   /* sem isso o toque vira rolagem e dispara pointercancel */
      canvas { display: block; width: 100%; height: 100%; }
    </style>
  </head>
  <body>
    <main id="scene"></main>
    <script src="three.min.js"></script>
    <script src="app.js"></script>   <!-- depois das dependências, que viram globais -->
  </body>
</html>
```

Os `src` relativos resolvem sozinhos porque a página é um asset da mesma pasta. Use **scripts clássicos**: bibliotecas só ESM precisam ser empacotadas/convertidas para expor um global.

### 4.2 `assets/webview/app.js`

```js
'use strict';

let renderer, scene, camera, container;
let frameRequested = false;

// ── JS → Flutter ───────────────────────────────────────────────
function postMessage(type, data = {}) {
  if (window.AppBridge?.postMessage) {
    window.AppBridge.postMessage(JSON.stringify({ type, ...data }));
  }
}

// ── Renderização sob demanda ───────────────────────────────────
function render() { renderer.render(scene, camera); }

function requestRender() {           // no máximo um render por frame
  if (frameRequested) return;
  frameRequested = true;
  requestAnimationFrame(() => { frameRequested = false; render(); });
}

function resize() {
  const { clientWidth: w, clientHeight: h } = container;
  if (!w || !h) return;              // iOS pode nascer com tamanho 0
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  requestRender();
}

// ── Cena ───────────────────────────────────────────────────────
function initializeScene() {
  container = document.getElementById('scene');
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  camera.position.set(0, 0, 6);

  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  container.append(renderer.domElement);

  scene.add(new THREE.HemisphereLight('#ffffff', '#666666', 2));
  // ... adicione seus objetos aqui ...

  window.addEventListener('resize', resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe(container);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) resize(); });
  window.addEventListener('pageshow', resize);
  renderer.domElement.addEventListener('webglcontextlost', (e) => e.preventDefault());
  renderer.domElement.addEventListener('webglcontextrestored', requestRender);
  resize();

  container.addEventListener('pointerdown', onPointerDown);
  container.addEventListener('pointermove', onPointerMove);
  container.addEventListener('pointerup', onPointerUp);
  container.addEventListener('pointercancel', onPointerUp);
}

// ── Gestos (tudo no JS) ────────────────────────────────────────
function onPointerDown(e) { e.preventDefault(); container.setPointerCapture(e.pointerId); /* ... */ }
function onPointerMove(e) { /* ...; requestRender(); */ }
function onPointerUp(e)   { /* ...; postMessage('changed', { revision }); */ }

// ── Comandos Flutter → JS (validam tudo, ignoram o desconhecido) ─
function setColor(payload) {
  if (typeof payload?.color === 'string') { /* aplica */ requestRender(); }
}

function captureImage() {            // exemplo de pedido → resposta por evento
  try {
    render();                        // renderizar e ler NA MESMA tarefa (sem preserveDrawingBuffer)
    postMessage('image', { data: renderer.domElement.toDataURL('image/png') });
  } catch (error) {
    postMessage('imageError', { message: String(error) });
  }
}

// ── Fim do arquivo: mantenha SEMPRE nesta forma (ver seção 10) ──
try {
  initializeScene();
  window.App = Object.freeze({ setColor, captureImage });
  postMessage('ready');              // handshake
} catch (error) {
  postMessage('error', { message: String(error) });
}
```

### 4.3 Gateway (Flutter → JS)

```dart
import 'dart:convert';
import 'package:webview_flutter/webview_flutter.dart';

class SceneWebGateway {
  SceneWebGateway(this._controller);
  final WebViewController _controller;

  Future<void> setColor(String hex) => _run('setColor', {'color': hex});
  Future<void> captureImage() => _run('captureImage');
  Future<void> reload() => _controller.reload();

  Future<void> _run(String command, [Map<String, Object?>? payload]) {
    final arg = payload == null ? '' : jsonEncode(payload); // jsonEncode = escape seguro
    return _controller.runJavaScript('window.App?.$command($arg);');
  }
}
```

- `jsonEncode` também produz um literal JS válido: aspas, quebras de linha e data URLs grandes passam sem escape manual. **Nunca interpole texto do usuário na string do script.**
- `window.App?.` (com `?.`): antes de a cena existir, o comando vira no-op silencioso, não erro.
- O nome do método Dart pode ser qualquer um; o nome do comando **é** o nome da função em `window.App`.

### 4.4 View (WebView, canal e mensagens)

```dart
class _SceneViewState extends State<SceneView> {
  late final WebViewController _web;
  late final SceneWebGateway _gateway;

  @override
  void initState() {
    super.initState();
    _web = WebViewController();
    _gateway = SceneWebGateway(_web);
    unawaited(_configureAndLoad());
  }

  Future<void> _configureAndLoad() async {
    try {
      await _web.setJavaScriptMode(JavaScriptMode.unrestricted);   // obrigatório
      await _web.setBackgroundColor(const Color(0xff101820));      // = fundo do HTML
      await _web.addJavaScriptChannel('AppBridge',                 // ANTES de carregar
          onMessageReceived: _onMessage);
      await _web.setNavigationDelegate(
          NavigationDelegate(onWebResourceError: (_) => _cubit.reportWebFailure()));
      await _web.loadFlutterAsset('assets/webview/index.html');
    } on PlatformException {
      if (mounted) _cubit.reportWebFailure();
    }
  }

  void _onMessage(JavaScriptMessage message) {
    if (!mounted) return;                                          // pode chegar tarde
    final payload = jsonDecode(message.message);
    if (payload is! Map<String, dynamic>) return;
    switch (payload['type']) {
      case 'ready':
        _mirrorColor = null;              // página nova = estado padrão: reset dos espelhos
        _cubit.setWebReady();
      case 'changed' when payload['revision'] is int:              // valide o tipo
        _cubit.markChanged(payload['revision'] as int);
      case 'image' when payload['data'] is String:
        unawaited(_cubit.shareImage(payload['data'] as String));
      case 'error':
        _cubit.reportWebFailure();
    }
  }
  // build: Stack [ WebViewWidget(controller: _web), ...widgets Flutter por cima..., SceneSurface ]
}
```

Regras da inicialização:
- **Registre o canal antes de `loadFlutterAsset`.** Se o JS enviar `ready` antes de o canal existir, a mensagem se perde e a tela fica em "carregando" para sempre.
- **Sem `ready`, sem comandos.** Mantenha um `webStatus` (`loading` / `ready` / `failure`) no Cubit e só envie após `ready`.
- Cubit **não** conhece a WebView; a View chama o gateway.

### 4.5 Sincronização de estado com espelhos

```dart
String? _mirrorColor;   // o que a página JÁ mostra

Future<void> _sync(SceneReady s) async {
  if (s.colorHex != _mirrorColor) {
    _mirrorColor = s.colorHex;
    await _gateway.setColor(s.colorHex);
  }
}
// BlocConsumer.listenWhen: só quando o campo relevante mudou e s.canInteract
```

Isso evita reenviar tudo a cada rebuild. A regra-chave: **no `ready` (que também dispara após `reload()`), zere os espelhos**, porque a página recarregada nasce no estado padrão; depois o listener reenvia o estado do Cubit.

## 5. Contrato de mensagens

Mantenha uma tabela viva (no seu AGENTS.md/README) com os dois sentidos:

| Sentido | Nome | Payload | Quem trata |
|---------|------|---------|-----------|
| Flutter → JS | `setColor` | `{color}` | `window.App.setColor` |
| JS → Flutter | `ready` | — | handler → `setWebReady` |
| JS → Flutter | `changed` | `{revision}` | handler → `markChanged` |
| JS → Flutter | `error` | `{message}` | handler → `reportWebFailure` |

Convenções:
- Mensagem JS → Flutter é **string JSON** com `type` (o canal só transporta `String`).
- Cada `type` valida o tipo dos campos antes de agir; payload ruim vira falha tratada, nunca exceção.
- Comandos JS validam campo a campo (`typeof`, `Number.isFinite`, lista de valores permitidos) e ignoram o resto.
- **Mudou um lado, atualize o outro:** função em `window.App`, método do gateway, `case` do handler, tabela e testes.

## 6. Padrões recorrentes

### 6.1 Pedido → resposta por evento
`runJavaScript` **não devolve valor**. Toda operação com resultado é um par: comando + mensagem de volta.

```
Flutter: captureImage() ───────────────▶ JS: gera o dado
Flutter: ◀────────── postMessage('image', {data}) ── JS
```

Para "esperar" no Flutter, use `Completer<bool>` resolvido quando a resposta chega, quando chega `error`, ou por **timeout** (ex.: 15 s). O protocolo não tem ID de requisição; então:
- guarde uma flag de "pedido em curso" (`_captureRequested`, `_loadPending`) e **ignore respostas que ninguém pediu**;
- recuse iniciar uma segunda operação do mesmo tipo com a primeira em andamento.

### 6.2 Dados grandes
Imagens, modelos e vídeos atravessam como base64/data URL dentro do JSON. Funciona para alguns MB; então:
- reduza na origem (redimensione a foto antes de enviar ao JS);
- valide na chegada (prefixo `data:image/png`, assinatura do arquivo, base64 decodificável);
- gere no JS, entregue no Flutter (share sheet, arquivos, canais nativos).

### 6.3 Handshake de nova carga
Como `loadProject` (ou equivalente) é assíncrono, o Flutter só atualiza seu estado quando o JS responde `loaded`, não no envio. O espelho reflete o que a página **aplicou**, não o que foi pedido.

### 6.4 Renderização sob demanda (economia de bateria)
- Sem loop `requestAnimationFrame` contínuo: `requestRender()` agenda **no máximo um** render por frame.
- Para texturas dinâmicas (canvas 2D), marque um **retângulo sujo** e envie à GPU só ele, não a textura inteira.
- Gatilhos extras de redesenho: `ResizeObserver`, `resize`, `visibilitychange`, `pageshow`, `webglcontextrestored`. No iOS a WebView pode nascer com tamanho zero ou voltar do segundo plano sem repintar.

### 6.5 Gestos no JS
- Use **Pointer Events** + `setPointerCapture` + `touch-action: none`.
- Rastreie ponteiros ativos num `Map`; 1 dedo × 2 dedos são modos diferentes (ex.: ação × câmera).
- `getCoalescedEvents()` para não perder pontos em movimentos rápidos.
- **Raycast**: converta `clientX/Y` para NDC (`((x-left)/w)*2-1`, `-((y-top)/h)*2+1`), `raycaster.setFromCamera`, `intersectObjects`. `hit.uv` traduz o toque 2D em ponto de textura.
- Leia `getBoundingClientRect()` uma vez por gesto, não a cada move.
- Se o Flutter puser widgets sobre a WebView, só a área **não coberta** recebe o toque na WebView.

### 6.6 Capturar o canvas
Sem `preserveDrawingBuffer` (mais rápido), o buffer é limpo depois do frame. Para `toDataURL`, **renderize e leia na mesma tarefa**, como em `captureImage()` acima.

### 6.7 Estado duplicado, dono único
Para cada dado, escolha o dono. Exemplo: histórico de desfazer é do JS; o Flutter recebe `history {canUndo, canRedo}` só para os ícones. Preferências, biblioteca salva, plano e textos são do Flutter; o JS os recebe como comando/dado.

### 6.8 Política no Flutter
Limites (plano grátis, feature flags), marca d'água, confirmações e textos são decididos **antes** do comando sair. O JS desenha o que recebe (ex.: `watermark: {text, icon}` ou `null`).

## 7. Erros e recuperação

| Falha | Detecção | Reação |
|-------|----------|--------|
| Asset não carregou | `NavigationDelegate.onWebResourceError` | tela de erro com "tentar novamente" → `reload()` |
| Exceção ao iniciar a cena | `catch` final do JS → `error` | idem |
| Erro em operação assíncrona do JS | `.catch` → `postMessage('...Error')` | falha da operação, superfície continua |
| `PlatformException` no `runJavaScript` | `try/catch` na View | `reportWebFailure()` |
| Recarga com estado no Cubit | novo `ready` | resetar espelhos e reenviar estado |
| Payload de resposta inválido | validação no handler/Cubit | snackbar de falha, sem crash |
| JS suspenso em segundo plano (iOS) | — | trate salvamento no `onInactive` como "melhor esforço" |

Regra: **falha de operação ≠ falha de superfície.**

## 8. Comunicação com código nativo (opcional)

Coisas que a WebView não faz (AR Quick Look, Scene Viewer, câmera, arquivos) ficam em **canais de plataforma do Flutter** (`MethodChannel`), não na ponte da WebView. Fluxo: JS gera o binário → base64 pela ponte → Flutter decodifica → `MethodChannel` → código nativo. Trate ausência do canal/aparelho sem suporte como estado próprio (`unavailable`), diferente de erro.

## 9. Testes

| O quê | Como |
|-------|------|
| Serialização dos comandos | Teste Dart: `MockWebViewController` (mocktail), `when(() => c.runJavaScript(any()))`, confira a string `window.App?.setColor({...})` |
| Estado (Cubit) | `bloc_test`: respostas da ponte viram estados; validação de payload |
| Lógica do JS | `node --test` com `vm`: leia o `app.js`, **corte antes do bloco final `try { initializeScene(); ... }`** e rode a lógica com `document`/canvas simulados |
| Multitoque real, GPU, WebCodecs, AR | Só no aparelho: liste isso ao final de cada tarefa |

```js
// test/webview/app_test.js (esqueleto)
const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict');
const test = require('node:test');
const src = fs.readFileSync('assets/webview/app.js', 'utf8');
const logic = src.slice(0, src.indexOf('\ntry {\n  initializeScene();'));
// vm.runInNewContext(logic + '\n;this.exposed = { setColor };', sandboxComMocks)
```

Por isso **o bloco final do JS deve manter sempre a mesma forma** e as funções testáveis devem ficar acima dele (nada de lógica solta depois).

## 10. Armadilhas (lista rápida)

1. Canal registrado **depois** de carregar a página → `ready` perdido.
2. Concatenar texto do usuário na string JS → quebra e injeção. Use `jsonEncode`.
3. Esperar retorno de `runJavaScript` → não existe; use evento de volta.
4. Não resetar espelhos no `ready` → página recarregada fica dessincronizada.
5. Colocar o caminho quente na ponte (mensagem por `pointermove`) → jank.
6. Loop de render contínuo → bateria; use sob demanda.
7. Reenviar textura inteira à GPU a cada carimbo → use retângulo sujo.
8. Ler o canvas depois do frame sem `preserveDrawingBuffer` → imagem vazia.
9. `user-scalable`/`touch-action` esquecidos → o navegador rouba o gesto.
10. Fundo da WebView diferente do HTML → flash de cor na abertura.
11. Bibliotecas ESM como `<script>` → não carregam; converta/empacote para global.
12. Assumir tamanho da WebView no primeiro frame (iOS pode ser 0) → redesenhe em `resize`/`pageshow`.
13. Payloads gigantes sem validação → memória e travamentos.
14. Correlacionar respostas sem flag/timeout → mensagem órfã confunde o estado.
15. Confiar em `evaluateJavascript` para mais de um lugar do código → use só o gateway.

## 11. Checklist

**Ao criar o projeto**
- [ ] `webview_flutter` no `pubspec.yaml`; `assets/webview/` declarado.
- [ ] `index.html` com viewport, `touch-action: none`, fundo igual ao do Flutter e scripts na ordem.
- [ ] `window.App` congelado **após** `initializeScene()`, seguido de `postMessage('ready')`; `catch` envia `error`.
- [ ] Gateway único com `_run` + `jsonEncode` + `?.`.
- [ ] View: JS `unrestricted`, canal **antes** do `loadFlutterAsset`, `NavigationDelegate`, handler validando tipos, `mounted`.
- [ ] `webStatus` no Cubit; UI só interativa após `ready`; tela de erro com `reload()`.
- [ ] Espelhos `_web*` e reset no `ready`.
- [ ] Renderização sob demanda com `requestRender`, `resize` e gatilhos de repintura.
- [ ] Tabela de contrato viva no repositório.

**Ao adicionar um comando (Flutter → JS)**
- [ ] Função no JS validando entrada, `requestRender()` se mudar algo visual, adicionada ao `Object.freeze`.
- [ ] Método no gateway.
- [ ] Chamado pela View (com espelho + `listenWhen` se for estado).
- [ ] Teste do gateway (+ JS se houver lógica).
- [ ] Tabela de contrato atualizada.

**Ao adicionar um evento (JS → Flutter)**
- [ ] `postMessage('nome', {...})` no JS.
- [ ] `case` no handler com validação de tipo.
- [ ] Método do Cubit e estado/erro correspondente.
- [ ] Tabela de contrato atualizada; teste do Cubit.

**Ao concluir uma tarefa**
- [ ] Análise estática e testes (Dart e Node) passando.
- [ ] Lista do que testar **no aparelho** (gestos, GPU, iOS × Android, segundo plano, rotação de tela).

## 12. Roteiro para quem vai implementar

1. Monte o esqueleto da seção 4 com um cubo girando por gesto de um dedo.
2. Adicione um comando Flutter → JS (mudar a cor do cubo) e veja passar pela ponte.
3. Adicione um evento JS → Flutter (`changed`) que habilita um botão.
4. Implemente um pedido → resposta (`captureImage` → compartilhar PNG) com `Completer` e timeout.
5. Provoque falhas de propósito (asset inexistente, `error` do JS, `reload()`) e confirme a recuperação.
6. Escreva o teste do gateway e um teste Node da lógica.
7. Só então traga a lógica de domínio do app (pintura, edição, exportações).
