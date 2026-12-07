'use strict';
// Controles da cena: joysticks, teclado/mouse e os painéis que ainda estão no JS. Ordem de carga: index.html.

// ── Controles (tudo no JS: o caminho quente nunca cruza a ponte) ────
const STICK_RADIUS = 55;

function bindInput() {
  container.addEventListener('pointerdown', onPointerDown);
  container.addEventListener('pointermove', onPointerMove);
  container.addEventListener('pointerup', onPointerUp);
  container.addEventListener('pointercancel', onPointerUp);
  container.addEventListener('contextmenu', (e) => e.preventDefault());

  // Botões, barra de habilidades, loja e placar são do Flutter (comandos
  // `input` e `buy`); aqui ficam os joysticks e o teclado.

  window.addEventListener('keydown', (e) => {
    unlockAudio();
    input.keys.add(e.code);
    if (e.code === 'KeyR') input.reload = true;
    if (e.code === 'KeyG') input.drop = true;
    if (e.code === 'KeyV') input.pickup = true;
    // 1/2: troca principal ↔ pistola; 3: faca.
    if ((e.code === 'Digit1' || e.code === 'Digit2') && !e.repeat) input.swap = true;
    if (e.code === 'Digit3' && !e.repeat) input.knife = true;
    const slot = { KeyQ: 'q', KeyE: 'e', KeyC: 'c', KeyX: 'x' }[e.code];
    if (slot && !e.repeat) input.ability = slot;
    if (e.code === 'Tab') { e.preventDefault(); setScoreboard(true); }
    if (e.code === 'KeyB' && !e.repeat) setShop('toggle'); // loja e placar: no Flutter
  });
  window.addEventListener('keyup', (e) => {
    input.keys.delete(e.code);
    if (e.code === 'Tab') setScoreboard(false);
  });
  window.addEventListener('blur', clearInput);
}

/** Ponto do chão (mundo) sob uma posição da tela, ou null. */
function screenToGround(clientX, clientY) {
  const rect = container.getBoundingClientRect();
  const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const hit = new THREE.Vector3();
  return raycaster.ray.intersectPlane(groundPlane, hit) ? { x: hit.x, y: hit.z } : null;
}

function onPointerDown(e) {
  e.preventDefault();
  unlockAudio();
  if (e.pointerType === 'mouse') {
    input.mouse = { x: e.clientX, y: e.clientY, down: e.button === 0 };
    return;
  }
  container.setPointerCapture(e.pointerId);
  const rect = container.getBoundingClientRect();
  // Habilidade de posicionar preparada (Cortina Gélida): o toque escolhe o
  // ponto do mapa, em vez de abrir um joystick.
  const me = round && round.agents.find((a) => a.isPlayer);
  if (me && me.equipped && abilityInfo(KITS[me.kind] && KITS[me.kind][me.equipped]).place) {
    const pt = screenToGround(e.clientX, e.clientY);
    if (pt) { input.tapPoint = pt; return; }
  }
  const role = e.clientX - rect.left < rect.width / 2 ? 'move' : 'aim';
  for (const p of input.pointers.values()) if (p.role === role) return; // um dedo por stick
  const p = { role, ox: e.clientX, oy: e.clientY, vx: 0, vy: 0, left: rect.left, top: rect.top };
  input.pointers.set(e.pointerId, p);
  const el = role === 'move' ? hud.stickMove : hud.stickAim;
  el.style.left = e.clientX - rect.left + 'px';
  el.style.top = e.clientY - rect.top + 'px';
  el.style.display = 'block';
  el.firstChild.style.transform = '';
}

function onPointerMove(e) {
  if (e.pointerType === 'mouse') {
    if (input.mouse) { input.mouse.x = e.clientX; input.mouse.y = e.clientY; } else input.mouse = { x: e.clientX, y: e.clientY, down: false };
    return;
  }
  const p = input.pointers.get(e.pointerId);
  if (!p) {
    // Dedo que já estava na tela quando o round virou (o clearInput do
    // startRound o soltou): volta a valer como um toque novo, de onde está.
    // Sem isso o jogador ficava parado até tirar o dedo e tocar de novo.
    if (round && !paused && e.buttons !== 0) onPointerDown(e);
    return;
  }
  let dx = e.clientX - p.ox;
  let dy = e.clientY - p.oy;
  const d = Math.hypot(dx, dy);
  if (d > STICK_RADIUS) { dx *= STICK_RADIUS / d; dy *= STICK_RADIUS / d; }
  p.vx = dx / STICK_RADIUS;
  p.vy = dy / STICK_RADIUS;
  const el = p.role === 'move' ? hud.stickMove : hud.stickAim;
  el.firstChild.style.transform = `translate(${dx}px, ${dy}px)`;
}

function onPointerUp(e) {
  if (e.pointerType === 'mouse') {
    if (input.mouse) input.mouse.down = false;
    return;
  }
  const p = input.pointers.get(e.pointerId);
  if (!p) return;
  input.pointers.delete(e.pointerId);
  (p.role === 'move' ? hud.stickMove : hud.stickAim).style.display = 'none';
}

function clearInput() {
  input.pointers.clear();
  input.keys.clear();
  input.action = false;
  input.reload = false;
  input.drop = false;
  input.pickup = false;
  input.swap = false;
  input.knife = false;
  input.ability = null;
  input.tapPoint = null;
  if (input.mouse) input.mouse.down = false;
  if (hud.stickMove) { hud.stickMove.style.display = 'none'; hud.stickAim.style.display = 'none'; }
}

function readInput() {
  let sx = 0;
  let sy = 0;
  let aim = null;
  let fire = false;
  let point = null; // ponto do chão sob o mouse ou o toque (habilidades de posicionar)
  for (const p of input.pointers.values()) {
    if (p.role === 'move') { sx = p.vx; sy = p.vy; }
    if (p.role === 'aim' && Math.hypot(p.vx, p.vy) > 0.2) {
      const v = screenToWorldVector(p.vx, p.vy, cameraYaw());
      aim = Math.atan2(v.y, v.x);
      fire = Math.hypot(p.vx, p.vy) > 0.55;
    }
  }
  const k = input.keys;
  if (k.has('KeyW') || k.has('ArrowUp')) sy -= 1;
  if (k.has('KeyS') || k.has('ArrowDown')) sy += 1;
  if (k.has('KeyA') || k.has('ArrowLeft')) sx -= 1;
  if (k.has('KeyD') || k.has('ArrowRight')) sx += 1;
  const player = round && round.agents.find((a) => a.isPlayer);
  if (input.mouse && player) {
    const rect = container.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((input.mouse.x - rect.left) / rect.width) * 2 - 1,
      -((input.mouse.y - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(ndc, camera);
    const hit = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(groundPlane, hit)) {
      // Drone Libélula no ar: a mira sai do drone (não do Vex parado), senão
      // o drone olha para o lado errado e gira quando a câmera anda.
      const from = droneOf(round, player) || player;
      aim = Math.atan2(hit.z - from.y, hit.x - from.x);
      point = { x: hit.x, y: hit.z };
    }
    if (input.mouse.down) fire = true;
  }
  // Toque na tela com habilidade de posicionar preparada: usa ali.
  if (input.tapPoint) { point = input.tapPoint; fire = true; }
  const move = screenToWorldVector(sx, sy, cameraYaw());
  const mag = Math.hypot(move.x, move.y);
  if (mag > 1) { move.x /= mag; move.y /= mag; }
  // Teclado: Q/E/C/X habilidades; F planta/desarma.
  // Andar devagar e sem som: segurar Shift, ou o botão ANDAR ligado.
  const walk = input.walkToggle || k.has('ShiftLeft') || k.has('ShiftRight');
  return { move, aim, fire, walk, action: input.action || k.has('KeyF'), reload: input.reload, drop: input.drop, pickup: input.pickup, swap: input.swap, knife: input.knife, ability: input.ability, point };
}
