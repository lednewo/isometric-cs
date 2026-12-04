'use strict';
// Números de dano (Estande de Treino). Ordem de carga: index.html.

// ── Números de dano (Estande de Treino) ───────────────────────────
// Danos seguidos no mesmo alvo somam num número só (como o tiro de escopeta).
const damageTexts = [];
let dmgVec = null;
function showDamage(ev) {
  const t = round.elapsed;
  let item = damageTexts.find((d) => d.targetId === ev.targetId && t - d.last < 0.45 && d.age < 0.6);
  if (!item) {
    if (damageTexts.length >= 24) damageTexts.shift().el.remove();
    const el = document.createElement('div');
    el.className = 'dmg';
    hud.dmg.append(el);
    item = { targetId: ev.targetId, total: 0, last: t, age: 0, el, x: 0, y: 0 };
    damageTexts.push(item);
  }
  item.total += ev.amount;
  item.last = t;
  item.age = 0;
  const a = round.agents[ev.targetId];
  if (a) { item.x = a.x; item.y = a.y; }
  item.el.textContent = String(Math.max(1, Math.round(item.total)));
  item.el.className = item.total >= 50 ? 'dmg big' : 'dmg';
}
