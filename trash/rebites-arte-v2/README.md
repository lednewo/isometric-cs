# Rebites masculino (v2)

Segunda versão do Rebites, como **engenheiro civil**: barba curta, ombros
largos, braços fortes de manga arregaçada, capacete amarelo com protetor
auricular vermelho, óculos de EPI, colete laranja com faixas refletivas,
cinto de ferramentas e botas de trabalho. Na seleção ele segura a granada de
cimento e dá uma pisada forte que racha o chão.

## Por que saiu

Em 06/12/2026 o Rebites virou uma personagem feminina (engenheira de cabelo
longo e cacheado). O nome, o kit e a animação da pisada continuam os mesmos;
só a aparência mudou. Esta versão fica guardada para ser reaproveitada, por
exemplo como outro agente ou uma skin.

## Arquivos

- `rebites_art_v2.svg` — arte da tela de seleção (`viewBox="40 60 540 800"`,
  grupos `rb-stomp`, `rb-cement`, `rb-cracks`, `rb-dust` usados pelas
  animações de `selecao.html`).
- `gerador_v2.py` — script Python que gera a arte (`python3 gerador_v2.py`).
- `modelo_3d_v2.js` — a função `rebites()` de
  `assets/webview/presentation/agents/agent_models.js` nesta versão (barba,
  abafador, braços grossos).
- `mini_rebites_v2.svg` — ícone pequeno (barba e abafador).
- `rebites_v2.jpg` — prévia da arte.

## Como trazer de volta

1. Arte da seleção: troque o `<svg class="art">` do `data-art="rebites"` pelo
   conteúdo de `rebites_art_v2.svg` (a origem do `.rb-cement` é `214px 414px`).
2. Modelo 3D: substitua o bloco `// ── Rebites` até `// ── Pássaro-foguete do
   Vex` em `agent_models.js` por `modelo_3d_v2.js`.
3. Ícone: copie `mini_rebites_v2.svg` para `assets/images/agents/mini_rebites.svg`.
4. Textos: volte `agentBioRebites` (pt/en) para "Engenheiro civil…".
