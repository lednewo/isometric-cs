# Mapa Selva (proposta — ainda fora do jogo)

Baseado na imagem feita por outra IA ([referencia.png](referencia.png)),
redesenhado na grade 48×32 dos nossos mapas. **Não está em `MAPS`**: é só a
proposta para aprovar antes de entrar no jogo.

| Isométrico | De cima |
| --- | --- |
| ![Isométrico](selva-isometrico.jpg) | ![De cima](selva-de-cima.jpg) |

Para ver em 3D: abra [index.html](index.html) no navegador (usa
`selva_grid.js`, a mesma grade abaixo).

## O que mudou em relação à imagem

- **Entradas e saídas livres**: tirei sacos de areia, caixas e barracas que
  fechavam as passagens.
- **Bombs limpos**: A e B só com duas caixas e um tronco caído cada. A cabana do rádio com
  painéis solares, a barraca de lona, o gerador, as caixas pesadas do B, a
  barraca do meio e os barcos foram para **trás do limite do mapa**, como nos
  outros mapas.
- **Cover nas entradas e saídas**: caixas e troncos caídos nas bocas dos
  bombs, no meio, na saída do spawn do ataque e ao longo das rotas — sem
  tronco fechando a entrada sul do B nem a entrada do meio para o A.
- **Visual**: muros de pedra com musgo; árvores e mato no miolo dos blocos
  de muro; canoa no lago maior (o da esquerda); uma pequena cachoeira caindo
  do muro norte no rio da ponte de troncos (meio → B); mata fechada em volta
  do mapa.
- **Caminho alagado** (rota oeste, do ataque para o A): água **rasa** —
  anda normal, só muda o visual (lama clara e tábuas boiando).
- Rios e lagos de **água funda** ficam cercados de muro (só enfeite) ou
  embaixo das pontes; a água funda não deixa andar, mas tiro e visão passam.

## Rotas

- **Ataque** nasce ao sul (garagem de mato). Três rotas:
  - **Oeste** — caminho alagado até a entrada sul do A.
  - **Meio** — passarela grande de tábuas sobre o rio até o acampamento do
    meio; de lá sobe para o A (entrada leste) ou cruza a **ponte de troncos**
    até o B (entrada oeste).
  - **Leste** — margem até a pontezinha do riacho e sobe até a entrada sul
    do B.
- **Defesa** nasce ao norte, com corredores para o A (oeste) e para o B
  (leste), e uma passagem para o meio.

## Grade

Tiles: `#` muro · `.` terra batida · `g` mato · `s` água rasa (anda) ·
`w` água funda (não anda) · `k` ponte de tábuas · `x` caixa · `l` tronco
caído · `A`/`B` bombs · `T` spawn do ataque · `D` spawn da defesa.

```
################################################
################################################
###...........#########gDDDDDDDg################
###..AAAAAAA..gxggggggggDDDDDDDggggggggggg######
###..AAAAAxA..ggggggggggggggggggggggxggggg######
###..AAAAAAA..gggggggggggggggggggggggggggg######
###..AAAAAAl..###########gg############gggg#####
###..AAAAAAl..###########gg############gggg#####
###..AxAAAAA..ggggggg####lg############gxgg#####
###...........ggggggg####gg############gggg#####
###....ll.....ggggggg####gg############gggg#####
###ssss###########ggg####ggwwwwwww#...........##
###ssss##########ggggggggg#wwwwwww#...........##
###ssxs#wwwwwww##ggxggllgg#wwwwwww#..BBBBBBB..##
###ssss#wwwwwww##gggggggggkkkkkkkkk..BBxBBBl..##
###ssss#wwwwwww##gggggggggkkkkkkkkk..BBBBBBl..##
###ssss#wwwwwww##ggggggggg#wwwwwww#..BBBBBBB..##
###ssss#wwwwwww##gggggggxg#wwwwwww#..BBBBBxB..##
###ssls##########ggggggggg#wwwwwww#l.BBBBBBB..##
###ssls##############gggg##wwwwwww#...........##
###ssss######wwwwwwwwkkkkwwwwwwww##...........##
###ssss######wwwwwwwwkkkkwwwwwwww#######gggg####
###ssss######wwwwwwwwkkkkwwwwwwwwww#####gggg####
###sxss######wwwwwwwwkkkkwwwwwwwwww#####ggxg####
###ssss######wwwwwwwwkkkkwwwwwwwwww#####gggg####
###ssss##############gggg########ww#####gggg####
###ssss############ggxggggggg####ww#####gggg####
###sssssssggggggggggTTTTTTTTgggggkkggggggg######
###sssssssgglgggggggTTTTTTTxggxggkkggggggg######
###ssssggggggggggggggggggggggggggkkgggxggg######
################################################
################################################
```

## Para entrar no jogo (depois de aprovado)

- Tiles novos no `maps.js`/`world.js`: `s` (chão), `w` (não anda, não
  bloqueia tiro nem visão — dá para aproveitar o `blockedByWater` do mapa
  Praia em `trash/mapa-praia`), `k` (chão), `l` (sólido baixo).
- Tema `selva` no `map_art.js` (mato, terra, água animada, tábuas,
  troncos, árvores e cabana de fora).
- `holds`, `roles`, `barrier` (saídas da defesa e da garagem do ataque),
  `watch` e `arrows`.
