// ===========================================================================
//  FORESTER: RECKONING — Copyright (c) 2026 Roan Fraese / DeadlyDog Productions
// ===========================================================================

// FOLEY: the sounds of work and of things, made as a sound-man would build them — an axe biting wood is a crack
// of the blow, the ring of the blade, the knock of the trunk's own wood and the crunch of torn fibre; a tree going
// over is its creak and the fibres snapping one by one, the last crack, the rush of the crown through the air and
// the crash. Each is worked out once in a few versions, so no two blows are quite alike, and played through the
// game's own effects bus (quietened with the rest under the pause menu). The first Forester's sound engine keeps
// its own blips for its own game; here they're replaced by these.

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);

// ---- a few tools for working out a sound, sample by sample ----
class Biquad {
  // (the cookbook filters: "lp", "hp", "bp")
  constructor(type, f, q, sr) { this.set(type, f, q, sr); this.x1 = this.x2 = this.y1 = this.y2 = 0; }
  set(type, f, q, sr) {
    const w = TAU * Math.min(f, sr * 0.45) / sr, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q);
    let b0, b1, b2; const a0 = 1 + al, a1 = -2 * c, a2 = 1 - al;
    if (type === "lp") { b0 = (1 - c) / 2; b1 = 1 - c; b2 = (1 - c) / 2; }
    else if (type === "hp") { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = (1 + c) / 2; }
    else { b0 = al; b1 = 0; b2 = -al; }
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0;
  }
  run(x) { const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2; this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y; return y; }
}
function finish(d, peak = 0.9) {
  let m = 0; for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i]));
  if (m > 0) { const k = peak / m; for (let i = 0; i < d.length; i++) d[i] *= k; }
  const f = Math.min(d.length, 64); for (let i = 0; i < f; i++) d[d.length - 1 - i] *= i / f;
  return d;
}
// a ringing body: a handful of decaying resonances, struck once
function modes(d, sr, at, list, gain = 1) {
  for (const [f, decay, amp, ph = Math.random() * TAU] of list) {
    const w = TAU * f / sr, k = Math.exp(-1 / (decay * sr));
    let e = amp * gain;
    for (let i = Math.floor(at * sr); i < d.length && e > 1e-4; i++) { d[i] += e * Math.sin(w * (i - at * sr) + ph); e *= k; }
  }
}
// a burst of filtered noise with its own swell and fall
function hiss(d, sr, at, dur, amp, filt, shape = t => Math.exp(-t / (dur * 0.3))) {
  const n = Math.floor(dur * sr), i0 = Math.floor(at * sr);
  for (let i = 0; i < n && i0 + i < d.length; i++) d[i0 + i] += filt.run(Math.random() * 2 - 1) * amp * shape(i / sr);
}
// tiny cracks and clicks, scattered: torn fibre, a twig, a crackle in the fire
function crackles(d, sr, at, dur, rate, amp, f0 = 1500, f1 = 6000) {
  let t = at;
  while ((t += -Math.log(1 - Math.random()) / rate) < at + dur) {
    const bp = new Biquad("bp", rand(f0, f1), rand(1.5, 4), sr), a = amp * rand(0.3, 1);
    hiss(d, sr, t, rand(0.004, 0.018), a, bp, x => Math.exp(-x / 0.003));
  }
}

// a bubble: a note that rises as the bubble closes, dying away fast — the sound of a drop, of water stirred
// ---- metal: what makes iron and steel sound like themselves, and not like a beep ----
// a strike on a piece of metal: not one tone but a dense spray of them, unevenly spaced as a bar's or a plate's
// overtones are (and each a little off), the high ones dying first, over a short hard tick of noise
function metal(d, sr, at, base, amp = 1, decay = 0.05, n = 14, bright = 1) {
  const R = [1, 2.76, 5.40, 8.93, 13.3, 18.6, 1.48, 3.9, 7.1, 11.2, 2.1, 4.6, 6.3, 9.8, 15.5, 21.4];
  const list = [];
  for (let i = 0; i < n; i++) { const f = base * R[i % R.length] * rand(0.97, 1.03) * (i >= R.length ? rand(1.05, 1.3) : 1); if (f > sr * 0.45) continue; list.push([f, decay * Math.min(1.6, Math.pow(base / f, 0.45) * 1.5) * rand(0.7, 1.2), amp * rand(0.25, 1) * Math.pow(base / f, 0.35 / bright) * 0.4]); }
  modes(d, sr, at, list);
  hiss(d, sr, at, 0.008, amp * 0.9, new Biquad("hp", Math.min(9000, base * 2.2), 0.7, sr), x => Math.exp(-x / 0.0012));
}
// one piece of metal sliding on another — a steel rod drawn through its pipes or down an iron barrel, a blade into a
// muzzle: friction (rough noise, catching and slipping) ringing the pieces' own resonances, faster or slower as it goes
function slide(d, sr, at, dur, base, amp = 1, speed = t => Math.sin(Math.PI * Math.min(1, t)), grit = 1) {
  const R = [1, 2.76, 5.4, 8.93, 13.3], bps = R.map(r => new Biquad("bp", base * r * rand(0.97, 1.03), 22 + Math.random() * 20, sr));
  const hp = new Biquad("hp", 900, 0.7, sr), i0 = Math.floor(at * sr), n = Math.floor(dur * sr);
  let stick = 0;
  for (let i = 0; i < n && i0 + i < d.length; i++) {
    const t = i / n, v = Math.max(0, speed(t));
    // (stick and slip: the rub comes in little catches, more of them the faster it goes)
    stick = Math.max(0, stick * 0.996 + (Math.random() < 0.0016 * (1 + v * 3) ? rand(0.4, 1) : 0) - 0.0004);
    const ex = (Math.random() * 2 - 1) * (0.35 + stick * 1.4) * v;
    let y = hp.run(ex) * 0.22;
    for (let k = 0; k < bps.length; k++) y += bps[k].run(ex) * (0.9 / (k + 1));
    d[i0 + i] += y * amp;
  }
  if (grit) crackles(d, sr, at, dur * 0.9, 60 * grit, 0.12 * amp, 3000, 9000);
}
function bubble(d, sr, at, f0, rise, dur, amp) {
  const i0 = Math.floor(at * sr), n = Math.floor(dur * 3 * sr); let ph = 0;
  for (let i = 0; i < n && i0 + i < d.length; i++) { const t = i / sr, f = f0 * (1 + (rise - 1) * Math.min(1, t / dur)); ph += TAU * f / sr; d[i0 + i] += Math.sin(ph) * amp * Math.exp(-t / (dur * 0.8)) * Math.min(1, t / 0.001); }
}
// ---- the sounds, each a recipe, worked out in a few versions ----
const RECIPES = {
  // ---- horses ----
  // a hoof coming down on turf: not a click (that's coconut shells on a stage) but the heavy, dull blow of half a
  // ton landing on one foot — the ground's own thump, the knock of the hoof wall, the crunch of earth giving under it
  // and clods of it thrown back behind
  hoof(sr) {
    const d = new Float32Array(Math.floor(sr * 0.32)), p = rand(0.85, 1.18);
    modes(d, sr, 0, [[rand(70, 95) * p, 0.05, 1], [rand(120, 150) * p, 0.035, 0.55], [rand(200, 240) * p, 0.02, 0.25]]);   // the ground taking the weight
    hiss(d, sr, 0, 0.05, 0.9, new Biquad("lp", 520 * p, 0.9, sr), x => Math.exp(-x / 0.012));                              // the thud
    hiss(d, sr, 0.001, 0.03, 0.55, new Biquad("bp", rand(650, 900) * p, 3.2, sr), x => Math.exp(-x / 0.007));             // the hoof wall's knock
    hiss(d, sr, 0.004, 0.08, 0.35, new Biquad("bp", rand(1400, 2000), 0.9, sr), x => Math.exp(-x / 0.02));                // turf torn
    crackles(d, sr, 0.03, 0.18, 55, 0.13, 900, 3200);                                                                        // clods flung back
    return finish(d, 0.85);
  },
  // a horse blowing through its nostrils: a breath forced out so hard the soft nose flutters with it
  snort(sr) {
    const L = rand(0.45, 0.7), d = new Float32Array(Math.floor(sr * L)), b1 = new Biquad("bp", rand(380, 520), 1.1, sr), b2 = new Biquad("bp", rand(1100, 1500), 1.4, sr), hp = new Biquad("hp", 2600, 0.7, sr);
    const fl = rand(24, 34);
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, u = t / L, env = Math.min(1, t / 0.025) * Math.pow(1 - u, 1.8);
      const flut = 0.55 + 0.45 * Math.sin(TAU * fl * t * (1 - 0.3 * u)) ** 2, n = Math.random() * 2 - 1;
      d[i] = (b1.run(n) * 1.3 + b2.run(n) * 0.7 * flut + hp.run(n) * 0.18) * env * flut;
    }
    return finish(d, 0.7);
  },
  // a horse's whinny, as a charge goes in: a voice pitched high and rising, then falling away in the shaken
  //  "ha-ha-ha" of its throat — the sound of a horse, not a note: its harmonics shaped by the long head (formants near
  //  700, 1400 and 2600 Hz), breath through it, and the shudder of the larynx growing as it falls
  neigh(sr) {
    const L = rand(1.1, 1.6), d = new Float32Array(Math.floor(sr * L)), f = [new Biquad("bp", rand(650, 780), 3, sr), new Biquad("bp", rand(1300, 1550), 4, sr), new Biquad("bp", rand(2400, 2900), 5, sr)], br = new Biquad("bp", 1800, 0.7, sr);
    const top = rand(820, 1000), low = rand(380, 460), trem = rand(10, 14); let ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, u = t / L;
      // (the pitch: up to its top in the first fifth, then down, faster toward the end)
      const f0 = u < 0.18 ? low + (top - low) * Math.sin(u / 0.18 * Math.PI / 2) : top - (top - low) * Math.pow((u - 0.18) / 0.82, 1.4);
      const shake = 1 - Math.min(0.85, u * 1.2) * (0.5 + 0.5 * Math.sin(TAU * trem * t));
      ph += TAU * f0 * (1 + 0.012 * Math.sin(TAU * 6 * t)) / sr;
      let v = 0; for (let h = 1; h <= 9; h++) v += Math.sin(ph * h) / Math.pow(h, 0.9);
      const env = Math.min(1, t / 0.04) * Math.pow(1 - u, 0.7) * shake, n = Math.random() * 2 - 1;
      d[i] = (f[0].run(v) * 1.2 + f[1].run(v) * 0.9 + f[2].run(v) * 0.45 + br.run(n) * 0.25) * env;
    }
    return finish(d, 0.75);
  },
  // a horse hit: a short scream — higher and rougher than the whinny, the voice breaking
  horseScream(sr) {
    const L = rand(0.5, 0.8), d = new Float32Array(Math.floor(sr * L)), f = [new Biquad("bp", rand(900, 1100), 2.5, sr), new Biquad("bp", rand(1900, 2300), 3, sr)], br = new Biquad("bp", 2400, 0.8, sr);
    const f0a = rand(1000, 1250); let ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, u = t / L, f0 = f0a * (1 - 0.35 * u) * (1 + 0.04 * (Math.random() - 0.5));
      ph += TAU * f0 / sr; let v = 0; for (let h = 1; h <= 7; h++) v += Math.sin(ph * h + (h > 3 ? Math.random() * 0.4 : 0)) / h;
      const env = Math.min(1, t / 0.015) * Math.pow(1 - u, 1.2), n = Math.random() * 2 - 1;
      d[i] = (f[0].run(v) + f[1].run(v) * 0.8 + br.run(n) * 0.45) * env;
    }
    return finish(d, 0.75);
  },
  // a horse going down: the great weight of it on the ground — a deep thud, the ground shaking, the tack jangling
  horseFall(sr) {
    const d = new Float32Array(Math.floor(sr * 1.1)), lp = new Biquad("lp", 160, 0.8, sr);
    for (let i = 0; i < d.length; i++) { const t = i / sr; d[i] = lp.run(Math.random() * 2 - 1) * 5 * Math.exp(-t / 0.18) + Math.sin(TAU * 48 * t) * 0.5 * Math.exp(-t / 0.12); }
    hiss(d, sr, 0.02, 0.35, 0.25, new Biquad("bp", 900, 0.8, sr), x => Math.exp(-x / 0.1));
    for (let k = 0; k < 4; k++) metal(d, sr, rand(0.03, 0.2), rand(1700, 2600), rand(0.15, 0.35), 0.03, 10, 1.2);
    return finish(d, 0.85);
  },
  // the tack as the horse goes: the bit's rings, the curb chain, a stirrup iron knocking — small iron, shaken
  tack(sr) {
    const d = new Float32Array(Math.floor(sr * 0.35));
    for (let k = 0, n = 2 + Math.floor(rand(0, 3)); k < n; k++) metal(d, sr, rand(0, 0.06), rand(1700, 2600), rand(0.25, 0.6), 0.03, 10, 1.2);
    hiss(d, sr, 0, 0.08, 0.15, new Biquad("bp", rand(700, 1000), 0.8, sr), x => Math.sin(Math.PI * Math.min(1, x / 0.08)));   // leather creaking
    return finish(d, 0.55);
  },
  // an axe into standing wood, as it really sounds: not a note but a thwack — the sharp crack of the edge going in, the
  // dull thud of the trunk taking the blow (a knock with no ring to it: a live tree is wet and heavy), the crunch of the
  // fibres it cuts, a chip or two flicking off, and the slap of it coming back off the trees round about
  chop(sr) {
    const d = new Float32Array(Math.floor(sr * 0.5)), p = rand(0.85, 1.15);
    hiss(d, sr, 0, 0.006, 1.0, new Biquad("hp", 400, 0.7, sr), x => Math.exp(-x / 0.0012));                                  // the crack of the edge
    hiss(d, sr, 0.001, 0.09, 0.8, new Biquad("lp", 700 * p, 0.8, sr), x => Math.exp(-x / 0.02));                             // the trunk's thud
    hiss(d, sr, 0.001, 0.07, 2.6, new Biquad("bp", 640 * p, 2.2, sr), x => Math.exp(-x / 0.03));                              // its knock, woody, damped
    hiss(d, sr, 0.001, 0.06, 1.8, new Biquad("bp", 1250 * p, 2.5, sr), x => Math.exp(-x / 0.018));
    modes(d, sr, 0.001, [[rand(105, 140), 0.03, 0.18]]);                                                                       // (the weight of it, felt more than heard)
    hiss(d, sr, 0.003, 0.05, 0.9, new Biquad("bp", rand(2200, 3200), 0.7, sr), x => Math.exp(-x / 0.016));                    // the bite
    crackles(d, sr, 0.004, 0.07, 320, 0.3, 1500, 6000);                                                                        // fibre torn
    for (let k = 0, n = Math.floor(rand(0, 3)); k < n; k++) hiss(d, sr, rand(0.08, 0.22), 0.01, 0.12, new Biquad("bp", rand(2500, 5000), 3, sr), x => Math.exp(-x / 0.002));   // a chip landing
    hiss(d, sr, 0.02, 0.4, 0.12, new Biquad("lp", 1400, 0.6, sr), x => Math.min(1, x / 0.02) * Math.exp(-x / 0.09));         // back off the trees
    return finish(d);
  },
  // a tree starting to go: the creak as it leans, fibres snapping faster, the last loud crack
  fellStart(sr) {
    const L = 2.2, d = new Float32Array(Math.floor(sr * L));
    // the creak: wood dragging on wood, stick and slip — a pulse train that wanders in pitch
    const bp = new Biquad("bp", 520, 3, sr), bp2 = new Biquad("bp", 1100, 4, sr);
    let ph = 0, f = rand(45, 70);
    for (let i = 0; i < Math.floor(1.75 * sr); i++) {
      const t = i / sr;
      f += (rand(40, 140) - f) * 0.0004 + (Math.random() - 0.5) * 0.6;
      ph += f / sr; const pulse = ph % 1 < 0.08 ? 1 : 0;
      const env = Math.min(1, t / 0.4) * (0.4 + 0.6 * Math.abs(Math.sin(t * 2.2 + 0.4))) * (t < 1.6 ? 1 : Math.max(0, 1 - (t - 1.6) / 0.15));
      const s = (pulse - 0.08) * env;
      d[i] += bp.run(s) * 0.5 + bp2.run(s) * 0.25;
    }
    // fibres going, more and more of them
    for (let k = 0; k < 4; k++) crackles(d, sr, 0.3 + k * 0.32, 0.32, 6 + k * 10, 0.45 + k * 0.1, 900, 4500);
    // the last crack, and the trunk's knock under it
    const t0 = 1.68;
    hiss(d, sr, t0, 0.12, 1.4, new Biquad("hp", 500, 0.7, sr), x => Math.exp(-x / 0.02));
    modes(d, sr, t0, [[95, 0.25, 1.1], [190, 0.15, 0.6], [410, 0.08, 0.4]]);
    crackles(d, sr, t0 + 0.02, 0.35, 60, 0.4, 700, 3500);
    return finish(d);
  },
  // a tree (or anything great and heavy) hitting the ground: the thud, branches breaking, the crown's hiss
  crash(sr) {
    const L = 2.6, d = new Float32Array(Math.floor(sr * L));
    // the trunk's weight: a deep thump, its pitch falling
    let ph = 0;
    for (let i = 0; i < Math.floor(0.9 * sr); i++) { const t = i / sr; ph += TAU * (38 + 50 * Math.exp(-t / 0.05)) / sr; d[i] += Math.sin(ph) * Math.exp(-t / 0.28) * 1.2; }
    hiss(d, sr, 0, 0.7, 1.0, new Biquad("lp", 280, 0.8, sr), x => Math.exp(-x / 0.18));
    // branches snapping as the crown breaks on the ground
    crackles(d, sr, 0.0, 0.5, 90, 0.7, 700, 3500);
    crackles(d, sr, 0.25, 0.8, 30, 0.4, 900, 4500);
    // the needles and leaves, a long hiss settling
    hiss(d, sr, 0.02, 1.9, 0.35, new Biquad("bp", 3800, 0.6, sr), x => Math.min(1, x / 0.08) * Math.exp(-x / 0.55));
    return finish(d);
  },
  // something taken up: cloth or leather moving, a soft knock of it against you
  pickup(sr) {
    const d = new Float32Array(Math.floor(sr * 0.22));
    hiss(d, sr, 0, 0.16, 0.5, new Biquad("bp", rand(1800, 3200), 0.8, sr), x => Math.sin(Math.PI * Math.min(1, x / 0.16)) ** 2);
    modes(d, sr, rand(0.06, 0.11), [[rand(240, 340), 0.03, 0.35], [rand(700, 900), 0.015, 0.15]]);
    return finish(d, 0.7);
  },
  // something built, or set in place: two knocks of timber, and the hammer's tap to fix it
  build(sr) {
    const d = new Float32Array(Math.floor(sr * 0.7));
    for (const [t, p] of [[0, 1], [0.16, 1.18]]) {
      hiss(d, sr, t, 0.01, 0.5, new Biquad("lp", 2500, 0.7, sr), x => Math.exp(-x / 0.002));
      modes(d, sr, t, [[120 * p, 0.12, 1], [260 * p, 0.08, 0.6], [520 * p, 0.05, 0.3]]);
    }
    for (const t of [0.38, 0.5]) { modes(d, sr, t, [[rand(2400, 2800), 0.04, 0.25], [rand(4100, 4600), 0.02, 0.12], [300, 0.04, 0.4]]); hiss(d, sr, t, 0.006, 0.4, new Biquad("hp", 2000, 0.7, sr), x => Math.exp(-x / 0.001)); }
    return finish(d);
  },
  // a hammer on a nail in timber
  hammer(sr) {
    const d = new Float32Array(Math.floor(sr * 0.3));
    hiss(d, sr, 0, 0.008, 0.8, new Biquad("hp", 1500, 0.7, sr), x => Math.exp(-x / 0.0012));
    const p = rand(0.92, 1.08);
    modes(d, sr, 0, [[2650 * p, 0.05, 0.35], [4380 * p, 0.03, 0.2], [6100 * p, 0.015, 0.1]]);            // the nail's ring
    modes(d, sr, 0, [[240 * p, 0.07, 0.8], [560 * p, 0.045, 0.45], [980 * p, 0.03, 0.25]]);               // the beam it goes into
    return finish(d);
  },
  // coins: two or three, clinking together
  coin(sr) {
    const d = new Float32Array(Math.floor(sr * 0.6));
    const n = 2 + Math.floor(Math.random() * 2);
    for (let k = 0; k < n; k++) {
      const t = k * rand(0.05, 0.11), f = rand(2300, 3500);
      modes(d, sr, t, [[f, 0.22, 0.5], [f * 2.76, 0.12, 0.3], [f * 5.4, 0.06, 0.18], [f * 1.51, 0.15, 0.15]]);
      hiss(d, sr, t, 0.004, 0.25, new Biquad("hp", 4000, 0.7, sr), x => Math.exp(-x / 0.0008));
    }
    return finish(d, 0.6);
  },
  // a spade into earth: the scrape of the blade, the crunch of the soil, the thump of the foot driving it
  dig(sr) {
    const d = new Float32Array(Math.floor(sr * 0.5));
    hiss(d, sr, 0, 0.14, 0.45, new Biquad("bp", rand(2600, 4200), 1.2, sr), x => Math.min(1, x / 0.02) * Math.exp(-x / 0.06));
    crackles(d, sr, 0.03, 0.2, 220, 0.35, 600, 2500);
    hiss(d, sr, 0.04, 0.25, 0.6, new Biquad("lp", 500, 0.7, sr), x => Math.exp(-x / 0.06));
    modes(d, sr, 0.03, [[rand(85, 110), 0.08, 0.7]]);
    return finish(d);
  },
  // a saw through timber: the teeth rasping, rising and falling with the stroke
  saw(sr) {
    const L = 0.55, d = new Float32Array(Math.floor(sr * L)), bp = new Biquad("bp", rand(1800, 2600), 1.4, sr), bp2 = new Biquad("bp", rand(3800, 4600), 2, sr);
    let ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, k = Math.sin(Math.PI * t / L), rate = 70 + 90 * k;
      ph += rate / sr; const tooth = (ph % 1) < 0.15 ? Math.random() * 2 - 1 : (Math.random() * 2 - 1) * 0.15;
      d[i] = (bp.run(tooth) + bp2.run(tooth) * 0.5) * k ** 1.5;
    }
    return finish(d, 0.8);
  },
  // a drop into still water: the bubble's note, rising quickly as it closes, and a little hiss of the surface
  plop(sr) {
    const d = new Float32Array(Math.floor(sr * 0.25));
    bubble(d, sr, 0, rand(420, 620), rand(2.2, 3.0), 0.05, 1);
    hiss(d, sr, 0, 0.05, 0.25, new Biquad("lp", 1800, 0.7, sr), x => Math.exp(-x / 0.012));
    return finish(d, 0.7);
  },
  // something thrown or thrashing in the water: the slap of it, a spray falling back, and a string of bubbles
  splash(sr) {
    const d = new Float32Array(Math.floor(sr * 0.75));
    hiss(d, sr, 0, 0.09, 0.9, new Biquad("lp", 900, 0.6, sr), x => Math.exp(-x / 0.02));
    hiss(d, sr, 0.01, 0.6, 0.55, new Biquad("bp", rand(1800, 2600), 0.5, sr), x => Math.min(1, x / 0.015) * Math.exp(-x / 0.14));
    modes(d, sr, 0, [[rand(90, 130), 0.05, 0.5]]);
    for (let k = 0; k < 7; k++) bubble(d, sr, rand(0.02, 0.45), rand(500, 1400), rand(1.6, 2.6), rand(0.02, 0.05), rand(0.2, 0.55));
    // (the spray, pattering back down)
    crackles(d, sr, 0.08, 0.45, 70, 0.3, 2500, 7000);
    return finish(d, 0.85);
  },
  // an oar's blade going in at the catch: the soft plunge of it, the water closing over it in a gurgle, and the swirl
  // it leaves as it's pulled through — low and wet, nothing like a splash
  oarDip(sr) {
    const d = new Float32Array(Math.floor(sr * 0.9));
    hiss(d, sr, 0, 0.06, 0.7, new Biquad("lp", rand(420, 600), 0.8, sr), x => Math.min(1, x / 0.006) * Math.exp(-x / 0.025));
    modes(d, sr, 0.004, [[rand(70, 95), 0.06, 0.35]]);
    for (let k = 0; k < 9; k++) bubble(d, sr, rand(0.01, 0.3), rand(260, 700), rand(1.4, 2.1), rand(0.03, 0.07), rand(0.15, 0.45));
    // (the swirl, pulled along under the blade: a low churning hiss that swells and fades)
    const bp = new Biquad("bp", 650, 0.6, sr);
    hiss(d, sr, 0.05, 0.75, 0.32, { run: x => { return bp.run(x); } }, x => Math.sin(Math.PI * Math.min(1, x / 0.75)) * (0.7 + 0.3 * Math.sin(x * 37)));
    return finish(d, 0.55);
  },
  // the blade lifted out: water running off it, and drops pattering back
  oarDrip(sr) {
    const d = new Float32Array(Math.floor(sr * 1.0));
    hiss(d, sr, 0, 0.35, 0.18, new Biquad("bp", rand(1500, 2400), 0.7, sr), x => Math.exp(-x / 0.1));
    let t = 0.02; while ((t += -Math.log(1 - Math.random()) / (26 * Math.exp(-t * 3))) < 0.9) bubble(d, sr, t, rand(900, 2600), rand(1.5, 2.4), rand(0.008, 0.02), rand(0.08, 0.3) * Math.exp(-t * 2.2));
    return finish(d, 0.35);
  },
  // the water along a hull as it goes: a long, low, uneven wash, made to loop
  wash(sr) {
    const L = 4, n = Math.floor(sr * L), d = new Float32Array(n), lp = new Biquad("lp", 700, 0.6, sr), bp = new Biquad("bp", 1400, 0.5, sr);
    let g = 0.5, gt = 0.5;
    for (let i = 0; i < n; i++) { if (i % 2400 === 0) gt = rand(0.3, 1); g += (gt - g) * 0.0006; const w = Math.random() * 2 - 1; d[i] = (lp.run(w) * 0.9 + bp.run(w) * 0.25 * g) * g; }
    // (and now and then the lap of a wave against the planks)
    for (let k = 0; k < 6; k++) { const t = rand(0.1, L - 0.4); hiss(d, sr, t, 0.25, 0.5, new Biquad("lp", 500, 0.7, sr), x => Math.sin(Math.PI * Math.min(1, x / 0.25))); modes(d, sr, t + 0.02, [[rand(110, 160), 0.04, 0.15]]); }
    const xf = Math.floor(sr * 0.5); for (let i = 0; i < xf; i++) { const k = i / xf; d[i] = d[i] * k + d[n - xf + i] * (1 - k); }
    const out = d.subarray(0, n - xf); let m = 0; for (const v of out) m = Math.max(m, Math.abs(v)); for (let i = 0; i < out.length; i++) out[i] *= 0.9 / (m || 1);
    return out;
  },
  // meat or fish over the fire: the fat spitting into the coals — a hiss that swells and falls, and pops in it
  sizzle(sr) {
    const L = 1.4, d = new Float32Array(Math.floor(sr * L)), hp = new Biquad("hp", 2500, 0.7, sr), bp = new Biquad("bp", 5200, 0.6, sr);
    for (let i = 0; i < d.length; i++) { const t = i / sr, env = Math.sin(Math.PI * Math.min(1, t / L)) * (0.75 + 0.25 * Math.sin(t * 23)); const w = Math.random() * 2 - 1; d[i] = (hp.run(w) * 0.5 + bp.run(w) * 0.5) * env; }
    crackles(d, sr, 0.02, L - 0.1, 30, 0.6, 1500, 5000);
    return finish(d, 0.5);
  },
  // up or down a wooden ladder: boots on the rungs, the timber knocking under them
  ladder(sr) {
    const d = new Float32Array(Math.floor(sr * 1.3));
    for (let k = 0; k < 4; k++) { const t = k * rand(0.26, 0.32); modes(d, sr, t, [[rand(140, 190), 0.07, 0.8], [rand(380, 520), 0.03, 0.3]]); hiss(d, sr, t, 0.05, 0.25, new Biquad("bp", rand(900, 1400), 0.8, sr), x => Math.exp(-x / 0.012)); }
    return finish(d, 0.6);
  },
  // a hull run up on the shallows: the keel grinding over sand and stones, and the planks' dull knock
  scrape(sr) {
    const d = new Float32Array(Math.floor(sr * 0.8));
    hiss(d, sr, 0, 0.6, 0.6, new Biquad("lp", 900, 0.7, sr), x => Math.min(1, x / 0.03) * Math.exp(-x / 0.25));
    crackles(d, sr, 0.02, 0.5, 60, 0.35, 600, 2500);
    modes(d, sr, 0, [[rand(85, 110), 0.12, 0.9], [rand(180, 230), 0.06, 0.4]]);
    return finish(d, 0.8);
  },
  // drinking: two or three swallows — the water's own little glug, and the throat's soft knock under it
  gulp(sr) {
    const d = new Float32Array(Math.floor(sr * 1.1)), n = 2 + Math.floor(Math.random() * 2);
    for (let k = 0; k < n; k++) {
      const t = k * rand(0.3, 0.38);
      bubble(d, sr, t, rand(220, 320), rand(1.8, 2.4), 0.06, 0.6);
      bubble(d, sr, t + 0.03, rand(500, 700), rand(1.5, 2), 0.03, 0.25);
      modes(d, sr, t + 0.05, [[rand(70, 95), 0.05, 0.8]]);
      hiss(d, sr, t, 0.08, 0.12, new Biquad("bp", 1200, 0.8, sr), x => Math.exp(-x / 0.03));
    }
    return finish(d, 0.6);
  },
  // ---- loading a flintlock, step by step: iron, steel and brass, worked by hand ----
  // the cock drawn back to half cock (or on to full): the tumbler going round under the mainspring, a stiff turn and
  // its notch catching — iron on iron, small and hard, the lock plate ringing a little with it
  halfcock(sr) {
    const d = new Float32Array(Math.floor(sr * 0.35));
    slide(d, sr, 0, 0.05, rand(2100, 2600), 0.25, t => 1 - t, 0);
    metal(d, sr, 0.05 + rand(0, 0.015), rand(1900, 2300), 1, 0.035, 14, 1.2);
    return finish(d, 0.6);
  },
  cock(sr) {
    const d = new Float32Array(Math.floor(sr * 0.4));
    slide(d, sr, 0, 0.08, rand(1900, 2300), 0.3, t => 1 - t * 0.6, 0);
    metal(d, sr, 0.02, rand(2300, 2700), 0.6, 0.03, 10, 1.2);
    metal(d, sr, 0.08 + rand(0, 0.02), rand(1700, 2050), 1, 0.045, 16, 1.1);
    return finish(d, 0.72);
  },
  // fine powder shaken from the flask into the pan: the brass spout's tick on the steel, and a soft dry hiss of grains
  prime(sr) {
    const d = new Float32Array(Math.floor(sr * 0.45));
    metal(d, sr, 0, rand(3200, 3800), 0.35, 0.02, 8, 1.3);
    hiss(d, sr, 0.03, 0.3, 0.45, new Biquad("bp", 5200, 1.2, sr), x => Math.min(1, x / 0.04) * Math.exp(-x / 0.16));
    crackles(d, sr, 0.04, 0.28, 160, 0.16, 4000, 9000);
    return finish(d, 0.42);
  },
  // the steel snapped down over the pan: a hard clack of iron on iron, the frizzen spring behind it
  frizzen(sr) {
    const d = new Float32Array(Math.floor(sr * 0.32));
    slide(d, sr, 0, 0.025, rand(2600, 3000), 0.3, t => 1, 0);
    metal(d, sr, 0.025, rand(1300, 1600), 1, 0.06, 16, 1);
    return finish(d, 0.75);
  },
  // the charge poured down the barrel: a run of grains, hollow, rung by the long iron tube
  powder(sr) {
    const L = 0.7, d = new Float32Array(Math.floor(sr * L));
    hiss(d, sr, 0, 0.6, 0.55, new Biquad("bp", 3800, 0.9, sr), x => Math.min(1, x / 0.05) * Math.exp(-x / 0.35));
    crackles(d, sr, 0.02, 0.55, 220, 0.14, 3000, 8000);
    // (the barrel answering it: a faint ring of the tube under the grains, rubbed rather than struck)
    slide(d, sr, 0.02, 0.6, rand(420, 480), 0.12, t => Math.exp(-t * 2), 0);
    return finish(d, 0.42);
  },
  // the ball let go at the muzzle: a tap of lead on the iron, then the ball rolling and knocking down the bore — the
  // whole barrel rumbling with it — and the soft stop at the bottom
  ball(sr) {
    const d = new Float32Array(Math.floor(sr * 0.65));
    metal(d, sr, 0, rand(1500, 1800), 0.55, 0.03, 12, 0.8);
    slide(d, sr, 0.02, 0.36, rand(380, 460), 0.55, t => 0.6 + t * 0.6, 0.6);
    let t = 0.04; for (let i = 0; i < 6; i++) { metal(d, sr, t, rand(700, 950) * (1 - i * 0.04), 0.18 * (1 - i * 0.1), 0.02, 8, 0.7); t += rand(0.04, 0.06); }
    hiss(d, sr, t + 0.02, 0.03, 0.6, new Biquad("lp", 700, 0.7, sr), x => Math.exp(-x / 0.01));
    modes(d, sr, t + 0.02, [[rand(150, 180), 0.04, 0.4]]);
    return finish(d, 0.55);
  },
  // the ramrod drawn from its pipes: steel sliding through brass, a long rough ring rising as it comes faster, and the
  // last of it leaving the pipe with a tick
  rodOut(sr) {
    const L = 0.55, d = new Float32Array(Math.floor(sr * L));
    slide(d, sr, 0, L * 0.9, rand(1050, 1250), 1, t => Math.sin(Math.PI * Math.min(1, t * 1.1)) * (0.6 + t * 0.6));
    metal(d, sr, L * 0.88, rand(2000, 2400), 0.4, 0.03, 10, 1.1);
    return finish(d, 0.55);
  },
  // and put back: in, the long slide falling, and the rod home in the last pipe with a knock
  rodIn(sr) {
    const L = 0.5, d = new Float32Array(Math.floor(sr * L));
    slide(d, sr, 0, L * 0.85, rand(1000, 1200), 1, t => Math.sin(Math.PI * Math.min(1, t)) * (1 - t * 0.4));
    metal(d, sr, L * 0.84, rand(900, 1100), 0.8, 0.05, 14, 0.9);
    return finish(d, 0.55);
  },
  // the rod rammed home on the ball: the rod's iron end struck down on the lead, deep in the barrel — a dull knock,
  // the long tube ringing round it, and the rod scraping as it comes back up for the next
  ram(sr) {
    const d = new Float32Array(Math.floor(sr * 0.45));
    slide(d, sr, 0, 0.07, rand(450, 520), 0.5, t => 1 - t * 0.3, 0.4);
    hiss(d, sr, 0.07, 0.03, 0.55, new Biquad("lp", 900, 0.7, sr), x => Math.exp(-x / 0.008));
    modes(d, sr, 0.07, [[rand(170, 210), 0.06, 0.7]]);
    metal(d, sr, 0.07, rand(430, 500), 0.55, 0.12, 12, 0.6);
    slide(d, sr, 0.16, 0.2, rand(450, 520), 0.35, t => Math.sin(Math.PI * t), 0.3);
    return finish(d, 0.62);
  },
  // ---- a gun's drill ----
  // the wet sponge thrust down the bore and drawn back: wool scrubbing on the bronze, the tube booming faintly round
  // it, and the hiss of the last sparks put out
  sponge(sr) {
    const L = 1.0, d = new Float32Array(Math.floor(sr * L)), bp = new Biquad("bp", 500, 1.2, sr), lp = new Biquad("lp", 1800, 0.7, sr);
    for (let i = 0; i < d.length; i++) { const t = i / sr, k = Math.sin(Math.PI * t / L) ** 1.5 * (0.7 + 0.3 * Math.sin(t * TAU * 2.4)); bp.set("bp", 380 + 420 * Math.sin(Math.PI * t / L), 1.2, sr); d[i] = lp.run(bp.run(Math.random() * 2 - 1)) * k; }
    modes(d, sr, 0.05, [[rand(140, 170), 0.35, 0.12], [rand(390, 430), 0.25, 0.06]]);
    hiss(d, sr, 0.35, 0.4, 0.12, new Biquad("hp", 3500, 0.7, sr), x => Math.exp(-x / 0.15));
    return finish(d, 0.5);
  },
  // the rammer's head driven down on the charge: a deep, dead thud, the long bronze tube ringing round it, wood knocking
  gunRam(sr) {
    const d = new Float32Array(Math.floor(sr * 0.9));
    slide(d, sr, 0, 0.12, rand(220, 260), 0.35, t => 1 - t * 0.5, 0.2);
    modes(d, sr, 0.12, [[rand(70, 90), 0.12, 1], [rand(150, 175), 0.07, 0.45]]);
    hiss(d, sr, 0.12, 0.05, 0.6, new Biquad("lp", 700, 0.7, sr), x => Math.exp(-x / 0.012));
    metal(d, sr, 0.12, rand(160, 190), 0.4, 0.35, 12, 0.5);
    modes(d, sr, 0.125, [[rand(600, 760), 0.02, 0.25]]);
    return finish(d, 0.75);
  },
  // the gun run back up to its place: the crew heaving at the wheels — iron tyres grinding on the ground, the axle
  // creaking, the trail scraping
  runOut(sr) {
    const L = 1.3, d = new Float32Array(Math.floor(sr * L)), lp = new Biquad("lp", 260, 0.8, sr), bp = new Biquad("bp", 1100, 6, sr);
    for (let i = 0; i < d.length; i++) { const t = i / sr, k = Math.min(1, t / 0.15) * Math.min(1, (L - t) / 0.3), g = 0.6 + 0.4 * Math.sin(t * TAU * 5.3); d[i] = lp.run(Math.random() * 2 - 1) * k * g * 2.2; }
    for (let i = 0, n = 2 + Math.floor(Math.random() * 2); i < n; i++) { const t0 = rand(0.1, L - 0.4); for (let j = 0; j < sr * 0.25 && t0 * sr + j < d.length; j++) { const t = j / sr; d[Math.floor(t0 * sr) + j] += bp.run(Math.random() * 2 - 1) * Math.sin(Math.PI * t / 0.25) * 0.5; } }
    crackles(d, sr, 0, L, 30, 0.25, 800, 4000);
    return finish(d, 0.6);
  },
  // the vent pricked through the cartridge with the wire, and powder poured in from the horn
  prick(sr) {
    const d = new Float32Array(Math.floor(sr * 0.75));
    slide(d, sr, 0, 0.12, rand(2400, 2900), 0.5, t => Math.sin(Math.PI * t), 0.6);
    hiss(d, sr, 0.25, 0.45, 0.35, new Biquad("bp", 4200, 1.2, sr), x => Math.min(1, x / 0.05) * Math.exp(-x / 0.3));
    crackles(d, sr, 0.25, 0.4, 120, 0.15, 3000, 9000);
    return finish(d, 0.45);
  },
  // the plug bayonet fixed: the blade's grip pushed into the muzzle — steel scraping into iron — and seated hard
  fixBayonet(sr) {
    const L = 0.6, d = new Float32Array(Math.floor(sr * L));
    metal(d, sr, 0, rand(2600, 3000), 0.4, 0.04, 10, 1.2);
    slide(d, sr, 0.04, 0.38, rand(700, 820), 0.9, t => Math.sin(Math.PI * Math.min(1, t * 1.2)) * (1 - t * 0.5));
    metal(d, sr, 0.43, rand(900, 1050), 1, 0.07, 16, 0.9);
    return finish(d, 0.7);
  },
  // and twisted out again: a grind, a long pull, and free
  unfixBayonet(sr) {
    const L = 0.55, d = new Float32Array(Math.floor(sr * L));
    slide(d, sr, 0, 0.12, rand(650, 760), 0.8, t => 1, 0.8);
    slide(d, sr, 0.12, 0.34, rand(720, 840), 0.85, t => Math.sin(Math.PI * t) + 0.3);
    metal(d, sr, 0.46, rand(2200, 2600), 0.35, 0.05, 10, 1.2);
    return finish(d, 0.65);
  },
  // ---- the bow and the crossbow, loading ----
  // an arrow drawn from the quiver: the shaft rubbing up past the others, the fletching's whisper
  quiver(sr) {
    const L = 0.38, d = new Float32Array(Math.floor(sr * L)), bp = new Biquad("bp", 2400, 1.1, sr);
    for (let i = 0; i < d.length; i++) { const t = i / sr, u = t / L; bp.set("bp", 1800 + 2600 * u, 1.1, sr); d[i] = bp.run(Math.random() * 2 - 1) * Math.sin(Math.PI * u) ** 1.5; }
    crackles(d, sr, 0.02, 0.3, 50, 0.25, 1500, 4000);
    return finish(d, 0.45);
  },
  // the nock pressed onto the string: a small hard click, and the string's faint thrum
  nock(sr) {
    const d = new Float32Array(Math.floor(sr * 0.25));
    hiss(d, sr, 0, 0.006, 0.8, new Biquad("hp", 2500, 0.7, sr), x => Math.exp(-x / 0.0015));
    modes(d, sr, 0.002, [[rand(180, 230), 0.08, 0.12], [rand(1700, 2100), 0.015, 0.3]]);
    return finish(d, 0.55);
  },
  // the bow drawn: the limbs creaking as they bend, the string stretching under the fingers
  drawBow(sr) {
    const L = 0.7, d = new Float32Array(Math.floor(sr * L)), bp = new Biquad("bp", 600, 4, sr);
    for (let i = 0; i < d.length; i++) { const t = i / sr, u = t / L; bp.set("bp", 380 + 420 * u, 5, sr); d[i] = bp.run(Math.random() * 2 - 1) * Math.min(1, u * 4) * (1 - u * 0.5) * 0.5; }
    let t = 0.05; while ((t += rand(0.04, 0.11)) < L - 0.1) modes(d, sr, t, [[rand(320, 520), 0.025, 0.25 * rand(0.4, 1)]]);
    return finish(d, 0.4);
  },
  // the windlass wound: a pawl clicking over the ratchet, the cord taking up, the steel prod groaning
  crank(sr) {
    const L = 0.55, d = new Float32Array(Math.floor(sr * L));
    // (the pawl over the ratchet: each click a little iron strike, the cord creaking and the prod groaning under them)
    for (let t = 0.01; t < L - 0.03; t += rand(0.055, 0.075)) metal(d, sr, t, rand(2300, 2800), 0.6, 0.02, 9, 1.2);
    slide(d, sr, 0, L, rand(300, 360), 0.25, t => Math.min(1, t * 6), 0);
    hiss(d, sr, 0, L, 0.08, new Biquad("bp", 500, 2, sr), x => Math.min(1, x / 0.05));
    return finish(d, 0.5);
  },
  // the string caught on the nut: a solid clack of horn and steel
  latch(sr) {
    const d = new Float32Array(Math.floor(sr * 0.3));
    metal(d, sr, 0, rand(950, 1150), 1, 0.05, 14, 0.9);
    modes(d, sr, 0, [[rand(140, 180), 0.05, 0.4]]);
    return finish(d, 0.7);
  },
  // a bolt laid in the groove: wood tapped on wood, a little slide
  boltLay(sr) {
    const d = new Float32Array(Math.floor(sr * 0.3));
    modes(d, sr, 0, [[rand(600, 800), 0.03, 0.5], [rand(1500, 1800), 0.02, 0.25]]);
    hiss(d, sr, 0.03, 0.15, 0.25, new Biquad("bp", 2200, 1.2, sr), x => Math.exp(-x / 0.05));
    return finish(d, 0.45);
  },
  // a musket ball going by close: not a whistle but a short, rough flutter of torn air — a round ball tumbles — that
  // drops in pitch as it passes and is gone
  whiz(sr) {
    const L = rand(0.22, 0.3), d = new Float32Array(Math.floor(sr * L)), bp = new Biquad("bp", 2400, 2.2, sr), f0 = rand(2200, 2900), wob = rand(55, 80);
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, u = t / L, env = Math.min(1, u / 0.18) * Math.pow(1 - u, 1.6) * (0.75 + 0.25 * Math.sin(TAU * wob * t));
      bp.set("bp", f0 * (1 - 0.62 * u), 2.2, sr); d[i] = bp.run(Math.random() * 2 - 1) * env;
    }
    return finish(d, 0.7);
  },
  // a ball into the earth beside you: a dull, heavy thud, and the spatter of soil and grit thrown up
  thunk(sr) {
    const d = new Float32Array(Math.floor(sr * 0.7));
    modes(d, sr, 0, [[rand(60, 80), 0.07, 1], [rand(130, 170), 0.04, 0.5]]);
    hiss(d, sr, 0, 0.12, 0.7, new Biquad("lp", 1400, 0.8, sr), x => Math.exp(-x / 0.03));
    crackles(d, sr, 0.04, 0.45, 70, 0.3, 1500, 5000);
    return finish(d, 0.8);
  },
  // a rod's line swished through the air as it's cast or lifted: a thin rising and falling whistle of air
  swish(sr) {
    const L = 0.35, d = new Float32Array(Math.floor(sr * L)), bp = new Biquad("bp", 1200, 3, sr);
    for (let i = 0; i < d.length; i++) { const t = i / sr, k = Math.sin(Math.PI * t / L) ** 2; bp.set("bp", 900 + 2600 * k, 3, sr); d[i] = bp.run(Math.random() * 2 - 1) * k; }
    return finish(d, 0.6);
  },
  // into your pack, and out of it: the flap lifted, the thing sliding against canvas and leather, the buckle's clink
  packIn(sr) {
    const d = new Float32Array(Math.floor(sr * 0.5));
    hiss(d, sr, 0, 0.12, 0.45, new Biquad("bp", rand(1400, 2200), 0.7, sr), x => Math.sin(Math.PI * Math.min(1, x / 0.12)) ** 2);
    hiss(d, sr, 0.1, 0.22, 0.6, new Biquad("bp", rand(500, 900), 0.6, sr), x => Math.sin(Math.PI * Math.min(1, x / 0.22)));
    modes(d, sr, rand(0.28, 0.33), [[rand(180, 260), 0.04, 0.5], [rand(520, 700), 0.02, 0.2]]);
    if (Math.random() < 0.6) modes(d, sr, rand(0.36, 0.42), [[rand(3200, 3800), 0.05, 0.12], [rand(5200, 6000), 0.03, 0.06]]);
    return finish(d, 0.75);
  },
  packOut(sr) {
    const d = new Float32Array(Math.floor(sr * 0.45));
    if (Math.random() < 0.6) modes(d, sr, 0, [[rand(3200, 3800), 0.05, 0.12], [rand(5200, 6000), 0.03, 0.06]]);
    hiss(d, sr, 0.03, 0.2, 0.55, new Biquad("bp", rand(600, 1000), 0.6, sr), x => Math.sin(Math.PI * Math.min(1, x / 0.2)));
    hiss(d, sr, 0.18, 0.16, 0.5, new Biquad("bp", rand(1800, 2800), 0.7, sr), x => Math.sin(Math.PI * Math.min(1, x / 0.16)) ** 2);
    return finish(d, 0.75);
  },
  // ---- the campaign's table: a map of parchment, a quill, a seal, and what comes in from outside ----
  // the map handled: stiff old paper lifted and laid down — a dry crackle over a soft rush
  parchment(sr) {
    const L = rand(0.35, 0.5), d = new Float32Array(Math.floor(sr * L));
    hiss(d, sr, 0, L, 0.35, new Biquad("bp", rand(2400, 3600), 0.6, sr), x => Math.sin(Math.PI * Math.min(1, x / L)) ** 1.5);
    hiss(d, sr, 0, L, 0.25, new Biquad("lp", 900, 0.6, sr), x => Math.sin(Math.PI * Math.min(1, x / L)));
    crackles(d, sr, 0.02, L - 0.06, 70, 0.6, 2500, 7500);
    return finish(d, 0.7);
  },
  // a quill across paper: three or four strokes, each a dry scratch with the nib's catch in it
  quill(sr) {
    const d = new Float32Array(Math.floor(sr * 0.9)); let t = 0.02;
    for (let k = 0, n = 3 + Math.floor(Math.random() * 2); k < n; k++) {
      const len = rand(0.08, 0.2), bp = new Biquad("bp", rand(3500, 6000), 2.2, sr);
      hiss(d, sr, t, len, 0.6, bp, x => Math.sin(Math.PI * Math.min(1, x / len)) * (0.6 + 0.4 * Math.sin(x * rand(90, 160))));
      crackles(d, sr, t, len, 90, 0.35, 4000, 9000);
      t += len + rand(0.04, 0.12);
    }
    return finish(d, 0.55);
  },
  // the seal pressed into the wax: a soft knock of the brass on the table through the paper, and the squeeze
  seal(sr) {
    const d = new Float32Array(Math.floor(sr * 0.45));
    modes(d, sr, 0.01, [[rand(110, 140), 0.06, 0.9], [rand(260, 320), 0.035, 0.4], [rand(700, 900), 0.012, 0.15]]);
    hiss(d, sr, 0.0, 0.03, 0.5, new Biquad("lp", 1500, 0.7, sr), x => Math.exp(-x / 0.006));
    hiss(d, sr, 0.03, 0.25, 0.18, new Biquad("bp", rand(500, 800), 1.2, sr), x => Math.min(1, x / 0.05) * Math.exp(-x / 0.08));
    return finish(d, 0.75);
  },
  // the regiment's drum beating the march: a calfskin head and its snares — a flam, a short roll, and the beats
  drum(sr) {
    const d = new Float32Array(Math.floor(sr * 1.6)), p = rand(0.95, 1.05);
    const hit = (t, a) => {
      modes(d, sr, t, [[175 * p, 0.12, 0.9 * a], [282 * p, 0.07, 0.5 * a], [395 * p, 0.05, 0.3 * a], [520 * p, 0.03, 0.2 * a]]);
      hiss(d, sr, t, 0.18, 0.55 * a, new Biquad("hp", 2600, 0.7, sr), x => Math.exp(-x / 0.05));
      hiss(d, sr, t, 0.01, 0.6 * a, new Biquad("bp", 1800, 0.8, sr), x => Math.exp(-x / 0.002));
    };
    hit(0, 0.45); hit(0.03, 1);                                                    // (the flam)
    for (let k = 0; k < 7; k++) hit(0.3 + k * 0.045, 0.35 + k * 0.05);             // (the roll)
    hit(0.66, 1); hit(1.0, 0.8); hit(1.2, 0.9);
    return finish(d, 0.8);
  },
  // a church bell tolling: a bronze bell's partials — the hum an octave under, the minor third that makes it a bell,
  // the fifth, the nominal — each dying at its own pace, the low ones longest
  bell(sr) {
    const L = 4.5, d = new Float32Array(Math.floor(sr * L)), f = rand(290, 380);
    modes(d, sr, 0, [[f * 0.5, 2.6, 0.55], [f, 1.9, 0.7], [f * 1.19, 1.5, 0.5], [f * 1.5, 1.1, 0.35], [f * 2, 0.9, 0.45], [f * 2.5, 0.6, 0.25], [f * 3.01, 0.45, 0.2], [f * 4.1, 0.3, 0.12]]);
    hiss(d, sr, 0, 0.02, 0.4, new Biquad("bp", f * 6, 1.5, sr), x => Math.exp(-x / 0.004));     // (the clapper's strike)
    return finish(d, 0.7);
  },
  // a column of foot on the road, going by: thirty pairs of shoes in step on gravel — each tread a dull thud and the
  // crunch of stones under it, not quite together, the ranks behind a little later and softer — and the clink of
  // what they carry, tin cups, buckles, the bayonets' scabbards knocking, as the column swells past and goes
  march(sr) {
    const L = 2.6, d = new Float32Array(Math.floor(sr * L)), step = rand(0.5, 0.56);
    for (let t = 0.06; t < L - 0.25; t += step) {
      for (let m = 0; m < 30; m++) {
        const tm = t + rand(-0.045, 0.055) + m * 0.0016, a = rand(0.14, 0.34) * (1 - m / 45);
        hiss(d, sr, tm, 0.07, a, new Biquad("lp", rand(260, 480), 0.8, sr), x => Math.exp(-x / 0.014));
      }
      crackles(d, sr, t - 0.02, 0.13, 380, 0.16, 1400, 5200);                                        // (the gravel)
    }
    for (let k = 0; k < 16; k++) metal(d, sr, rand(0.05, L - 0.3), rand(1900, 3600), rand(0.05, 0.12), 0.025, 8, 1.1);   // (tin and brass)
    for (let i = 0; i < d.length; i++) d[i] *= 0.45 + 0.55 * Math.sin(Math.PI * i / d.length);          // (coming by, and going)
    return finish(d, 0.8);
  },
  // a troop of horse at the trot: a dozen horses, each with its own two-beat — the hooves coming down in pairs — the
  // drumming of them together, and the tack shaken with every stride
  trot(sr) {
    const L = 2.4, d = new Float32Array(Math.floor(sr * L)), H = [0, 1, 2, 3].map(() => RECIPES.hoof(sr));
    for (let h = 0; h < 12; h++) {
      const per = rand(0.3, 0.36), ph = rand(0, per), a = rand(0.25, 0.55) * (1 - h / 20);
      for (let t = ph; t < L - 0.35; t += per) for (const off of [0, rand(0.012, 0.03)]) {
        const src = H[Math.floor(Math.random() * 4)], i0 = Math.floor((t + off) * sr), g = a * rand(0.7, 1);
        for (let i = 0; i < src.length && i0 + i < d.length; i++) d[i0 + i] += src[i] * g;
      }
    }
    for (let k = 0; k < 14; k++) metal(d, sr, rand(0.05, L - 0.3), rand(1700, 2700), rand(0.06, 0.14), 0.03, 10, 1.2);
    for (let i = 0; i < d.length; i++) d[i] *= 0.5 + 0.5 * Math.sin(Math.PI * i / d.length);
    return finish(d, 0.8);
  },
  // a ship getting under way: the canvas let fall and filling with a soft heavy whump, then shivering in the wind
  // until it's sheeted home, the rigging creaking as it takes the strain, and the water beginning at the bow
  sail(sr) {
    const L = 2.8, d = new Float32Array(Math.floor(sr * L));
    hiss(d, sr, 0.05, 0.5, 1, new Biquad("lp", 170, 0.9, sr), x => Math.min(1, x / 0.02) * Math.exp(-x / 0.12));            // (the whump)
    const fl = new Biquad("bp", rand(380, 620), 1.1, sr), fr = rand(9, 13);
    for (let i = Math.floor(0.12 * sr); i < d.length; i++) { const t = i / sr; d[i] += fl.run(Math.random() * 2 - 1) * 0.5 * Math.exp(-(t - 0.12) / 0.7) * (0.4 + 0.6 * Math.abs(Math.sin(TAU * fr * t * 0.5))); }
    // (the rope and the wood: a groan of stick and slip, a block's sheave turning)
    for (let k = 0; k < 3; k++) slide(d, sr, rand(0.4, 1.9), rand(0.25, 0.45), rand(180, 320), 0.35, t => Math.sin(Math.PI * t), 0.3);
    hiss(d, sr, 0.3, L - 0.3, 0.35, new Biquad("lp", 1100, 0.6, sr), x => Math.min(1, x / 1.2) * (0.7 + 0.3 * Math.sin(x * 2.4)));     // (the bow wave)
    return finish(d, 0.75);
  },
  // a purse emptied on the table and counted: coins tumbling out onto wood and on each other, then a few laid in stacks
  purse(sr) {
    const d = new Float32Array(Math.floor(sr * 1.3));
    hiss(d, sr, 0, 0.05, 0.4, new Biquad("lp", 700, 0.8, sr), x => Math.exp(-x / 0.012));                         // (the leather purse set down)
    let t = 0.04; for (let k = 0; k < 16; k++) { metal(d, sr, t, rand(2800, 5200), rand(0.25, 0.6) * (1 - k / 24), 0.04, 12, 1.3); t += rand(0.008, 0.05) * (k < 10 ? 1 : 2.5); }
    for (let k = 0; k < 3; k++) metal(d, sr, 0.8 + k * rand(0.1, 0.15), rand(3000, 4200), 0.35, 0.05, 12, 1.2);            // (the stacks)
    return finish(d, 0.7);
  },
  // the siege lines begun: spades into the earth, many of them, a little way off — the bite, the heave, the throw
  spades(sr) {
    const L = 2.4, d = new Float32Array(Math.floor(sr * L));
    for (let k = 0; k < 14; k++) {
      const t = rand(0.02, L - 0.4), a = rand(0.3, 0.7);
      metal(d, sr, t, rand(900, 1500), a * 0.25, 0.02, 8, 0.8);                                                            // (the blade on a stone)
      hiss(d, sr, t, 0.12, a, new Biquad("bp", rand(500, 900), 1.2, sr), x => Math.exp(-x / 0.03));                         // (the bite)
      crackles(d, sr, t + rand(0.18, 0.3), 0.18, 160, 0.25 * a, 800, 3000);                                                // (the earth thrown)
    }
    return finish(d, 0.7);
  },
  // the room the campaign is planned in: a fire low in the hearth (no clock: its ticking wore on players), made long
  // enough to loop without being heard to
  room(sr) {
    const L = 8, X = 0.4, n = Math.floor(sr * (L + X)), d = new Float32Array(n);
    const lp = new Biquad("lp", 420, 0.5, sr), hp = new Biquad("hp", 120, 0.5, sr); let flick = 0;
    for (let i = 0; i < n; i++) { const t = i / sr; flick += (Math.random() - 0.5) * 0.002; flick *= 0.9995; d[i] = hp.run(lp.run(Math.random() * 2 - 1)) * Math.max(0.03, 0.1 + flick * 10 + 0.04 * Math.sin(t * TAU * 0.19)); }
    crackles(d, sr, 0, L + X, 6, 0.28, 1800, 7000);
    crackles(d, sr, 0, L + X, 1.2, 0.5, 800, 2600);
    // (the seam: the end folded into the start)
    const xf = Math.floor(sr * X), N = n - xf; for (let i = 0; i < xf; i++) { const k = i / xf; d[i] = d[i] * k + d[N + i] * (1 - k); }
    const out = d.subarray(0, N);
    let m = 0; for (const v of out) m = Math.max(m, Math.abs(v)); for (let i = 0; i < out.length; i++) out[i] *= 0.85 / (m || 1);
    return out;
  },
  // the wind over open country, heard from up on the heights: a steady breath that rises into a gust and falls away
  // again, the gusts with a low roar under them. Made long enough to loop without being heard to.
  wind(sr) {
    const L = 12, X = 0.8, n = Math.floor(sr * (L + X)), d = new Float32Array(n);
    const bp = new Biquad("bp", 500, 0.6, sr), lp = new Biquad("lp", 160, 0.5, sr), p1 = rand(0, TAU), p2 = rand(0, TAU); let gust = 0.5;
    for (let i = 0; i < n; i++) {
      if (i % 256 === 0) { const t = i / sr; gust = Math.max(0.08, 0.5 + 0.28 * Math.sin(t * TAU * 2 / L + p1) + 0.16 * Math.sin(t * TAU * 5 / L + p2) + 0.06 * Math.sin(t * TAU * 11 / L)); bp.set("bp", 260 + gust * 560, 0.55, sr); }
      const w = Math.random() * 2 - 1;
      d[i] = bp.run(w) * (0.2 + gust * 0.8) + lp.run(w) * gust * gust * 1.4;
    }
    const xf = Math.floor(sr * X), N = n - xf; for (let i = 0; i < xf; i++) { const k = i / xf; d[i] = d[i] * k + d[N + i] * (1 - k); }
    const out = d.subarray(0, N); let m = 0; for (const v of out) m = Math.max(m, Math.abs(v)); for (let i = 0; i < out.length; i++) out[i] *= 0.85 / (m || 1);
    return out;
  },
  // the sea on a shore: a low wash always, and the waves coming in one after another — each a swell rising, breaking
  // in a broad rush, and the foam hissing back down the sand. Made long enough to loop without being heard to.
  surf(sr) {
    const L = 14, X = 2.5, n = Math.floor(sr * (L + X)), d = new Float32Array(n);
    const bed = new Biquad("lp", 260, 0.5, sr); for (let i = 0; i < n; i++) d[i] = bed.run(Math.random() * 2 - 1) * (0.35 + 0.1 * Math.sin(i / sr * TAU / 7));
    for (let t = rand(0.2, 1.2); t < L; t += rand(3.6, 5.4)) {
      const a = rand(0.7, 1);
      hiss(d, sr, t, 1.6, a * 0.7, new Biquad("lp", 380, 0.6, sr), x => Math.pow(Math.min(1, x / 1.4), 2));                                       // the swell
      hiss(d, sr, t + 1.3, 2.8, a * 0.9, new Biquad("bp", rand(900, 1400), 0.5, sr), x => Math.min(1, x / 0.12) * Math.exp(-x / 0.9));          // it breaks
      hiss(d, sr, t + 1.6, 3.2, a * 0.35, new Biquad("hp", 2600, 0.6, sr), x => Math.min(1, x / 0.5) * Math.exp(-x / 1.4));                      // the foam going back
    }
    const xf = Math.floor(sr * X), N = n - xf; for (let i = 0; i < xf; i++) { const k = i / xf; d[i] = d[i] * k + d[N + i] * (1 - k); }
    const out = d.subarray(0, N); let m = 0; for (const v of out) m = Math.max(m, Math.abs(v)); for (let i = 0; i < out.length; i++) out[i] *= 0.85 / (m || 1);
    return out;
  },
  // guns far off, beyond the hills: low thumps that roll on, one after another
  guns(sr) {
    const L = 3.2, d = new Float32Array(Math.floor(sr * L)); let t = 0.02;
    for (let k = 0, n = 2 + Math.floor(Math.random() * 3); k < n; k++) {
      hiss(d, sr, t, 1.6, rand(0.7, 1), new Biquad("lp", rand(90, 140), 0.8, sr), x => Math.min(1, x / 0.01) * Math.exp(-x / 0.35));
      hiss(d, sr, t + 0.25, 1.4, 0.35, new Biquad("lp", 70, 0.7, sr), x => Math.min(1, x / 0.2) * Math.exp(-x / 0.5));
      t += rand(0.35, 0.8);
    }
    return finish(d, 0.85);
  },
  // a fire burning: a light thing — the soft breath of the flames drawing, a faint hiss of sap, and over it the
  // crackle, many small dry ticks and now and then a snap; a knot pops once in a while. (It was a heavy roar once,
  // more furnace than campfire.) Made long enough to loop without being heard to.
  fire(sr) {
    const L = 8, n = Math.floor(sr * L), d = new Float32Array(n);
    const lp = new Biquad("lp", 560, 0.5, sr), hp = new Biquad("hp", 150, 0.5, sr), sap = new Biquad("hp", 4800, 0.7, sr); let flick = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      flick += (Math.random() - 0.5) * 0.002; flick *= 0.9995;
      d[i] += hp.run(lp.run(Math.random() * 2 - 1)) * Math.max(0.04, 0.17 + flick * 14 + 0.06 * Math.sin(t * TAU * 0.23) + 0.03 * Math.sin(t * TAU * 0.61));
      d[i] += sap.run(Math.random() * 2 - 1) * 0.014 * (1 + 0.6 * Math.sin(t * TAU * 0.37));
    }
    crackles(d, sr, 0, L, 17, 0.5, 2200, 8500);
    crackles(d, sr, 0, L, 2.5, 0.95, 900, 3200);
    let t = 0; while ((t += -Math.log(1 - Math.random()) / 0.35) < L - 0.1) modes(d, sr, t, [[rand(220, 460), 0.018, rand(0.12, 0.3)]]);
    // (the end folded into the start, so the loop has no seam)
    const xf = Math.floor(sr * 0.4); for (let i = 0; i < xf; i++) { const k = i / xf; d[i] = d[i] * k + d[n - xf + i] * (1 - k); }
    const out = d.subarray(0, n - xf);
    let m = 0; for (const v of out) m = Math.max(m, Math.abs(v)); for (let i = 0; i < out.length; i++) out[i] *= 0.9 / (m || 1);
    return out;
  },
};
const VARIANTS = { saw: 3, chop: 6, fellStart: 2, crash: 3, pickup: 5, build: 2, hammer: 5, coin: 4, dig: 4, fire: 1, plop: 4, splash: 3, oarDip: 4, oarDrip: 3, wash: 1, scrape: 2, sizzle: 3, ladder: 2, swish: 2, packIn: 4, packOut: 4, gulp: 3,
  whiz: 3, thunk: 3, halfcock: 3, cock: 3, prime: 3, frizzen: 3, powder: 2, ball: 3, rodOut: 2, rodIn: 2, ram: 4,
  quiver: 3, nock: 3, drawBow: 3, crank: 4, latch: 3, boltLay: 3, fixBayonet: 3, unfixBayonet: 2,
  parchment: 4, quill: 3, seal: 2, drum: 2, bell: 2, guns: 2, march: 3, trot: 2, sail: 2, purse: 3, spades: 2, room: 1, wind: 1, surf: 1, hoof: 8, snort: 3, tack: 4, neigh: 4, horseScream: 3, horseFall: 2 };
// (every recipe needs its count above, or it's made no times and never heard: anything left out gets two)
for (const k in RECIPES) VARIANTS[k] ??= 2;

// ---------------------------------------------------------------------------
const made = {};
function ac() { const a = window.__foresterAC; if (a && a.state === "suspended") a.resume(); return a || null; }
// (a horse's own voice, recorded: its whinny, its scream when it's hit, its snort — art/horse/<name>_NN.ogg; loaded the
//  first time one's wanted, and the made one played till they're in, or if they never come)
// (and the field's close sounds the same way, from art/foley: a ball whizzing past, a ball or an arrow into earth or
//  wood, a blade through the air, a hoofbeat, a horse going down, and a blow landing on a man — the last with no made
//  one, so silent till it's loaded)
const RECORDED = { neigh: [5, "horse"], horseScream: [4, "horse"], snort: [4, "horse"],
  whiz: [3, "foley"], thunk: [4, "foley"], swish: [4, "foley"], hoof: [6, "foley"], horseFall: [2, "foley"], blow: [5, "foley"],
  // (the woodman's, the house's and the water's; the third number lifts each to the loudness of the made one it
  //  stands for — a recording's peaks are sharper, so it was put down quieter to keep them under full scale)
  chop: [6, "foley", 1.29], hammer: [6, "foley", 1.55], dig: [5, "foley", 2.84], crash: [3, "foley", 1.38], fellStart: [2, "foley", 1.02],
  coin: [4, "foley", 1.68], purse: [2, "foley", 1.01], splash: [3, "foley", 1.72], plop: [3, "foley", 3.29], build: [2, "foley", 1.54],
  packIn: [2, "foley", 1.79], packOut: [2, "foley", 1.51], fire: [2, "foley", 3.85],
  // (a musket loaded: the lock, the pan, the charge, the ball and the rod; and the campaign's paper and quill)
  cock: [2, "foley", 1.95], frizzen: [2, "foley", 1.69], prime: [3, "foley"], powder: [2, "foley"], ball: [3, "foley", 1.23], ram: [4, "foley", 1.11],
  rodOut: [2, "foley"], rodIn: [2, "foley"], parchment: [3, "foley", 1.54], quill: [3, "foley"], pickup: [4, "foley", 1.11],
  // (the campaign's map: a column marching, horse at the trot, a ship making sail, guns beyond the hills, the siege
  //  lines dug; and the wind over the heights and the surf, going round)
  march: [3, "foley"], trot: [2, "foley", 2.46], sail: [2, "foley"], guns: [2, "foley"], spades: [2, "foley"], surf: [2, "foley"], wind: [2, "foley"],
  // (the bayonet fixed and pulled, the bow and the crossbow made ready, the oars, a ladder climbed, a hull aground, a
  //  horse's harness)
  fixBayonet: [3, "foley", 0.67], unfixBayonet: [2, "foley", 1.56], quiver: [4, "foley", 0.74], drawBow: [4, "foley", 0.86],
  crank: [3, "foley", 0.89], latch: [3, "foley", 1.15], boltLay: [3, "foley", 1.26], oarDip: [3, "foley", 0.63], oarDrip: [2, "foley", 0.36],
  ladder: [3, "foley", 1.34], scrape: [3, "foley", 1.42], tack: [3, "foley", 0.77],
  // (a drink, meat on the fire, and the water along a hull — that one made to go round)
  gulp: [2, "foley", 1.12], sizzle: [3, "foley", 0.88], wash: [2, "foley", 3.16],
  // (the battle at sea's, which have no made ones: round shot into a hull and into the sea, a ship going down, and the
  //  sea and the wind in the rigging, made to go round — silent till they're in)
  hullHit: [4, "foley"], shotSplash: [4, "foley"], sink: [2, "foley"], sea: [2, "foley"],
  // (a siege's: round shot into a stone wall, and a stretch of it coming down)
  wallHit: [3, "foley", 2.2], wallFall: [3, "foley", 1.4],
  // (things that came down to the tree's crash before: a beast shot, a ladder thrown down, a rock broken, logs put on
  //  the pile, a timber house or a palisade smashed)
  animalFall: [2, "foley", 1.44], ladderFall: [3, "foley", 1.38], rockBreak: [3, "foley", 2.62], logsDrop: [3, "foley", 2.35], timberFall: [3, "foley", 2.58],
  // (the campaign room's hearth: a log fire in a stone fireplace, recorded close, made to go round)
  room: [2, "foley", 3.5],
  // (the field's hand-work: seed cast onto the dug earth, a bush picked over by hand, frozen moss torn up — each its own,
  //  where they were all one "picked something up")
  sow: [6, "foley", 0.89], pluck: [6, "foley", 2.08], moss: [5, "foley", 1.74], chink: [4, "foley", 2.31],
  // (a building site laid out — its corner stakes driven in with a mallet — and furniture set down in a house)
  stake: [5, "foley", 1.56], furnish: [5, "foley", 1.79], kickEarth: [3, "foley", 1.68],
  // (round shot slamming into the earth — it was an arrow into wood)
  ballEarth: [4, "foley"],
  // (things taken up that aren't cloth in the hand: the ledger, a stone off the cobbles, the axe out of the block)
  ledgerUp: [3, "foley", 1.84], whittle: [4, "foley", 0.85], matsDrop: [3, "foley", 3], rodCast: [6, "foley"], stoneUp: [3, "foley", 2.26], axeUp: [5, "foley", 0.76],
  // (the wax seal on a letter: a brass seal pressed down through the paper onto the desk)
  seal: [3, "foley", 3.5],
  // (the church bell: audio.js's recordings, levelled to the made one here)
  bell: [2, "sfx", 1.1],
  // (a pickaxe on stone, the smith's hammer on his anvil, a tool's handle snapping: they were a sword's clang)
  pick: [7, "foley", 1.6], anvil: [3, "foley", 0.87], toolBreak: [3, "foley", 1.27], quench: [3, "foley", 0.77], burn: [3, "foley", 0.62],
  // (the hunt's beasts: a boar's grunt as it charges and its squeal when it's struck, a red deer's bark of alarm)
  boar: [4, "foley", 0.58], boarHurt: [3, "foley", 0.71], deerBark: [4, "foley", 0.42],
  // (a horse's shoes on cobbles and on a bridge's planks, cut stroke by stroke from a horse walking on each)
  hoofStone: [8, "foley", 3.59], hoofWood: [8, "foley", 1.32],
  // (a palisade on fire: a roaring blaze of logs, made to go round)
  blaze: [2, "foley"],
  // (a sickle through ripe rye, cut stroke by stroke from a long take of reaping)
  reap: [8, "foley", 0.48],
  // (a grenade's fuse fizzing — cut in pieces from two long takes, to lay one over the next as it burns)
  fuse: [8, "foley", 0.91],
  // (a gun's crew: the bore sponged and the charge rammed, the vent pricked and primed, and the gun run back up to its
  //  place on its wheels)
  runOut: [3, "foley", 0.88], prick: [2, "foley", 0.46], sponge: [3, "foley", 0.84], gunRam: [3, "foley", 1.06],
  // (the two smallest clicks — a flintlock to half cock, an arrow's nock onto the string — cut from takes of several)
  halfcock: [4, "foley", 1.6], nock: [2, "foley", 0.92],
  // (a hand saw through a log, cut stroke by stroke from a long take of sawing)
  saw: [10, "foley", 0.47],
  // (a herring gull crying over the harbour, as loud as the woods' crow)
  gull: [5, "foley", 0.079],
  // (the woods': a buzzard mewing as it wheels overhead, and a flock of small birds bursting out of a bush)
  buzzard: [2, "foley", 0.115], flush: [3, "foley", 0.256],
  // (a swimmer's stroke, cut from a long take of breaststroke)
  swim: [8, "foley", 2.39],
  // (a chest's heavy lid lifted on its hinges, and let fall)
  chestOpen: [3, "foley", 0.94], chestShut: [2, "foley", 0.83],
  // (a crate from the muster opened: the crowbar under the lid and the nails drawn, the lid thrown down, the straw
  //  lifted out, and the crate jolted on the floor before it gives)
  cratePry: [3, "foley", 0.8], crateLid: [2, "foley", 1.0], crateStraw: [3, "foley", 0.72], crateJolt: [3, "foley", 0.92],
  // (the Wide World's beasts, each its own voice — levelled against the horse's neigh, the elephant and the lion loudest)
  elephant: [3, "foley", 0.9], lion: [3, "foley", 0.53], tiger: [3, "foley", 0.67], bear: [3, "foley", 0.38], wolfHowl: [3, "foley", 0.4], monkey: [3, "foley", 0.63], camel: [3, "foley", 0.44], bison: [3, "foley", 0.56], moose: [3, "foley", 0.43], reindeer: [3, "foley", 0.57], zebra: [3, "foley", 0.45], goat: [3, "foley", 0.46], fox: [3, "foley", 0.41], penguin: [3, "foley", 0.55] }, heard = {}, hearing = {};
// (how much louder a sound's recordings are played than its made ones: 1 till they're heard)
const lift = name => heard[name] ? (RECORDED[name][2] || 1) : 1;
// (and against the rest of the game's sound, as Peacekeeper's are levelled: the work and the things handled about 3 dB
//  under your own shot, the small ones a few under that — measured offline; audio.js, LV)
const TRIM = { chop: 1.4, hammer: 1.4, dig: 0.78, coin: 2.1, pickup: 2.1 };
function recorded(a, name) {
  if (heard[name]) return heard[name];
  if (!hearing[name]) { hearing[name] = true; const list = [], [n, dir] = RECORDED[name];
    for (let i = 0; i < n; i++) fetch(new URL(`../art/${dir}/${name}_${String(i).padStart(2, "0")}.ogg`, import.meta.url)).then(r => r.ok ? r.arrayBuffer() : Promise.reject())
      .then(b => a.decodeAudioData(b)).then(b => { list.push(b); if (list.length >= 2) heard[name] = list; }).catch(() => {}); }
  return null;
}
function bufs(name) {
  const a = ac(); if (!a) return null;
  if (RECORDED[name]) { const r = recorded(a, name); if (r) return r; if (!RECIPES[name]) return null; }
  if (made[name]) return made[name];
  const sr = a.sampleRate, list = [];
  for (let i = 0; i < VARIANTS[name]; i++) {
    const d = RECIPES[name](sr), b = a.createBuffer(1, d.length, sr); b.getChannelData(0).set(d); list.push(b);
  }
  return made[name] = list;
}
let lastIdx = {};
// a sound played: how loud, a little higher or lower each time, and from where (quieter far off, to one side,
// its top lost in the trees) — or right beside you
// (sounds with no made one, sent for with the first sound played, so they're in by the time they're wanted)
const EARLY = ["rodCast", "matsDrop", "whittle", "ledgerUp", "stoneUp", "axeUp", "ballEarth", "sow", "pluck", "moss", "chink", "stake", "furnish", "kickEarth", "animalFall", "ladderFall", "rockBreak", "logsDrop", "timberFall", "pick", "anvil", "toolBreak", "quench", "burn", "boar", "boarHurt", "deerBark", "reap", "fuse", "blow", "gull", "buzzard", "flush", "swim", "chestOpen", "chestShut"]; let early = false;
function play(name, { vol = 1, rate = [0.95, 1.05], at = null, reach = 50 } = {}) {
  const a = ac(), out = window.__foresterBus; if (!a || !out) return;
  if (!early) { early = true; for (const n of EARLY) recorded(a, n); }
  const list = bufs(name); if (!list) return;
  let i = Math.floor(Math.random() * list.length); if (list.length > 1 && i === lastIdx[name]) i = (i + 1) % list.length; lastIdx[name] = i;
  const src = a.createBufferSource(); src.buffer = list[i]; src.playbackRate.value = rand(rate[0], rate[1]);
  vol *= lift(name) * (TRIM[name] || 1);
  const g = a.createGain(); g.gain.value = vol;
  src.connect(g);
  let last = g;
  const G = window.__G, S = window.__space;
  if (at && G && G.player) {
    const p = G.player.pos, dx = at.x - p.x, dz = at.z - p.z, dist = Math.hypot(dx, dz);
    const k = Math.max(0, 1 - dist / reach) ** 1.5; if (k <= 0.005) return;
    g.gain.value = vol * k;
    // (from where it is, as every placed sound in the game: to its side of the view, late by its distance, its top
    //  dulled by the air, and partly the echo of the place — audio.js, route)
    if (S) { g.connect(S.route(a, dist, S.panOf(at), out, { len: list[i].duration + 2 })); src.onended = () => { try { g.disconnect(); } catch (e) {} }; src.start(); return; }
    const yaw = G.player.yaw, pan = a.createStereoPanner();
    pan.pan.value = Math.max(-0.85, Math.min(0.85, (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / (dist || 1)));
    const lp = a.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 12000 - Math.min(1, dist / reach) * 9500;
    g.connect(pan); pan.connect(lp); last = lp;
  }
  last.connect(out);
  // (let go of when it's done: left plugged in, every hoofbeat and footfall's gain, panner and filter were worked on for
  //  the rest of the game)
  src.onended = () => { try { last.disconnect(); } catch (e) {} };
  src.start();
}
let fireSrc = null, FIRE_AT = null, washSrc = null, seaSrc = null, seaHits = [], blazeSrc = null, roomSrc = null, outSrc = {};
let HOOVES = [];
// (the campaign's drum, beaten on the recorded side drum's strokes (audio.js's, art/sfx/snare_*) as the made one is: a
//  flam, a short roll, three beats — false till they're in)
const DRUM_PAT = [[0, 0.45], [0.03, 1], ...[0, 1, 2, 3, 4, 5, 6].map(k => [0.3 + k * 0.045, 0.35 + k * 0.05]), [0.66, 1], [1.0, 0.8], [1.2, 0.9]], DRUM_REC = 0.58;
function drumRec(vol) {
  const a = ac(), out = window.__foresterBus, R = window.__sfxRec; if (!a || !out || !R) return false;
  const t = a.currentTime + 0.01; if (!R("snare", out, vol * DRUM_REC * DRUM_PAT[0][1], t, [0.97, 1.03])) return false;
  for (const [dt, k] of DRUM_PAT.slice(1)) R("snare", out, vol * DRUM_REC * k, t + dt + Math.random() * 0.006, [0.97, 1.03]);
  return true;
}
export const FOLEY = {
  play,
  // a horse's hooves, its snorting and its tack, from where it is — hoofbeats kept to so many a second over the whole
  //  field, so a charge of thirty is a drumming and not a jam (the nearest are heard; the rest are already a roar)
  // (surf: the ground it comes down on, as a world's surfaceAt tells it — iron on stone, a knock on timber, a splash in
  //  water, and turf for the rest)
  hoof(at, vol = 0.6, surf = null) { const t = performance.now(); HOOVES = HOOVES.filter(q => t - q < 1000); if (HOOVES.length > 26) return; HOOVES.push(t);
    const k = surf === "stone" ? "hoofStone" : surf === "wood" ? "hoofWood" : null;
    if (surf === "water" || surf === "marsh") { play("splash", { vol: vol * 0.45, at, reach: 50, rate: [1.1, 1.35] }); return; }
    if (k && !heard[k]) bufs(k);
    play(k && heard[k] ? k : "hoof", { vol, at, reach: 70, rate: [0.88, 1.12] }); },
  snort: (at, vol = 0.5) => play("snort", { vol, at, reach: 35, rate: [0.9, 1.12] }),
  neigh: (at, vol = 0.6) => play("neigh", { vol, at, reach: 80, rate: [0.92, 1.08] }),
  horseScream: (at, vol = 0.7) => play("horseScream", { vol, at, reach: 60, rate: [0.92, 1.1] }),
  horseFall: (at, vol = 0.8) => play("horseFall", { vol, at, reach: 50, rate: [0.9, 1.05] }),
  tack: (at, vol = 0.3) => play("tack", { vol, at, reach: 18, rate: [0.92, 1.1] }),
  chop: (at, vol = 0.8) => play("chop", { vol, at, rate: [0.9, 1.1] }),
  // the sound of other people at work, from where they are, timed to the blow in what they're doing
  work(actors) {
    const G = window.__G; if (!G || !G.player || !ac()) return;
    const p = G.player.pos;
    for (const a of actors) {
      const P = a.person; if (!P || !P.clipNow || !a.root.visible || a === G.player) continue;
      const dx = a.pos.x - p.x, dz = a.pos.z - p.z; if (dx * dx + dz * dz > 45 * 45) { a._wph = null; continue; }
      const clip = (P.clipNow() || "").toLowerCase(), ph = P.clipPhase(), prev = a._wph, prevClip = a._wclip;
      a._wph = ph; a._wclip = clip;
      if (prev == null || prevClip !== clip) continue;
      const crossed = x => prev <= ph ? prev < x && ph >= x : prev < x || ph >= x;
      const at = { x: a.pos.x, z: a.pos.z };
      if (clip === "chop" && crossed(0.5)) play("chop", { vol: 0.7, at, rate: [0.9, 1.1] });
      else if (clip === "hammer" && crossed(0.6)) play("hammer", { vol: 0.6, at, rate: [0.92, 1.1] });
      else if (clip === "dig" && crossed(0.32)) play("dig", { vol: 0.55, at });
      else if (clip === "saw" && (crossed(0.02) || crossed(0.52))) play("saw", { vol: 0.45, at, rate: [0.9, 1.1] });
    }
  },
  plop: (at, vol = 0.5) => play("plop", { vol, at, reach: 30, rate: [0.85, 1.2] }),
  splash: (at, vol = 0.7) => play("splash", { vol, at, reach: 45, rate: [0.85, 1.15] }),
  oarDip: (at, vol = 0.5) => play("oarDip", { vol, at, reach: 40, rate: [0.9, 1.1] }),
  oarDrip: (at, vol = 0.35) => play("oarDrip", { vol, at, reach: 25, rate: [0.9, 1.15] }),
  sizzle: (at, vol = 0.45) => play("sizzle", { vol, at, reach: 20, rate: [0.9, 1.1] }),
  ladder: (vol = 0.5) => play("ladder", { vol, rate: [0.92, 1.08] }),
  scrape: (at, vol = 0.7) => play("scrape", { vol, at, reach: 40, rate: [0.9, 1.1] }),
  // the wash along the hull of the boat you're in, as loud as she's going fast (0 to 1)
  wash(k) {
    const a = ac(), out = window.__foresterBus; if (!a || !out) return;
    if (k > 0.01 && !washSrc) { const s = a.createBufferSource(); const w = bufs("wash"); s.buffer = w[Math.floor(Math.random() * w.length)]; s.loop = true; const g = a.createGain(); g.gain.value = 0; s.connect(g); g.connect(out); s.start(); washSrc = { s, g, lift: lift("wash") }; }
    if (!washSrc) return;
    // (begun on the made wash before the recordings came in: crossed over to a recorded one now they have)
    if (washSrc.lift === 1 && heard.wash && k > 0.01) { const o = washSrc; o.g.gain.setTargetAtTime(0, a.currentTime, 0.4); setTimeout(() => { try { o.s.stop(); } catch (e) {} }, 2000); washSrc = null; return this.wash(k); }
    washSrc.g.gain.setTargetAtTime(0.32 * Math.min(1, k) * washSrc.lift, a.currentTime, 0.3);
    washSrc.s.playbackRate.setTargetAtTime(0.85 + 0.3 * Math.min(1, k), a.currentTime, 0.5);
    if (k <= 0.01) { const w = washSrc; washSrc = null; setTimeout(() => { try { w.s.stop(); } catch (e) {} }, 1500); }
  },
  // the battle at sea: its sounds sent for before they're wanted; the sea and the rigging round you (k: 0 lets it go);
  //  a shot striking home, or into the water, at loudness vol (no more than a few at once: a broadside's thirty balls
  //  are a handful of crashes and not a roar of them)
  preload(names) { for (const n of names) bufs(n); },
  // (a recording, if it's in, played after a moment: false, and asked for, if it isn't — for uisfx.js's screens)
  rec(name, vol = 0.5, after = 0, rate = [0.93, 1.07]) { if (!heard[name]) { bufs(name); return false; } after > 0 ? setTimeout(() => play(name, { vol, rate }), after * 1000) : play(name, { vol, rate }); return true; },
  // something come down: kind one of EARLY's, from where it is
  fall: (kind, at = null, vol = 1) => play(kind, { vol, at, reach: 70, rate: [0.9, 1.1] }),
  // a blow at something close: kind "pick", "anvil" or "toolBreak"
  strike: (kind, at = null, vol = 0.8) => play(kind, { vol, at, reach: 40, rate: [0.92, 1.08] }),
  // a beast's cry, heard a good way off: kind "boar", "boarHurt" or "deerBark"
  beast: (kind, at, vol = 0.8, reach = 70) => { if (!heard[kind]) { bufs(kind); return; } play(kind, { vol, at, reach, rate: [0.92, 1.08] }); },
  // a gull overhead, crying: heard a long way over the water
  gull: (at, vol = 1) => play("gull", { vol, at, reach: 140, rate: [0.92, 1.1] }),
  // a bird of the woods heard from where it is: "buzzard" (high overhead, carrying far) or "flush" (wings out of a bush)
  bird: (kind, at, vol = 1) => play(kind, { vol, at, reach: kind === "buzzard" ? 180 : 90, rate: [0.93, 1.07] }),
  // a town's wall struck by round shot, or its gate; and either coming down (silent till their recordings are in)
  wallHit: (at, vol = 0.8, gate = false) => play(gate ? "hullHit" : "wallHit", { vol: gate ? vol * 0.9 : vol, at, reach: 160, rate: [0.9, 1.1] }),
  wallFall: (at, vol = 1, gate = false) => play(gate ? "hullHit" : "wallFall", { vol: gate ? vol * 1.2 : vol, at, reach: 260, rate: gate ? [0.8, 0.9] : [0.92, 1.05] }),
  sea(k) {
    const a = ac(), out = window.__foresterBus; if (!a || !out) return;
    if (k > 0.01 && !seaSrc && heard.sea) { const s = a.createBufferSource(); s.buffer = heard.sea[Math.floor(Math.random() * heard.sea.length)]; s.loop = true; const g = a.createGain(); g.gain.value = 0; s.connect(g); g.connect(out); s.start(0, Math.random() * s.buffer.duration); seaSrc = { s, g }; }
    if (!seaSrc) { if (k > 0.01) bufs("sea"); return; }
    seaSrc.g.gain.setTargetAtTime(0.4 * Math.min(1, k), a.currentTime, 0.8);
    if (k <= 0.01) { const w = seaSrc; seaSrc = null; setTimeout(() => { try { w.s.stop(); } catch (e) {} }, 3000); }
  },
  // a great fire nearby (k: how loud, 0 to 1, as near and as big as it is): to be told every frame it burns — let
  //  go by itself, fading, once it isn't (so a battle that ends with the palisade alight doesn't leave it roaring)
  blaze(k) {
    const a = ac(), out = window.__foresterBus; if (!a || !out) return;
    if (!blazeSrc) { if (k < 0.01) return; if (!heard.blaze) { bufs("blaze"); return; }
      const s = a.createBufferSource(); s.buffer = heard.blaze[Math.floor(Math.random() * heard.blaze.length)]; s.loop = true; const g = a.createGain(); g.gain.value = 0; s.connect(g); g.connect(out); s.start(0, Math.random() * s.buffer.duration);
      blazeSrc = { s, g, until: 0 };
      const watch = () => { const b = blazeSrc; if (!b || b.s !== s) return; if (performance.now() > b.until) { g.gain.setTargetAtTime(0, a.currentTime, 0.6); blazeSrc = null; setTimeout(() => { try { s.stop(); } catch (e) {} }, 3000); return; } setTimeout(watch, 250); };
      setTimeout(watch, 250); }
    blazeSrc.until = performance.now() + 400;
    blazeSrc.g.gain.setTargetAtTime(0.9 * Math.min(1, k), a.currentTime, 0.5);
  },
  struck(kind, vol) { const t = performance.now(); seaHits = seaHits.filter(q => t - q < 600); if (seaHits.length >= 5 || vol < 0.03) return; seaHits.push(t); play(kind, { vol, rate: [0.88, 1.1] }); },
  gulp: (vol = 0.5) => play("gulp", { vol, rate: [0.92, 1.08] }),
  swish: (vol = 0.35) => play("swish", { vol, rate: [0.85, 1.2] }),
  // (a fishing rod cast or lifted: its own whippy swish of line through the air — the swish is a blade's)
  cast: (vol = 0.35) => heard.rodCast ? play("rodCast", { vol, rate: [0.9, 1.12] }) : (bufs("rodCast"), play("swish", { vol, rate: [0.85, 1.2] })),
  // (a weapon swung, for audio.js's whoosh: the recorded swish once it's in — true — or nothing, and the made whoosh)
  swishRec: vol => { if (!heard.swish) { bufs("swish"); return false; } play("swish", { vol, rate: [0.9, 1.12] }); return true; },
  whiz: (vol = 0.55) => play("whiz", { vol, rate: [0.9, 1.12] }),
  // a step of loading (see the recipes): at a place, or in your own hands
  load: (step, at = null, vol = 0.55, small = false) => RECIPES[step] && play(step, { vol, at, reach: 25, rate: small ? [1.12, 1.25] : [0.94, 1.06] }),
  // the campaign's sounds, beside you (parchment, quill, seal, drum, bell, guns, march, trot, sail, purse, spades)
  cmp: (name, vol = 0.5) => { if (name === "drum" && drumRec(vol)) return; RECIPES[name] && play(name, { vol, rate: name === "bell" ? [0.97, 1.03] : [0.92, 1.08] }); },
  thunk: (at, vol = 0.7) => play("thunk", { vol, at, reach: 40, rate: [0.85, 1.15] }),
  // a blow landing on a man: the dull weight of it through his coat
  blow: (at, vol = 0.7) => play("blow", { vol, at, reach: 30, rate: [0.88, 1.12] }),
  // (a fist landing, for audio.js's punch: the recorded blow once it's in — true — or nothing, and the made thump)
  blowRec: (at, vol) => { if (!heard.blow) { bufs("blow"); return false; } play("blow", { vol, at, reach: 40, rate: [0.95, 1.15] }); return true; },
  packIn: (vol = 0.45) => play("packIn", { vol, rate: [0.9, 1.1] }),
  packOut: (vol = 0.45) => play("packOut", { vol, rate: [0.9, 1.1] }),
  fellStart: (at, vol = 1) => play("fellStart", { vol, at, reach: 60, rate: [0.92, 1.06] }),
  crash: (vol = 1, at = null) => play("crash", { vol, at, reach: 70, rate: [0.85, 1.05] }),
  fire(on) {
    const a = ac(), out = window.__foresterBus; if (!a || !out) return;
    if (on && !fireSrc) {
      const fb = bufs("fire"), s = a.createBufferSource(); s.buffer = fb[Math.floor(Math.random() * fb.length)]; s.loop = true;
      const fl = lift("fire");
      const g = a.createGain(); g.gain.value = 0;
      s.connect(g); g.connect(out); s.start(); fireSrc = { s, g };
      // (the fire is where it is: loud beside it, a murmur across the clearing, gone further off)
      const near = () => {
        const G = window.__G, f = fireSrc && fireSrc.g === g; if (!f) return;
        let k = 1;
        if (FIRE_AT && G && G.player && !G.player.seated) { const dd = Math.hypot(G.player.pos.x - FIRE_AT.x, G.player.pos.z - FIRE_AT.z); k = Math.max(0, Math.min(1, 1 - (dd - 3) / 40)) ** 1.4; }
        g.gain.setTargetAtTime(0.22 * fl * k, a.currentTime, 0.4);
        setTimeout(near, 300);
      };
      if (!FIRE_AT) import("./woods.js").then(m => { FIRE_AT = m.FIRE || null; }).catch(() => {});
      near();
    } else if (!on && fireSrc) {
      const f = fireSrc; fireSrc = null; f.g.gain.cancelScheduledValues(a.currentTime); f.g.gain.setTargetAtTime(0, a.currentTime, 0.3); setTimeout(() => { try { f.s.stop(); } catch (e) {} }, 2000);
    }
  },
  // the campaign's room, under the map while it's open: the hearth, quietly
  room(on) {
    const a = ac(), out = window.__foresterBus; if (!a || !out) return;
    if (on && !roomSrc) {
      const rb = bufs("room"), s = a.createBufferSource(); s.buffer = rb[Math.floor(Math.random() * rb.length)]; s.loop = true;
      const g = a.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(0.13 * lift("room"), a.currentTime, 0.8);
      s.connect(g); g.connect(out); s.start(); roomSrc = { s, g };
    } else if (!on && roomSrc) {
      const f = roomSrc; roomSrc = null; f.g.gain.cancelScheduledValues(a.currentTime); f.g.gain.setTargetAtTime(0, a.currentTime, 0.3); setTimeout(() => { try { f.s.stop(); } catch (e) {} }, 2000);
    }
  },
  // the land seen close on the campaign's map: the wind over it, and the surf where the sea's in view — each as loud
  //  as it's given (0 to 1), eased to it; both silent, they're let go
  outdoors(windK = 0, seaK = 0) {
    const a = ac(), out = window.__foresterBus; if (!a || !out) return;
    for (const [name, k, top] of [["wind", windK, 0.11], ["surf", seaK, 0.13]]) {
      let S = outSrc[name];
      if (k > 0.01 && !S) { const s = a.createBufferSource(); s.buffer = bufs(name)[0]; s.loop = true; const g = a.createGain(); g.gain.value = 0; s.connect(g); g.connect(out); s.start(0, Math.random() * 6); S = outSrc[name] = { s, g, k: -1 }; }
      if (!S) continue;
      if (Math.abs(S.k - k) > 0.01) { S.k = k; S.g.gain.setTargetAtTime(k * top, a.currentTime, 0.6); }
      if (k <= 0.01 && !S.stopping) { S.stopping = setTimeout(() => { if (outSrc[name] === S) { try { S.s.stop(); } catch (e) {} delete outSrc[name]; } }, 4000); }
      else if (k > 0.01 && S.stopping) { clearTimeout(S.stopping); S.stopping = null; }
    }
  },
  // the first Forester's blips, swapped for these (in this game only)
  install(S) {
    if (!S || S.__foley) return; S.__foley = true;
    S.chop = () => play("chop", { vol: 0.75, rate: [0.9, 1.1] });
    S.treeFall = (v = 1) => play("crash", { vol: 0.9 * Math.min(1.2, v || 1), rate: v < 0.6 ? [1.1, 1.3] : [0.85, 1.05] });
    S.pickup = () => play("pickup", { vol: 0.32, rate: [0.9, 1.15] });
    S.build = () => play("build", { vol: 0.7 });
    S.hammer = () => play("hammer", { vol: 0.55, rate: [0.92, 1.08] });
    S.coin = () => play("coin", { vol: 0.38 });
    S.dig = () => play("dig", { vol: 0.62 });
    // (the rest of the first Forester's chip-tune sounds: not in this game — a beep on every button, square-wave birds,
    //  a buzzing insect loop. Each is something real here, or nothing)
    S.click = () => {};                      // (the screens' own sounds are uisfx.js)
    for (const k of ["hover", "open", "close", "deny", "craft"]) S[k] = () => {};
    S.swingFist = () => window.__audio && window.__audio.whoosh && window.__audio.whoosh(0.22, false);
    S.swing = () => window.__audio && window.__audio.whoosh && window.__audio.whoosh(0.35, true);
    S.bird = () => {};                       // (the woods' own birds are the ambience's)
    S.crow = () => window.__ambience && window.__ambience.crowNear();
    S.owl = () => { const A = window.__audio, G = window.__G; if (A && A.owl && G && G.player) { const a = Math.random() * 6.28, d = 25 + Math.random() * 30; A.owl({ x: G.player.pos.x + Math.cos(a) * d, z: G.player.pos.z + Math.sin(a) * d }); } };
    const insOld = S.insectLoop; S.insectLoop = on => { window.__ambience && window.__ambience.crickets(on); if (insOld && !on) try { insOld(false); } catch (e) {} };
    S.timberCrack = () => { const A = window.__audio, G = window.__G; if (A && A.frostCrack && G && G.player) { const a = Math.random() * 6.28, d = 30 + Math.random() * 50; A.frostCrack({ x: G.player.pos.x + Math.cos(a) * d, z: G.player.pos.z + Math.sin(a) * d }); } }; S.bell = S.bell || (() => {});
    const fireOld = S.fireLoop;
    S.fireLoop = on => { if ((window.FSET || {}).ambient === false) on = false; FOLEY.fire(on); if (fireOld && !on) try { fireOld(false); } catch (e) {} };
  },
  // (worked out ahead, a little at a time, so the first blow of an axe isn't late)
  warm() { const names = Object.keys(RECIPES); let i = 0; const step = () => { if (!ac()) return setTimeout(step, 2000); if (i < names.length) { bufs(names[i++]); setTimeout(step, 50); } }; step(); },
};
window.__foley = FOLEY;
export { RECIPES };
