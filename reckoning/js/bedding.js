// ===========================================================================
//  FORESTER: RECKONING — Copyright (c) 2026 Roan Fraese / DeadlyDog Productions
// ===========================================================================

// BEDDING: cloth that lies as cloth does. A straw tick, lumpy and slept in, a wool blanket thrown over it that hangs in
// folds at the sides, and a pillow with a head's hollow in it, in place of rounded boxes. Each is one sheet of cloth, laid
// over a form and let fall at its edges.

import { THREE } from "./core.js";

const clamp = (x, a, b) => x < a ? a : x > b ? b : x, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hash = (x, y, s) => { const h = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return h - Math.floor(h); };
const noise = (x, y, s) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (hash(i, j, s) * (1 - a) + hash(i + 1, j, s) * a) * (1 - b) + (hash(i, j + 1, s) * (1 - a) + hash(i + 1, j + 1, s) * a) * b - 0.5; };
const GEO = new Map();
// w across, d long, h high, its edge turned down over a round of r and hanging by drop; bulge the swell of its middle;
// fold how deep the hanging folds are; col(x, z, down) its colour
function sheet(key, { w, d, h, r = 0.06, drop = 0, bulge = 0.03, wr = 0.008, fold = 0, nx = 22, nz = 30, seed = 1, col, shape, turn = 0 }) {
  if (GEO.has(key)) return GEO.get(key);
  const hw = w / 2 - r, hd = d / 2 - r, L = r * Math.PI / 2 + drop, P = [], C = [], I = [], c = new THREE.Color();
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const X = (i / nx * 2 - 1) * (hw + L), Z = (j / nz * 2 - 1) * (hd + L), ix = clamp(X, -hw, hw), iz = clamp(Z, -hd, hd), ox = X - ix, oz = Z - iz, q = Math.min(Math.hypot(ox, oz), L), l = Math.hypot(ox, oz) || 1, a = Math.min(q / r, Math.PI / 2);
    let out = r * Math.sin(a), down = r * (1 - Math.cos(a)) + Math.max(0, q - r * Math.PI / 2); const per = Math.abs(ox) > Math.abs(oz) ? Z : X;
    const k = ss(0.3, 1, down / (r + drop || 1)); if (fold) out += fold * k * (0.6 + Math.sin(per * 19 + seed) * 0.8 + Math.sin(per * 31 + seed * 2.1) * 0.4) + 0.02 * k;
    let x = ix + ox / l * out, z = iz + oz / l * out, y = h - down; const e = (1 - Math.pow(Math.min(1, Math.abs(X) / (w / 2)), 4)) * (1 - Math.pow(Math.min(1, Math.abs(Z) / (d / 2)), 4)), t = Math.max(0, e);
    y += bulge * t + (noise(x * 5, z * 5, seed) * 2.4 + noise(x * 11 + z * 4, z * 9, seed + 3) * 1.3 + Math.pow(1 - Math.abs(noise(x * 7 + z * 9, z * 3.2 - x * 2, seed + 7)) * 2, 6) * 0.9) * wr * (0.3 + 0.7 * Math.min(1, t * 2)) * (1 - ss(0, r, down) * 0.7);
    // (a turned-back edge at the head of it: twice as thick, and rolled)
    if (turn) y += turn * ss(-hd + 0.2, -hd + 0.14, Z) * (1 - ss(0, r, down) * 0.5);
    if (shape) [x, y, z] = shape(x, y, z, X / (w / 2), Z / (d / 2)); P.push(x, Math.max(0.006, y), z); c.set(col ? col(X, Z, down) : 0xffffff); const s = (1 - 0.3 * ss(0.1, 1, down / (r + drop || 1))) * (1 + noise(X * 3, Z * 3, seed + 11) * 0.16); C.push(c.r * s, c.g * s, c.b * s);
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); g.userData.ownColor = true; GEO.set(key, g); return g;
}
const TICK = (x) => Math.abs(((x + 9) % 0.075) - 0.0375) < 0.0045 ? 0x6f7680 : 0xa59778, band = (z, at, w) => Math.abs(z - at) < w;
const WOOL = (x, z) => { for (const e of [-0.46, 0.5]) { if (band(z, e, 0.028)) return 0x70382c; if (band(z, e - 0.055, 0.007) || band(z, e + 0.055, 0.007)) return 0xa89a7e; } return 0x746858; };
const CHECK = (x, z) => { const a = Math.abs(((x + 9) % 0.19) - 0.095) < 0.022, b = Math.abs(((z + 9) % 0.19) - 0.095) < 0.022; return a && b ? 0x32201c : a || b ? 0x502a24 : 0x783c30; };
const pinch = (x, y, z, u, v) => { const k = Math.pow(Math.abs(u * v), 1.5); return [x * (1 + 0.05 * k), y - 0.055 * Math.exp(-(u * u * 3 + v * v * 3)) - 0.05 * k, z * (1 + 0.06 * k)]; };

// laid on a builder's cloth, at a spot and a turn
export function layPallet(cl, x, y, z, ry, k = 0) {
  cl.add(sheet("tick" + k, { w: 0.92, d: 1.9, h: 0.17, r: 0.075, drop: 0.1, bulge: 0.05, wr: 0.014, seed: 3 + k, col: TICK }), 0xffffff, x, y, z, 0, ry, 0);
  const at = (lx, lz) => [x + lx * Math.cos(ry) + lz * Math.sin(ry), z - lx * Math.sin(ry) + lz * Math.cos(ry)]; let [px, pz] = at(0.01, 0.3);
  cl.add(sheet("wool" + k, { w: 0.97, d: 1.24, h: 0.215, r: 0.06, drop: 0.1, bulge: 0.05, wr: 0.016, fold: 0.016, turn: 0.022, nx: 26, seed: 8 + k, col: WOOL }), 0xffffff, px, y, pz, 0, ry + 0.02, 0);
  [px, pz] = at(-0.02, -0.68); cl.add(sheet("pillow", { w: 0.6, d: 0.36, h: 0.12, r: 0.06, drop: 0.02, bulge: 0.05, wr: 0.01, nx: 18, nz: 14, seed: 5, col: () => 0xa79c86, shape: pinch }), 0xffffff, px, y + 0.17, pz, 0, ry + 0.07, 0);
}
export function layBed(cl, x, y, z, ry) {
  const at = (lx, lz) => [x + lx * Math.cos(ry) + lz * Math.sin(ry), z - lx * Math.sin(ry) + lz * Math.cos(ry)]; let [px, pz] = at(0, 0.01);
  cl.add(sheet("bedtick", { w: 0.86, d: 1.86, h: 0.2, r: 0.085, drop: 0.1, bulge: 0.055, wr: 0.013, seed: 13, col: TICK }), 0xffffff, px, y, pz, 0, ry, 0);
  [px, pz] = at(0, 0.3); cl.add(sheet("quilt", { w: 1.0, d: 1.26, h: 0.45, r: 0.065, drop: 0.24, bulge: 0.055, wr: 0.016, fold: 0.018, turn: 0.03, nx: 30, seed: 21, col: CHECK }), 0xffffff, px, y - 0.21, pz, 0, ry, 0);
  [px, pz] = at(0, -0.69); cl.add(sheet("pillowB", { w: 0.68, d: 0.38, h: 0.13, r: 0.065, drop: 0.02, bulge: 0.06, wr: 0.01, nx: 18, nz: 14, seed: 6, col: () => 0xada28b, shape: pinch }), 0xffffff, px, y + 0.2, pz, 0, ry - 0.04, 0);
}
