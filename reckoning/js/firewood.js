// ===========================================================================
//  FORESTER: RECKONING — Copyright (c) 2026 Roan Fraese / DeadlyDog Productions
// ===========================================================================

// SPLIT FIREWOOD. Every stack of it was six-sided posts, all alike. A billet is a quarter or a half of a log: bark on its
// round back, two split faces torn along the grain, and sawn ends with the rings of the tree in them; no two the same.

import { THREE } from "./core.js";

export const BILLET_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide });
const rand = s => { let a = (s * 7919 + 13) | 0; return () => { a = (a * 1664525 + 1013904223) | 0; return (a >>> 0) / 4294967296; }; };
const GEO = new Map();
// its two stuffs, bark and wood, lying along y, its middle at nought, r the log's half-thickness
function billet(r, len, k, spin = 0) {
  if (spin) { const key = `${r}|${len}|${k}|${spin}`; if (!GEO.has(key)) GEO.set(key, billet(r, len, k).map(g => g.clone().rotateY(spin))); return GEO.get(key); }   // (turned about its own length)
  const key = `${r}|${len}|${k}`; if (GEO.has(key)) return GEO.get(key);
  const R = rand(k + 1), span = k % 3 ? Math.PI * (0.52 + R() * 0.16) : Math.PI * 0.95, turn = R() * 6.28, B = [[], []], Sh = [[], []], NL = 7, NA = 7, NF = 9;
  const q = r * (k % 3 ? 1.5 : 1.25), cx = (k % 3 ? 0.55 : 0.42) * q, bend = (R() - 0.5) * r * 0.25;
  const at = (x, z, t) => { const c = Math.cos(turn), s = Math.sin(turn), u = x - cx; return [u * c - z * s + bend * Math.sin(t * Math.PI), (t - 0.5) * len, u * s + z * c]; };
  const tri = (w, a, b, c, sa, sb = sa, sc = sa) => { B[w].push(...a, ...b, ...c); Sh[w].push(sa, sb, sc); };
  const quad = (w, a, b, c, d, s0, s1 = s0) => { tri(w, a, b, c, s0, s0, s1); tri(w, b, d, c, s0, s1, s1); };
  // the bark, in ridges along it
  const ridge = Array.from({ length: NA * 2 + 1 }, () => 0.93 + R() * 0.1), tone = ridge.map(() => 0.7 + R() * 0.55);
  const arc = (i, t) => { const a = -span / 2 + span * i / (NA * 2), e = q * ridge[i] * (1 + Math.sin(t * 9 + i) * 0.012); return at(Math.cos(a) * e, Math.sin(a) * e, t); };
  for (let i = 0; i < NA * 2; i++) for (let j = 0; j < NL; j++) quad(0, arc(i, j / NL), arc(i + 1, j / NL), arc(i, (j + 1) / NL), arc(i + 1, (j + 1) / NL), tone[i]);
  // the split faces, torn in long splinters
  for (const sd of [-1, 1]) { const a = sd * span / 2, rim = ridge[sd < 0 ? 0 : NA * 2], off = Array.from({ length: NF + 1 }, (_, i) => i && i < NF ? (R() - 0.5) * r * 0.12 : 0), st = off.map(() => 0.74 + R() * 0.42);
    const f = (i, t) => { const e = q * rim * i / NF, o = off[i] * (0.6 + 0.4 * Math.sin(t * 5 + i * 2)); return at(Math.cos(a) * e - Math.sin(a) * o, Math.sin(a) * e + Math.cos(a) * o, t); };
    for (let i = 0; i < NF; i++) for (let j = 0; j < 3; j++) quad(1, f(i, j / 3), f(i + 1, j / 3), f(i, (j + 1) / 3), f(i + 1, (j + 1) / 3), st[i] * (0.96 + R() * 0.08)); }
  // the ends, ring on ring, paler at the sapwood and split by a crack or two
  for (const t of [0, 1]) for (let n = 0; n < 8; n++) for (let i = 0; i < NA * 2; i++) { const e = (m, u) => { const a = -span / 2 + span * m / (NA * 2), d = q * ridge[m] * u; return at(Math.cos(a) * d, Math.sin(a) * d, t); };
    const s = (n % 2 ? 1.12 : 0.9) * (0.82 + n * 0.035) * (i === 4 + (k % 5) && n > 2 ? 0.55 : 1); quad(1, e(i, n / 8), e(i + 1, n / 8), e(i, (n + 1) / 8), e(i + 1, (n + 1) / 8), s); }
  const out = B.map((p, w) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("shade", new THREE.Float32BufferAttribute(Sh[w], 1)); g.computeVertexNormals(); return g; });
  GEO.set(key, out); return out;
}
// one added to a builder, as a cylinder would be: r, length, place and turn; char 0 fresh to 1 burnt black
export function addBillet(b, r, len, x, y, z, rx = 0, ry = 0, rz = 0, k = 0, char = 0, spin = 0) {
  const [bark, wood] = billet(r, len, ((k % 9) + 9) % 9, spin), c = (hex, to) => new THREE.Color(hex).lerp(new THREE.Color(to), char);
  b.add(bark, c(0x57442f, 0x120d0a), x, y, z, rx, ry, rz); b.add(wood, c([0xb58e5e, 0xa67e50, 0xbf9b6c][((k % 3) + 3) % 3], 0x1e1510), x, y, z, rx, ry, rz);
}

// A STACK of it, w wide, laid as you'd lay it: each billet turned and set down where it fits snuggest on those below, so
// every one of them rests on something and none goes through another. The n-th is always in the same place, so a stack
// that's used from the top keeps the rest as they were. Ends toward +z: [across, up, turn about its length, which billet]
const LAID = new Map();
export function stackOf(n, w, r) {
  const key = w + "|" + r; if (!LAID.has(key)) LAID.set(key, { P: [], H: null, k: 0 }); const S = LAID.get(key), D = 0.01, NC = Math.round(w / D), TURNS = 24; if (!S.H) S.H = new Float32Array(NC);
  // (a billet's outline seen from its end, at each turn: how far down and up it reaches over each centimetre across)
  const shape = (k, t) => { const q = `${r}#${k}#${t}`; if (GEO.has(q)) return GEO.get(q); const pts = [], a = t / TURNS * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); for (const g of billet(r, 1, k)) { const p = g.attributes.position; for (let i = 0; i < p.count; i += 2) if (p.getY(i) < -0.49) { const x = p.getX(i), z = p.getZ(i); pts.push([x * c + z * s, -(z * c - x * s)]); } }
    // (its hull, and the hull's floor and roof)
    pts.sort((p, u) => p[0] - u[0] || p[1] - u[1]); const half = L => { const h = []; for (const p of L) { while (h.length > 1 && (h[h.length - 1][0] - h[h.length - 2][0]) * (p[1] - h[h.length - 2][1]) - (h[h.length - 1][1] - h[h.length - 2][1]) * (p[0] - h[h.length - 2][0]) <= 0) h.pop(); h.push(p); } return h; }, lo = half(pts), hi = half([...pts].reverse()).reverse(), x0 = lo[0][0], x1 = lo[lo.length - 1][0], m = Math.max(1, Math.round((x1 - x0) / D));
    const at = (h, x) => { for (let i = 1; i < h.length; i++) if (x <= h[i][0] + 1e-6) { const u = h[i - 1], v = h[i], d = v[0] - u[0]; return d < 1e-6 ? v[1] : u[1] + (v[1] - u[1]) * (x - u[0]) / d; } return h[h.length - 1][1]; }; const out = { x0, m, lo: [], hi: [] }; for (let i = 0; i < m; i++) { const x = x0 + (i + 0.5) * D; out.lo.push(at(lo, x)); out.hi.push(at(hi, x)); } GEO.set(q, out); return out; };
  while (S.P.length < n) { const k = (S.k * 5 + (S.k >> 2)) % 9; S.k++; let best = null;
    for (let t = 0; t < TURNS; t++) { const g = shape(k, t); for (let c = 0; c + g.m <= NC; c += 2) { let y = -9; for (let i = 0; i < g.m; i++) y = Math.max(y, S.H[c + i] - g.lo[i]); let gap = 0, top = -9; for (let i = 0; i < g.m; i++) { gap += y + g.lo[i] - S.H[c + i]; top = Math.max(top, y + g.hi[i]); } const score = top * 1.0 + gap * 0.055 + (c === 0 || c + g.m >= NC - 1 ? -0.01 : 0); if (!best || score < best.score) best = { score, t, c, y, g }; } }
    const { g, c, y, t } = best; for (let i = 0; i < g.m; i++) S.H[c + i] = y + g.hi[i]; S.P.push([(c * D - g.x0) - w / 2, y, t / TURNS * Math.PI * 2, k]); }
  return S.P.slice(0, n);
}
