'use strict';
// Dados do minimapa para o Flutter. Ordem de carga: index.html.

// ── Minimapa ────────────────────────────────────────────────────────
// O desenho é do Flutter (lib/presentation/hud/content/hud_minimap.dart):
// mapa visto de cima, você no centro, girado como a câmera (45°). Aqui só
// saem dados, sem texto e sem pixel: a grade do mapa uma vez por partida
// (`mapInfo`) e a cada ~33 ms o que se move (`minimap`). Regras de quem vê
// o quê (bomba, Nevasca, aliados) são da cena e ficam aqui.
let minimapSent = '';
let minimapAt = -Infinity;

/** Página/round novo: o próximo quadro sai mesmo se for igual. */
function resetMinimap() {
  minimapSent = '';
  minimapAt = -Infinity;
}

/**
 * O mapa inteiro visto de cima, uma letra por tile: `#` parede e `x` caixa
 * (só a casca; o miolo é ` `, vazio), `s` bomb site, `p` zona roxa, `d` terra
 * e `.` chão.
 */
function minimapRows() {
  const solid = (x, y) => isSolidTile(world, x, y);
  const rows = [];
  for (let ty = 0; ty < world.height; ty++) {
    let line = '';
    for (let tx = 0; tx < world.width; tx++) {
      const ch = world.rows[ty][tx];
      if (solid(tx, ty)) {
        let edge = false;
        for (let dy = -1; dy <= 1 && !edge; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = tx + dx; const ny = ty + dy;
            if (nx >= 0 && ny >= 0 && nx < world.width && ny < world.height && !solid(nx, ny)) { edge = true; break; }
          }
        }
        line += !edge ? ' ' : ch === '#' ? '#' : 'x';
      } else {
        line += SITE_TILES.includes(ch) ? 's' : ch === 'P' ? 'p' : ch === '~' ? 'd' : '.';
      }
    }
    rows.push(line);
  }
  return rows;
}

/** Centro de cada bomb site (as letras são escritas em pé, por cima). */
function minimapSites() {
  return Object.keys(world.sites).map((site) => {
    const tiles = world.sites[site] || [];
    if (!tiles.length) return null;
    return {
      site,
      x: round2(tiles.reduce((sum, t) => sum + t.x + 0.5, 0) / tiles.length),
      y: round2(tiles.reduce((sum, t) => sum + t.y + 0.5, 0) / tiles.length),
    };
  }).filter(Boolean);
}

/** Manda o mapa do minimapa (`mapInfo`): a cada partida/treino novo. */
function publishMapInfo() {
  if (!world) return;
  postMessage('mapInfo', { map: { width: world.width, height: world.height, rows: minimapRows(), sites: minimapSites() } });
}

/** O que se move no minimapa agora (`null` sem round). Coordenadas em metros. */
function minimapStateOf(now) {
  if (!round || !world) return null;
  const player = round.agents.find((a) => a.isPlayer);
  const focus = (player && player.alive ? player : focusAgent()) || player;
  if (!focus) return null;
  const side = player ? player.team : round.playerSide;
  const p2 = round2;
  const state = { fx: p2(focus.x), fy: p2(focus.y) };
  const stormHere = player && player.alive && blizzardAt(round, player.x, player.y);
  if (stormHere && stormHere.until > round.elapsed) {
    // Dentro da Nevasca (de quem for, a Névoa também): minimap todo preto.
    state.dark = true;
    return state;
  }
  // Nevasca: o time da Névoa vê a área no minimap (índices de tile).
  const storm = [];
  for (const z of round.zones) {
    if (z.kind !== 'blizzard' || z.team !== side || z.until <= round.elapsed) continue;
    const reach = stormReach(round, z);
    for (const [k, dist] of z.tiles) if (dist <= reach) storm.push(k);
  }
  if (storm.length) state.storm = storm;
  // Pacificador: a área enquanto o Ferrolho segura a ultimate e durante a
  // contagem (todo mundo vê; do seu time ou do inimigo).
  const peace = [];
  if (holdingPeacekeeper(player)) peace.push({ x: p2(player.x), y: p2(player.y), r: FERROLHO.peaceR, ally: true, holding: true, blink: 1 });
  for (const dv of round.devices) {
    if (dv.kind !== 'peacekeeper') continue;
    const left = dv.fireAt - round.elapsed;
    peace.push({ x: p2(dv.x), y: p2(dv.y), r: dv.r, ally: dv.team === side, holding: false,
      blink: p2(0.6 + 0.4 * Math.sin(now / Math.max(60, left * 40))) });
  }
  if (peace.length) state.peace = peace;
  // Passos: enquanto você faz barulho, o círculo mostra até onde se ouve.
  if (player && player.alive && player.lastStepAt != null && round.elapsed - player.lastStepAt < 0.6) {
    state.steps = { r: CONFIG.stepHearRange, fade: p2(1 - (round.elapsed - player.lastStepAt) / 0.6) };
  }
  // Bomba: o ataque sabe onde está; a defesa só vê depois de plantada.
  const bomb = round.bomb;
  if (bomb.state !== 'none' && bomb.state !== 'exploded' && (side === 'attack' || bomb.state === 'planted' || bomb.state === 'defused')) {
    const carrier = bomb.state === 'carried' ? round.agents.find((a) => a.id === bomb.carrierId) : null;
    state.bomb = {
      x: p2(carrier ? carrier.x : bomb.x),
      y: p2(carrier ? carrier.y : bomb.y),
      defused: bomb.state === 'defused',
      blink: bomb.state === 'planted' ? p2(0.55 + 0.45 * Math.sin(now / 140)) : 1,
    };
  }
  state.allies = round.agents
    .filter((a) => a.alive && !a.isPlayer && !a.dummy && a.team === side && !inEnemyStorm(round, a)) // dentro da Nevasca inimiga: some
    .map((a) => ({ x: p2(a.x), y: p2(a.y), a: p2(a.angle) }));
  if (player && player.alive) state.player = { x: p2(player.x), y: p2(player.y), a: p2(player.angle) };
  return state;
}

/** Manda o minimapa (`minimap`) se mudou: ~30 por segundo no máximo. */
function publishMinimap(now) {
  if (now - minimapAt < 33) return;
  minimapAt = now;
  const state = minimapStateOf(now);
  if (!state) return;
  const json = JSON.stringify(state);
  if (json === minimapSent) return;
  minimapSent = json;
  postMessage('minimap', { state });
}

function updateHud() {
  // Cronômetro, vivos, objetivo, vida, munição, créditos, o texto/progresso
  // do meio da tela e os botões de ação estão no Flutter (`hudState`).
  if (!round) return;
  const player = round.agents.find((a) => a.isPlayer);
  const training = round.mode === 'training';
  if (hudCache.training !== training) {
    hudCache.training = training;
    container.classList.toggle('training', training);
  }

  checkUltReady(player);
  const blind = player && player.alive ? Math.max(0, Math.min(1, (player.blindUntil - round.elapsed) / 0.6)) : 0;
  if (hudCache.blind !== blind) { hudCache.blind = blind; hud.blind.style.opacity = String(blind * 0.96); }
  // Bordas da tela: gelo (Frente Fria, Geada, Nevasca) e choque (Pacificador).
  const frost = player && player.alive && player.frostUntil > round.elapsed;
  const shock = player && player.alive && player.detainedUntil > round.elapsed;
  if (hudCache.frost !== frost && hud.frost) { hudCache.frost = frost; hud.frost.style.opacity = frost ? '1' : '0'; }
  if (hudCache.shock !== shock && hud.shock) { hudCache.shock = shock; hud.shock.style.opacity = shock ? '1' : '0'; }

  // Sem ação de objetivo por perto, solta o botão (o Flutter o esconde).
  if (player && !actionFor(world, round, player)) input.action = false;
}
