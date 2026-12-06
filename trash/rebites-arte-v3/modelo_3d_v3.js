  // ── Rebites (Especialista, engenheira civil) ────────────────────
  // Capacete de obra amarelo (crista e aba) com os óculos de EPI levantados,
  // cabelo longo e cacheado descendo pelas costas, regata ajustada e colete
  // laranja aberto com faixas refletivas, cinto de ferramentas, brincos de
  // argola e botas de trabalho robustas (a pisada do Martelete racha o chão).
  function rebites() {
    const C = {
      shirt: toon(0x3d5a73), vest: toon(0xf26a21), stripe: glow(0xe8f0f4), pants: toon(0x5b5040), pants2: toon(0x463e32),
      skin: toon(0xc68b62), beard: toon(0x4a2f1f), helmet: toon(0xf2b233), helmet2: toon(0xd4952a), muff: toon(0xd63a2a),
      band: toon(0x2a2d33), lens: ghost(0x7fd8f0, 0.55), lensRim: toon(0x2a2d33), hammer: toon(0xf2b233), steel: toon(0x8792a0),
      dsteel: toon(0x4a525e), gear: toon(0x1e2229), orange: toon(0xf26a21), belt: toon(0x4a3426), pack: toon(0xc0392b),
      glove: toon(0x7a5a3a),
    };
    const root = new THREE.Group();
    const body = new THREE.Group();
    body.scale.setScalar(UNIT);
    root.add(body);

    // Pernas com joelheira e botas de trabalho robustas (couro, biqueira e solado grosso).
    const boot = toon(0x6b4a2e);
    const bootD = toon(0x3a2716);
    const sole = toon(0x24272c);
    const legs = [-1, 1].map((side) => {
      const leg = pivot(body, side * 8.5, 30, 0);
      solid(chamferBox(12, 18, 13), C.pants, 0, -9, 0, [12, 18, 13], leg);
      solid(chamferBox(10, 6, 4), C.dsteel, 0, -10, 6.6, [10, 6, 4], leg);
      solid(chamferBox(14, 10, 14, 0.12), boot, 0, -22, 0.5, [14, 10, 14], leg); // cano
      decal(box(14.6, 2.2, 14.6), bootD, 0, -17.5, 0.5, leg); // dobra acolchoada
      solid(chamferBox(15, 6, 21, 0.2), boot, 0, -27, 3.5, [15, 6, 21], leg); // pé com biqueira
      solid(box(16.5, 2.6, 22.5), sole, 0, -30.4, 3.5, [16.5, 2.6, 22.5], leg); // solado grosso
      [0, 1, 2].forEach((k) => decal(box(6, 0.8, 1), toon(0xe8d7b0), 0, -19 - k * 2.4, 7.6, leg)); // cadarço
      return leg;
    });

    const torso = pivot(body, 0, 30, 0);
    // Regata ajustada (cintura fina, ombros estreitos) e colete laranja aberto.
    solid(chamferBox(24, 9, 18), C.shirt, 0, 4.5, 0, [24, 9, 18], torso);
    solid(chamferBox(28, 17, 20, 0.2), C.shirt, 0, 17, 0, [28, 17, 20], torso);
    [-1, 1].forEach((k) => {
      solid(chamferBox(8, 22, 21), C.vest, k * 11, 14, 0, [8, 22, 21], torso);
      decal(box(8.6, 2, 21.6), C.stripe, k * 11, 9, 0, torso);
      decal(box(8.6, 2, 21.6), C.stripe, k * 11, 15, 0, torso);
      decal(box(2, 10, 1), C.stripe, k * 10, 21, 10.8, torso);
    });
    decal(box(3, 4, 1), toon(0xf4f4f0), 11, 19, 10.9, torso); // crachá
    // Cinto de ferramentas: martelo e trena.
    solid(box(30, 5, 22), C.belt, 0, 1, 0, [30, 5, 22], torso);
    solid(box(6, 7, 4), C.belt, -12, -1, 11, [6, 7, 4], torso);
    solid(box(1.6, 10, 1.6), C.gear, -12, -3, 13.5, [1.6, 10, 1.6], torso);
    solid(box(6, 2.4, 2.4), C.steel, -12, 2, 13.5, [6, 2.4, 2.4], torso);
    const tape = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 3, 10), C.helmet);
    tape.rotation.z = Math.PI / 2;
    tape.position.set(13, 0, 10);
    torso.add(tape);
    const pack = solid(box(20, 20, 6), C.pack, 0, 15, -14.5, [20, 20, 6], torso);
    pack.visible = false;

    function sleeve(side) {
      const a = pivot(torso, side * 17.5, 22, 0);
      a.rotation.z = -side * 0.1;
      // Braço definido (regata): ombro, braço e antebraço de pele, munhequeira e luva.
      solid(chamferBox(10, 8, 10, 0.25), C.skin, 0, -3.5, 0, [10, 8, 10], a);
      solid(chamferBox(9.5, 9, 9.5, 0.25), C.skin, 0, -11, 0, [9.5, 9.5, 9.5], a);
      solid(chamferBox(9, 9, 9, 0.25), C.skin, 0, -19, 0.3, [9, 9, 9], a);
      decal(box(9.6, 1.6, 9.6), C.orange, 0, -23.4, 0.3, a); // munhequeira
      solid(chamferBox(8.5, 7, 8.5), C.glove, 0, -26.5, 0.5, [8.5, 7, 8.5], a);
      return a;
    }
    const gunArm = sleeve(-1);
    const stock = pivot(gunArm, 0, 0, 0);
    pistol(stock, C);
    gunArm.rotation.x = -1.35;
    const freeArm = sleeve(1);

    // Cabeça: rosto, lábios, óculos de EPI levantados e cabelo longo cacheado.
    const head = pivot(torso, 0, 30, 0);
    solid(chamferBox(22, 23, 21, 0.25), C.skin, 0, 12, 1, [22, 23, 21], head);
    decal(box(7, 1.8, 1), toon(0xb4524a), 0, 5.5, 11.8, head); // lábios
    [-1, 1].forEach((k) => decal(box(4, 2.6, 1), toon(0x2a1a10), k * 5, 13, 11.8, head)); // olhos
    // Cabelo: volume atrás da cabeça descendo até o meio das costas, em cachos.
    const hairMat = toon(0x3b2316);
    const hairL = toon(0x5a3420);
    const curlGeo = new THREE.SphereGeometry(1, 8, 6);
    const curl = (x, y, z, r, m = hairMat) => {
      const c = new THREE.Mesh(curlGeo, m);
      c.position.set(x, y, z);
      c.scale.setScalar(r);
      head.add(c);
    };
    for (let row = 0; row < 6; row++) {
      for (let k = -2; k <= 2; k++) {
        const y = 20 - row * 6.2;
        const spread = 9 + row * 1.6;
        curl(k * spread * 0.55, y, -10.5 - row * 0.6, 5.2 - row * 0.25, (row + k) % 2 ? hairMat : hairL);
      }
    }
    [-1, 1].forEach((k) => {
      for (let row = 0; row < 5; row++) curl(k * (12 + row * 0.6), 18 - row * 6, -2 + row * 0.8, 4.6 - row * 0.3, row % 2 ? hairL : hairMat);
    });
    // Óculos de EPI levantados na frente do capacete.
    solid(box(22, 5, 3), C.lensRim, 0, 25.5, 11.5, [22, 5, 3], head);
    decal(box(19, 3.2, 1.2), C.lens, 0, 25.5, 13.2, head);
    // Capacete: casco arredondado, crista no meio e aba larga.
    const helmet = pivot(head, 0, 20, 0);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(16.5, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), C.helmet);
    dome.scale.set(1, 0.85, 1.08);
    helmet.add(dome);
    solid(box(4.5, 4, 33), C.helmet2, 0, 12.5, 0, [4.5, 4, 33], helmet);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(20, 20, 2, 22), C.helmet);
    brim.scale.set(1, 1, 1.1);
    brim.position.set(0, 0.6, 2);
    helmet.add(brim);
    decal(box(9, 4, 1), C.orange, 0, 6, 17.6, helmet); // emblema
    // Brincos de argola.
    [-1, 1].forEach((k) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.5, 5, 12), toon(0xe8c15a));
      ring.position.set(k * 11.6, 6, 1);
      ring.rotation.y = Math.PI / 2;
      head.add(ring);
    });

    let phase = 0;
    let t = 0;
    function animate(dt, speed, alive) {
      if (!alive) return;
      t += dt;
      const walking = speed > 0.3;
      phase += walking ? speed * dt * 4 : 0;
      const s = walking ? Math.sin(phase) : 0;
      legs[0].rotation.x = 0.45 * s;
      legs[1].rotation.x = -0.45 * s;
      torso.position.y = 30 + (walking ? 1.4 * Math.abs(s) : 0.4 * Math.sin(t * 2));
      gunArm.rotation.x = -1.35 + 0.06 * s;
      freeArm.rotation.x = 0.4 * s;
      head.rotation.z = 0.02 * Math.sin(t * 1.2);
    }
    root.userData = { kind: 'rebites', pack, legs, animate };
    rigWeapon(root, { gunArm, freeArm, stock, gripY: -29 });
    animate(0, 0, true);
    return root;
  }

