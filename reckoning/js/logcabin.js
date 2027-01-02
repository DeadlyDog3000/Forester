// ===========================================================================
//  FORESTER: RECKONING — Copyright (c) 2026 Roan Fraese / DeadlyDog Productions
// ===========================================================================

// THE LOG CABIN, built as one is: round logs notched over one another at the corners, clay and moss packed between them,
// field stone under the sills and in the hearth and its chimney, boards on the floor, purlins under the roof and split
// shingles over it. No two logs, boards or stones are alike. Everything is in the cabin's own frame: 5 m across (x), 6 m
// deep (z), the door in front at +z, the ground at 0. The textures are made by tools/make_cabin.py.

import { THREE, addDetail } from "./core.js";

const TAU = Math.PI * 2, clamp = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rng = s => { let a = s | 0 || 1; const f = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; f.r = (a, b) => a + (b - a) * f(); return f; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// ---- what it's made of ----
let _mats = null;
export function cabinMats() {
  if (_mats) return _mats;
  const L = new THREE.TextureLoader(), t = (n, srgb) => { const x = L.load("art/tex/" + n + ".jpg"); x.wrapS = x.wrapT = THREE.RepeatWrapping; x.anisotropy = 8; if (srgb) x.colorSpace = THREE.SRGBColorSpace; x.userData.shared = true; return x; };
  const make = (map, nrm, ns, o = {}) => { const m = new THREE.MeshStandardMaterial({ map, normalMap: nrm, normalScale: new THREE.Vector2(ns, ns), vertexColors: true, roughness: 0.93, ...o }); return addDetail(m, { scale: 2, amount: 0.08, grain: 0.2, surface: "none", rim: false }) || m; };
  const end = L.load("art/tex/log_end_a.jpg"), endN = L.load("art/tex/log_end_a_n.jpg"); end.colorSpace = THREE.SRGBColorSpace; end.anisotropy = 8; end.userData.shared = endN.userData.shared = true;
  return (_mats = { timber: make(t("timber", true), t("timber_n"), 1.1), rock: make(t("fieldstone", true), t("fieldstone_n"), 1.0), end: make(end, endN, 1), iron: addDetail(new THREE.MeshStandardMaterial({ color: 0x24221f, roughness: 0.62, metalness: 0.35 }), { surface: "none", amount: 0.1 }) || null });
}

// ---- triangles, gathered ----
class Mesh3 {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  get count() { return this.p.length / 3; }
  v(p, n, u, v, c) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.u.push(u, v); this.c.push(c[0], c[1], c[2]); return this.count - 1; }
  // a sheet of points nu by nv, its normals worked out from the sheet itself (so a bent log is lit as it bends)
  grid(nu, nv, f, flip = false) {
    const P = [], b = this.count; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(f(i / nu, j / nv, i, j));
    const at = (i, j) => P[clamp(j, 0, nv) * (nu + 1) + clamp(i, 0, nu)].p, closed = Math.hypot(at(0, 0)[0] - at(nu, 0)[0], at(0, 0)[1] - at(nu, 0)[1], at(0, 0)[2] - at(nu, 0)[2]) < 1e-5 && nu > 3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const a = closed && i === 0 ? at(nu - 1, j) : at(i - 1, j), c = closed && i === nu ? at(1, j) : at(i + 1, j), d = at(i, j - 1), e = at(i, j + 1); let n = unit(cross([c[0] - a[0], c[1] - a[1], c[2] - a[2]], [e[0] - d[0], e[1] - d[1], e[2] - d[2]])); if (flip) n = n.map(x => -x);
      const q = P[j * (nu + 1) + i]; this.v(q.p, n, q.u, q.v, q.c); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = b + j * (nu + 1) + i, c = a + nu + 1; flip ? this.i.push(a, c, a + 1, a + 1, c, c + 1) : this.i.push(a, a + 1, c, a + 1, c + 1, c); }
  }
  build(mat, name) {
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i);
    const m = new THREE.Mesh(g, mat); m.name = name; m.castShadow = m.receiveShadow = true; return m;
  }
}

// ---- a log, from a to b: never quite straight, never quite round, thicker at the butt ----
function log(M, a, b, r0, r1, R, o = {}) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.hypot(...d), T = unit(d), U = unit(Math.abs(T[1]) > 0.9 ? cross(T, [1, 0, 0]) : cross(cross(T, [0, 1, 0]), T)), W = cross(T, U);
  const sides = o.sides || 14, segs = Math.max(1, Math.round(len / (o.seg || 0.42))), uo = R(), vo = R(), k2 = R.r(0.01, 0.035), p2 = R() * TAU, k3 = R.r(0.006, 0.02), p3 = R() * TAU, bx = R.r(-1, 1) * (o.bend ?? 0.012), by = R.r(-0.6, 0.6) * (o.bend ?? 0.012), w1 = R() * TAU, w2 = R() * TAU;
  const tint = o.tint || (() => { const l = R.r(0.84, 1.16), w = R.r(-0.05, 0.06); return [l * (1 + w), l, l * (1 - w * 1.3)]; })(), ao = o.ao ?? 0, clip = o.clip, col = o.col;
  const pt = (q, s, k = 1) => { const an = q * TAU, c = Math.cos(an), sn = Math.sin(an), e = Math.sin(s * Math.PI), r = lerp(r0, r1, s) * k * (1 + k2 * Math.sin(2 * an + p2 + s * 2) + k3 * Math.sin(3 * an + p3 - s * 3) + 0.016 * Math.sin(s * len * 3.1 + w1 + c) + 0.01 * Math.sin(s * len * 7.3 + w2)) * (o.jag ? 1 + o.jag * s * (Math.sin(3 * an + p3) + Math.sin(5 * an + p2 + s * 4)) : 1);
    const p = [0, 1, 2].map(i => a[i] + d[i] * s + U[i] * (c * r + e * by) + W[i] * (sn * r + e * bx)); return clip ? clip(p) : p; };
  const shade = (q, p) => { const up = Math.cos(q * TAU), k = 1 - ao * Math.pow(Math.abs(up), 5); const t = [tint[0] * k, tint[1] * k, tint[2] * k]; return col ? col(t, p, up) : t; };
  M.timber.grid(sides, segs, (q, s) => { const p = pt(q, s); return { p, u: uo + s * len / 2, v: vo + q, c: shade(q, p) }; });
  // its sawn or axed ends, the corner taken off
  if (o.ends !== 0) for (const s of o.ends === 1 ? [1] : o.ends === -1 ? [0] : [0, 1]) { const sg = s ? 1 : -1, n = T.map(x => x * sg), E = M.end, b0 = E.count, t = R.r(0.38, 0.62) * (o.endTone ?? 1), cc = [t, t * 0.97, t * 0.93], tw = R() * TAU, out = T.map(x => x * sg * 0.012);
    const C = [0, 0, 0]; for (let i = 0; i < sides; i++) { const p = pt(i / sides, s); for (let k = 0; k < 3; k++) C[k] += p[k] / sides; } E.v(C.map((x, k) => x + out[k]), n, 0.5, 0.5, cc);
    for (let i = 0; i <= sides; i++) { const p = pt(i / sides, s), an = i / sides * TAU + tw; E.v(p.map((x, k) => C[k] + (x - C[k]) * 0.93 + out[k]), n, 0.5 + Math.cos(an) * 0.42, 0.5 + Math.sin(an) * 0.42, cc); }
    for (let i = 0; i <= sides; i++) { const p = pt(i / sides, s), an = i / sides * TAU + tw, m = unit(p.map((x, k) => (x - C[k]) * 6 + n[k])); E.v(p, m, 0.5 + Math.cos(an) * 0.475, 0.5 + Math.sin(an) * 0.475, cc.map(x => x * 0.8)); }
    for (let i = 0; i < sides; i++) { const x = b0 + 1 + i, y = b0 + 2 + sides + i; sg > 0 ? E.i.push(b0, x, x + 1, x, y, y + 1, x, y + 1, x + 1) : E.i.push(b0, x + 1, x, x, y + 1, y, x, x + 1, y + 1); } }
}
// ---- a board or a hewn beam: middle C, along A (its length), broad along B, thick along N; its edges taken off ----
function board(M, C, A, B, len, br, th, R, o = {}) {
  A = unit(A); B = unit(B); const N = cross(A, B), ch = o.ch ?? Math.min(0.008, th * 0.3), segs = Math.max(1, Math.round(len / (o.seg || 1.2))), uo = R(), vo = R(), wb = o.wob ?? 0.003, l = R.r(0.82, 1.14), w = R.r(-0.05, 0.06), tint = o.tint ? o.tint.map(x => x * l) : [l * (1 + w), l, l * (1 - w * 1.3)], hb = br / 2, ht = th / 2, w1 = R() * TAU, w2 = R() * TAU, cup = o.cup || 0, skip = o.skip || "";
  const at = (s, b, t) => { const e = s * len, y = b + Math.sin(e * 2.3 + w1) * wb * Math.sign(b || 1), q = t + Math.sin(e * 1.7 + w2 + b * 9) * wb * 0.6 + cup * (b * b / (hb * hb) - 0.5); const p = [0, 1, 2].map(i => C[i] + A[i] * (s - 0.5) * len + B[i] * y + N[i] * q); return o.clip ? o.clip(p) : p; };
  const face = (b0, t0, b1, t1, v0, v1, k = 1) => M.timber.grid(1, segs, (q, s) => { const p = at(s, lerp(b0, b1, q), lerp(t0, t1, q)), c = tint.map(x => x * k); return { p, u: uo + s * len / 2, v: vo + lerp(v0, v1, q), c: o.col ? o.col(c, p) : c }; }, true);
  if (!skip.includes("t")) face(-hb + ch, ht, hb - ch, ht, 0, br); if (!skip.includes("b")) face(hb - ch, -ht, -hb + ch, -ht, br + th, br * 2 + th, 0.9);
  if (!skip.includes("s")) { face(hb, ht - ch, hb, -ht + ch, br, br + th, 0.72); face(-hb, -ht + ch, -hb, ht - ch, br * 2 + th, br * 2 + th * 2, 0.72); }
  if (ch && !skip.includes("c")) { face(hb - ch, ht, hb, ht - ch, br - ch, br, 1.08); face(-hb, ht - ch, -hb + ch, ht, 0, ch, 1.08); if (!skip.includes("b")) { face(hb, -ht + ch, hb - ch, -ht, 0, ch); face(-hb + ch, -ht, -hb, -ht + ch, 0, ch); } }
  if (!skip.includes("e")) for (const s of [0, 1]) M.timber.grid(1, 1, (q, t) => ({ p: at(s, lerp(-hb, hb, q), lerp(-ht, ht, t)), u: uo + t * th * 0.3, v: vo + q * br, c: tint.map(x => x * 0.62) }), !s);
}
// ---- a field stone, its face out along N, set in a wall: w by h, standing out by d ----
const STONES = [[1.12, 1.12, 1.12], [0.86, 0.9, 0.96], [1.42, 1.28, 1.08], [1.1, 1.0, 0.88], [1.4, 1.38, 1.32], [0.74, 0.74, 0.77], [1.2, 1.0, 0.82], [0.98, 1.06, 1.02]];
function stone(M, C, X, Y, N, w, h, d, R, n, tone) {
  const uo = R(), vo = R(), t = STONES[Math.floor(R() * STONES.length)], l = R.r(0.84, 1.14), T = t.map((x, i) => x * l * (tone ? tone[i] : 1)), sq = R.r(0.3, 0.52), a1 = R() * TAU, a2 = R() * TAU, a3 = R() * TAU, tx = R.r(-0.3, 0.3), ty = R.r(-0.3, 0.3), lean = R.r(-0.1, 0.1), fx = R.r(3, 6), g = R.r(0, 1) < 0.5 ? 1 : -1;
  M.rock.grid(n, n, (q, r) => { let s = q * 2 - 1, v = r * 2 - 1; s = Math.sign(s) * Math.pow(Math.abs(s), 0.8); v = Math.sign(v) * Math.pow(Math.abs(v), 0.8); const edge = Math.max(Math.abs(s), Math.abs(v)), cs = Math.sqrt(1 - v * v * sq), cv = Math.sqrt(1 - s * s * sq), wob = 1 + 0.05 * Math.sin(3 * Math.atan2(v, s) + a1) + 0.035 * Math.sin(5 * Math.atan2(v, s) + a2);
    const x = (s * cs * wob + v * lean) * w / 2, y = v * cv * wob * h / 2, e = clamp((1 - Math.pow(Math.abs(s), 5)) * (1 - Math.pow(Math.abs(v), 5)), 0, 1), z = edge > 0.999 ? -0.035 : d * (0.35 + 0.65 * Math.sqrt(e)) * (1 + tx * s + ty * v) + 0.008 * Math.sin(s * fx + a3) * Math.cos(v * 3.3 + a1), k = edge > 0.999 ? 0.5 : 0.74 + 0.3 * Math.sqrt(e);
    return { p: [0, 1, 2].map(i => C[i] + X[i] * x + Y[i] * y + N[i] * z), u: uo + (x + z * g) * 1.1, v: vo + (y + z) * 1.1, c: T.map(c => c * k) }; });
}
// one at a corner, or lying loose: whole, rounded all about (half sizes hx, hy, hz)
function boulder(M, C, hx, hy, hz, R, n, tone, skip = "", sq = 0.42) {
  const uo = R(), vo = R(), t = STONES[Math.floor(R() * STONES.length)], l = R.r(0.84, 1.14), T = t.map((x, i) => x * l * (tone ? tone[i] : 1)), a = [R() * TAU, R() * TAU, R() * TAU];
  const F = { f: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], b: [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], r: [[0, 0, -1], [0, 1, 0], [1, 0, 0]], l: [[0, 0, 1], [0, 1, 0], [-1, 0, 0]], t: [[1, 0, 0], [0, 0, -1], [0, 1, 0]], d: [[1, 0, 0], [0, 0, 1], [0, -1, 0]] };
  for (const k in F) { if (skip.includes(k)) continue; const [X, Y, N] = F[k]; M.rock.grid(n, n, (q, r) => { const c = [0, 1, 2].map(i => X[i] * (q * 2 - 1) + Y[i] * (r * 2 - 1) + N[i]), m = c.map((x, i) => x * Math.sqrt(Math.max(0, 1 - sq * (c[(i + 1) % 3] ** 2 + c[(i + 2) % 3] ** 2) / 1.6))), j = 1 + 0.03 * Math.sin(c[0] * 2.3 + a[0] + c[1] * 1.7) + 0.03 * Math.sin(c[2] * 2.9 + a[1] - c[1] * 2.1);
    const p = [C[0] + m[0] * hx * j, C[1] + m[1] * hy * j, C[2] + m[2] * hz * j], e = Math.max(Math.abs(q * 2 - 1), Math.abs(r * 2 - 1)), s = 1.06 - 0.3 * Math.pow(e, 4); return { p, u: uo + (p[0] * X[0] + p[1] * X[1] + p[2] * X[2]) * 1.1, v: vo + (p[0] * Y[0] + p[1] * Y[1] + p[2] * Y[2]) * 1.1, c: T.map(x => x * s) }; }); }
}
// ---- a stack of masonry: the clay it's laid in, and the stones, in courses ----
// box: y -> [x0, x1, z0, z1]; faces: which sides are seen ("f" +z, "b" -z, "l" -x, "r" +x)
function masonry(M, y0, y1, box, faces, R, o = {}) {
  const n = o.n || 6, big = o.big || 1, tone = o.tone, D = o.d ?? 0.055, clay = o.clay || [0.72, 0.65, 0.55], FX = { f: [[1, 0, 0], [0, 0, 1]], b: [[-1, 0, 0], [0, 0, -1]], r: [[0, 0, -1], [1, 0, 0]], l: [[0, 0, 1], [-1, 0, 0]] };
  const side = (k, y) => { const [x0, x1, z0, z1] = box(y); return k === "f" ? [[x0, z1], [x1, z1]] : k === "b" ? [[x1, z0], [x0, z0]] : k === "r" ? [[x1, z1], [x1, z0]] : [[x0, z0], [x0, z1]]; };
  for (const k of faces) { const L = Math.max(1, Math.round((y1 - y0) / 0.3)); M.rock.grid(4, L, (q, t) => { const y = lerp(y0, y1, t), [a, b] = side(k, y), p = [lerp(a[0], b[0], q), y, lerp(a[1], b[1], q)], s = 0.82 + 0.2 * R(); return { p, u: (k === "f" || k === "b" ? p[0] : p[2]) * 1.5, v: y * 1.5, c: (o.toneAt ? o.toneAt(clay, p) : clay).map(x => x * s) }; }); }
  const corner = (a, b) => faces.includes(a) && faces.includes(b); let y = y0, row = 0;
  while (y < y1 - 0.04) { let h = R.r(0.13, 0.25) * big; if (y + h > y1 - 0.07) h = y1 - y; const ym = y + h / 2, [x0, x1, z0, z1] = box(ym), q = {}, tn = p => o.toneAt ? o.toneAt(tone || [1, 1, 1], p) : tone;
    // (the corner stones, long one way and then the other)
    for (const [a, b, cx, cz, sx, sz] of [["f", "r", x1, z1, -1, -1], ["f", "l", x0, z1, 1, -1], ["b", "r", x1, z0, -1, 1], ["b", "l", x0, z0, 1, 1]]) { if (!corner(a, b)) continue; const long = (row + (sx > 0 ? 1 : 0)) % 2, lx = (long ? R.r(0.24, 0.36) : R.r(0.13, 0.19)) * big, lz = (long ? R.r(0.13, 0.19) : R.r(0.24, 0.36)) * big, wx = Math.min(lx, (x1 - x0) * 0.45), wz = Math.min(lz, (z1 - z0) * 0.9); q[a + b] = [wx, wz];
      const C = [cx + sx * (wx / 2 - D * 0.7), ym, cz + sz * (wz / 2 - D * 0.7)]; boulder(M, C, wx / 2 + D * 0.3, h / 2 - 0.007, wz / 2 + D * 0.3, R, Math.max(2, n - 2), tn(C), (sx < 0 ? "l" : "r") + (sz < 0 ? "b" : "f")); }
    for (const k of faces) { const [A, B] = side(k, ym), L = Math.hypot(B[0] - A[0], B[1] - A[1]), [X, N] = FX[k], i = k === "f" || k === "b" ? 0 : 1, g = (a, b) => (q[a + b] || q[b + a] || [0, 0])[i], lo = k === "f" ? g("f", "l") : k === "b" ? g("b", "r") : k === "r" ? g("f", "r") : g("b", "l"), hi = k === "f" ? g("f", "r") : k === "b" ? g("b", "l") : k === "r" ? g("b", "r") : g("f", "l"); let s = lo + 0.004; const e = L - hi - 0.004;
      while (s < e - 0.03) { let w = R.r(0.18, 0.44) * big * (h > 0.18 ? 1.1 : 0.95); if (s + w > e - 0.1 * big) w = e - s; const t = (s + w / 2) / L, P = [lerp(A[0], B[0], t), ym + R.r(-0.006, 0.006), lerp(A[1], B[1], t)];
        if (h > 0.2 && w < 0.34 && R() < 0.35) { const f = R.r(0.4, 0.6); stone(M, [P[0], y + h * f / 2, P[2]], X, [0, 1, 0], N, w - 0.014, h * f - 0.012, D * R.r(0.7, 1.2), R, n, tn(P)); stone(M, [P[0], y + h * (f + (1 - f) / 2), P[2]], X, [0, 1, 0], N, w - 0.014, h * (1 - f) - 0.012, D * R.r(0.7, 1.2), R, n, tn(P)); }
        else stone(M, P, X, [0, 1, 0], N, w - 0.014, h - 0.012, D * R.r(0.75, 1.35), R, n, tn(P)); s += w; } }
    y += h; row++; }
}

// ---- the house itself ----
const X0 = 2.5, Z0 = 3.0, PITCH = 0.315, ROWS = 8, RIDGE = 4.96, SLOPE = 0.843, roofY = x => RIDGE - SLOPE * Math.abs(x);
export const WINDOW = { z: -0.5, w: 0.62, y0: 1.17, y1: 2.0 };   // (in the right-hand wall)
const DOOR = { w: 0.68, h: 2.1 };
const gather = () => ({ timber: new Mesh3(), rock: new Mesh3(), end: new Mesh3() });
const finish = (M, G, pre) => { const m = cabinMats(); for (const k of ["timber", "rock", "end"]) if (M[k].count) G.add(M[k].build(m[k], pre + k)); return G; };

// clay packed in the seam between two logs of a wall, on one face of it: along from s0 to s1, out at d from the wall's middle
function daub(M, place, s0, s1, y, d, sg, R, fine, clip) {
  const n = Math.max(1, Math.round((s1 - s0) / (fine ? 0.16 : 0.9))), w = Array.from({ length: n + 1 }, () => [R.r(-0.009, 0.009), R.r(-0.008, 0.008), R.r(0.8, 1.08)]), uo = R();
  M.rock.grid(fine ? 3 : 1, n, (q, t, i, j) => { const b = Math.sin((fine ? q : 0.5) * Math.PI), s = lerp(s0, s1, t), k = w[j], p = place(s, y + (q - 0.5) * 0.17 + k[1], sg * (d - 0.018 + 0.02 * b + k[0])); return { p: clip ? clip(p) : p, u: uo + s * 1.3, v: q * 0.2, c: [1.42, 1.26, 1.02].map(c => c * k[2] * (0.5 + 0.5 * b)) }; }, sg > 0);
}

export function buildCabin(fine = true) {
  const G = new THREE.Group(), M = gather(), R = rng(1683), sides = fine ? 16 : 8, seg = fine ? 0.4 : 2.2, O = { sides, seg, ao: 0.5 };
  // (the gable logs are cut off along the slope of the roof)
  const under = (p, e = 0.1) => { const y = roofY(p[0]) - e; if (p[1] <= y) return p; const m = (RIDGE - e - p[1]) / SLOPE; return [Math.sign(p[0]) * Math.max(0, Math.min(Math.abs(p[0]), m)), Math.min(p[1], RIDGE - e), p[2]]; };
  const fy = i => 0.17 + i * PITCH, sy = i => 0.17 + (i + 0.5) * PITCH, rr = () => R.r(0.163, 0.186), past = () => R.r(0.24, 0.4);
  // front and back, and up into the gables
  for (const z of [Z0, -Z0]) { for (let i = 0; fy(i) < RIDGE - 0.3; i++) { const y = fy(i), gab = i >= ROWS, top = gab ? (RIDGE - 0.1 - y) / SLOPE + 0.1 : 0, L = gab ? top : X0 + past(), L2 = gab ? top : X0 + past(), o = gab ? { ...O, clip: under, ends: 0 } : O;
      if (z > 0 && y - 0.1 < DOOR.h && y < 2.2) { log(M, [-L, y, z], [-DOOR.w, y, z], rr(), rr(), R, { ...O, ends: -1 }); log(M, [DOOR.w, y, z], [L2, y, z], rr(), rr(), R, { ...O, ends: 1 }); }
      else if (R() < 0.5) log(M, [-L, y, z], [L2, y, z], rr(), rr() - 0.008, R, o); else log(M, [L, y, z], [-L2, y, z], rr(), rr() - 0.008, R, o);
      // (the clay over this log)
      const yc = y + PITCH / 2, w = yc < 2.5 ? X0 - 0.05 : (RIDGE - 0.16 - yc) / SLOPE; if (w < 0.1) continue;
      for (const sg of [-1, 1]) for (const [a, b] of z > 0 && yc < DOOR.h ? [[-w, -DOOR.w], [DOOR.w, w]] : [[-w, w]]) daub(M, (s, yy, d) => [s, yy, z + d], a, b, yc, 0.118, sg, R, fine, gab ? under : null); } }
  // the two sides, half a log higher, notched over them
  for (const x of [X0, -X0]) for (let i = -1; i < ROWS; i++) { const y = sy(i), a = -Z0 - past(), b = Z0 + past(), win = x > 0 && y + 0.12 > WINDOW.y0 && y - 0.12 < WINDOW.y1, w0 = WINDOW.z - WINDOW.w / 2 - 0.04, w1 = WINDOW.z + WINDOW.w / 2 + 0.04;
    if (win) { log(M, [x, y, a], [x, y, w0], rr(), rr(), R, { ...O, ends: -1 }); log(M, [x, y, w1], [x, y, b], rr(), rr(), R, { ...O, ends: 1 }); } else if (i % 2) log(M, [x, y, a], [x, y, b], rr(), rr() - 0.008, R, O); else log(M, [x, y, b], [x, y, a], rr(), rr() - 0.008, R, O);
    if (i < ROWS - 1) { const yc = y + PITCH / 2, cut = x > 0 && yc > WINDOW.y0 && yc < WINDOW.y1; for (const sg of [-1, 1]) for (const [p, q] of cut ? [[-Z0 + 0.05, w0], [w1, Z0 - 0.05]] : [[-Z0 + 0.05, Z0 - 0.05]]) daub(M, (s, yy, d) => [x - d, yy, s], p, q, yc, 0.118, sg, R, fine); } }
  // field stones under the sills
  { const nS = fine ? 5 : 2, foot = (x, z, X, N, L) => { let s = -L; while (s < L) { const w = R.r(0.22, 0.48); stone(M, [x + X[0] * (s + w / 2) + N[0] * 0.1, 0.03 + R.r(-0.03, 0.03), z + X[2] * (s + w / 2) + N[2] * 0.1], X, [0, 1, 0], N, w, R.r(0.2, 0.3), R.r(0.07, 0.13), R, nS); s += w * 0.97; } };
    foot(X0, 0, [0, 0, -1], [1, 0, 0], Z0 + 0.2); foot(-X0, 0, [0, 0, 1], [-1, 0, 0], Z0 + 0.2); foot(0, -Z0, [-1, 0, 0], [0, 0, -1], X0 + 0.1); foot(-1.62, Z0, [1, 0, 0], [0, 0, 1], 0.98); foot(1.62, Z0, [1, 0, 0], [0, 0, 1], 0.98); }

  // the floor: broad boards from hearth to door, butted here and there, worn pale where you walk
  const walk = p => 1 + 0.16 * Math.exp(-((p[0] + 0.25 * ss(1, -2, p[2])) ** 2) / 0.5) - 0.34 * ss(1.95, 2.35, Math.abs(p[0])) - 0.3 * ss(2.45, 2.85, Math.abs(p[2])), worn = (c, p) => { const k = walk(p) * 0.86; return [c[0] * k, c[1] * k * 0.97, c[2] * k * 0.93]; };
  { let x = -2.4, i = 0; while (x < 2.38) { const w = Math.min(R.r(0.19, 0.31), 2.42 - x), cut = [-0.9, 0.7, -0.2, 1.3, -1.5][i++ % 5] + R.r(-0.2, 0.2); for (const [a, b] of fine ? [[-2.9, cut - 0.002], [cut + 0.002, 2.9]] : [[-2.9, 2.9]]) board(M, [x + w / 2, 0.055 + R.r(-0.002, 0.003), (a + b) / 2], [0, 0, 1], [1, 0, 0], b - a, w - 0.006, 0.03, R, { skip: "be", col: worn, cup: fine ? R.r(-0.002, 0.004) : 0, seg: 0.6, wob: 0.0015, ch: 0.005 }); x += w; }
    // (the dark under it)
    M.rock.grid(1, 1, (q, t) => ({ p: [lerp(-2.45, 2.45, q), 0.02, lerp(2.95, -2.95, t)], u: q, v: t, c: [0.05, 0.045, 0.04] })); }

  // the doorway: hewn posts, a lintel, a worn sill, and a flat stone to step on
  { const H = DOOR.h, o = { ch: 0.02, wob: 0.006, seg: 0.5 }; for (const s of [-1, 1]) board(M, [s * (DOOR.w + 0.005), H / 2 + 0.02, Z0], [0, 1, 0], [0, 0, 1], H + 0.05, 0.44, 0.09, R, o);
    board(M, [0, H + 0.09, Z0], [1, 0, 0], [0, 0, 1], 1.72, 0.43, 0.15, R, o); board(M, [0, 0.05, Z0], [1, 0, 0], [0, 0, 1], 1.34, 0.42, 0.08, R, { ...o, tint: [1.05, 1, 0.94] });
    for (const k of [-1, 1]) board(M, [k * (DOOR.w - 0.06), H / 2 + 0.05, Z0 + 0.085], [0, 1, 0], [1, 0, 0], H - 0.04, 0.07, 0.03, R, { ch: 0.005 }); board(M, [0, H - 0.015, Z0 + 0.085], [1, 0, 0], [0, 1, 0], 1.3, 0.08, 0.03, R, { ch: 0.005 });
    boulder(M, [0.05, 0.0, Z0 + 0.66], 0.72, 0.085, 0.36, R, fine ? 8 : 4, [1.05, 1.03, 1], "d", 0.3); }
  // the window: a frame, its bars, and a shutter folded back either side
  { const { z, w, y0, y1 } = WINDOW, ym = (y0 + y1) / 2, h = y1 - y0, o = { ch: 0.012, wob: 0.004 }; for (const s of [-1, 1]) board(M, [X0, ym, z + s * (w / 2 + 0.03)], [0, 1, 0], [1, 0, 0], h + 0.1, 0.42, 0.07, R, o);
    board(M, [X0, y1 + 0.04, z], [0, 0, 1], [1, 0, 0], w + 0.3, 0.42, 0.09, R, o); board(M, [X0 + 0.02, y0 - 0.035, z], [0, 0, 1], [1, 0, 0], w + 0.36, 0.5, 0.07, R, o);
    board(M, [X0 - 0.14, ym, z], [0, 1, 0], [0, 0, 1], h, 0.035, 0.035, R, { ch: 0.006 }); for (const k of [1 / 3, 2 / 3]) board(M, [X0 - 0.14, lerp(y0, y1, k), z], [0, 0, 1], [0, 1, 0], w, 0.03, 0.03, R, { ch: 0.006 });
    for (const s of [-1, 1]) { for (const k of [-0.085, 0.085]) board(M, [X0 + 0.215, ym, z + s * (w / 2 + 0.25 + k)], [0, 1, 0], [0, 0, 1], h + 0.02, 0.165, 0.028, R, { tint: [0.78, 0.8, 0.72] }); for (const k of [0.2, 0.8]) board(M, [X0 + 0.24, lerp(y0, y1, k), z + s * (w / 2 + 0.25)], [0, 0, 1], [0, 1, 0], 0.33, 0.07, 0.022, R, { tint: [0.74, 0.76, 0.68] }); } }

  // the roof: purlins from gable to gable, boards down the slope, split shingles over them
  const dark = (c, p) => { const k = 0.72 - 0.16 * ss(3, 4.8, p[1]); return c.map(x => x * k); }, over = 3.42;
  for (const [x, r] of [[0, 0.12], [-1.28, 0.105], [1.28, 0.105]]) log(M, [x, roofY(x) - r - 0.07 - (x ? 0.035 : 0.06), -over + R.r(0, 0.05)], [x, roofY(x) - r - 0.07 - (x ? 0.035 : 0.06), over - R.r(0, 0.05)], r, r - 0.008, R, { ...O, ao: 0.2, col: dark });
  const sl = Math.hypot(1, SLOPE), eave = 3.05, run = eave * sl;
  for (const s of [-1, 1]) { const D = [s / sl, -SLOPE / sl, 0], Nn = [s * SLOPE / sl, 1 / sl, 0], on = (q, z, h) => [s * q / sl + Nn[0] * h, RIDGE - SLOPE * q / sl + Nn[1] * h, z];
    { let z = -over; while (z < over - 0.02) { const w = Math.min(R.r(0.2, 0.32), over - z); board(M, on(run / 2, z + w / 2, -0.045), D, [0, 0, 1], run, w - 0.006, 0.028, R, { skip: fine ? "e" : "esc", seg: 4, wob: 0.001, col: dark, ch: fine ? 0.005 : 0 }); z += w; } }
    // (each course over the one below, every shingle its own width and a little askew)
    const step = fine ? 0.235 : 0.3, N = Math.ceil(run / step); for (let c = 0; c < N; c++) { const q1 = run + 0.06 - c * step, q0 = Math.max(0.0, q1 - step * 1.7); let z = -over - 0.02; while (z < over) { const w = Math.min(fine ? R.r(0.09, 0.2) : R.r(0.2, 0.34), over + 0.02 - z); if (w < 0.03) break; const e = R.r(-0.022, 0.02), lift = R.r(0.022, 0.036), tw = R.r(-0.006, 0.006), l = R.r(0.66, 1.08), g = R.r(-0.03, 0.05), T = [l * (1 + g * 0.5), l * 0.98, l * (1 - g)], uo = R(), vo = R(), moss = R() < 0.07 ? [0.72, 0.86, 0.6] : [1, 1, 1];
        const a = z + 0.002, b = z + w - 0.004, P = (q, zz, h) => on(q, zz, h), C = k => T.map((x, i) => x * k * moss[i]), v = (p, n, u, t, k) => M.timber.v(p, n, u, t, C(k)), m = M.timber, qe = q1 + e;
        let i = v(P(q0, a, 0.0), Nn, uo, vo, 0.45); v(P(q0, b, 0.0), Nn, uo, vo + w, 0.45); v(P(qe, a, lift + tw), Nn, uo + 0.2, vo, 1); v(P(qe, b, lift - tw), Nn, uo + 0.2, vo + w, 1); s > 0 ? m.i.push(i, i + 1, i + 2, i + 1, i + 3, i + 2) : m.i.push(i, i + 2, i + 1, i + 1, i + 2, i + 3);
        i = v(P(qe, a, lift + tw), D, uo, vo, 0.5); v(P(qe, b, lift - tw), D, uo, vo + w, 0.5); v(P(qe, a, 0.0), D, uo + 0.02, vo, 0.3); v(P(qe, b, 0.0), D, uo + 0.02, vo + w, 0.3); s > 0 ? m.i.push(i, i + 1, i + 2, i + 1, i + 3, i + 2) : m.i.push(i, i + 2, i + 1, i + 1, i + 2, i + 3);
        if (fine) for (const [zz, nz, hh] of [[a, -1, tw], [b, 1, -tw]]) { i = v(P(q1 - step, zz, 0.01), [0, 0, nz], uo, vo, 0.5); v(P(qe, zz, lift + hh), [0, 0, nz], uo + 0.1, vo, 0.5); v(P(qe, zz, 0.0), [0, 0, nz], uo + 0.1, vo + 0.02, 0.35); (nz > 0) === (s > 0) ? m.i.push(i, i + 2, i + 1) : m.i.push(i, i + 1, i + 2); }
        z += w; } }
    // the boards along the gables' edges, and the ridge
    for (const z of [-over, over]) board(M, on(run / 2, z + Math.sign(z) * 0.015, -0.085), D, [0, 1, 0].map((_, k) => Nn[k]), run + 0.06, 0.19, 0.032, R, { ch: 0.006, seg: 1, tint: [0.86, 0.85, 0.83] });
    board(M, on(0.09, 0, 0.055), [0, 0, 1], D, over * 2 + 0.06, 0.2, 0.028, R, { seg: 0.9, wob: 0.005, tint: [0.82, 0.81, 0.8] }); }
  // two tie-beams over the room, hewn, the tops of the walls held together by them
  for (const z of [-0.75, 1.35]) log(M, [-X0 - 0.02, 2.6, z], [X0 + 0.02, 2.6, z + R.r(-0.04, 0.04)], 0.11, 0.1, R, { ...O, ao: 0.1, col: (c, p) => c.map(x => x * 0.84) });
  // a row of pegs by the door, in a hewn rail
  if (fine) { board(M, [1.55, 1.72, Z0 - 0.2], [1, 0, 0], [0, 1, 0], 1.3, 0.11, 0.04, R, {}); for (const k of [-0.48, -0.16, 0.16, 0.48]) log(M, [1.55 + k, 1.72, Z0 - 0.21], [1.55 + k, 1.76, Z0 - 0.34], 0.013, 0.011, R, { sides: 7, bend: 0, ends: 1 }); }

  // the chimney, outside the back wall: broad at the hearth, shouldered in above it
  { const z1 = -Z0 - 0.1, half = y => y < 1.5 ? 0.78 : y > 2.3 ? 0.46 : lerp(0.78, 0.46, (y - 1.5) / 0.8), dep = y => y < 1.5 ? 0.78 : y > 2.3 ? 0.62 : lerp(0.78, 0.62, (y - 1.5) / 0.8), bx = y => [-1.2 - half(y), -1.2 + half(y), z1 - dep(y), z1]; const n = fine ? 4 : 2;
    masonry(M, -0.05, 3.75, bx, "blr", R, { n, big: fine ? 1.15 : 1.5 }); masonry(M, 3.75, 5.66, bx, "fblr", R, { n, big: fine ? 1.05 : 1.5 });
    const [a, b, c, d] = bx(5); for (const [x, z, hx, hz] of [[-1.2, c + 0.06, half(5) + 0.06, 0.12], [-1.2, d - 0.06, half(5) + 0.06, 0.12], [a + 0.06, (c + d) / 2, 0.12, 0.22], [b - 0.06, (c + d) / 2, 0.12, 0.22]]) boulder(M, [x, 5.72, z], hx, 0.065, hz, R, fine ? 5 : 3, [0.8, 0.78, 0.76], "", 0.15);
    M.rock.grid(1, 1, (q, t) => ({ p: [lerp(a + 0.1, b - 0.1, q), 5.62, lerp(d - 0.1, c + 0.1, t)], u: q, v: t, c: [0.03, 0.03, 0.03] })); }
  finish(M, G, "cabin_");

  // the door, hung on its own hinge
  { const D = new THREE.Group(), N = gather(), I = []; D.name = "door"; D.position.set(-0.65, 0, 2.98); const W = [0.23, 0.27, 0.24, 0.28, 0.25]; let x = 0.015; for (const w of W) { board(N, [x + w / 2, 1.06, 0.01], [0, 1, 0], [1, 0, 0], 2.02, w - 0.006, 0.045, R, { ch: 0.006, wob: 0.002, tint: [0.9, 0.86, 0.8] }); x += w; }
    board(N, [0.645, 1.06, 0.01], [0, 1, 0], [1, 0, 0], 2.0, 1.25, 0.02, R, { ch: 0, skip: "s", tint: [0.08, 0.07, 0.06] });   // (no daylight between its boards)
    for (const y of [0.42, 1.66]) board(N, [0.645, y, -0.035], [1, 0, 0], [0, 1, 0], 1.16, 0.15, 0.04, R, { tint: [0.84, 0.8, 0.74] }); { const a = [0.2, 0.52], b = [1.08, 1.57], A = [b[0] - a[0], b[1] - a[1], 0]; board(N, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, -0.034], A, [-A[1], A[0], 0], Math.hypot(...A), 0.12, 0.036, R, { tint: [0.84, 0.8, 0.74] }); }
    finish(N, D, "cabin_door_"); const box = (w, h, d, px, py, pz, rz = 0) => { const m = new THREE.BoxGeometry(w, h, d); if (rz) m.rotateZ(rz); m.translate(px, py, pz); I.push(m); };
    for (const y of [0.42, 1.66]) { box(0.86, 0.05, 0.008, 0.45, y, 0.037); box(0.09, 0.075, 0.009, 0.9, y, 0.037, Math.PI / 4); for (const k of [0.12, 0.36, 0.6, 0.82]) { const s = new THREE.SphereGeometry(0.013, 6, 4); s.translate(k, y, 0.041); I.push(s); } }
    { const r = new THREE.TorusGeometry(0.05, 0.008, 6, 16); r.translate(1.14, 1.02, 0.055); I.push(r); const s = new THREE.SphereGeometry(0.02, 8, 6); s.translate(1.14, 1.07, 0.045); I.push(s); box(0.05, 0.12, 0.008, 1.14, 1.05, 0.036); box(0.2, 0.035, 0.018, 1.16, 1.14, -0.028); box(0.05, 0.1, 0.03, 1.05, 1.14, -0.022); }
    const g = merge(I), m = new THREE.Mesh(g, cabinMats().iron); m.name = "cabin_door_iron"; m.castShadow = m.receiveShadow = true; D.add(m); G.add(D); }
  return G;
}
// ---- what's left of one burned twenty years ago: the walls down to a few charred courses, the roof's timbers fallen in on
// the floor, moss on the tops of the logs, and the chimney standing over it, which fire doesn't take ----
export function buildRuin() {
  const G = new THREE.Group(), M = gather(), R = rng(1663), nz = (x, y, z) => Math.sin(x * 3.1 + y * 5.3) * Math.sin(z * 2.7 - y * 4.1 + x) * 0.5 + Math.sin(x * 7.7 - z * 6.1 + y * 9) * 0.3;
  // (black where it burned deepest, silver where twenty winters have washed it, green on top)
  const char = (t, p, up) => { const n = nz(p[0], p[1], p[2]), b = ss(-0.45, 0.5, n), k = lerp(0.055, 0.34, b), m = ss(0.55, 0.95, up) * ss(-0.25, 0.35, nz(p[2] + 4, p[1], p[0] * 1.3)) * 0.85; const c = [t[0] * k, t[1] * k * 0.99, t[2] * k * 1.0]; return [lerp(c[0], 0.24, m), lerp(c[1], 0.34, m), lerp(c[2], 0.12, m)]; };
  const O = { sides: 14, seg: 0.3, ao: 0.4, col: char, bend: 0.02, endTone: 0.42 }, rr = () => R.r(0.145, 0.18), past = () => R.r(0.2, 0.4);
  // a burned end: eaten away to a point, ragged
  const stub = (a, b, r) => { const k = R.r(0.16, 0.42), t = [0, 1, 2].map(i => lerp(a[i], b[i], 1 - k / Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]))); log(M, a, t, r, r * 0.97, R, { ...O, ends: -1 }); const e = r * 0.35, tip = [b[0], b[1] + R.r(-0.8, 0.4) * e, b[2]], up = Math.abs(b[1] - a[1]) > 0.8; if (up) { tip[0] += e; } log(M, t, tip, r * 0.97, r * R.r(0.38, 0.62), R, { ...O, ends: 1, endTone: 0.12, seg: 0.09, jag: 0.16, col: (c, p, u) => char(c, p, u * 0.4).map(x => x * 0.6) }); };
  const y0 = i => 0.14 + i * 0.3, y1 = i => 0.02 + i * 0.3, wall = (n, f) => { for (let i = 0; i < n; i++) f(i, i / n); };
  wall(7, i => { const y = y0(i); i < 4 ? (i < 3 ? (log(M, [-X0 - past(), y, -Z0], [-1.7, y, -Z0], rr(), rr(), R, { ...O, ends: -1 }), log(M, [-0.7, y, -Z0], [X0 + past(), y, -Z0], rr(), rr(), R, { ...O, ends: 1 })) : log(M, [-X0 - past(), y, -Z0], [X0 + past(), y, -Z0], rr(), rr(), R, O)) : stub([-X0 - past(), y, -Z0], [lerp(2.4, -1.0, (i - 4) / 2.4) + R.r(-0.3, 0.3), y, -Z0], rr()); });
  wall(6, i => { const y = y1(i); i < 3 ? log(M, [-X0, y, -Z0 - past()], [-X0, y, Z0 + past()], rr(), rr(), R, O) : stub([-X0, y, -Z0 - past()], [-X0, y, lerp(2.2, -1.2, (i - 3) / 2) + R.r(-0.3, 0.3)], rr()); });
  wall(4, i => { const y = y1(i); i < 2 ? log(M, [X0, y, -Z0 - past()], [X0, y, Z0 + past()], rr(), rr(), R, O) : stub([X0, y, -Z0 - past()], [X0, y, R.r(-0.9, 0.9)], rr()); });
  for (const s of [-1, 1]) wall(s < 0 ? 5 : 3, (i, k) => stub([s * (X0 + past()), y0(i), Z0], [s * (0.7 + k * R.r(0.2, 1)), y0(i), Z0], rr()));
  // the corner logs still standing up where the walls fell away from them, and the roof's timbers down across the floor
  for (const [x, z, h] of [[-2.1, 2.62, 1.7], [1.9, -2.55, 1.3]]) stub([x, 0, z], [x + R.r(-0.12, 0.12), h, z + R.r(-0.1, 0.1)], 0.1);
  for (const [a, b, r] of [[[-2.3, 1.75, -1.3], [1.5, 0.1, 1.5], 0.12], [[-1.1, 0.1, 2.3], [0.9, 1.15, -2.7], 0.11], [[2.3, 0.72, -1.0], [-0.5, 0.1, -0.1], 0.1], [[-2.2, 0.12, -0.2], [0.9, 0.16, -1.6], 0.11], [[0.5, 0.1, 2.5], [2.3, 0.55, 0.3], 0.09]]) log(M, a, b, r, r * 0.8, R, { ...O, seg: 0.25 });
  for (let i = 0; i < 12; i++) { const x = R.r(-2, 2), z = R.r(-2.3, 2.4), a = R() * TAU; board(M, [x, 0.1 + R.r(0, 0.05), z], [Math.cos(a), R.r(-0.08, 0.12), Math.sin(a)], [-Math.sin(a), 0, Math.cos(a)], R.r(0.5, 1.5), R.r(0.14, 0.24), 0.03, R, { col: (c, p) => char(c, p, 0), wob: 0.01, seg: 0.3 }); }
  // the ash, settled and grown over, and the stones fallen from the hearth
  M.rock.grid(18, 20, (q, t) => { const x = lerp(-2.4, 2.4, q), z = lerp(2.9, -2.9, t), e = Math.min(1, (1 - Math.max(Math.abs(q * 2 - 1), Math.abs(t * 2 - 1))) * 4), n = nz(x * 1.7, 1, z * 1.7), g = ss(0.05, 0.5, nz(z + 2, 3, x)); return { p: [x, 0.02 + 0.07 * e * (1 + n), z], u: x * 0.6, v: z * 0.6, c: [lerp(0.2, 0.2, g), lerp(0.19, 0.27, g), lerp(0.18, 0.1, g)].map(k => k * (0.8 + n * 0.5)) }; });
  for (let i = 0; i < 16; i++) { const s = R.r(0.08, 0.19); boulder(M, [R.r(-2.1, 0.3), 0.06 + s * 0.4, R.r(-2.6, -0.9)], s * R.r(0.9, 1.5), s * 0.7, s, R, 4, [0.8, 0.79, 0.76]); }
  // (and the ground about, burned bare once and never quite grown over: its edge ragged, thinning into the grass)
  { const N = 40, K = 9, P = [], C = [], I = []; for (let j = 0; j <= K; j++) for (let i = 0; i <= N; i++) { const a = i / N * TAU, r = (j / K) * (5.3 + Math.sin(a * 3 + 1) * 0.5 + Math.sin(a * 5 + 4) * 0.35 + Math.sin(a * 11) * 0.22), x = Math.cos(a) * r, z = Math.sin(a) * r * 1.08, n = nz(x * 0.9, 2, z * 0.9), g = clamp(0.5 + n, 0, 1); P.push(x, 0.028, z); C.push(lerp(0.045, 0.075, g), lerp(0.038, 0.068, g), lerp(0.03, 0.036, g), clamp((1 - ss(0.45, 1, j / K)) * (0.75 + n * 0.8), 0, 0.92)); }
    for (let j = 0; j < K; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; I.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I); g.computeVertexNormals();
    const m = new THREE.Mesh(g, addDetail(new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 1 }), { scale: 2, amount: 0.3, grain: 0.8, surface: "none", rim: false })); m.name = "cabin_burned_ground"; m.userData.noShadow = true; m.receiveShadow = true; G.add(m); }
  // the chimney, sooted inside, its top courses gone
  { const z1 = -Z0 + 0.15, half = y => y < 1.5 ? 0.76 : y > 2.3 ? 0.45 : lerp(0.76, 0.45, (y - 1.5) / 0.8), bx = y => [-1.2 - half(y), -1.2 + half(y), -Z0 - 0.85 + (y > 1.6 ? 0.14 : 0), z1], moss = (c, p) => { const m = ss(0.1, 0.6, nz(p[0] * 1.5, p[1], p[2])) * 0.45; return [c[0] * (1 - m * 0.5), c[1] * (1 - m * 0.12), c[2] * (1 - m * 0.65)]; }, soot = (c, p) => { const k = p[2] > z1 - 0.1 ? 1 - 0.72 * Math.exp(-((p[0] + 1.2) ** 2) / 0.16 - Math.max(0, p[1] - 1) / 0.9) : 1; return moss(c, p).map(x => x * k); };
    masonry(M, 1.0, 4.25, bx, "fblr", R, { n: 4, toneAt: soot }); masonry(M, -0.05, 1.0, () => [-1.96, -1.62, -Z0 - 0.85, z1], "fblr", R, { n: 4, toneAt: soot }); masonry(M, -0.05, 1.0, () => [-0.78, -0.44, -Z0 - 0.85, z1], "fblr", R, { n: 4, toneAt: soot });
    masonry(M, 0, 1.15, () => [-1.66, -0.74, -Z0 - 0.84, -Z0 - 0.5], "fb", R, { n: 3, tone: [0.3, 0.28, 0.26], clay: [0.12, 0.11, 0.1] }); M.rock.grid(1, 1, (q, t) => ({ p: [lerp(-1.66, -0.74, q), 1.02, lerp(-Z0 - 0.6, z1, t)], u: q, v: t, c: [0.03, 0.03, 0.03] }));
    M.rock.grid(4, 4, (q, t) => ({ p: [lerp(-1.7, -0.7, q), 0.05 + R() * 0.02, lerp(z1 + 0.05, -Z0 - 0.55, t)], u: q, v: t, c: [0.13, 0.125, 0.12] }));
    for (let i = 0; i < 7; i++) boulder(M, [-1.2 + R.r(-0.38, 0.38), 4.27 + R.r(0, 0.1), -Z0 - 0.3 + R.r(-0.35, 0.35)], R.r(0.1, 0.19), R.r(0.06, 0.12), R.r(0.1, 0.18), R, 4, [0.85, 0.86, 0.8]); }
  return finish(M, G, "cabin_burned_");
}
function merge(L) { const p = [], n = [], ix = []; for (const g of L) { const b = p.length / 3, P = g.attributes.position.array, N = g.attributes.normal.array; for (let i = 0; i < P.length; i++) { p.push(P[i]); n.push(N[i]); } for (let i = 0; i < g.index.count; i++) ix.push(g.index.getX(i) + b); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3)); g.setIndex(ix); return g; }

// ---- the hearth inside: field stone to the rafters, an oak beam over the fire, its throat black with soot ----
// CX the fire's middle, ZB the back of the firebox (the floor's top at 0.07)
export function buildHearth(CX, ZB, fine = true) {
  const G = new THREE.Group(), M = gather(), R = rng(77), OW = 1.9, IW = 1.02, IH = 0.9, ZF = ZB + 0.66, n = fine ? 6 : 4, x0 = CX - OW / 2, x1 = CX + OW / 2, i0 = CX - IW / 2, i1 = CX + IW / 2;
  // (soot: thickest in the throat and over the opening, thinning up the breast)
  const sooty = (c, p) => { const dx = Math.max(0, Math.abs(p[0] - CX) - IW * 0.42), a = Math.exp(-dx * dx / 0.035) * (p[1] < IH ? 1 : Math.exp(-(p[1] - IH) / 0.45)) * 0.78, k = 1 - a; return [c[0] * k, c[1] * k * 0.98, c[2] * k * 0.95]; };
  const o = { n, toneAt: sooty, tone: [1.0, 0.98, 0.95], big: 1.05 };
  // the two sides of it, and their faces in to the fire
  masonry(M, 0.05, IH + 0.02, () => [x0, i0, ZB, ZF], "flr", R, o); masonry(M, 0.05, IH + 0.02, () => [i1, x1, ZB, ZF], "flr", R, o);
  // the firebox's back, leaning forward as it goes up to throw the heat out
  const black = k => (c => c.map(x => x * k));
  masonry(M, 0.05, 1.3, y => [i0 - 0.02, i1 + 0.02, ZB - 0.3, ZB + 0.02 + 0.12 * ss(0.5, 1.3, y)], "f", R, { n, big: 1.1, tone: [0.24, 0.22, 0.2], clay: [0.1, 0.09, 0.08], d: 0.03 }); void black;
  // the breast above, drawing in to the roof
  const half = y => lerp(OW / 2 - 0.05, 0.5, ss(1.15, 2.9, y)), front = y => lerp(ZF - 0.02, -2.42, ss(1.2, 3.0, y)); masonry(M, 1.12, 3.9, y => [CX - half(y), CX + half(y), -2.95, front(y)], "flr", R, { ...o, n });
  { const P = M.rock.p; for (let i = 0; i < P.length; i += 3) P[i + 1] = Math.min(P[i + 1], roofY(P[i]) - 0.09); }   // (no higher than the boards of the roof)
  // the throat over the fire, and its floor of brick-red clay and ash
  M.rock.grid(1, 1, (q, t) => ({ p: [lerp(i0, i1, q), 1.0, lerp(ZB, ZF, t)], u: q, v: t, c: [0.02, 0.018, 0.016] }));
  M.rock.grid(10, 8, (q, t) => { const a = Math.hypot(q - 0.5, (t - 0.45) * 0.8); return { p: [lerp(i0, i1, q), 0.085 + 0.035 * Math.exp(-a * a / 0.05) + R() * 0.006, lerp(ZF, ZB, t)], u: q * 1.2, v: t, c: [0.62, 0.58, 0.54].map(x => x * (0.35 + 0.65 * Math.exp(-a * a / 0.06)) * R.r(0.8, 1.05)) }; });
  // the beam: one squared oak, its edges eased, black underneath
  { const c = [0.56, 0.5, 0.44]; board(M, [CX, IH + 0.125, ZF - 0.07], [1, 0, 0], [0, 0, 1], OW + 0.16, 0.36, 0.25, R, { ch: 0.026, wob: 0.011, seg: 0.16, tint: c, col: (t, p) => { const k = 1 - 0.55 * Math.exp(-((p[0] - CX) ** 2) / 0.12) * ss(IH + 0.2, IH, p[1]); return t.map(x => x * k); } });
    board(M, [CX, IH + 0.275, ZF - 0.04], [1, 0, 0], [0, 0, 1], OW + 0.26, 0.46, 0.05, R, { ch: 0.01, wob: 0.006, seg: 0.25, tint: [0.66, 0.59, 0.52] }); }
  // the hearthstone: flags laid on the floor before the fire
  { let x = x0 - 0.04; const e = x1 + 0.04; while (x < e - 0.05) { let w = R.r(0.38, 0.6); if (x + w > e - 0.25) w = e - x; const d = R.r(0.26, 0.34), zf = ZF + 0.56; boulder(M, [x + w / 2, 0.062, ZF + 0.02 + d / 2 - 0.02], w / 2 - 0.005, 0.05, d / 2 - 0.004, R, 6, [0.92, 0.9, 0.87], "d", 0.1); boulder(M, [x + w / 2 + 0.0, 0.06, (ZF + d + zf) / 2], w / 2 - 0.005, 0.05, (zf - ZF - d) / 2 - 0.004, R, 6, [1, 0.98, 0.94], "d", 0.1); x += w; }
    for (const s of [0]) void s; }
  finish(M, G, "hearth_");

  // the irons: two dogs with their curled fronts, a crane off the side, a pot on its chain
  const I = [], bar = (a, b, r) => { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(), g = new THREE.CylinderGeometry(r, r, l, 7); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); I.push(g); }, ball = (p, r) => { const g = new THREE.SphereGeometry(r, 9, 7); g.translate(...p); I.push(g); }, ring = (p, r, t, ry = 0, rx = 0) => { const g = new THREE.TorusGeometry(r, t, 6, 16); g.rotateX(rx); g.rotateY(ry); g.translate(...p); I.push(g); };
  for (const s of [-1, 1]) { const x = CX + s * 0.25, z = ZB + 0.62; bar([x, 0.2, ZB + 0.12], [x, 0.2, z], 0.013); bar([x, 0.1, ZB + 0.14], [x, 0.2, ZB + 0.14], 0.012); bar([x, 0.2, z], [x, 0.43, z + 0.01], 0.014); ball([x, 0.45, z + 0.01], 0.026); bar([x, 0.2, z], [x - 0.075, 0.09, z + 0.03], 0.012); bar([x, 0.2, z], [x + 0.075, 0.09, z + 0.03], 0.012); }
  { const px = i0 + 0.06, pz = ZB + 0.3, kx = CX + 0.03, kz = ZB + 0.36; bar([px, 0.1, pz], [px, 0.86, pz], 0.014); bar([px, 0.82, pz], [kx + 0.12, 0.82, kz], 0.012); bar([px, 0.5, pz], [lerp(px, kx, 0.6), 0.815, lerp(pz, kz, 0.6)], 0.009);
    for (let k = 0; k < 3; k++) ring([kx, 0.795 - k * 0.034, kz], 0.017, 0.0042, k % 2 ? 0 : Math.PI / 2); const pot = new THREE.LatheGeometry([[0.001, 0], [0.07, 0.006], [0.115, 0.035], [0.135, 0.085], [0.128, 0.135], [0.1, 0.165], [0.098, 0.178], [0.116, 0.19], [0.108, 0.192], [0.09, 0.178], [0.001, 0.17]].map(p => new THREE.Vector2(...p)), 20); pot.translate(kx, 0.47, kz); I.push(pot);
    { const g = new THREE.TorusGeometry(0.105, 0.0055, 6, 14, Math.PI); g.scale(1, 0.78, 1); g.translate(kx, 0.648, kz); I.push(g); } for (const a of [0.5, 2.6, 4.7]) bar([kx + Math.cos(a) * 0.08, 0.485, kz + Math.sin(a) * 0.08], [kx + Math.cos(a) * 0.1, 0.43, kz + Math.sin(a) * 0.1], 0.01); }
  const iron = new THREE.Mesh(merge(I), cabinMats().iron); iron.name = "hearth_iron"; iron.castShadow = iron.receiveShadow = true; G.add(iron);
  return G;
}
// what the rest of the house's things are made of too: one plain way to lay boards and logs for them
export const joinery = { gather, finish, log, board, stone, boulder, rng };
