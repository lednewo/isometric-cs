// Drone batedor guardado para o próximo agente SUPORTE (saiu da Aurora).
//
// Ainda não é carregado pelo jogo (não está no index.html). Para usar num
// agente novo dentro do agent_models.js:
//
//   const drone = SupportDrone.build(AgentModels.parts, THREE, body, colors);
//   // no animate(dt, speed, alive) do agente:
//   SupportDrone.animate(drone, t);
//
// `body` é o grupo do corpo (já na escala UNIT); `colors` precisa de
// `gear`, `teal` e `accent` (toon/glow do agent_models.js). O drone fica
// escondido (visible = false): o jogo mostra quando a habilidade for usada.
'use strict';

var SupportDrone = Object.freeze({
  /** Monta o drone acima do ombro do agente e devolve o grupo dele. */
  build(parts, THREE, body, colors) {
    const { box, chamferBox, solid, decal, pivot, ghost } = parts;
    const drone = pivot(body, 28, 70, -4);
    drone.visible = false;
    solid(chamferBox(12, 7, 12), colors.gear, 0, 0, 0, [12, 7, 12], drone);
    decal(box(7, 2.5, 1), colors.teal, 0, 0, 6.2, drone);
    decal(box(3, 3, 3), colors.accent, 0, -5, 0, drone);
    // Quatro hélices translúcidas.
    const wings = [];
    [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([sx, sz]) => {
      const w = pivot(drone, sx * 5.5, 2, sz * 2.5);
      const blade = new THREE.Mesh(box(24, 0.6, 6), ghost(0x9ff7f1, 0.4));
      blade.position.x = sx * 12;
      blade.rotation.y = sz * 0.25 * sx;
      w.add(blade);
      w.userData.side = sx;
      w.userData.up = sz;
      wings.push(w);
    });
    // Cone de varredura embaixo.
    const scan = pivot(drone, 0, -3, 2);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(12, 34, 12, 1, true), ghost(0x3fd0c9, 0.14));
    cone.position.y = -17;
    scan.add(cone);
    scan.rotation.x = 0.55;
    drone.userData.wings = wings;
    drone.userData.scan = scan;
    return drone;
  },

  /** Flutua, bate as hélices e varre o chão (só quando visível). */
  animate(drone, t) {
    if (!drone.visible) return;
    drone.position.y = 70 + Math.sin(t * 2.4) * 2.5;
    drone.userData.wings.forEach((w) => {
      w.rotation.z = w.userData.side * (0.35 * Math.sin(t * 60 + (w.userData.up > 0 ? 0 : Math.PI)));
    });
    drone.userData.scan.rotation.z = Math.sin(t * 1.6) * 0.6;
  },
});
