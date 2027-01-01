// ===========================================================================
//  FORESTER: RECKONING — Copyright (c) 2026 Roan Fraese / DeadlyDog Productions
// ===========================================================================

// WHAT GROWS LOW ON THE GROUND, beyond the blades of the sward (grass.js): tussocks along a track's edges and out past
// where the blades stop, bilberry and heather in the pinewoods, ferns in the damp, sorrel on the moss, and under it all
// the twigs, cones and old leaves that lie about any wood. Laid round where you look from, and laid again as you go;
// each spot of ground is worked out once and is always the same. A clump is a few cards of leaf (art/tex/plants.jpg).

import { THREE, SNOW, clamp, WORN } from "./core.js";
import { addSway, swayGeo } from "./models.js";
import { PLANTS } from "./trees.js";
import { G } from "./engine.js";
import { translucent, parting } from "./aaa.js";
import { BUILDINGS } from "./town.js";

const TAU = Math.PI * 2, _gc = new THREE.Color();
const hash = (i, j, k) => { const h = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return h - Math.floor(h); };
const vn = (x, z, k) => { const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  return (hash(i, j, k) * (1 - u) + hash(i + 1, j, k) * u) * (1 - v) + (hash(i, j + 1, k) * (1 - u) + hash(i + 1, j + 1, k) * u) * v; };

// ---- the clumps: cards standing out from the middle and leaning away, a unit high and about as wide ----
function clump(sq, { n = 5, w = 1.1, lean = 0.35, out = 0.16, seg = 2, arch = 0, flat = false, k0 = 0.62, seed = 1 } = {}) {
  let sd = seed * 7919; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const P = [], N = [], U = [], C = [], I = [], qx = sq % 4, qy = sq >> 2, uv = (u, v) => U.push((qx + 0.012 + u * 0.976) / 4, (qy + 1 - 0.008 - v * 0.98) / 2);
  const add = (x, y, z, u, v, k, nx, ny, nz) => { P.push(x, y, z); uv(u, v); C.push(k, k, k); const l = Math.hypot(nx, ny, nz); N.push(nx / l, ny / l, nz / l); return P.length / 3 - 1; };
  if (flat) { const a = add(-0.5, 0.012, -0.5, 0, 0, 1, 0, 1, 0), b = add(0.5, 0.012, -0.5, 1, 0, 1, 0, 1, 0), c = add(0.5, 0.012, 0.5, 1, 1, 1, 0, 1, 0), d = add(-0.5, 0.012, 0.5, 0, 1, 1, 0, 1, 0); I.push(a, c, b, a, d, c); }
  else for (let q = 0; q < n; q++) {
    const a = q / n * TAU + (r() - 0.5) * 0.7, dx = Math.cos(a), dz = Math.sin(a), sx = -dz, sz = dx, W = w * (0.85 + r() * 0.3), H = 0.82 + r() * 0.3, fl = r() < 0.5, L = lean * (0.7 + r() * 0.6);
    let row = null, x = dx * out * r(), y = 0, z = dz * out * r(), th = L * 0.5;
    for (let s = 0; s <= seg; s++) {
      const t = s / seg, k = k0 + (1.06 - k0) * t, e = [];
      for (const u of [0, 1]) e.push(add(x + sx * (u - 0.5) * W, y, z + sz * (u - 0.5) * W, fl ? 1 - u : u, t, k, dx * 0.45 + sx * (u - 0.5) * 0.5, 1, dz * 0.45 + sz * (u - 0.5) * 0.5));
      if (row) I.push(row[0], row[1], e[1], row[0], e[1], e[0]); row = e;
      x += dx * Math.sin(th) * H / seg; z += dz * Math.sin(th) * H / seg; y += Math.cos(th) * H / seg; th += (L + arch) / seg;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
}
// each kind: its shape, how many at most, how far out it's laid, its height and girth, whether it bends aside for you
const KINDS = {
  tuss:  { geo: () => clump(0, { n: 5, w: 1.25, lean: 0.34, seed: 3 }), max: 6500, far: 1, h: [0.24, 0.5], w: [0.36, 0.68] },
  seed:  { geo: () => clump(1, { n: 4, w: 0.85, lean: 0.24, seed: 5 }), max: 1600, far: 1, h: [0.42, 0.75], w: [0.5, 0.75] },
  bilb:  { geo: () => clump(2, { n: 6, w: 1.0, lean: 0.55, out: 0.3, seed: 7 }), max: 3200, far: 0.8, h: [0.2, 0.36], w: [0.42, 0.66] },
  fern:  { geo: () => clump(3, { n: 9, w: 0.6, lean: 0.7, out: 0.06, seg: 4, arch: 1.25, seed: 9, k0: 0.5 }), max: 900, far: 1, h: [0.5, 0.85], w: [0.5, 0.85], even: true },
  twig:  { geo: () => clump(4, { flat: true }), max: 1500, far: 0.55, h: [1, 1], w: [0.9, 1.8], lie: true },
  leaf:  { geo: () => clump(5, { flat: true }), max: 1100, far: 0.5, h: [1, 1], w: [0.7, 1.3], lie: true },
  sorr:  { geo: () => clump(6, { n: 4, w: 1.25, lean: 0.5, out: 0.25, seed: 11 }), max: 900, far: 0.5, h: [0.14, 0.24], w: [0.3, 0.45] },
  heath: { geo: () => clump(7, { n: 6, w: 1.05, lean: 0.5, out: 0.25, seed: 13 }), max: 1300, far: 0.85, h: [0.26, 0.42], w: [0.42, 0.62] },
};
// how worn the ground is at a place (0: not at all): the shader's own sum, near enough
export const wornAt = (x, z) => { let k = 0; for (let i = 0; i < WORN.n.value; i++) { const a = WORN.a.value[i], dx = a.z - a.x, dz = a.w - a.y, t = clamp(((x - a.x) * dx + (z - a.y) * dz) / Math.max(dx * dx + dz * dz, 1e-4), 0, 1), s = Math.sin(t * TAU + i * 1.7) * 0.045;
  k = Math.max(k, 1 - clamp((Math.hypot(x - a.x - dx * t + dz * s, z - a.y - dz * t - dx * s) / WORN.r.value[i] - 0.5) / 0.6, 0, 1)); } return k; };
const DRY = new THREE.Color(1.55, 1.25, 0.78);

export class Cover {
  constructor(w) {
    this.w = w; this.cache = new Map(); this.cx = Infinity; this.cz = Infinity; this.t = 0; this.snowAt = -1; this.kinds = {};
    const mat = lie => {
      const m = new THREE.MeshStandardMaterial({ map: PLANTS, vertexColors: true, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.92 });
      if (lie) { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2; }
      // (both faces lit as one: a leaf's back isn't its underside; and no shine on a card seen edge-on)
      m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", THREE.ShaderChunk.normal_fragment_begin.replace("normal *= faceDirection;", "")).replace("#include <aomap_fragment>", "reflectedLight.directSpecular *= 0.2; reflectedLight.indirectSpecular *= 0.15;\n#include <aomap_fragment>"); if (!lie) sh.fragmentShader = sh.fragmentShader.replace("#include <alphatest_fragment>", "{ vec3 fnr = cross(dFdx(vViewPosition), dFdy(vViewPosition)); diffuseColor.a *= smoothstep(0.06, 0.22, abs(dot(fnr, vViewPosition)) / max(length(fnr) * length(vViewPosition), 1e-9)); }\n#include <alphatest_fragment>"); };
      if (!lie) { addSway(m); translucent(m, 0.4, [1.05, 1.15, 0.7]); parting(m); }
      return m;
    };
    const up = mat(false), lie = mat(true);
    for (const k in KINDS) {
      const K = KINDS[k], m = new THREE.InstancedMesh(K.lie ? K.geo() : swayGeo(K.geo(), K.max), K.lie ? lie : up, K.max);
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(K.max * 3), 3);
      m.frustumCulled = false; m.receiveShadow = true; m.castShadow = false; m.count = 0; w.root.add(m); this.kinds[k] = m;
    }
  }
  show(on) { if (this.on === on) return; this.on = on; for (const k in this.kinds) this.kinds[k].visible = on; }
  // what stands on one spot of ground: a kind, its place, size and tint; or nothing
  cell(i, j) {
    const S = this.step, w = this.w, x = (i + hash(i, j, 21)) * S, z = (j + hash(i, j, 22)) * S, p = hash(i, j, 23), p2 = hash(i, j, 24);
    let k = null;
    const A = vn(x * 0.11, z * 0.11, 3), B = vn(x * 0.09 + 40, z * 0.09, 4), C = vn(x * 0.21, z * 0.21 + 9, 5);
    if (w.grassAt) {
      const d = w.grassAt(x, z); if (d <= 0) return null;
      const b = w.land.biomeAt(x, z), f = G.arena ? 0 : w.land.forestAt(x, z), north = b === "taiga" || b === "heath" || b === "temperate" || b === "alpine" || b === "tundra";
      if (f > 0.5) {
        if (north && A > 0.52 && p < 0.72) k = b === "temperate" ? (p2 < 0.14 ? "fern" : p2 < 0.5 ? "tuss" : "sorr") : p2 < 0.85 ? "bilb" : "fern";
        else if (B > 0.56 && p < 0.22 && b !== "desert" && b !== "savanna") k = "fern";
        else if (p < 0.3) k = b === "temperate" || b === "rainforest" ? "leaf" : "twig"; else if (p < 0.55) k = "tuss";
      } else if (b === "heath" && A > 0.45 && p < 0.7) k = "heath";
      else if (p < 0.6 * d + (C > 0.6 ? 0.25 : 0)) k = p2 < (b === "savanna" || b === "grassland" || b === "wetland" ? 0.45 : 0.22) ? "seed" : "tuss";
    } else {
      if (w.brookAt) { const q = w.brookAt(x, z); if (q && q.d < q.w + 0.15) return null; if (q && q.d < q.w + 1.6 && p < 0.7) k = p2 < 0.4 ? "seed" : p2 < 0.7 ? "fern" : "tuss"; }
      const pk = w.pondK ? w.pondK(x, z) : 9; if (pk < 1.05) return null;
      const dr = w.anyRoadDist ? w.anyRoadDist(x, z).d : 99, dc = w.clearing ? Math.hypot(x - w.clearing.x, z - w.clearing.z) - w.clearing.r : 99, open = clamp(Math.max(-dc / 4, (z - 14) / 10), 0, 1);
      if (!k) {
        if (dr < 1.15) { if (dr < 0.2 && p < 0.5) k = "tuss"; }                                    // (up the middle of the track, between the ruts)
        else if (dr < 3.1) { if (p < 0.95 * (0.35 + C)) k = p2 < 0.1 ? "seed" : p2 > 0.86 && dr > 2 ? "fern" : p2 > 0.72 && dr > 1.7 ? "sorr" : "tuss"; else if (p2 < 0.3) k = "twig"; }
        else if (open > 0.5) { if (p < 0.16 + (C > 0.6 ? 0.35 : 0)) k = p2 < 0.35 ? "seed" : p2 < 0.45 ? "sorr" : "tuss"; }
        else if (A > 0.5 && p < 0.8) k = B > 0.66 ? "heath" : "bilb";
        else if (B > 0.6 && p < 0.3) k = "fern";
        else if (B < 0.34 && p < 0.55) k = p2 < 0.65 ? "tuss" : "sorr";
        else if (p < 0.36) k = C > 0.55 ? "leaf" : "twig"; else if (p < 0.62) k = p2 < 0.6 ? "tuss" : p2 < 0.75 ? "bilb" : p2 < 0.9 ? "sorr" : "fern";
      }
      if (!k) return null;
      const edge = dr < 2.9;
      const q = this.make(k, x, z, i, j); if (dr < 0.3) { q.h *= 0.42; q.g *= 0.6; } else if (edge && !KINDS[k].lie) { q.h *= dr < 1.6 ? 0.6 : 0.85; }
      return q;
    }
    return k ? this.make(k, x, z, i, j) : null;
  }
  make(k, x, z, i, j) {
    const K = KINDS[k], a = hash(i, j, 25), b = hash(i, j, 26), g = K.w[0] + (K.w[1] - K.w[0]) * a, v = 0.74 + hash(i, j, 27) * 0.42, warm = hash(i, j, 28);
    const e = 0.5, y = this.w.heightAt(x, z), sx = K.lie ? (this.w.heightAt(x + e, z) - this.w.heightAt(x - e, z)) / (2 * e) : 0, sz = K.lie ? (this.w.heightAt(x, z + e) - this.w.heightAt(x, z - e)) / (2 * e) : 0;
    // (grass and seed-heads take after the ground they stand in: gone to straw on the steppe, green on a bank)
    let tr = 1, tg = 1, tb = 1; if ((k === "tuss" || k === "seed") && this.w.groundColour) { const c = this.w.groundColour(x, z, _gc), d = clamp((c.r / Math.max(c.g, 1e-3) - 0.95) / 0.3, 0, 1) * (this.w.grassAt ? 1 : 0.35); tr = 1 + d * 0.95; tg = 1 + d * 0.5; tb = 1 - d * 0.1; }
    if (k === "fern") { tr *= 1.25; tg *= 1.2; tb *= 1.1; }
    return { k, x, y, z, sx, sz, ry: b * TAU, g, h: K.even ? g : K.h[0] + (K.h[1] - K.h[0]) * b, c: [v * (0.92 + warm * 0.2) * tr, v * tg, v * (0.98 - warm * 0.16) * tb], ph: (x * 0.9 + z * 0.7) % TAU };
  }
  update(dt, cam) {
    const snow = SNOW.value, q = G.settings && G.settings.quality, show = snow < 0.5 && !(this.w.cave && this.w.cave.inside);
    this.show(show); if (!show) return;
    const R = q === "ultra" ? 62 : q === "performance" ? 20 : q === "balanced" ? 32 : 46, step = q === "performance" ? 1.1 : 0.72;
    if (R !== this.R || step !== this.step) { if (step !== this.step) this.cache.clear(); this.R = R; this.step = step; this.cx = Infinity; this.offs = null; }
    this.t += dt;
    // (laid a little ahead of where you look, so more of it's in front of you than behind)
    const x = cam.x, z = cam.z;
    if (Math.hypot(x - this.cx, z - this.cz) > 4 || this.t > 8 || Math.abs(snow - this.snowAt) > 0.1 || (this.pending && (this.warm = (this.warm | 0) + 1) % 8 === 0)) this.lay(x, z, snow);
    else if (this.pending) this.work(performance.now() + (window.__manual ? 1e4 : 3));
  }
  work(until) {
    const ci = Math.round(this.cx / this.step), cj = Math.round(this.cz / this.step), C = this.cache;
    for (let n = this.at | 0; n < this.offs.length; n++) { const i = ci + this.offs[n][0], j = cj + this.offs[n][1], key = i * 100003 + j; if (C.has(key)) continue; if (performance.now() > until) { this.at = n; return; } C.set(key, this.cell(i, j)); }
    this.at = this.offs.length;
  }
  // the ways people walk here: round the fire, and from it to each door and the work-places
  wear() {
    const w = this.w; if (w.grassAt || !w.wornWays) return; const L = w.wornWays().slice(0, 16);
    L.forEach((q, i) => { WORN.a.value[i].set(q[0], q[1], q[2], q[3]); WORN.r.value[i] = q[4]; }); WORN.n.value = L.length;
  }
  lay(cx, cz, snow) {
    this.wear();
    const S = this.step, R = this.R, w = this.w, C = this.cache;
    if (C.size > 120000) C.clear();
    this.cx = cx; this.cz = cz; this.snowAt = snow; this.t = 0; this.at = 0;
    if (!this.offs) { const n = Math.ceil(R / S), L = []; for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) { const d = Math.hypot(a, b); if (d * S <= R) L.push([a, b, d]); } this.offs = L.sort((p, q) => p[2] - q[2]); }
    this.work(performance.now() + (window.__manual ? 1e4 : 4)); this.pending = this.at < this.offs.length;
    const rects = [], town = G.town;
    if (town && town.S && !w.grassAt) for (const b of town.S.buildings) { const d = BUILDINGS[b.type]; if (!d || Math.hypot(b.x - cx, b.z - cz) > R + 14) continue; const bw = (d.w || 4) * (b.type === "woodshed" ? b.bays || 1 : 1); rects.push([b.x, b.z, Math.cos(b.ry || 0), Math.sin(b.ry || 0), bw / 2 + (d.path ? 0.1 : 0.4), (d.d || 4) / 2 + (d.path ? 0.1 : 0.4)]); }
    if (w.coverRects) rects.push(...w.coverRects()); if (w.grassRects) rects.push(...w.grassRects(cx, cz, R + 14));
    const spots = w.coverSpots ? w.coverSpots() : [], paved = town && town.streetLvl >= 3 && w.clearing ? w.clearing.r - 2 : 0;
    const yd = town ? ((town.day % 8) + 8) % 8 : 2, autumn = [0, 0, 0.06, 0.2, 0.42, 0.6, 0.65, 0.65][yd];
    const ci = Math.round(cx / S), cj = Math.round(cz / S), N = {}, d = new THREE.Object3D(), c = new THREE.Color(), nrm = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), turn = new THREE.Quaternion();
    for (const k in KINDS) N[k] = 0;
    spot: for (const [di, dj] of this.offs) {
      const q = C.get((ci + di) * 100003 + cj + dj); if (!q) continue;
      const K = KINDS[q.k], n = N[q.k]; if (n >= K.max) continue;
      const dd = Math.hypot(q.x - cx, q.z - cz), lim = R * K.far; if (dd > lim) continue;
      if (paved && Math.hypot(q.x - w.clearing.x, q.z - w.clearing.z) < paved) continue;
      if (WORN.n.value && wornAt(q.x, q.z) > 0.35) continue;
      for (const s of spots) if ((q.x - s[0]) ** 2 + (q.z - s[1]) ** 2 < s[2] * s[2]) continue spot;
      for (const [bx, bz, co, si, hw, hd] of rects) { const lx = (q.x - bx) * co - (q.z - bz) * si, lz = (q.x - bx) * si + (q.z - bz) * co; if (Math.abs(lx) < hw && Math.abs(lz) < hd) continue spot; }
      const f = clamp((lim - dd) / (lim * 0.2), 0, 1) * (1 - snow), m = this.kinds[q.k];
      if (K.lie) { d.scale.set(q.g, 1, q.g); nrm.set(-q.sx, 1, -q.sz).normalize(); d.quaternion.setFromAxisAngle(Y, q.ry).premultiply(turn.setFromUnitVectors(Y, nrm)); d.position.set(q.x, q.y + 0.012 - (1 - f) * 0.05, q.z); }
      else { d.scale.set(q.g * (0.5 + 0.5 * f), Math.max(0.001, q.h * f), q.g * (0.5 + 0.5 * f)); d.rotation.set(0, q.ry, 0); d.position.set(q.x, q.y - 0.03, q.z); m.geometry.attributes.aSway.array.set([q.y, Math.max(0.6, q.h), q.ph], n * 3); }
      d.updateMatrix(); m.setMatrixAt(n, d.matrix);
      c.setRGB(q.c[0], q.c[1], q.c[2]); if (autumn && !K.lie) { const a = autumn * (0.5 + q.c[1] * 0.6); c.r *= 1 + (DRY.r - 1) * a; c.g *= 1 + (DRY.g - 1) * a; c.b *= 1 + (DRY.b - 1) * a; }
      c.toArray(m.instanceColor.array, n * 3); N[q.k] = n + 1;
    }
    for (const k in KINDS) { const m = this.kinds[k]; m.count = N[k]; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; if (m.geometry.attributes.aSway) m.geometry.attributes.aSway.needsUpdate = true; }
  }
}
