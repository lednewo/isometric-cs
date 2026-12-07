'use strict';
// Mapas (grades de tiles) e o que cada um define: sites, defesa, campo de força. Ordem de carga: index.html.

// ── Mapas ──────────────────────────────────────────────────────────
// Uma grade de tiles é a única fonte da verdade: gera a malha, a colisão,
// o A* e a linha de visão. Três mapas (cada um com o seu tema visual no
// map_art.js: Porto, Canal e Refinaria), sorteados
// no começo de cada partida (`MAPS`).
// Sólidos (bloqueiam passagem, tiro e visão): '#' prédio, 'x' caixa,
// 'o' barril, 'n' contêiner.
// Chão: '.' concreto, ',' asfalto, '=' chapa de aço, '~' terra,
// 'A'/'B'/'C' bomb sites, 'T' spawn do ataque, 'D' spawn da defesa,
// 'P' portal (par de tiles; teleporta só o ataque).
const SOLID_TILES = '#xon';
const FLOOR_TILES = '.,=~ABCTDP';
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
// meio e as saídas do spawn do ataque. Na fase de compra os dois times já
// andam, cada um do seu lado. Segmentos horizontais {x1, x2, y} (tiles x1..x2
// da linha y) ou verticais {x, y1, y2}; `at` é a coordenada onde o campo
// aparece (a borda do lado de quem fica preso; sem `at`, a própria y ou x).
const DEFENSE_BARRIER = Object.freeze([
  { x1: 4, x2: 6, y: 12 },
  { x1: 14, x2: 15, y: 12 },
  { x1: 18, x2: 19, y: 11 },
  { x1: 38, x2: 40, y: 12 },
  // Saídas da garagem (ataque): corredor norte, beco oeste e galpão leste.
  { x1: 22, x2: 25, y: 24, at: 25 },
  { x: 19, y1: 27, y2: 28, at: 20 },
  { x: 28, y1: 27, y2: 28, at: 28 },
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
      // Saídas da garagem (ataque): margem oeste e galpão leste.
      { x: 18, y1: 27, y2: 28, at: 19 }, { x: 29, y1: 27, y2: 28, at: 29 },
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
      // Saídas da garagem (ataque): corredor norte e as duas laterais.
      { x1: 22, x2: 25, y: 25, at: 26 },
      { x: 18, y1: 27, y2: 28, at: 19 }, { x: 29, y1: 27, y2: 28, at: 29 },
    ]),
    watch: { attack: { x: 24, y: 6 }, defense: { x: 24, y: 27 } },
    arrows: [
      [20.6, 26.3, Math.PI, 'A'], [27.4, 26.3, 0, 'B'],
      [19.5, 16.6, Math.PI, 'A'], [28.5, 16.6, 0, 'B'], [24.0, 15.0, -Math.PI / 2, 'C'],
      [6.5, 20.0, -Math.PI / 2, 'A'], [41.5, 20.0, -Math.PI / 2, 'B'],
    ],
  }),
});
const MAP_IDS = Object.freeze(Object.keys(MAPS));

// Estande de Treino: sem sites, sem campo de força.
const TRAINING_MAP = Object.freeze({
  id: 'treino', name: 'Estande', rows: null, holds: {}, roles: [], barrier: [],
  watch: { attack: { x: 24, y: 3 }, defense: { x: 24, y: 28 } }, arrows: [],
});
