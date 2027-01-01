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
function billet(r, len, k) {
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
export function addBillet(b, r, len, x, y, z, rx = 0, ry = 0, rz = 0, k = 0, char = 0) {
  const [bark, wood] = billet(r, len, ((k % 9) + 9) % 9), c = (hex, to) => new THREE.Color(hex).lerp(new THREE.Color(to), char);
  b.add(bark, c(0x57442f, 0x120d0a), x, y, z, rx, ry, rz); b.add(wood, c([0xb58e5e, 0xa67e50, 0xbf9b6c][((k % 3) + 3) % 3], 0x1e1510), x, y, z, rx, ry, rz);
}
