  // ── Rebites (Especialista, engenheiro civil) ─────────────────────
  // Capacete de obra amarelo estilizado (crista e aba), protetor auricular
  // vermelho sobre o capacete, óculos de EPI azulados, colete laranja com
  // faixas refletivas, cinto de ferramentas, braços fortes e botas de
  // trabalho robustas (a pisada do Martelete racha o chão).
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
    solid(chamferBox(33, 26, 22), C.shirt, 0, 13, 0, [33, 26, 22], torso);
    // Colete laranja com faixas refletivas.
    solid(chamferBox(34, 20, 23), C.vest, 0, 15, 0, [34, 20, 23], torso);
    decal(box(34.6, 2.2, 23.6), C.stripe, 0, 10, 0, torso);
    decal(box(34.6, 2.2, 23.6), C.stripe, 0, 17, 0, torso);
    decal(box(2.2, 12, 1), C.stripe, -9, 20, 11.8, torso);
    decal(box(2.2, 12, 1), C.stripe, 9, 20, 11.8, torso);
    // Bolso com caneta e trena na frente.
    solid(box(7, 6, 2), C.vest, -8, 22, 12, [7, 6, 2], torso);
    decal(box(1.2, 4, 1), C.gear, -6.5, 25.5, 12.6, torso);
    // Cinto de ferramentas: martelo e trena.
    solid(box(35, 5, 24), C.belt, 0, 2, 0, [35, 5, 24], torso);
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
      const a = pivot(torso, side * 19.5, 22, 0);
      a.rotation.z = -side * 0.1;
      // Braço forte: manga arregaçada, bíceps e antebraço grossos, luva.
      solid(chamferBox(12, 8, 12), C.shirt, 0, -3.5, 0, [12, 8, 12], a);
      solid(chamferBox(12.5, 9, 12.5, 0.25), C.skin, 0, -11, 0, [12.5, 9, 12.5], a);
      solid(chamferBox(11.5, 9, 11.5, 0.25), C.skin, 0, -19, 0.3, [11.5, 9, 11.5], a);
      decal(box(12, 1.6, 12), C.orange, 0, -23.4, 0.3, a); // munhequeira
      solid(chamferBox(10.5, 7, 10.5), C.glove, 0, -26.5, 0.5, [10.5, 7, 10.5], a);
      return a;
    }
    const gunArm = sleeve(-1);
    const stock = pivot(gunArm, 0, 0, 0);
    pistol(stock, C);
    gunArm.rotation.x = -1.35;
    const freeArm = sleeve(1);

    // Cabeça: barba curta, óculos de EPI e o capacete com abafador.
    const head = pivot(torso, 0, 30, 0);
    solid(chamferBox(25, 24, 23), C.skin, 0, 12, 1, [25, 24, 23], head);
    solid(chamferBox(25.5, 8, 23.5), C.beard, 0, 3.5, 1.2, [25.5, 8, 23.5], head);
    decal(box(10, 2, 1), toon(0x8a5a3c), 0, 7.5, 12.9, head);
    // Óculos de EPI: lente única azulada com armação.
    solid(box(27, 7.5, 3), C.lensRim, 0, 15, 12, [27, 7.5, 3], head);
    decal(box(24, 5, 1.2), C.lens, 0, 15, 13.8, head);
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
    // Protetor auricular: arco por cima do capacete e as conchas vermelhas.
    const arc = new THREE.Mesh(new THREE.TorusGeometry(16, 1.4, 6, 18, Math.PI), C.band);
    arc.position.y = -6;
    helmet.add(arc);
    [-1, 1].forEach((k) => {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, 4.5, 12), C.muff);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(k * 14.5, 13, 0);
      head.add(cup);
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 1, 10), C.band);
      pad.rotation.z = Math.PI / 2;
      pad.position.set(k * 17, 13, 0);
      head.add(pad);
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

