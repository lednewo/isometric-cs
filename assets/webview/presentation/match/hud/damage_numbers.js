'use strict';
// Números de dano e contagem do Pacificador, para o Flutter. Ordem de carga: index.html.

// ── Textos presos ao mundo ─────────────────────────────────────────
// Quem os desenha é o Flutter (lib/presentation/hud/content/hud_world_labels.dart).
// Como a câmera anda, só a cena sabe onde um ponto do mundo cai na tela:
// ela manda a posição já projetada, em fração da tela (0..1), a ~30 por
// segundo enquanto existir algum texto (`worldLabels`).
//
// Danos seguidos no mesmo alvo somam num número só (como o tiro de escopeta).
const damageTexts = [];
let dmgVec = null;
let labelSeq = 0;
let labelsSent = '[]';
let labelsAt = -Infinity;

function showDamage(ev) {
  const t = round.elapsed;
  let item = damageTexts.find((d) => d.targetId === ev.targetId && t - d.last < 0.45 && d.age < 0.6);
  if (!item) {
    if (damageTexts.length >= 24) damageTexts.shift();
    item = { id: 'd' + labelSeq++, targetId: ev.targetId, total: 0, last: t, age: 0, x: 0, y: 0 };
    damageTexts.push(item);
  }
  item.total += ev.amount;
  item.last = t;
  item.age = 0;
  const a = round.agents[ev.targetId];
  if (a) { item.x = a.x; item.y = a.y; }
}

/** Envelhece os danos e tira os que já sumiram. */
function updateDamageTexts(dt) {
  for (let i = damageTexts.length - 1; i >= 0; i--) {
    damageTexts[i].age += dt;
    if (damageTexts[i].age > 1.1) damageTexts.splice(i, 1);
  }
}

/** Ponto do mundo na tela, em fração (0..1) da largura e da altura. */
function worldToScreen(x, h, y) {
  if (!dmgVec) dmgVec = new THREE.Vector3();
  dmgVec.set(x, h, y).project(camera);
  return { x: round2(dmgVec.x * 0.5 + 0.5), y: round2(-dmgVec.y * 0.5 + 0.5) };
}

/** Os textos presos ao mundo agora: danos (sobem e somem) e contagens do Pacificador. */
function worldLabelsOf() {
  if (!round) return [];
  const out = [];
  for (const d of damageTexts) {
    const p = worldToScreen(d.x, 1.6 + d.age * 0.8, d.y);
    out.push({ id: d.id, kind: 'damage', x: p.x, y: p.y, text: String(Math.max(1, Math.round(d.total))),
      alpha: round2(Math.min(1, (1.1 - d.age) / 0.4)), big: d.total >= 50 });
  }
  // Contagem do Pacificador em cima dele (quem vê o objeto vê a contagem).
  for (const dv of round.devices) {
    if (dv.kind !== 'peacekeeper' || !visibleToMe(dv.x, dv.y, dv.team)) continue;
    const p = worldToScreen(dv.x, 1.8, dv.y);
    out.push({ id: 'p' + dv.id, kind: 'peace', x: p.x, y: p.y, text: String(Math.max(0, Math.ceil(dv.fireAt - round.elapsed))),
      alpha: 1, enemy: dv.team !== (round.playerSide || 'attack') });
  }
  return out;
}

/** Manda os textos (`worldLabels`) se mudaram: ~30 por segundo no máximo. */
function publishWorldLabels(now) {
  if (now - labelsAt < 33) return;
  labelsAt = now;
  const labels = worldLabelsOf();
  const json = JSON.stringify(labels);
  if (json === labelsSent) return;
  labelsSent = json;
  postMessage('worldLabels', { labels });
}

/** Round novo: os danos somem e o próximo envio sai mesmo se for igual. */
function resetWorldLabels() {
  damageTexts.length = 0;
  labelsSent = '';
  labelsAt = -Infinity;
}
