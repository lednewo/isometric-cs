'use strict';
// Round: criação, ações de objetivo, dano e morte. Ordem de carga: index.html.

// ── Round ──────────────────────────────────────────────────────────
function shuffle(list, rng) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function pick(list, rng) {
  return list[Math.floor(rng() * list.length)];
}

function createAgent(id, team, tile, isPlayer, name, kind, squad, slot, loadout) {
  // Começa com a principal na mão (se tem) e a pistola guardada.
  const main = loadout && WEAPONS[loadout.weapon] ? loadout.weapon : DEFAULT_WEAPON;
  const side = loadout && isPistol(loadout.sidearm) ? loadout.sidearm : DEFAULT_WEAPON;
  const weapon = main;
  const spare = isPistol(main) ? null : gunOf(side);
  return {
    id,
    team,
    name,
    kind,
    isPlayer,
    // Identidade na partida (igual em todos os rounds): esquadrão + vaga.
    squad,
    slot,
    // Quem já acertou este agente nesta vida (para as assistências).
    hitBy: [],
    x: tile.x + 0.5,
    y: tile.y + 0.5,
    angle: Math.atan2(MAP_H / 2 - tile.y, MAP_W / 2 - tile.x),
    hp: CONFIG.hp,
    armor: loadout && loadout.armor > 0 ? loadout.armor : 0,
    weapon,
    // A outra arma (guardada) e se está com a faca na mão.
    spare,
    knifeOut: false,
    // O que foi comprado neste round (para vender de volta na fase de compra).
    bought: { primary: null, sidearm: null, armor: null, e: 0, c: 0 },
    // Habilidades: q = assinatura (recarrega), e/c = compradas, ult = abates.
    ab: { q: chargesOf(kind, 'q'), qCd: 0, e: loadout && loadout.e > 0 ? loadout.e : 0, c: loadout && loadout.c > 0 ? loadout.c : 0 },
    ult: loadout && loadout.ult > 0 ? Math.min(CONFIG.ultKills, loadout.ult) : 0,
    // Efeitos (tempo do round em que acabam).
    slowUntil: 0, slowMul: 1, blindUntil: 0, confusedUntil: 0, markedUntil: 0,
    silencedUntil: 0, clone: null, droneId: null, bigBear: null,
    quakeUntil: 0, rootedUntil: 0, encasedBy: null, sinkAim: null, inTunnel: null, sinkStill: 0,
    // Curto Circuito: fim da ultimate e se o raio está na mão (no lugar da arma).
    voltUntil: 0, dashReadyAt: 0, beam: false, beamAt: -1, beamEnd: null,
    // Passo Fantasma (Xereta): fim da ultimate e se ainda está fora.
    phaseUntil: 0, phaseOn: false,
    // Habilidade preparada (o próximo tiro a usa) e trava do gatilho.
    equipped: null, fireLock: false,
    alive: true,
    ammo: WEAPONS[weapon].mag,
    reserve: WEAPONS[weapon].reserve,
    reload: 0,
    cooldown: 0,
    hasBomb: false,
    moving: false,
    wantsAction: false,
    stepAcc: 0,
    bot: isPlayer ? null : {
      role: null, hold: null, siteGoal: null, guardGoal: null,
      goalKey: null, path: null, pathIdx: 0,
      targetId: null, reaction: 0, think: 0, stuck: 0, lastX: 0, lastY: 0,
    },
  };
}

/**
 * Agentes de um esquadrão por vaga: o escolhido pelo jogador vem primeiro; os
 * demais seguem uma ordem fixa, então a escalação não muda durante a partida
 * (sem usar o rng, para não mudar a simulação).
 */
function teamKinds(first, squadIndex) {
  const k = AGENT_KINDS.length;
  const shift = (squadIndex * 2) % k;
  const rotated = AGENT_KINDS.map((_, i) => AGENT_KINDS[(i + shift) % k]);
  if (!first) return rotated;
  return [first, ...rotated.filter((kind) => kind !== first)];
}

/**
 * Cria um round novo. `options`: { id, playerSide, playerAgent, rng,
 * freeze (s de fase de compra), loadouts ({'esquadrão:vaga': {weapon, armor}}) }.
 * Ids dos agentes = índice em `agents` (0–4 ataque, 5–9 defesa).
 */
function createRound(world, options) {
  const rng = options.rng || Math.random;
  const agents = [];
  let bombTile = null;
  if (world.dynSolid) world.dynSolid.fill(0);
  else world.dynSolid = new Uint8Array(world.width * world.height);
  const playerAgent = AGENT_KINDS.includes(options.playerAgent) ? options.playerAgent : AGENT_KINDS[0];
  TEAMS.forEach((team) => {
    const shuffled = shuffle(world.spawns[team], rng);
    const tiles = shuffled.slice(0, 5);
    // A bomba começa no chão, num tile livre do spawn do ataque.
    if (team === 'attack') bombTile = shuffled[5] || shuffled[0];
    // Esquadrão do jogador = o lado dele; playerSide null (testes) = ataque.
    const squad = team === (options.playerSide || 'attack') ? 'ally' : 'enemy';
    const names = SQUAD_NAMES[squad];
    const kinds = teamKinds(team === options.playerSide ? playerAgent : null, squad === 'ally' ? 0 : 1);
    tiles.forEach((tile, i) => {
      // playerSide null = só bots (testes e simulação).
      const isPlayer = team === options.playerSide && i === 0;
      const name = isPlayer ? options.playerName || 'Você' : names[i];
      const loadout = options.loadouts && options.loadouts[squad + ':' + i];
      agents.push(createAgent(agents.length, team, tile, isPlayer, name, kinds[i], squad, i, loadout));
    });
  });
  const siteNames = world.siteNames;
  const plan = siteNames[Math.min(siteNames.length - 1, Math.floor(rng() * siteNames.length))];
  const attackers = agents.filter((a) => a.team === 'attack');
  pick(attackers, rng); // mantém a sequência do rng (antes sorteava o portador)

  const holds = world.map.holds;
  const roles = shuffle(world.map.roles, rng);
  const holdsTaken = {};
  agents.forEach((a) => {
    if (!a.bot) return;
    if (a.team === 'attack') {
      a.bot.siteGoal = pick(world.sites[plan], rng);
    } else {
      const role = roles[a.id - 5];
      a.bot.role = role;
      const taken = holdsTaken[role] || 0;
      holdsTaken[role] = taken + 1;
      a.bot.hold = holds[role][taken % holds[role].length];
      a.bot.slot = taken; // 0 = âncora do ponto; 1+ = quem roda primeiro
    }
    a.bot.think = rng() * 0.15;
  });

  return {
    id: options.id,
    playerSide: options.playerSide,
    phase: 'freeze',
    freeze: Number.isFinite(options.freeze) ? options.freeze : CONFIG.freezeTime,
    infiniteCredits: !!options.infiniteCredits,
    // Habilidades em campo: zonas (fumaça, cura...) e objetos (canhão, parede, mina).
    zones: [],
    devices: [],
    drops: [], // armas no chão (de quem morreu ou trocou)
    projectiles: [], // habilidades em voo (Relâmpago, Geada)
    nextObjId: 1,
    time: CONFIG.roundTime,
    elapsed: 0,
    plan,
    agents,
    bomb: {
      // Começa no chão perto do ataque: quem passar por cima pega.
      state: 'dropped', carrierId: null, x: bombTile.x + 0.5, y: bombTile.y + 0.5, site: null,
      timer: 0, plantProgress: 0, defuseProgress: 0, defuserId: null,
      fresh: true, blockId: null, blockUntil: 0,
    },
    intel: { attack: null, defense: null },
    winner: null,
    reason: null,
    reported: false,
    events: [],
  };
}

function endRound(round, winner, reason) {
  if (round.phase === 'ended') return; // trava: um round termina uma única vez
  round.phase = 'ended';
  round.winner = winner;
  round.reason = reason;
  round.events.push({ type: 'roundEnded', winner, reason });
}

function aliveCount(round, team) {
  let n = 0;
  for (const a of round.agents) if (a.alive && a.team === team) n++;
  return n;
}

/** 'plant', 'defuse' ou null: a ação de objetivo disponível para o agente. */
function actionFor(world, round, a) {
  if (!a.alive || round.phase !== 'live') return null;
  if (phased(round, a)) return null; // fora de fase: não planta nem desarma
  // Paralisado (Pacificador): não planta nem desarma.
  if (a.silencedUntil > round.elapsed || a.detainedUntil > round.elapsed) return null;
  const bomb = round.bomb;
  if (a.team === 'attack' && a.hasBomb && bomb.state === 'carried' && siteAt(world, a.x, a.y)) return 'plant';
  if (a.team === 'defense' && bomb.state === 'planted' &&
      Math.hypot(a.x - bomb.x, a.y - bomb.y) <= CONFIG.defuseRange) return 'defuse';
  return null;
}

function applyDamage(round, shooter, target, amount) {
  if (!target.alive) return;
  if (phased(round, target)) return; // Passo Fantasma: nada acerta
  let dmg = amount == null ? weaponOf(shooter).damage : amount;
  // Clone de Água (ultimate do Arpão): se o clone morreria, só ele morre e o
  // Arpão volta para onde ativou.
  if (target.clone && dmg >= target.hp + (target.armor || 0)) {
    endClone(round, target, true);
    return;
  }
  // Número de dano em cima do alvo (mostrado no Estande de Treino).
  round.events.push({ type: 'damage', targetId: target.id, amount: dmg });
  // O colete absorve primeiro.
  const absorbed = Math.min(target.armor || 0, dmg);
  target.armor -= absorbed;
  dmg -= absorbed;
  target.hp -= dmg;
  if (!target.hitBy.includes(shooter.id)) target.hitBy.push(shooter.id);
  if (target.bot && target.bot.targetId == null && target.bot.bearId == null) { // brigando com a Ursa Menor: não vira
    target.angle = Math.atan2(shooter.y - target.y, shooter.x - target.x);
    target.bot.think = 0;
  }
  if (target.hp > 0) return;
  round.intel[target.team] = { x: shooter.x, y: shooter.y, t: round.elapsed };
  killAgent(round, target, shooter.team !== target.team ? shooter.id : null);
}

/** Morte de um agente. `killerId` null = morto pela explosão da bomba. */
function killAgent(round, target, killerId) {
  // Ultimate: cada abate conta um ponto, e morrer também conta um (até 5).
  if (killerId != null) {
    const killer = round.agents[killerId];
    if (killer && killer.team !== target.team) killer.ult = Math.min(CONFIG.ultKills, killer.ult + 1);
  }
  if (!target.dummy) target.ult = Math.min(CONFIG.ultKills, (target.ult || 0) + 1);
  target.deathX = target.x;
  target.deathAt = round.elapsed;
  target.deathY = target.y;
  target.clone = null;
  endAbilitiesOf(round, target);
  target.hp = 0;
  target.alive = false;
  target.wantsAction = false;
  target.moving = false;
  if (target.hasBomb) dropBomb(round, target, false);
  // A arma cai junto do corpo, com as balas que tinha (bonecos de treino não).
  if (!target.dummy) dropWeapon(round, target, target.x, target.y);
  // Assistência: quem acertou o alvo nesta vida, sem ser quem matou nem aliado dele.
  // Morte pela bomba não dá assistência.
  const assistIds = killerId == null ? []
    : target.hitBy.filter((id) => id !== killerId && round.agents[id].team !== target.team);
  target.hitBy = [];
  round.events.push({ type: 'kill', killerId, victimId: target.id, assistIds });
}

/**
 * Quem morre: as habilidades dele param na hora (fumaças, campos, rastros,
 * objetos, projéteis no ar). As ultimates seguem as próprias regras
 * (Nevasca, Pacificador).
 */
function endAbilitiesOf(round, a) {
  const world = round.world;
  if (round.zones) round.zones = round.zones.filter((z) => z.ownerId !== a.id || z.kind === 'blizzard');
  if (round.projectiles) round.projectiles = round.projectiles.filter((p) => p.ownerId !== a.id);
  a.droneId = null;
  a.bigBear = null;
  a.sinkAim = null;
  for (const dv of (round.devices || []).slice()) {
    if (dv.ownerId !== a.id || dv.kind === 'peacekeeper') continue;
    if (dv.kind === 'wall' && world) removeWall(world, round, dv);
    else if (dv.kind === 'decoy') endDecoy(world, round, dv, false);
    else round.devices = round.devices.filter((d) => d !== dv);
  }
}
