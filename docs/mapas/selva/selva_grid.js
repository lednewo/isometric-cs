'use strict';
// Mapa Selva (proposta, ainda fora do jogo). Grade 48×32 no mesmo formato
// dos outros mapas. Tiles:
//   '#' muro de pedra   'w' água funda (rio/lago: não anda, tiro e visão passam)
//   's' água rasa (anda normal: caminho alagado do ataque para o A)
//   'g' chão de mato    '.' terra batida   'k' ponte/passarela de tábuas
//   'x' caixa (cover)   'l' tronco caído (cover)
//   'A'/'B' bomb sites  'T' spawn do ataque  'D' spawn da defesa
function buildSelvaRows() {
  const W = 48, H = 32;
  const g = Array.from({ length: H }, () => Array(W).fill('#'));
  const rect = (x, y, w, h, c) => { for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) g[yy][xx] = c; };
  const put = (c, list) => list.forEach(([x, y]) => { g[y][x] = c; });

  // ── Defesa (norte): acampamento com o rádio, corredor para o A e para o B.
  rect(23, 2, 9, 4, 'g');
  rect(24, 2, 7, 2, 'D');
  rect(14, 3, 9, 3, 'g');          // corredor norte: spawn → A
  rect(32, 3, 10, 3, 'g');         // corredor norte: spawn → B
  rect(39, 6, 4, 5, 'g');          // desce para o B

  // ── Bomb A (noroeste): clareira de terra batida, só o essencial.
  rect(3, 2, 11, 9, '.');
  rect(5, 3, 7, 6, 'A');

  // ── Bomb B (leste): pátio do antigo posto, aberto.
  rect(35, 11, 11, 10, '.');
  rect(37, 13, 7, 6, 'B');

  // ── Meio: acampamento da barraca, com saídas para o A, para a defesa e para o B.
  rect(17, 12, 9, 7, 'g');
  rect(18, 8, 3, 4, 'g');          // meio → A (sobe)
  rect(14, 8, 4, 3, 'g');          // ... e entra no A pelo leste
  rect(25, 6, 2, 6, 'g');          // meio → spawn da defesa (passa pelo bloco quadrado)
  rect(26, 14, 9, 2, 'k');         // ponte de troncos sobre o rio: meio → B
  rect(27, 11, 7, 3, 'w');         // rio da direita (por baixo e por cima da ponte)
  rect(27, 16, 7, 4, 'w');

  // ── Ataque (sul): clareira do spawn e as três rotas.
  rect(19, 26, 10, 4, 'g');
  rect(20, 27, 8, 2, 'T');
  // Rota do meio: passarela grande de tábuas sobre o rio de baixo.
  rect(21, 19, 4, 7, 'g');
  rect(21, 20, 4, 5, 'k');
  rect(13, 20, 8, 5, 'w');         // rio de baixo (cercado de muro)
  rect(25, 20, 8, 5, 'w');
  // Rota oeste: caminho alagado (raso, anda normal) até o A.
  rect(4, 27, 15, 3, 'g');
  rect(3, 11, 4, 19, 's');
  rect(4, 27, 6, 2, 's');
  rect(3, 10, 4, 1, '.');          // sai na entrada sul do A
  // Rota leste: margem até a pontezinha do riacho, depois sobe para o B.
  rect(29, 27, 13, 3, 'g');
  rect(33, 22, 2, 5, 'w');         // riacho
  rect(33, 27, 2, 3, 'k');         // pontezinha de tábuas
  rect(40, 21, 4, 6, 'g');

  // ── Lago da esquerda: dentro dos muros (só de enfeite, não se anda).
  rect(8, 13, 7, 5, 'w');

  // ── Cover (caixas e troncos caídos) nas entradas e saídas.
  put('x', [
    [10, 4], [6, 8],                 // A: só duas caixas
    [39, 14], [42, 17],              // B: só duas caixas
    [15, 3], [36, 4], [40, 8],       // corredores da defesa
    [19, 13], [24, 17],              // meio
    [21, 26], [27, 28],              // saída do spawn
    [30, 28], [38, 29], [42, 23],    // rota leste e entrada do B
    [4, 23], [5, 13],                // rota alagada
  ]);
  put('l', [
    [7, 10], [8, 10],                // entrada sul do A
    [15, 8], [15, 9],                // entrada leste do A
    [35, 18],                        // entrada oeste do B (saída da ponte)
    [41, 21], [42, 21],              // entrada sul do B
    [22, 13], [23, 13],              // meio
    [5, 18], [5, 19],                // meio da rota alagada
    [12, 28],                        // rota oeste perto do spawn
    [25, 8],                         // passagem meio → defesa
  ]);
  return g.map((r) => r.join(''));
}
if (typeof module !== 'undefined') module.exports = { buildSelvaRows };
