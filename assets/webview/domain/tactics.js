'use strict';
// Tática dos bots: como um time de Valorant joga o round. Ordem de carga: index.html.
//
// Ataque: o time se junta num ponto antes do site escolhido (stage) e entra
// junto (execute), soltando habilidade de entrada no site. Às vezes um bot
// fica de lurk no outro site para pegar quem roda. Bomba plantada: segura
// em volta dela (fora de cima dela) e, ao ouvir o desarme, vai para cima e
// atira na direção da bomba, mesmo sem ver (fumaça), e solta habilidade de
// dano em cima dela.
//
// Defesa: cada site com sua dupla (âncora + segundo) e um flexível no meio
// (papéis do mapa). Aliado morto num site ou inimigo visto lá = chamado de
// rotação: o flexível e o segundo do outro site vão ajudar; a âncora fica.
// Bomba plantada: retake — o mais perto só desarma com o site limpo (ou com
// pouco tempo de bomba); os outros cobrem em volta.
//
// Todos: som de inimigo perto faz o bot parar e segurar o ângulo de onde veio
// (pré-mira). A Aurora (suporte) procura e cura aliado ferido sempre que dá.

const TACTICS = Object.freeze({
  stageBack: 9, // m antes do site (pelo caminho) onde o ataque se junta
  executeAt: 28, // s de round: o ataque entra mesmo sem todos juntos
  plantRush: 40, // faltando isto (s) no round, quem leva a bomba vai direto plantar
  gatherR: 4.5, // raio para contar quem já chegou no stage
  siteR: 9, // m do centro do site: morte ou inimigo ali chama rotação
  callMemory: 25, // s que o chamado de rotação vale
  soundHoldR: 8, // m: som de inimigo mais perto que isso → para e segura o ângulo
  soundHoldTime: 1.6, // s segurando o ângulo depois do som
  retakeClear: 3, // s sem ver inimigo perto da bomba para começar a desarmar
  retakeRush: 12, // s de bomba: abaixo disso desarma de qualquer jeito
  healR: 14, // m: a Aurora vai até o aliado ferido até essa distância
  healHp: 75, // aliado com menos vida que isso precisa de cura
  utilR: 14, // m do site: solta habilidade de entrada
  denyR: 18, // m da bomba: habilidade de dano para tirar quem desarma
});

function siteCenter(world, site) {
  const tiles = world.sites[site] || [];
  if (!tiles.length) return null;
  let x = 0;
  let y = 0;
  for (const t of tiles) { x += t.x + 0.5; y += t.y + 0.5; }
  return { x: x / tiles.length, y: y / tiles.length };
}

/** Site mais perto do ponto (por centro), ou null se o mapa não tem site. */
function nearestSite(world, p) {
  let best = null;
  let bestD = Infinity;
  for (const s of world.siteNames || []) {
    const c = siteCenter(world, s);
    if (!c) continue;
    const d = Math.hypot(c.x - p.x, c.y - p.y);
    if (d < bestD) { bestD = d; best = s; }
  }
  return best ? { site: best, dist: bestD } : null;
}

/** Ponto do caminho a `back` metros antes do fim (de `from` até `to`). */
function pointBefore(world, from, to, back, portals) {
  const path = findPath(world, Math.floor(from.x), Math.floor(from.y), Math.floor(to.x), Math.floor(to.y), portals);
  if (!path || !path.length) return { x: from.x, y: from.y };
  let acc = 0;
  for (let i = path.length - 1; i > 0; i--) {
    const step = Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
    if (step > 2) return path[i]; // portal: junta logo depois dele
    acc += step;
    if (acc >= back) return path[i - 1];
  }
  return path[0];
}

/** Tile de chão do spawn mais perto do centro (o centro pode cair em caixa). */
function spawnCenter(world, team) {
  const list = (world.spawns && world.spawns[team]) || [];
  if (!list.length) return null;
  let x = 0;
  let y = 0;
  for (const t of list) { x += t.x + 0.5; y += t.y + 0.5; }
  return floorNear(list, x / list.length, y / list.length);
}

/** Tile da lista mais perto do ponto, como ponto no centro do tile. */
function floorNear(tiles, x, y) {
  let best = tiles[0];
  for (const t of tiles) if (Math.hypot(t.x + 0.5 - x, t.y + 0.5 - y) < Math.hypot(best.x + 0.5 - x, best.y + 0.5 - y)) best = t;
  return { x: best.x + 0.5, y: best.y + 0.5 };
}

/** Ponto de chão do site perto do centro (alvo dos caminhos). */
function siteFloor(world, site) {
  const c = siteCenter(world, site);
  return c && floorNear(world.sites[site], c.x, c.y);
}

/** O plano do round, criado na primeira vez que um bot pensa. */
function teamTactics(world, round) {
  if (round.tactics) return round.tactics;
  const t = { at: -1, stats: { rotations: 0, spray: 0, heals: 0, util: 0 }, attack: null, defense: { call: null } };
  round.tactics = t;
  const bots = round.agents.filter((a) => a.bot && a.team === 'attack' && a.bot.siteGoal);
  const from = spawnCenter(world, 'attack');
  if (!bots.length || !from || !(world.siteNames || []).length) return t;
  const target = nearestSite(world, { x: bots[0].bot.siteGoal.x + 0.5, y: bots[0].bot.siteGoal.y + 0.5 });
  if (!target) return t;
  const center = siteCenter(world, target.site);
  const plan = { site: target.site, center, stage: pointBefore(world, from, siteFloor(world, target.site), TACTICS.stageBack, world.portals), executing: false, lurkerId: null, lurk: null };
  // Lurk: em metade dos rounds, um bot (sem a bomba) segura o outro site.
  const others = world.siteNames.filter((s) => s !== target.site);
  if (others.length && bots.length >= 4 && round.id % 2 === 0) {
    const lurker = bots[bots.length - 1];
    const other = others[round.id % others.length];
    plan.lurkerId = lurker.id;
    plan.lurk = pointBefore(world, from, siteFloor(world, other), TACTICS.stageBack, world.portals);
  }
  t.attack = plan;
  return t;
}

/** Atualiza o plano do time (uma vez por passo da simulação). */
function updateTactics(world, round) {
  const t = teamTactics(world, round);
  if (t.at === round.elapsed) return t;
  t.at = round.elapsed;
  const now = round.elapsed;
  const plan = t.attack;
  if (plan && !plan.executing) {
    const live = CONFIG.roundTime - round.time;
    const group = round.agents.filter((a) => a.alive && a.team === 'attack' && a.id !== plan.lurkerId);
    const ready = group.length > 0 && group.every((a) => !a.bot || Math.hypot(a.x - plan.stage.x, a.y - plan.stage.y) < TACTICS.gatherR);
    // Jogador do ataque já no site: os bots vão com ele.
    const playerIn = group.some((a) => a.isPlayer && Math.hypot(a.x - plan.center.x, a.y - plan.center.y) < TACTICS.siteR);
    if (ready || playerIn || live >= TACTICS.executeAt || group.length <= 2 || round.bomb.state === 'planted') plan.executing = true;
  }
  // Chamado de rotação da defesa: aliado morto num site, ou inimigo visto lá.
  const d = t.defense;
  let call = null;
  for (const f of round.agents) {
    if (f.alive || f.team !== 'defense' || f.deathX == null || !(now - (f.deathAt ?? -Infinity) < TACTICS.callMemory)) continue;
    const s = nearestSite(world, { x: f.deathX, y: f.deathY });
    if (s && s.dist < TACTICS.siteR && (!call || f.deathAt > call.t)) call = { site: s.site, t: f.deathAt };
  }
  const seen = round.intel.defense;
  if (seen && now - seen.t < 2) {
    const s = nearestSite(world, seen);
    if (s && s.dist < TACTICS.siteR && (!call || seen.t > call.t)) call = { site: s.site, t: seen.t };
  }
  // Não fica trocando de site a cada vislumbre: um chamado novo precisa de
  // alguns segundos de diferença para trocar o anterior.
  if (call && d.call && call.site !== d.call.site && call.t - d.call.t < 6) call = d.call;
  if (call && (!d.call || d.call.site !== call.site)) t.stats.rotations++;
  if (call) d.call = call;
  else if (d.call && now - d.call.t >= TACTICS.callMemory) d.call = null;
  return t;
}

/**
 * Objetivo tático do bot, ou null para seguir o padrão (`chooseBotGoal`).
 * Marca `bot.urgent` quando o bot não pode parar por causa de som.
 */
function tacticalGoal(world, round, a) {
  const t = updateTactics(world, round);
  const b = a.bot;
  const bomb = round.bomb;
  b.urgent = false;
  // No Sumidouro inimigo: sai andando (parado fica preso).
  const sink = sinkholeAt(round, a);
  if (sink) {
    b.urgent = true;
    const d = Math.hypot(a.x - sink.x, a.y - sink.y) || 1;
    return { x: sink.x + ((a.x - sink.x) / d) * (sink.r + 1.5), y: sink.y + ((a.y - sink.y) / d) * (sink.r + 1.5) };
  }
  // Bomba quase explodindo e sem tempo de desarmar: todo mundo corre para
  // fora do raio (o ataque 1 s antes da defesa, que ainda tenta o desarme).
  if (bombFlee(round, a)) {
    b.urgent = true;
    return fleePoint(world, round, a);
  }
  // Suporte: cura primeiro (fora de briga).
  const ally = healTarget(round, a);
  if (ally && b.targetId == null) return { x: ally.x, y: ally.y };
  if (a.team === 'attack') {
    if (bomb.state === 'planted') {
      // Ouviu o desarme: vai para cima da bomba.
      if (bomb.defuserId != null) { b.urgent = true; return { x: bomb.x, y: bomb.y }; }
      return null;
    }
    const plan = t.attack;
    // Bomba no chão: o padrão manda o mais perto buscar.
    if (!plan || bomb.state === 'dropped' || (a.hasBomb && plan.executing)) return null;
    if (a.id === plan.lurkerId) {
      // O lurk volta para o time quando o ataque já entrou faz tempo ou o time caiu.
      const live = CONFIG.roundTime - round.time;
      const group = round.agents.filter((x) => x.alive && x.team === 'attack' && x.id !== a.id).length;
      if (!(plan.executing && (live > TACTICS.executeAt + 12 || group <= 2))) return plan.lurk;
      return null;
    }
    if (!plan.executing) return plan.stage;
    return null;
  }
  // Defesa.
  if (bomb.state === 'planted') {
    b.urgent = true;
    return null; // retake: `chooseBotGoal` + `retakeReady`
  }
  const call = t.defense.call;
  if (call && b.role !== call.site && (b.slot || 0) >= 1) {
    // Rotação: o segundo de cada site e o flexível vão; a âncora fica.
    const holds = world.map.holds[call.site] || [];
    const h = holds[1] || holds[0];
    b.urgent = true;
    return h ? { x: h.x + 0.5, y: h.y + 0.5 } : siteCenter(world, call.site);
  }
  if (call && !(world.siteNames || []).includes(b.role)) {
    const holds = world.map.holds[call.site] || [];
    const h = holds[1] || holds[0];
    b.urgent = true;
    return h ? { x: h.x + 0.5, y: h.y + 0.5 } : siteCenter(world, call.site);
  }
  return null;
}

/**
 * Correr da bomba? Desarmar leva `defuseTime` (5 s). O ataque corre quando
 * faltam defuseTime + 1 s (6 s): ninguém mais tem tempo de começar um
 * desarme. A defesa corre quando o tempo que falta não dá para terminar o
 * desarme (5 s para quem ainda não começou; quem já está desarmando usa o
 * que falta do próprio desarme).
 */
function bombFlee(round, a) {
  const bomb = round.bomb;
  if (!a.alive || bomb.state !== 'planted') return false;
  const left = bomb.timer;
  if (a.team === 'attack') return left <= CONFIG.defuseTime + 1;
  const done = bomb.defuserId === a.id ? bomb.defuseProgress || 0 : bomb.defuseSaved || 0;
  return left <= CONFIG.defuseTime - done;
}

/** Ponto livre fora do raio da explosão, o mais perto possível de quem foge. */
function fleePoint(world, round, a) {
  const bomb = round.bomb;
  const R = CONFIG.bombRadius + 1.5;
  let best = null;
  let bestD = Infinity;
  for (let k = 0; k < 24; k++) {
    const ang = (k / 24) * Math.PI * 2;
    for (const extra of [0, 1.5, 3]) {
      const x = bomb.x + Math.cos(ang) * (R + extra);
      const y = bomb.y + Math.sin(ang) * (R + extra);
      if (isBlockedTile(world, Math.floor(x), Math.floor(y))) continue;
      const d = Math.hypot(x - a.x, y - a.y);
      if (d < bestD) { bestD = d; best = { x, y }; }
      break;
    }
  }
  if (best) return best;
  const d = Math.hypot(a.x - bomb.x, a.y - bomb.y) || 1;
  return { x: bomb.x + ((a.x - bomb.x) / d) * R, y: bomb.y + ((a.y - bomb.y) / d) * R };
}

/** Retake: o site está limpo para desarmar? (ou não dá mais para esperar) */
function retakeReady(round) {
  const bomb = round.bomb;
  if (bomb.timer < TACTICS.retakeRush) return true;
  if (!round.agents.some((x) => x.alive && x.team === 'attack')) return true;
  const seen = round.intel.defense;
  return !(seen && round.elapsed - seen.t < TACTICS.retakeClear && Math.hypot(seen.x - bomb.x, seen.y - bomb.y) < 12);
}

/** Aliado ferido que a Aurora deve ir curar (com Campo de Cura na mão). */
function healTarget(round, a) {
  if (a.kind !== 'aurora' || !(a.ab.e > 0)) return null;
  let best = null;
  let bestD = TACTICS.healR;
  for (const f of round.agents) {
    if (!f.alive || f === a || f.team !== a.team || f.hp >= TACTICS.healHp) continue;
    const d = Math.hypot(f.x - a.x, f.y - a.y);
    if (d < bestD) { bestD = d; best = f; }
  }
  return best;
}

/** Usa a habilidade mirando num ponto (e tocando nele, se for de lugar). */
function useAt(world, round, a, slot, p, rng) {
  if (slot === 'x' ? a.ult < CONFIG.ultKills : !(a.ab[slot] > 0)) return false;
  a.angle = Math.atan2(p.y - a.y, p.x - a.x);
  a.placeAt = { x: p.x, y: p.y };
  const used = useAbility(world, round, a, slot, rng);
  a.placeAt = null;
  return used;
}

/**
 * Habilidades por tática, sem sorteio: cura da Aurora, entrada no site,
 * armadilhas no ponto da defesa e dano em cima de quem desarma.
 */
function botTacticalAbilities(world, round, a, rng) {
  if (round.phase !== 'live' || a.blindUntil > round.elapsed) return;
  const t = updateTactics(world, round);
  const b = a.bot;
  const bomb = round.bomb;
  // Aurora: cura sempre que dá.
  if (a.kind === 'aurora') {
    if (a.hp < 60 && a.ab.c > 0 && useAbility(world, round, a, 'c', rng)) return;
    const hurt = round.agents.some((f) => f.alive && f !== a && f.team === a.team && f.hp < TACTICS.healHp
      && Math.hypot(f.x - a.x, f.y - a.y) < HEALFIELD.r * 0.9);
    if (hurt && a.ab.e > 0 && useAbility(world, round, a, 'e', rng)) { t.stats.heals++; return; }
    if (a.ult >= CONFIG.ultKills && round.agents.some((f) => !f.alive && f.team === a.team && f.deathX != null)
      && useAbility(world, round, a, 'x', rng)) { t.stats.heals++; return; }
  }
  // Ataque: ouviu o desarme → habilidade de dano na bomba.
  if (a.team === 'attack' && bomb.state === 'planted' && bomb.defuserId != null && !(b.denyAt > round.elapsed - 4)) {
    const d = Math.hypot(bomb.x - a.x, bomb.y - a.y);
    if (d < TACTICS.denyR && lineOfSight(world, a.x, a.y, bomb.x, bomb.y)) {
      const slot = { nevoa: 'c', arpao: 'e', faisca: 'c' }[a.kind];
      if (slot && useAt(world, round, a, slot, bomb, rng)) { b.denyAt = round.elapsed; t.stats.util++; return; }
    }
  }
  // Ataque entrando no site: habilidade de entrada (uma vez).
  const plan = t.attack;
  if (a.team === 'attack' && plan && plan.executing && !b.utilDone && bomb.state !== 'planted'
    && Math.hypot(plan.center.x - a.x, plan.center.y - a.y) < TACTICS.utilR) {
    b.utilDone = true;
    let used = false;
    if (a.kind === 'nevoa') {
      // Cortina nos pontos onde a defesa segura o site.
      for (const h of world.map.holds[plan.site] || []) used = useAt(world, round, a, 'q', { x: h.x + 0.5, y: h.y + 0.5 }, rng) || used;
    } else if (a.kind === 'faisca') used = useAt(world, round, a, 'c', plan.center, rng);
    else if (a.kind === 'aurora') used = useAt(world, round, a, 'q', plan.center, rng);
    else if (a.kind === 'arpao') used = useAt(world, round, a, 'q', plan.center, rng);
    else if (a.kind === 'vex') used = useAt(world, round, a, 'e', plan.center, rng); // Pássaro no site
    else if (a.kind === 'rebites') used = useAt(world, round, a, 'q', plan.center, rng); // túnel até o site
    if (used) t.stats.util++;
    return;
  }
  // Defesa no ponto: Ferrolho arma Trabuco e mina olhando para onde o inimigo vem.
  if (a.team === 'defense' && a.kind === 'ferrolho' && !b.setupDone && b.hold && bomb.state !== 'planted'
    && Math.hypot(b.hold.x + 0.5 - a.x, b.hold.y + 0.5 - a.y) < 1.5) {
    b.setupDone = true;
    const w = world.map.watch.defense;
    a.angle = Math.atan2(w.y - a.y, w.x - a.x);
    if (useAbility(world, round, a, 'q', rng)) t.stats.util++;
    if (a.ab.c > 0 && useAbility(world, round, a, 'c', rng)) t.stats.util++;
  }
}

/**
 * Ataque com a bomba plantada e alguém desarmando sem ninguém à vista: atira
 * na direção da bomba (atravessa a fumaça) para tirar quem desarma.
 * Retorna true se mirou/atirou neste passo.
 */
function botSprayDefuse(world, round, a, dt, rng) {
  const bomb = round.bomb;
  if (a.team !== 'attack' || bomb.state !== 'planted' || bomb.defuserId == null || a.knifeOut) return false;
  const d = Math.hypot(bomb.x - a.x, bomb.y - a.y);
  if (d > weaponOf(a).range || !lineOfSight(world, a.x, a.y, bomb.x, bomb.y)) return false;
  a.moving = false;
  const desired = Math.atan2(bomb.y - a.y, bomb.x - a.x);
  a.angle = rotateToward(a.angle, desired, CONFIG.botTurnRate * dt);
  if (Math.abs(angleDiff(a.angle, desired)) < 0.15) {
    const before = a.ammo;
    tryFire(world, round, a, rng, CONFIG.botSpread);
    if (a.ammo < before) updateTactics(world, round).stats.spray++;
  }
  return true;
}

/** Som de inimigo bem perto: o bot para e segura o ângulo (pré-mira). */
function botHoldsOnSound(round, a, dt) {
  const b = a.bot;
  if (b.urgent || a.hasBomb) return false;
  const h = b.heard;
  if (!h || round.elapsed - h.t > TACTICS.soundHoldTime || Math.hypot(h.x - a.x, h.y - a.y) > TACTICS.soundHoldR) return false;
  a.moving = false;
  a.angle = rotateToward(a.angle, Math.atan2(h.y - a.y, h.x - a.x), CONFIG.botTurnRate * dt);
  return true;
}
