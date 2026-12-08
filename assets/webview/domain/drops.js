'use strict';
// Armas no chão: soltar, pegar e a escolha dos bots. Ordem de carga: index.html.

// ── Armas no chão ───────────────────────────────────────────────────
// Quem morre deixa cair a arma que tinha na mão (a principal; se só tinha a
// pistola, a pistola), com o tambor e o pente exatamente como estavam.
// Qualquer um pega e troca: a arma que tinha cai no lugar.

/** Força de uma arma para os bots escolherem: dano de um disparo (× bagos). */
function weaponScore(id) {
  const w = WEAPONS[id];
  return w ? w.damage * (w.pellets || 1) : 0;
}

/** Põe uma arma (`{weapon, ammo, reserve}`) no chão. */
function placeDrop(round, gun, x, y, ownerId) {
  if (!gun || !WEAPONS[gun.weapon]) return null;
  const id = round.nextObjId++;
  const drop = {
    id, weapon: gun.weapon, ammo: gun.ammo, reserve: gun.reserve, x, y,
    // Cai virada para um lado qualquer (fixo por arma, sem sorteio).
    angle: (id * 2.399963) % (Math.PI * 2),
    ownerId,
  };
  round.drops.push(drop);
  round.events.push({ type: 'weaponDrop', dropId: id, weapon: gun.weapon, x, y });
  return drop;
}

/** Morte: cai a arma principal (ou a pistola, se não tinha principal). */
function dropWeapon(round, a, x, y) {
  const gun = removeGun(a, !primaryOf(a));
  return placeDrop(round, gun, x, y, a.id);
}

/** A arma no chão mais perto de `a`, dentro do alcance de pegar. */
function nearestDrop(round, a, range = CONFIG.weaponPickupRange) {
  let best = null;
  let bestD = range;
  for (const d of round.drops) {
    const dist = Math.hypot(d.x - a.x, d.y - a.y);
    if (dist <= bestD) { best = d; bestD = dist; }
  }
  return best;
}

/** Pega a arma do chão e deixa a sua no lugar (troca). */
function pickupWeapon(round, a, drop) {
  const i = round.drops.indexOf(drop);
  if (i < 0 || !a.alive || phased(round, a)) return false; // fora de fase: não pega nada
  round.drops.splice(i, 1);
  // Vai para a vaga do tipo dela; a que estava lá (se tinha) cai no lugar.
  const out = equipGun(a, drop);
  if (out) placeDrop(round, out, drop.x, drop.y, a.id);
  if (a.bot) { a.bot.dropGoal = null; a.bot.goalKey = null; }
  round.events.push({ type: 'pickup', id: a.id, weapon: a.weapon });
  return true;
}

/** Bot: a melhor arma no chão (mais dano que a dele) que vale ir buscar. */
function botDropGoal(round, a) {
  if (round.phase !== 'live' || a.hasBomb || phased(round, a)) return null;
  let best = null;
  for (const d of round.drops) {
    // Compara com a arma da mesma vaga (principal com principal…); vaga
    // livre ou arma sem bala: qualquer uma serve.
    const same = isPistol(d.weapon) ? sidearmOf(a) : primaryOf(a);
    const mine = same && !gunEmpty(same) ? weaponScore(same.weapon) : 0;
    if (weaponScore(d.weapon) <= mine) continue;
    if (Math.hypot(d.x - a.x, d.y - a.y) > CONFIG.botPickupRange) continue;
    // Um colega já vai buscar esta (e está mais perto): deixa para ele.
    const rival = round.agents.find((o) => o !== a && o.alive && o.bot && o.bot.dropGoal === d.id
      && Math.hypot(d.x - o.x, d.y - o.y) <= Math.hypot(d.x - a.x, d.y - a.y));
    if (rival) continue;
    if (!best || weaponScore(d.weapon) > weaponScore(best.weapon)
      || (weaponScore(d.weapon) === weaponScore(best.weapon)
        && Math.hypot(d.x - a.x, d.y - a.y) < Math.hypot(best.x - a.x, best.y - a.y))) best = d;
  }
  return best;
}
