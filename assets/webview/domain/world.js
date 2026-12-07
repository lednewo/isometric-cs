'use strict';
// Mundo a partir da grade: tiles, sólidos e piso. Ordem de carga: index.html.

/** Mundo a partir da grade. `map`: definição de `MAPS` (padrão: Porto). */
function createWorld(rows, map = MAPS.porto) {
  const height = rows.length;
  const width = rows[0].length;
  const solid = new Uint8Array(width * height);
  const water = new Uint8Array(width * height);
  let wet = false;
  const sites = {};
  const spawns = { attack: [], defense: [] };
  const portalTiles = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const c = rows[y][x];
      if (SOLID_TILES.includes(c)) solid[y * width + x] = 1;
      if (WATER_TILES.includes(c)) { water[y * width + x] = 1; wet = true; }
      if (SITE_TILES.includes(c)) (sites[c] || (sites[c] = [])).push({ x, y });
      if (c === 'T') spawns.attack.push({ x, y });
      if (c === 'D') spawns.defense.push({ x, y });
      if (c === 'P') portalTiles.push({ x, y });
    }
  }
  // Portais em pares, na ordem da grade (o mapa traz 0 ou 2).
  const portals = [];
  for (let i = 0; i + 1 < portalTiles.length; i += 2) portals.push([portalTiles[i], portalTiles[i + 1]]);
  const barrier = new Uint8Array(width * height);
  for (const seg of map.barrier) {
    // Horizontal {x1, x2, y} ou vertical {x, y1, y2}.
    if (seg.y1 != null) for (let y = seg.y1; y <= seg.y2; y++) barrier[y * width + seg.x] = 1;
    else for (let x = seg.x1; x <= seg.x2; x++) barrier[seg.y * width + x] = 1;
  }
  // barrierOn: o campo de força bloqueia o movimento (só na fase de compra).
  return {
    rows, width, height, solid, sites, siteNames: Object.keys(sites).sort(), spawns, portals,
    map, barrier, barrierOn: false,
    // Água funda (Selva): ninguém anda, mas não bloqueia tiro nem visão.
    water: wet ? water : null,
  };
}

function isBarrierTile(world, tx, ty) {
  if (!world.barrierOn || !world.barrier) return false;
  if (tx < 0 || ty < 0 || tx >= world.width || ty >= world.height) return false;
  return world.barrier[ty * world.width + tx] === 1;
}

function isSolidTile(world, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= world.width || ty >= world.height) return true;
  const i = ty * world.width + tx;
  // dynSolid: paredes de habilidade (Calafetar), por round.
  return world.solid[i] === 1 || (!!world.dynSolid && world.dynSolid[i] === 1);
}

/** Água funda no tile? (fora do mapa: não) */
function isWaterTile(world, tx, ty) {
  if (!world.water || tx < 0 || ty < 0 || tx >= world.width || ty >= world.height) return false;
  return world.water[ty * world.width + tx] === 1;
}

/** Tile onde ninguém anda: sólido ou água funda (o tiro passa pela água). */
function isBlockedTile(world, tx, ty) {
  return isSolidTile(world, tx, ty) || isWaterTile(world, tx, ty);
}

/** Caractere do piso em (x, y) — define o som do passo — ou null fora do mapa. */
function floorAt(world, x, y) {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= world.width || ty >= world.height) return null;
  return world.rows[ty][tx];
}

function siteAt(world, x, y) {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= world.width || ty >= world.height) return null;
  const c = world.rows[ty][tx];
  return SITE_TILES.includes(c) ? c : null;
}
