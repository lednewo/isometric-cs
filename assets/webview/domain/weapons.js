'use strict';
// Arsenal da loja: armas e coletes. Ordem de carga: index.html.

// ── Arsenal (loja) ─────────────────────────────────────────────────
// Números da página do arsenal; o balanceamento fino vem depois.
// interval = 1 / cadência; pellets > 1 = escopeta (dano por bago);
// semi = semiautomática (precisa soltar o gatilho entre um tiro e outro);
// spray = espalhamento que cresce a cada tiro seguido (rajada) e zera ao parar.
const WEAPONS = Object.freeze({
  // Valores da planilha "Balanceamento das armas" (cadência → interval = 1/tiros
  // por segundo; desvio em graus → spread em radianos). O id fica; o nome muda.
  sparrow: { name: 'Sparrow', cat: 'pistol', price: 0, damage: 16, interval: 0.1481, range: 8, mag: 8, reserve: 16, reload: 1.5, spread: 0.06, moveSpread: 1, sound: 12, tier: 0 },
  wasp: { name: 'Hawk', cat: 'pistol', price: 450, damage: 22.4, interval: 0.1481, range: 13, mag: 10, reserve: 20, reload: 1.5, spread: 0.03, moveSpread: 1, sound: 12, tier: 1 },
  deadeye: { name: 'Deadeye', cat: 'pistol', price: 800, damage: 40, interval: 0.25, range: 60, mag: 8, reserve: 8, reload: 2, spread: 0.0349, moveSpread: 1, sound: 15, tier: 2 },
  rattler: { name: 'Sunrise', cat: 'smg', price: 950, damage: 20, interval: 0.0625, range: 8, mag: 18, reserve: 36, reload: 2, spread: 0.0349, moveSpread: 1, sound: 13, tier: 3,
    falloff: [2, 8, 0.2], // dano cheio até 2 m, cai em linha até 20% aos 8 m; o tiro não passa de 8 m
    spray: { add: 0.01, max: 0.1, reset: 0.35 } }, // segurando o gatilho, cada tiro abre +0,01 rad (até +0,1); 0,35 s sem atirar zera
  hurricane: { name: 'Orchid', cat: 'smg', price: 1600, damage: 18.4, interval: 0.075, range: 10, mag: 25, reserve: 50, reload: 2.2, spread: 0.0314, moveSpread: 1, sound: 14, tier: 4,
    falloff: [2, 10, 0.1] }, // dano cheio até 2 m, cai em linha até 10% aos 10 m; o tiro não passa de 10 m
  warden: { name: 'Hálux', cat: 'rifle', price: 2900, damage: 30.4, interval: 0.0909, range: 20, mag: 30, reserve: 60, reload: 2.2, spread: 0.0314, moveSpread: 1, sound: 16, tier: 5 },
  tempest: { name: 'Tempest', cat: 'rifle', price: 2000, damage: 32, interval: 0.6, range: 25, mag: 25, reserve: 50, reload: 2.4, spread: 0.0436, moveSpread: 1, sound: 16, tier: 6,
    semi: true }, // semiautomática (tipo FAL): um tiro por aperto do gatilho, no máximo 1 a cada 0,6 s
  mule: { name: 'Scorpion', cat: 'shotgun', price: 900, damage: 13.6, pellets: 12, interval: 0.9091, range: 5, mag: 5, reserve: 10, reload: 2.5, spread: 0.1745, moveSpread: 1, sound: 15, tier: 2 },
  thunder: { name: 'Thunder', cat: 'shotgun', price: 1850, damage: 13.6, pellets: 10, interval: 0.2857, range: 6, mag: 5, reserve: 10, reload: 2.5, spread: 0.1396, moveSpread: 1, sound: 15, tier: 4 },
  falcon: { name: 'Falcon', cat: 'sniper', price: 1100, damage: 80.8, interval: 0.6667, range: 30, mag: 1, reserve: 10, reload: 2.5, spread: 0.0262, moveSpread: 1, sound: 20, tier: 3 },
  leviathan: { name: 'Leviathan', cat: 'sniper', price: 4700, damage: 250, interval: 1.6667, range: 60, mag: 1, reserve: 5, reload: 3, spread: 0.0051, moveSpread: 1, sound: 24, tier: 6,
    pierce: true }, // o tiro atravessa quem está na frente (vários enfileirados)
});
// Coletes: absorvem o dano antes da vida.
const ARMORS = Object.freeze({
  lightarmor: { price: 500, value: 50 },
  heavyarmor: { price: 1000, value: 100 },
});
const DEFAULT_WEAPON = 'sparrow';

/**
 * Dano de um disparo a `dist` m. Arma com `falloff: [perto, longe, mínimo]`
 * dá o dano cheio até `perto`, cai em linha até `mínimo` × dano em `longe`
 * e fica nisso daí em diante; as outras dão sempre o dano cheio.
 */
function shotDamage(w, dist) {
  if (!w.falloff) return w.damage;
  const [near, far, min] = w.falloff;
  const k = Math.max(0, Math.min(1, (dist - near) / (far - near)));
  return w.damage * (1 - k * (1 - min));
}

// Faca: sempre com o agente. 50 de dano por golpe, um golpe a cada 1,5 s,
// alcance de braço. Não está na loja e não cai no chão.
const KNIFE = Object.freeze({
  name: 'Faca', cat: 'knife', price: 0, damage: 50, interval: 1.5, range: 1.7,
  mag: 0, reserve: 0, reload: 0, spread: 0, moveSpread: 0, sound: 5, tier: -1,
});

/** A arma em uso: a faca, se estiver com ela na mão; senão a arma da mão. */
const weaponOf = (a) => (a.knifeOut ? KNIFE : WEAPONS[a.weapon] || WEAPONS[DEFAULT_WEAPON]);

// ── Inventário: arma principal + pistola + faca ─────────────────────
// `weapon/ammo/reserve` = arma que está na mão; `spare` = a outra (guardada)
// ou null. Nunca duas do mesmo tipo: uma pistola e, no máximo, uma principal.
const isPistol = (id) => !!WEAPONS[id] && WEAPONS[id].cat === 'pistol';

function gunOf(id) {
  const w = WEAPONS[id];
  return { weapon: id, ammo: w.mag, reserve: w.reserve };
}

/** A arma principal (fuzil, SMG…) do agente, na mão ou guardada, ou null. */
function primaryOf(a) {
  if (WEAPONS[a.weapon] && !isPistol(a.weapon)) return { weapon: a.weapon, ammo: a.ammo, reserve: a.reserve, inHand: true };
  if (a.spare && !isPistol(a.spare.weapon)) return { ...a.spare, inHand: false };
  return null;
}

/** A pistola do agente, na mão ou guardada, ou null. */
function sidearmOf(a) {
  if (isPistol(a.weapon)) return { weapon: a.weapon, ammo: a.ammo, reserve: a.reserve, inHand: true };
  if (a.spare && isPistol(a.spare.weapon)) return { ...a.spare, inHand: false };
  return null;
}

/**
 * Põe uma arma no inventário e na mão. Ocupa a vaga do tipo dela (principal
 * ou pistola); a que estava nessa vaga sai e é devolvida (para cair no chão
 * ou voltar ao estoque), ou null se a vaga estava livre.
 */
function equipGun(a, gun) {
  const pistol = isPistol(gun.weapon);
  let out = null;
  if (WEAPONS[a.weapon] && isPistol(a.weapon) === pistol) {
    out = { weapon: a.weapon, ammo: a.ammo, reserve: a.reserve };
  } else {
    if (a.spare && isPistol(a.spare.weapon) === pistol) out = a.spare;
    a.spare = WEAPONS[a.weapon] ? { weapon: a.weapon, ammo: a.ammo, reserve: a.reserve } : null;
  }
  a.weapon = gun.weapon;
  a.ammo = gun.ammo;
  a.reserve = gun.reserve;
  a.knifeOut = false;
  a.reload = 0;
  a.cooldown = Math.max(a.cooldown || 0, 0.25); // tempo de pôr a arma na mão
  return out;
}

/** Tira a arma da vaga (principal ou pistola); a outra vai para a mão. */
function removeGun(a, pistol) {
  if (WEAPONS[a.weapon] && isPistol(a.weapon) === pistol) {
    const out = { weapon: a.weapon, ammo: a.ammo, reserve: a.reserve };
    const next = a.spare || gunOf(DEFAULT_WEAPON);
    a.weapon = next.weapon;
    a.ammo = next.ammo;
    a.reserve = next.reserve;
    a.spare = null;
    a.reload = 0;
    return out;
  }
  if (a.spare && isPistol(a.spare.weapon) === pistol) {
    const out = a.spare;
    a.spare = null;
    return out;
  }
  return null;
}

/** Botão TROCAR: com a faca, volta para a arma; senão troca principal ↔ pistola. */
function swapGun(a) {
  if (!a.alive) return false;
  if (a.knifeOut) {
    a.knifeOut = false;
  } else {
    if (!a.spare) return false;
    const hand = { weapon: a.weapon, ammo: a.ammo, reserve: a.reserve };
    a.weapon = a.spare.weapon;
    a.ammo = a.spare.ammo;
    a.reserve = a.spare.reserve;
    a.spare = hand;
  }
  a.reload = 0;
  a.cooldown = Math.max(a.cooldown || 0, 0.3);
  return true;
}

/** Botão FACA: puxa a faca (ou guarda e volta para a arma). */
function toggleKnife(a) {
  if (!a.alive) return false;
  a.knifeOut = !a.knifeOut;
  a.reload = 0;
  a.cooldown = Math.max(a.cooldown || 0, 0.2);
  return true;
}

/** Sem bala nenhuma (tambor e pente) na arma. */
const gunEmpty = (g) => !g || (g.ammo <= 0 && g.reserve <= 0);
