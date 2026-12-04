'use strict';
// Arsenal da loja: armas e coletes. Ordem de carga: index.html.

// ── Arsenal (loja) ─────────────────────────────────────────────────
// Números da página do arsenal; o balanceamento fino vem depois.
// interval = 1 / cadência; pellets > 1 = escopeta (dano por bago).
const WEAPONS = Object.freeze({
  // Valores da planilha "Balanceamento das armas" (cadência → interval = 1/tiros
  // por segundo; desvio em graus → spread em radianos). O id fica; o nome muda.
  sparrow: { name: 'Sparrow', cat: 'pistol', price: 0, damage: 16, interval: 0.1481, range: 8, mag: 8, reserve: 16, reload: 1.5, spread: 0.06, moveSpread: 1, sound: 12, tier: 0 },
  wasp: { name: 'Hawk', cat: 'pistol', price: 450, damage: 22.4, interval: 0.1481, range: 13, mag: 10, reserve: 20, reload: 1.5, spread: 0.03, moveSpread: 1, sound: 12, tier: 1 },
  deadeye: { name: 'Deadeye', cat: 'pistol', price: 800, damage: 40, interval: 0.25, range: 60, mag: 8, reserve: 8, reload: 2, spread: 0.0349, moveSpread: 1, sound: 15, tier: 2 },
  rattler: { name: 'Sunrise', cat: 'smg', price: 950, damage: 20, interval: 0.0625, range: 9, mag: 18, reserve: 36, reload: 2, spread: 0.0349, moveSpread: 1, sound: 13, tier: 3 },
  hurricane: { name: 'Orchid', cat: 'smg', price: 1600, damage: 18.4, interval: 0.075, range: 15, mag: 25, reserve: 50, reload: 2.2, spread: 0.0314, moveSpread: 1, sound: 14, tier: 4 },
  warden: { name: 'Hálux', cat: 'rifle', price: 2900, damage: 30.4, interval: 0.0909, range: 20, mag: 30, reserve: 60, reload: 2.2, spread: 0.0314, moveSpread: 1, sound: 16, tier: 5 },
  tempest: { name: 'Tempest', cat: 'rifle', price: 2900, damage: 32, interval: 0.1026, range: 25, mag: 25, reserve: 50, reload: 2.4, spread: 0.0436, moveSpread: 1, sound: 16, tier: 6 },
  mule: { name: 'Scorpion', cat: 'shotgun', price: 900, damage: 13.6, pellets: 12, interval: 0.9091, range: 5, mag: 5, reserve: 10, reload: 2.5, spread: 0.1745, moveSpread: 1, sound: 15, tier: 2 },
  thunder: { name: 'Thunder', cat: 'shotgun', price: 1850, damage: 13.6, pellets: 10, interval: 0.2857, range: 6, mag: 5, reserve: 10, reload: 2.5, spread: 0.1396, moveSpread: 1, sound: 15, tier: 4 },
  falcon: { name: 'Falcon', cat: 'sniper', price: 1100, damage: 80.8, interval: 0.6667, range: 30, mag: 1, reserve: 10, reload: 2.5, spread: 0.0262, moveSpread: 1, sound: 20, tier: 3 },
  leviathan: { name: 'Leviathan', cat: 'sniper', price: 4700, damage: 150, interval: 1.6667, range: 60, mag: 1, reserve: 5, reload: 3, spread: 0.0051, moveSpread: 1, sound: 24, tier: 6 },
});
// Coletes: absorvem o dano antes da vida.
const ARMORS = Object.freeze({
  lightarmor: { price: 500, value: 50 },
  heavyarmor: { price: 1000, value: 100 },
});
const DEFAULT_WEAPON = 'sparrow';
const weaponOf = (a) => WEAPONS[a.weapon] || WEAPONS[DEFAULT_WEAPON];
