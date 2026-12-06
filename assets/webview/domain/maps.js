'use strict';
// Mapas (grades de tiles) e o que cada um define: sites, defesa, campo de força. Ordem de carga: index.html.

// ── Mapas ──────────────────────────────────────────────────────────
// Uma grade de tiles é a única fonte da verdade: gera a malha, a colisão,
// o A* e a linha de visão. Três mapas (cada um com o seu tema visual no
// map_art.js: Porto, Canal e Refinaria), sorteados
// no começo de cada partida (`MAPS`).
// Sólidos (bloqueiam passagem, tiro e visão): '#' prédio, 'x' caixa,
// 'o' barril, 'n' contêiner, 'c' coqueiro, 'r' pedra, 'b' barco na areia.
// Água ('w', Praia): não bloqueia tiro nem visão, mas só se anda nela em
// cima de uma balsa (domain/ferries.js).
// Chão: '.' concreto, ',' asfalto, '=' chapa de aço (madeira na Praia),
// '~' terra (areia na Praia),
// 'A'/'B'/'C' bomb sites, 'T' spawn do ataque, 'D' spawn da defesa,
// 'P' portal (par de tiles; teleporta só o ataque).
const SOLID_TILES = '#xoncrb';
const FLOOR_TILES = '.,=~ABCTDP';
const WATER_TILES = 'w';
const SITE_TILES = 'ABC';
const MAP_W = 48;
const MAP_H = 32;

function mapGrid() {
  const g = Array.from({ length: MAP_H }, () => Array(MAP_W).fill('#'));
  const rect = (x, y, w, h, c = '.') => {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) g[yy][xx] = c;
  };
  const put = (c, list) => list.forEach(([x, y]) => { g[y][x] = c; });
  return { g, rect, put };
}

const DEFENSE_HOLDS = Object.freeze({
  A: [{ x: 5, y: 10 }, { x: 12, y: 7 }],
  B: [{ x: 36, y: 10 }, { x: 43, y: 9 }],
  mid: [{ x: 18, y: 9 }],
});

/** Porto: 2 sites e um meio (praça) com acesso aos dois. */
function buildMapRows() {
  const { g, rect, put } = mapGrid();
  // Portaria (spawn da defesa) e cais norte, que liga A ↔ portaria ↔ B.
  rect(20, 2, 8, 4);
  rect(21, 2, 6, 2, 'D');
  rect(13, 3, 22, 2);
  // Site A: pátio de contêineres (asfalto). Site B: armazém (chapa de aço).
  rect(3, 3, 11, 9, ',');
  rect(4, 4, 8, 6, 'A');
  rect(34, 3, 11, 9, '=');
  rect(36, 4, 8, 6, 'B');
  // Garagem (spawn do ataque).
  rect(20, 25, 8, 5, ',');
  rect(21, 27, 6, 2, 'T');
  // Rota oeste: beco de terra da garagem até o pátio A.
  rect(4, 27, 17, 2, '~');
  rect(4, 11, 3, 18, '~');
  // Centro: corredor, praça e passagem para a portaria.
  rect(22, 16, 4, 10);
  rect(17, 12, 14, 5, ',');
  rect(18, 5, 2, 7);
  // Atalho da praça para a lateral leste do pátio A.
  rect(14, 13, 4, 2, ',');
  rect(14, 10, 2, 5, ',');
  // Galpões do B: da garagem para leste, sobem, sala e entrada do armazém.
  rect(27, 27, 16, 2, '=');
  rect(40, 18, 3, 11, '=');
  rect(35, 17, 9, 5, '=');
  rect(38, 11, 3, 7, '=');
  // Praça → galpões.
  rect(30, 15, 6, 3, ',');
  // Cobertura: caixas, contêineres e barris.
  put('x', [[5, 4], [11, 9], [42, 8], [42, 9], [20, 14], [27, 13], [5, 22], [37, 19], [20, 25]]);
  put('n', [[7, 6], [8, 6], [7, 7], [38, 6], [39, 6]]);
  put('o', [[12, 4], [16, 3], [31, 4], [27, 5], [6, 18], [4, 14], [12, 27], [34, 28], [30, 17],
    [25, 13], [36, 21], [43, 21], [27, 25], [25, 23], [41, 25]]);
  return g.map((row) => row.join(''));
}

// Campo de força da fase de compra: fecha as saídas do lado da defesa para o
// meio. Na fase de compra a defesa já anda até os sites; o ataque espera no
// spawn. Segmentos horizontais: tiles x1..x2 da linha y.
const DEFENSE_BARRIER = Object.freeze([
  { x1: 4, x2: 6, y: 12 },
  { x1: 14, x2: 15, y: 12 },
  { x1: 18, x2: 19, y: 11 },
  { x1: 38, x2: 40, y: 12 },
]);

/**
 * Canal: 2 sites e SEM meio. Cada site tem a sua rota (oeste → A, leste → B)
 * e o único atalho entre as rotas é o par de portais, que só o ataque usa.
 * A defesa gira pela passarela norte, atrás dos sites.
 */
function buildCanalRows() {
  const { g, rect, put } = mapGrid();
  // Eclusa (spawn da defesa) e passarela norte ligando A ↔ eclusa ↔ B.
  rect(20, 2, 8, 4);
  rect(21, 2, 6, 2, 'D');
  rect(14, 4, 20, 2);
  // Site A (noroeste, asfalto) e B (nordeste, chapa).
  rect(3, 3, 12, 10, ',');
  rect(4, 4, 9, 7, 'A');
  rect(33, 3, 12, 10, '=');
  rect(35, 4, 9, 7, 'B');
  // Garagem (spawn do ataque).
  rect(19, 25, 10, 5, ',');
  rect(20, 27, 8, 2, 'T');
  // Rota oeste: margem de terra, casa de bombas e duas entradas do A.
  rect(6, 27, 13, 2, '~');
  rect(6, 13, 3, 16, '~');
  rect(4, 17, 7, 5);
  rect(11, 19, 4, 2);
  rect(13, 13, 2, 8);
  // Rota leste: galpão de chapa e duas entradas do B.
  rect(29, 27, 13, 2, '=');
  rect(39, 13, 3, 16, '=');
  rect(37, 17, 7, 5);
  rect(33, 19, 4, 2);
  rect(33, 13, 2, 8);
  // Portais nas salas das duas rotas.
  put('P', [[7, 19], [40, 19]]);
  put('x', [[5, 5], [11, 9], [12, 9], [36, 9], [37, 9], [42, 5], [5, 17], [42, 17], [14, 27], [33, 27]]);
  put('n', [[8, 7], [9, 7], [38, 7], [39, 7]]);
  put('o', [[16, 4], [31, 5], [7, 24], [40, 23], [4, 21], [43, 21], [13, 15], [34, 15], [20, 25], [27, 25]]);
  return g.map((row) => row.join(''));
}

/**
 * Refinaria: 3 sites. A (oeste), B (leste) e C (norte, colado na sala de
 * controle da defesa); um meio (pátio) dá acesso ao A, ao B e à sala.
 */
function buildRefinariaRows() {
  const { g, rect, put } = mapGrid();
  // Site C (norte) e sala de controle (spawn da defesa) logo abaixo.
  rect(16, 2, 16, 6);
  rect(18, 3, 12, 4, 'C');
  rect(22, 8, 4, 2);
  rect(20, 10, 8, 4);
  rect(21, 11, 6, 2, 'D');
  // Site A (oeste) e B (leste), ligados ao C pelo norte e à sala de controle.
  rect(3, 6, 11, 10, ',');
  rect(4, 7, 8, 7, 'A');
  rect(34, 6, 11, 10, '=');
  rect(36, 7, 8, 7, 'B');
  rect(12, 4, 4, 3, ',');
  rect(32, 4, 4, 3, '=');
  rect(14, 11, 6, 2);
  rect(28, 11, 6, 2);
  // Garagem (spawn do ataque) e meio: corredor, pátio e ligações.
  rect(19, 26, 10, 4, ',');
  rect(20, 27, 8, 2, 'T');
  rect(22, 18, 4, 8);
  rect(17, 16, 14, 3, ',');
  rect(10, 16, 7, 2, ',');
  rect(31, 16, 7, 2, '=');
  rect(23, 14, 2, 2);
  // Rotas laterais.
  rect(5, 27, 14, 2, '~');
  rect(5, 16, 3, 13, '~');
  rect(29, 27, 14, 2, '=');
  rect(40, 16, 3, 13, '=');
  put('x', [[6, 8], [10, 12], [37, 12], [41, 8], [18, 17], [29, 17], [22, 4], [25, 5], [6, 22], [41, 22]]);
  put('n', [[8, 10], [9, 10], [38, 10], [39, 10]]);
  put('o', [[16, 5], [31, 5], [12, 14], [35, 17], [22, 21], [25, 24], [14, 28], [33, 27], [19, 26], [28, 26]]);
  return g.map((row) => row.join(''));
}

/**
 * Praia: o rio desce do mar entre os dois bombs (B a oeste, A a leste). A
 * defesa nasce no píer, dentro do rio, e só chega aos bombs de balsa: píer →
 * flutuante → porto de cada lado, que sai atrás de um muro em L. Pedras nas
 * margens não deixam ver nem atirar entre o bomb e o rio. O ataque nasce na
 * areia, ao sul; um riacho cruza a praia e só se passa pelas três pontes
 * (oeste, meio e leste). O meio fecha no norte com pedras e abre para os
 * corredores pelas passagens nas paredes dos quiosques.
 */
function buildPraiaRows() {
  const { g, rect, put } = mapGrid();
  // Rio (aberto para o mar na borda norte) e pedras das margens.
  rect(15, 0, 18, 15, 'w');
  rect(14, 0, 1, 11, 'r');
  rect(33, 0, 1, 11, 'r');
  rect(14, 15, 20, 1, 'r');
  // Píer (spawn da defesa), flutuante e os dois portos.
  rect(20, 1, 8, 3, '=');
  rect(21, 1, 6, 2, 'D');
  rect(22, 10, 4, 4, '=');
  rect(15, 11, 2, 3, '=');
  rect(31, 11, 2, 3, '=');
  // Bombs: B (oeste) e A (leste), na areia.
  rect(1, 1, 13, 10, '~');
  rect(3, 2, 8, 6, 'B');
  rect(34, 1, 13, 10, '~');
  rect(37, 2, 8, 6, 'A');
  // Saída de cada porto: bolsão atrás do muro em L, aberto para o bomb.
  rect(8, 11, 7, 4, '~');
  rect(8, 15, 6, 3, '~');
  rect(33, 11, 7, 4, '~');
  rect(34, 15, 6, 3, '~');
  // Corredores laterais (do riacho até o bomb) e o meio.
  rect(1, 11, 6, 11, '~');
  rect(1, 19, 13, 3, '~');
  rect(41, 11, 6, 11, '~');
  rect(34, 19, 13, 3, '~');
  rect(15, 16, 18, 6, '~');
  rect(14, 19, 1, 2, '~');
  rect(33, 19, 1, 2, '~');
  // Muros em L (quiosques).
  rect(1, 11, 4, 1, '#');
  rect(7, 11, 1, 8, '#');
  rect(7, 18, 7, 1, '#');
  rect(43, 11, 4, 1, '#');
  rect(40, 11, 1, 8, '#');
  rect(34, 18, 7, 1, '#');
  // Riacho e as três pontes de madeira.
  rect(1, 22, 46, 2, 'w');
  rect(3, 22, 3, 2, '=');
  rect(22, 22, 4, 2, '=');
  rect(42, 22, 3, 2, '=');
  // Praia do ataque, calçadão e o spawn.
  rect(1, 24, 46, 6, '~');
  rect(1, 30, 46, 1);
  rect(21, 28, 6, 2, 'T');
  // Cobertura: coqueiros, barcos na areia, caixas e barris.
  put('c', [[6, 9], [12, 8], [41, 9], [35, 8], [3, 15], [44, 15], [18, 18], [29, 18],
    [8, 26], [39, 26], [15, 28], [32, 28], [4, 28], [43, 28], [10, 20], [37, 20]]);
  put('b', [[23, 18], [24, 18], [11, 25], [12, 25], [35, 25], [36, 25]]);
  put('x', [[5, 5], [9, 3], [42, 5], [38, 3], [17, 20], [30, 20], [19, 26], [28, 26]]);
  put('o', [[20, 3], [27, 3], [2, 20], [45, 20], [12, 13], [35, 13]]);
  return g.map((row) => row.join(''));
}

/**
 * Os mapas da partida. Cada um: grade (`rows`), pontos de defesa por papel
 * (`holds`), papéis dos 5 bots da defesa (`roles`, sorteados no round),
 * campo de força (`barrier`), para onde bot parado olha (`watch`) e setas
 * pintadas no chão (`arrows`: [x, y, ângulo, site]).
 */
const MAPS = Object.freeze({
  porto: Object.freeze({
    id: 'porto', name: 'Porto', rows: buildMapRows,
    holds: DEFENSE_HOLDS,
    roles: ['A', 'A', 'B', 'B', 'mid'],
    barrier: DEFENSE_BARRIER,
    watch: { attack: { x: 24, y: 3 }, defense: { x: 24, y: 28 } },
    arrows: [
      [19.6, 14.6, Math.PI, 'A'], [28.4, 14.2, 0, 'B'],
      [21.2, 26.2, Math.PI, 'A'], [26.6, 26.2, 0, 'B'],
      [15.0, 4.3, Math.PI, 'A'], [33.0, 3.8, 0, 'B'],
      [5.5, 25.0, -Math.PI / 2, 'A'], [41.5, 23.4, -Math.PI / 2, 'B'],
    ],
  }),
  canal: Object.freeze({
    id: 'canal', name: 'Canal', rows: buildCanalRows,
    holds: Object.freeze({
      A: [{ x: 7, y: 12 }, { x: 13, y: 11 }],
      B: [{ x: 40, y: 12 }, { x: 34, y: 11 }],
      rot: [{ x: 24, y: 5 }],
    }),
    roles: ['A', 'A', 'B', 'B', 'rot'],
    barrier: Object.freeze([
      { x1: 6, x2: 8, y: 13 }, { x1: 13, x2: 14, y: 13 },
      { x1: 39, x2: 41, y: 13 }, { x1: 33, x2: 34, y: 13 },
    ]),
    watch: { attack: { x: 24, y: 4 }, defense: { x: 24, y: 28 } },
    arrows: [
      [20.6, 26.0, Math.PI, 'A'], [27.4, 26.0, 0, 'B'],
      [7.5, 15.0, -Math.PI / 2, 'A'], [40.5, 15.0, -Math.PI / 2, 'B'],
      [18.0, 5.0, Math.PI, 'A'], [29.0, 5.0, 0, 'B'],
    ],
  }),
  refinaria: Object.freeze({
    id: 'refinaria', name: 'Refinaria', rows: buildRefinariaRows,
    holds: Object.freeze({
      A: [{ x: 6, y: 14 }, { x: 12, y: 13 }],
      B: [{ x: 41, y: 14 }, { x: 35, y: 13 }],
      C: [{ x: 24, y: 7 }],
    }),
    roles: ['A', 'A', 'B', 'B', 'C'],
    barrier: Object.freeze([
      { x1: 5, x2: 7, y: 16 }, { x1: 10, x2: 13, y: 16 },
      { x1: 40, x2: 42, y: 16 }, { x1: 34, x2: 37, y: 16 },
      { x1: 23, x2: 24, y: 14 },
    ]),
    watch: { attack: { x: 24, y: 6 }, defense: { x: 24, y: 27 } },
    arrows: [
      [20.6, 26.3, Math.PI, 'A'], [27.4, 26.3, 0, 'B'],
      [19.5, 16.6, Math.PI, 'A'], [28.5, 16.6, 0, 'B'], [24.0, 15.0, -Math.PI / 2, 'C'],
      [6.5, 20.0, -Math.PI / 2, 'A'], [41.5, 20.0, -Math.PI / 2, 'B'],
    ],
  }),
  praia: Object.freeze({
    id: 'praia', name: 'Praia', rows: buildPraiaRows,
    holds: Object.freeze({
      B: [{ x: 4, y: 9 }, { x: 11, y: 6 }],
      A: [{ x: 43, y: 9 }, { x: 36, y: 6 }],
      rot: [{ x: 24, y: 12 }],
    }),
    roles: ['A', 'A', 'B', 'B', 'rot'],
    barrier: Object.freeze([{ x1: 5, x2: 6, y: 11 }, { x1: 41, x2: 42, y: 11 }]),
    watch: { attack: { x: 24, y: 5 }, defense: { x: 24, y: 27 } },
    arrows: [
      [20.4, 26.6, Math.PI, 'B'], [27.6, 26.6, 0, 'A'],
      [4.5, 20.0, -Math.PI / 2, 'B'], [43.5, 20.0, -Math.PI / 2, 'A'],
      [16.4, 19.5, Math.PI, 'B'], [31.6, 19.5, 0, 'A'],
    ],
    // Balsas: retângulo w×h que vai de (x0, y0) a (x1, y1) e volta; para
    // `wait` s em cada doca e leva `travel` s na travessia.
    ferries: Object.freeze([
      Object.freeze({ id: 'pier', x0: 22.5, y0: 4, x1: 22.5, y1: 7, w: 3, h: 3, wait: 2, travel: 3, phase: 0 }),
      Object.freeze({ id: 'oeste', x0: 17, y0: 11, x1: 20, y1: 11, w: 2, h: 3, wait: 2, travel: 3, phase: 2.5 }),
      Object.freeze({ id: 'leste', x0: 29, y0: 11, x1: 26, y1: 11, w: 2, h: 3, wait: 2, travel: 3, phase: 2.5 }),
    ]),
  }),
});
const MAP_IDS = Object.freeze(Object.keys(MAPS));

// Estande de Treino: sem sites, sem campo de força.
const TRAINING_MAP = Object.freeze({
  id: 'treino', name: 'Estande', rows: null, holds: {}, roles: [], barrier: [],
  watch: { attack: { x: 24, y: 3 }, defense: { x: 24, y: 28 } }, arrows: [],
});
