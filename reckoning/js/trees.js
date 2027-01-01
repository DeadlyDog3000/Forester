// ===========================================================================
//  FORESTER: RECKONING — Copyright (c) 2026 Roan Fraese / DeadlyDog Productions
// ===========================================================================

// THE TREES, GROWN WHOLE. Each kind is built once, a unit high, bough by bough as the real one grows: a spruce's whorls
// drooping low down and lifting toward its top, a pine's flat brushes out on crooked red limbs, a birch's hanging twigs,
// an oak's broad crown on heavy arms. A bough is a card or two of leaf (art/tex/boughs.jpg, tools/make_boughs.py), bent
// along its length. They're lit as the whole crown is, and dark inside it, where the light doesn't come. A forest draws
// each shape many times over, turned and sized, so a tree costs one placing and not a dozen.

import * as THREE from "three";

const V = THREE.Vector3, TAU = Math.PI * 2;
const rng = seed => { let s = seed >>> 0; const r = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; r.in = (a, b) => a + r() * (b - a); return r; };

// ---- the picture of the boughs: its four squares each brought to an even grey-green about one brightness, so that the
// tree's own colour (its kind's, the season's, its own) is what you see, with the picture's light, dark and variety in it.
// Its smaller copies, for far off, are made so that as much of each is leaf as in the full one: left to the graphics card,
// every wood thinned to bare poles in the distance ----
const SQ = { spruce: [0, 0], pine: [1, 0], birch: [0, 1], oak: [1, 1] };
// (the part of its square each bough fills: u from, to; v from, to; and where along v its stem comes in)
const CUT = { spruce: [0, 1, 0.23, 0.76, 0.46], pine: [0, 0.9, 0.31, 0.77, 0.52], birch: [0, 0.92, 0.18, 0.82, 0.24], oak: [0, 0.9, 0.2, 0.9, 0.43] };
const leafPicture = (pic, mask, even) => {
  const t = new THREE.DataTexture(new Uint8Array([120, 120, 120, 0]), 1, 1); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  if (typeof document === "undefined") return t;
  const get = f => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = "art/tex/" + f + ".jpg"; });
  const read = i => { const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(i, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; };
  t.userData.ready = Promise.all([get(pic), get(mask)]).then(([a, b]) => {
    const S = a.width, T = a.height, H = S / 2, d = new Uint8Array(read(a)), m = read(b), n = S * T;
    for (let i = 0; i < n; i++) d[i * 4 + 3] = m[i * 4];
    if (even) for (let q = 0; q < 4; q++) {
      const x0 = (q & 1) * H, y0 = (q >> 1) * H, s = [0, 0, 0]; let w = 0;
      for (let y = y0; y < y0 + H; y += 3) for (let x = x0; x < x0 + H; x += 3) { const i = (y * S + x) * 4; if (d[i + 3] > 128) { s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; w++; } }
      const k = s.map(v => 158 / Math.max(1, v / w));
      for (let y = y0; y < y0 + H; y++) for (let x = x0, i = (y * S + x) * 4; x < x0 + H; x++, i += 4) {
        // (the bare wood in it left dark: brightened as the needles are, every stem was a pale line through the crown)
        const wood = d[i] > d[i + 1] * 1.06 ? 0.42 : 1; for (let c = 0; c < 3; c++) d[i + c] = Math.min(255, d[i + c] * k[c] * wood);
      }
    }
    const cover = (p, k) => { let c = 0; for (let i = 3; i < p.length; i += 4) if (p[i] * k > 107) c++; return c / (p.length / 4); };
    const full = cover(d, 1), mips = [{ data: d, width: S, height: T }];
    for (let p = d, s = S, t2 = T; s > 1; s >>= 1, t2 >>= 1) {
      const h = s >> 1, g = Math.max(1, t2 >> 1), o = new Uint8Array(h * g * 4);
      for (let y = 0; y < g; y++) for (let x = 0; x < h; x++) {
        const i = (y * 2 * s + x * 2) * 4, j = i + (t2 > 1 ? s * 4 : 0), e = (y * h + x) * 4;
        for (let c = 0; c < 4; c++) o[e + c] = (p[i + c] + p[i + 4 + c] + p[j + c] + p[j + 4 + c] + 2) >> 2;
      }
      p = o;
      const out = o.slice(); if (g > 2) { let lo = 0.5, hi = 5; for (let k = 0; k < 9; k++) { const mid = (lo + hi) / 2; if (cover(o, mid) < full) lo = mid; else hi = mid; } for (let i = 3; i < out.length; i += 4) out[i] = Math.min(255, out[i] * hi); }
      mips.push({ data: out, width: h, height: g });
    }
    t.dispose(); t.image = mips[0]; t.mipmaps = mips; t.generateMipmaps = false; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true;
  }).catch(e => console.warn("Reckoning: the trees' boughs couldn't be read", e));
  return t;
};
export const BOUGHS = leafPicture("boughs", "boughs_a", true);
// (what grows low on the ground: tools/make_plants.py; its own colours kept)
export const PLANTS = leafPicture("plants", "plants_a", false);

// ---- a tree being built ----
class Grow {
  constructor() { this.p = []; this.c = []; this.u = []; this.n = []; this.i = []; this.mid = new V(0, 0.5, 0); this.up = 0.5; }
  // a bough: from `at`, out along `dir`, L long and W wide, its tip let down by `droop` (of its length), its flat turned
  // `roll` about its own line; k0, k1: how light it is at the stem and at the tip; `n` bends in it
  bough(kind, at, dir, L, W, { droop = 0, roll = 0, k0 = 0.5, k1 = 1, n = 2, hang = false, flip = false } = {}) {
    const [u0, u1, v0, v1, vs] = CUT[kind], [qx, qy] = SQ[kind], side = new V(-dir.z, 0, dir.x); if (side.lengthSq() < 1e-5) side.set(1, 0, 0); side.normalize();
    // (one that hangs: its flat upright, the picture's down the world's)
    const ac = hang ? new V(0, -1, 0).addScaledVector(side, Math.sin(roll) * 0.35).normalize() : side.clone().applyAxisAngle(dir, roll);
    const b = this.p.length / 3, P = new V(), N = new V(), s0 = (vs - v0) / (v1 - v0);
    for (let j = 0; j <= n; j++) {
      const s = j / n;
      for (const e of [0, 1]) {
        P.copy(at).addScaledVector(dir, L * s).addScaledVector(ac, (e - s0) * W); P.y -= droop * L * s * s;
        this.p.push(P.x, P.y, P.z);
        const v = flip ? v1 - (v1 - v0) * e : v0 + (v1 - v0) * e;
        this.u.push((qx + u0 + (u1 - u0) * s) / 2, (qy + v) / 2);
        // (lit as the crown's rounded side is, leaning to the sky: not as so many flat boards)
        N.copy(P).sub(this.mid).normalize(); N.y += this.up; N.normalize(); this.n.push(N.x, N.y, N.z);
        const k = k0 + (k1 - k0) * s; this.c.push(k, k, k);
      }
    }
    for (let j = 0; j < n; j++) { const a = b + j * 2; this.i.push(a, a + 1, a + 3, a, a + 3, a + 2); }
  }
  // wood: a tapering, bent pole through the points
  pole(pts, r0, r1, sides = 5, k = 0.85) {
    const b = this.p.length / 3, m = pts.length, T = new V(), A = new V(), B = new V(), P = new V();
    for (let j = 0; j < m; j++) {
      T.copy(pts[Math.min(m - 1, j + 1)]).sub(pts[Math.max(0, j - 1)]).normalize(); A.set(0.3, 0, 1).cross(T).normalize(); B.crossVectors(T, A);
      const r = r0 + (r1 - r0) * j / (m - 1);
      for (let q = 0; q < sides; q++) { const a = q / sides * TAU; P.copy(A).multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a)); this.n.push(P.x, P.y, P.z); P.multiplyScalar(r).add(pts[j]); this.p.push(P.x, P.y, P.z); this.u.push(q / sides, j); this.c.push(k, k, k); }
    }
    for (let j = 0; j < m - 1; j++) for (let q = 0; q < sides; q++) { const a = b + j * sides + q, c = b + j * sides + (q + 1) % sides; this.i.push(a, c, a + sides, c, c + sides, a + sides); }
  }
  geo() {
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3)); g.setIndex(this.i);
    g.computeBoundingSphere(); g.computeBoundingBox(); g._shared = true; return g;
  }
}
const out = (az, el) => new V(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));

// the Norway spruce. full: how wide it is; far: the plainer one, for the distance
function spruce(seed, full, far) {
  const r = rng(seed), L = new Grow(), W = new Grow(); L.mid.set(0, 0.3, 0); L.up = 0.45;
  const N = far ? 9 : 20, lo = 0.07;
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1), y = lo + (0.95 - lo) * Math.pow(t, 0.92), reach = full * (0.225 * Math.pow(1 - y, 0.9) + 0.014) * (t < 0.12 ? 0.86 + t : 1) * (i % 2 ? 1 : 0.86);
    const m = far ? 5 : t < 0.75 ? 6 : 5, a0 = i * 2.4 + r() * 0.5, el = -0.3 + 0.95 * Math.pow(y, 1.5);
    for (let k = 0; k < m; k++) {
      const az = a0 + k / m * TAU + r.in(-0.2, 0.2), R = reach * r.in(0.72, 1.18), yy = y + r.in(-0.028, 0.028), d = out(az, el + r.in(-0.1, 0.1)), at = new V(0, yy, 0);
      const droop = 0.46 * (1 - y) + 0.03, k1 = (0.82 + 0.3 * y) * r.in(0.88, 1.1);
      if (far) { L.bough("spruce", at, d, R * 1.06, R * 1.12, { droop, roll: (k % 2 ? 0.55 : -0.55) + r.in(-0.15, 0.15), k0: 0.42, k1, n: 1 }); continue; }
      L.bough("spruce", at, d, R, R * 1.08, { droop, roll: r.in(-0.4, 0.4), k0: 0.34, k1, n: 2, flip: r() < 0.5 });
      // (and the curtain of twigs hanging under it)
      if (t < 0.9) L.bough("spruce", at, d, R * 0.96, R * 0.74, { droop: droop + 0.1, roll: Math.PI / 2 + r.in(-0.5, 0.5), k0: 0.28, k1: k1 * 0.86, n: 2, flip: r() < 0.5 });
    }
  }
  for (let k = 0; k < (far ? 2 : 3); k++) { const az = k * (far ? 1.57 : 1.05) + 0.4; L.bough("spruce", new V(0, 0.885, 0), new V(0, 1, 0), 0.125, 0.055, { roll: az, k0: 0.8, k1: 1.15, n: 1 }); }
  W.pole([new V(0, 0.42, 0), new V(0, 0.72, 0), new V(0, 0.97, 0)], 0.0085, 0.0016, 6, 0.34);
  return [L.geo(), W.geo()];
}
// the Scots pine: a long bare trunk, its crown high, broken and flat-topped, held out on crooked limbs
function pine(seed, far) {
  const r = rng(seed), L = new Grow(), W = new Grow(); L.mid.set(0, 0.7, 0); L.up = 0.55;
  W.pole([new V(0, 0.6, 0), new V(r.in(-0.008, 0.008), 0.76, 0.006), new V(r.in(-0.015, 0.015), 0.9, 0)], 0.0105, 0.004, 6, 0.95);
  const N = 11;
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1), y = 0.55 + 0.37 * t, az = i * 2.4 + r.in(-0.3, 0.3), R = (0.19 - 0.1 * t) * r.in(0.72, 1.15) * (i === 0 ? 0.7 : 1), el = r.in(0.1, 0.34) + 0.3 * t, d = out(az, el);
    const a = new V(0, y, 0), b = a.clone().addScaledVector(d, R * 0.5).add(new V(0, r.in(-0.008, 0.004), 0)), c = a.clone().addScaledVector(d, R).add(new V(0, 0.012, 0));
    if (!far || i % 2) W.pole([a, b, c], 0.0052 - 0.002 * t, 0.0016, far ? 3 : 4, 0.95);
    // (each limb's end: a flattish cloud of brushes, turned up)
    const m = far ? 3 : 8, s = (0.108 - 0.018 * t) * r.in(0.88, 1.15);
    for (let k = 0; k < m; k++) {
      const ak = az + (k / m) * TAU + r.in(-0.35, 0.35), at = b.clone().lerp(c, r.in(0.05, 1)), dk = out(ak, r.in(0.02, 0.6)), kk = (0.9 + 0.22 * t) * r.in(0.84, 1.12);
      L.bough("pine", at.addScaledVector(dk, -s * 0.12), dk, s * (far ? 1.25 : 1), s * (far ? 1.05 : 0.68), { roll: r.in(-0.9, 0.9), droop: 0.08, k0: 0.45, k1: kk, n: 1, flip: r() < 0.5 });
      if (!far) L.bough("pine", at, out(ak + 0.5, r.in(0.5, 1.15)), s * 0.72, s * 0.5, { roll: r.in(0, 3), k0: 0.55, k1: kk * 1.06, n: 1 });
    }
  }
  const top = new V(0, 0.88, 0);
  for (let k = 0; k < (far ? 4 : 10); k++) { const dk = out(k * 2.4, r.in(0.15, 1.3)), s = r.in(0.1, 0.135); L.bough("pine", top, dk, s, s * (far ? 1.1 : 0.72), { roll: r.in(-1.2, 1.2), k0: 0.6, k1: 1.12, n: 1 }); }
  return [L.geo(), W.geo()];
}
// the silver birch: limbs going up, then over, their fine twigs let down in tresses
function birch(seed, far) {
  const r = rng(seed), L = new Grow(), W = new Grow(); L.mid.set(0, 0.55, 0); L.up = 0.4;
  W.pole([new V(0, 0.55, 0), new V(0.008, 0.78, -0.004), new V(0.002, 0.95, 0.004)], 0.0078, 0.0016, 5, 1);
  const N = far ? 9 : 17;
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1), y = 0.3 + 0.56 * t, az = i * 2.4 + r.in(-0.3, 0.3), R = (0.21 * Math.sin(Math.PI * (0.24 + 0.66 * t)) + 0.02) * r.in(0.76, 1.15), d = out(az, 0.62 + 0.3 * t);
    const a = new V(0, y, 0), b = a.clone().addScaledVector(d, R * 0.62), c = b.clone().addScaledVector(out(az, 0.12), R * 0.5);
    if (!far || i % 2) W.pole([a, b, c], 0.0038, 0.0008, far ? 3 : 4, 1);
    const m = far ? 2 : 5;
    for (let k = 0; k < m; k++) {
      const u = (k + 0.6) / m, at = u < 0.55 ? a.clone().lerp(b, u / 0.55) : b.clone().lerp(c, (u - 0.55) / 0.45), s = (far ? 0.25 : 0.165) * r.in(0.82, 1.15), dk = out(az + r.in(-1.1, 1.1) + (k === m - 1 ? 0 : (k % 2 ? 0.8 : -0.8)), r.in(-0.15, 0.3));
      const kk = (0.84 + 0.28 * y) * r.in(0.86, 1.12);
      L.bough("birch", at, dk, s, s * 0.84, { hang: true, roll: r.in(-1, 1), droop: 0.14, k0: 0.58, k1: kk, n: 1 });
      if (!far && k > 0) L.bough("birch", at, out(az + 1.57 + r.in(-0.6, 0.6), 0.1), s * 0.8, s * 0.7, { hang: true, roll: r.in(-1, 1), droop: 0.14, k0: 0.5, k1: kk * 0.92, n: 1 });
    }
  }
  for (let k = 0; k < (far ? 2 : 5); k++) L.bough("birch", new V(0, 0.93, 0), out(k * 2.4, 0.5), 0.12, 0.1, { hang: true, droop: 0.1, k0: 0.8, k1: 1.12, n: 1 });
  return [L.geo(), W.geo()];
}
// a broad crown on heavy limbs (the oak, and with other measures the trees of other lands): an egg of leaf about `cy`,
// rx wide and ry high, its bole forking at `fork`
function broad(seed, { cy, rx, ry, fork, arms = 7, n = 88, s = 0.165, flat = 0 }, far) {
  const r = rng(seed), L = new Grow(), W = new Grow(), mid = new V(0, cy, 0); L.mid.set(0, cy - ry * 0.5, 0); L.up = 0.35;
  const ends = [];
  for (let i = 0; i < arms; i++) {
    const az = i * 2.4 + r.in(-0.3, 0.3), t = i / Math.max(1, arms - 1), e = new V(Math.cos(az) * rx * r.in(0.5, 0.72) * (1 - t * 0.5), cy + ry * (-0.3 + 1.0 * t), Math.sin(az) * rx * r.in(0.5, 0.72) * (1 - t * 0.5)), a = new V(0, fork + 0.05 * t, 0);
    W.pole([a, a.clone().lerp(e, 0.45).add(new V(r.in(-0.02, 0.02), 0.03, r.in(-0.02, 0.02))), e], 0.013 - 0.004 * t, 0.0028, far ? 3 : 5, 0.85); ends.push(e);
  }
  // (masses of leaf, not one ball: a dozen or so heads over the egg, each with its own light top and dark foot)
  const H = far ? 7 : 12, heads = [];
  for (let i = 0; i < H; i++) { const y = 1 - 1.72 * (i + 0.5) / H, q = Math.sqrt(1 - y * y), a = i * 2.4 + r.in(-0.25, 0.25); heads.push(new V(Math.cos(a) * q * rx * 0.66, cy + y * ry * 0.66, Math.sin(a) * q * rx * 0.66)); }
  const M = far ? 34 : n;
  for (let i = 0; i < M; i++) {
    const h = heads[i % H], y = r.in(-0.55, 1), q = Math.sqrt(1 - Math.min(1, y * y)), a = r() * TAU, dk = new V(Math.cos(a) * q, y * (1 - flat), Math.sin(a) * q).normalize(), at = h.clone().addScaledVector(dk, s * 0.1);
    const S = s * (far ? 1.5 : 1) * r.in(0.84, 1.2), lift = at.clone().sub(mid).normalize().y;
    L.mid.copy(h).lerp(mid, 0.45); L.mid.y -= ry * 0.25;
    L.bough("oak", at, dk, S, S * 0.84, { roll: r.in(-1.5, 1.5) * (1 - flat * 0.75), droop: 0.12, k0: 0.42 + 0.14 * lift, k1: (0.86 + 0.2 * lift + 0.1 * y) * r.in(0.88, 1.1), n: 1, flip: r() < 0.5 });
  }
  return [L.geo(), W.geo()];
}
// a bush: no trunk, leaf to the ground; a unit across
function bush(seed) {
  const r = rng(seed), L = new Grow(); L.mid.set(0, -0.5, 0); L.up = 0.4;
  // (a body of leaf right through, close and rounded, each spray small beside the whole)
  for (let i = 0; i < 84; i++) { const a = i * 2.4, el = r.in(-0.1, 1.5), q = r.in(0.28, 0.66), d = out(a + r.in(-0.4, 0.4), el), at = new V(Math.cos(a) * Math.cos(el) * q, -0.62 + Math.max(0, Math.sin(el)) * q * 1.35, Math.sin(a) * Math.cos(el) * q), S = r.in(0.36, 0.54); L.bough("birch", at, d, S, S * 0.84, { roll: r.in(-1.4, 1.4), droop: 0.14, k0: 0.3, k1: r.in(0.74, 1.12) * (0.72 + 0.36 * Math.max(0, Math.sin(el))), n: 1, flip: r() < 0.5 }); }
  return L.geo();
}
const made = new Map();
const once = (k, f) => { let g = made.get(k); if (!g) made.set(k, g = f()); return g; };
const BROAD = {
  oak: { cy: 0.62, rx: 0.34, ry: 0.33, fork: 0.28, arms: 8, n: 104, s: 0.17 },
  acacia: { cy: 0.86, rx: 0.56, ry: 0.05, fork: 0.44, arms: 9, n: 132, s: 0.15, flat: 0.88 },
  jungle: { cy: 0.84, rx: 0.2, ry: 0.15, fork: 0.68, arms: 7, n: 84, s: 0.115 },
  scrub: { cy: 0.3, rx: 0.42, ry: 0.32, fork: 0.02, arms: 6, n: 44, s: 0.3 },
};
// the shapes a kind is drawn from, near or far: [[leaf, wood], …], so a wood isn't one tree over and over
export const SHAPES = (kind, far) => once(kind + (far ? "F" : ""), () => kind === "spruce" ? [spruce(11, 1, far), spruce(29, 0.8, far)] : kind === "pine" ? [pine(17, far), pine(43, far)] : kind === "birch" ? [birch(23, far), birch(61, far)] : BROAD[kind] ? [broad(37, BROAD[kind], far)] : [spruce(11, 1, far)]);
export const bushGeo = () => once("bush", () => bush(71));
