'use strict';
// Névoa de guerra e ondas de som no chão. Ordem de carga: index.html.

function buildFog() {
  const canvas = document.createElement('canvas');
  canvas.width = world.width * FOG_PX;
  canvas.height = world.height * FOG_PX;
  const texture = new THREE.CanvasTexture(canvas);
  // Reenviada todo frame: sem mipmaps, para o upload ficar barato.
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(world.width, world.height),
    new THREE.ShaderMaterial({
      uniforms: {
        uMask: { value: texture },
        uTexel: { value: new THREE.Vector2(1 / canvas.width, 1 / canvas.height) },
        uColor: { value: new THREE.Color(0.02, 0.035, 0.06) },
        uAlpha: { value: FOG_ALPHA },
      },
      vertexShader: FOG_VERT,
      fragmentShader: FOG_FRAG,
      transparent: true,
      depthWrite: false,
    }),
  );
  mesh.rotation.x = -Math.PI / 2;
  // Logo acima do chão: escurece o piso; paredes e caixas ficam por cima.
  mesh.position.set(world.width / 2, 0.03, world.height / 2);
  mesh.visible = false;
  scene.add(mesh);
  fog = { canvas, ctx: canvas.getContext('2d'), texture, mesh };
}

/**
 * Pinta na máscara a área `pts` (com a origem, se `fromOrigin`), clara no
 * centro e apagando em gradiente até `range`: o fim do alcance não é um corte seco.
 */
function fillShape(ctx, x, y, pts, fromOrigin, range, solid) {
  if (pts.length < 2) return;
  const cx = x * FOG_PX;
  const cy = y * FOG_PX;
  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, range * FOG_PX);
  grad.addColorStop(0, '#fff');
  grad.addColorStop(solid, '#fff');
  grad.addColorStop(1, '#000');
  ctx.fillStyle = grad;
  ctx.beginPath();
  if (fromOrigin) ctx.moveTo(cx, cy);
  else ctx.moveTo(pts[0].x * FOG_PX, pts[0].y * FOG_PX);
  for (const p of pts) ctx.lineTo(p.x * FOG_PX, p.y * FOG_PX);
  ctx.closePath();
  ctx.fill();
}

/** Redesenha a máscara da névoa: o cone e o círculo de cada aliado vivo (união = máximo). */
function updateFog(team) {
  const viewers = round ? round.agents.filter((a) => a.alive && a.team === team) : [];
  // Sem ninguém da equipe vivo (espectador do fim do round): sem névoa.
  fog.mesh.visible = viewers.length > 0;
  if (!fog.mesh.visible) return;
  const { ctx, canvas } = fog;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = 'lighten';
  for (const a of viewers) {
    let v = visionCache.get(a.id);
    if (!v || Math.abs(v.x - a.x) > 0.01 || Math.abs(v.y - a.y) > 0.01 || Math.abs(angleDiff(v.angle, a.angle)) > 0.004) {
      v = {
        x: a.x, y: a.y, angle: a.angle,
        cone: visionShape(world, a.x, a.y, a.angle, fovOf(a), CONFIG.viewRange, a.isPlayer ? 0.025 : 0.05),
        near: visionShape(world, a.x, a.y, 0, Math.PI, CONFIG.nearSense, 0.12),
      };
      visionCache.set(a.id, v);
    }
    fillShape(ctx, v.x, v.y, v.cone, true, CONFIG.viewRange, 0.7);
    fillShape(ctx, v.x, v.y, v.near, false, CONFIG.nearSense, 0.55);
  }
  // Drone Libélula: o time vê o que ele vê.
  for (const v of droneVisionShapes(team)) {
    if (v.cone) fillShape(ctx, v.x, v.y, v.cone, true, VEX.droneSight, 0.7);
    fillShape(ctx, v.x, v.y, v.near, false, CONFIG.nearSense, 0.55);
  }
  ctx.globalCompositeOperation = 'source-over';
  // Dentro do Buraco de Minhoca: só se vê o corredor.
  tunnelFogClip(ctx, team);
  fog.texture.needsUpdate = true;
}

/** Onda no chão onde um inimigo fora da visão atirou ou pisou (vista através da parede). */
function spawnSoundPing(x, y, kind) {
  let ping = soundPings.find((p) => p.userData.life <= 0);
  if (!ping) {
    if (soundPings.length >= 30) return;
    ping = new THREE.Mesh(
      new THREE.RingGeometry(0.78, 1, 28).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthTest: false, depthWrite: false }),
    );
    ping.renderOrder = 10;
    scene.add(ping);
    soundPings.push(ping);
  }
  const shot = kind === 'shot';
  ping.position.set(x, 0.05, y);
  ping.material.color.setHex(shot ? 0xff4a3a : 0xffe2b0);
  ping.userData.life = ping.userData.max = shot ? 0.8 : 0.6;
  ping.userData.size = shot ? 1.4 : 0.8;
  ping.userData.alpha = shot ? 0.9 : 0.55;
  ping.visible = true;
}
