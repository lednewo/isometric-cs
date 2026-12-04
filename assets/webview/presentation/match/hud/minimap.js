'use strict';
// Minimapa. Ordem de carga: index.html.

// ── Minimapa ────────────────────────────────────────────────────────
// Como o do Valorant: mapa visto de cima, você sempre no centro, e o mapa
// anda por baixo de você. Fica girado como a câmera (45°), então "para
// cima" no minimapa é "para cima" na tela. Seta verde com o cone de visão =
// você; setas azuis = aliados vivos; bomba: o ataque vê sempre, a defesa só
// depois de plantada. Círculo vermelho = até onde os inimigos ouvem os seus
// passos (some quando você anda com Shift / ANDAR).
let minimapBase = null;
let minimapAt = 0;
const MINI = {
  size: 160, // diâmetro do minimapa na tela (px)
  scale: 4.6, // px por metro (≈ 35 m de mapa à vista)
  res: 2, // resolução do desenho (tela retina)
};

/** O mapa inteiro visto de cima, desenhado uma vez (1 tile = scale px). */
function buildMinimapBase() {
  const k = MINI.scale * MINI.res;
  const c = document.createElement('canvas');
  c.width = Math.ceil(world.width * k);
  c.height = Math.ceil(world.height * k);
  const g = c.getContext('2d');
  const solid = (x, y) => isSolidTile(world, x, y);
  for (let ty = 0; ty < world.height; ty++) {
    for (let tx = 0; tx < world.width; tx++) {
      const ch = world.rows[ty][tx];
      let color;
      if (solid(tx, ty)) {
        let edge = false; // só a casca das paredes; o miolo fica vazio
        for (let dy = -1; dy <= 1 && !edge; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = tx + dx; const ny = ty + dy;
            if (nx >= 0 && ny >= 0 && nx < world.width && ny < world.height && !solid(nx, ny)) { edge = true; break; }
          }
        }
        if (!edge) continue;
        color = ch === '#' ? '#1c222b' : '#7a5c3a'; // parede / caixa
      } else {
        color = SITE_TILES.includes(ch) ? '#8a5236' : ch === 'P' ? '#6a4c9c' : ch === '~' ? '#5c5546' : '#58616e';
      }
      g.fillStyle = color;
      // Um tico maior que o tile: sem frestas entre eles.
      g.fillRect(Math.floor(tx * k), Math.floor(ty * k), Math.ceil(k) + 1, Math.ceil(k) + 1);
    }
  }
  return c;
}

/** Centro de cada bomb site (as letras são escritas em pé, por cima). */
function minimapSites() {
  return Object.keys(world.sites).map((site) => {
    const tiles = world.sites[site] || [];
    if (!tiles.length) return null;
    return {
      site,
      x: tiles.reduce((sum, t) => sum + t.x + 0.5, 0) / tiles.length,
      y: tiles.reduce((sum, t) => sum + t.y + 0.5, 0) / tiles.length,
    };
  }).filter(Boolean);
}

/** Ponto do mundo na tela do minimapa, com `cx,cy` no centro. */
function miniPoint(x, y, cx, cy) {
  const dx = (x - cx) * MINI.scale;
  const dy = (y - cy) * MINI.scale;
  // Mesma rotação da câmera: o eixo x do mundo desce para a direita.
  return { x: MINI.size / 2 + (dx - dy) / Math.SQRT2, y: MINI.size / 2 + (dx + dy) / Math.SQRT2 };
}

/** Seta de um agente, já no plano girado do mapa (unidades em metros). */
function miniArrow(g, a, color, size) {
  g.save();
  g.translate(a.x * MINI.scale, a.y * MINI.scale);
  g.rotate(a.angle);
  g.scale(size, size);
  g.beginPath();
  g.moveTo(7, 0); g.lineTo(-5, -5.2); g.lineTo(-2.4, 0); g.lineTo(-5, 5.2); g.closePath();
  g.fillStyle = color; g.fill();
  g.lineWidth = 1.4 / size; g.lineJoin = 'round'; g.strokeStyle = '#0b0d10'; g.stroke();
  g.restore();
}

function drawMinimap(now) {
  const el = hud.minimap;
  if (!el || !round || !world) return;
  if (now - minimapAt < 33) return; // ~30 quadros por segundo
  minimapAt = now;
  if (!minimapBase) minimapBase = buildMinimapBase();
  const S = MINI.size;
  if (el.width !== S * MINI.res) { el.width = el.height = S * MINI.res; }
  const g = el.getContext('2d');
  g.setTransform(MINI.res, 0, 0, MINI.res, 0, 0);
  g.clearRect(0, 0, S, S);
  const player = round.agents.find((a) => a.isPlayer);
  const focus = (player && player.alive ? player : focusAgent()) || player;
  if (!focus) return;
  const side = player ? player.team : round.playerSide;
  // Recorte redondo: tudo o que passa da borda some.
  g.save();
  g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 1, 0, Math.PI * 2); g.clip();
  g.fillStyle = '#0b0d10'; g.fillRect(0, 0, S, S);
  const stormHere = player && player.alive && blizzardAt(round, player.x, player.y);
  if (stormHere && stormHere.until > round.elapsed) {
    // Dentro da Nevasca (de quem for, a Névoa também): minimap todo preto.
    g.fillStyle = '#000';
    g.fillRect(0, 0, S, S);
    g.restore();
    return;
  }
  // Plano do mapa: centro em quem você segue, girado como a câmera.
  g.save();
  g.translate(S / 2, S / 2);
  g.rotate(Math.PI / 4);
  g.translate(-focus.x * MINI.scale, -focus.y * MINI.scale);
  g.drawImage(minimapBase, 0, 0, world.width * MINI.scale, world.height * MINI.scale);
  // Nevasca: o time da Névoa vê a área no minimap.
  for (const z of round.zones) {
    if (z.kind !== 'blizzard' || z.team !== side || z.until <= round.elapsed) continue;
    const reach = stormReach(round, z);
    g.fillStyle = 'rgba(150, 215, 255, 0.45)';
    for (const [k, dist] of z.tiles) {
      if (dist > reach) continue;
      g.fillRect((k % world.width) * MINI.scale, Math.floor(k / world.width) * MINI.scale, MINI.scale + 0.3, MINI.scale + 0.3);
    }
  }
  // Pacificador: a área enquanto o Ferrolho segura a ultimate e durante a
  // contagem (todo mundo vê; azul-piscina é do seu time, laranja do inimigo).
  const peaceArea = (x, y, r, ally, holding, left) => {
    const blink = holding ? 1 : 0.6 + 0.4 * Math.sin(now / Math.max(60, left * 40));
    const rgb = ally ? '63, 208, 201' : '255, 90, 60';
    g.beginPath();
    g.arc(x * MINI.scale, y * MINI.scale, r * MINI.scale, 0, Math.PI * 2);
    g.fillStyle = `rgba(${rgb}, ${(holding ? 0.1 : 0.2) * blink})`; g.fill();
    g.lineWidth = 1.6; g.strokeStyle = `rgba(${rgb}, ${0.95 * blink})`;
    if (holding) g.setLineDash([4, 3]);
    g.stroke();
    g.setLineDash([]);
  };
  if (holdingPeacekeeper(player)) peaceArea(player.x, player.y, FERROLHO.peaceR, true, true, 0);
  for (const dv of round.devices) {
    if (dv.kind === 'peacekeeper') peaceArea(dv.x, dv.y, dv.r, dv.team === side, false, dv.fireAt - round.elapsed);
  }
  // Passos: enquanto você faz barulho, o círculo mostra até onde se ouve.
  if (player && player.alive && player.lastStepAt != null && round.elapsed - player.lastStepAt < 0.6) {
    const fade = 1 - (round.elapsed - player.lastStepAt) / 0.6;
    g.beginPath();
    g.arc(player.x * MINI.scale, player.y * MINI.scale, CONFIG.stepHearRange * MINI.scale, 0, Math.PI * 2);
    g.fillStyle = `rgba(255, 90, 78, ${0.12 * fade})`; g.fill();
    g.lineWidth = 1.5; g.strokeStyle = `rgba(255, 90, 78, ${0.9 * fade})`; g.stroke();
  }
  // Bomba: o ataque sabe onde está; a defesa só vê depois de plantada.
  const bomb = round.bomb;
  if (bomb.state !== 'none' && bomb.state !== 'exploded' && (side === 'attack' || bomb.state === 'planted' || bomb.state === 'defused')) {
    const carrier = bomb.state === 'carried' ? round.agents.find((a) => a.id === bomb.carrierId) : null;
    const bx = (carrier ? carrier.x : bomb.x) * MINI.scale;
    const by = (carrier ? carrier.y : bomb.y) * MINI.scale;
    const blink = bomb.state === 'planted' ? 0.55 + 0.45 * Math.sin(now / 140) : 1;
    g.fillStyle = bomb.state === 'defused' ? '#3fd0c9' : `rgba(255, 70, 60, ${blink})`;
    g.lineWidth = 1.2; g.strokeStyle = '#0b0d10';
    g.fillRect(bx - 3.5, by - 3.5, 7, 7); g.strokeRect(bx - 3.5, by - 3.5, 7, 7);
  }
  for (const a of round.agents) {
    if (!a.alive || a.isPlayer || a.dummy || a.team !== side) continue;
    if (inEnemyStorm(round, a)) continue; // dentro da Nevasca inimiga: some do minimap
    miniArrow(g, a, '#4aa8ff', 0.85);
  }
  if (player && player.alive) {
    // Cone de visão, como no Valorant.
    g.save();
    g.translate(player.x * MINI.scale, player.y * MINI.scale);
    g.rotate(player.angle);
    const cone = g.createRadialGradient(0, 0, 0, 0, 0, 38);
    cone.addColorStop(0, 'rgba(62, 224, 107, 0.38)');
    cone.addColorStop(1, 'rgba(62, 224, 107, 0)');
    g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 38, -0.6, 0.6); g.closePath();
    g.fillStyle = cone; g.fill();
    g.restore();
    miniArrow(g, player, '#3ee06b', 1.15);
  }
  g.restore();
  // Letras dos bomb sites, sempre em pé.
  g.font = '700 12px "Chakra Petch", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const s of minimapSites()) {
    const pt = miniPoint(s.x, s.y, focus.x, focus.y);
    g.lineWidth = 3; g.strokeStyle = '#0b0d10'; g.strokeText(s.site, pt.x, pt.y);
    g.fillStyle = '#ffd9c8'; g.fillText(s.site, pt.x, pt.y);
  }
  g.restore();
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
