# Plano: toda a interface no Flutter, o Three.js só no 3D

Decisão do usuário (2026-12-03): tudo o que é interface vai para o Dart. A
WebView com Three.js fica só com o que é 3D: a cena do round e a prévia 3D
dos agentes na seleção. Exceção combinada: os **dois joysticks** continuam no
JS, para a mira não ter atraso pela ponte.

Isso muda a seção 2 de `docs/visao-do-projeto.md` ("JS = mecanismo do round
… HUD do round e controles de toque"). Atualize a visão junto de cada fase.

## Princípios

- **A simulação continua no JS** (`assets/webview/config/` e `domain/`): o
  Flutter só mostra o estado e manda comandos.
- **O loop quente não cruza a ponte por quadro.** O JS manda um retrato do
  HUD (`hudState`) só quando algo muda, no máximo ~15 vezes por segundo; os
  eventos (abate, ultimate pronta, dano) vão como mensagens próprias.
- **Contrato tolerante**, como hoje: os dois lados validam e ignoram o que
  não conhecem; testes dos dois runtimes a cada mensagem nova.
- **Textos** só em l10n (pt/en). `setLabels` virou `setPlayerName` (o único texto que o JS ainda usa).

## Fases (cada uma termina com analyze + testes verdes)

1. ✅ **Ponte do HUD.** JS → Flutter: `hudState` (tempo, fase, vivos por lado,
   vida, colete, munição, créditos e ganho, objetivo, ação disponível
   plantar/desarmar e progresso, bomba com quem, arma no chão perto) com
   limite de frequência. Flutter: entidade `HudState` + `HudCubit`. Sem tirar
   nada do HTML ainda (os dois mostram o mesmo).
2. ✅ **Painéis fixos no Flutter.** Cronômetro, vivos, objetivo, vida/colete,
   munição, créditos, faixa central, barra de progresso, feed de abates.
   Remove os mesmos elementos do `index.html`/`hud.css`/JS. Feed e faixas
   vão como `hudEvent`. Falta: a arte da arma ao lado do nome (vem com a
   loja, fase 5).
3. ✅ **Botões no Flutter.** Recarregar, ação (plantar/desarmar), soltar bomba,
   pegar arma, andar; Flutter → JS: `input {action}`. Joysticks ficam no JS.
4. ✅ **Habilidades e ultimate.** Barra Q/E/C/X, preparo/cancelar, cargas,
   recarga, pontos da ultimate e aviso "ULTIMATE PRONTA!", barra de descarga.
5. ✅ **Loja e placar de abates.** Dados do arsenal/estatísticas pela ponte
   (`shopState`, `scoreState`); compra/venda: `buy {item}`. A arte da loja
   (`shop_art.js`) virou `assets/images/weapons/*.svg` (`flutter_svg`).
6. ✅ **Minimapa** em `CustomPaint`: a grade do mapa uma vez por partida
   (`mapInfo`), posições/ângulos/bomba/zonas na mensagem `minimap` (~30/s).
7. ✅ **Números de dano e efeitos de tela.** Dano: o JS manda a posição na tela
   do alvo (mensagem `worldLabels`, também a contagem do Pacificador); o Flutter
   posiciona. Efeitos (gelo, choque, cego) viram camadas
   Flutter ligadas por flags do `hudState`. A máscara de visão de dentro da
   Cortina/Nevasca (`#hud-vision`) **fica no Three.js** (decisão do usuário,
   2026-12-03): é desenho por quadro e parte do 3D.
8. ✅ **Fim de partida** no Flutter: o `scoreState` já traz os dois times
   ordenados; o Flutter calcula os MVPs. O comando `showMatchSummary` deixou de existir.
9. ✅ **Seleção de agentes.** Toda a tela em Flutter (lista, papéis,
   habilidades, time, escolha de mapa com as miniaturas, cronômetro, TRAVAR,
   modo galeria). O agente aparece numa WebView Three.js pequena só com o
   modelo 3D (`AgentModels`) girando; `selecao.html`/`selecao.js`/
   `selecao.css` saem.
10. ✅ **Limpeza.** Sai o que sobrou de HUD no JS (`hud`, `hudCache`,
    `labels`, `setLabels`, `setInsets` se não for mais preciso); atualizar
    visão, guia e testes.

## Riscos

- Desempenho da ponte no Android: medir a frequência do `hudState` e
  mandar só o que mudou.
- Testes de layout em 800×360 e 640×360 para cada painel novo.
- O `scene_smoke_test.js` verifica hoje o HUD do DOM; os testes migram para
  testes de mensagem (JS) e de widget (Flutter).
