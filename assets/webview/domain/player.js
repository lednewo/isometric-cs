'use strict';
// Comandos do jogador e preparo de habilidades. Ordem de carga: index.html.

function applyPlayer(world, round, a, input, dt, rng) {
  if (typeof input.aim === 'number' && Number.isFinite(input.aim) && a.droneId == null && !a.sinkAim) {
    // Martelete: a mira sai invertida enquanto durar o abalo.
    a.angle = a.quakeUntil > round.elapsed ? input.aim + Math.PI : input.aim; // sem ajuda de mira
  }
  if (input.drop) dropBomb(round, a, true);
  // Pegar a arma do chão (botão PEGAR / tecla V): troca pela que tem na mão.
  const ghost = phased(round, a); // Passo Fantasma: só anda e olha
  if (input.pickup && !ghost && (round.phase === 'live' || round.phase === 'ended')) {
    const d = nearestDrop(round, a);
    if (d) pickupWeapon(round, a, d);
  }
  // Só de pistola: passar por cima de uma arma principal no chão já pega.
  if (!ghost && (round.phase === 'live' || round.phase === 'ended') && a.alive && !primaryOf(a)) {
    const d = round.drops.find((o) => !isPistol(o.weapon)
      && Math.hypot(o.x - a.x, o.y - a.y) <= CONFIG.autoPickupRange);
    if (d) pickupWeapon(round, a, d);
  }
  a.wantsAction = !!input.action && actionFor(world, round, a) !== null;
  if (input.reload) startReload(a);
  // TROCAR: principal ↔ pistola (com a faca na mão, volta para a arma).
  if (input.swap) swapGun(a);
  // FACA: puxa a faca (tocar de novo guarda).
  if (input.knife) toggleKnife(a);
  // Confuso (Ressaca, Fosso do Diabo): o movimento sai invertido.
  const flip = a.confusedUntil > round.elapsed ? -1 : 1;
  const mx = (input.move ? input.move.x : 0) * flip;
  const my = (input.move ? input.move.y : 0) * flip;
  // Tocar na habilidade só prepara (ou cancela); o próximo "tiro" a usa.
  // Habilidade que já está no ar (Relâmpago) ou ativa (Curto Circuito): o
  // toque age nela. Instantânea (ultimate da Faísca): usa na hora.
  // Sumidouro: mira no mapa inteiro (o Rebites fica parado até soltar ou cancelar).
  if (round.phase === 'live' && sinkholeControl(world, round, a, input, rng)) return;
  if (input.ability && round.phase === 'live' && recastAbility(world, round, a, input.ability)) {
    // já usou o toque
  } else if (input.ability && abilityInfo(KITS[a.kind] && KITS[a.kind][input.ability]).instant) {
    if (canUseAbility(round, a, input.ability)) useAbility(world, round, a, input.ability, rng);
  } else if (input.ability && a.equipped === input.ability
    && abilityInfo(KITS[a.kind] && KITS[a.kind][input.ability]).armed) {
    // Equipada no primeiro toque; o segundo toque no mesmo botão ativa.
    if (canUseAbility(round, a, input.ability)) useAbility(world, round, a, input.ability, rng);
    a.equipped = null;
  } else if (input.ability) toggleEquip(round, a, input.ability);
  if (a.equipped && !canUseAbility(round, a, a.equipped)) a.equipped = null;
  // Drone Libélula no ar: o Vex fica parado e o controle vai para o drone.
  const drone = droneOf(round, a);
  if (drone) {
    a.moving = false;
    a.wantsAction = false;
    const fire = !!input.fire && !a.fireLock;
    if (input.fire) a.fireLock = true;
    else a.fireLock = false;
    steerDrone(world, round, a, drone, input.move, input.aim, fire, dt);
    return;
  }
  const mag = Math.min(1, Math.hypot(mx, my));
  a.moving = !a.wantsAction && mag > 0.05 && !(a.rootedUntil > round.elapsed); // Sumidouro: preso
  a.walking = a.moving && !!input.walk;
  if (a.moving) {
    const walk = a.walking ? CONFIG.walkSpeed : 1;
    const k = (CONFIG.playerSpeed * speedMul(round, a) * walk * dt * mag) / Math.hypot(mx, my);
    moveAgent(world, a, mx * k, my * k);
  }
  if (!input.fire) a.fireLock = false;
  const held = a.detainedUntil > round.elapsed; // Pacificador: sem arma na mão
  if (held) {
    // paralisado: não atira nem usa habilidade
  } else if (input.fire && a.equipped && abilityInfo(KITS[a.kind] && KITS[a.kind][a.equipped]).armed) {
    // Equipada para ativar no botão (Buraco de Minhoca): o tiro não ativa nem atira.
  } else if (input.fire && a.equipped && !a.fireLock && round.phase === 'live') {
    // Atirar com a habilidade preparada: usa a habilidade (não gasta munição).
    // As de posicionar (Cortina Gélida) vão no ponto tocado/clicado.
    a.placeAt = input.point && Number.isFinite(input.point.x) ? { x: input.point.x, y: input.point.y } : null;
    useAbility(world, round, a, a.equipped, rng);
    a.placeAt = null;
    a.equipped = null;
    a.fireLock = true; // a arma só volta a atirar depois de soltar o gatilho
  } else if (input.fire && !a.wantsAction && !a.fireLock && !a.equipped && a.beam && a.voltUntil > round.elapsed) {
    fireBeam(world, round, a, dt); // Curto Circuito: raio contínuo enquanto segura
  } else if (input.fire && !a.wantsAction && !a.fireLock && !a.equipped) {
    // Semiautomática (Tempest): um tiro por aperto; solta o gatilho para o próximo.
    if (tryFire(world, round, a, rng, CONFIG.playerSpread) && !a.knifeOut && weaponOf(a).semi) a.fireLock = true;
  }
}

/** A habilidade do slot pode ser usada agora? */
function canUseAbility(round, a, slot) {
  if (!a.alive || round.phase !== 'live' || a.silencedUntil > round.elapsed || a.detainedUntil > round.elapsed) return false;
  if (phased(round, a)) return false;
  if (!KITS[a.kind] || !KITS[a.kind][slot]) return false;
  return slot === 'x' ? a.ult >= CONFIG.ultKills : a.ab[slot] > 0;
}

/** Prepara a habilidade (ou cancela, tocando de novo na mesma). */
function toggleEquip(round, a, slot) {
  if (a.equipped === slot) a.equipped = null;
  else if (canUseAbility(round, a, slot)) a.equipped = slot;
}
