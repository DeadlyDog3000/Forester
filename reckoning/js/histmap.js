// ===========================================================================
//  FORESTER: RECKONING — Copyright (c) 2026 Roan Fraese / DeadlyDog Productions
// ===========================================================================

// THE FIELDS AS THEY WERE: a historical battle's ground shaped like its own — the Boyne running between the two
// armies, the Kahlenberg's slopes and vineyards falling towards Vienna's spires, the Bussex Rhine's ditch in front of
// the King's camp, the Tisza behind the bridgehead at Zenta with the bridge the Turks were crossing by — and the
// buildings that stood there: churches, cottages, a castle, a city's walls and towers far off, the Turkish tents.
//
// Laid out along the field's own line: u runs from the first side of history.js's battle (west) towards the second
// (east), v across; if you fight for the second side the field is turned about, so your side is always the west.
// What the battle's map lists:
//   low     the field's level a little over the water (a river's plain), not the country's own
//   ramp    [u0, h0, u1, h1]: the ground rising or falling across the field, between the two
//   hills   [{u, v, r, h}]: a rise
//   rivers  [{u | v, w, d}]: water across the field (at u) or along it (at v): w wide, d deep
//   marsh   {u0, u1}: low wet ground, pools in it
//   snow    the ground white
//   things  what stands on it: [kind, u, v, ...]

import { THREE, mat, groundTexture, cobbled, addDetail } from "./core.js";
import { makeHorse, modelCopy, TREE, FOL } from "./models.js";
import { WATER } from "./mp/terrain.js";
import { mergeGeometries } from "../lib/utils/BufferGeometryUtils.js";
// (the shortest way from a point to a segment)
const segDist = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1e-9; const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L)); return Math.hypot(px - ax - dx * t, py - ay - dy * t); };

const ss = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
const hsh = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };

// a town's plan, shared by the ground (its rampart) and what's built on it
export function townPlan(rank, style = "") {
  // (Vienna, 1683: the Emperor's seat behind the highest works in the Empire — a curtain of dressed stone nearly five
  //  metres over its walk's foot, two great bastions out before it, a dry ditch, a ravelin, the covered way and glacis)
  if (style === "vienna") return { wallU: 8, Hr: 4.6, top: 7, inner: 8 + 7 + 8, gate: 3.2, W: 74, tower: 40, guns: [-16, 16, -64, 64], vienna: true };
  return { wallU: 8, Hr: rank >= 3 ? 3.4 : 2.9, top: 6, inner: 8 + 6 + 7, gate: 3, W: rank >= 3 ? 66 : rank === 2 ? 58 : 48, tower: 30, guns: [-15, 15, -42, 42] };
}
// VIENNA'S WORKS, laid out in the town's own frame (uu in from the field, v along the front): the curtain's face, the
// Burg and Löbel bastions (pentagons out into the ditch, their gorges on the curtain), the Burg ravelin before the gate,
// and the ditch's measures. Shared by the ground (shapeField digs the ditch, raises the bastions) and the builder.
export function viennaWorks(P) {
  const faceU = P.wallU - 0.8;
  const bast = [-P.tower, P.tower].map(vb => ({ vb, pts: [[faceU + 0.8, vb - 12], [faceU - 8, vb - 12], [faceU - 21, vb], [faceU - 8, vb + 12], [faceU + 0.8, vb + 12]] }));
  return { faceU, bast, rav: [[faceU - 12, -14], [faceU - 26, 0], [faceU - 12, 14]], moat: 9, D: 3.2 };
}
// signed distance from a point to a closed polygon (negative inside)
export function polyDist(x, y, pts) {
  let d = Infinity, inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, ay] = pts[j], [bx, by] = pts[i];
    d = Math.min(d, segDist(x, y, ax, ay, bx, by));
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
  }
  return inside ? -d : d;
}
// AN ORDINARY BATTLE'S FIELD: no two alike, as no two fields were — made from the battle's own seed, so both players of
// a battle online, and its replay, stand on the same ground. Its lines stand at u = ∓dx.
//   the ground often higher at one end — one side holding the rise, the other to come up at it;
//   a knoll or two out on the flanks, now and then a low crest between the lines to hide behind and fight over;
//   a brook across the field, to be forded under fire, or a stream down one flank;
//   a hamlet on one flank — cottages, maybe a chapel — that will be fought for; a mill; a vineyard on a slope.
export function fieldMap(seed, dx) {
  let s = (seed | 0) ^ 0x5bd1e995 || 9;
  const r = () => (s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 | 0, ((s >>> 0) % 1e6) / 1e6);
  const side = () => (r() < 0.5 ? -1 : 1);
  const M = { hills: [], rivers: [], things: [], r1: dx * 2.4, r2: dx * 4 };
  if (r() < 0.7) { const h = 4 + r() * 5; M.ramp = side() < 0 ? [-dx - 15, h, dx * 0.25, 0] : [-dx * 0.25, 0, dx + 15, h]; }
  const nk = 1 + Math.floor(r() * 3);
  for (let i = 0; i < nk; i++) M.hills.push({ u: (r() * 2 - 1) * dx * 0.95, v: side() * (26 + r() * 40), r: 18 + r() * 24, h: 4 + r() * 7 });
  if (r() < 0.4) M.hills.push({ u: (r() - 0.5) * dx * 0.5, v: (r() - 0.5) * 30, r: 24 + r() * 14, h: 2 + r() * 2.5 });
  const brook = r();
  if (brook < 0.3) M.rivers.push({ u: (r() - 0.5) * dx * 0.7, w: 4 + r() * 3, d: 0.6, bank: 3 });
  else if (brook < 0.5) M.rivers.push({ v: side() * (58 + r() * 15), w: 7 + r() * 5, d: 1.1, bank: 4 });
  if (r() < 0.6) {
    const sv = side(), u0 = (r() - 0.5) * dx * 0.9, v0 = sv * (46 + r() * 16), n = 2 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) M.things.push(["house", u0 + (i - (n - 1) / 2) * (10 + r() * 4) + (r() - 0.5) * 3, v0 + (r() - 0.5) * 9 + (i % 2) * sv * 8, (r() - 0.5) * 0.5, 6 + r() * 2.5, 4.5 + r() * 1.5, r() < 0.3 ? "tile" : "thatch"]);
    if (r() < 0.45) M.things.push(["church", u0 + (r() - 0.5) * 20, v0 + sv * (18 + r() * 6), (r() - 0.5) * 0.4, 14 + r() * 6, 6 + r() * 6]);
  }
  if (r() < 0.25) M.things.push(["mill", side() * dx * (0.3 + r() * 0.6), side() * (60 + r() * 15)]);
  if (r() < 0.2) { const u0 = (r() - 0.5) * dx, v0 = side() * (40 + r() * 20); M.things.push(["vines", u0 - 14, u0 + 14, v0 - 10, v0 + 10]); }
  return M;
}

// A GROUND BOUGHT IN THE MUSTER (against bots): the field made for a fight of its own kind, from the battle's seed like
// any other — you at u = −dx, they at +dx. null: the ordinary field.
//   winter: the ordinary field under snow; river: a river across the middle, a ford and a bridge of boats over it;
//   heights: the ridge yours, the slope theirs to climb, a chapel on its crest; village: a village between the lines,
//   its cottages round a green and its church, to be fought through; castle: a castle on a rise on the flank, the field
//   at its foot; holdtown / stormtown: a walled town, its walls yours to hold, or theirs and yours to storm
export function groundMap(k, seed, dx) {
  let s = ((seed | 0) ^ 0x2c1b3c6d) || 7;
  const r = () => (s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 | 0, ((s >>> 0) % 1e6) / 1e6);
  const base = () => fieldMap(seed, dx);
  if (k === "winter") return { ...base(), snow: true };
  if (k === "river") {
    const M = base(); M.ramp = null; M.rivers = [{ u: (r() - 0.5) * 6, w: 13 + r() * 4, d: 0.85, bank: 4 }]; const bv = (r() < 0.5 ? -1 : 1) * (18 + r() * 14);
    M.things = M.things.filter(t => t[0] !== "mill" && t[0] !== "vines"); M.things.push(["bridge", -13, 13, bv, 4.5], ["mill", (r() < 0.5 ? -1 : 1) * 22, -bv * 1.9]);
    return M;
  }
  if (k === "heights") {
    const M = { hills: [{ u: -dx * 0.9, v: -40, r: 30, h: 5 }, { u: -dx * 0.9, v: 42, r: 28, h: 4 }], rivers: [], r1: dx * 2.4, r2: dx * 4, ramp: [-dx * 0.2, 0, -dx + 6, 9 + r() * 3] };
    M.things = [["church", -dx - 14, (r() - 0.5) * 30, Math.PI / 2, 14, 8], ["house", dx * 0.55, 44, 0.2, 7, 5], ["house", dx * 0.55 + 10, 52, -0.1, 6.5, 5, "tile"]];
    return M;
  }
  if (k === "village") {
    const M = { ...base(), things: [] }; M.ramp = null; M.rivers = [];
    const ring = 9; for (let i = 0; i < ring; i++) { const a = i / ring * Math.PI * 2 + r() * 0.2, rr = 17 + r() * 5, u = Math.cos(a) * rr * 0.75, v = Math.sin(a) * rr * 1.35;
      if (Math.abs(v) < 6) continue;   // (the street through it left open, east and west)
      M.things.push(["house", u, v, -a + (r() - 0.5) * 0.3, 6.5 + r() * 2, 4.5 + r() * 1.2, r() < 0.35 ? "tile" : "thatch"]); }
    M.things.push(["church", (r() - 0.5) * 8, (r() < 0.5 ? -1 : 1) * 36, Math.PI / 2, 16, 10], ["vines", -dx * 0.55, -dx * 0.25, 30, 48]);
    return M;
  }
  if (k === "castle") {
    const sv = r() < 0.5 ? -1 : 1, M = { ...base(), things: [] }; M.ramp = null;
    M.hills = [{ u: 0, v: sv * 66, r: 20, h: 7, flat: 33 }, ...M.hills.filter(H => Math.sign(H.v) !== sv)];
    M.things.push(["castle", 0, sv * 66, 1.1], ["house", -dx * 0.3, sv * 34, 0.3, 7, 5], ["house", dx * 0.3, sv * 36, -0.2, 6.5, 5, "tile"]);
    return M;
  }
  if (k === "holdtown" || k === "stormtown") {
    const d = k === "holdtown" ? -1 : 1;
    return { snow: false, things: [["town", d, 2, 1, (seed % 100000) | 0, 0], ["tents", -d * (dx + 14), -d * (dx + 34), -30, 30, 10, "canvas", "ridge"]] };
  }
  return null;
}

// the ground reshaped: called before any of it is built (the terrain's chunks, its trees, the field's works)
export function shapeField(w, C, b, flip) {
  const M = b.map || {}, L = w.land; if (!L.setSculpt) return;
  L.setSculpt(null);
  const sg = flip ? -1 : 1, H0 = L.heightAt(C.x, C.z);
  const tw = (M.things || []).find(t => t[0] === "town" && t[3]), TW = tw ? { d: tw[1] || 1, L: townPlan(tw[2] || 2, tw[6]) } : null;
  const VW = TW && TW.L.vienna ? viennaWorks(TW.L) : null;
  // (the ground under the works drawn in fine facets: from the foot of the approaches — or, a plain wall, just before it —
  //  to the back of the rampart, the town's whole width and a margin)
  if (TW) { const P = TW.L, ua = VW ? VW.faceU - VW.moat - 72 : P.wallU - 6, ub = P.inner + 4, xa = C.x + sg * TW.d * ua, xb = C.x + sg * TW.d * ub, vw = P.W + 14;
    w.fineZone = { x0: Math.min(xa, xb), x1: Math.max(xa, xb), z0: C.z - vw, z1: C.z + vw }; }
  else w.fineZone = null;
  const Hb = M.low ? WATER + Math.max(2.8, M.low === true ? 2.8 : M.low) : H0;
  const wet = (M.rivers && M.rivers.length) || M.marsh;
  const R1 = M.r1 || (wet ? 160 : 110), R2 = M.r2 || (wet ? 330 : 220);
  const ramp = u => { if (!M.ramp) return 0; const [u0, h0, u1, h1] = M.ramp; return h0 + (h1 - h0) * ss((u - u0) / (u1 - u0)); };
  L.setSculpt((h, x, z) => {
    const u = (x - C.x) * sg, v = z - C.z, r = Math.hypot(u, v);
    if (r > R2 + 40) return h;
    let base = Hb + ramp(u) + Math.sin(u * 0.031 + v * 0.017) * 0.35 + Math.sin(v * 0.043 - u * 0.012) * 0.3;
    for (const H of M.hills || []) {
      // (a hill with a level top — a castle's: the ground under its walls and towers all of a height, falling away past them)
      if (H.flat) { const e = Math.max(0, Math.hypot(u - H.u, v - H.v) - H.flat) / H.r; if (e < 1.6) base += H.h * Math.exp(-e * e * 2.2); continue; }
      const d = Math.hypot(u - H.u, v - H.v) / H.r; if (d < 1.6) base += H.h * Math.exp(-d * d * 2.2); }
    if (M.marsh) { const k = ss((u - M.marsh.u0) / 25) * (1 - ss((u - M.marsh.u1) / 25)); if (k > 0) base = base + (WATER + 0.25 + (hsh(Math.floor(u / 9), Math.floor(v / 9)) - 0.55) * 1.1 - base) * k; }
    const k = r < R1 ? 1 : 1 - ss((r - R1) / (R2 - R1));
    let y = h + (base - h) * k;
    // (a walled town's rampart: the earth piled behind its wall, the walk along its top, a slope down inside — cut
    //  through at the gate)
    // (inside a walled town: the ground graded level, as a town's was — no hills under its streets and houses; it
    //  meets the country again past its flank walls and its far end)
    if (TW) { const uu = TW.d * u, P = TW.L, av = Math.abs(v); const kin = ss((uu - P.wallU + 2) / 4) * (1 - ss((uu - 132) / 10)) * (1 - ss((av - P.W - 7) / 8)); if (kin > 0) y += (Hb + ramp(TW.d * (P.wallU + 40)) - y) * kin; }
    if (TW) { const uu = TW.d * u, P = TW.L, av = Math.abs(v); if (av < P.W + 6 && uu > P.wallU - 0.3 && uu < P.inner + 1) {
      // (its foot at the wall's inner face and up to the walk within a metre: begun inside the wall's thickness, the
      //  ground's coarse triangles carried the slope out through the stone and across the gate, earth on the face)
      const rise = uu < P.wallU + 1 ? ss((uu - P.wallU + 0.3) / 1.3) : uu < P.wallU + P.top ? 1 : 1 - ss((uu - P.wallU - P.top) / (P.inner - P.wallU - P.top));
      const cut = av < P.gate + 0.6 ? 0 : av < P.gate + 1.6 ? ss(av - P.gate - 0.6) : 1, ends = 1 - ss((av - P.W - 3) / 3);
      y += P.Hr * rise * cut * ends; } }
    // (Vienna: the ditch dug out before the curtain and round the bastions, the bastions' earth raised to the walk, the
    //  ravelin an island of earth before the gate; beyond the ditch the covered way and the glacis falling away to the
    //  field — and the Turks' approaches zigzagged up it. A breach made: the rubble of the face slid out into the ditch,
    //  a slope from its floor to the bastion's top)
    if (VW) y = viennaGround(y, TW.d * u, v, TW.L, VW, M);
    // (a river: its bed below the water, its banks drawn down to it — on across the whole of the reshaped country)
    for (const R of M.rivers || []) {
      // (never ruled straight: it winds a little, as a river does)
      const d = R.u != null ? Math.abs(u - R.u - Math.sin(v * 0.019 + R.u) * R.w * 0.35 - Math.sin(v * 0.047) * 2.5) : Math.abs(v - R.v - Math.sin(u * 0.017 + R.v) * R.w * 0.35 - Math.sin(u * 0.043) * 2.5), hw = R.w / 2, bank = R.bank || 5;
      // (its banks low, a hand or two over the water: the field slopes gently down to it over a broad strip — a river's
      //  meadows — instead of dropping into a gully a man's height deep before the water begins)
      const lip = WATER + 0.3, flat = Math.max(22 + R.w * 0.25, (y - lip) * 8);
      if (d > hw + bank + flat || r > R2 + 20) continue;
      if (d > hw + bank) { if (y > lip) y = lip + (y - lip) * ss((d - hw - bank) / flat); continue; }
      // (fordable: never more than waist deep in the middle, so a man wades it, slowed, and isn't swimming — the field's
      //  rivers were crossed on foot, the guns dragged through)
      const bed = WATER - Math.min(R.d, 0.85) * (1 - ss((d - hw * 0.4) / (hw * 0.6 + 0.01)) * 0.75) - 0.05;
      const e = d < hw ? 0 : ss((d - hw) / bank);
      y = Math.min(y, bed + (lip - bed) * e);
    }
    return y;
  });
  if (M.snow) w.snowLine = Hb - 18;
}

function viennaGround(y, uu, v, P, V, M) {
  const av = Math.abs(v), ends = 1 - ss((av - P.W - 2) / 10);
  if (ends <= 0) return y;
  let dm = V.faceU - uu, inB = Infinity;
  for (const b of V.bast) { const q = polyDist(uu, v, b.pts); dm = Math.min(dm, q); inB = Math.min(inB, q); }
  const dr = polyDist(uu, v, V.rav), d = Math.min(dm, dr);
  // (a bastion's terreplein: level with the walk behind the curtain, its edge hidden under the revetment)
  if (inB < 0) return y + P.Hr * ss(-inB / 1.0) * ends;
  if (dm < 0) return y;
  // (the ravelin: earth three metres over the field, its slopes steep)
  if (dr < 0) return y + 2.6 * ss(-dr / 3.2) * ends;
  const m = V.moat, D = V.D;
  let h = d < m ? -D : d < m + 2.5 ? -D * (1 - ss((d - m) / 2.5)) : d < m + 8.5 ? 0 : d < m + 10.5 ? 1.3 * ss((d - m - 8.5) / 2) : d < m + 28 ? 1.3 * (1 - ss((d - m - 10.5) / 17.5)) : 0;
  // (the way to the gate: an earth causeway under the bridge, across the ditch to the ravelin)
  if (Math.abs(v) < P.gate - 0.2 && uu > V.faceU - 13) h = Math.max(h, -0.05);
  // (the Turks' approaches: trenches zigzagging up the glacis at the bastions' points, the spoil thrown up on the side
  //  toward the walls)
  if (M.trenches) for (const L of viennaTrenches(P, V)) for (let i = 1; i < L.length; i++) {
    const s = segDist(uu, v, L[i - 1][0], L[i - 1][1], L[i][0], L[i][1]);
    if (s < 1.4) h -= 1.25 * (1 - ss((s - 0.9) / 0.5)); else if (s < 3.4) h += 0.7 * Math.sin((s - 1.4) / 2 * Math.PI);
  }
  // (the breach: the bastion's face blown into the ditch — a slope of rubble from the floor up to its top)
  if (M.breach != null) {
    const b = V.bast.find(q => q.vb === M.breach); if (b) {
      const [a, c] = b.vb < 0 ? [b.pts[2], b.pts[3]] : [b.pts[1], b.pts[2]], mx = (a[0] + c[0]) / 2, my = (a[1] + c[1]) / 2, ex = c[0] - a[0], ey = c[1] - a[1], L = Math.hypot(ex, ey);
      const al = ((uu - mx) * ex + (v - my) * ey) / L, out = -((uu - mx) * ey - (v - my) * ex) / L * Math.sign(-ey || 1);
      const across = Math.abs(al), o = Math.abs(((uu - mx) * ey - (v - my) * ex) / L);
      if (across < 8 && o < 13) { const top = P.Hr - 0.4 - o * ((P.Hr - 0.4 + D) / 12), w2 = 1 - ss((across - 5) / 3); h = Math.max(h, top * w2 + h * (1 - w2)); }
      void out;
    }
  }
  return y + h * ends;
}
// (the zigzags, in the town's frame: from the field's far side up to the covered way before each bastion's point)
export function viennaTrenches(P, V) {
  const out = [];
  for (const b of V.bast) { const s = b.pts[2]; const u0 = s[0] - V.moat - 9, vb = b.vb, k = Math.sign(vb) || 1;
    out.push([[u0 - 44, vb + k * 6], [u0 - 34, vb - k * 5], [u0 - 24, vb + k * 5], [u0 - 14, vb - k * 4], [u0 - 5, vb + k * 2]]); }
  // (and the third parallel, joining them along the glacis' foot)
  out.push([[V.bast[0].pts[2][0] - V.moat - 37, V.bast[0].vb - 8], [V.bast[1].pts[2][0] - V.moat - 37, V.bast[1].vb + 8]]);
  return out;
}

// what stood on it: built once the ground is, into the world's own scene (and gone with it)
export function buildThings(w, C, b, flip) {
  const M = b.map || {}; if (!M.things || !M.things.length) return null;
  const sg = flip ? -1 : 1, g = new THREE.Group(), cols = [], breaks = [], palisade = [], smokes = []; let tgt = g, siege = null;
  const at = (u, v) => ({ x: C.x + u * sg, z: C.z + v });
  const y = (x, z) => w.heightAt(x, z);
  const M_ = {
    wall: mat(0xb8ad96, { surface: "plaster" }), whitewash: mat(0xd8d0bc, { surface: "plaster" }), thatch: mat(0x8a7444), tile: mat(0x8a3a28, { surface: "tiles" }), slate: mat(0x4a4c52, { surface: "tiles" }), copper: mat(0x5a8a78), wood: mat(0x5a4632, { surface: "wood" }),
    stone: mat(0x8a8478, { surface: "stone" }), dark: mat(0x3a3430, { surface: "wood" }), plaster: mat(0xcfc0a0, { surface: "plaster" }), ochre: mat(0xc8a46a, { surface: "plaster" }), brick: mat(0x9a5a40, { surface: "brick" }), tile2: mat(0x9c5236, { surface: "tiles" }),
    brick2: mat(0x84462f, { surface: "brick" }), brick3: mat(0xa8684a, { surface: "brick" }), turf: mat(0x5c6a3a), timbered: mat(0xd8cfb8, { surface: "plaster" }), glass: mat(0x2b3238, { roughness: 0.35, metalness: 0.2 }), sill: mat(0xd2c8b4, { surface: "stone" }),
    ashlar: mat(0xa49a88, { surface: "stone" }), ashlar2: mat(0x938a7a, { surface: "stone" }), dressed: mat(0xcbbf9f, { surface: "stone" }), door: mat(0x4e3a26, { surface: "wood" }), iron: mat(0x26262a, { metalness: 0.4, roughness: 0.6 }), canvas: mat(0xe2d8c0, { surface: "cloth" }), red: mat(0xa8322a, { surface: "cloth" }), green: mat(0x4a7a48, { surface: "cloth" }), sailcloth: mat(0xcfc4a8, { surface: "cloth", side: THREE.DoubleSide }), brass: mat(0xb08a3a, { metalness: 0.7, roughness: 0.4 }), stake: mat(0x6a5238), vine: mat(0x4e6a2e),
  };
  // (Vienna's own: the pale limestone of its works and its great church, the plastered fronts of its houses in their
  //  ochres and buffs, the dark red-brown of its tiles, the palace's green copper)
  Object.assign(M_, { lime: mat(0xc2b79e, { surface: "stone" }), lime2: mat(0xaea38b, { surface: "stone" }), lime3: mat(0xd2c8b0, { surface: "stone" }),
    vOchre: mat(0xd6b67c, { surface: "plaster" }), vBuff: mat(0xdccfae, { surface: "plaster" }), vWhite: mat(0xe4ddcb, { surface: "plaster" }), vSalmon: mat(0xcf9f86, { surface: "plaster" }), vGrey: mat(0xc4beb0, { surface: "plaster" }),
    vTile: mat(0x7c3a28, { surface: "tiles" }), vTile2: mat(0x8e4a30, { surface: "tiles" }), gabion: mat(0x6e5c3e, { surface: "wood" }), verdigris: mat(0x6a9a86) });
  const box = (m, x, yy, z, sx, sy, sz, ry = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); o.position.set(x, yy, z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; tgt.add(o); return o; };
  const roof = (m, x, yy, z, sx, h, sz, ry = 0) => { const s = new THREE.Shape(); s.moveTo(-sx / 2 - 0.3, 0); s.lineTo(0, h); s.lineTo(sx / 2 + 0.3, 0); s.lineTo(-sx / 2 - 0.3, 0); const geo = new THREE.ExtrudeGeometry(s, { depth: sz + 0.6, bevelEnabled: false }); geo.translate(0, 0, -(sz + 0.6) / 2); const o = new THREE.Mesh(geo, m); o.position.set(x, yy, z); o.rotation.y = ry; o.castShadow = true; tgt.add(o); return o; };
  const cone = (m, x, yy, z, r, h, n = 8) => { const o = new THREE.Mesh(new THREE.ConeGeometry(r, h, n), m); o.position.set(x, yy + h / 2, z); o.castShadow = true; tgt.add(o); return o; };
  // a gatehouse, anywhere: a block of dressed stone across a wall, higher than it and crenellated, the way through it
  // under a low arch with a paler dressed surround and a keystone, arms over it; its doors two leaves of oak planks,
  // iron-strapped and studded, a wicket in one. In its own frame: x through the wall (out, +1 or -1, toward the
  // field), z along it; turned by ry about (cx, cz). Returns its doors' group, what's left when they're down, the crown.
  const gatehouse = ({ cx, cz, ry = 0, out, f0, y0, top, Th, gate, stoneA, stoneB, arms = true, flank = 0 }) => {
    const cr = Math.cos(ry), sr = Math.sin(ry), P = (lx, lz) => ({ x: cx + cr * lx + sr * lz, z: cz - sr * lx + cr * lz });
    const trim = M_.dressed;   // (paler than the wall, as a gate's dressed stone was: in the wall's own stone it read as nothing but lines)
    const spring = f0 + 2.75 + Math.max(0, gate - 3) * 0.4, rise = 1.2, crown = spring + rise, gh = Math.max(top + 1.7, crown + 2.4), half = gate + 0.3, depth = Th + 0.5;
    const archPath = (P2, w2, lo) => { P2.moveTo(-w2, lo); P2.lineTo(w2, lo); P2.lineTo(w2, spring); P2.absellipse(0, spring, w2, rise * w2 / gate, 0, Math.PI, false); P2.lineTo(-w2, lo); return P2; };
    // (an outline in the wall's own plane — z across, y up — given its thickness through x)
    const slab = (shape, th, m, xo = 0) => { const gg = new THREE.ExtrudeGeometry(shape, { depth: th, bevelEnabled: false, curveSegments: 18 }); gg.translate(0, 0, -th / 2); gg.rotateY(Math.PI / 2); const o = new THREE.Mesh(gg, m); const q = P(xo, 0); o.position.set(q.x, 0, q.z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; tgt.add(o); return o; };
    // (a block in the gatehouse's frame, tilted in the wall's plane by rx)
    const pc = (m, xo, yy, zo, sx, sy, sz, rx = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); const q = P(xo, zo); o.position.set(q.x, yy, q.z); o.rotation.order = "YXZ"; o.rotation.set(rx, ry, 0); o.castShadow = o.receiveShadow = true; tgt.add(o); return o; };
    const blk = new THREE.Shape(); blk.moveTo(-half, y0); blk.lineTo(half, y0); blk.lineTo(half, gh); blk.lineTo(-half, gh); blk.lineTo(-half, y0);
    blk.holes.push(archPath(new THREE.Path(), gate, f0 - 0.4));
    slab(blk, depth, stoneA);
    for (const s of [-1, 1]) pc(stoneB, out * (depth / 2 + 0.12), y0 + 1.6, s * (half + gate) / 2, 0.3, 2.4, half - gate);
    pc(trim, 0, gh - 0.6, 0, depth + 0.3, 0.26, half * 2 - 0.04);
    for (let k = -half + 0.55; k < half - 0.4; k += 1.7) pc(stoneA, out * 0.15, gh + 0.45, k + 0.4, depth - 0.3, 0.9, 1.0);
    // (towers either side of it, half round, out before the wall — a castle's; a town's gate stands between its own)
    if (flank) for (const s of [-1, 1]) { const q = P(out * (depth / 2 - 0.4), s * (half + flank * 0.8)); const t = new THREE.Mesh(new THREE.CylinderGeometry(flank, flank * 1.12, gh + 1.2 - y0, 16), stoneA); t.position.set(q.x, (gh + 1.2 + y0) / 2, q.z); t.castShadow = t.receiveShadow = true; tgt.add(t);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(flank + 0.25, flank + 0.25, 0.4, 16), trim); cap.position.set(q.x, gh + 1.1, q.z); cap.castShadow = true; tgt.add(cap); cone(M_.slate, q.x, gh + 1.3, q.z, flank + 0.4, flank * 1.6, 16);
      for (const yy of [f0 + 3.2, gh - 1.2]) pc(M_.dark, out * (depth / 2 - 0.4 + flank + 0.02), yy, s * (half + flank * 0.8), 0.06, 1.2, 0.22); }
    // the surround: dressed jambs up to the springing, voussoirs round the arch, a keystone at its crown
    const fx = out * (depth / 2 + 0.09);
    for (const s of [-1, 1]) for (let yy = f0, i = 0; yy < spring - 0.1; i++) { const hgt = Math.min(0.55, spring - yy), wdt = i % 2 ? 0.45 : 0.7; pc(trim, fx, yy + hgt / 2, s * (gate + wdt / 2 - 0.02), 0.18, hgt - 0.03, wdt); yy += hgt; }
    const ra = gate + 0.38, rb = rise + 0.38, N = 13;
    for (let i = 0; i < N; i++) { const t = (i + 0.5) / N * Math.PI, ca = Math.cos(t), sa = Math.sin(t), key = i === (N - 1) / 2, ang = Math.atan2(sa / rb, ca / ra);
      pc(trim, fx + (key ? out * 0.06 : 0), spring + sa * rb + (key ? 0.08 : 0), ca * ra, key ? 0.3 : 0.18, key ? 0.95 : 0.75, (Math.PI * (ra + rb) / 2) / N * (key ? 1.25 : 0.94), Math.PI / 2 - ang); }
    // the arms over the arch: a panel of stone, the shield on it red, a white castle of three towers
    if (arms) { const ay = crown + 1.35, ax = out * (depth / 2 + 0.06);
      pc(trim, ax, ay, 0, 0.12, 1.4, 1.6); pc(M_.red, ax + out * 0.07, ay + 0.05, 0, 0.06, 0.95, 0.85);
      for (const [zz, hgt, wd] of [[0, 0.5, 0.26], [-0.25, 0.34, 0.16], [0.25, 0.34, 0.16]]) pc(M_.whitewash, ax + out * 0.11, ay - 0.2 + hgt / 2, zz, 0.05, hgt, wd);
      pc(M_.whitewash, ax + out * 0.11, ay - 0.27, 0, 0.05, 0.12, 0.66); }
    const keep = tgt, grp = new THREE.Group(), rub = new THREE.Group(); tgt = grp;
    // the doors: two leaves filling the arch, set in a little from its face, the planks showing in their seams
    const dx = -out * 0.15, th2 = 0.24, lo = f0 - 0.3, studs = [];
    for (const s of [-1, 1]) {
      const leaf = new THREE.Shape(); leaf.moveTo(0, lo); leaf.lineTo(s * gate, lo); leaf.lineTo(s * gate, spring);
      if (s > 0) leaf.absellipse(0, spring, gate, rise, 0, Math.PI / 2, false); else leaf.absellipse(0, spring, gate, rise, Math.PI, Math.PI / 2, true);
      leaf.lineTo(0, lo); slab(leaf, th2, M_.door, dx);
      // (the shape's z runs the other way to the frame's once turned: each leaf's iron laid on its own side)
      const face = dx + out * (th2 / 2 + 0.012), zs = -s;
      for (let zz = 0.42; zz < gate - 0.1; zz += 0.42) { const hgt = spring - lo + rise * Math.sqrt(Math.max(0, 1 - (zz / gate) ** 2)) - 0.08; pc(M_.dark, face, lo + hgt / 2, zs * zz, 0.02, hgt, 0.035); }
      for (const hy of [0.55, 1.6, spring - f0 - 0.2]) { pc(M_.iron, face + out * 0.01, f0 + hy, zs * gate / 2, 0.03, 0.13, gate - 0.12); for (let zz = 0.25; zz < gate - 0.1; zz += 0.36) studs.push([face + out * 0.03, f0 + hy, zs * zz]); }
      pc(M_.iron, face + out * 0.01, (lo + spring) / 2, zs * (gate - 0.12), 0.03, spring - lo - 0.2, 0.16);
    }
    for (const [xo, yy, zz] of studs) pc(M_.iron, xo, yy, zz, 0.05, 0.07, 0.07);
    { const wz = -gate * 0.55, face = dx + out * (th2 / 2 + 0.03); for (const [yy, hh2, zz, wz2] of [[f0 + 1.85, 0.08, wz, 0.95], [f0 + 0.05, 0.08, wz, 0.95], [f0 + 0.95, 1.85, wz - 0.47, 0.08], [f0 + 0.95, 1.85, wz + 0.47, 0.08]]) pc(M_.iron, face, yy, zz, 0.03, hh2, wz2); }
    // (battered down: the two leaves lying in the way, askew)
    tgt = rub; for (const [lx, lz, a2] of [[out * 2.2, -gate * 0.45, 0.2], [out * 1.5, gate * 0.5, -0.25]]) { const q = P(lx, lz); const o = new THREE.Mesh(new THREE.BoxGeometry(spring - f0 + 0.6, th2, gate * 0.95), M_.door); o.position.set(q.x, f0 + 0.2, q.z); o.rotation.order = "YXZ"; o.rotation.set(0, ry + a2, 0.04); o.castShadow = o.receiveShadow = true; tgt.add(o); }
    tgt = keep; rub.visible = false; keep.add(grp, rub);
    return { grp, rub, crown, P };
  };
  const solid = (x, z, hw, hd, ry, top) => { if (Math.hypot(x - C.x, z - C.z) < 200) { const c = w.col.addOBox(x, z, hw, hd, ry, top); cols.push(c); return c; } return null; };
  const B = {
    // a cottage: whitewashed or stone, a thatched or tiled roof
    house(u, v, ry = 0, sx = 7, sz = 5, kind = "thatch") {
      const p = at(u, v), y0 = Math.min(y(p.x - 3, p.z), y(p.x + 3, p.z), y(p.x, p.z - 3), y(p.x, p.z + 3)), r = ry * sg;
      box(kind === "tile" ? M_.whitewash : M_.wall, p.x, y0 + 1.4, p.z, sx, 3.6, sz, r);
      roof(M_[kind] || M_.thatch, p.x, y0 + 3.2, p.z, sx, 2.6, sz, r + Math.PI / 2 * 0);
      // (two small windows and a door on its front, a window behind: a cottage, not a whitewashed block)
      const cr = Math.cos(r), sr = Math.sin(r), lp = (lx, lz) => [p.x + lx * cr + lz * sr, p.z - lx * sr + lz * cr];
      for (const [lx, fz, door] of [[-sx * 0.28, 1, 0], [sx * 0.28, 1, 0], [0, 1, 1], [0, -1, 0]]) {
        const [wx, wz] = lp(lx, fz * (sz / 2 + 0.03));
        if (door) box(M_.door, wx, y0 + 0.95, wz, 0.95, 1.9, 0.08, r);
        else {
          box(M_.glass, wx, y0 + 1.75, wz, 0.75, 0.8, 0.06, r);
          // (its shutters, folded back either side, and a sill under it)
          for (const e of [-1, 1]) { const [hx, hz] = lp(lx + e * 0.58, fz * (sz / 2 + 0.05)); box(M_.dark, hx, y0 + 1.75, hz, 0.38, 0.86, 0.05, r); }
          const [ux, uz] = lp(lx, fz * (sz / 2 + 0.07)); box(M_.sill, ux, y0 + 1.31, uz, 0.95, 0.1, 0.14, r);
        }
      }
      // (a stone footing under the walls, and a chimney up through the roof at one end)
      box(M_.stone, p.x, y0 + 0.2, p.z, sx + 0.14, 0.5, sz + 0.14, r);
      { const [cx, cz] = lp(sx * 0.12, -sz / 2 + 0.7); box(kind === "tile" ? M_.brick : M_.stone, cx, y0 + 5.2, cz, 0.75, 2.6, 0.75, r); box(M_.stone, cx, y0 + 6.55, cz, 0.9, 0.14, 0.9, r); }
      solid(p.x, p.z, sx / 2, sz / 2, r, y0 + 5);
    },
    // a village church: the nave on its plinth, buttressed, its tall windows between; the chancel lower at the east
    // end, a porch on the south side; and its tower at the west end — a door at its foot, string courses, the belfry's
    // louvred openings — with a spire (eight-sided, broached at its foot, a cross on top) or a parapet
    church(u, v, ry = 0, tower = 18, spire = 10) {
      const p = at(u, v), y0 = y(p.x, p.z) - 0.4, r = ry * sg, c = Math.cos(r), s = Math.sin(r);
      const lp = (lx, lz) => [p.x + lx * c + lz * s, p.z - lx * s + lz * c];
      const bx = (m, lx, yy, lz, sx, sy, sz) => { const [x, z] = lp(lx, lz); return box(m, x, yy, z, sx, sy, sz, r); };
      box(M_.stone, p.x, y0 + 3.5, p.z, 16, 7, 8, r); roof(M_.slate, p.x, y0 + 6.6, p.z, 8, 4, 16, r + Math.PI / 2);
      bx(M_.ashlar2, 0, y0 + 0.35, 0, 16.3, 0.7, 8.3);
      // (the chancel)
      bx(M_.stone, 10, y0 + 2.9, 0, 4.4, 5.8, 6); { const [x, z] = lp(10.2, 0); roof(M_.slate, x, y0 + 5.6, z, 6, 2.8, 4.6, r + Math.PI / 2); }
      // (buttresses, and the windows between them, on both sides)
      for (const fz of [-1, 1]) {
        for (const lx of [-8, -4, 0, 4]) bx(M_.ashlar, lx, y0 + 2.4, fz * 4.25, 0.7, 4.8, 0.6);
        for (const lx of [-6, -2, 2, 6]) { bx(M_.glass, lx, y0 + 3.7, fz * 4.03, 1.0, 2.6, 0.06); bx(M_.sill, lx, y0 + 5.1, fz * 4.05, 1.3, 0.25, 0.1); bx(M_.sill, lx, y0 + 2.35, fz * 4.08, 1.3, 0.18, 0.16); }
        bx(M_.glass, 10, y0 + 3.2, fz * 3.03, 0.8, 2.0, 0.06);
      }
      bx(M_.glass, 12.23, y0 + 3.2, 0, 0.06, 2.4, 1.2);
      // (the porch on the south side, its door)
      bx(M_.stone, 2, y0 + 1.4, 5.2, 3, 2.8, 2.6); { const [x, z] = lp(2, 5.3); roof(M_.slate, x, y0 + 2.8, z, 3.2, 1.5, 2.8, r); }
      bx(M_.dark, 2, y0 + 1.1, 6.52, 1.3, 2.1, 0.06);
      // (the tower)
      const tx = -9.5;
      bx(M_.stone, tx, y0 + tower / 2, 0, 5, tower, 5);
      for (const k of [0.42, 0.78]) bx(M_.ashlar, tx, y0 + tower * k, 0, 5.3, 0.3, 5.3);
      bx(M_.ashlar, tx - 2.52, y0 + 1.6, 0, 0.1, 3.2, 2.0); bx(M_.door, tx - 2.56, y0 + 1.35, 0, 0.08, 2.7, 1.4);
      bx(M_.glass, tx - 2.53, y0 + tower * 0.6, 0, 0.06, 1.8, 0.7);
      for (const [lx, lz, sx, sz] of [[2.53, 0, 0.06, 1.0], [-2.53, 0, 0.06, 1.0], [0, 2.53, 1.0, 0.06], [0, -2.53, 1.0, 0.06]]) {
        bx(M_.dark, tx + lx, y0 + tower - 2.0, lz, sx || 1, 2.0, sz || 1);
        for (let k = 0; k < 4; k++) bx(M_.wood, tx + lx * 1.01, y0 + tower - 2.75 + k * 0.48, lz * 1.01, sx < 0.5 ? 0.1 : 1.0, 0.1, sz < 0.5 ? 0.1 : 1.0);
      }
      const [tX, tZ] = lp(tx, 0);
      if (spire > 0) {
        cone(M_.slate, tX, y0 + tower, tZ, 3.6, spire * 0.3, 4).rotation.y = r + Math.PI / 4;
        cone(M_.slate, tX, y0 + tower, tZ, 2.7, spire, 8).rotation.y = r + Math.PI / 8;
        box(M_.iron, tX, y0 + tower + spire + 0.6, tZ, 0.1, 1.4, 0.1, r); box(M_.iron, tX, y0 + tower + spire + 0.85, tZ, 0.7, 0.1, 0.1, r);
      } else {
        for (const [lx, lz] of [[-2.2, -2.2], [2.2, -2.2], [2.2, 2.2], [-2.2, 2.2]]) bx(M_.ashlar, tx + lx, y0 + tower + 0.9, lz, 0.6, 1.8, 0.6);
        for (const [lx, lz, sx, sz] of [[0, -2.35, 5, 0.3], [0, 2.35, 5, 0.3], [-2.35, 0, 0.3, 5], [2.35, 0, 0.3, 5]]) bx(M_.stone, tx + lx, y0 + tower + 0.4, lz, sx, 0.8, sz);
      }
      solid(p.x, p.z, 8, 4, r, y0 + 8); solid(tX, tZ, 2.5, 2.5, r, y0 + tower);
      { const [x, z] = lp(10, 0); solid(x, z, 2.2, 3, r, y0 + 5.5); }
    },
    // a great town church far off: a tall tower, its spire — the skyline of a city
    spire(u, v, h = 70, kind = "copper") {
      const p = at(u, v), y0 = y(p.x, p.z) - 1;
      box(M_.stone, p.x, y0 + h * 0.3, p.z, 9, h * 0.6, 9); box(M_.stone, p.x, y0 + h * 0.66, p.z, 7, h * 0.14, 7);
      cone(M_[kind] || M_.copper, p.x, y0 + h * 0.72, p.z, 4.6, h * 0.36, 8);
      box(M_.stone, p.x + 14, y0 + 6, p.z + 3, 30, 12, 13); roof(M_.slate, p.x + 14, y0 + 12, p.z + 3, 13, 7, 30, Math.PI / 2);
    },
    // a city's wall far off, as the 1600s fortified them: a brick-faced rampart with a turf parapet along its top, an
    //  arrowhead bastion thrust out at each angle, and over it the houses packed inside — gabled, brick and whitewash and
    //  timber-framed, red-tiled and slated, their windows dark — not a pale blank wall
    city(u, v0, v1, h = 9) {
      const n = Math.max(1, Math.round(Math.abs(v1 - v0) / 22)), H = h * 0.72, out = u > 0 ? -1 : 1;
      const bastion = (v, y0) => {
        const pts = [[0, -10], [9, -7], [15, 0], [9, 7], [0, 10]].map(([du, dv]) => at(u + du * out, v + dv)), sh = new THREE.Shape();
        pts.forEach((q, k) => k ? sh.lineTo(q.x, -q.z) : sh.moveTo(q.x, -q.z));
        for (const [m, hh, y1] of [[M_.brick2, H, y0], [M_.turf, 1.3, y0 + H]]) { const geo = new THREE.ExtrudeGeometry(sh, { depth: hh, bevelEnabled: false }); geo.rotateX(-Math.PI / 2); const o = new THREE.Mesh(geo, m); o.position.y = y1; o.castShadow = o.receiveShadow = true; tgt.add(o); }
      };
      for (let i = 0; i <= n; i++) {
        const v = v0 + (v1 - v0) * i / n, p = at(u, v), y0 = y(p.x, p.z) - 1;
        if (i < n) {
          const L = Math.abs(v1 - v0) / n, q = at(u, v + (v1 - v0) / n / 2);
          box(M_.brick2, q.x, y0 + H / 2, q.z, 6, H, L + 0.5);
          box(M_.ashlar2, q.x + out * 3.05 * (sg), y0 + H - 0.3, q.z, 0.4, 0.5, L + 0.5);
          box(M_.turf, q.x - out * 0.6 * sg, y0 + H + 0.65, q.z, 4.8, 1.3, L + 0.5);
          // (the houses behind this stretch: a row, gables to the wall, and a second row above and beyond them)
          for (let row = 0; row < 2; row++) for (let k = 0; k < 3; k++) {
            const vv = v + (v1 - v0) / n * (k + 0.5) / 3 + (hsh(v, k + row) - 0.5) * 2, r = at(u - out * (11 + row * 10 + hsh(k, v) * 3), vv);
            const hh = 8 + hsh(k + row * 3, v) * 6 + row * 2, w = 6 + hsh(v, k) * 2, d = 9;
            const wm = [M_.brick, M_.whitewash, M_.timbered, M_.brick3, M_.plaster][Math.floor(hsh(vv, row) * 5)], rm = [M_.tile, M_.tile2, M_.slate, M_.tile][Math.floor(hsh(row, vv) * 4)];
            box(wm, r.x, y0 + hh / 2, r.z, d, hh, w);
            roof(rm, r.x, y0 + hh, r.z, w, 4 + hsh(vv, 2) * 2, d, Math.PI / 2);
            for (let f = 1; f <= 2; f++) for (const e of [-1, 1]) box(M_.glass, r.x + out * sg * (d / 2 + 0.03), y0 + hh * (f / 3), r.z + e * w * 0.22, 0.06, 1.3, 0.8);
          }
        }
        bastion(v, y0);
      }
    },
    // a castle: a curtain wall round a court — battlemented, a wall-walk behind the merlons — round towers at its
    // corners under their conical roofs, a gatehouse, and the tall keep inside with its windows and its roof
    castle(u, v, s = 1) {
      const p = at(u, v), y0 = y(p.x, p.z) - 0.6, X = 20 * s, Z = 16 * s, H = 9 * s, T = 2.4 * s;
      const stone = M_.ashlar, stone2 = M_.ashlar2, trim = M_.dressed;
      // (a cross-shaped arrow slit in a face, its normal along nx/nz)
      const slit = (x, yy, z, nx, nz) => { const along = Math.abs(nz) > Math.abs(nx); box(M_.dark, x, yy, z, along ? 0.22 : 0.08, 1.5, along ? 0.08 : 0.22); box(M_.dark, x, yy + 0.25, z, along ? 0.7 : 0.08, 0.18, along ? 0.08 : 0.7); };
      // the curtain wall: on a battered plinth, a string course under the battlements, merlons close along its outer edge
      // and a lower parapet along the inside of the walk; slits through it — the front, toward the field, opened for the
      // gatehouse
      const fs = C.z > p.z ? 1 : -1, gw = 2.4 * s;
      for (const [cx, cz, lx, lz] of [[0, -Z, 2 * X, T], [0, Z, 2 * X, T], [-X, 0, T, 2 * Z], [X, 0, T, 2 * Z]]) {
        const along = lx > lz, o = (along ? cz : cx) > 0 ? 1 : -1, L2 = along ? lx : lz;
        const run = (a0, a1) => { const m = (a0 + a1) / 2, len = a1 - a0, X0 = p.x + (along ? m : cx), Z0 = p.z + (along ? cz : m);
          box(stone, X0, y0 + H / 2, Z0, along ? len : T, H, along ? T : len);
          box(stone2, X0 + (along ? 0 : o * 0.35), y0 + 1.4, Z0 + (along ? o * 0.35 : 0), along ? len : T + 0.7, 2.6, along ? T + 0.7 : len);
          box(trim, X0 + (along ? 0 : o * 0.12), y0 + H - 0.35, Z0 + (along ? o * 0.12 : 0), along ? len : T + 0.24, 0.24, along ? T + 0.24 : len);
          for (let k = a0 + 0.5; k < a1 - 0.6; k += 1.65) { const q = k + 0.5; box(stone, p.x + (along ? q : cx + o * (T / 2 - 0.3)), y0 + H + 0.5, p.z + (along ? cz + o * (T / 2 - 0.3) : q), along ? 1.0 : 0.6, 1.0, along ? 0.6 : 1.0); }
          box(stone2, p.x + (along ? m : cx - o * (T / 2 - 0.2)), y0 + H + 0.3, p.z + (along ? cz - o * (T / 2 - 0.2) : m), along ? len : 0.4, 0.6, along ? 0.4 : len);
          for (let k = a0 + 3; k < a1 - 2; k += 5.5) slit(p.x + (along ? k : cx + o * (T / 2 + 0.02)), y0 + H * 0.55, p.z + (along ? cz + o * (T / 2 + 0.02) : k), along ? 0 : o, along ? o : 0);
        };
        const lo = -L2 / 2 + 4.2 * s, hi = L2 / 2 - 4.2 * s;   // (from tower to tower)
        if (along && Math.sign(cz) === fs) { const gap = gw + 0.3 + 2.6 * s * 1.6; run(lo, -gap); run(gap, hi); } else run(lo, hi);
      }
      // the corner towers: round, battered at the foot, a ring of corbels carrying the parapet out, merlons round it, the
      // conical roof inside it with a finial and a pennant
      for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const tx = p.x + a * X, tz = p.z + c * Z, R = 4 * s, Ht = 13 * s;
        const t = new THREE.Mesh(new THREE.CylinderGeometry(R, R * 1.06, Ht, 20), stone); t.position.set(tx, y0 + Ht / 2, tz); t.castShadow = t.receiveShadow = true; tgt.add(t);
        const ft = new THREE.Mesh(new THREE.CylinderGeometry(R * 1.08, R * 1.22, 2.8, 20), stone2); ft.position.set(tx, y0 + 1.4, tz); ft.castShadow = ft.receiveShadow = true; tgt.add(ft);
        for (let k = 0; k < 18; k++) { const an = k / 18 * Math.PI * 2; box(trim, tx + Math.cos(an) * (R + 0.18), y0 + Ht - 0.55, tz + Math.sin(an) * (R + 0.18), 0.5, 0.7, 0.5, -an); }
        const pr = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.45, R + 0.45, 1.1, 20, 1, true), stone); pr.position.set(tx, y0 + Ht + 0.35, tz); pr.castShadow = pr.receiveShadow = true; tgt.add(pr);
        for (let k = 0; k < 12; k++) { const an = (k + 0.5) / 12 * Math.PI * 2; box(stone, tx + Math.cos(an) * (R + 0.3), y0 + Ht + 1.35, tz + Math.sin(an) * (R + 0.3), 0.5, 0.9, 1.1, -an); }
        cone(M_.slate, tx, y0 + Ht + 0.4, tz, R * 0.95, 7 * s, 20);
        box(M_.iron, tx, y0 + Ht + 0.4 + 7 * s + 0.6, tz, 0.08, 1.4, 0.08); box(M_.red, tx, y0 + Ht + 0.4 + 7 * s + 1.05, tz + 0.45, 0.04, 0.4, 0.8);
        for (const k of [0, 1, 2]) { const an = Math.atan2(c, a) + (k - 1) * 0.85; slit(tx + Math.cos(an) * (R + 0.02), y0 + (4.5 + k * 2.2) * s, tz + Math.sin(an) * (R + 0.02), Math.cos(an), Math.sin(an)); }
      }
      // (the gatehouse in the front wall, toward the field, between two round towers; see gatehouse)
      { const gz = p.z + fs * Z, f0 = y(p.x, gz + fs * 3); gatehouse({ cx: p.x, cz: gz, ry: -Math.PI / 2, out: fs, f0: Math.max(f0, y0 + 0.6), y0, top: y0 + H, Th: T, gate: gw, stoneA: stone, stoneB: stone2, flank: 2.6 * s }); }
      // the keep: tall, square, on its own plinth, string courses at each floor, framed windows, its door toward the gate;
      // corbels under a crenellated top, a turret at each corner, a steep roof inside the battlements, and the banner
      const kx = p.x - 6 * s, kz = p.z, KW = 14 * s, KH = 26 * s, top = y0 + KH;
      box(stone, kx, y0 + KH / 2, kz, KW, KH, KW); box(stone2, kx, y0 + 1.5, kz, KW + 0.8, 3, KW + 0.8);
      for (const f of [0.36, 0.68]) box(trim, kx, y0 + KH * f, kz, KW + 0.24, 0.24, KW + 0.24);
      for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const f of [0.5, 0.82]) for (const e of [-1, 1]) {
        const wx = kx + nx * (KW / 2 + 0.04) + nz * e * 3 * s, wz = kz + nz * (KW / 2 + 0.04) + nx * e * 3 * s, wy = y0 + KH * f, ac = Math.abs(nz) > 0;
        box(M_.glass, wx, wy, wz, ac ? 0.9 : 0.06, 1.8, ac ? 0.06 : 0.9);
        box(trim, wx + nx * 0.06, wy + 1.05, wz + nz * 0.06, ac ? 1.4 : 0.14, 0.3, ac ? 0.14 : 1.4);
        box(trim, wx + nx * 0.06, wy - 1.0, wz + nz * 0.06, ac ? 1.3 : 0.18, 0.18, ac ? 0.18 : 1.3);
        for (const j of [-1, 1]) box(trim, wx + nx * 0.06 + (ac ? j * 0.58 : 0), wy, wz + nz * 0.06 + (ac ? 0 : j * 0.58), ac ? 0.22 : 0.12, 1.9, ac ? 0.12 : 0.22);
      }
      { const dz = kz + fs * (KW / 2 + 0.05); box(M_.door, kx, y0 + 2.3, dz, 2.2, 3.2, 0.12); box(trim, kx, y0 + 4.05, dz + fs * 0.05, 2.9, 0.4, 0.2); for (const j of [-1, 1]) box(trim, kx + j * 1.25, y0 + 2.3, dz + fs * 0.05, 0.35, 3.4, 0.2); }
      for (let k = -KW / 2 + 0.6; k <= KW / 2 - 0.5; k += 1.15) for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) box(trim, kx + nx * (KW / 2 + 0.2) + nz * k, top - 0.4, kz + nz * (KW / 2 + 0.2) + nx * k, nx ? 0.4 : 0.5, 0.6, nz ? 0.4 : 0.5);
      box(stone, kx, top + 0.35, kz, KW + 0.8, 0.7, KW + 0.8);
      for (let k = -KW / 2; k <= KW / 2; k += 1.7) for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) box(stone, kx + nx * (KW / 2 + 0.15) + nz * k, top + 1.15, kz + nz * (KW / 2 + 0.15) + nx * k, nx ? 0.5 : 0.9, 0.9, nz ? 0.5 : 0.9);
      for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const tx = kx + a * KW / 2, tz = kz + c * KW / 2;
        const t = new THREE.Mesh(new THREE.CylinderGeometry(1.5 * s, 1.5 * s, 6, 14), stone); t.position.set(tx, top + 1.2, tz); t.castShadow = t.receiveShadow = true; tgt.add(t);
        cone(M_.slate, tx, top + 4.2, tz, 1.8 * s, 3.6 * s, 14); }
      cone(M_.slate, kx, top + 0.7, kz, KW * 0.5, 8 * s, 4).rotation.y = Math.PI / 4;
      box(M_.iron, kx, top + 8.7 * s + 1.8, kz, 0.12, 3.6, 0.12); box(M_.red, kx, top + 8.7 * s + 2.85, kz + 0.9, 0.05, 1.3, 1.8);
      solid(p.x, p.z, X + 2 * s, Z + 2 * s, 0, y0 + 12 * s);
    },
    // a tent: the Turkish camp's pavilion — pale canvas walls, a tall peaked roof (in red or green for an officer's,
    //  else canvas with a coloured valance round its eaves), its pole standing out of the peak with a brass ball, and
    //  guy ropes pegged out round it. Not a squat dome: it stands taller than a man at the walls, its peak twice that
    tent(u, v, r = 3, col = "canvas") {
      const p = at(u, v); const y0 = y(p.x, p.z) - 0.1, wh = 2.1, rh = 1.3 + r * 0.6, acc = col === "canvas" ? M_.red : M_[col] || M_.red;
      if (!B.tentRope) { B.tentRope = new THREE.CylinderGeometry(0.012, 0.012, 1, 3); B.tentRope.translate(0, 0.5, 0); }
      const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.02, wh, 14, 1, true), M_.canvas); t.position.set(p.x, y0 + wh / 2, p.z); t.castShadow = t.receiveShadow = true; g.add(t);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.13, r * 1.11, 0.42, 14, 1, true), acc); band.position.set(p.x, y0 + wh - 0.05, p.z); band.castShadow = true; g.add(band);
      cone(col === "canvas" ? M_.canvas : acc, p.x, y0 + wh + 0.1, p.z, r * 1.14, rh, 14);
      // (the door: its flap tied back, the dark inside)
      const ang = hsh(u, v) * 6.28, d = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.8), M_.door); d.position.set(p.x + Math.sin(ang) * (r + 0.02), y0 + 0.9, p.z + Math.cos(ang) * (r + 0.02)); d.rotation.y = ang; g.add(d);
      box(M_.stake, p.x, y0 + wh + rh + 0.45, p.z, 0.07, 0.9, 0.07);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), M_.brass); ball.position.set(p.x, y0 + wh + rh + 0.95, p.z); g.add(ball);
      for (let k = 0; k < 8; k++) {
        const a = ang + 0.39 + k * Math.PI / 4, ex = p.x + Math.sin(a) * r * 1.13, ez = p.z + Math.cos(a) * r * 1.13, ey = y0 + wh + 0.1;
        const gx = p.x + Math.sin(a) * (r + 2.2), gz = p.z + Math.cos(a) * (r + 2.2), gy = y(gx, gz);
        const dx = ex - gx, dy = ey - gy, dz = ez - gz, L = Math.hypot(dx, dy, dz), rp = new THREE.Mesh(B.tentRope, M_.stake);
        rp.position.set(gx, gy, gz); rp.scale.set(1, L, 1); rp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / L, dy / L, dz / L)); g.add(rp);
      }
      solid(p.x, p.z, r * 0.8, r * 0.8, 0, y0 + 2.5);
    },
    tents(u0, u1, v0, v1, n = 12, col = "canvas", style = "") {
      // (a Christian army's camp in its lines of ridge tents — "ridge" — a Turkish one in round pavilions)
      if (style === "ridge") {
        const rows = Math.max(2, Math.round(Math.sqrt(n / 2))), per = Math.ceil(n / rows);
        for (let rI = 0; rI < rows; rI++) for (let i = 0; i < per; i++) {
          const u = u0 + (u1 - u0) * (rows > 1 ? rI / (rows - 1) : 0.5), v = v0 + (v1 - v0) * (per > 1 ? i / (per - 1) : 0.5) + (hsh(rI, i) - 0.5) * 2;
          const p = at(u, v), y0 = y(p.x, p.z) - 0.05, wd = 2.2 + hsh(i, rI) * 0.6, L = 3 + hsh(rI, i + 3) * 1.2;
          roof(M_.canvas, p.x, y0, p.z, wd, 1.8, L, 0);
          box(M_.stake, p.x, y0 + 1.0, p.z + L / 2 + 0.25, 0.08, 2.0, 0.08); box(M_.stake, p.x, y0 + 1.0, p.z - L / 2 - 0.25, 0.08, 2.0, 0.08);
          solid(p.x, p.z, wd / 2, L / 2, 0, y0 + 1.8);
        }
        // (and the colours before the commander's tent: a red pavilion at the head of the lines)
        B.tent((u0 + u1) / 2, v0 - 8, 3.4, "red");
        return;
      }
      for (let i = 0; i < n; i++) { const u = u0 + (u1 - u0) * hsh(i, 3.1), v = v0 + (v1 - v0) * hsh(i, 7.7); B.tent(u, v, 2.4 + hsh(i, 1.3) * 2.2, i % 5 === 0 ? (col === "canvas" ? "red" : "green") : col === "canvas" || i % 2 ? "canvas" : col); }
    },
    // a vineyard: rows of stakes, each with its vine — a round head of real leaves (cut-out sprays, as the woods' bushes
    //  are) about the stake's top, from the knee to the shoulder; not a dark spindle of facets, a row of little cypresses
    vines(u0, u1, v0, v1, gap = 2.6) {
      const list = []; for (let u = u0; u <= u1; u += gap) for (let v = v0; v <= v1; v += 1.4) list.push(at(u + (hsh(u, v) - 0.5) * 0.3, v));
      const sg2 = new THREE.CylinderGeometry(0.035, 0.045, 1.5, 4);
      if (!B.vineLeaf) { B.vineLeaf = new THREE.MeshStandardMaterial({ roughness: 1, map: FOL.leaf, alphaTest: 0.42, side: THREE.DoubleSide }); addDetail(B.vineLeaf, { scale: 2, amount: 0.18, grain: 0.5, surface: "needles", rim: false, cards: true }); }
      const st = new THREE.InstancedMesh(sg2, M_.stake, list.length), vi = new THREE.InstancedMesh(TREE.blob, B.vineLeaf, list.length * 2), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
      list.forEach((p, i) => {
        const yy = y(p.x, p.z), h = hsh(p.z, p.x); m4.makeTranslation(p.x, yy + 0.62, p.z); st.setMatrixAt(i, m4);
        for (let k = 0; k < 2; k++) {
          // (drawn out along the row and low, so that each vine's leaves run into the next: a vineyard's rows, green
          //  hedges at hip height with the stakes standing out of them, not a grid of little round trees)
          e.set(0, (hsh(p.x + k, p.z) - 0.5) * 0.4, 0); q.setFromEuler(e); const sc = (k ? 0.32 : 0.44) * (0.85 + h * 0.3);
          m4.compose(new THREE.Vector3(p.x + (hsh(i, k) - 0.5) * 0.16, yy + (k ? 1.0 : 0.56), p.z + (k ? 0.35 : -0.2)), q, new THREE.Vector3(sc * 0.72, sc * (k ? 0.75 : 1.0), sc * 1.7));
          vi.setMatrixAt(i * 2 + k, m4); vi.setColorAt(i * 2 + k, c.setHex([0x5a7a34, 0x64823a, 0x52702e][(i + k) % 3]));
        }
      });
      st.castShadow = vi.castShadow = true; vi.receiveShadow = true; g.add(st, vi);
    },
    // a bridge of boats: planks over a line of pontoons, from bank to bank
    bridge(u0, u1, v, wd = 4) {
      const n = Math.max(2, Math.round(Math.abs(u1 - u0) / 5));
      for (let i = 0; i <= n; i++) { const p = at(u0 + (u1 - u0) * i / n, v); box(M_.dark, p.x, WATER - 0.1, p.z, 2.4, 0.9, wd + 1.6); }
      const a = at(u0, v), c = at(u1, v); box(M_.wood, (a.x + c.x) / 2, WATER + 0.55, (a.z + c.z) / 2, Math.abs(c.x - a.x), 0.22, wd);
    },
    // a town to fight in: you come at it from outside. A walled town stands behind its wall — an earth rampart faced
    // with stone, a parapet along its top that the defenders stand behind and fire over, towers along it, the gate
    // shut — and the guns can batter it down, a length at a time. Inside: a square behind the gate, the main street on
    // from it, lanes either side, houses shoulder to shoulder. An open town: its houses, and the way in. d: the
    // defenders' end of the field (1 east, -1 west); rank: 1 a town, 2 a great town, 3 a crown's seat
    town(d = 1, rank = 2, walls = 1, seed = 1, battered = 0, style = "") {
      // (Hamburg — "hamburg" — as it was: tall narrow brick houses with their steep gables to the street, a great brick
      //  church with a green copper needle of a spire, and its works brick-faced earth ramparts with an earthen breastwork
      //  along the top and low arrowhead bastions, not a medieval wall with battlements and towers)
      const hh = style === "hamburg";
      let s0 = seed | 0 || 1; const rr = () => (s0 = Math.imul(s0 ^ (s0 >>> 15), 2246822519) + 0x9e3779b9 | 0, ((s0 >>> 0) % 1e6) / 1e6);
      const vv = style === "vienna";
      const T = (uu, v) => at(d * uu, v), L = townPlan(rank, style), W = L.W, wallU = L.wallU, end = vv ? 118 : 110, VW = vv ? viennaWorks(L) : null;
      const fronts = vv ? [M_.vOchre, M_.vBuff, M_.vWhite, M_.vSalmon, M_.vGrey, M_.vBuff, M_.vWhite] : hh ? [M_.brick, M_.brick2, M_.brick3, M_.brick, M_.timbered, M_.brick2] : [M_.whitewash, M_.wall, M_.plaster, M_.ochre, M_.brick, M_.whitewash, M_.plaster];
      const roofs = vv ? [M_.vTile, M_.vTile2, M_.vTile, M_.vTile2, M_.slate] : hh ? [M_.tile, M_.tile2, M_.tile, M_.slate] : rank >= 2 ? [M_.tile, M_.tile, M_.slate, M_.tile2] : [M_.thatch, M_.tile, M_.thatch];
      const storeys = () => vv ? 4 + Math.floor(rr() * 2) : hh ? 3 + Math.floor(rr() * 2) : rank >= 3 ? 2 + Math.floor(rr() * 3) : rank === 2 ? 2 + Math.floor(rr() * 2) : 1 + Math.floor(rr() * 2);
      const house = (uu0, uu1, v0, v1) => {
        const a = T(uu0, v0), b = T(uu1, v1), x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, sx = Math.abs(b.x - a.x), sz = Math.abs(b.z - a.z);
        if (sx < 3 || sz < 3) return;
        const y0 = Math.min(y(a.x, a.z), y(b.x, b.z), y(a.x, b.z), y(b.x, a.z)) - 0.3, h = storeys() * 3.1 + 0.6, fm = fronts[Math.floor(rr() * fronts.length)];
        box(fm, x, y0 + h / 2, z, sx, h, sz);
        box(M_.dark, x, y0 + h - 0.15, z, sx + 0.08, 0.3, sz + 0.08);
        const rm = roofs[Math.floor(rr() * roofs.length)];
        let rh;
        if (hh) {
          // (gable end to the street — the rows run along u, which is the world's x, their fronts on the lanes either side —
          //  and steep, as the Hanse built: the ridge runs back from the street)
          rh = sx * (0.85 + rr() * 0.3);
          roof(rm, x, y0 + h, z, sx, rh, sz, 0);
          // (the timber-framed ones: posts and a rail dark against the whitewash, front and back)
          if (fm === M_.timbered) { for (const k of [-0.47, -0.16, 0.16, 0.47]) box(M_.dark, x + k * sx, y0 + h / 2, z, 0.22, h, sz + 0.06); for (const fy of [0.34, 0.67]) box(M_.dark, x, y0 + h * fy, z, sx + 0.04, 0.2, sz + 0.06); }
        } else { rh = Math.min(sx, sz) * (vv ? 0.72 + rr() * 0.2 : 0.45 + rr() * 0.2);
          // (a Viennese house: a moulded cornice under the eaves, a band over the ground floor)
          if (vv) { box(M_.sill, x, y0 + h - 0.5, z, sx + 0.24, 0.32, sz + 0.24); box(M_.sill, x, y0 + 3.6, z, sx + 0.12, 0.2, sz + 0.12); } if (sx >= sz) roof(rm, x, y0 + h, z, sz, rh, sx, Math.PI / 2); else roof(rm, x, y0 + h, z, sx, rh, sz, 0); }
        // (its windows, storey on storey, front and back, each on its pale sill; a door on the street)
        { const st = Math.round((h - 0.6) / 3.1), nw = Math.max(1, Math.floor((sx - 0.8) / 2.1));
          for (const fz of [-1, 1]) {
            const zf = z + fz * (sz / 2 + 0.03);
            for (let k = 0; k < st; k++) for (let i = 0; i < nw; i++) {
              const wx = x - sx / 2 + (i + 0.5) * sx / nw, wy = y0 + 0.9 + k * 3.1 + 1.0;
              if (k === 0 && i === Math.floor(nw / 2) && fz === 1) { box(M_.door, wx, y0 + 0.3 + 1.1, zf, 1.1, 2.2, 0.08); continue; }
              box(M_.glass, wx, wy, zf, 0.95, 1.45, 0.06); box(M_.sill, wx, wy - 0.78, zf + fz * 0.04, 1.15, 0.1, 0.12);
            } } }

        if (rr() < 0.5) box(M_.brick, x + (rr() - 0.5) * sx * 0.5, y0 + h + rh * 0.7, z + (rr() - 0.5) * sz * 0.5, 0.7, rh * 1.1, 0.7);
        solid(x, z, sx / 2, sz / 2, 0, y0 + h + rh);
      };
      const row = (uu0, uu1, v0, v1) => { let u = uu0; while (u < uu1 - 3) { const wd = Math.min(uu1 - u, 5.5 + rr() * 3.5); house(u, u + wd, v0, v1); u += wd; } };
      const block = (uu0, uu1, v0, v1) => { if (Math.abs(v1 - v0) < 15) row(uu0, uu1, v0, v1); else { const m = v0 + (v1 - v0) / 2; row(uu0, uu1, v0, m); row(uu0, uu1, m, v1); } };
      // inside: the lane behind the rampart (u in, to in + 5), the square behind the gate (to sq), the main street on

      // ---- VIENNA's own, inside its walls: the Hofburg behind the Burg bastion, and St. Stephen's at the end of the
      //  street — its great roof in a zigzag of glazed tiles and its south tower, the Steffl, over everything for miles ----
      const viennaCity = (T, inn, sq, end, W) => {
        // the Hofburg: a long front of five storeys, its ground floor rusticated, rows of tall windows, a green copper roof
        { const u0 = inn + 6, u1 = sq - 1, v0 = -W + 3, v1 = -19, a = T(u0, v0), b = T(u1, v1), x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, sx = Math.abs(b.x - a.x), sz = Math.abs(b.z - a.z);
          const y0 = Math.min(y(a.x, a.z), y(b.x, b.z), y(a.x, b.z), y(b.x, a.z)) - 0.3, h = 18.5;
          box(M_.vBuff, x, y0 + h / 2, z, sx, h, sz); box(M_.lime2, x, y0 + 2.2, z, sx + 0.3, 4.4, sz + 0.3);
          box(M_.sill, x, y0 + h - 0.6, z, sx + 0.5, 0.6, sz + 0.5); box(M_.sill, x, y0 + 4.5, z, sx + 0.35, 0.3, sz + 0.35);
          roof(M_.verdigris, x, y0 + h, z, sx, 7.5, sz, 0);
          // (its windows, on the long fronts — toward the bastion and toward the city — each with its pediment)
          for (const fx of [-1, 1]) { const xf = x + fx * (sx / 2 + 0.03);
            for (let k = 0; k < 4; k++) for (let zz = z - sz / 2 + 2.2; zz < z + sz / 2 - 1.5; zz += 3.2) {
              const wy = y0 + 6.2 + k * 3.2; box(M_.glass, xf, wy, zz, 0.06, 1.9, 1.15); box(M_.sill, xf + fx * 0.05, wy + 1.15, zz, 0.12, 0.18, 1.5);
            }
            box(M_.door, xf, y0 + 2.2, z, 0.08, 4.0, 3.4); }
          // (the pavilions at its ends a storey higher, under domed roofs)
          for (const e of [-1, 1]) { const pz = z + e * (sz / 2 - 4); box(M_.vBuff, x, y0 + (h + 3) / 2, pz, sx + 1.2, h + 3, 8); cone(M_.verdigris, x, y0 + h + 3, pz, 5.2, 6.5, 4); }
          solid(x, z, sx / 2 + 0.6, sz / 2, 0, y0 + h + 7); }
        // St. Stephen's: the nave east-west across the street's end, its roof steep and patterned; the south tower on
        //  the near side, the unfinished north tower with its little cupola
        { const p = T(end + 26, 0), y0 = y(p.x, p.z) - 0.5, Ln = 58, Wn = 24, Hn = 24, ry = 0;
          box(M_.lime, p.x, y0 + Hn / 2, p.z, Wn, Hn, Ln, ry);
          // (the buttresses down its sides, and the pinnacles on them)
          for (let k = -Ln / 2 + 4; k < Ln / 2 - 2; k += 6.5) for (const sdx of [-1, 1]) { box(M_.lime2, p.x + sdx * (Wn / 2 + 0.7), y0 + Hn * 0.45, p.z + k, 1.5, Hn * 0.9, 1.3); cone(M_.lime2, p.x + sdx * (Wn / 2 + 0.7), y0 + Hn * 0.9, p.z + k, 0.7, 3.2, 4); }
          // (the tall pointed windows between them)
          for (let k = -Ln / 2 + 7.2; k < Ln / 2 - 4; k += 6.5) for (const sdx of [-1, 1]) box(M_.glass, p.x + sdx * (Wn / 2 + 0.05), y0 + Hn * 0.5, p.z + k, 0.08, Hn * 0.6, 2.2);
          // the roof: steep, in its zigzag of yellow, green and black glazed tiles
          if (!B.stephanRoof) { const c = document.createElement("canvas"); c.width = 256; c.height = 256; const x2 = c.getContext("2d");
            x2.fillStyle = "#2a2a28"; x2.fillRect(0, 0, 256, 256);
            const bands = ["#c8a23e", "#2f5f48", "#e2d6b2", "#c8a23e", "#2f5f48", "#1c1c1a"];
            for (let r = 0; r < 12; r++) { x2.strokeStyle = bands[r % bands.length]; x2.lineWidth = 11; x2.beginPath(); for (let i = 0; i <= 8; i++) { const xx = i * 32, yy = r * 22 + (i % 2 ? 14 : 0); i ? x2.lineTo(xx, yy) : x2.moveTo(xx, yy); } x2.stroke(); }
            const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 2); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
            B.stephanRoof = new THREE.MeshStandardMaterial({ map: t, roughness: 0.45, metalness: 0.05 }); }
          roof(B.stephanRoof, p.x, y0 + Hn, p.z, Wn, 30, Ln, 0);
          // (the west front and its two Heathen Towers, toward the city)
          const wf = T(end + 26 - 0, -Ln / 2 - 3); for (const sdx of [-1, 1]) { box(M_.lime2, wf.x + sdx * 7, y0 + 20, wf.z, 5, 40, 6); cone(M_.lime2, wf.x + sdx * 7, y0 + 40, wf.z, 3.2, 9, 8); }
          box(M_.lime, wf.x, y0 + 15, wf.z, 9, 30, 5);
          // the south tower: square, stepping in as it rises, then the open octagon and the spire — 136 metres in life,
          //  here as high as the field can hold it
          { const t = T(end + 26 - 15, 15), tx = t.x, tz = t.z; let yy = y0, w0 = 13;
            for (const [hh2, sh] of [[26, 0.86], [20, 0.82], [16, 0.8], [12, 0.78]]) { box(M_.lime, tx, yy + hh2 / 2, tz, w0, hh2, w0); for (const a of [0, 1, 2, 3]) cone(M_.lime2, tx + (a < 2 ? -1 : 1) * w0 / 2, yy + hh2, tz + (a % 2 ? -1 : 1) * w0 / 2, 0.8, 4, 4); yy += hh2; w0 *= sh; }
            const oc = new THREE.Mesh(new THREE.CylinderGeometry(w0 * 0.55, w0 * 0.62, 12, 8), M_.lime); oc.position.set(tx, yy + 6, tz); oc.castShadow = true; tgt.add(oc); yy += 12;
            cone(M_.lime2, tx, yy, tz, w0 * 0.6, 34, 8); box(M_.brass, tx, yy + 35, tz, 0.4, 2.6, 0.4);
            solid(tx, tz, 6.5, 6.5, 0, yy + 30); }
          // (the north tower, left unfinished, its Renaissance cap)
          { const t = T(end + 26 - 15, -15); box(M_.lime, t.x, y0 + 24, t.z, 11, 48, 11); const cp = new THREE.Mesh(new THREE.SphereGeometry(5.2, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), M_.verdigris); cp.position.set(t.x, y0 + 48, t.z); cp.castShadow = true; tgt.add(cp); cone(M_.verdigris, t.x, y0 + 52, t.z, 1.2, 5, 8); solid(t.x, t.z, 5.5, 5.5, 0, y0 + 52); }
          solid(p.x, p.z, Wn / 2 + 1.4, Ln / 2, 0, y0 + Hn + 30); }
      };

      // ---- VIENNA's front: the curtain of dressed limestone with its rounded cordon and its talus, the Burg and Löbel
      //  bastions thrust out into the dry ditch with a sentry box on each point, the Burg gate between them under its
      //  arms; the counterscarp, the covered way's palisade and the Turks' gabions along their approaches ----
      const viennaWall = () => {
        const Th = 1.8, faceU = VW.faceU, gate = L.gate, emb = L.guns, Hr = L.Hr;
        const walkY = v => { const p = T(wallU + 3, v); return y(p.x, p.z); };
        const low = (pts) => { let lo = Infinity; for (const [uu, v] of pts) { const p = T(uu, v); lo = Math.min(lo, y(p.x, p.z)); } return lo; };
        const tops = [];
        const rubble = (m, n, ptsFn) => { for (let i = 0; i < n; i++) { const p = ptsFn(), y1 = y(p.x, p.z), sz = 0.4 + rr() * 0.9; const st = new THREE.Mesh(new THREE.DodecahedronGeometry(sz, 0), m); st.position.set(p.x, y1 + sz * 0.3, p.z); st.rotation.set(rr() * 3, rr() * 3, rr() * 3); st.castShadow = st.receiveShadow = true; tgt.add(st); } };
        // a length of the curtain, va to vb
        const length = (va, vb, isEmb = false) => {
          const len = vb - va; if (len < 0.4) return;
          const grp = new THREE.Group(), rub = new THREE.Group(); tgt = grp;
          const vm = (va + vb) / 2, c = T(faceU, vm), y0 = low([[faceU - 2, va], [faceU - 2, vb], [faceU - 2, vm]]) - 1.2, top = Math.max(walkY(va), walkY(vb), walkY(vm)) + (isEmb ? 0.35 : 1.3);
          box(M_.lime, c.x, (y0 + top) / 2, c.z, Th, top - y0, len); tops.push({ va, vb, top });
          const tl = T(faceU - 0.55, vm); box(M_.lime2, tl.x, y0 + 2.2, tl.z, Th + 1.1, 3.2, len + 0.02);
          const cd = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, len + 0.02, 10), M_.lime3); const cp = T(faceU - Th / 2 - 0.05, vm); cd.position.set(cp.x, top - 1.9, cp.z); cd.rotation.x = Math.PI / 2; cd.castShadow = true; tgt.add(cd);
          if (!isEmb) { const tb = T(faceU + 0.4, vm); box(M_.turf, tb.x, top + 0.2, tb.z, Th, 0.4, len + 0.02); }
          tgt = rub; rubble(M_.lime, Math.max(4, len * 2.2), () => T(faceU - 1.2 - rr() * 3.5, va + rr() * len));
          tgt = g; rub.visible = false; g.add(grp, rub);
          const col = solid(c.x, c.z, Th / 2 + 0.35, len / 2, 0, top);
          if (col) breaks.push({ kind: "wall", hp: 300 * len / 6, max: 300 * len / 6, col, grp, rub, merl: [], x: c.x, z: c.z, hw: Th / 2 + 0.9, hd: len / 2 + 0.2, top });
        };
        // a bastion: its two flanks and two faces, revetted to the top of its earth, a sentry box on its point
        const bastion = b => {
          const P0 = b.pts, cen = T(P0[2][0] + 9, b.vb), topY = y(cen.x, cen.z) + 1.3;
          for (let i = 0; i < 4; i++) {
            const [ua, va] = P0[i], [ub, vb2] = P0[i + 1], pa = T(ua, va), pb = T(ub, vb2), len = Math.hypot(pb.x - pa.x, pb.z - pa.z) + Th * 0.6, ry = Math.atan2(pb.x - pa.x, pb.z - pa.z);
            const mx = (pa.x + pb.x) / 2, mz = (pa.z + pb.z) / 2, nx = Math.cos(ry), nz = -Math.sin(ry);
            let lo = Infinity; for (let k = 0; k <= 6; k++) for (const o of [-2.5, 2.5]) { const qx = pa.x + (pb.x - pa.x) * k / 6 + nx * o, qz = pa.z + (pb.z - pa.z) * k / 6 + nz * o; lo = Math.min(lo, y(qx, qz)); }
            const y0 = lo - 1.2, face = i === 1 || i === 2;
            const grp = new THREE.Group(), rub = new THREE.Group(); tgt = grp;
            box(M_.lime, mx, (y0 + topY) / 2, mz, Th, topY - y0, len, ry);
            // (the talus at its foot, and the cordon round it under the parapet)
            const tx = mx + nx * 0, tz = mz + nz * 0; box(M_.lime2, tx, y0 + 2.2, tz, Th + 1.1, 3.2, len, ry);
            const cd = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, len, 10), M_.lime3); cd.position.set(mx, topY - 1.9, mz); cd.rotation.set(Math.PI / 2, 0, 0); const gq = new THREE.Group(); gq.rotation.y = ry; gq.position.set(mx, 0, mz); cd.position.set(0, topY - 1.9, 0); gq.add(cd); tgt.add(gq);
            box(M_.turf, mx, topY + 0.2, mz, Th, 0.4, len, ry);
            tgt = rub; if (face) { const sgn = (T(P0[2][0] - 5, b.vb).x - cen.x) * nx + (T(P0[2][0] - 5, b.vb).z - cen.z) * nz > 0 ? 1 : -1; rubble(M_.lime, 30, () => { const k = rr(), o = 1.5 + rr() * 9; return { x: pa.x + (pb.x - pa.x) * k + nx * o * sgn, z: pa.z + (pb.z - pa.z) * k + nz * o * sgn }; }); }
            tgt = g; rub.visible = false; g.add(grp, rub);
            const col = solid(mx, mz, Th / 2 + 0.3, len / 2, ry, topY);
            // (a breach in a face: the way up it from the ditch before it, and in onto the bastion's top behind it)
            const wo = T((ua + ub) / 2 - 4.5, (va + vb2) / 2 + (i === 1 ? -4.8 : 4.8)), wi = T(P0[2][0] + 13, b.vb);
            if (col && face) breaks.push({ kind: "bastion", hp: 4200, max: 4200, col, grp, rub, merl: [], x: mx, z: mz, hw: Th / 2 + 0.9, hd: len / 2, top: topY, bastion: b.vb, face: i, out: { x: wo.x, z: wo.z }, inn: { x: wi.x, z: wi.z } });
          }
          // the sentry box on its point: a little round turret corbelled out from the angle, its stone cap
          const sp = T(P0[2][0] - 0.4, b.vb), sy = topY;
          const sb = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 2.4, 14), M_.lime3); sb.position.set(sp.x, sy + 0.6, sp.z); sb.castShadow = true; tgt.add(sb);
          const cb = new THREE.Mesh(new THREE.ConeGeometry(1.05, 1.6, 14), M_.lime2); cb.rotation.x = Math.PI; cb.position.set(sp.x, sy - 1.4, sp.z); tgt.add(cb);
          cone(M_.lime2, sp.x, sy + 1.8, sp.z, 1.3, 1.6, 14);
          for (const a of [0, 1.6, 3.2, 4.7]) box(M_.dark, sp.x + Math.sin(a) * 1.06, sy + 0.9, sp.z + Math.cos(a) * 1.06, 0.12, 0.6, 0.12);
        };
        for (const b of VW.bast) bastion(b);
        // the curtain: between the bastions' gorges, the gate and the embrasures
        const stops = [...VW.bast.map(b => [b.vb - 12, b.vb + 12]), [-gate, gate], ...emb.map(v => [v - 1.2, v + 1.2])].sort((a, b) => a[0] - b[0]);
        let v = -(W + 6);
        for (const [a, b] of stops) { if (a > v) for (let s2 = v; s2 < a - 0.3; s2 += 6.5) length(s2, Math.min(a, s2 + 6.5)); if (emb.some(e => Math.abs(e - (a + b) / 2) < 0.01)) length(a, b, true); v = Math.max(v, b); }
        for (let s2 = v; s2 < W + 6 - 0.3; s2 += 6.5) length(s2, Math.min(W + 6, s2 + 6.5));
        // the Burg gate
        { const c = T(faceU, 0), f0 = walkY(0) - Hr, out = Math.sign(T(faceU - 1, 0).x - c.x) || 1;
          const G2 = gatehouse({ cx: c.x, cz: c.z, out, f0, y0: low([[faceU - 2, 0]]) - 1.2, top: walkY(0) + 1.3, Th, gate, stoneA: M_.lime, stoneB: M_.lime2 });
          const dc = T(faceU + 0.2, 0), col = solid(dc.x, dc.z, 0.4, gate, 0, G2.crown);
          if (col) breaks.push({ kind: "gate", hp: 440, max: 440, col, grp: G2.grp, rub: G2.rub, merl: [], x: dc.x, z: dc.z, hw: 1.2, hd: gate + 0.3, top: G2.crown, gate: true });
          // (the bridge over the ditch to it: timber, on trestles from the floor)
          const b0 = T(faceU - VW.moat - 1, 0), b1 = T(faceU - 0.4, 0), by = f0 + 0.15;
          box(M_.wood, (b0.x + b1.x) / 2, by, (b0.z + b1.z) / 2, Math.abs(b1.x - b0.x), 0.3, gate * 2 - 0.4);
          for (let k = 0.2; k < 1; k += 0.27) { const q = T(faceU - 0.4 - (VW.moat + 0.6) * k, 0), fy = y(q.x, q.z); for (const sv of [-1, 1]) box(M_.dark, q.x, (fy + by) / 2, q.z + sv * (gate - 0.6), 0.3, by - fy, 0.3); } }
        // (the flanks back along the town's sides, as the other towns have)
        for (const sv of [-1, 1]) for (let u0 = wallU; u0 < end + 10; u0 += 8) {
          const u1 = Math.min(end + 10, u0 + 8.05), a = T(u0, sv * (W + 6)), b = T(u1, sv * (W + 6)), x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, len = Math.abs(b.x - a.x);
          const gs = []; for (let i = 0; i <= 8; i++) for (const dv of [-1.2, 0, 1.2]) { const q = T(u0 + (u1 - u0) * i / 8, sv * (W + 6 + dv)); gs.push(y(q.x, q.z)); }
          const y0 = Math.min(...gs) - 1.2, top = Math.max(...gs) + Hr + 1.3;
          box(M_.lime, x, (y0 + top) / 2, z, len, top - y0, Th); box(M_.turf, x, top + 0.12, z, len + 0.02, 0.24, Th + 0.25); solid(x, z, len / 2, Th / 2 + 0.2, 0, top + 0.24); }
        // (the counterscarp: the ditch's outer side faced with stone, and on the covered way above it the palisade —
        //  a line of pointed posts with gaps for the sorties)
        { const posts = [], cs = [];
          const dAt = (uu, v) => { let dm = VW.faceU - uu; for (const b of VW.bast) dm = Math.min(dm, polyDist(uu, v, b.pts)); return Math.min(dm, polyDist(uu, v, VW.rav)); };
          for (let v2 = -W - 4; v2 <= W + 4; v2 += 0.42) {
            let uu = VW.faceU; while (uu > VW.faceU - 60 && dAt(uu, v2) < VW.moat + 4.2) uu -= 0.3;
            if (uu <= VW.faceU - 59) continue;
            if (Math.abs(v2 % 9) < 2.2) continue;
            posts.push(T(uu, v2));
            if (Math.round(v2 / 0.42) % 3 === 0) { let u2 = uu; while (u2 < VW.faceU && dAt(u2, v2) > VW.moat + 0.6) u2 += 0.3; cs.push(T(u2, v2)); }
          }
          const pg = new THREE.CylinderGeometry(0.08, 0.1, 2.3, 5), im = new THREE.InstancedMesh(pg, M_.stake || M_.wood, posts.length), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
          posts.forEach((p2, i) => { e.set((hsh(p2.x, p2.z) - 0.5) * 0.12, 0, (hsh(p2.z, p2.x) - 0.5) * 0.12); q.setFromEuler(e); m4.compose(new THREE.Vector3(p2.x, y(p2.x, p2.z) + 0.95, p2.z), q, new THREE.Vector3(1, 0.9 + hsh(i, 2) * 0.2, 1)); im.setMatrixAt(i, m4); });
          im.castShadow = true; g.add(im);
          const cg = new THREE.BoxGeometry(1.3, 2.6, 1.3), ic = new THREE.InstancedMesh(cg, M_.lime2, cs.length);
          cs.forEach((p2, i) => { m4.makeTranslation(p2.x, y(p2.x, p2.z) + 0.9, p2.z); ic.setMatrixAt(i, m4); }); ic.receiveShadow = true; g.add(ic); }
        // the Turks' approaches: gabions along the lip of their trenches, on the side toward the walls
        { const gp = [];
          for (const Ln of viennaTrenches(L, VW)) for (let i = 1; i < Ln.length; i++) { const [a0, a1] = [Ln[i - 1], Ln[i]], len = Math.hypot(a1[0] - a0[0], a1[1] - a0[1]); for (let k = 0.6; k < len; k += 1.25) { const t = k / len, uu = a0[0] + (a1[0] - a0[0]) * t, v2 = a0[1] + (a1[1] - a0[1]) * t, nu = (a1[1] - a0[1]) / len, nv = -(a1[0] - a0[0]) / len, sg2 = nu > 0 ? 1 : -1; gp.push(T(uu + nu * 2.3 * sg2, v2 + nv * 2.3 * sg2)); } }
          const gg = new THREE.CylinderGeometry(0.55, 0.55, 1.3, 9, 1, true), im = new THREE.InstancedMesh(gg, M_.gabion, gp.length), m4 = new THREE.Matrix4();
          gp.forEach((p2, i) => { m4.makeTranslation(p2.x, y(p2.x, p2.z) + 0.55, p2.z); im.setMatrixAt(i, m4); }); im.castShadow = im.receiveShadow = true; g.add(im);
          const tg = new THREE.CircleGeometry(0.52, 9); tg.rotateX(-Math.PI / 2); const it = new THREE.InstancedMesh(tg, mat(0x5a4a30), gp.length);
          gp.forEach((p2, i) => { m4.makeTranslation(p2.x, y(p2.x, p2.z) + 1.18, p2.z); it.setMatrixAt(i, m4); }); g.add(it); }
        // (for the field: the defenders on the walk beside the gate, their guns in the embrasures; the ladders' places)
        const ap = T(wallU + 2.6, -(gate + 9));
        siege = { d: d * sg, anchor: { x: ap.x, z: ap.z }, guns: emb.map(e => T(wallU + 2.8, e)) };
        const lv = []; for (const sv of [-1, 1]) for (const v0 of [12, 21, 60, 69]) lv.push(sv * v0);
        // (each ladder's head on the curtain's outer face — the stone is centred on faceU here — its foot clear of the talus)
        siege.ladders = lv.map(v1 => { const o = T(faceU - Th / 2 - 2.0, v1), tp = T(faceU - Th / 2 - 0.12, v1), i = T(wallU + 2.8, v1);  return { v: v1, out: { x: o.x, z: o.z }, top: { x: tp.x, z: tp.z }, inn: { x: i.x, z: i.z }, footY: y(o.x, o.z), topY: (tops.find(t => v1 >= t.va && v1 <= t.vb) || { top: walkY(v1) + 1.3 }).top }; });
        siege.wall = { ox: C.x, ux: d * sg, faceU, wallU, gateZ: T(faceU, 0).z, bast: VW.bast.map(b => b.pts) };
        // (the bastions, for whoever means to blow one up)
        siege.bastions = VW.bast.map(b => { const s0 = T(b.pts[2][0], b.vb), top = T(b.pts[2][0] + 10, b.vb); return { vb: b.vb, point: { x: s0.x, z: s0.z }, top: { x: top.x, z: top.z } }; });
      };
      const inn = L.inner, sq = inn + 30;
      for (const sv of [-1, 1]) {
        const f = (v0, v1) => [sv * v0, sv * v1];
        // (in Vienna the Hofburg stands behind the Burg bastion, where the houses would be)
        if (!(vv && sv < 0)) { block(inn + 5, sq, ...f(21, W)); row(inn + 12, sq, ...f(16, 21)); }
        block(sq, end, ...f(7, 21)); block(sq, end, ...f(27, W));
      }
      if (vv) viennaCity(T, inn, sq, end, W);
      // the church, down the main street
      if (!vv)
      { const p = T(end + 10, 0), y0 = y(p.x, p.z) - 0.4, big = rank >= 2, Lc = big ? 18 : 14, Wd = big ? 9 : 7, th = big ? 26 + rank * 4 : 16;
        if (hh) {
          // (a Hamburg church: a tall brick hall, and its tower carrying a green copper needle twice its own height, a
          //  lantern stage part-way up it)
          box(M_.brick2, p.x, y0 + 7, p.z, Lc * 1.3, 14, Wd * 1.3); roof(M_.slate, p.x, y0 + 13.6, p.z, Wd * 1.3, 8, Lc * 1.3, Math.PI / 2);
          const t = T(end + 10 - Lc * 0.65 - 3, 0), tt = th * 1.15; box(M_.brick2, t.x, y0 + tt / 2, t.z, 7, tt, 7);
          cone(M_.copper, t.x, y0 + tt, t.z, 4.2, tt * 0.32, 8);
          box(M_.copper, t.x, y0 + tt * 1.36, t.z, 2.2, tt * 0.12, 2.2);
          cone(M_.copper, t.x, y0 + tt * 1.42, t.z, 1.9, tt * 0.9, 8);
          solid(p.x, p.z, Lc * 0.65, Wd * 0.65, 0, y0 + 14); solid(t.x, t.z, 3.5, 3.5, 0, y0 + tt);
        } else {
        box(M_.ashlar, p.x, y0 + 4, p.z, Lc, 8, Wd); roof(M_.slate, p.x, y0 + 7.6, p.z, Wd, 4.5, Lc, Math.PI / 2);
        const t = T(end + 10 - Lc / 2 - 2.5, 0); box(M_.ashlar, t.x, y0 + th / 2, t.z, 5.5, th, 5.5);
        cone(rank >= 3 ? M_.copper : M_.slate, t.x, y0 + th, t.z, 3.8, th * 0.45, rank >= 3 ? 8 : 4);
        solid(p.x, p.z, Lc / 2, Wd / 2, 0, y0 + 9); solid(t.x, t.z, 2.75, 2.75, 0, y0 + th); } }
      { const p = T(sq - 8, -10), y0 = y(p.x, p.z); const wl = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, 0.9, 12), M_.stone); wl.position.set(p.x, y0 + 0.45, p.z); wl.castShadow = true; g.add(wl); solid(p.x, p.z, 1.1, 1.1, 0, y0 + 0.9); }
      // (and Hamburg's windmills, standing up behind the roofs as they stood on the city's ramparts)
      if (hh) for (const sv of [-1, 1]) { const mu = d * (end + 30), mv = sv * (W * 0.55); B.mill(mu, mv); w.clearScenery(at(mu, mv).x, at(mu, mv).z, 8); }
      // (Hamburg's streets cobbled, wall to wall, the stones following the lie of the ground — and Vienna's)
      if (hh || vv) {
        const u0 = wallU + 1.5, u1 = end + 14, v0 = -(W + 5), v1 = W + 5, du = 2, dv = 2, nu = Math.ceil((u1 - u0) / du), nv = Math.ceil((v1 - v0) / dv);
        const pos = [], uv = [], idx = [];
        for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = T(u0 + i * du, v0 + j * dv); pos.push(p.x, y(p.x, p.z) + 0.05, p.z); uv.push(p.x / 3.5, p.z / 3.5); }
        for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b2 = a + nu + 1; idx.push(a, b2, a + 1, a + 1, b2, b2 + 1); }
        const cg = new THREE.BufferGeometry(); cg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); cg.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); cg.setIndex(idx); cg.computeVertexNormals();
        // (whichever way the grid was laid, its faces up)
        if (cg.attributes.normal.getY(0) < 0) { cg.setIndex(idx.map((_, k) => idx[k - (k % 3) + [0, 2, 1][k % 3]])); cg.computeVertexNormals(); }
        const cm = cobbled(new THREE.MeshStandardMaterial({ roughness: 0.92, color: 0x8f877a, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), { wet: 0.3, mud: 0.6 });
        const cob = new THREE.Mesh(cg, cm); cob.receiveShadow = true; g.add(cob);
      }
      if (!walls) return;
      if (vv) { viennaWall(); return; }
      // ---- the wall: its face a little out from the rampart's foot, the parapet a man's chest over the walk ----
      // (a star fort's low thick bastioned walls: twice the battering to bring down)
      const Hr = L.Hr, Th = 1.6, faceU = wallU - Th / 2, gate = L.gate, hk = walls >= 2 ? 2 : 1;
      // (the wall's foot: the ground outside it, which the rampart rises from)
      const foot = v => { const p = T(wallU - 2.5, v); return y(p.x, p.z); };
      // (the ground under a stretch of it, every metre or so, outside and in: its lowest, for the foot to be sunk below,
      //  and its highest, for the top to stand over — on a hillside the uphill end must not be buried in the slope)
      const ground = (va, vb, u0 = faceU - 2.5, u1 = wallU + 1.5) => { let lo = Infinity, hi = -Infinity; const n = Math.max(2, Math.ceil(Math.abs(vb - va))); for (let i = 0; i <= n; i++) for (const uu of [u0, faceU, u1]) { const p = T(uu, va + (vb - va) * i / n), h = y(p.x, p.z); if (h < lo) lo = h; if (h > hi) hi = h; } return { lo, hi }; };
      // a length of it, va to vb: the face from below the ground to the parapet's top, a battered plinth at its foot, a
      // string course under the parapet, merlons along it (none at an embrasure, where a gun looks out low)
      const tops = [];
      const length = (va, vb, low = false, kind = "wall") => {
        const len = vb - va; if (len < 0.4) return;
        const grp = new THREE.Group(), rub = new THREE.Group(); tgt = grp;
        // (its top: a man's chest over the walk behind it — the burial check, that the uphill end shows above a slope, taken
        //  on the ground outside and at the face only; the rampart's own walk behind is what the parapet is to be over, not
        //  a slope to clear by a man's height, which stood the parapet three metres over the defenders' heads)
        const vm = (va + vb) / 2, c = T(faceU, vm), G0 = ground(va, vb), Go = ground(va, vb, faceU - 2.5, faceU), y0 = G0.lo - 1.2, top = Math.max(Math.min(foot(va), foot(vb), foot(vm)) + Hr, Go.hi + 1.6) + (low ? 0.3 : 1.25);
        box(hh ? M_.brick2 : M_.ashlar, c.x, (y0 + top) / 2, c.z, Th, top - y0, len); tops.push({ va, vb, top });
        const pl = T(faceU - 0.35, vm); box(hh ? M_.brick : M_.ashlar2, pl.x, y0 + 1.6, pl.z, Th + 0.7, 2.4, len + 0.02);
        const sc = T(faceU - 0.1, vm); box(hh ? M_.ashlar2 : M_.ashlar2, sc.x, top - 0.55, sc.z, Th + 0.3, 0.22, len + 0.02);
        const merl = [];
        // (a star fort's top: an earthen breastwork, turfed, not battlements)
        if (hh) { if (!low) { const tb = T(faceU + 0.1, vm); box(M_.turf, tb.x, top + 0.22, tb.z, Th + 0.2, 0.45, len + 0.02); } }
        else if (!low) for (let k = 0.6; k < len - 0.5; k += 2.2) { const m = T(faceU - 0.2, va + k + 0.55); merl.push(box(M_.ashlar, m.x, top + 0.42, m.z, Th - 0.3, 0.85, 1.1)); }
        tgt = rub;
        // (what's left when it comes down: the stones in a slope at its foot, up to where the rampart's earth shows)
        for (let i = 0; i < Math.max(4, len * 2.2); i++) { const p = T(faceU - 1.2 - rr() * 3.5, va + rr() * len), y1 = y(p.x, p.z), sz = 0.35 + rr() * 0.75; const st = new THREE.Mesh(new THREE.DodecahedronGeometry(sz, 0), M_.ashlar); st.position.set(p.x, y1 + sz * 0.25, p.z); st.rotation.set(rr() * 3, rr() * 3, rr() * 3); st.castShadow = st.receiveShadow = true; rub.add(st); }
        tgt = g; rub.visible = false; g.add(grp, rub);
        const col = solid(c.x, c.z, Th / 2 + 0.35, len / 2, 0, top);
        if (col) breaks.push({ kind, hp: (low ? 90 : 150) * hk * len / 6, max: (low ? 90 : 150) * hk * len / 6, col, grp, rub, merl, x: c.x, z: c.z, hw: Th / 2 + 0.9, hd: len / 2 + 0.2, top });
      };
      // a tower: square, out before the wall, a little higher, crenellated
      const tower = v => {
        const grp = new THREE.Group(), rub = new THREE.Group(); tgt = grp;
        const sz = 6.4, c = T(faceU - 2.2, v), G0 = ground(v - sz / 2, v + sz / 2, faceU - 2.2 - sz / 2, faceU - 2.2 + sz / 2), y0 = G0.lo - 1.2, top = Math.max(foot(v) + Hr, G0.hi + 1.6) + (hh ? 1.25 : 4.2);
        if (hh) {
          // (a bastion: low, its point out toward the field, brick-faced, with a turfed top and a sentry box on its point)
          box(M_.brick2, c.x, (y0 + top) / 2, c.z, sz * 0.92, top - y0, sz * 0.92, Math.PI / 4);
          box(M_.brick, c.x, y0 + 1.6, c.z, sz * 0.92 + 0.6, 2.4, sz * 0.92 + 0.6, Math.PI / 4);
          box(M_.turf, c.x, top + 0.2, c.z, sz * 0.8, 0.4, sz * 0.8, Math.PI / 4);
          const sb = T(faceU - 2.2 - sz * 0.55, v); box(M_.ashlar2, sb.x, top + 1.1, sb.z, 1.2, 2.2, 1.2); cone(M_.slate, sb.x, top + 2.2, sb.z, 0.95, 1.1, 4);
          tgt = rub; for (let i = 0; i < 16; i++) { const p = T(faceU - 2 - rr() * 6, v + (rr() - 0.5) * 7), y1 = y(p.x, p.z), s2 = 0.4 + rr() * 0.9; const st = new THREE.Mesh(new THREE.DodecahedronGeometry(s2, 0), M_.brick2); st.position.set(p.x, y1 + s2 * 0.25, p.z); st.rotation.set(rr() * 3, rr() * 3, rr() * 3); st.castShadow = true; rub.add(st); }
          tgt = g; rub.visible = false; g.add(grp, rub);
          const col = solid(c.x, c.z, sz / 2, sz / 2, 0, top);
          if (col) breaks.push({ kind: "tower", hp: 320 * hk, max: 320 * hk, col, grp, rub, merl: [], x: c.x, z: c.z, hw: sz / 2 + 0.5, hd: sz / 2 + 0.5, top });
          return;
        }
        box(M_.ashlar, c.x, (y0 + top) / 2, c.z, sz, top - y0, sz);
        box(M_.ashlar2, c.x, y0 + 1.6, c.z, sz + 0.6, 2.4, sz + 0.6);
        box(M_.ashlar2, c.x, top - 0.5, c.z, sz + 0.3, 0.24, sz + 0.3);
        const merl = []; for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) { const o = -sz / 2 + 0.6 + k * 2.6, side = [[o, -sz / 2 + 0.5], [o, sz / 2 - 0.5], [-sz / 2 + 0.5, o], [sz / 2 - 0.5, o]][i]; merl.push(box(M_.ashlar, c.x + side[0], top + 0.45, c.z + side[1], 1.1, 0.9, 1.1)); }
        tgt = rub; for (let i = 0; i < 16; i++) { const p = T(faceU - 2 - rr() * 6, v + (rr() - 0.5) * 7), y1 = y(p.x, p.z), s2 = 0.4 + rr() * 0.9; const st = new THREE.Mesh(new THREE.DodecahedronGeometry(s2, 0), M_.ashlar); st.position.set(p.x, y1 + s2 * 0.25, p.z); st.rotation.set(rr() * 3, rr() * 3, rr() * 3); st.castShadow = true; rub.add(st); }
        tgt = g; rub.visible = false; g.add(grp, rub);
        const col = solid(c.x, c.z, sz / 2, sz / 2, 0, top);
        if (col) breaks.push({ kind: "tower", hp: 320 * hk, max: 320 * hk, col, grp, rub, merl, x: c.x, z: c.z, hw: sz / 2 + 0.5, hd: sz / 2 + 0.5, top });
      };
      // ---- along it: the towers, the gate between two of them, embrasures for the guns ----
      const towersAt = [-(W + 3), -L.tower, -(gate + 3.6), gate + 3.6, L.tower, W + 3], emb = L.guns;
      const stops = [...towersAt.map(v => [v - 3.2, v + 3.2]), [-gate, gate], ...emb.map(v => [v - 1.2, v + 1.2])].sort((a, b) => a[0] - b[0]);
      let v = -(W + 3) - 3.2;
      for (const [a, b] of stops) { if (a > v) { for (let s2 = v; s2 < a - 0.3; s2 += 6.5) length(s2, Math.min(a, s2 + 6.5)); } if (emb.some(e => Math.abs(e - (a + b) / 2) < 0.01)) length(a, b, true, "wall"); v = Math.max(v, b); }
      for (const tv of towersAt) tower(tv);
      // the gatehouse between the two towers (see gatehouse), its doors breakable
      { const c = T(faceU, 0), f0 = foot(0), out = Math.sign(T(faceU - 1, 0).x - c.x) || 1;
        const G2 = gatehouse({ cx: c.x, cz: c.z, out, f0, y0: f0 - 1.2, top: f0 + Hr + 1.25, Th, gate, stoneA: hh ? M_.brick2 : M_.ashlar, stoneB: hh ? M_.brick : M_.ashlar2 });
        const dc = T(faceU + 0.2, 0), col = solid(dc.x, dc.z, 0.4, gate, 0, G2.crown);
        if (col) breaks.push({ kind: "gate", hp: 220 * hk, max: 220 * hk, col, grp: G2.grp, rub: G2.rub, merl: [], x: dc.x, z: dc.z, hw: 1.2, hd: gate + 0.3, top: G2.crown, gate: true }); }
      // (its flanks: a plain wall back along either side of the town)
      // (in lengths of eight metres, each standing on its own ground, with a coping along its top)
      for (const sv of [-1, 1]) for (let u0 = wallU; u0 < end + 10; u0 += 8) {
        const u1 = Math.min(end + 10, u0 + 8.05), a = T(u0, sv * (W + 6)), b = T(u1, sv * (W + 6)), x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, len = Math.abs(b.x - a.x);
        const gs = []; for (let i = 0; i <= 8; i++) for (const dv of [-1.2, 0, 1.2]) { const q = T(u0 + (u1 - u0) * i / 8, sv * (W + 6 + dv)); gs.push(y(q.x, q.z)); }
        const y0 = Math.min(...gs) - 1.2, top = Math.max(...gs) + Hr + 1.3;
        box(hh ? M_.brick2 : M_.ashlar, x, (y0 + top) / 2, z, len, top - y0, Th);
        box(hh ? M_.turf : M_.ashlar2, x, top + 0.12, z, len + 0.02, 0.24, Th + 0.25);
        solid(x, z, len / 2, Th / 2 + 0.2, 0, top + 0.24); }
      // (the two corners, where the front meets the flanks: a solid block of masonry, so no gap is left on any slope)
      for (const sv of [-1, 1]) {
        const ua = faceU - 1, ub = wallU + 1.5, va = sv * (W + 4.6), vb = sv * (W + 7.2), G0 = ground(Math.min(va, vb), Math.max(va, vb), ua, ub);
        const a = T(ua, va), b = T(ub, vb), x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, sx = Math.abs(b.x - a.x), sz2 = Math.abs(b.z - a.z), y0 = G0.lo - 1.2, top = G0.hi + Hr + 1.3;
        box(hh ? M_.brick2 : M_.ashlar, x, (y0 + top) / 2, z, sx, top - y0, sz2); solid(x, z, sx / 2, sz2 / 2, 0, top);
      }
      // (for the field: where the defenders stand and their guns go — on the walk, behind the embrasures)
      // (on a plain length beside the gate tower, where the parapet is chest-high — not behind the gatehouse's arch)
      const ap = T(wallU + 2.4, -(gate + 8));
      siege = { d: d * sg, anchor: { x: ap.x, z: ap.z }, guns: emb.map(e => T(wallU + 2.6, e)) };
      // (where the storming parties set their ladders: along the plain lengths of wall, clear of the towers, the gate
      //  and the gun embrasures — the foot out from the wall, its head on the parapet, and the walk behind it)
      const lv = []; for (const sv of [-1, 1]) for (const v0 of [gate + 9, L.tower - 7, L.tower + 8, W - 5]) { const v1 = sv * v0; if (towersAt.some(t => Math.abs(t - v1) < 4.6) || emb.some(e => Math.abs(e - v1) < 2.6) || Math.abs(v1) < gate + 5) continue; lv.push(v1); }
      siege.ladders = lv.map(v1 => { const o = T(faceU - 2.1, v1), tp = T(faceU - 0.2, v1), i = T(wallU + 2.6, v1); return { v: v1, out: { x: o.x, z: o.z }, top: { x: tp.x, z: tp.z }, inn: { x: i.x, z: i.z }, footY: foot(v1), topY: (tops.find(t => v1 >= t.va && v1 <= t.vb) || { top: foot(v1) + Hr + 1.25 }).top }; });
      // (and the line of the wall: which side of it a man is)
      siege.wall = { ox: C.x, ux: d * sg, faceU, wallU, gateZ: T(faceU, 0).z };
    },
    // ---- Vienna's retrenchments: what the garrison threw up behind the breach — a ring of gabions on the Burg
    //  bastion's top a few paces in from its torn face, a barricade of carts, casks and beams across the lane behind the
    //  rampart, and another across the square — gaps left in each for its own men. Fought over in the streets ----
    retrench(d = -1) {
      const P = townPlan(3, "vienna"), V = viennaWorks(P), T = (uu, v) => at(d * uu, v), inn = P.inner;
      const gab = (uu, v) => { const p = T(uu, v), yy = y(p.x, p.z); const o = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.3, 9, 1, true), M_.gabion); o.position.set(p.x, yy + 0.6, p.z); o.castShadow = o.receiveShadow = true; tgt.add(o);
        const t = new THREE.Mesh(new THREE.CircleGeometry(0.53, 9), mat(0x5a4a30)); t.rotation.x = -Math.PI / 2; t.position.set(p.x, yy + 1.25, p.z); tgt.add(t); solid(p.x, p.z, 0.5, 0.5, 0, yy + 1.3); };
      const cask = (uu, v) => { const p = T(uu, v), yy = y(p.x, p.z); const o = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.95, 10), M_.wood); o.position.set(p.x, yy + 0.47, p.z); o.castShadow = true; tgt.add(o); solid(p.x, p.z, 0.36, 0.36, 0, yy + 0.95); };
      const cart = (uu, v, ry) => { const p = T(uu, v), yy = y(p.x, p.z); box(M_.wood, p.x, yy + 0.75, p.z, 1.6, 1.5, 3.2, ry); const wl = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.12, 12), M_.dark); wl.position.set(p.x, yy + 1.6, p.z); wl.rotation.set(0.3, ry, 0.2); tgt.add(wl); solid(p.x, p.z, 0.8, 1.6, ry, yy + 1.5); };
      const beam = (uu, v, ry) => { const p = T(uu, v), yy = y(p.x, p.z); box(M_.wood, p.x, yy + 0.6, p.z, 0.3, 0.3, 4.2, ry); for (let k = -1.8; k <= 1.8; k += 0.6) for (const a2 of [0.7, -0.7]) { const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 1.6, 4), M_.stake); sp.position.set(p.x + Math.sin(ry) * k, yy + 0.6, p.z + Math.cos(ry) * k); sp.rotation.set(a2, ry, 0); tgt.add(sp); } solid(p.x, p.z, 0.4, 2.1, ry, yy + 1.1); };
      // (on the bastion: an arc of gabions behind the face the mine tore open)
      const b = V.bast[0], c = b.pts[2]; for (let k = -6; k <= 6; k++) { if (k === -2 || k === 3) continue; const a2 = k * 0.13, r = 12; gab(c[0] + 2 + Math.cos(a2) * r * 0.9, b.vb + 6 + Math.sin(a2) * r); }
      // (across the lane behind the rampart, between the Burg and the square)
      for (let uu = inn + 0.5, i = 0; uu < inn + 6; uu += 1.15, i++) { if (i === 2) continue; i % 2 ? cask(uu, -24) : gab(uu, -24); }
      // (across the square, carts and casks and a beam with its spikes out, three gaps)
      const q = inn + 16; for (let v = -15; v <= 15; v += 1.2) { if (Math.abs(v) < 1.3 || Math.abs(Math.abs(v) - 9) < 1.2) continue; Math.abs(v) > 11 ? gab(q, v) : (Math.round(v / 1.2) % 3 === 0 ? cask(q - 0.4, v) : gab(q, v)); }
      cart(q - 2, -5.5, 0.15); cart(q - 2, 5, -0.2); beam(q - 3.5, 13, 0.1);
    },
    // ---- a supply train on the road to a siege: the dirt road across the field, the wagons along it — covered carts
    //  with their canvas tilts on hoops, the casks and the sacks, two draught horses in each one's shafts — and the
    //  carters' things lying about. d: which side's half it's in; n: how many wagons ----
    convoy(d = -1, n = 6, seed = 1) {
      let s0 = seed | 0 || 1; const rr = () => (s0 = Math.imul(s0 ^ (s0 >>> 15), 2246822519) + 0x9e3779b9 | 0, ((s0 >>> 0) % 1e6) / 1e6);
      const U = d * 12, dirt = mat(0x6e5a40, { surface: "stone" }), rut = mat(0x5a4a34, { surface: "stone" }), canvas = mat(0xd8ceb0, { surface: "plaster" }), plank = mat(0x6a5236, { surface: "wood" }), dark = mat(0x3a2c1e, { surface: "wood" }), cask = mat(0x7a5a38, { surface: "wood" }), sackM = mat(0xb8a882, { surface: "plaster" });
      // the road: its bed of beaten earth, two ruts worn in it
      for (let v = -95; v <= 95; v += 3.2) { const p = at(U + Math.sin(v * 0.02) * 3, v); box(dirt, p.x, y(p.x, p.z) + 0.02, p.z, 4.6, 0.06, 3.4); for (const o of [-0.8, 0.8]) box(rut, p.x + o, y(p.x, p.z) + 0.05, p.z, 0.32, 0.04, 3.4); }
      const wagon = (v, ry) => {
        const p = at(U + Math.sin(v * 0.02) * 3, v), y0 = y(p.x, p.z), r = ry * sg, c = Math.cos(r), sn = Math.sin(r);
        const off = (a, b) => ({ x: p.x + a * c + b * sn, z: p.z - a * sn + b * c });
        // (the bed and its sides; the tilt over it; four wheels, the hind pair bigger)
        const bed = off(0, 0); box(plank, bed.x, y0 + 1.05, bed.z, 1.5, 0.12, 3.4, r);
        for (const sx of [-0.72, 0.72]) { const q = off(sx, 0); box(plank, q.x, y0 + 1.35, q.z, 0.08, 0.55, 3.4, r); }
        const tilt = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.86, 3.0, 12, 1, true, -Math.PI / 2, Math.PI), canvas);
        tilt.material.side = THREE.DoubleSide; tilt.rotation.set(-Math.PI / 2, 0, 0); const tg = new THREE.Group(); tg.add(tilt); tg.position.set(bed.x, y0 + 1.6, bed.z); tg.rotation.y = r; tilt.castShadow = true; tgt.add(tg);
        for (const [a, b, rad] of [[-0.82, 1.15, 0.5], [0.82, 1.15, 0.5], [-0.82, -1.15, 0.62], [0.82, -1.15, 0.62]]) {
          const q = off(a, b), wh = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, 0.1, 14), dark); wh.position.set(q.x, y0 + rad, q.z); wh.rotation.set(0, r, Math.PI / 2); wh.castShadow = true; tgt.add(wh);
          const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.22, 8), plank); hub.position.copy(wh.position); hub.rotation.copy(wh.rotation); tgt.add(hub);
        }
        // (the shafts, forward to the team)
        for (const sx of [-0.45, 0.45]) { const q = off(sx, 2.7); box(plank, q.x, y0 + 0.95, q.z, 0.08, 0.08, 2.4, r); }
        // the team: two draught horses, one before the other, in harness
        for (const [k, b] of [[0, 3.4], [1, 5.9]]) { const h = makeHorse([0x5a3a22, 0x6a4428, 0x3a2a1e, 0x8a8478][Math.floor(rr() * 4)], Math.floor(rr() * 1000), { draught: true }); const q = off(0, b); h.root.position.set(q.x, y(q.x, q.z), q.z); h.root.rotation.y = r; tgt.add(h.root); solid(q.x, q.z, 0.35, 1.1, r, y(q.x, q.z) + 1.7); }
        // the load spilling out of the back: casks of powder and biscuit, sacks of flour
        for (let i = 0; i < 3; i++) { const q = off((rr() - 0.5) * 1.6, -2.2 - rr() * 1.4); if (rr() < 0.5) { const k = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.75, 10), cask); k.position.set(q.x, y(q.x, q.z) + 0.37, q.z); k.castShadow = true; tgt.add(k); } else { const sk = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 6), sackM); sk.scale.set(1, 0.7, 1.3); sk.position.set(q.x, y(q.x, q.z) + 0.22, q.z); sk.rotation.y = rr() * 3; sk.castShadow = true; tgt.add(sk); } }
        solid(bed.x, bed.z, 0.85, 1.9, r, y0 + 2.4);
      };
      const n2 = Math.max(2, Math.min(9, n | 0)), gap = 11;
      for (let i = 0; i < n2; i++) wagon(-((n2 - 1) * gap) / 2 + i * gap + (rr() - 0.5) * 2, Math.PI * (rr() < 0.85 ? 0 : 1) + (rr() - 0.5) * 0.25);
    },
    // ---- a town of the Eastern Woodlands' nations: its longhouses of elm bark over bent poles, a few round wigwams, the
    //  cornfields about it, and round it all a palisade of sharpened logs — in lengths of six metres, each of which can
    //  be battered down or set alight and burnt through. d: the defenders' end of the field; rank: how big a town ----
    village(d = 1, rank = 1, seed = 1) {
      let s0 = seed | 0 || 1; const rr = () => (s0 = Math.imul(s0 ^ (s0 >>> 15), 2246822519) + 0x9e3779b9 | 0, ((s0 >>> 0) % 1e6) / 1e6);
      const T = (uu, v) => at(d * uu, v), bark = mat(0x6e5a44, { surface: "wood" }), bark2 = mat(0x5e4c3a, { surface: "wood" }), log = mat(0x7a6248, { surface: "wood" }), char = mat(0x1e1a16, { surface: "wood" });
      const corn = mat(0x8a9a48), husk = mat(0xb8a868), mat2 = mat(0x8a7a5a, { surface: "plaster" });
      const U0 = 16, U1 = 16 + 58 + rank * 8, W = 32 + rank * 6, gate = 2.2;
      // the longhouses: long, round-roofed, a door at each end, laid along the town
      const longhouse = (uu, v, L, Wd) => {
        const p = T(uu, v), y0 = Math.min(y(p.x, p.z - L / 2), y(p.x, p.z + L / 2), y(p.x - Wd / 2, p.z), y(p.x + Wd / 2, p.z)) - 0.2, wallH = 2.3;
        box(bark, p.x, y0 + wallH / 2, p.z, Wd, wallH, L);
        const rf = new THREE.Mesh(new THREE.CylinderGeometry(Wd / 2 + 0.15, Wd / 2 + 0.15, L + 0.3, 14, 1, false, 0, Math.PI), bark2);
        rf.rotation.set(Math.PI / 2, Math.PI / 2, 0); rf.position.set(p.x, y0 + wallH, p.z); rf.castShadow = rf.receiveShadow = true; tgt.add(rf);
        // (the bark in strips: darker bands across the roof)
        for (let k = -L / 2 + 2; k < L / 2; k += 3.2) { const st = new THREE.Mesh(new THREE.CylinderGeometry(Wd / 2 + 0.2, Wd / 2 + 0.2, 0.18, 14, 1, true, 0, Math.PI), char); st.rotation.set(Math.PI / 2, Math.PI / 2, 0); st.position.set(p.x, y0 + wallH, p.z + k); tgt.add(st); }
        for (const e of [-1, 1]) { box(char, p.x, y0 + 0.95, p.z + e * (L / 2 + 0.02), 1.1, 1.9, 0.1); }
        // (the smoke holes along the ridge, where the fires inside draw)
        for (let k = -L / 2 + 4; k < L / 2 - 2; k += 6) smokes.push({ x: p.x, y: y0 + wallH + Wd / 2 + 0.2, z: p.z + k });
        solid(p.x, p.z, Wd / 2, L / 2, 0, y0 + wallH + Wd / 2);
      };
      const wigwam = (uu, v, r) => {
        const p = T(uu, v), y0 = y(p.x, p.z) - 0.15;
        const m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), rr() < 0.5 ? bark : mat2); m.scale.y = 0.85; m.position.set(p.x, y0, p.z); m.castShadow = m.receiveShadow = true; tgt.add(m);
        box(char, p.x + r * 0.95, y0 + 0.7, p.z, 0.1, 1.4, 0.9);
        solid(p.x, p.z, r * 0.8, r * 0.8, 0, y0 + r * 0.85);
      };
      // (the houses in two or three rows along the town, lanes between; round houses where there's room)
      const rows = rank >= 2 ? [-W * 0.55, 0, W * 0.55] : [-W * 0.4, W * 0.4];
      for (const v0 of rows) { let uu = U0 + 10; while (uu < U1 - 14) { const L = 16 + rr() * 10; if (uu + L > U1 - 6) break; longhouse(uu + L / 2, v0 + (rr() - 0.5) * 3, L, 6 + rr() * 1.2); uu += L + 5 + rr() * 4; } }
      for (let i = 0; i < 3 + rank * 2; i++) wigwam(U0 + 8 + rr() * (U1 - U0 - 16), (rr() < 0.5 ? -1 : 1) * (W * 0.78 + rr() * 2), 2.2 + rr() * 0.8);
      // the cornfields outside, beyond the palisade on either side: rows of tall stalks, hilled
      const stalks = [];
      for (const sv of [-1, 1]) for (let uu = U0 + 4; uu < U1 - 4; uu += 1.6) for (let v = W + 10; v < W + 34; v += 1.5) if (rr() < 0.85) stalks.push(T(uu + (rr() - 0.5) * 0.5, sv * v + (rr() - 0.5) * 0.4));
      if (stalks.length) {
        const sgeo = new THREE.CylinderGeometry(0.025, 0.04, 2.1, 4), lgeo = new THREE.ConeGeometry(0.28, 1.2, 4);
        const im = new THREE.InstancedMesh(sgeo, corn, stalks.length), il = new THREE.InstancedMesh(lgeo, husk, stalks.length), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
        stalks.forEach((p, i) => { const yy = y(p.x, p.z); e.set((hsh(p.x, p.z) - 0.5) * 0.15, hsh(p.z, p.x) * 6, 0); q.setFromEuler(e); m4.compose(new THREE.Vector3(p.x, yy + 1.05, p.z), q, new THREE.Vector3(1, 0.9 + hsh(p.x, 1) * 0.25, 1)); im.setMatrixAt(i, m4); m4.compose(new THREE.Vector3(p.x, yy + 1.2, p.z), q, new THREE.Vector3(1, 1, 1)); il.setMatrixAt(i, m4); });
        im.castShadow = il.castShadow = true; g.add(im, il);
      }
      // ---- the palisade: a line of logs, sharpened, set in a trench shoulder to shoulder, a little over four metres
      //  high; round the town, with the way in at the front ----
      const sgeo = new THREE.CylinderGeometry(0.17, 0.2, 4.0, 6), tgeo = new THREE.ConeGeometry(0.17, 0.5, 6);
      const length = (a, b, front) => {
        // a, b: [uu, v] ends of a straight length
        const n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.36)), grp = new THREE.Group(), rub = new THREE.Group(), pts = [];
        for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, uu = a[0] + (b[0] - a[0]) * t, v = a[1] + (b[1] - a[1]) * t; pts.push(T(uu + (hsh(uu, v) - 0.5) * 0.08, v)); }
        const ims = new THREE.InstancedMesh(sgeo, log, n), imt = new THREE.InstancedMesh(tgeo, log, n), imr = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.17, 0.2, 1, 6), char, n), m4 = new THREE.Matrix4(), one = new THREE.Quaternion();
        let lo = Infinity;
        pts.forEach((p, i) => { const yy = y(p.x, p.z), hh = 3.8 + hsh(p.x, p.z) * 0.5; lo = Math.min(lo, yy);
          m4.compose(new THREE.Vector3(p.x, yy + hh / 2 - 0.2, p.z), one, new THREE.Vector3(1, hh / 4, 1)); ims.setMatrixAt(i, m4);
          m4.compose(new THREE.Vector3(p.x, yy + hh - 0.2 + 0.25, p.z), one, new THREE.Vector3(1, 1, 1)); imt.setMatrixAt(i, m4);
          const st = 0.3 + hsh(p.z, p.x) * 0.9; m4.compose(new THREE.Vector3(p.x, yy + st / 2 - 0.1, p.z), one, new THREE.Vector3(1, st, 1)); imr.setMatrixAt(i, m4); });
        ims.castShadow = imt.castShadow = true; grp.add(ims, imt); rub.add(imr); rub.visible = false; g.add(grp, rub);
        const A = T(a[0], a[1]), Bq = T(b[0], b[1]), x = (A.x + Bq.x) / 2, z = (A.z + Bq.z) / 2, alongV = Math.abs(Bq.z - A.z) > Math.abs(Bq.x - A.x);
        const hw = alongV ? 0.35 : Math.abs(Bq.x - A.x) / 2, hd = alongV ? Math.abs(Bq.z - A.z) / 2 : 0.35, top = lo + 4.1;
        const col = solid(x, z, hw, hd, 0, top);
        if (col) palisade.push({ kind: "palisade", hp: 160, max: 160, col, grp, rub, merl: [], x, z, hw: hw + 0.5, hd: hd + 0.5, top, front, out: alongV ? { x: x + Math.sign(x - T((U0 + U1) / 2, 0).x) * 2.2, z } : { x, z: z + Math.sign(z - C.z || 1) * 2.2 }, pts });
      };
      const run = (a, b, front = false) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 6)); for (let i = 0; i < n; i++) length([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n], [a[0] + (b[0] - a[0]) * (i + 1) / n, a[1] + (b[1] - a[1]) * (i + 1) / n], front); };
      palisade.side = d * sg > 0 ? 1 : 0;
      run([U0, -W], [U0, -gate], true); run([U0, gate], [U0, W], true);
      run([U0, W], [U1, W]); run([U1, W], [U1, -W]); run([U1, -W], [U0, -W]);
      // (a fire in the middle of the town, and racks of hides and fish drying)
      { const p = T((U0 + U1) / 2, 0), y0 = y(p.x, p.z); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; box(M_.stone, p.x + Math.cos(a) * 0.9, y0 + 0.1, p.z + Math.sin(a) * 0.9, 0.35, 0.25, 0.35); } }
      for (let i = 0; i < 4; i++) { const p = T(U0 + 12 + rr() * (U1 - U0 - 24), (rr() - 0.5) * W * 0.3), y0 = y(p.x, p.z); for (const e of [-1, 1]) box(M_.wood, p.x, y0 + 0.9, p.z + e * 1.2, 0.1, 1.8, 0.1); box(M_.wood, p.x, y0 + 1.75, p.z, 0.08, 0.08, 2.5); box(mat(0x9a7a5a), p.x, y0 + 1.3, p.z, 0.05, 0.8, 2.0); }
    },
    // a windmill, on its post
    // a great city across the field, made in Blender: Hamburg (tools/blender/hamburg_skyline.py) — its bastions with
    // their windmills, the sea of gabled roofs, the five green spires, the masts in the harbour — or Vienna under siege
    // (vienna_skyline.py), St. Stephen's over the roofs and the Turks' tents before the walls — facing the field. drop:
    // how far below the eye its foot sits (lower for a city seen from a hill)
    skyline(u, v, s = 1.4, city = "hamburg", drop = 13, rise = null) {
      const m = modelCopy(city + "_skyline"); if (!m) return;
      const p = at(u, v), haze = new THREE.Color(0xc0c6cc);
      // (kilometres off, past where the battle's haze lets anything be drawn: hung on the sky like a painted backdrop, so
      //  it is always there over the near roofs — flat and pale with the distance, the near world drawn over it)
      m.scene.scale.setScalar(s); m.scene.rotation.y = Math.atan2(C.x - p.x, C.z - p.z);
      m.scene.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; o.renderOrder = -1;
        o.material = new THREE.MeshBasicMaterial({ vertexColors: !!o.geometry.attributes.color, color: o.geometry.attributes.color ? 0xc4c8cc : o.material.color.clone().lerp(new THREE.Color(0xc0c6cc), 0.55), fog: false, depthWrite: false });
        // (and the air between: everything a little into the haze's own colour, its foot most of all — the city rising
        //  out of the haze over the plain, not an island floating on it)
        o.material.onBeforeCompile = sh => {
          sh.uniforms.hazeC = { value: haze }; sh.uniforms.rise = { value: new THREE.Vector2(...(rise || [-9, -8])) };
          sh.vertexShader = sh.vertexShader.replace("void main() {", "varying float vSkyH; varying vec3 vSkyD;\nvoid main() {\n vSkyH = position.y; vSkyD = (modelMatrix * vec4(position, 1.0)).xyz - cameraPosition;");
          // (rise: how high over the eye's level the haze is still solid, and where it has thinned: the suburbs and trees
          //  out there are lost in it, and the roofs must come up out of it softly, not be cut off along their tops)
          sh.fragmentShader = sh.fragmentShader.replace("void main() {", "uniform vec3 hazeC; uniform vec2 rise; varying float vSkyH; varying vec3 vSkyD;\nvoid main() {")
            .replace("#include <opaque_fragment>", "outgoingLight = mix(outgoingLight, hazeC, max(0.3 + 0.62 * (1.0 - smoothstep(0.0, 11.0, vSkyH)), 1.0 - 0.7 * smoothstep(rise.x, rise.y, vSkyD.y / length(vSkyD.xz))));\n#include <opaque_fragment>");
        };
        o.onBeforeRender = (r, sc) => { if (sc.fog) haze.copy(sc.fog.color); }; } });
      const back = new THREE.Group(); back.add(m.scene);
      back.userData.at = new THREE.Vector3(p.x - C.x, -drop, p.z - C.z);   // (its foot a little below the eye: the ground out there, past the haze, is whatever the far terrain is, and could bury it)
      w.skyBack = back;
    },
    // ships lying in the river below the city, along the stream
    ships(u0, u1, v, n = 4) {
      for (let i = 0; i < n; i++) {
        const m = modelCopy(i % 2 ? "ship_pinnace" : "ship_dutch"); if (!m) continue;
        // (out on the river itself: the deepest spot across it near where it's asked for — never on dry land)
        const uu = u0 + (u1 - u0) * (n > 1 ? i / (n - 1) : 0.5); let p = null, lo = WATER - 1.2;
        for (let dv = -60; dv <= 60; dv += 4) { const q = at(uu, v + dv), h = y(q.x, q.z); if (h < lo && y(q.x + 8, q.z) < WATER - 0.6 && y(q.x - 8, q.z) < WATER - 0.6) { lo = h; p = q; } }
        if (!p) continue;
        m.scene.position.set(p.x, WATER - 0.4, p.z); m.scene.rotation.y = Math.PI / 2 + (hsh(i, 2.1) - 0.5) * 0.5;
        m.scene.traverse(o => { if (o.isMesh) { o.castShadow = false; } });
        g.add(m.scene);
      }
    },
    // a post mill, as Flanders and Brandenburg built them: the whole weatherboarded body (the buck) turned to the wind
    //  on its one great post, the post standing in its crossed sills on four low brick piers; four sails — lattice frames
    //  of bars on their whips, a canvas spread over each — on the windshaft at the front; at the back the ladder up to
    //  the door and the long tail pole the miller hauls round to turn the whole mill
    mill(u, v) {
      const p = at(u, v); const y0 = y(p.x, p.z), x = p.x, z = p.z, by = y0 + 3.4, BW = 3.6, BD = 4.4, BH = 4.6;
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(M_.brick, x + a * 2.3, y0 + 0.25, z + b * 2.3, 0.9, 0.9, 0.9);
      box(M_.dark, x, y0 + 0.75, z, 6.2, 0.35, 0.35, Math.PI / 4); box(M_.dark, x, y0 + 0.75, z, 6.2, 0.35, 0.35, -Math.PI / 4);
      box(M_.dark, x, y0 + 1.9, z, 0.6, 2.6, 0.6);
      for (const a of [0, 1, 2, 3]) { const r = a * Math.PI / 2 + Math.PI / 4, o = box(M_.dark, x + Math.cos(r) * 1.2, y0 + 1.5, z + Math.sin(r) * 1.2, 0.2, 2.4, 0.2); o.rotation.set(Math.sin(r) * 0.6, 0, -Math.cos(r) * 0.6); }
      box(M_.wood, x, by + BH / 2, z, BW, BH, BD);
      for (let k = 0; k < 7; k++) box(M_.dark, x, by + 0.35 + k * 0.66, z, BW + 0.06, 0.05, BD + 0.06);
      roof(M_.wood, x, by + BH, z, BW, 1.7, BD, 0);
      box(M_.door, x + 0.6, by + 1.05, z - BD / 2 - 0.03, 0.9, 1.9, 0.06);
      box(M_.glass, x - 0.9, by + 3.0, z - BD / 2 - 0.03, 0.5, 0.6, 0.06); box(M_.glass, x + BW / 2 + 0.03, by + 3.2, z + 0.8, 0.06, 0.6, 0.5);
      // (the ladder from the ground to the door, and the tail pole beside it)
      const lad = new THREE.Group(); lad.position.set(x + 0.6, y0, z - BD / 2 - 1.6); lad.rotation.x = 0.55; tgt.add(lad);
      for (const s2 of [-0.45, 0.45]) { const o = new THREE.Mesh(new THREE.BoxGeometry(0.12, 4.0, 0.12), M_.dark); o.position.set(s2, 1.8, 0); o.castShadow = true; lad.add(o); }
      for (let k = 0; k < 9; k++) { const o = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.22), M_.wood); o.position.set(0, 0.3 + k * 0.42, 0); lad.add(o); }
      const tp = box(M_.dark, x - 0.8, by - 0.2, z - BD / 2 - 2.6, 0.2, 0.2, 6.0); tp.rotation.x = -0.5;
      // (the sails: on the windshaft at the front, tipped back a little, a slow turn on them in the breeze)
      const sails = new THREE.Group(); sails.position.set(x, by + BH - 0.7, z + BD / 2 + 0.55); sails.rotation.x = -0.08; g.add(sails);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.8, 8), M_.dark); hub.rotation.x = Math.PI / 2; sails.add(hub);
      const rot = new THREE.Group(); rot.rotation.z = hsh(u, v) * 3; sails.add(rot);
      for (let i = 0; i < 4; i++) {
        const arm = new THREE.Group(); arm.rotation.z = i * Math.PI / 2; rot.add(arm);
        const add = (m, sx, sy, sz, px, py, pz) => { const o = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); o.position.set(px, py, pz); o.castShadow = true; arm.add(o); return o; };
        add(M_.dark, 0.24, 7.0, 0.2, 0, 3.5, 0.12);
        for (const sd of [0.25, 1.75]) add(M_.dark, 0.08, 5.4, 0.08, sd, 4.1, 0.22);
        for (let k = 0; k <= 9; k++) add(M_.dark, 1.62, 0.06, 0.06, 1.0, 1.4 + k * 0.6, 0.24);
        const c = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 5.2), M_.sailcloth); c.position.set(1.0, 4.1, 0.3); c.castShadow = true; arm.add(c);
      }
      solid(x, z, 2.4, 2.4, 0, by + BH + 1.7);
    },
  };
  // (no wood growing where a town, a camp or a vineyard stands: the trees there cleared first)
  const CLEAR = { house: 9, church: 16, spire: 30, castle: 34, tent: 6, mill: 14 };
  for (const [k, ...a] of M.things) {
    if (CLEAR[k]) { const p = at(a[0], a[1]); w.clearScenery(p.x, p.z, CLEAR[k] * (k === "castle" ? a[2] || 1 : 1)); }
    else if (k === "convoy") { const d = a[0] || -1; for (let v = -100; v <= 100; v += 8) { const p = at(d * 12, v); w.clearScenery(p.x, p.z, 8); } }
    else if (k === "village") { const d = a[0] || 1; for (let uu = 0; uu <= 140; uu += 12) for (let v = -90; v <= 90; v += 12) { const p = at(d * uu, v); w.clearScenery(p.x, p.z, 9); } }
    else if (k === "town") { const d = a[0] || 1; for (let uu = -70; uu <= 95; uu += 12) for (let v = -80; v <= 80; v += 12) { const p = at(d * uu, v); w.clearScenery(p.x, p.z, 9); } }
    else if (k === "city") for (let v = Math.min(a[1], a[2]); v <= Math.max(a[1], a[2]); v += 30) { const p = at(a[0] - 40, v); w.clearScenery(p.x, p.z, 55); }
    else if (k === "tents" || k === "vines") { const p = at((a[0] + a[1]) / 2, (a[2] + a[3]) / 2); w.clearScenery(p.x, p.z, Math.hypot(a[1] - a[0], a[3] - a[2]) / 2 + 6); }
  }
  for (const [k, ...a] of M.things) if (B[k]) B[k](...a);
  // (the static pieces merged, one mesh to a material: a town is a thousand boxes, roofs and cones, each drawn on its own
  //  — and again for the shadows — and the field's frame rate went with them. Each breakable length of wall merged within
  //  itself, so it still comes down as one; what's knocked off on its own — a merlon — left as it is)
  { const keep = new Set(); for (const b2 of breaks) for (const m of b2.merl || []) keep.add(m);
    const merge = parent => {
      const by = new Map();
      for (const o of parent.children.slice()) if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !keep.has(o) && o.geometry.attributes.normal && !o.children.length) { let l = by.get(o.material); if (!l) by.set(o.material, l = []); l.push(o); }
      for (const [m, list] of by) {
        if (list.length < 2) continue;
        const geos = list.map(o => { o.updateMatrix(); let q = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); for (const k of Object.keys(q.attributes)) if (k !== "position" && k !== "normal" && k !== "uv") q.deleteAttribute(k); if (!q.attributes.uv) q.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(q.attributes.position.count * 2), 2)); return q.applyMatrix4(o.matrix); });
        const mg = mergeGeometries(geos); if (!mg) continue;
        const mm = new THREE.Mesh(mg, m); mm.castShadow = m !== M_.glass && m !== M_.sill && list.some(o => o.castShadow); mm.receiveShadow = true;   // (a window's pane and sill, a few centimetres proud of the wall, cast no shadow: they laid dark diamonds across the brick)
        for (const o of list) { parent.remove(o); o.geometry.dispose(); }
        parent.add(mm);
      }
    };
    merge(g); for (const b2 of [...breaks, ...palisade]) if (b2.grp) merge(b2.grp); }
  w.root.add(g);
  // (a town besieged before the assault: how far its walls are already battered down, 0 to 1 and more)
  const twn = M.things.find(t => t[0] === "town");
  return { g, cols, breaks: [...breaks, ...palisade], palisade, smokes, siege, battered: (twn && twn[5]) || 0 };
}
