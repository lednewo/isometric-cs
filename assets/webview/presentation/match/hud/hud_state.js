'use strict';
// Retratos para o Flutter (`hudState`, `shopState`, `scoreState`). Ordem de carga: index.html.
//
// A interface vai para o Flutter (docs/plan/hud-no-flutter.md): o JS manda só
// dados, sem texto (o Flutter traduz pelo l10n). O retrato sai quando algo
// muda, no máximo a cada `HUD_STATE_INTERVAL` ms: nunca por quadro.

const HUD_STATE_INTERVAL = 66; // ~15 por segundo
let hudStateAt = -Infinity;

const round2 = (v) => Math.round(v * 100) / 100;

/** Objetivo do round (o Flutter monta o texto): `kind` + site(s). */
function hudObjective(player) {
  const bomb = round.bomb;
  const planted = bomb.state === 'planted';
  const site = bomb.site || round.plan;
  if (round.mode === 'training') return { kind: 'training' };
  if (round.playerSide === 'attack') {
    if (planted) return { kind: 'protect', site };
    if (bomb.state === 'dropped') return { kind: bomb.fresh ? 'bombPickup' : 'bombDropped' };
    if (player && player.hasBomb) return { kind: 'attack', site: round.plan };
    return { kind: 'attackSupport', site: round.plan };
  }
  if (planted) return { kind: 'defuse', site };
  return { kind: 'defense', sites: world.siteNames.slice() };
}

/** Estados do jogador (clone, paralisado, cego…), com segundos quando contam. */
function hudStatuses(player) {
  const out = [];
  if (!player || !player.alive || round.phase !== 'live') return out;
  const t = round.elapsed;
  if (player.clone) out.push({ kind: 'clone', seconds: Math.ceil(player.clone.until - t) });
  if (player.detainedUntil > t) out.push({ kind: 'detained', seconds: Math.ceil(player.detainedUntil - t) });
  if (player.chillDebt > 0) out.push({ kind: 'chilled' });
  if (player.blindUntil > t) out.push({ kind: 'blind' });
  if (player.confusedUntil > t) out.push({ kind: 'confused' });
  if (player.slowUntil > t) out.push({ kind: 'slow' });
  if (player.silencedUntil > t) out.push({ kind: 'silenced' });
  return out;
}

/** Vida, colete, arma e munição de um agente (o jogador ou o aliado assistido). */
function playerHud(a) {
  const w = weaponOf(a);
  return {
    alive: !!a.alive,
    agent: a.kind,
    hp: Math.max(0, Math.ceil(a.hp)),
    armor: Math.max(0, Math.ceil(a.armor)),
    // Com a faca na mão: `weapon` = 'knife' (sem munição).
    weapon: a.knifeOut ? 'knife' : a.weapon,
    weaponName: w.name,
    ammo: a.knifeOut ? 0 : a.ammo,
    reserve: a.knifeOut ? 0 : a.reserve,
    // A outra arma (guardada), para o botão TROCAR; null = só a pistola.
    spareWeapon: a.spare ? WEAPONS[a.spare.weapon].name : null,
    knife: !!a.knifeOut,
    reloading: a.reload > 0,
    hasBomb: !!a.hasBomb,
  };
}

/** O retrato do HUD agora (só dados; `null` sem round). */
function hudStateOf() {
  if (!round) return null;
  const bomb = round.bomb;
  const player = round.agents.find((a) => a.isPlayer) || null;
  const alive = !!player && player.alive;
  const live = round.phase === 'live';
  const planted = bomb.state === 'planted';
  const training = round.mode === 'training';

  let progress = null;
  if (player && bomb.state === 'carried' && bomb.plantProgress > 0 && bomb.carrierId === player.id) {
    progress = { kind: 'planting', value: round2(Math.min(1, bomb.plantProgress / CONFIG.plantTime)) };
  } else if (player && planted && bomb.defuseProgress > 0 && bomb.defuserId === player.id) {
    progress = { kind: 'defusing', value: round2(Math.min(1, bomb.defuseProgress / CONFIG.defuseTime)) };
  }

  let spectating = null;
  let viewed = null;
  if (player && !player.alive && round.phase !== 'ended') {
    const f = focusAgent();
    if (f && f.alive && f !== player) spectating = f.name;
    if (f && f.alive && f !== player && f.team === player.team) viewed = f;
  }

  const near = alive && live ? nearestDrop(round, player) : null;
  const stats = player ? matchStats[statKey(player)] : null;
  const action = player ? actionFor(world, round, player) : null;
  const t = round.elapsed;

  return {
    mode: training ? 'training' : 'match',
    phase: round.phase,
    playerSide: round.playerSide,
    // Bomba plantada: sem contagem (só o bipe diz quanto falta).
    timer: planted ? null : Math.max(0, Math.ceil(round.phase === 'freeze' ? round.freeze : round.time)),
    bombPlanted: planted,
    aliveAttack: aliveCount(round, 'attack'),
    aliveDefense: aliveCount(round, 'defense'),
    objective: hudObjective(player),
    player: player ? playerHud(player) : null,
    // Morto assistindo um aliado: a vida, a munição e as habilidades dele.
    viewed: viewed ? playerHud(viewed) : null,
    canSpectateNext: !!viewed && spectateList().length > 1,
    credits: stats ? stats.credits : 0,
    // Na fase de compra: quanto entrou no round anterior.
    creditsGain: stats && round.phase === 'freeze' && stats.shownGain > 0 ? stats.shownGain : 0,
    infiniteCredits: !!round.infiniteCredits,
    action: action || null,
    actionActive: !!action && !!input.action,
    progress,
    canDropBomb: alive && !!player.hasBomb && live,
    walking: !!input.walkToggle,
    abilities: abilityBarOf(viewed || player),
    pickupWeapon: near ? WEAPONS[near.weapon].name : null,
    canShop: (round.phase === 'freeze' || training) && alive,
    statuses: hudStatuses(player),
    equippedAbility: alive && player.equipped ? ABILITY_NAMES[KITS[player.kind][player.equipped]] : null,
    spectating,
    effects: {
      blind: alive ? round2(Math.max(0, Math.min(1, (player.blindUntil - t) / 0.6))) : 0,
      frost: alive && player.frostUntil > t,
      shock: alive && player.detainedUntil > t,
      voltage: alive && player.voltUntil > t ? round2((player.voltUntil - t) / VOLTAGE.time) : 0,
    },
  };
}

// Mensagens de estado para o Flutter: cada uma só sai quando muda.
const STATE_MESSAGES = [
  ['hudState', () => hudStateOf()],
  ['shopState', () => shopStateOf()],
  ['scoreState', () => scoreStateOf()],
];
const stateSent = {};

/** Manda os retratos ao Flutter que mudaram, se já passou o intervalo. */
function publishHudState(now) {
  if (now - hudStateAt < HUD_STATE_INTERVAL || !round) return;
  hudStateAt = now;
  for (const [type, build] of STATE_MESSAGES) {
    const state = build();
    const json = JSON.stringify(state);
    if (json === stateSent[type]) continue;
    stateSent[type] = json;
    postMessage(type, { state });
  }
}

/** Página/round novo: os próximos retratos saem mesmo se forem iguais. */
function resetHudState() {
  for (const k of Object.keys(stateSent)) delete stateSent[k];
  hudStateAt = -Infinity;
  resetMinimap();
}
