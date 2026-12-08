'use strict';
// Loja e placar de abates para o Flutter (dados, sem texto). Ordem de carga: index.html.
//
// Os painéis são desenhados no Flutter (lib/presentation/hud/). Aqui ficam:
// o arsenal por categoria (`shopStateOf`, mensagem `shopState`), o placar
// (`scoreStateOf`, mensagem `scoreState`) e a compra (`App.buy`).

// ── Loja (fase de compra) ──────────────────────────────────────────
const SHOP_CATS = [
  ['pistols', ['sparrow', 'wasp', 'deadeye']],
  ['smgs', ['rattler', 'hurricane']],
  ['rifles', ['warden', 'tempest']],
  ['shotguns', ['mule', 'thunder']],
  ['snipers', ['falcon', 'leviathan']],
  ['armor', ['lightarmor', 'heavyarmor']],
  ['abilities', ['ab_e', 'ab_c']],
];

/** Pede ao Flutter para abrir/fechar a loja ou o placar (`hudEvent`). */
function setShop(open) {
  hudEvent({ kind: 'shop', open: open === 'toggle' ? 'toggle' : !!open });
}
function setScoreboard(open) {
  hudEvent({ kind: 'scoreboard', open: !!open });
}

/** Compra (ou vende, tocando de novo) pelo Flutter: `{item}`. */
function shopBuy(payload) {
  const itemId = typeof payload === 'string' ? payload : payload?.item;
  if (typeof itemId !== 'string') return;
  const player = round && round.agents.find((a) => a.isPlayer);
  if (player) buyItem(matchStats, round, player, itemId);
}

/** A loja agora (`null` se o jogador não pode comprar). */
function shopStateOf() {
  const player = round && round.agents.find((a) => a.isPlayer);
  const row = player && matchStats[statKey(player)];
  const buying = !!player && player.alive && (round.phase === 'freeze' || round.mode === 'training');
  if (!row || !buying) return null;
  const infinite = !!round.infiniteCredits;
  const credits = infinite ? Infinity : row.credits;
  const item = (id) => {
    if (id === 'ab_e' || id === 'ab_c') {
      // Habilidade comprada do agente do jogador.
      const slot = id.slice(3);
      const price = CONFIG.abilityPrices[slot];
      const owned = player.ab[slot] > 0;
      const ability = KITS[player.kind][slot];
      return { id, kind: 'ability', slot, ability, name: ABILITY_NAMES[ability], price,
        owned, poor: !owned && credits < (infinite ? 0 : price) };
    }
    const w = WEAPONS[id];
    const ar = ARMORS[id];
    const price = w ? w.price : ar.price;
    let owned;
    let refund = 0;
    if (w) {
      // Compara com a arma da mesma vaga (pistola ou principal).
      const pistol = isPistol(id);
      const same = pistol ? sidearmOf(player) : primaryOf(player);
      owned = !!same && same.weapon === id;
      if (player.bought[pistol ? 'sidearm' : 'primary'] && same) refund = WEAPONS[same.weapon].price;
    } else {
      owned = player.bought.armor ? player.bought.armor.id === id : player.armor >= ar.value;
      if (player.bought.armor) refund = ARMORS[player.bought.armor.id].price;
    }
    return w
      ? { id, kind: 'weapon', name: w.name, price, owned, poor: !owned && credits + refund < price }
      : { id, kind: 'armor', value: ar.value, price, owned, poor: !owned && credits + refund < price };
  };
  return {
    credits: infinite ? null : row.credits,
    infinite,
    nextMinimum: infinite ? null : nextRoundMinimum(row),
    // Agente sem a habilidade da vaga (Xereta: só a ultimate) não vê o item;
    // sem nenhuma, a categoria some.
    categories: SHOP_CATS.map(([cat, ids]) => ({
      cat,
      items: ids.filter((id) => !id.startsWith('ab_') || KITS[player.kind][id.slice(3)]).map(item),
    })).filter((c) => c.items.length > 0),
  };
}

// ── Placar de abates ───────────────────────────────────────────────
/** Placar: seu time e o adversário, cada um ordenado por pontos. */
function scoreStateOf() {
  if (!round || !matchStats) return null;
  const rows = (squad) => rankSquad(matchStats, squad).map((r) => ({
    name: r.name, agent: r.kind, score: r.score, k: r.k, d: r.d, a: r.a,
    // Créditos só do seu time; null = não mostra (adversário) ou infinito.
    credits: squad === 'ally' && !round.infiniteCredits ? r.credits : null,
    isPlayer: !!r.isPlayer,
  }));
  return {
    allySide: round.playerSide || 'attack',
    training: round.mode === 'training',
    infinite: !!round.infiniteCredits,
    ally: rows('ally'),
    enemy: rows('enemy'),
  };
}
