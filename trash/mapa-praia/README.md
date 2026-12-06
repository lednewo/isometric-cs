# Mapa Praia

**Saiu do jogo em 05/12/2026.** Não aparece mais na escolha de mapa nem no
sorteio. Commit original: `5b346a9` (branch `feat/novas-mudancas-10`); o
commit que tirou o mapa reverte esse.

![Visão geral](imagens/visao-geral.jpg)

## A ideia

Esboço feito no AutoCAD ([imagens/esboco-autocad.png](imagens/esboco-autocad.png)):

- B a oeste e A a leste, separados por um **rio** que desce do mar.
- A defesa nasce num **píer dentro do rio** e só chega aos bombs de **balsa**:
  píer → flutuante → porto de cada lado. Cada porto sai num bolsão atrás de
  um **muro em L**, aberto para o bomb.
- **Pedras** nas margens não deixam ver nem atirar entre o bomb e o rio.
- O ataque nasce na areia, ao sul. Um **riacho** cruza a praia e só se passa
  pelas **três pontes** (oeste, meio e leste).
- Elementos de praia: coqueiros, pedras com musgo, canoas na areia,
  gaivotas voando e pousadas, quiosques com telhado de sapé, calçada
  portuguesa, mar com veleiros, boias e farol.

## Como funcionava

- Grade em `buildPraiaRows` (domain/maps.js). Tiles novos: `w` água, `c`
  coqueiro, `r` pedra, `b` barco na areia.
- Água: não bloqueia tiro nem visão, mas ninguém para com o centro nela fora
  de uma balsa (`blockedByWater` em `collides`).
- Balsas (`map.ferries`, [ferries.js](ferries.js)): param 2 s em cada doca e
  atravessam em 3 s, levando quem está em cima (agentes, armas no chão,
  bomba e objetos). O relógio delas anda na fase de compra também.
- Bots: o A* só passa pela água no caminho das balsas (`ferryLane`); o bot
  espera a balsa encostar para subir e descer (`botFerryWait`).
- Arte no tema `praia` do `map_art.js` (balsas com cabine, gaivota em
  modelo próprio, coqueiros instanciados, canoas, espuma na margem).
- Testes em [praia_test.js](praia_test.js).

| | |
| --- | --- |
| ![Balsas](imagens/balsas.jpg) | ![Ponte](imagens/ponte.jpg) |
| ![Praia do ataque](imagens/praia-ataque.jpg) | ![Bomb B](imagens/bomb-b.jpg) |

## Por que saiu / o que melhorar

- Decisão do dono do jogo: a ideia não ficou boa do jeito que estava e
  precisa ser repensada antes de voltar.
- **Equilíbrio**: numa simulação com bots, o ataque ganhou 35 de 40 rounds
  (no Porto, com o mesmo teste, 31 de 40). A defesa perde tempo esperando as
  balsas para girar entre os bombs.
- Pontos para repensar:
  - tempo das balsas (espera e travessia) ou balsas que saem quando alguém
    embarca;
  - se o ataque pode usar as balsas (hoje pode, e chega ao píer da defesa);
  - o lado do ataque: pontes no riacho ou outra mecânica parecida com as
    balsas (vagonetes, ponte levadiça, tirolesa);
  - mapa em pé (como no esboço) ou deitado (como os outros 48×32).

## Como trazer de volta

```bash
git cherry-pick 5b346a9          # ou, se o código já mudou muito:
git apply --3way trash/mapa-praia/praia.patch
```

Depois: `node --test test/webview/*.js`, `flutter analyze` e `flutter test`
(o patch mexe em `GameMap`, nos ARB, no minimapa e na miniatura
`assets/images/maps/map_praia.png`).
