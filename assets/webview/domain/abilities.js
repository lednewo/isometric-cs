'use strict';
// Habilidades: kits dos agentes, uso, projéteis, zonas e objetos. Ordem de carga: index.html.

// ── Habilidades ─────────────────────────────────────────────────────
// Cada agente: q = assinatura (grátis, recarrega), e = 200, c = 500,
// x = ultimate (5 abates). Mira = direção para onde o agente olha.
const KITS = Object.freeze({
  faisca: { q: 'dash', e: 'decoy', c: 'orb', x: 'voltage' },
  aurora: { q: 'reveal', e: 'healfield', c: 'quickdose', x: 'revive' },
  nevoa: { q: 'smoke', e: 'coldfront', c: 'pit', x: 'storm' },
  ferrolho: { q: 'turret', e: 'wall', c: 'mine', x: 'peacekeeper' },
  arpao: { q: 'surge', e: 'waterbomb', c: 'dive', x: 'clone' },
  vex: { q: 'dragonfly', e: 'inhibitor', c: 'bear', x: 'bigbear' },
  rebites: { q: 'tunnel', e: 'quake', c: 'cement', x: 'sinkhole' },
  // Xereta: por enquanto só a ultimate (Q, E e C chegam depois).
  xereta: { q: null, e: null, c: null, x: 'phase' },
});
const ABILITY_NAMES = Object.freeze({
  dash: 'Investida', decoy: 'Impedância', orb: 'Relâmpago', voltage: 'Curto Circuito',
  reveal: 'Pulso Revelador', healfield: 'Campo de Cura', quickdose: 'Dose Rápida', revive: 'Benevolência',
  smoke: 'Cortina Gélida', coldfront: 'Frente Fria', pit: 'Geada', storm: 'Nevasca',
  turret: 'Trabuco', wall: 'Calafetar', mine: 'Mina Tectônica', peacekeeper: 'Pacificador',
  surge: 'Ressaca', waterbomb: 'Hidrocanhão', dive: 'Mergulho', clone: 'Clone de Água',
  dragonfly: 'Drone Libélula', inhibitor: 'Pássaro Inibidor', bear: 'Ursa Menor', bigbear: 'Ursa Maior',
  tunnel: 'Buraco de Minhoca', quake: 'Martelete', cement: 'Prisão Infernal', sinkhole: 'Sumidouro',
  phase: 'Passo Fantasma',
});

/**
 * Regras de cada habilidade além do padrão (1 carga; a assinatura recarrega
 * em `signatureCooldown`). `charges`: cargas por round/compra; `recharge`:
 * segundos para a assinatura voltar (null = não volta no round);
 * `instant`: usa ao tocar, sem precisar atirar; `armed`: o primeiro toque
 * equipa e só o segundo toque no mesmo botão ativa (o tiro não ativa);
 * `place`: usa no ponto que o jogador toca/clica na tela.
 */
const ABILITY_INFO = Object.freeze({
  voltage: { instant: true },
  healfield: { charges: 2 },
  smoke: { charges: 3, recharge: null, place: true },
  turret: { recharge: null }, // volta só 25 s depois de destruído
  dive: { place: true }, // toca/clica onde vai sair (dentro do alcance)
  dragonfly: { instant: true, recharge: 30 }, // destruído: volta em 50 s (VEX.droneBack)
  bigbear: { instant: true },
  tunnel: { recharge: 40 }, // Q equipa (Q de novo desequipa); o tiro cava na mira; volta em 40 s
  sinkhole: { place: true }, // X mira no mapa; toque escolhe; X de novo solta (sinkholeControl)
  phase: { instant: true }, // X liga na hora; X de novo volta antes (recastAbility)
});

// Arpão: Ressaca (sonar que empurra), Hidrocanhão (a onda da Frente Fria,
// de água, com dano), Mergulho (atravessa paredes) e Clone de Água.
const ARPAO = Object.freeze({
  hydroDmg: 70,
  diveRange: 6,
  tideTime: 10, tidePulse: 0.5, tideRange: 12, tideArc: 0.4, tideSpeed: 24, tidePush: 3, tideConfuse: 3,
});

// Ferrolho: Trabuco (como a torreta da Killjoy), Calafetar e Pacificador.
const FERROLHO = Object.freeze({
  turretHp: 100, turretDmg: 5, turretRate: 0.1, turretBurst: 3, turretPause: 1, turretRange: 14, turretArc: Math.PI / 2, turretBack: 25,
  wallTiles: 5, wallHp: 600, wallTime: 20,
  peaceHp: 100, peaceCount: 10, peaceR: 10.4, peaceTime: 10,
});

// Névoa: orbe de visão (Cortina), onda fria, campo de geada e Nevasca.
const ICE = Object.freeze({
  orbR: 1.9, orbTime: 20,
  waveSpeed: 15, waveRange: 30, chill: 20, chillTime: 5, fireSlow: 1.6,
  fieldR: 2.2, fieldTime: 6, fieldDps: 20,
  // Nevasca = Poço Peçonhento da Viper, em gelo: ao entrar o inimigo perde
  // na hora até 50 de vida (decaimento), depois 10/s, sem nunca morrer disso
  // (fica no mínimo com 1). Ao sair, o decaimento segura 2,5 s e a vida volta
  // aos poucos. A Névoa pode ficar 15 s fora (volta a encher quando entra).
  // Nevasca: raio +15% (era 4,48).
  stormR: 5.15, stormGrow: 2.8, stormFuel: 15, stormEntry: 50, stormDps: 10, stormFloor: 1,
  stormLinger: 2.5, stormRegen: 10, stormSight: 0.13,
});

// Campo de Cura (Aurora): anda com ela e cura cada aliado dentro (não ela).
const HEALFIELD = Object.freeze({ r: 1.7, time: 5, perAlly: 40 });

// Vex (suporte inventor): Drone Libélula, Pássaro Inibidor, Ursa Menor e Ursa Maior.
const VEX = Object.freeze({
  // Drone: o Vex fica parado controlando; voa por cima de tudo por 10 s.
  droneTime: 5, droneHp: 60, droneSpeed: 6, droneBack: 50, droneSight: 14,
  dartSpeed: 26, dartRange: 18, dartMark: 10, dartEvery: 3, // um dardo a cada 3 s
  // Pássaro: mesma velocidade do Relâmpago; explode no segundo toque.
  birdSpeed: 7.2, birdRange: 22, birdLife: 6, inhibitR: 5.2, inhibitTime: 15,
  // Ursa Menor: holograma de urso robô que caça o inimigo mais perto.
  // Ursa Menor: 340 de vida (metade em 06/12/2026), na velocidade do jogador; bot atira nela a até 6 m (bearThreat).
  bearHp: 80, bearDps: 25, bearSpeed: 1, bearThreat: 6, bearReach: 1.05, bearR: 0.7, bearTime: 10, // fica 10 s em campo
  // Ursa Maior: colete de 480 (−40% em 07/12/2026), mais lento, e rastro de fogo verde.
  bigArmor: 480, bigSpeed: 0.8, bigFire: 0.8, bigTime: 8, fireDps: 15, fireTime: 3, fireR: 0.9, fireGap: 0.7,
});
function abilityInfo(id) {
  return ABILITY_INFO[id] || {};
}
function chargesOf(kind, slot) {
  const id = KITS[kind] && KITS[kind][slot];
  if (!id) return 0; // vaga sem habilidade (Xereta: só a ultimate)
  return abilityInfo(id).charges || 1;
}

// Curto Circuito (ultimate da Faísca): 10 s, +30% de velocidade, raio na mão.
// Curto Circuito: 1,495× de velocidade e 96/s no raio (+15% e +20% em 07/12/2026).
// dashGap: com a ultimate ligada, a Investida não gasta carga; só espera 0,5 s entre um uso e outro.
const VOLTAGE = Object.freeze({ time: 10, speed: 1.495, dps: 96, range: 11, dashGap: 0.5 });

/** Faísca de ultimate ligada: a assinatura (Investida) é infinita, com 0,5 s entre usos. */
function voltDash(round, a, id) {
  return id === 'dash' && a.voltUntil > round.elapsed;
}

function speedMul(round, a) {
  if (a.detainedUntil > round.elapsed) return 0; // Pacificador: paralisado
  const base = a.slowUntil > round.elapsed ? a.slowMul : 1;
  return base * (a.voltUntil > round.elapsed ? VOLTAGE.speed : 1) * (a.bigBear ? VEX.bigSpeed : 1)
    * (phased(round, a) ? XERETA.phaseSpeed : 1) // Passo Fantasma: +30%
    * (sinkholeAt(round, a) ? REBITES.sinkSlow : 1); // Sumidouro: 10% mais lento
}

function slow(round, a, mul, seconds) {
  a.slowMul = Math.min(a.slowUntil > round.elapsed ? a.slowMul : 1, mul);
  a.slowUntil = Math.max(a.slowUntil, round.elapsed + seconds);
}

/** Ponto na mira, até `maxDist` ou um pouco antes da primeira parede. */
function aimPoint(world, a, maxDist) {
  const dx = Math.cos(a.angle);
  const dy = Math.sin(a.angle);
  const t = Math.max(0, Math.min(maxDist, raycastWall(world, a.x, a.y, dx, dy, maxDist) - 0.35));
  return { x: a.x + dx * t, y: a.y + dy * t, dx, dy, dist: t };
}

function enemiesOf(round, a) {
  return round.agents.filter((e) => e.alive && e.team !== a.team && !phased(round, e));
}

function fx(round, data) {
  round.events.push(Object.assign({ type: 'fx' }, data));
}

function addZone(round, zone) {
  zone.id = round.nextObjId++;
  zone.hit = new Set();
  round.zones.push(zone);
  return zone;
}

/** Move em linha até `dist`, parando na parede (usado no dash e no mergulho). */
/**
 * Tiles de chão ligados aos spawns (sem contar paredes de habilidade): o
 * Mergulho não pode sair num canto fechado fora do jogo.
 */
function reachableTiles(world) {
  if (world.reach) return world.reach;
  const reach = new Uint8Array(world.width * world.height);
  const starts = [...(world.spawns ? world.spawns.attack : []), ...(world.spawns ? world.spawns.defense : [])];
  if (!starts.length) { reach.fill(1); world.reach = reach; return reach; }
  const queue = [];
  for (const p of starts) {
    const k = Math.floor(p.y) * world.width + Math.floor(p.x);
    if (!reach[k]) { reach[k] = 1; queue.push(k); }
  }
  while (queue.length) {
    const k = queue.pop();
    const x = k % world.width;
    const y = Math.floor(k / world.width);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= world.width || ny >= world.height) continue;
      const nk = ny * world.width + nx;
      if (reach[nk] || world.solid[nk] === 1 || (world.water && world.water[nk] === 1)) continue;
      reach[nk] = 1;
      queue.push(nk);
    }
  }
  world.reach = reach;
  return reach;
}

/**
 * Onde o Mergulho sai: o ponto livre mais perto do alvo (no máximo 5 m),
 * voltando pela linha até quem mergulhou. Paredes no meio não importam.
 */
function diveSpot(world, a, tx, ty) {
  let dx = tx - a.x;
  let dy = ty - a.y;
  const d = Math.hypot(dx, dy);
  if (d > ARPAO.diveRange) { dx *= ARPAO.diveRange / d; dy *= ARPAO.diveRange / d; }
  const reach = reachableTiles(world);
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.1));
  for (let i = n; i >= 1; i--) {
    const x = a.x + (dx * i) / n;
    const y = a.y + (dy * i) / n;
    const k = Math.floor(y) * world.width + Math.floor(x);
    if (x < 0 || y < 0 || x >= world.width || y >= world.height || !reach[k]) continue;
    if (!collides(world, x, y, CONFIG.agentRadius)) return { x, y };
  }
  return null;
}

function travel(world, a, dx, dy, dist) {
  const steps = Math.ceil(dist / 0.2);
  const path = [{ x: a.x, y: a.y }];
  for (let i = 0; i < steps; i++) {
    const bx = a.x;
    const by = a.y;
    moveAgent(world, a, dx * (dist / steps), dy * (dist / steps));
    if (Math.hypot(a.x - bx, a.y - by) < 0.01) break;
    path.push({ x: a.x, y: a.y });
  }
  return path;
}

/**
 * Tiles de chão alcançáveis a partir de (x, y) andando até `r` metros
 * (a Nevasca "se molda" às paredes). Map: índice do tile → distância.
 */
function stormTiles(world, x, y, r) {
  const out = new Map();
  const sx = Math.floor(x);
  const sy = Math.floor(y);
  if (isBlockedTile(world, sx, sy)) return out;
  const queue = [[sx, sy, 0]];
  out.set(sy * world.width + sx, 0);
  while (queue.length) {
    const [cx, cy, d] = queue.shift();
    for (const [dx, dy, cost] of [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]]) {
      const nx = cx + dx;
      const ny = cy + dy;
      const nd = d + cost;
      if (nd > r || isBlockedTile(world, nx, ny)) continue;
      if (dx && dy && (isBlockedTile(world, cx + dx, cy) || isBlockedTile(world, cx, cy + dy))) continue;
      const k = ny * world.width + nx;
      if (out.has(k) && out.get(k) <= nd) continue;
      out.set(k, nd);
      queue.push([nx, ny, nd]);
    }
  }
  return out;
}

/**
 * Raio que a Nevasca cobre agora: cresce do centro até o tamanho todo e, ao
 * acabar (cancelada, sem combustível ou a Névoa morreu), encolhe de volta
 * até o ponto de início no mesmo tempo, do tamanho em que estava.
 */
function stormReach(round, z) {
  const grown = Math.min(1, ((z.endAt != null ? z.endAt : round.elapsed) - z.born) / ICE.stormGrow) * ICE.stormR;
  if (z.endAt == null) return grown;
  return Math.max(0, grown - ((round.elapsed - z.endAt) / ICE.stormGrow) * ICE.stormR);
}

/** A Nevasca ainda está valendo (não começou a encolher)? */
function stormLive(round, z) {
  return z.endAt == null && z.until > round.elapsed;
}

/** Acaba a Nevasca: para de valer e encolhe até o ponto de início. */
function endStorm(round, z) {
  if (z.endAt != null) return;
  z.endAt = round.elapsed;
  z.until = round.elapsed + (stormReach(round, z) / ICE.stormR) * ICE.stormGrow + 0.05;
}

/** A Nevasca (se houver) que cobre o ponto (x, y) agora. */
function blizzardAt(round, x, y) {
  if (!round.zones || !round.world) return null;
  const k = Math.floor(y) * round.world.width + Math.floor(x);
  for (const z of round.zones) {
    if (z.kind !== 'blizzard') continue;
    const d = z.tiles.get(k);
    if (d != null && d <= stormReach(round, z)) return z;
  }
  return null;
}

/**
 * A Nevasca corta a visão entre (x0, y0) e (x1, y1)? De fora não se vê
 * dentro (nem através), de dentro não se vê fora, e dentro a visão vai só
 * a 10% do alcance normal — para todos, a Névoa e os aliados também (justo).
 */
function blizzardBlocks(round, x0, y0, x1, y1) {
  if (!round.zones || !round.zones.some((z) => z.kind === 'blizzard')) return false;
  const inA = blizzardAt(round, x0, y0);
  const inB = blizzardAt(round, x1, y1);
  if (inA && inB) return Math.hypot(x1 - x0, y1 - y0) > CONFIG.viewRange * ICE.stormSight;
  if (inA || inB) return true;
  const len = Math.hypot(x1 - x0, y1 - y0);
  const n = Math.ceil(len / 0.4);
  for (let i = 1; i < n; i++) {
    if (blizzardAt(round, x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n)) return true;
  }
  return false;
}

/** Frente Fria pegou o agente: tiro mais lento, -20 de vida que volta em 5 s. */
function chill(round, e) {
  if (phased(round, e)) return;
  const now = round.elapsed;
  e.fireSlowUntil = Math.max(e.fireSlowUntil || 0, now + ICE.chillTime);
  e.frostUntil = Math.max(e.frostUntil || 0, now + ICE.chillTime);
  if (!(e.chillDebt > 0) && e.hp > ICE.chill) {
    e.hp -= ICE.chill;
    e.chillDebt = ICE.chill;
  }
  if (e.chillDebt > 0) e.chillUntil = now + ICE.chillTime;
}

/** Lança um projétil de habilidade na mira (Relâmpago, Geada). */
function launch(round, a, opts) {
  const p = Object.assign({
    id: round.nextObjId++, team: a.team, ownerId: a.id,
    x: a.x + Math.cos(a.angle) * 0.5, y: a.y + Math.sin(a.angle) * 0.5,
    dx: Math.cos(a.angle), dy: Math.sin(a.angle), traveled: 0, born: round.elapsed, stopped: false,
  }, opts);
  round.projectiles.push(p);
  return p;
}

/** Relâmpago explode: cega por 3 s quem estiver olhando para a orbe (a dona também). */
function detonateOrb(world, round, p) {
  round.projectiles = round.projectiles.filter((q) => q !== p);
  for (const e of round.agents) {
    if (!e.alive) continue;
    if (Math.hypot(e.x - p.x, e.y - p.y) > 16) continue;
    if (canSee(world, round, e, p.x, p.y, fovOf(e))) e.blindUntil = Math.max(e.blindUntil, round.elapsed + 3);
  }
  fx(round, { fx: 'flash', color: 0xe8fbff, x: p.x, y: p.y, r: 3 });
}

/**
 * Tocar de novo numa habilidade que já está no ar (Relâmpago): age nela.
 * Retorna true se usou o toque.
 */
function recastAbility(world, round, a, slot) {
  // Passo Fantasma: X de novo volta para esta dimensão antes do tempo.
  if (slot === 'x' && phased(round, a)) { endPhase(round, a); a.equipped = null; return true; }
  const orb = round.projectiles.find((p) => p.kind === 'orb' && p.ownerId === a.id && p.slot === slot);
  if (orb) { detonateOrb(world, round, orb); return true; }
  // Pássaro Inibidor no ar: o segundo toque explode.
  const bird = round.projectiles.find((p) => p.kind === 'bird' && p.ownerId === a.id && p.slot === slot);
  if (bird) { detonateBird(world, round, bird); return true; }
  // Drone Libélula voando: tocar de novo cancela.
  const drone = slot === 'q' && droneOf(round, a);
  if (drone) { endDrone(world, round, drone, false); return true; }
  // Ursa Maior ativa: tocar de novo desliga.
  if (slot === 'x' && a.bigBear) { endBigBear(round, a); a.equipped = null; return true; }
  // Nevasca no ar: tocar de novo na ultimate dissipa antes (como a Viper).
  const storm = slot === 'x' && round.zones.find((z) => z.kind === 'blizzard' && z.ownerId === a.id && stormLive(round, z));
  if (storm) { endStorm(round, storm); a.equipped = null; return true; }
  // Curto Circuito ativo: a ultimate põe ou tira o raio da mão.
  if (slot === 'x' && a.voltUntil > round.elapsed) {
    a.beam = !a.beam;
    a.equipped = null;
    return true;
  }
  return false;
}

/** Raio da mão (Curto Circuito): dano contínuo no primeiro alvo da mira. */
function fireBeam(world, round, a, dt) {
  const dx = Math.cos(a.angle);
  const dy = Math.sin(a.angle);
  let bestT = raycastWall(world, a.x, a.y, dx, dy, VOLTAGE.range);
  let target = null;
  let device = null;
  const r2 = CONFIG.hitRadius * CONFIG.hitRadius;
  for (const t of round.agents) {
    if (!t.alive || t.team === a.team) continue;
    const ox = t.x - a.x;
    const oy = t.y - a.y;
    const proj = ox * dx + oy * dy;
    const perp2 = ox * ox + oy * oy - proj * proj;
    if (proj < 0 || perp2 > r2) continue;
    const hit = proj - Math.sqrt(r2 - perp2);
    if (hit < bestT) { bestT = hit; target = t; }
  }
  for (const dv of round.devices) {
    if (dv.team === a.team || !shootable(dv)) continue;
    const ox = dv.x - a.x;
    const oy = dv.y - a.y;
    const proj = ox * dx + oy * dy;
    const perp2 = ox * ox + oy * oy - proj * proj;
    const r2d = deviceRadius(dv) ** 2;
    if (proj < 0 || perp2 > r2d) continue;
    const hit = proj - Math.sqrt(r2d - perp2);
    if (hit < bestT) { bestT = hit; target = null; device = dv; }
  }
  const amount = VOLTAGE.dps * dt;
  if (target) applyDamage(round, a, target, amount);
  else if (device) damageDevice(world, round, device, amount);
  else hitWallTile(world, round, a.x + dx * (bestT + 0.05), a.y + dy * (bestT + 0.05), amount);
  a.beamAt = round.elapsed;
  a.beamEnd = { x: a.x + dx * bestT, y: a.y + dy * bestT };
  // Barulho do raio: conta como tiro para quem ouve (a cada 0,25 s).
  if (!(round.elapsed - (a.beamSoundAt || -1) < 0.25)) {
    a.beamSoundAt = round.elapsed;
    round.events.push({ type: 'shot', id: a.id, shooterId: a.id, pellet: 0, team: a.team, x0: a.x, y0: a.y, x1: a.beamEnd.x, y1: a.beamEnd.y, hear: 14, beam: true });
  }
}

/** Objetos de habilidade que levam tiro (de quem é do outro time). */
function shootable(dv) {
  return dv.kind === 'turret' || dv.kind === 'decoy' || dv.kind === 'peacekeeper' || dv.kind === 'bear' || dv.kind === 'dragonfly'
    || dv.kind === 'coffin'; // caixão: só os aliados do preso atiram nele (o time do Rebites é o dono)
}

/** Raio de acerto do objeto (a Ursa é maior que um agente). */
function deviceRadius(dv) {
  return dv.kind === 'bear' ? VEX.bearR : dv.kind === 'coffin' ? 0.6 : 0.5;
}

/** Objetos inimigos que levam dano de área (zonas, mina, Hidrocanhão): a Ursa Menor. */
function hurtDevicesIn(world, round, team, x, y, r, amount) {
  for (const dv of round.devices.slice()) {
    if (dv.kind !== 'bear' || dv.team === team) continue;
    if (Math.hypot(dv.x - x, dv.y - y) <= r + VEX.bearR) damageDevice(world, round, dv, amount);
  }
}

/**
 * Usa uma habilidade do agente. `slot`: 'q' | 'e' | 'c' | 'x'.
 * Retorna true se usou (gasta a carga, a recarga ou a ultimate).
 */
function useAbility(world, round, a, slot, rng) {
  const kit = KITS[a.kind];
  const id = kit && kit[slot];
  if (!id || !a.alive || round.phase !== 'live') return false;
  if (phased(round, a)) return false; // fora de fase: nada de habilidade
  if (a.silencedUntil > round.elapsed || a.detainedUntil > round.elapsed) return false; // paralisado
  if (voltDash(round, a, id)) {
    if (round.elapsed < (a.dashReadyAt || 0)) return false;
    if (!ABILITY_FX[id](world, round, a, rng || Math.random)) return false;
    a.dashReadyAt = round.elapsed + VOLTAGE.dashGap; // não gasta carga
    round.events.push({ type: 'ability', agentId: a.id, id, slot });
    return true;
  }
  if (slot === 'x' ? a.ult < CONFIG.ultKills : a.ab[slot] <= 0) return false;
  if (!ABILITY_FX[id](world, round, a, rng || Math.random)) return false;
  if (slot === 'x') a.ult = 0;
  else {
    a.ab[slot] -= 1;
    // Assinatura: volta depois de um tempo (a não ser que a regra diga outra coisa).
    const recharge = 'recharge' in abilityInfo(id) ? abilityInfo(id).recharge : CONFIG.signatureCooldown;
    if (slot === 'q' && a.ab.q <= 0 && recharge != null) a.ab.qCd = recharge;
  }
  round.events.push({ type: 'ability', agentId: a.id, id, slot });
  return true;
}

const ABILITY_FX = {
  // ── Xereta ── (domain/xereta.js)
  phase(world, round, a) {
    return startPhase(round, a);
  },
  // ── Faísca ──
  // Investida: dash de 8 m na mira com choques; deixa círculos de
  // curto-circuito no caminho (dano em quem pisar, 2 s).
  dash(world, round, a) {
    const dx = Math.cos(a.angle);
    const dy = Math.sin(a.angle);
    const path = travel(world, a, dx, dy, 8);
    for (let i = 0; i < path.length; i += 5) addZone(round, { kind: 'trail', team: a.team, ownerId: a.id, x: path[i].x, y: path[i].y, r: 1.05, until: round.elapsed + 2 });
    const last = path[path.length - 1];
    if (path.length % 5 !== 1) addZone(round, { kind: 'trail', team: a.team, ownerId: a.id, x: last.x, y: last.y, r: 1.05, until: round.elapsed + 2 });
    fx(round, { fx: 'zap', color: 0x3fd0c9, x0: path[0].x, y0: path[0].y, x1: a.x, y1: a.y });
    return true;
  },
  // Impedância: um clone idêntico da Faísca anda reto (para onde ela olhava)
  // por 10 s. Tem 1 de vida; se morrer, cega por 3 s quem estiver vendo.
  decoy(world, round, a) {
    round.devices.push({
      id: round.nextObjId++, kind: 'decoy', team: a.team, ownerId: a.id, agentKind: a.kind,
      x: a.x + Math.cos(a.angle) * 0.4, y: a.y + Math.sin(a.angle) * 0.4, angle: a.angle,
      hp: 1, until: round.elapsed + 10, moving: true,
    });
    return true;
  },
  // Relâmpago: orbe elétrica que sai da mão, mais lenta que o tiro. Tocar de
  // novo na habilidade explode: quem estiver olhando para ela fica cego 3 s.
  orb(world, round, a) {
    launch(round, a, { kind: 'orb', speed: 7.2, maxDist: 22, life: 6, slot: 'c' });
    return true;
  },
  // Curto Circuito (ultimate): 10 s com +30% de velocidade. Tocar de novo
  // na ultimate troca a arma pelo raio da mão (72 de dano por segundo).
  voltage(world, round, a) {
    a.voltUntil = round.elapsed + VOLTAGE.time;
    a.beam = !!a.bot; // o bot já sai com o raio na mão
    a.equipped = null;
    fx(round, { fx: 'burst', color: 0x3fd0c9, x: a.x, y: a.y, r: 1.6 });
    return true;
  },

  // ── Aurora ──
  // Pulso em cone (14 m, atravessa paredes): marca os inimigos por 3 s.
  reveal(world, round, a) {
    for (const e of enemiesOf(round, a)) {
      const d = Math.hypot(e.x - a.x, e.y - a.y);
      if (d <= 14 && Math.abs(angleDiff(a.angle, Math.atan2(e.y - a.y, e.x - a.x))) < 0.55) {
        e.markedUntil = round.elapsed + 3;
        e.markedBy = a.team;
        round.intel[a.team] = { x: e.x, y: e.y, t: round.elapsed };
      }
    }
    fx(round, { fx: 'cone', color: 0x3fd0c9, x: a.x, y: a.y, angle: a.angle, r: 14 });
    return true;
  },
  // Campo de Cura: círculo no pé da Aurora que anda junto com ela (5 s).
  // Cada aliado dentro recebe até 40 de vida por campo (ela não se cura).
  healfield(world, round, a) {
    addZone(round, { kind: 'heal', team: a.team, ownerId: a.id, followId: a.id, x: a.x, y: a.y, r: HEALFIELD.r, until: round.elapsed + HEALFIELD.time, healed: new Map() });
    return true;
  },
  // Dose Rápida: cura 50 de vida na própria Aurora.
  quickdose(world, round, a) {
    if (a.hp >= CONFIG.hp) return false;
    a.hp = Math.min(CONFIG.hp, a.hp + 50);
    fx(round, { fx: 'burst', color: 0x7ee08a, x: a.x, y: a.y, r: 1.2 });
    return true;
  },
  // Benevolência (ultimate): revive o aliado caído mais perto, onde morreu,
  // com a vida cheia, sem colete, com a arma que tinha e as habilidades que
  // não tinha usado.
  revive(world, round, a) {
    let best = null;
    for (const f of round.agents) {
      if (f.alive || f.team !== a.team || f.deathX == null) continue;
      if (!best || Math.hypot(f.deathX - a.x, f.deathY - a.y) < Math.hypot(best.deathX - a.x, best.deathY - a.y)) best = f;
    }
    if (!best) return false;
    Object.assign(best, { alive: true, hp: CONFIG.hp, armor: 0, x: best.deathX, y: best.deathY, hitBy: [], moving: false });
    // A arma dele: se ainda está no chão, volta como estava; se alguém pegou,
    // volta a mesma arma, cheia.
    const own = round.drops.findIndex((d) => d.ownerId === best.id);
    if (own >= 0) {
      const d = round.drops.splice(own, 1)[0];
      equipGun(best, d);
    } else {
      if (!WEAPONS[best.weapon]) best.weapon = DEFAULT_WEAPON;
      Object.assign(best, { ammo: WEAPONS[best.weapon].mag, reserve: WEAPONS[best.weapon].reserve });
    }
    best.knifeOut = false;
    best.reload = 0;
    if (best.bot) best.bot.think = 0;
    fx(round, { fx: 'burst', color: 0x7ee08a, x: best.x, y: best.y, r: 2 });
    return true;
  },

  // ── Névoa ──
  // Cortina Gélida: orbe de vórtice gelado no ponto que o jogador tocar
  // (até dentro de estrutura). Fecha a visão dos dois lados por 20 s; tiro
  // atravessa. 3 cargas, não voltam no round.
  smoke(world, round, a) {
    const p = a.placeAt || aimPoint(world, a, 10);
    addZone(round, { kind: 'smoke', team: a.team, ownerId: a.id, x: p.x, y: p.y, r: ICE.orbR, until: round.elapsed + ICE.orbTime });
    return true;
  },
  // Frente Fria: rajada de vento gelado que avança 30 m no formato da visão
  // (bloqueada por paredes). Quem é pego atira mais devagar e perde 20 de
  // vida por 5 s (que voltam depois); com 20 ou menos, não perde nada.
  coldfront(world, round, a) {
    launch(round, a, { kind: 'wave', speed: ICE.waveSpeed, maxDist: ICE.waveRange, x: a.x, y: a.y, ox: a.x, oy: a.y, angle: a.angle, hit: new Set() });
    round.events.push({ type: 'wind', x: a.x, y: a.y });
    return true;
  },
  // Geada: bola de neve (mesma velocidade do Relâmpago). Ao bater em algo,
  // abre um círculo gelado: 20 de dano por segundo e lentidão.
  pit(world, round, a) {
    launch(round, a, { kind: 'snowball', speed: 9, maxDist: 20 });
    return true;
  },
  // Nevasca (ultimate, o Poço Peçonhento da Viper em gelo): tempestade que
  // se espalha pelo chão a partir da Névoa, seguindo as paredes. Ninguém vê
  // através dela; dentro, a visão cai 90% — menos para a Névoa, que vê a
  // zona inteira (e nada fora). Inimigos dentro levam decaimento (veja
  // ICE), ficam sem minimap e não revelam ninguém. Dura enquanto a Névoa
  // está dentro; fora, 15 s (enche de novo quando ela volta). Acaba se ela
  // morrer ou tocar de novo na ultimate.
  storm(world, round, a) {
    const tiles = stormTiles(world, a.x, a.y, ICE.stormR);
    addZone(round, {
      kind: 'blizzard', team: a.team, ownerId: a.id, x: a.x, y: a.y, r: ICE.stormR, until: Infinity,
      tiles, born: round.elapsed, fuel: ICE.stormFuel,
    });
    return true;
  },

  // ── Ferrolho ──
  // Trabuco: canhão que atira sozinho (dano e cadência da torreta da
  // Killjoy) num arco de 180° para onde foi posto. Tem 100 de vida; se for
  // destruído, volta a ficar disponível só 25 s depois. O Ferrolho ouve os
  // tiros dele de qualquer lugar do mapa.
  turret(world, round, a) {
    const p = aimPoint(world, a, 1.2);
    round.devices.push({
      id: round.nextObjId++, kind: 'turret', team: a.team, ownerId: a.id, x: p.x, y: p.y,
      hp: FERROLHO.turretHp, cd: 0.6, angle: a.angle, facing: a.angle, born: round.elapsed,
    });
    return true;
  },
  // Calafetar: o mecanismo cai no chão e ergue uma parede de até 5 blocos
  // (menor se o lugar for apertado) por 20 s, com 600 de vida.
  wall(world, round, a) {
    const p = aimPoint(world, a, 1.8);
    const cx = Math.floor(p.x);
    const cy = Math.floor(p.y);
    // Perpendicular à mira: se mira mais na horizontal, a parede fica em pé (eixo y).
    const vertical = Math.abs(Math.cos(a.angle)) > Math.abs(Math.sin(a.angle));
    const free = (tx, ty) => !isBlockedTile(world, tx, ty)
      && !round.agents.some((x) => x.alive && Math.floor(x.x) === tx && Math.floor(x.y) === ty);
    if (!free(cx, cy)) return false;
    const tiles = [{ x: cx, y: cy }];
    // Cresce do centro para os dois lados até 5 blocos, parando na parede.
    const half = (FERROLHO.wallTiles - 1) / 2;
    for (const dir of [-1, 1]) {
      for (let k = 1; k <= half; k++) {
        const tx = vertical ? cx : cx + dir * k;
        const ty = vertical ? cy + dir * k : cy;
        if (!free(tx, ty)) break;
        tiles.push({ x: tx, y: ty });
      }
    }
    for (const t of tiles) world.dynSolid[t.y * world.width + t.x] = 1;
    round.devices.push({
      id: round.nextObjId++, kind: 'wall', team: a.team, ownerId: a.id, tiles, hp: FERROLHO.wallHp,
      until: round.elapsed + FERROLHO.wallTime, born: round.elapsed, cx: cx + 0.5, cy: cy + 0.5, vertical,
    });
    return true;
  },
  // Mina invisível: quando um inimigo chega perto, salta nele e explode (atinge quem está do lado).
  mine(world, round, a) {
    const p = aimPoint(world, a, 1);
    round.devices.push({ id: round.nextObjId++, kind: 'mine', team: a.team, ownerId: a.id, x: p.x, y: p.y, armAt: round.elapsed + 1, triggerAt: 0, targetId: null });
    return true;
  },
  // Pacificador (ultimate, como a da Killjoy): mecanismo no chão que conta
  // 10 s (todos veem) e paralisa os inimigos no raio por 10 s, sem arma na
  // mão. Tem 100 de vida: dá para destruir antes.
  peacekeeper(world, round, a) {
    round.devices.push({
      id: round.nextObjId++, kind: 'peacekeeper', team: a.team, ownerId: a.id, x: a.x, y: a.y,
      hp: FERROLHO.peaceHp, fireAt: round.elapsed + FERROLHO.peaceCount, r: FERROLHO.peaceR,
    });
    round.events.push({ type: 'peaceArmed', x: a.x, y: a.y, ownerId: a.id });
    return true;
  },

  // ── Arpão ──
  // Ressaca: solta no chão, onde está, virada para onde olha. Por 10 s manda
  // 2 pulsos de onda por segundo nessa direção (sonar, 12 m): cada pulso
  // empurra forte quem pega (3 m) e deixa confuso por 3 s.
  surge(world, round, a) {
    round.devices.push({
      id: round.nextObjId++, kind: 'tide', team: a.team, ownerId: a.id, x: a.x, y: a.y, angle: a.angle,
      born: round.elapsed, until: round.elapsed + ARPAO.tideTime, nextPulse: round.elapsed, pulses: [],
    });
    return true;
  },
  // Hidrocanhão: o mesmo arremesso da Frente Fria (onda de 30 m no cone da
  // visão, bloqueada por paredes), mas de água: 70 de dano em quem pega e
  // estoura onde bate.
  waterbomb(world, round, a) {
    const end = Math.min(ICE.waveRange, raycastWall(world, a.x, a.y, Math.cos(a.angle), Math.sin(a.angle), ICE.waveRange));
    launch(round, a, {
      kind: 'wave', effect: 'hydro', speed: ICE.waveSpeed, maxDist: ICE.waveRange,
      x: a.x, y: a.y, ox: a.x, oy: a.y, angle: a.angle, hit: new Set(), burstAt: end,
    });
    round.events.push({ type: 'wind', water: true, x: a.x, y: a.y });
    return true;
  },
  // Mergulho: afunda e sai no ponto tocado/clicado (até 6 m), atravessando
  // paredes, o Calafetar e caixas. Sem ponto (bot), 6 m à frente.
  dive(world, round, a) {
    const x0 = a.x;
    const y0 = a.y;
    const t = a.placeAt || { x: a.x + Math.cos(a.angle) * ARPAO.diveRange, y: a.y + Math.sin(a.angle) * ARPAO.diveRange };
    const spot = diveSpot(world, a, t.x, t.y);
    if (!spot) return false;
    a.x = spot.x;
    a.y = spot.y;
    fx(round, { fx: 'splash', color: 0x3fb4ff, x: x0, y: y0, r: 1.2 });
    fx(round, { fx: 'splash', color: 0x3fb4ff, x: a.x, y: a.y, r: 1.2 });
    round.events.push({ type: 'splash', x: x0, y: y0 }, { type: 'splash', x: a.x, y: a.y });
    return true;
  },
  // Ultimate: 10 s como clone de água. Se o clone morrer, só ele morre e o
  // Arpão volta para onde ativou (com a vida de antes). No fim também volta.
  clone(world, round, a) {
    a.clone = { x: a.x, y: a.y, hp: a.hp, armor: a.armor, until: round.elapsed + 10 };
    return true;
  },

  // ── Vex ──
  // Drone Libélula: sai da mochila e o Vex fica parado controlando. Voa por
  // cima de paredes e caixas por 10 s; o time vê o que ele vê; atira um
  // dardo a cada 3 s que marca o inimigo por 10 s. 60 de vida; destruído volta em 50 s.
  dragonfly(world, round, a) {
    const dv = {
      id: round.nextObjId++, kind: 'dragonfly', team: a.team, ownerId: a.id,
      x: a.x, y: a.y, angle: a.angle, hp: VEX.droneHp, born: round.elapsed, until: round.elapsed + VEX.droneTime,
      nextDart: round.elapsed, moving: false, buzzAt: -1,
    };
    round.devices.push(dv);
    a.droneId = dv.id;
    a.equipped = null;
    a.moving = false;
    round.events.push({ type: 'droneOut', id: dv.id, ownerId: a.id, x: a.x, y: a.y });
    return true;
  },
  // Pássaro Inibidor: pássaro-foguete na mira (velocidade do Relâmpago);
  // tocar de novo explode. Quem estiver no raio fica sem habilidade por 15 s.
  inhibitor(world, round, a) {
    launch(round, a, { kind: 'bird', speed: VEX.birdSpeed, maxDist: VEX.birdRange, life: VEX.birdLife, slot: 'e' });
    round.events.push({ type: 'birdOut', x: a.x, y: a.y });
    return true;
  },
  // Ursa Menor: joga a bola no chão e sai o holograma do urso robô, que
  // caça o inimigo mais perto e ataca com as garras (25/s). 340 de vida; 10 s em campo.
  bear(world, round, a) {
    // Perto da parede: a ursa nasce no chão livre mais perto (nunca dentro
    // da parede) e, se cair em cima do Vex, empurra ele para trás.
    const p = freeSpot(world, aimPoint(world, a, 1.6), BEAR_BODY, a, BEAR_BODY + CONFIG.agentRadius);
    const away = Math.hypot(a.x - p.x, a.y - p.y);
    const gap = BEAR_BODY + CONFIG.agentRadius;
    if (away < gap) {
      // Para trás, na direção oposta à mira (ou para longe da ursa).
      const ux = away > 1e-3 ? (a.x - p.x) / away : -Math.cos(a.angle);
      const uy = away > 1e-3 ? (a.y - p.y) / away : -Math.sin(a.angle);
      moveAgent(world, a, ux * (gap - away), uy * (gap - away));
    }
    round.devices.push({
      id: round.nextObjId++, kind: 'bear', team: a.team, ownerId: a.id, x: p.x, y: p.y, angle: a.angle,
      hp: VEX.bearHp, born: round.elapsed, until: round.elapsed + VEX.bearTime, path: null, pathIdx: 0, repath: 0, targetId: null,
      clawAt: -1, moving: false,
    });
    fx(round, { fx: 'burst', color: 0x56f08a, x: p.x, y: p.y, r: 1.4 });
    round.events.push({ type: 'bearOut', x: p.x, y: p.y });
    return true;
  },
  // Ursa Maior (ultimate): aura de urso, colete de 480, 80% de velocidade e
  // de cadência, rastro de fogo verde (15/s). Dura 8 s; tocar de novo desliga antes.
  bigbear(world, round, a) {
    a.bigBear = { armor: a.armor || 0, born: round.elapsed, until: round.elapsed + VEX.bigTime, last: null };
    a.armor = (a.armor || 0) + VEX.bigArmor;
    a.equipped = null;
    fx(round, { fx: 'burst', color: 0x56f08a, x: a.x, y: a.y, r: 2.2 });
    round.events.push({ type: 'bigBear', on: true, x: a.x, y: a.y, ownerId: a.id });
    return true;
  },
};

/** Drone Libélula do agente no ar (ou null). */
function droneOf(round, a) {
  if (!a || a.droneId == null) return null;
  return round.devices.find((d) => d.id === a.droneId && d.kind === 'dragonfly') || null;
}

/** Fim do drone: explode sem dano. Destruído: a assinatura volta só em 50 s. */
function endDrone(world, round, dv, destroyed) {
  round.devices = round.devices.filter((d) => d !== dv);
  const owner = round.agents[dv.ownerId];
  if (owner) {
    if (owner.droneId === dv.id) owner.droneId = null;
    if (destroyed && owner.ab.q <= 0) owner.ab.qCd = Math.max(owner.ab.qCd || 0, VEX.droneBack);
  }
  fx(round, { fx: 'burst', color: 0x9ff7c1, x: dv.x, y: dv.y, r: 0.9 });
  round.events.push({ type: 'droneEnd', x: dv.x, y: dv.y, destroyed });
}

/** O Vex controla o drone: move (por cima de tudo), mira e atira o dardo. */
function steerDrone(world, round, a, dv, move, aim, fire, dt) {
  if (typeof aim === 'number' && Number.isFinite(aim)) dv.angle = aim;
  const mx = move ? move.x : 0;
  const my = move ? move.y : 0;
  const mag = Math.min(1, Math.hypot(mx, my));
  dv.moving = mag > 0.05;
  if (dv.moving) {
    const k = (VEX.droneSpeed * dt * mag) / Math.hypot(mx, my);
    dv.x = Math.max(0.5, Math.min(world.width - 0.5, dv.x + mx * k));
    dv.y = Math.max(0.5, Math.min(world.height - 0.5, dv.y + my * k));
    if (!fire && typeof aim !== 'number') dv.angle = Math.atan2(my, mx);
  }
  if (fire && round.elapsed >= dv.nextDart) {
    dv.nextDart = round.elapsed + VEX.dartEvery;
    launch(round, { team: dv.team, id: dv.ownerId, x: dv.x, y: dv.y, angle: dv.angle }, {
      kind: 'dart', speed: VEX.dartSpeed, maxDist: VEX.dartRange, ownerId: dv.ownerId,
    });
    round.events.push({ type: 'dartOut', x: dv.x, y: dv.y });
  }
}

/** O drone enxerga o ponto? Em cima de parede vê só em volta; senão, cone com paredes. */
function droneSees(world, round, dv, x, y) {
  const d = Math.hypot(x - dv.x, y - dv.y);
  if (d > VEX.droneSight) return false;
  if (d < CONFIG.nearSense) return true;
  if (isSolidTile(world, Math.floor(dv.x), Math.floor(dv.y))) return false;
  if (Math.abs(angleDiff(dv.angle, Math.atan2(y - dv.y, x - dv.x))) > CONFIG.playerFov) return false;
  return clearSight(world, round, dv.x, dv.y, x, y, null);
}

/** Pássaro Inibidor explode: inimigos no raio ficam sem habilidade por 15 s. */
function detonateBird(world, round, p) {
  round.projectiles = round.projectiles.filter((q) => q !== p);
  const now = round.elapsed;
  let count = 0;
  for (const e of round.agents) {
    if (!e.alive || e.team === p.team || Math.hypot(e.x - p.x, e.y - p.y) > VEX.inhibitR) continue;
    e.silencedUntil = Math.max(e.silencedUntil || 0, now + VEX.inhibitTime);
    e.equipped = null;
    count++;
  }
  fx(round, { fx: 'inhibit', color: 0x56f08a, x: p.x, y: p.y, r: VEX.inhibitR });
  round.events.push({ type: 'inhibit', x: p.x, y: p.y, count, ownerId: p.ownerId });
}

/** Desliga a Ursa Maior: o que sobrou do colete extra vai embora. */
function endBigBear(round, a) {
  if (!a.bigBear) return;
  a.armor = Math.min(a.armor || 0, a.bigBear.armor);
  a.bigBear = null;
  round.events.push({ type: 'bigBear', on: false, x: a.x, y: a.y, ownerId: a.id });
}

/** Ursa Menor: caça o inimigo vivo mais perto e arranha quem estiver colado. */
// Corpo da ursa para colidir com parede (o raio de acerto é VEX.bearR).
const BEAR_BODY = 0.45;

/**
 * Ponto livre (sem parede num raio r) mais perto de `p`: primeiro voltando
 * na direção de `from` (quem lançou), depois em anéis em volta. Com `gap`,
 * evita ficar a menos disso de `from` (para não nascer em cima do Vex); se
 * não achar assim, aceita o mais perto livre.
 */
function freeSpot(world, p, r, from, gap) {
  const ok = (x, y, strict) => !collides(world, x, y, r)
    && (!strict || !from || !gap || Math.hypot(x - from.x, y - from.y) >= gap);
  for (const strict of [true, false]) {
    if (ok(p.x, p.y, strict)) return { x: p.x, y: p.y };
    if (from) {
      const d = Math.hypot(from.x - p.x, from.y - p.y);
      for (let t = 0.1; t <= d; t += 0.1) {
        const x = p.x + ((from.x - p.x) / d) * t;
        const y = p.y + ((from.y - p.y) / d) * t;
        if (ok(x, y, strict)) return { x, y };
      }
    }
    for (let rr = 0.2; rr <= 3; rr += 0.2) {
      for (let k = 0; k < 16; k++) {
        const x = p.x + Math.cos((k / 16) * Math.PI * 2) * rr;
        const y = p.y + Math.sin((k / 16) * Math.PI * 2) * rr;
        if (ok(x, y, strict)) return { x, y };
      }
    }
  }
  return { x: p.x, y: p.y };
}

function updateBear(world, round, dv, dt) {
  const now = round.elapsed;
  // Ficou dentro da parede (nasceu colado, Calafetar subiu em cima): sai para
  // o chão livre mais perto.
  if (collides(world, dv.x, dv.y, BEAR_BODY)) {
    const f = freeSpot(world, dv, BEAR_BODY, round.agents[dv.ownerId]);
    dv.x = f.x;
    dv.y = f.y;
    dv.path = null;
  }
  let target = null;
  let bestD = Infinity;
  for (const e of round.agents) {
    if (!e.alive || e.team === dv.team || phased(round, e)) continue;
    const d = Math.hypot(e.x - dv.x, e.y - dv.y);
    if (d < bestD) { bestD = d; target = e; }
  }
  dv.moving = false;
  if (!target) return;
  dv.targetId = target.id;
  dv.angle = Math.atan2(target.y - dv.y, target.x - dv.x);
  if (bestD <= VEX.bearReach) {
    // Garras: 25/s; um golpe (som e animação) a cada 0,5 s.
    applyDamage(round, round.agents[dv.ownerId], target, VEX.bearDps * dt);
    if (now - dv.clawAt >= 0.5) {
      dv.clawAt = now;
      round.events.push({ type: 'claw', x: target.x, y: target.y, id: dv.id });
    }
    return;
  }
  dv.repath -= dt;
  if (dv.repath <= 0 || !dv.path) {
    dv.repath = 0.5;
    dv.path = findPath(world, Math.floor(dv.x), Math.floor(dv.y), Math.floor(target.x), Math.floor(target.y), null) || [];
    dv.pathIdx = 0;
  }
  // Caminho até o alvo (ou reto, se já está no mesmo tile).
  let wp = dv.path[dv.pathIdx] || target;
  if (Math.hypot(wp.x - dv.x, wp.y - dv.y) < 0.2 && dv.pathIdx < dv.path.length) { dv.pathIdx++; wp = dv.path[dv.pathIdx] || target; }
  const d = Math.hypot(wp.x - dv.x, wp.y - dv.y);
  if (d < 1e-4) return;
  const step = Math.min(d, CONFIG.playerSpeed * VEX.bearSpeed * dt);
  const nx = dv.x + ((wp.x - dv.x) / d) * step;
  const ny = dv.y + ((wp.y - dv.y) / d) * step;
  if (!collides(world, nx, ny, BEAR_BODY)) { dv.x = nx; dv.y = ny; dv.moving = true; }
  else if (!collides(world, nx, dv.y, BEAR_BODY)) { dv.x = nx; dv.moving = true; }
  else if (!collides(world, dv.x, ny, BEAR_BODY)) { dv.y = ny; dv.moving = true; }
  else dv.repath = 0;
  dv.angle = Math.atan2(wp.y - dv.y, wp.x - dv.x);
}

function endClone(round, a, died) {
  const c = a.clone;
  if (!c) return;
  fx(round, { fx: 'burst', color: 0x3fd0c9, x: a.x, y: a.y, r: 1.4 });
  a.x = c.x;
  a.y = c.y;
  a.hp = c.hp;
  a.armor = c.armor;
  a.clone = null;
  a.hitBy = [];
  round.events.push({ type: 'cloneEnd', agentId: a.id, died });
}

/**
 * Fim do clone da Impedância. Morto a tiro: clarão que cega por 3 s quem
 * estiver olhando para o clone (a dona também). No fim do tempo: só se desfaz.
 */
function endDecoy(world, round, dv, killed) {
  round.devices = round.devices.filter((d) => d !== dv);
  if (killed) {
    for (const e of round.agents) {
      if (!e.alive) continue;
      if (canSee(world, round, e, dv.x, dv.y, fovOf(e))) e.blindUntil = Math.max(e.blindUntil, round.elapsed + 3);
    }
    fx(round, { fx: 'flash', color: 0xe8fbff, x: dv.x, y: dv.y, r: 2.4 });
  }
  round.events.push({ type: 'decoyEnd', id: dv.id, x: dv.x, y: dv.y, killed });
}

function removeWall(world, round, dv) {
  for (const t of dv.tiles) world.dynSolid[t.y * world.width + t.x] = 0;
  round.devices = round.devices.filter((d) => d !== dv);
  fx(round, { fx: 'burst', color: 0x9aa3af, x: dv.tiles[0].x + 0.5, y: dv.tiles[0].y + 0.5, r: 1.2 });
}

function damageDevice(world, round, dv, amount) {
  dv.hp -= amount;
  if (dv.hp > 0) return;
  if (dv.kind === 'wall') removeWall(world, round, dv);
  else if (dv.kind === 'decoy') endDecoy(world, round, dv, true);
  else if (dv.kind === 'dragonfly') endDrone(world, round, dv, true);
  else if (dv.kind === 'coffin') releaseCoffin(world, round, dv, true);
  else if (dv.kind === 'bear') {
    round.devices = round.devices.filter((d) => d !== dv);
    fx(round, { fx: 'burst', color: 0x56f08a, x: dv.x, y: dv.y, r: 1.6 });
    round.events.push({ type: 'bearEnd', x: dv.x, y: dv.y });
  } else {
    // Trabuco destruído: volta a ficar disponível 25 s depois.
    const owner = round.agents[dv.ownerId];
    if (dv.kind === 'turret' && owner) { owner.ab.q = 0; owner.ab.qCd = FERROLHO.turretBack; }
    round.devices = round.devices.filter((d) => d !== dv);
    fx(round, { fx: 'burst', color: 0xf26a21, x: dv.x, y: dv.y, r: 1 });
  }
}

/** Tiro que parou num bloco de parede de habilidade: dano nela. */
function hitWallTile(world, round, x, y, amount) {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  for (const dv of round.devices || []) {
    if (dv.kind === 'wall' && dv.tiles.some((t) => t.x === tx && t.y === ty)) {
      damageDevice(world, round, dv, amount);
      return;
    }
  }
}

/** Projéteis de habilidade: andam, batem na parede (ou num inimigo) e agem. */
function updateProjectiles(world, round, dt) {
  for (const p of round.projectiles.slice()) {
    if (p.kind === 'orb' && round.elapsed - p.born >= p.life) { detonateOrb(world, round, p); continue; }
    if (p.kind === 'bird' && round.elapsed - p.born >= p.life) { detonateBird(world, round, p); continue; }
    // Pássaro de bot: explode quando há inimigo no raio.
    if (p.kind === 'bird' && round.agents[p.ownerId] && round.agents[p.ownerId].bot && round.elapsed - p.born > 0.4
      && round.agents.some((e) => e.alive && e.team !== p.team && Math.hypot(e.x - p.x, e.y - p.y) < VEX.inhibitR * 0.8)) { detonateBird(world, round, p); continue; }
    // Orbe de bot: explode quando algum inimigo estiver olhando para ela.
    if (p.kind === 'orb' && round.agents[p.ownerId] && round.agents[p.ownerId].bot && round.elapsed - p.born > 0.5
      && round.agents.some((e) => e.alive && e.team !== p.team && Math.hypot(e.x - p.x, e.y - p.y) < 14
        && canSee(world, round, e, p.x, p.y, fovOf(e)))) { detonateOrb(world, round, p); continue; }
    if (p.kind === 'wave') { updateWave(world, round, p, dt); continue; }
    if (p.kind === 'cement') { updateCement(world, round, p, dt); continue; }
    if (p.stopped) continue;
    const step = p.speed * dt;
    const wall = raycastWall(world, p.x, p.y, p.dx, p.dy, step + 0.25);
    let hitAgent = null;
    if (p.kind !== 'orb' && p.kind !== 'bird') {
      hitAgent = round.agents.find((e) => e.alive && e.team !== p.team
        && segmentCircle(p.x, p.y, p.x + p.dx * step, p.y + p.dy * step, e.x, e.y, CONFIG.hitRadius));
    }
    if (wall <= step + 0.2 || hitAgent || p.traveled + step >= p.maxDist) {
      const t = Math.max(0, Math.min(step, wall - 0.25));
      p.x += p.dx * (hitAgent ? Math.min(step, Math.hypot(hitAgent.x - p.x, hitAgent.y - p.y)) : t);
      p.y += p.dy * (hitAgent ? Math.min(step, Math.hypot(hitAgent.x - p.x, hitAgent.y - p.y)) : t);
      p.stopped = true;
      if (PROJECTILE_HIT[p.kind]) PROJECTILE_HIT[p.kind](world, round, p, hitAgent);
      continue;
    }
    p.x += p.dx * step;
    p.y += p.dy * step;
    p.traveled += step;
  }
}

/**
 * Frente Fria: a frente da onda avança e pega quem ela alcança, dentro do
 * cone da visão de quem lançou e sem parede no caminho.
 */
function updateWave(world, round, p, dt) {
  const prev = p.traveled;
  p.traveled = Math.min(p.maxDist, p.traveled + p.speed * dt);
  for (const e of round.agents) {
    if (!e.alive || e.team === p.team || p.hit.has(e.id)) continue;
    const d = Math.hypot(e.x - p.ox, e.y - p.oy);
    if (d < prev - 0.6 || d > p.traveled + 0.4) continue;
    if (d > 0.6 && Math.abs(angleDiff(p.angle, Math.atan2(e.y - p.oy, e.x - p.ox))) > (p.cone || CONFIG.playerFov)) continue;
    if (!p.throughWalls && !lineOfSight(world, p.ox, p.oy, e.x, e.y)) continue; // o Martelete atravessa
    p.hit.add(e.id);
    if (p.effect === 'quake') {
      e.quakeUntil = Math.max(e.quakeUntil || 0, round.elapsed + REBITES.quakeTime);
      fx(round, { fx: 'cracks', color: 0x8a7a64, x: e.x, y: e.y, r: 1.2, angle: p.angle });
      round.events.push({ type: 'quaked', x: e.x, y: e.y, id: e.id });
    } else if (p.effect === 'hydro') {
      applyDamage(round, round.agents[p.ownerId], e, ARPAO.hydroDmg);
      fx(round, { fx: 'splash', color: 0x3fb4ff, x: e.x, y: e.y, r: 1 });
    } else chill(round, e);
  }
  if (p.effect === 'hydro') {
    p.hitDevices = p.hitDevices || new Set();
    for (const dv of round.devices.slice()) {
      if (dv.kind !== 'bear' || dv.team === p.team || p.hitDevices.has(dv.id)) continue;
      const d = Math.hypot(dv.x - p.ox, dv.y - p.oy);
      if (d < prev - 0.8 || d > p.traveled + 0.6 || !lineOfSight(world, p.ox, p.oy, dv.x, dv.y)) continue;
      if (d > 0.6 && Math.abs(angleDiff(p.angle, Math.atan2(dv.y - p.oy, dv.x - p.ox))) > CONFIG.playerFov) continue;
      p.hitDevices.add(dv.id);
      damageDevice(world, round, dv, ARPAO.hydroDmg);
    }
  }
  p.x = p.ox + Math.cos(p.angle) * p.traveled;
  p.y = p.oy + Math.sin(p.angle) * p.traveled;
  // Hidrocanhão: a água estoura onde bate (parede) ou no fim do alcance.
  if (p.effect === 'hydro' && p.burstAt != null && p.traveled >= p.burstAt) {
    const bx = p.ox + Math.cos(p.angle) * Math.max(0, p.burstAt - 0.3);
    const by = p.oy + Math.sin(p.angle) * Math.max(0, p.burstAt - 0.3);
    fx(round, { fx: 'splash', color: 0x3fb4ff, x: bx, y: by, r: 2 });
    round.events.push({ type: 'splash', big: true, x: bx, y: by });
    p.burstAt = null;
  }
  if (p.traveled >= p.maxDist) round.projectiles = round.projectiles.filter((q) => q !== p);
}

/**
 * Ressaca: solta um pulso a cada 0,5 s; cada pulso corre 12 m no cone para
 * onde ela foi virada e empurra (3 m) e confunde (3 s) quem pega.
 */
function updateTide(world, round, dv) {
  const now = round.elapsed;
  while (dv.nextPulse <= now && dv.nextPulse < dv.until) {
    dv.pulses.push({ born: dv.nextPulse, r: 0, hit: new Set() });
    round.events.push({ type: 'sonar', x: dv.x, y: dv.y, ownerId: dv.ownerId });
    dv.nextPulse += ARPAO.tidePulse;
  }
  for (const pl of dv.pulses) {
    const prev = pl.r;
    pl.r = Math.min(ARPAO.tideRange, (now - pl.born) * ARPAO.tideSpeed);
    for (const e of round.agents) {
      if (!e.alive || e.team === dv.team || pl.hit.has(e.id)) continue;
      const d = Math.hypot(e.x - dv.x, e.y - dv.y);
      if (d < prev - 0.6 || d > pl.r + 0.4) continue;
      const ang = Math.atan2(e.y - dv.y, e.x - dv.x);
      if (d > 0.6 && Math.abs(angleDiff(dv.angle, ang)) > ARPAO.tideArc) continue;
      if (!lineOfSight(world, dv.x, dv.y, e.x, e.y)) continue;
      pl.hit.add(e.id);
      const pa = d > 0.6 ? ang : dv.angle;
      travel(world, e, Math.cos(pa), Math.sin(pa), ARPAO.tidePush);
      e.confusedUntil = Math.max(e.confusedUntil || 0, now + ARPAO.tideConfuse);
    }
  }
  dv.pulses = dv.pulses.filter((pl) => pl.r < ARPAO.tideRange);
  if (now >= dv.until && !dv.pulses.length) round.devices = round.devices.filter((d) => d !== dv);
}

/** O que cada projétil faz ao parar. A orbe só para e espera a detonação. */
const PROJECTILE_HIT = {
  // Dardo do Drone Libélula: quem leva fica marcado (o time do Vex vê) por 10 s.
  dart(world, round, p, hit) {
    round.projectiles = round.projectiles.filter((q) => q !== p);
    if (hit) {
      hit.markedUntil = Math.max(hit.markedUntil || 0, round.elapsed + VEX.dartMark);
      hit.markedBy = p.team;
      round.intel[p.team] = { x: hit.x, y: hit.y, t: round.elapsed };
      fx(round, { fx: 'burst', color: 0x56f08a, x: hit.x, y: hit.y, r: 0.8 });
    }
    round.events.push({ type: 'dart', x: p.x, y: p.y, hit: !!hit });
  },
  // Geada: círculo gelado onde a bola de neve bateu.
  snowball(world, round, p) {
    round.projectiles = round.projectiles.filter((q) => q !== p);
    addZone(round, { kind: 'frostfield', team: p.team, ownerId: p.ownerId, x: p.x, y: p.y, r: ICE.fieldR, until: round.elapsed + ICE.fieldTime });
    fx(round, { fx: 'burst', color: 0xe8f8ff, x: p.x, y: p.y, r: 1.4 });
  },
};

/**
 * Nevasca: enquanto a Névoa está dentro, dura; fora, gasta 15 s de fôlego
 * (que enche de novo quando ela volta). Acaba se ela morrer. Inimigos dentro
 * levam o decaimento da Viper: na entrada, até 50 na hora; depois 10/s,
 * nunca abaixo de 1. Saiu: segura 2,5 s e a vida perdida volta aos poucos.
 */
function updateBlizzards(round, dt) {
  const now = round.elapsed;
  for (const z of round.zones) {
    if (z.kind !== 'blizzard' || !stormLive(round, z)) continue;
    const owner = round.agents[z.ownerId];
    if (!owner || !owner.alive) { endStorm(round, z); continue; }
    if (blizzardAt(round, owner.x, owner.y) === z) z.fuel = ICE.stormFuel;
    else {
      z.fuel -= dt;
      if (z.fuel <= 0) endStorm(round, z);
    }
  }
  for (const e of round.agents) {
    if (!e.alive) { e.blizDecay = 0; e.blizIn = false; e.blizShow = 0; continue; }
    const z = blizzardAt(round, e.x, e.y);
    if (z && stormLive(round, z) && e.team !== z.team && !phased(round, e)) {
      e.frostUntil = Math.max(e.frostUntil || 0, now + 0.4);
      let take = ICE.stormDps * dt;
      let entry = 0;
      if (!e.blizIn) {
        e.blizIn = true;
        entry = Math.max(0, ICE.stormEntry - (e.blizDecay || 0));
      }
      const room = Math.max(0, e.hp - ICE.stormFloor);
      entry = Math.min(entry, room);
      take = Math.min(take, room - entry);
      e.hp -= entry + take;
      e.blizDecay = (e.blizDecay || 0) + entry + take;
      e.blizLeftAt = null;
      // Números de dano: o golpe da entrada e depois a cada 10.
      if (entry >= 0.5) round.events.push({ type: 'damage', targetId: e.id, amount: Math.round(entry), storm: true });
      e.blizShow = (e.blizShow || 0) + take;
      if (e.blizShow >= ICE.stormDps - 1e-6 || (take === 0 && e.blizShow >= 0.5)) {
        round.events.push({ type: 'damage', targetId: e.id, amount: Math.round(e.blizShow), storm: true });
        e.blizShow = 0;
      }
    } else {
      if (e.blizIn) { e.blizIn = false; e.blizLeftAt = now; e.blizShow = 0; }
      if (e.blizDecay > 0 && e.blizLeftAt != null && now - e.blizLeftAt >= ICE.stormLinger) {
        const back = Math.min(e.blizDecay, ICE.stormRegen * dt);
        e.hp = Math.min(CONFIG.hp, e.hp + back);
        e.blizDecay -= back;
        if (e.blizDecay < 1e-6) { e.blizDecay = 0; e.blizLeftAt = null; }
      }
    }
  }
}

/** Inimigo de quem tem a Nevasca em volta dele (fica sem minimap). */
function inEnemyStorm(round, a) {
  if (!a || !a.alive) return false;
  const z = blizzardAt(round, a.x, a.y);
  return !!z && stormLive(round, z) && z.team !== a.team;
}

/** Atualiza recargas, zonas, objetos e o clone. Chamado a cada passo do round. */
function updateAbilities(world, round, dt, rng) {
  const now = round.elapsed;
  for (const a of round.agents) {
    if (a.ab.q <= 0 && a.ab.qCd > 0) {
      a.ab.qCd -= dt;
      if (a.ab.qCd <= 0) { a.ab.qCd = 0; a.ab.q = chargesOf(a.kind, 'q'); }
    }
    if (a.clone && now >= a.clone.until) endClone(round, a, false);
    if (a.voltUntil && now >= a.voltUntil) { a.voltUntil = 0; a.beam = false; }
    // Frente Fria: os 20 de vida voltam depois de 5 s.
    if (a.chillDebt > 0 && now >= a.chillUntil) {
      if (a.alive) a.hp = Math.min(CONFIG.hp, a.hp + a.chillDebt);
      a.chillDebt = 0;
    }
  }
  updatePhases(round);
  updateProjectiles(world, round, dt);
  updateRebites(world, round, dt);
  // Ursa Maior: rastro de fogo verde por onde o Vex passa.
  for (const a of round.agents) {
    if (!a.bigBear) continue;
    if (!a.alive) { a.bigBear = null; continue; }
    if (now >= a.bigBear.until) { endBigBear(round, a); continue; } // dura 8 s
    const last = a.bigBear.last;
    if (!last || Math.hypot(a.x - last.x, a.y - last.y) >= VEX.fireGap) {
      a.bigBear.last = { x: a.x, y: a.y };
      addZone(round, { kind: 'greenfire', team: a.team, ownerId: a.id, x: a.x, y: a.y, r: VEX.fireR, until: now + VEX.fireTime });
    }
  }
  // Zonas que andam com o dono (Campo de Cura): somem se ele morrer.
  for (const z of round.zones) {
    if (z.followId == null) continue;
    const f = round.agents[z.followId];
    if (!f || !f.alive) { z.until = now; continue; }
    z.x = f.x;
    z.y = f.y;
  }
  // Zonas
  for (const z of round.zones) {
    for (const e of round.agents) {
      if (!e.alive || Math.hypot(e.x - z.x, e.y - z.y) > z.r) continue;
      const owner = round.agents[z.ownerId];
      const enemy = e.team !== z.team;
      if (z.kind === 'heal' && !enemy && e.id !== z.ownerId) {
        // Até 40 por aliado em cada campo, distribuídos nos 5 s.
        const done = z.healed.get(e.id) || 0;
        const add = Math.min(HEALFIELD.perAlly / HEALFIELD.time * dt, HEALFIELD.perAlly - done, CONFIG.hp - e.hp);
        if (add > 0) { e.hp += add; z.healed.set(e.id, done + add); }
      }
      else if (z.kind === 'trail' && enemy) applyDamage(round, owner, e, 25 * dt);
      else if (z.kind === 'greenfire' && enemy) {
        // Fogo verde: 15/s em quem estiver pisando (vários pedaços do rastro não somam).
        if (e.greenAt !== now) { e.greenAt = now; applyDamage(round, owner, e, VEX.fireDps * dt); }
      }
      else if (z.kind === 'frostfield' && enemy) {
        applyDamage(round, owner, e, ICE.fieldDps * dt);
        slow(round, e, 0.6, 0.3);
        e.frostUntil = Math.max(e.frostUntil || 0, now + 0.4);
      }
    }
  }
  // Zonas de dano também ferem a Ursa Menor inimiga.
  for (const z of round.zones) {
    const dps = z.kind === 'trail' ? 25 : z.kind === 'frostfield' ? ICE.fieldDps : z.kind === 'greenfire' ? VEX.fireDps : 0;
    if (dps) hurtDevicesIn(world, round, z.team, z.x, z.y, z.r, dps * dt);
  }
  updateBlizzards(round, dt);
  round.zones = round.zones.filter((z) => z.until > now);
  // Objetos
  for (const dv of round.devices.slice()) {
    if (dv.kind === 'wall') {
      if (now >= dv.until) removeWall(world, round, dv);
    } else if (dv.kind === 'decoy') {
      // Anda reto na velocidade de um agente; para na parede. Some em 10 s.
      if (now >= dv.until) { endDecoy(world, round, dv, false); continue; }
      const step = CONFIG.playerSpeed * dt;
      const nx = dv.x + Math.cos(dv.angle) * step;
      const ny = dv.y + Math.sin(dv.angle) * step;
      if (!collides(world, nx, ny, CONFIG.agentRadius)) { dv.x = nx; dv.y = ny; dv.moving = true; } else dv.moving = false;
    } else if (dv.kind === 'turret') {
      dv.cd -= dt;
      const owner = round.agents[dv.ownerId];
      let target = null;
      let bestD = FERROLHO.turretRange;
      for (const e of round.agents) {
        if (!e.alive || e.team === dv.team || phased(round, e)) continue;
        const d = Math.hypot(e.x - dv.x, e.y - dv.y);
        // Só no arco de 180° para onde o Trabuco foi posto.
        if (Math.abs(angleDiff(dv.facing, Math.atan2(e.y - dv.y, e.x - dv.x))) > FERROLHO.turretArc) continue;
        if (d < bestD && clearSight(world, round, dv.x, dv.y, e.x, e.y)) { bestD = d; target = e; }
      }
      // A Ursa Menor inimiga também vira alvo do Trabuco.
      for (const b of round.devices) {
        if (b.kind !== 'bear' || b.team === dv.team) continue;
        const d = Math.hypot(b.x - dv.x, b.y - dv.y);
        if (Math.abs(angleDiff(dv.facing, Math.atan2(b.y - dv.y, b.x - dv.x))) > FERROLHO.turretArc) continue;
        if (d < bestD && lineOfSight(world, dv.x, dv.y, b.x, b.y)) { bestD = d; target = b; }
      }
      if (target) dv.angle = Math.atan2(target.y - dv.y, target.x - dv.x);
      if (target && dv.cd <= 0 && now - dv.born > 0.8) {
        // Rajada: 3 tiros seguidos (0,1 s entre eles) e 1 s até a próxima.
        dv.shots = (dv.shots || 0) + 1;
        if (dv.shots >= FERROLHO.turretBurst) { dv.shots = 0; dv.cd = FERROLHO.turretPause; }
        else dv.cd = FERROLHO.turretRate;
        // Som de tiro: quem estiver perto ouve; o Ferrolho ouve de qualquer lugar.
        round.events.push({ type: 'shot', team: dv.team, ownerId: dv.ownerId, turret: true, x0: dv.x, y0: dv.y, x1: target.x, y1: target.y, hear: 14 });
        if (rng() < 0.85) {
          if (target.kind === 'bear') damageDevice(world, round, target, FERROLHO.turretDmg);
          else applyDamage(round, owner, target, FERROLHO.turretDmg);
        }
      }
    } else if (dv.kind === 'dragonfly') {
      const owner = round.agents[dv.ownerId];
      if (!owner || !owner.alive || now >= dv.until) { endDrone(world, round, dv, false); continue; }
      // Barulho de asa: quem estiver perto ouve (e os bots também).
      if (now - dv.buzzAt >= 0.3) {
        dv.buzzAt = now;
        round.events.push({ type: 'buzz', x: dv.x, y: dv.y, team: dv.team, id: dv.id });
      }
      // O que o drone vê, o time vê (e os bots do time ficam sabendo).
      for (const e of round.agents) {
        if (e.alive && e.team !== dv.team && !phased(round, e) && droneSees(world, round, dv, e.x, e.y)) round.intel[dv.team] = { x: e.x, y: e.y, t: now };
      }
    } else if (dv.kind === 'bear') {
      if (now >= dv.until) {
        // Acabou o tempo: o holograma se desfaz.
        round.devices = round.devices.filter((d) => d !== dv);
        fx(round, { fx: 'burst', color: 0x56f08a, x: dv.x, y: dv.y, r: 1.6 });
        round.events.push({ type: 'bearEnd', x: dv.x, y: dv.y });
        continue;
      }
      updateBear(world, round, dv, dt);
    } else if (dv.kind === 'tide') {
      updateTide(world, round, dv);
    } else if (dv.kind === 'peacekeeper') {
      if (now < dv.fireAt) continue;
      // Pacificação: todo inimigo no raio (paredes não protegem) fica
      // paralisado por 10 s, sem arma na mão.
      let count = 0;
      for (const e of round.agents) {
        if (!e.alive || e.team === dv.team || phased(round, e) || Math.hypot(e.x - dv.x, e.y - dv.y) > dv.r) continue;
        e.detainedUntil = now + FERROLHO.peaceTime;
        e.equipped = null;
        e.beam = false;
        e.wantsAction = false;
        e.moving = false;
        count++;
      }
      round.devices = round.devices.filter((d) => d !== dv);
      fx(round, { fx: 'pacify', color: 0x3fd0c9, x: dv.x, y: dv.y, r: dv.r });
      round.events.push({ type: 'pacified', ownerId: dv.ownerId, count, x: dv.x, y: dv.y });
    } else if (dv.kind === 'mine') {
      if (now < dv.armAt) continue;
      if (!dv.triggerAt) {
        const e = round.agents.find((x) => x.alive && x.team !== dv.team && Math.hypot(x.x - dv.x, x.y - dv.y) < 1.6);
        if (e) { dv.triggerAt = now + 0.4; dv.targetId = e.id; }
      } else if (now >= dv.triggerAt) {
        // Gruda no alvo e explode: atinge quem estiver do lado (qualquer equipe).
        const t = round.agents[dv.targetId];
        const cx = t ? t.x : dv.x;
        const cy = t ? t.y : dv.y;
        const owner = round.agents[dv.ownerId];
        for (const e of round.agents) {
          if (e.alive && Math.hypot(e.x - cx, e.y - cy) <= 2.5) applyDamage(round, owner, e, 80);
        }
        hurtDevicesIn(world, round, dv.team, cx, cy, 2.5, 80);
        round.devices = round.devices.filter((d) => d !== dv);
        fx(round, { fx: 'burst', color: 0xf26a21, x: cx, y: cy, r: 2.5 });
        // Explosão: o Ferrolho ouve de qualquer lugar do mapa.
        round.events.push({ type: 'boom', x: cx, y: cy, ownerId: dv.ownerId, hear: 22 });
      }
    }
  }
}

/** Uso simples das habilidades pelos bots. */
function botAbilities(world, round, a, target, rng) {
  const kit = KITS[a.kind];
  if (!kit || rng() > 0.12) return;
  const try_ = (slot) => (a.ab[slot] > 0 || (slot === 'x' && a.ult >= CONFIG.ultKills)) && useAbility(world, round, a, slot, rng);
  const hurt = a.hp < 55;
  if (target && a.kind === 'nevoa' && a.ab.q > 0 && (hurt || rng() < 0.3)) {
    // Cortina Gélida entre ela e o inimigo (fecha a linha de tiro).
    a.placeAt = { x: (a.x + target.x) / 2, y: (a.y + target.y) / 2 };
    const used = try_('q');
    a.placeAt = null;
    if (used) return;
  }
  if (target) {
    // Com alvo na mira: habilidades de ataque.
    const offense = { faisca: ['x', 'c', 'e'], aurora: ['q'], nevoa: ['x', 'e', 'c'], ferrolho: ['q'], arpao: ['e', 'q'] }[a.kind] || [];
    for (const slot of offense) if (try_(slot)) return;
  }
  if (a.kind === 'aurora') {
    if (hurt && try_('c')) return;
    // Campo de Cura: aliados feridos colados nela.
    const near = round.agents.filter((f) => f.alive && f.team === a.team && f !== a && f.hp < 70
      && Math.hypot(f.x - a.x, f.y - a.y) < HEALFIELD.r);
    if (near.length && try_('e')) return;
    if (round.agents.some((f) => !f.alive && f.team === a.team)) try_('x');
  }
  if (a.kind === 'rebites') {
    if (target) {
      // Ultimate no inimigo (Sumidouro), Prisão Infernal e Martelete nele.
      if (a.ult >= CONFIG.ultKills) {
        a.placeAt = { x: target.x, y: target.y };
        const used = useAbility(world, round, a, 'x', rng);
        a.placeAt = null;
        if (used) return;
      }
      if (try_('c')) return;
      if (Math.hypot(target.x - a.x, target.y - a.y) < REBITES.quakeRange * 0.8 && try_('e')) return;
    } else if (a.bot && a.bot.heard && round.elapsed - a.bot.heard.t < 1.5 && a.ab.e > 0
      && Math.hypot(a.bot.heard.x - a.x, a.bot.heard.y - a.y) < REBITES.quakeRange * 0.8) {
      // Ouviu inimigo atrás da parede: o Martelete atravessa.
      a.angle = Math.atan2(a.bot.heard.y - a.y, a.bot.heard.x - a.x);
      try_('e');
    }
    return;
  }
  if (a.kind === 'xereta') {
    // Passo Fantasma: sem ninguém à vista, sai na frente para olhar; com
    // pouca vida diante de um inimigo, some para escapar.
    if (a.ult >= CONFIG.ultKills && round.phase === 'live' && ((!target && rng() < 0.3) || (target && a.hp < 40))) try_('x');
    return;
  }
  if (a.kind === 'vex') {
    if (target) {
      // Inimigo à vista: Ursa Menor, Pássaro (explode sozinho perto deles) e,
      // ferido ou contra 2+, a Ursa Maior.
      const many = visibleEnemies(world, round, a, true).length >= 2;
      if (!a.bigBear && (a.hp < 70 || many) && try_('x')) return;
      if (try_('c')) return;
      if (try_('e')) return;
    } else if (round.phase === 'live' && a.ab.q > 0 && rng() < 0.25) {
      // Sem ninguém à vista: manda o drone na frente para ver.
      try_('q');
    }
    return;
  }
  if (a.kind === 'ferrolho') {
    if (!round.devices.some((d) => d.kind === 'mine' && d.ownerId === a.id) && try_('c')) return;
    // Pacificador: bomba plantada perto, ou 2+ inimigos à vista.
    const seen = visibleEnemies(world, round, a, true).filter((e) => Math.hypot(e.x - a.x, e.y - a.y) < FERROLHO.peaceR);
    if ((round.bomb.state === 'planted' && Math.hypot(round.bomb.x - a.x, round.bomb.y - a.y) < 8) || seen.length >= 2) try_('x');
    if (target && try_('e')) return;
  }
}
