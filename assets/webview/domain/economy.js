'use strict';
// Placar de abates (K/D/A), economia, loja e compras dos bots. Ordem de carga: index.html.

// ── Placar de abates (K/D/A e pontos de combate da partida) ───────
// As estatísticas somam os rounds; a chave é esquadrão + vaga, que não muda
// na partida. Sem DOM: testável em node.

function statKey(a) {
  return a.squad + ':' + a.slot;
}

/** Garante uma linha para cada agente do round e atualiza nome e agente. */
function ensureStats(stats, round) {
  for (const a of round.agents) {
    const key = statKey(a);
    const row = stats[key] || (stats[key] = {
      squad: a.squad, slot: a.slot, k: 0, d: 0, a: 0, score: 0,
      credits: CONFIG.startCredits, lastGain: 0,
      // Equipamento que segue para o próximo round (quem sobrevive mantém).
      // `weapon`: a principal (ou a pistola, se não tem principal); `sidearm`: a pistola.
      weapon: DEFAULT_WEAPON, sidearm: DEFAULT_WEAPON, armor: 0,
      // Habilidades compradas e não usadas (ficam mesmo se morrer) e abates da ultimate.
      e: 0, c: 0, ult: 0,
    });
    row.team = a.team;
    row.name = a.name;
    row.kind = a.kind;
    row.isPlayer = a.isPlayer;
  }
  return stats;
}

/**
 * Soma um evento `kill` do round: +100 abate, +25 assistência, -20 morte nos
 * pontos de combate, e +240 por abate, +50 por assistência e +50 por
 * morrer nos créditos.
 */
function recordKill(stats, round, ev) {
  const row = (id) => stats[statKey(round.agents[id])];
  const victim = row(ev.victimId);
  victim.d += 1;
  victim.score += CONFIG.deathScore;
  victim.credits += CONFIG.deathCredits;
  victim.lastGain += CONFIG.deathCredits;
  if (ev.killerId != null) {
    const killer = row(ev.killerId);
    killer.k += 1;
    killer.score += CONFIG.killScore;
    killer.credits += CONFIG.killCredits;
    killer.lastGain += CONFIG.killCredits;
  }
  for (const id of ev.assistIds || []) {
    const helper = row(id);
    helper.a += 1;
    helper.score += CONFIG.assistScore;
    helper.credits += CONFIG.assistCredits;
    helper.lastGain += CONFIG.assistCredits;
  }
}

/**
 * Fim do round: +1800 para quem venceu, +1440 para quem perdeu (vivo ou
 * morto). Chamar uma vez por round. `lastGain` guarda o total ganho no round
 * (abates + assistências + resultado) para o HUD mostrar no round seguinte.
 */
function awardRound(stats, round) {
  if (!round.winner || round.economyDone) return;
  round.economyDone = true;
  for (const a of round.agents) {
    const row = stats[statKey(a)];
    if (!row) continue;
    const gain = a.team === round.winner ? CONFIG.winCredits : CONFIG.lossCredits;
    row.credits += gain;
    row.lastGain += gain;
  }
}

/**
 * Fim do round: quem sobreviveu leva a arma e o colete que sobrou para o
 * próximo round; quem morreu volta para a Sparrow, sem colete.
 */
function keepLoadouts(stats, round) {
  for (const a of round.agents) {
    const row = stats[statKey(a)];
    if (!row) continue;
    const main = a.alive ? primaryOf(a) || sidearmOf(a) : null;
    const side = a.alive ? sidearmOf(a) : null;
    row.weapon = main ? main.weapon : DEFAULT_WEAPON;
    row.sidearm = side ? side.weapon : DEFAULT_WEAPON;
    row.armor = a.alive ? Math.max(0, Math.round(a.armor)) : 0;
    row.e = a.ab.e;
    row.c = a.ab.c;
    row.ult = a.ult;
  }
}

/** Equipamento de cada vaga para o `createRound`. */
function loadoutsFrom(stats) {
  const out = {};
  for (const [key, row] of Object.entries(stats)) {
    out[key] = { weapon: row.weapon, sidearm: row.sidearm || DEFAULT_WEAPON, armor: row.armor, e: row.e, c: row.c, ult: row.ult };
  }
  return out;
}

/**
 * Troca de lado (ou cada round do desempate): créditos e equipamento
 * recomeçam (Sparrow sem colete, sem habilidades compradas). Abates, mortes,
 * assistências e pontos de combate continuam. `credits`/`ult`: valores de
 * agora (800 e 0 na troca de lado; 5000 e a 2 abates da ultimate no desempate).
 */
function resetEconomy(stats, credits = CONFIG.startCredits, ult = 0) {
  for (const row of Object.values(stats)) {
    row.credits = credits;
    row.lastGain = 0;
    row.shownGain = 0;
    row.weapon = DEFAULT_WEAPON;
    row.sidearm = DEFAULT_WEAPON;
    row.armor = 0;
    row.e = 0;
    row.c = 0;
    row.ult = ult; // virou de lado: os pontos de ultimate zeram (desempate: a 2 da ultimate)
  }
}

/** Economia do round pelo número do round na partida. */
function economyFor(matchRound) {
  const h = CONFIG.halfRounds;
  const overtime = Number.isInteger(matchRound) && matchRound > h * 2;
  return {
    reset: matchRound === h + 1 || overtime,
    overtime,
    infinite: false,
    credits: overtime ? CONFIG.overtimeCredits : CONFIG.startCredits,
    ult: overtime ? CONFIG.ultKills - CONFIG.overtimeUltLeft : 0,
  };
}

/**
 * Compra (ou venda) na fase de compra. Tocar de novo no item comprado neste
 * round devolve o dinheiro. Comprar outra arma devolve a comprada antes.
 * Retorna true se algo mudou.
 */
function buyItem(stats, round, a, itemId) {
  // No Estande de Treino dá para comprar a qualquer hora.
  if (!round || !a.alive || (round.phase !== 'freeze' && round.mode !== 'training')) return false;
  const row = stats[statKey(a)];
  if (!row) return false;
  // Desempate: dinheiro infinito (nada custa, nada é devolvido).
  const price = (item) => (round.infiniteCredits ? 0 : item.price);
  const weapon = WEAPONS[itemId];
  const armor = ARMORS[itemId];
  // Habilidades compradas: 'ab_e' (200) e 'ab_c' (500). Cada compra enche
  // as cargas da habilidade (1, ou mais: Campo de Cura tem 2).
  if (itemId === 'ab_e' || itemId === 'ab_c') {
    const slot = itemId.slice(3);
    if (!KITS[a.kind] || !KITS[a.kind][slot]) return false; // agente sem essa habilidade
    const cost = round.infiniteCredits ? 0 : CONFIG.abilityPrices[slot];
    const full = chargesOf(a.kind, slot);
    if (a.bought[slot] > 0) {
      // Vende o que foi comprado neste round.
      row.credits += cost;
      a.ab[slot] = a.bought['had' + slot] || 0;
      a.bought[slot] = 0;
    } else {
      if (a.ab[slot] >= full || row.credits < cost) return false;
      row.credits -= cost;
      a.bought['had' + slot] = a.ab[slot];
      a.ab[slot] = full;
      a.bought[slot] = 1; // comprado neste round (dá para vender)
    }
    row[slot] = a.ab[slot];
    return true;
  }
  if (weapon) {
    // Cada arma vai para a vaga do tipo dela: pistola ou principal.
    const pistol = isPistol(itemId);
    const slot = pistol ? 'sidearm' : 'primary';
    const now = pistol ? sidearmOf(a) : primaryOf(a);
    const cur = now ? now.weapon : null;
    const prev = a.bought[slot]; // {before} se já comprou nesta vaga neste round
    if (prev && cur === itemId) {
      // Vende: volta a arma de antes (ou a vaga fica livre).
      row.credits += price(weapon);
      if (prev.before) equipGun(a, gunOf(prev.before));
      else removeGun(a, pistol);
      a.bought[slot] = null;
    } else {
      if (cur === itemId) return false;
      const refund = prev && cur ? price(WEAPONS[cur]) : 0;
      if (row.credits + refund < price(weapon)) return false;
      row.credits += refund - price(weapon);
      if (!prev) a.bought[slot] = { before: cur };
      equipGun(a, gunOf(itemId));
      if (a.bought[slot].before === itemId) a.bought[slot] = null;
    }
    a.cooldown = 0;
    const main = primaryOf(a) || sidearmOf(a);
    const side = sidearmOf(a);
    row.weapon = main ? main.weapon : DEFAULT_WEAPON;
    row.sidearm = side ? side.weapon : DEFAULT_WEAPON;
    return true;
  }
  if (armor) {
    const prev = a.bought.armor;
    const current = prev ? ARMORS[prev.id] : null;
    if (current && prev.id === itemId) {
      row.credits += price(armor);
      a.armor = prev.before;
      a.bought.armor = null;
    } else {
      const before = prev ? prev.before : a.armor;
      if (!prev && a.armor >= armor.value) return false; // já tem colete igual ou melhor
      const refund = current ? price(current) : 0;
      if (row.credits + refund < price(armor)) return false;
      row.credits += refund - price(armor);
      a.armor = armor.value;
      a.bought.armor = { id: itemId, before };
    }
    row.armor = a.armor;
    return true;
  }
  return false;
}

/**
 * Compra dos bots no começo do round, pelo dinheiro que têm: o melhor fuzil
 * e colete que cabem, sem trocar uma arma que já é melhor.
 */
const BOT_BUYS = [
  [3900, 'warden', 'heavyarmor'], // a Tempest virou semiautomática: bot fica no Hálux
  [2700, 'warden', 'lightarmor'],
  [2100, 'hurricane', 'lightarmor'],
  [1450, 'rattler', 'lightarmor'],
  [1300, 'deadeye', 'lightarmor'],
  [500, null, 'lightarmor'],
];
function botBuy(stats, round) {
  for (const a of round.agents) {
    if (!a.bot) continue;
    const row = stats[statKey(a)];
    if (!row) continue;
    const credits = round.infiniteCredits ? Infinity : row.credits;
    const plan = BOT_BUYS.find(([cost]) => credits >= cost);
    if (!plan) continue;
    const [, weapon, armor] = plan;
    const mine = isPistol(weapon) ? sidearmOf(a) : primaryOf(a);
    if (weapon && WEAPONS[weapon].tier > (mine ? WEAPONS[mine.weapon].tier : -1)) buyItem(stats, round, a, weapon);
    if (armor) buyItem(stats, round, a, armor);
    // Com o que sobrar: as duas habilidades compradas.
    if (round.infiniteCredits || row.credits >= CONFIG.abilityPrices.c) buyItem(stats, round, a, 'ab_c');
    if (round.infiniteCredits || row.credits >= 200) buyItem(stats, round, a, 'ab_e');
  }
}

/** Começo de round: zera o ganho do round (o HUD já mostrou o anterior). */
function startRoundEconomy(stats) {
  for (const row of Object.values(stats)) {
    row.shownGain = row.lastGain;
    row.lastGain = 0;
  }
}

/** Linhas de um esquadrão, da maior pontuação de combate para a menor. */
function rankSquad(stats, squad) {
  return Object.values(stats)
    .filter((r) => r.squad === squad)
    .sort((x, y) => y.score - x.score || y.k - x.k || x.d - y.d || x.slot - y.slot);
}
