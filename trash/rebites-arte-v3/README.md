# Rebites engenheira (v3)

Terceira versão do Rebites, como **engenheira civil**: cabelo longo e
cacheado, capacete amarelo com os óculos de EPI levantados, regata ajustada,
colete laranja aberto com faixas refletivas, cinto de ferramentas no quadril,
brincos de argola e botas de trabalho. Pose confiante com a mão na cintura,
segurando a granada de cimento; pisada forte que racha o chão.

## Por que saiu

Em 06/12/2026 o Rebites virou um **monstro de concreto** (v4). O nome, o kit e
a animação da pisada continuam; só a aparência mudou. Esta versão fica
guardada para virar outro agente ou uma skin.

## Arquivos

- `rebites_art_v3.svg` — arte da tela de seleção (`viewBox="40 60 540 800"`,
  grupos `rb-stomp`, `rb-cement`, `rb-cracks`, `rb-dust`, `rb-hair`).
- `gerador_v3.py` — script Python que gera a arte (`python3 gerador_v3.py`).
- `modelo_3d_v3.js` — a função `rebites()` de
  `assets/webview/presentation/agents/agent_models.js` nesta versão.
- `mini_rebites_v3.svg` — ícone pequeno.
- `rebites_v3.jpg` — prévia da arte.

## Como trazer de volta

1. Arte da seleção: troque o `<svg class="art">` do `data-art="rebites"` por
   `rebites_art_v3.svg` (origem do `.rb-cement`: `218px 408px`; do
   `.rb-stomp`: `278px 488px`).
2. Modelo 3D: substitua o bloco `// ── Rebites` até `// ── Pássaro-foguete do
   Vex` em `agent_models.js` por `modelo_3d_v3.js`.
3. Ícone: copie `mini_rebites_v3.svg` para `assets/images/agents/mini_rebites.svg`.
4. Textos: `agentBioRebites` (pt/en) "Engenheira civil… cabelo longo e cacheado…".
