'use strict';
// Áudio (Web Audio): sons embutidos e sintetizados. Ordem de carga: index.html.

// ── Áudio (Web Audio) ──────────────────────────────────────────────
// Os sons vêm de sounds.js (global GameSounds, data URL). O contexto só
// toca depois de um gesto do usuário (regra de autoplay do iOS/Android),
// por isso `unlockAudio` roda no primeiro toque/tecla. Sem Web Audio ou
// sem sounds.js, o jogo segue mudo.
const AUDIO = Object.freeze({
  maxVoices: 24,
  shotVolume: 0.5,
  ownShotVolume: 0.42,
  muffleHz: 900,
  // Passos: inimigo bem audível, aliado discreto, o próprio bem baixinho.
  // O volume cresce com a proximidade (curva `stepFalloff`, até stepHearRange).
  stepVolume: 0.6,
  allyStepVolume: 0.26,
  ownStepVolume: 0.16,
  stepFalloff: 1.2,
  stepVariants: 4,
  rainVolume: 0.045,
  // Bipe da bomba plantada: ouvido longe, abafado atrás de parede, e o
  // tom sobe um pouco (`beepPitchRise`) conforme o tempo acaba.
  beepVolume: 0.3,
  beepRange: 40,
  beepFalloff: 0.9,
  beepPitchRise: 0.15,
});

// Som do passo por piso: concreto/asfalto secos, chapa metálica, terra com cascalho.
const STEP_SURFACE = Object.freeze({
  '.': 'concrete', ',': 'concrete', A: 'concrete', T: 'concrete', C: 'concrete',
  '=': 'metal', B: 'metal', '~': 'dirt', g: 'dirt', k: 'wood', s: 'water',
});

/**
 * Sintetiza um passo (mono, picos em ±0,9): duas batidas curtas
 * (calcanhar e ponta), ruído filtrado com decaimento rápido e um baque
 * grave. `kind`: concrete | metal | dirt | wood | water; `seed` gera variações.
 */
function synthStep(kind, sampleRate, seed) {
  let st = (seed * 2654435761) >>> 0 || 1;
  const rnd = () => { st = (st * 1664525 + 1013904223) >>> 0; return st / 4294967296; };
  if (kind === 'water') return synthWaterStep(sampleRate, rnd);
  const len = Math.floor(sampleRate * (kind === 'metal' ? 0.3 : kind === 'dirt' ? 0.2 : 0.16));
  const out = new Float32Array(len);
  const hits = [[0, 1], [0.026 + rnd() * 0.014, 0.55 + rnd() * 0.25]];
  const cutoff = kind === 'metal' ? 2600 : kind === 'dirt' ? 3200 : 1500 + rnd() * 400;
  const a = 1 - Math.exp((-2 * Math.PI * cutoff) / sampleRate);
  const aLow = 1 - Math.exp((-2 * Math.PI * 260) / sampleRate);
  // Terra: grãos de cascalho espalhados nos primeiros ~120 ms.
  const grains = [];
  if (kind === 'dirt') for (let i = 0; i < 46; i++) grains.push([Math.pow(rnd(), 1.7) * 0.12, 0.3 + rnd() * 0.7]);
  // Metal ressoa; tábua dá um "toc" oco e curto.
  const partials = kind === 'metal'
    ? [[430, 0.32], [1130, 0.22], [1870, 0.15], [2960, 0.09]].map(([f, g]) => [f * (0.96 + rnd() * 0.08), g, 0.08 + rnd() * 0.06])
    : kind === 'wood'
      ? [[190, 0.4], [520, 0.22]].map(([f, g]) => [f * (0.94 + rnd() * 0.12), g, 0.03 + rnd() * 0.015])
      : [];
  const thumpF = (kind === 'dirt' ? 70 : 85) * (0.9 + rnd() * 0.2);
  let lp = 0;
  let low = 0;
  let peak = 1e-6;
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    const n = rnd() * 2 - 1;
    let env = 0;
    for (const [t0, amp] of hits) if (t >= t0) env += amp * Math.exp(-(t - t0) / (kind === 'dirt' ? 0.03 : 0.018));
    for (const [t0, amp] of grains) if (t >= t0 && t - t0 < 0.01) env += amp * Math.exp(-(t - t0) / 0.0018);
    lp += a * (n * env - lp);
    low += aLow * (lp - low);
    let v = kind === 'dirt' ? lp - low * 0.8 : lp; // terra: tira o grave, sobra o "crec"
    for (const [t0, amp] of hits) {
      if (t < t0) continue;
      const u = t - t0;
      v += amp * 0.55 * Math.sin(2 * Math.PI * thumpF * u) * Math.exp(-u / 0.022);
      for (const [f, g, dec] of partials) v += amp * g * Math.sin(2 * Math.PI * f * u) * Math.exp(-u / dec);
    }
    out[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  // Fim sem estalo + normalização.
  const fade = Math.floor(sampleRate * 0.01);
  for (let i = 0; i < len; i++) {
    out[i] = (out[i] / peak) * 0.9 * (i > len - fade ? (len - i) / fade : 1);
  }
  return out;
}
/** Passo na água rasa: chape (ruído médio) e duas ou três bolhas que sobem de tom. */
function synthWaterStep(sampleRate, rnd) {
  const len = Math.floor(sampleRate * 0.28);
  const out = new Float32Array(len);
  const a = 1 - Math.exp((-2 * Math.PI * 1900) / sampleRate);
  const aLow = 1 - Math.exp((-2 * Math.PI * 380) / sampleRate);
  const bubbles = [];
  for (let i = 0; i < 2 + Math.floor(rnd() * 2); i++) bubbles.push([0.03 + rnd() * 0.12, 500 + rnd() * 500, 0.25 + rnd() * 0.3]);
  let lp = 0;
  let low = 0;
  let peak = 1e-6;
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    lp += a * ((rnd() * 2 - 1) * Math.exp(-t / 0.05) - lp);
    low += aLow * (lp - low);
    let v = lp - low;
    for (const [t0, f, g] of bubbles) {
      if (t < t0) continue;
      const u = t - t0;
      v += g * Math.sin(2 * Math.PI * f * u * (1 + u * 14)) * Math.exp(-u / 0.025);
    }
    out[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  const fade = Math.floor(sampleRate * 0.01);
  for (let i = 0; i < len; i++) out[i] = (out[i] / peak) * 0.8 * (i > len - fade ? (len - i) / fade : 1);
  return out;
}

/**
 * Chuva (laço de 6 s): um chiado só, abafado e macio — ruído rosado com
 * os agudos cortados e um vaivém lento de intensidade, como chuva fina
 * ouvida de longe. O começo e o fim se cruzam para o laço não dar tranco.
 */
function synthRain(sampleRate) {
  const len = Math.floor(sampleRate * 6);
  const out = new Float32Array(len);
  let st = 777;
  const rnd = () => { st = (st * 1664525 + 1013904223) >>> 0; return st / 4294967296; };
  const lp1 = 1 - Math.exp((-2 * Math.PI * 1400) / sampleRate);
  const lp2 = 1 - Math.exp((-2 * Math.PI * 2200) / sampleRate);
  const hp = 1 - Math.exp((-2 * Math.PI * 180) / sampleRate);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let l1 = 0;
  let l2 = 0;
  let low = 0;
  for (let i = 0; i < len; i++) {
    // Ruído rosado (Paul Kellet, versão econômica): mais grave que o branco.
    const w = rnd() * 2 - 1;
    b0 = 0.99765 * b0 + w * 0.099046;
    b1 = 0.963 * b1 + w * 0.2965164;
    b2 = 0.57 * b2 + w * 1.0526913;
    const pink = b0 + b1 + b2 + w * 0.1848;
    l1 += lp1 * (pink - l1);
    l2 += lp2 * (l1 - l2);
    low += hp * (l2 - low);
    const t = i / len;
    out[i] = (l2 - low) * (0.85 + 0.15 * Math.sin(t * Math.PI * 2 * 2) * Math.sin(t * Math.PI * 2 * 3 + 1));
  }
  const cross = Math.floor(sampleRate * 0.5);
  for (let i = 0; i < cross; i++) {
    const k = i / cross;
    out[i] = out[i] * Math.sqrt(k) + out[len - cross + i] * Math.sqrt(1 - k);
  }
  const loop = out.slice(0, len - cross);
  let peak = 1e-6;
  for (const v of loop) peak = Math.max(peak, Math.abs(v));
  for (let i = 0; i < loop.length; i++) loop[i] = (loop[i] / peak) * 0.6;
  return loop;
}

const audio = { ctx: null, buffers: {}, voices: 0, rain: null };

/** Liga/desliga o som de chuva em laço (mapas com `rain`, como a Selva). */
function setRainSound(on) {
  const ctx = audio.ctx;
  if (!ctx) return;
  if (!on) {
    if (audio.rain) { try { audio.rain.src.stop(); } catch (_) { /* já parou */ } audio.rain = null; }
    return;
  }
  if (audio.rain || !audio.buffers.rain) return;
  const src = ctx.createBufferSource();
  src.buffer = audio.buffers.rain;
  src.loop = true;
  const g = ctx.createGain();
  g.gain.value = AUDIO.rainVolume;
  src.connect(g);
  g.connect(ctx.destination);
  src.start();
  audio.rain = { src, g };
}

/** Som do portal: tom que sobe com vibrato + sopro de ruído (~0,6 s). */
function synthPortal(sampleRate) {
  const len = Math.floor(sampleRate * 0.6);
  const out = new Float32Array(len);
  let st = 12345;
  let lp = 0;
  let phase = 0;
  let peak = 1e-6;
  const a = 1 - Math.exp((-2 * Math.PI * 1800) / sampleRate);
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    const k = t / 0.6;
    const env = Math.min(1, t / 0.04) * Math.pow(1 - k, 1.5);
    const f = 280 + 1100 * k * k + 40 * Math.sin(2 * Math.PI * 9 * t);
    phase += (2 * Math.PI * f) / sampleRate;
    st = (st * 1664525 + 1013904223) >>> 0;
    lp += a * ((st / 4294967296) * 2 - 1 - lp);
    const v = env * (0.55 * Math.sin(phase) + 0.25 * Math.sin(phase * 2.01) + 0.6 * lp);
    out[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  for (let i = 0; i < len; i++) out[i] = (out[i] / peak) * 0.85;
  return out;
}

/** Bipe da bomba: tom eletrônico curto (~0,1 s), quase quadrado, ataque rápido. */
function synthBeep(sampleRate) {
  const len = Math.floor(sampleRate * 0.11);
  const out = new Float32Array(len);
  const f = 1900;
  let peak = 1e-6;
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    const env = Math.min(1, t / 0.003) * (t < 0.07 ? 1 : Math.exp(-(t - 0.07) / 0.012));
    const w = 2 * Math.PI * f * t;
    const v = env * (0.62 * Math.sin(w) + 0.22 * Math.sin(3 * w) + 0.1 * Math.sin(5 * w));
    out[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  for (let i = 0; i < len; i++) out[i] = (out[i] / peak) * 0.8;
  return out;
}

/** Estalo elétrico (Investida, raio do Curto Circuito): ruído picotado agudo. */
function synthZap(sampleRate) {
  const len = Math.floor(sampleRate * 0.28);
  const out = new Float32Array(len);
  let st = 777;
  let hp = 0;
  let prev = 0;
  let peak = 1e-6;
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    st = (st * 1664525 + 1013904223) >>> 0;
    const n = (st / 4294967296) * 2 - 1;
    hp = 0.6 * (hp + n - prev);
    prev = n;
    // Rajadas curtas de faísca + zumbido de 120 Hz.
    const gate = Math.sin(2 * Math.PI * 38 * t) > -0.2 ? 1 : 0.25;
    const env = Math.min(1, t / 0.005) * Math.exp(-t / 0.12);
    const v = env * (0.8 * hp * gate + 0.35 * Math.sign(Math.sin(2 * Math.PI * 120 * t)));
    out[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  for (let i = 0; i < len; i++) out[i] = (out[i] / peak) * 0.8;
  return out;
}

/** Vento gelado (Frente Fria): sopro de ruído filtrado que cresce e some (~1,4 s). */
function synthWind(sampleRate) {
  const len = Math.floor(sampleRate * 1.4);
  const out = new Float32Array(len);
  let st = 4242;
  let lp = 0;
  let lp2 = 0;
  let peak = 1e-6;
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    const k = t / 1.4;
    st = (st * 1664525 + 1013904223) >>> 0;
    const n = (st / 4294967296) * 2 - 1;
    // Corte que sobe e desce: o "uuuush" do vento.
    const cut = 500 + 1600 * Math.sin(Math.PI * k) + 300 * Math.sin(2 * Math.PI * 3 * t);
    const a = 1 - Math.exp((-2 * Math.PI * cut) / sampleRate);
    lp += a * (n - lp);
    lp2 += a * (lp - lp2);
    const env = Math.sin(Math.PI * Math.min(1, k * 1.15)) ** 1.5;
    out[i] = lp2 * env;
    peak = Math.max(peak, Math.abs(out[i]));
  }
  for (let i = 0; i < len; i++) out[i] = (out[i] / peak) * 0.8;
  return out;
}

/** Explosão curta (Mina Tectônica): estouro de ruído grave que decai. */
function synthBoom(sampleRate) {
  const len = Math.floor(sampleRate * 0.9);
  const out = new Float32Array(len);
  let st = 9001;
  let lp = 0;
  let peak = 1e-6;
  const a = 1 - Math.exp((-2 * Math.PI * 420) / sampleRate);
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    st = (st * 1664525 + 1013904223) >>> 0;
    lp += a * ((st / 4294967296) * 2 - 1 - lp);
    const env = Math.min(1, t / 0.004) * Math.exp(-t / 0.22);
    const v = env * (1.4 * lp + 0.8 * Math.sin(2 * Math.PI * (55 + 40 * Math.exp(-t / 0.08)) * t));
    out[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  for (let i = 0; i < len; i++) out[i] = (out[i] / peak) * 0.9;
  return out;
}

/** Acionamento do Pacificador: dois tons eletrônicos subindo (~0,7 s). */
function synthChime(sampleRate) {
  const len = Math.floor(sampleRate * 0.7);
  const out = new Float32Array(len);
  let peak = 1e-6;
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    const f = t < 0.22 ? 660 : 990;
    const t0 = t < 0.22 ? t : t - 0.22;
    const env = Math.min(1, t0 / 0.01) * Math.exp(-t0 / (t < 0.22 ? 0.12 : 0.25));
    const w = 2 * Math.PI * f * t;
    const v = env * (Math.sin(w) + 0.35 * Math.sin(2 * w) + 0.15 * Math.sin(3.01 * w));
    out[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  for (let i = 0; i < len; i++) out[i] = (out[i] / peak) * 0.75;
  return out;
}

/** Água espirrando (Mergulho, Hidrocanhão): ruído que fecha + bolhas. */
function synthSplash(sampleRate) {
  const len = Math.floor(sampleRate * 0.6);
  const out = new Float32Array(len);
  let lp = 0;
  let peak = 1e-6;
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    const env = Math.min(1, t / 0.008) * Math.exp(-t / 0.16);
    const k = 0.5 * Math.exp(-t / 0.2) + 0.04; // o filtro vai fechando
    lp += k * (rnd() - lp);
    // Bolhas: pios curtos subindo.
    const b = Math.sin(2 * Math.PI * (300 + 900 * ((t * 7) % 1)) * t) * Math.exp(-((t * 7) % 1) * 6) * 0.25 * Math.exp(-t / 0.3);
    const v = env * lp * 3 + b;
    out[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  for (let i = 0; i < len; i++) out[i] = (out[i] / peak) * 0.8;
  return out;
}

/** Ping de sonar (Ressaca): tom que cai um pouco, com eco. */
function synthSonar(sampleRate) {
  const len = Math.floor(sampleRate * 0.9);
  const out = new Float32Array(len);
  let peak = 1e-6;
  let ph = 0;
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    const f = 1150 - 250 * Math.min(1, t / 0.5);
    ph += (2 * Math.PI * f) / sampleRate;
    const env = Math.min(1, t / 0.005) * Math.exp(-t / 0.18) + 0.35 * Math.exp(-Math.abs(t - 0.32) / 0.06) * (t > 0.3 ? 1 : 0);
    const v = env * Math.sin(ph);
    out[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  for (let i = 0; i < len; i++) out[i] = (out[i] / peak) * 0.6;
  return out;
}

/** Desarme da bomba: cliques de ferramenta + tom eletrônico subindo. */
function synthDefuse(sampleRate) {
  const len = Math.floor(sampleRate * 1.1);
  const out = new Float32Array(len);
  let peak = 1e-6;
  let seed = 11;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    // 4 cliques metálicos
    let v = 0;
    for (const c of [0, 0.12, 0.24, 0.36]) {
      const tc = t - c;
      if (tc >= 0 && tc < 0.05) v += rnd() * Math.exp(-tc / 0.008) * 1.2 + Math.sin(2 * Math.PI * 3200 * tc) * Math.exp(-tc / 0.012) * 0.6;
    }
    // tom que sobe (o painel do desarme ligando)
    if (t > 0.42) {
      const tt = t - 0.42;
      const f = 520 + 900 * Math.min(1, tt / 0.5);
      v += Math.sin(2 * Math.PI * f * tt) * Math.min(1, tt / 0.02) * Math.exp(-tt / 0.35) * 0.7
        * (0.6 + 0.4 * Math.sign(Math.sin(2 * Math.PI * 14 * tt)));
    }
    out[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  for (let i = 0; i < len; i++) out[i] = (out[i] / peak) * 0.75;
  return out;
}

/** Guarda um som sintetizado no banco de sons. */
/** Faca: "vush" de ar cortado (ruído filtrado que sobe e some) + um tlim de lâmina. */
function synthSlash(sampleRate) {
  const len = Math.floor(sampleRate * 0.35);
  const out = new Float32Array(len);
  let seed = 23;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
  let lp = 0;
  let hp = 0;
  let peak = 1e-6;
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    const env = Math.sin(Math.min(1, t / 0.22) * Math.PI) * (t < 0.22 ? 1 : 0);
    const k = 0.08 + 0.5 * Math.min(1, t / 0.18); // o filtro abre: o som sobe
    lp += k * (rnd() - lp);
    hp = lp - hp * 0.6;
    const ring = Math.sin(2 * Math.PI * 4200 * t) * Math.exp(-t / 0.05) * 0.18 + Math.sin(2 * Math.PI * 6300 * t) * Math.exp(-t / 0.04) * 0.1;
    const v = env * hp * 2.2 + ring;
    out[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  for (let i = 0; i < len; i++) out[i] = (out[i] / peak) * 0.7;
  return out;
}

/** Asa de libélula batendo (Drone Libélula): zumbido rápido e fino. */
function synthBuzz(sampleRate) {
  const len = Math.floor(sampleRate * 0.34);
  const out = new Float32Array(len);
  let seed = 41;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
  let lp = 0;
  let peak = 1e-6;
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    const env = Math.min(1, t / 0.03) * Math.min(1, (0.34 - t) / 0.05);
    const flap = 0.55 + 0.45 * Math.sin(2 * Math.PI * 38 * t); // batida das asas
    lp += 0.35 * (rnd() - lp);
    const v = env * flap * (Math.sin(2 * Math.PI * 210 * t) * 0.6 + Math.sin(2 * Math.PI * 420 * t) * 0.25 + lp * 0.9);
    out[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  for (let i = 0; i < len; i++) out[i] = (out[i] / peak) * 0.6;
  return out;
}

/**
 * Pássaro Inibidor explodindo: um motor freando bruscamente / algo sendo
 * desligado — tom serrilhado que despenca, com um "clunk" no fim.
 */
function synthPowerDown(sampleRate) {
  const len = Math.floor(sampleRate * 1.0);
  const out = new Float32Array(len);
  let seed = 57;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
  let ph = 0;
  let lp = 0;
  let peak = 1e-6;
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    const f = 40 + 900 * Math.exp(-t / 0.16);
    ph += f / sampleRate;
    const saw = 2 * (ph % 1) - 1;
    lp += (0.08 + 0.5 * Math.exp(-t / 0.2)) * (saw - lp);
    const env = Math.min(1, t / 0.004) * Math.exp(-t / 0.45);
    const clunk = t > 0.62 ? (rnd() * 1.4 + Math.sin(2 * Math.PI * 70 * t)) * Math.exp(-(t - 0.62) / 0.05) : 0;
    const v = env * lp * 1.4 + clunk * 0.7;
    out[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  for (let i = 0; i < len; i++) out[i] = (out[i] / peak) * 0.75;
  return out;
}

/** Ursa Maior ligando: rugido grave e um "fuuum" de fogo. */
function synthRoar(sampleRate) {
  // Rugido de urso: voz grave (dente de serra com tremor) que sobe e cai,
  // passada por ressonâncias de boca aberta ("aaah") e com bafo de ruído.
  const len = Math.floor(sampleRate * 1.5);
  const out = new Float32Array(len);
  let seed = 71;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
  // Ressonadores de 2 polos (formantes da boca).
  const formants = [[520, 0.9], [980, 0.6], [2300, 0.25]].map(([f, g]) => {
    const r = Math.exp((-Math.PI * f * 0.28) / sampleRate);
    return { a1: 2 * r * Math.cos((2 * Math.PI * f) / sampleRate), a2: -r * r, b: (1 - r) * 2, g, y1: 0, y2: 0 };
  });
  let ph = 0;
  let lp = 0;
  let wob = 0;
  let peak = 1e-6;
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    // Ataque rápido, corpo longo e o fim arrastado.
    const env = Math.min(1, t / 0.08) * (0.7 + 0.3 * Math.sin(Math.min(1, t / 0.9) * Math.PI)) * (t < 0.9 ? 1 : Math.exp(-(t - 0.9) / 0.22));
    // Tom: começa grave, sobe no meio do rugido e desce (com tremor irregular).
    wob += 0.002 * (rnd() - wob * 0.05);
    const f = 62 + 70 * Math.sin(Math.min(1, t / 1.2) * Math.PI) + 9 * Math.sin(2 * Math.PI * 11 * t) + wob * 40;
    ph += f / sampleRate;
    const saw = 2 * (ph % 1) - 1;
    // Garganta áspera: o pulso falha um pouco (amplitude irregular).
    const rasp = 0.75 + 0.25 * Math.sin(2 * Math.PI * 31 * t + Math.sin(2 * Math.PI * 7 * t) * 2);
    lp += 0.35 * (rnd() - lp);
    const src = saw * rasp + lp * 0.9;
    let v = 0;
    for (const fm of formants) {
      const y = src * fm.b + fm.a1 * fm.y1 + fm.a2 * fm.y2;
      fm.y2 = fm.y1;
      fm.y1 = y;
      v += y * fm.g;
    }
    v = Math.tanh((v + saw * 0.12) * 1.6) * env;
    out[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  for (let i = 0; i < len; i++) out[i] = (out[i] / peak) * 0.85;
  return out;
}

/** Martelete / Prisão Infernal: pancada grave no chão com estalo de pedra. */
function synthThud(sampleRate) {
  const len = Math.floor(sampleRate * 0.7);
  const out = new Float32Array(len);
  let seed = 91;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
  let ph = 0;
  let lp = 0;
  let peak = 1e-6;
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    const f = 38 + 110 * Math.exp(-t / 0.06);
    ph += f / sampleRate;
    lp += 0.25 * (rnd() - lp);
    const v = Math.sin(2 * Math.PI * ph) * Math.exp(-t / 0.22) * 1.2 + rnd() * Math.exp(-t / 0.025) * 1.4 + lp * Math.exp(-t / 0.3) * 1.2;
    out[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  for (let i = 0; i < len; i++) out[i] = (out[i] / peak) * 0.85;
  return out;
}

/** Buraco de Minhoca: terra sendo cavada e tremendo (ronco grave). */
function synthRumble(sampleRate) {
  const len = Math.floor(sampleRate * 1.1);
  const out = new Float32Array(len);
  let seed = 23;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
  let lp = 0;
  let lp2 = 0;
  let peak = 1e-6;
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    lp += 0.04 * (rnd() - lp);
    lp2 += 0.3 * (rnd() - lp2);
    const env = Math.min(1, t / 0.05) * Math.exp(-t / 0.55);
    const grit = lp2 * (0.5 + 0.5 * Math.sin(2 * Math.PI * 17 * t)) * 0.4;
    const v = env * (lp * 3 + grit + Math.sin(2 * Math.PI * 46 * t) * 0.3);
    out[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  for (let i = 0; i < len; i++) out[i] = (out[i] / peak) * 0.8;
  return out;
}

/** Lava do Sumidouro e da Prisão Infernal: bolhas estourando ("glub"). */
function synthGloop(sampleRate) {
  const len = Math.floor(sampleRate * 0.9);
  const out = new Float32Array(len);
  const pops = [0, 0.18, 0.33, 0.52, 0.7];
  let peak = 1e-6;
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    let v = 0;
    pops.forEach((p0, k) => {
      const u = t - p0;
      if (u < 0 || u > 0.12) return;
      const f = 90 + 260 * (u / 0.12) + k * 20;
      v += Math.sin(2 * Math.PI * f * u) * Math.sin((Math.PI * u) / 0.12);
    });
    out[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  for (let i = 0; i < len; i++) out[i] = (out[i] / peak) * 0.7;
  return out;
}

function storeSynth(name, data) {
  const buf = audio.ctx.createBuffer(1, data.length, audio.ctx.sampleRate);
  buf.getChannelData(0).set(data);
  audio.buffers[name] = buf;
}

function initAudio() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx || typeof GameSounds === 'undefined') return;
  try { audio.ctx = new Ctx(); } catch (_) { return; }
  // Passos gerados aqui mesmo (sem arquivo): algumas variações por piso.
  for (const kind of ['concrete', 'metal', 'dirt', 'wood', 'water']) {
    for (let v = 0; v < AUDIO.stepVariants; v++) {
      const data = synthStep(kind, audio.ctx.sampleRate, v * 31 + kind.length);
      const buf = audio.ctx.createBuffer(1, data.length, audio.ctx.sampleRate);
      buf.getChannelData(0).set(data);
      audio.buffers['step-' + kind + '-' + v] = buf;
    }
  }
  const portal = synthPortal(audio.ctx.sampleRate);
  const portalBuf = audio.ctx.createBuffer(1, portal.length, audio.ctx.sampleRate);
  portalBuf.getChannelData(0).set(portal);
  audio.buffers.portal = portalBuf;
  const beep = synthBeep(audio.ctx.sampleRate);
  const beepBuf = audio.ctx.createBuffer(1, beep.length, audio.ctx.sampleRate);
  beepBuf.getChannelData(0).set(beep);
  audio.buffers.beep = beepBuf;
  storeSynth('zap', synthZap(audio.ctx.sampleRate));
  storeSynth('wind', synthWind(audio.ctx.sampleRate));
  storeSynth('boom', synthBoom(audio.ctx.sampleRate));
  storeSynth('chime', synthChime(audio.ctx.sampleRate));
  storeSynth('splash', synthSplash(audio.ctx.sampleRate));
  storeSynth('sonar', synthSonar(audio.ctx.sampleRate));
  storeSynth('defuse', synthDefuse(audio.ctx.sampleRate));
  storeSynth('slash', synthSlash(audio.ctx.sampleRate));
  storeSynth('buzz', synthBuzz(audio.ctx.sampleRate));
  storeSynth('powerdown', synthPowerDown(audio.ctx.sampleRate));
  storeSynth('roar', synthRoar(audio.ctx.sampleRate));
  storeSynth('thud', synthThud(audio.ctx.sampleRate));
  storeSynth('rumble', synthRumble(audio.ctx.sampleRate));
  storeSynth('gloop', synthGloop(audio.ctx.sampleRate));
  storeSynth('rain', synthRain(audio.ctx.sampleRate));
  if (typeof world !== 'undefined' && world && world.map && world.map.rain) setRainSound(true);
  for (const [name, url] of Object.entries(GameSounds)) {
    const comma = url.indexOf(',');
    if (comma < 0) continue;
    const bin = atob(url.slice(comma + 1));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    // Forma com callbacks: funciona também nos Safari antigos.
    audio.ctx.decodeAudioData(bytes.buffer, (buf) => { audio.buffers[name] = buf; }, () => {});
  }
}

function unlockAudio() {
  if (audio.ctx && audio.ctx.state === 'suspended' && !paused) audio.ctx.resume();
}

/**
 * Toca um som do mundo em (x, y), ouvido por `listener`: volume cai com a
 * distância até `range`, lado esquerdo/direito segue a tela isométrica e,
 * com parede no meio, sai abafado.
 */
function playWorldSound(name, x, y, listener, range, volume, falloff = 1.6, maxVoices = AUDIO.maxVoices, rate = 0) {
  const ctx = audio.ctx;
  const buffer = audio.buffers[name];
  if (!ctx || !buffer || ctx.state !== 'running' || audio.voices >= maxVoices || !listener) return;
  const dx = x - listener.x;
  const dy = y - listener.y;
  const d = Math.hypot(dx, dy);
  if (d > range) return;
  const gain = volume * Math.pow(1 - d / range, falloff);
  if (gain < 0.01) return;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  // Variação: rajada não soa robótica (`rate` fixa o tom, p. ex. o bipe da bomba).
  src.playbackRate.value = rate || 0.94 + Math.random() * 0.12;
  let node = src;
  if (d > 0.5 && !lineOfSight(world, listener.x, listener.y, x, y)) {
    const muffle = ctx.createBiquadFilter();
    muffle.type = 'lowpass';
    muffle.frequency.value = AUDIO.muffleHz;
    node.connect(muffle);
    node = muffle;
  }
  const g = ctx.createGain();
  g.gain.value = gain;
  node.connect(g);
  node = g;
  if (ctx.createStereoPanner) {
    const pan = ctx.createStereoPanner();
    // Mundo → tela (inverso de screenToWorldVector): x da tela = x·cos − y·sin do giro.
    const sx = dx * Math.cos(cameraYaw()) - dy * Math.sin(cameraYaw());
    pan.pan.value = Math.max(-1, Math.min(1, sx / 10));
    node.connect(pan);
    node = pan;
  }
  node.connect(ctx.destination);
  audio.voices++;
  src.onended = () => { audio.voices--; };
  src.start();
}

/** Passo com som do piso; mais alto quanto mais perto de quem a câmera segue. */
function playStep(ev, source) {
  const listener = focusAgent();
  if (!listener || !source) return;
  const ch = floorAt(world, ev.x, ev.y);
  // Na Selva o chão "comum" e os sites são terra batida.
  const surface = (world.map && world.map.rain && '.ABCTD'.includes(ch) ? 'dirt' : STEP_SURFACE[ch]) || 'concrete';
  const name = 'step-' + surface + '-' + Math.floor(Math.random() * AUDIO.stepVariants);
  const volume = source === listener ? AUDIO.ownStepVolume
    : source.team === listener.team ? AUDIO.allyStepVolume : AUDIO.stepVolume;
  // Deixa folga de vozes para os tiros.
  playWorldSound(name, ev.x, ev.y, listener, CONFIG.stepHearRange, volume, AUDIO.stepFalloff, AUDIO.maxVoices - 6);
}

function initializeScene() {
  container = document.getElementById('scene');
  world = createWorld(buildMapRows());
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x101820);
  camera = makeCamera();

  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.localClippingEnabled = true; // corte do exterior do lado da câmera (map_art.js)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  container.prepend(renderer.domElement);
  // Escondido até a primeira partida/treino: o mapa padrão (Porto) não
  // pode piscar antes do mapa de verdade.
  renderer.domElement.style.visibility = 'hidden';

  // Cores e intensidades vêm do mapa (applyAmbience).
  hemiLight = new THREE.HemisphereLight(0xe4ecff, 0x2f3540, 1.55);
  scene.add(hemiLight);
  sunLight = new THREE.DirectionalLight(0xfff0da, 1.35);
  sunLight.position.set(-6, 12, 4);
  scene.add(sunLight);

  buildMap();
  buildFog();
  applyAmbience(mapArt && mapArt.ambience); // a névoa só existe depois do buildFog
  initAudio();
  for (let i = 0; i < 10; i++) agentMeshes.push(createAgentMesh());
  agentMeshes.forEach((m) => { m.visible = false; });
  // Cada equipe tem um de cada agente: 10 modelos montados uma vez só.
  // Sem agent_models.js, todos usam o boneco genérico.
  if (typeof AgentModels !== 'undefined') {
    for (const team of TEAMS) {
      for (const kind of AGENT_KINDS) {
        if (typeof AgentModels[kind] !== 'function') continue;
        const model = AgentModels[kind]();
        model.visible = false;
        scene.add(model);
        agentModels.set(team + ':' + kind, model);
      }
    }
  }
  // Anel no chão com a cor da equipe (os modelos não mudam de cor).
  const ringGeo = new THREE.RingGeometry(0.3, 0.36, 24);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMats = {
    attack: new THREE.MeshBasicMaterial({ color: COLORS.attack, transparent: true, opacity: 0.75, depthWrite: false }),
    defense: new THREE.MeshBasicMaterial({ color: COLORS.defense, transparent: true, opacity: 0.75, depthWrite: false }),
  };
  for (let i = 0; i < 10; i++) {
    const ring = new THREE.Mesh(ringGeo, ringMats.attack);
    ring.userData.mats = ringMats;
    ring.visible = false;
    scene.add(ring);
    teamRings.push(ring);
  }
  if (typeof location !== 'undefined' && location.search) {
    const q = new URLSearchParams(location.search).get('agente');
    if (AGENT_KINDS.includes(q)) chosenAgent = q;
  }
  bombMesh = buildBombModel();
  bombMesh.visible = false;
  scene.add(bombMesh);
  playerRing = new THREE.Mesh(
    new THREE.RingGeometry(0.38, 0.48, 24),
    new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.85 }),
  );
  explosionMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1, 20, 14),
    new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0 }),
  );
  explosionMesh.visible = false;
  explosionMesh.userData.life = 0;
  scene.add(explosionMesh);
  playerRing.rotation.x = -Math.PI / 2;
  playerRing.visible = false;
  scene.add(playerRing);
  createBarrier();
  cameraTarget = new THREE.Vector3(24, 0, 26);

  hud.stickMove = document.getElementById('stick-move');
  hud.stickAim = document.getElementById('stick-aim');
  hud.vision = document.getElementById('hud-vision');

  window.addEventListener('resize', resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe(container);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stopLoop();
      if (audio.ctx && audio.ctx.state === 'running') audio.ctx.suspend();
    } else { resize(); startLoop(); unlockAudio(); }
  });
  window.addEventListener('pageshow', resize);
  renderer.domElement.addEventListener('webglcontextlost', (e) => e.preventDefault());
  renderer.domElement.addEventListener('webglcontextrestored', renderOnce);
  resize();
  bindInput();
  startLoop();

  // Aberto direto no navegador (sem o Flutter): joga rounds avulsos.
  setTimeout(() => {
    if (!window.AppBridge) startRound({ roundId: 1, playerSide: 'attack' });
  }, 400);
}

/** Câmera conforme CAMERA: perspectiva (fov > 0) ou ortográfica (fov 0). */
function makeCamera() {
  return CAMERA.fov > 0
    ? new THREE.PerspectiveCamera(CAMERA.fov, 1, 0.5, 300)
    : new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 300);
}

/** Altura do quadro no chão (metros): em pé (retrato) cabe 40% a mais. */
function frameHeight(aspect) {
  return aspect < 1 ? CAMERA.view * 1.4 : CAMERA.view;
}

/**
 * Posição da câmera em relação ao alvo: atrás (pelo `yaw`) e acima (pelo
 * `pitch`). Na perspectiva, a distância faz o quadro ter `view` metros.
 */
function cameraOffset() {
  const aspect = container && container.clientHeight ? container.clientWidth / container.clientHeight : 16 / 9;
  const frame = frameHeight(aspect);
  const pitch = (Math.max(10, Math.min(90, CAMERA.pitch)) * Math.PI) / 180;
  const dist = CAMERA.fov > 0 ? frame / 2 / Math.tan((CAMERA.fov * Math.PI) / 360) : 30;
  const flat = Math.cos(pitch) * dist;
  // yaw 0: câmera ao sul (+z) olhando para o norte; π/4: a sudeste (isométrica).
  return { x: Math.sin(cameraYaw()) * flat, y: Math.sin(pitch) * dist, z: Math.cos(cameraYaw()) * flat };
}

/**
 * Ajusta a câmera em jogo (`App.camera` / painel da prévia): qualquer parte
 * de { yaw, pitch, fov, view }. Trocar entre perspectiva e ortográfica
 * recria a câmera.
 */
function setCameraView(v) {
  const wasPersp = CAMERA.fov > 0;
  for (const k of ['yaw', 'pitch', 'fov', 'view']) if (v && Number.isFinite(v[k])) CAMERA[k] = v[k];
  if (camera && wasPersp !== CAMERA.fov > 0) {
    const zoom = camera.zoom;
    camera = makeCamera();
    camera.zoom = zoom;
  }
  resize();
  return Object.assign({}, CAMERA);
}

function resize() {
  const { clientWidth: w, clientHeight: h } = container;
  if (!w || !h) return; // iOS pode nascer com tamanho 0
  renderer.setSize(w, h, false);
  const aspect = w / h;
  if (camera.isPerspectiveCamera) {
    camera.fov = CAMERA.fov;
    camera.aspect = aspect;
  } else {
    const viewH = frameHeight(aspect);
    camera.left = (-viewH * aspect) / 2;
    camera.right = (viewH * aspect) / 2;
    camera.top = viewH / 2;
    camera.bottom = -viewH / 2;
  }
  camera.updateProjectionMatrix();
  renderOnce();
}

function renderOnce() {
  if (!renderer) return;
  updateCamera(1);
  renderer.render(scene, camera);
}
