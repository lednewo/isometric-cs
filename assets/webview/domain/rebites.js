'use strict';
// Rebites (especialista, monstro de concreto e lava): Buraco de Minhoca, Martelete,
// Prisão Infernal e Sumidouro. Ordem de carga: index.html (depois de abilities.js).

const REBITES = Object.freeze({
  // Buraco de Minhoca: túnel reto na mira até o primeiro obstáculo.
  // Largura: cabem 3 campeões lado a lado (diâmetro 0,6 m cada) com folga.
  tunnelW: 2.8, tunnelMax: 32, tunnelTime: 8, tunnelCd: 40, tunnelGap: 0.7,
  tunnelSlowTime: 1.5, tunnelSlow: 0.6, // inimigo que entra ou sai: 1,5 s mais lento (aliados não)
  // Martelete: abalo sísmico em cone que atravessa paredes (como sonar).
  quakeRange: 18, quakeSpeed: 14, quakeCone: 0.42, quakeTime: 5, quakeSpread: 0.08,
  // Prisão Infernal: rocha vulcânica na velocidade do Relâmpago, 1 ricochete;
  // prende o inimigo numa rocha (300 de vida) que queima 10 por segundo.
  // (Os nomes internos cement/coffin ficaram da versão de cimento.)
  cementSpeed: 7.2, cementLife: 14, coffinDirect: 5, coffinBounce: 8, coffinHp: 300,
  prisonDps: 10,
  // Sumidouro: o chão vira lava num círculo do tamanho da Nevasca; dentro,
  // 10% mais lento; parado = afunda até a cintura, preso + 15/s até acabar.
  sinkR: 4.48, sinkTime: 8, sinkDps: 15, sinkSlow: 0.9, sinkStill: 0.6,
});

// ── Buraco de Minhoca ─────────────────────────────────────────────

/** Comprimento livre na direção, até a primeira parede/caixa (ou o máximo). */
function tunnelLength(world, x, y, dx, dy) {
  let d = 0;
  while (d < REBITES.tunnelMax) {
    const nx = x + dx * (d + 0.1);
    const ny = y + dy * (d + 0.1);
    if (nx < 0 || ny < 0 || nx >= world.width || ny >= world.height || isBlockedTile(world, Math.floor(nx), Math.floor(ny))) break;
    d += 0.1;
  }
  return d;
}

/** O ponto está dentro do túnel? */
function inTunnel(z, x, y) {
  const rx = x - z.x0;
  const ry = y - z.y0;
  const t = rx * z.dx + ry * z.dy;
  if (t < 0 || t > z.len) return false;
  return Math.abs(rx * -z.dy + ry * z.dx) <= z.w / 2;
}

/** Túnel em que o ponto está (ou null). */
function tunnelAt(round, x, y) {
  for (const z of round.zones || []) if (z.kind === 'tunnel' && inTunnel(z, x, y)) return z;
  return null;
}

/**
 * Visão e túnel: quem está dentro não vê fora e vice-versa; de fora, o
 * túnel é um tubo fechado (não dá para ver através dele).
 */
function tunnelBlocks(round, x0, y0, x1, y1) {
  if (!round.zones) return false;
  for (const z of round.zones) {
    if (z.kind !== 'tunnel') continue;
    const a = inTunnel(z, x0, y0);
    const b = inTunnel(z, x1, y1);
    if (a && b) continue;
    if (a !== b) return true;
    // Os dois fora: a linha cruza o túnel?
    const len = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.ceil(len / 0.25);
    for (let i = 1; i < n; i++) {
      if (inTunnel(z, x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n)) return true;
    }
  }
  return false;
}

// ── Martelete ─────────────────────────────────────────────────────

/** Abalado: precisão pela metade, mira invertida e náusea por 5 s. */
function quaked(round, a) {
  return a.quakeUntil > round.elapsed;
}

// ── Prisão Infernal ───────────────────────────────────────────────

/** A rocha vulcânica anda, ricocheteia uma vez e prende o primeiro inimigo. */
function updateCement(world, round, p, dt) {
  if (round.elapsed - p.born >= p.life) { crumbleCement(round, p); return; }
  let left = p.speed * dt;
  while (left > 0) {
    const step = Math.min(0.1, left);
    left -= step;
    const nx = p.x + p.dx * step;
    const ny = p.y + p.dy * step;
    const out = nx < 0 || ny < 0 || nx >= world.width || ny >= world.height;
    if (out || isSolidTile(world, Math.floor(nx), Math.floor(ny))) {
      if (p.bounced || out) { crumbleCement(round, p); return; }
      // Ricochete: espelha a direção na face do tile que bateu.
      const hitX = isSolidTile(world, Math.floor(nx), Math.floor(p.y));
      const hitY = isSolidTile(world, Math.floor(p.x), Math.floor(ny));
      if (hitX || !hitY) p.dx = -p.dx;
      if (hitY || !hitX) p.dy = -p.dy;
      p.bounced = true;
      round.events.push({ type: 'cementBounce', x: p.x, y: p.y });
      continue;
    }
    p.x = nx;
    p.y = ny;
    p.traveled += step;
    const hit = round.agents.find((e) => e.alive && e.team !== p.team && !e.encasedBy && !phased(round, e)
      && Math.hypot(e.x - p.x, e.y - p.y) < CONFIG.hitRadius + 0.15);
    if (hit) {
      round.projectiles = round.projectiles.filter((q) => q !== p);
      encase(world, round, p, hit, p.bounced ? REBITES.coffinBounce : REBITES.coffinDirect);
      return;
    }
  }
}

/** A rocha se despedaça (bateu no segundo obstáculo ou acabou o tempo). */
function crumbleCement(round, p) {
  round.projectiles = round.projectiles.filter((q) => q !== p);
  fx(round, { fx: 'crumble', color: 0x2e2a27, x: p.x, y: p.y, r: 0.8 });
  round.events.push({ type: 'cementCrumble', x: p.x, y: p.y });
}

/**
 * Prende o inimigo numa prisão de rocha vulcânica: paralisado (sem andar,
 * atirar ou usar habilidade) e queimando 10 por segundo. O time do Rebites
 * mata ele atirando nele; os aliados dele atiram na rocha (300 de vida) para soltar.
 */
function encase(world, round, p, e, time) {
  const until = round.elapsed + time;
  const dv = {
    id: round.nextObjId++, kind: 'coffin', team: p.team, ownerId: p.ownerId, targetId: e.id,
    x: e.x, y: e.y, angle: e.angle, hp: REBITES.coffinHp, born: round.elapsed, until,
  };
  round.devices.push(dv);
  e.encasedBy = dv.id;
  e.detainedUntil = Math.max(e.detainedUntil || 0, until);
  e.equipped = null;
  e.moving = false;
  round.events.push({ type: 'encase', x: e.x, y: e.y, targetId: e.id, time, bounced: !!p.bounced });
}

/** Solta quem estava na prisão (tempo acabou, rocha quebrada ou a pessoa morreu). */
function releaseCoffin(world, round, dv, broken) {
  round.devices = round.devices.filter((d) => d !== dv);
  const e = round.agents[dv.targetId];
  if (e && e.encasedBy === dv.id) {
    e.encasedBy = null;
    if (e.detainedUntil > round.elapsed) e.detainedUntil = round.elapsed;
  }
  fx(round, { fx: 'crumble', color: 0x2e2a27, x: dv.x, y: dv.y, r: 1.4 });
  round.events.push({ type: 'coffinBreak', x: dv.x, y: dv.y, broken });
}

// ── Sumidouro ─────────────────────────────────────────────────────

/** Sumidouro inimigo em que o agente está (ou null). */
function sinkholeAt(round, a) {
  for (const z of round.zones || []) {
    if (z.kind === 'sinkhole' && z.team !== a.team && Math.hypot(a.x - z.x, a.y - z.y) <= z.r) return z;
  }
  return null;
}

/** Afundado na lava do Sumidouro: não anda (mas atira). */
function rooted(round, a) {
  return a.rootedUntil > round.elapsed;
}

// ── Habilidades ───────────────────────────────────────────────────

Object.assign(ABILITY_FX, {
  // Buraco de Minhoca: túnel reto na mira até bater num obstáculo; 8 s.
  tunnel(world, round, a) {
    const dx = Math.cos(a.angle);
    const dy = Math.sin(a.angle);
    // Começa logo à frente: entrar no túnel já deixa lento (como qualquer um).
    const x0 = a.x + dx * REBITES.tunnelGap;
    const y0 = a.y + dy * REBITES.tunnelGap;
    const len = tunnelLength(world, x0, y0, dx, dy);
    if (len < 1.5) return false; // colado na parede: não abre
    addZone(round, {
      kind: 'tunnel', team: a.team, ownerId: a.id, x0, y0, dx, dy, len, w: REBITES.tunnelW,
      angle: a.angle, x: x0 + (dx * len) / 2, y: y0 + (dy * len) / 2, r: len / 2,
      born: round.elapsed, until: round.elapsed + REBITES.tunnelTime,
    });
    round.events.push({ type: 'tunnel', x: a.x, y: a.y });
    return true;
  },
  // Martelete: pisada que manda um abalo em cone na mira, atravessando
  // paredes. Quem pega: precisão pela metade, mira invertida e náusea (5 s).
  quake(world, round, a) {
    launch(round, a, {
      kind: 'wave', effect: 'quake', speed: REBITES.quakeSpeed, maxDist: REBITES.quakeRange,
      x: a.x, y: a.y, ox: a.x, oy: a.y, angle: a.angle, hit: new Set(), cone: REBITES.quakeCone, throughWalls: true,
    });
    round.events.push({ type: 'stomp', x: a.x, y: a.y, angle: a.angle });
    return true;
  },
  // Prisão Infernal: rocha vulcânica que ricocheteia uma vez; prende 5 s
  // (direto) ou 8 s (depois do ricochete), queimando 10/s.
  cement(world, round, a) {
    launch(round, a, { kind: 'cement', speed: REBITES.cementSpeed, maxDist: Infinity, life: REBITES.cementLife, slot: 'c', bounced: false });
    round.events.push({ type: 'cementOut', x: a.x, y: a.y });
    return true;
  },
  // Sumidouro (ultimate): o chão derrete e vira lava no ponto escolhido no mapa por 8 s.
  sinkhole(world, round, a) {
    const p = a.placeAt || aimPoint(world, a, 10);
    const x = Math.max(0.5, Math.min(world.width - 0.5, p.x));
    const y = Math.max(0.5, Math.min(world.height - 0.5, p.y));
    addZone(round, {
      kind: 'sinkhole', team: a.team, ownerId: a.id, x, y, r: REBITES.sinkR,
      born: round.elapsed, until: round.elapsed + REBITES.sinkTime,
    });
    a.sinkAim = null;
    round.events.push({ type: 'sinkhole', x, y });
    return true;
  },
});

/**
 * Sumidouro do jogador: X entra na mira (o Rebites para e a câmera abre o
 * mapa); tocar/clicar no mapa escolhe (ou muda) o ponto; X de novo solta
 * — ou cancela, se ainda não escolheu. Retorna true se tratou o comando.
 */
function sinkholeControl(world, round, a, input, rng) {
  const id = KITS[a.kind] && KITS[a.kind].x;
  if (id !== 'sinkhole') return false;
  if (input.ability === 'x') {
    if (!a.sinkAim) {
      if (!canUseAbility(round, a, 'x')) return true;
      a.sinkAim = { x: null, y: null };
      a.equipped = 'x';
      a.moving = false;
      return true;
    }
    if (a.sinkAim.x != null) {
      a.placeAt = { x: a.sinkAim.x, y: a.sinkAim.y };
      useAbility(world, round, a, 'x', rng);
      a.placeAt = null;
    }
    a.sinkAim = null;
    a.equipped = null;
    a.fireLock = true;
    return true;
  }
  if (!a.sinkAim) return false;
  // Mirando: parado; o toque/clique no mapa escolhe o lugar.
  a.moving = false;
  if (!canUseAbility(round, a, 'x')) { a.sinkAim = null; a.equipped = null; return true; }
  if (input.fire && input.point && Number.isFinite(input.point.x) && !a.fireLock) {
    a.sinkAim = { x: Math.max(0.5, Math.min(world.width - 0.5, input.point.x)), y: Math.max(0.5, Math.min(world.height - 0.5, input.point.y)) };
    a.fireLock = true;
  }
  if (!input.fire) a.fireLock = false;
  return true;
}

/** Por passo: lentidão do túnel, Sumidouro (afunda + dano), prisões de rocha. */
function updateRebites(world, round, dt) {
  const now = round.elapsed;
  const hasTunnel = round.zones.some((z) => z.kind === 'tunnel');
  for (const a of round.agents) {
    if (!a.alive || phased(round, a)) { a.inTunnel = false; a.sinkStill = 0; continue; }
    // Túnel: só o inimigo que entra ou sai fica lento por 1,5 s (o Rebites e
    // os aliados dele passam livres).
    const zt = hasTunnel ? tunnelAt(round, a.x, a.y) : null;
    const inside = !!zt;
    if (a.inTunnel != null && inside !== a.inTunnel) {
      const team = inside ? zt.team : a.tunnelTeam;
      if (team != null && team !== a.team) slow(round, a, REBITES.tunnelSlow, REBITES.tunnelSlowTime);
      round.events.push({ type: 'tunnelStep', x: a.x, y: a.y, id: a.id });
    }
    a.inTunnel = inside;
    if (zt) a.tunnelTeam = zt.team;
    // Sumidouro: parado = afunda na lava, preso até o fim e 15/s; andando,
    // só 10% mais lento.
    const z = sinkholeAt(round, a);
    if (!z) { a.sinkStill = 0; continue; }
    if (a.rootedUntil > now) {
      applyDamage(round, round.agents[z.ownerId], a, REBITES.sinkDps * dt);
      continue;
    }
    a.sinkStill = a.moving ? 0 : (a.sinkStill || 0) + dt;
    if (a.sinkStill >= REBITES.sinkStill) {
      a.rootedUntil = z.until;
      a.moving = false;
      round.events.push({ type: 'sunk', x: a.x, y: a.y, id: a.id });
    }
  }
  // Prisões de rocha: seguem o preso e queimam 10/s; somem no fim do tempo
  // ou se ele morrer.
  for (const dv of round.devices.slice()) {
    if (dv.kind !== 'coffin') continue;
    const e = round.agents[dv.targetId];
    if (!e || !e.alive || now >= dv.until) { releaseCoffin(world, round, dv, false); continue; }
    applyDamage(round, round.agents[dv.ownerId], e, REBITES.prisonDps * dt);
    if (!e.alive) { releaseCoffin(world, round, dv, false); continue; }
    dv.x = e.x;
    dv.y = e.y;
  }
}
