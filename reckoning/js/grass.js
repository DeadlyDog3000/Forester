// ===========================================================================
//  FORESTER: RECKONING — Copyright (c) 2026 Roan Fraese / DeadlyDog Productions
// ===========================================================================

// Grass: tufts of it round about you, thick in the clearing and in the old dry
// drifts under the trees, thin on the moss, none on a path or the road, under a
// house, in a field of rye or round the fire where everyone walks. It stirs in
// the wind with the trees, and lies under the snow in winter. Only the ground
// near you has it; as you walk, it is laid again round where you are.

import { THREE, SNOW, clamp, camera, WORN } from "./core.js";
import { addSway, swayGeo } from "./models.js";
import { G } from "./engine.js";
import { CLEARING, CABIN, FIRE, STACK, BLOCK, pondK } from "./woods.js";
import { BUILDINGS } from "./town.js";
import { translucent, parting, PUSH } from "./aaa.js";
import { Cover, wornAt } from "./cover.js";

let R = 26, STEP = 0.38, MAX = 16000;
// (on Ultra a thicker sward, further out: a tuft every 30 cm rather than 38, and out to 32 m — set as a world is built)
function density() { const u = G.settings && G.settings.quality === "ultra"; R = u ? 32 : 26; STEP = u ? 0.3 : 0.38; MAX = u ? 34000 : 16000; }
// a tuft: a dozen narrow blades from one root, each its own height and lean, curving over as it rises, dark at the foot
// and paler toward the tip — a few of them gone dry and straw-coloured, as a real sward always has. One face each,
// drawn from both sides (the material's), so a tuft costs no more than the old seven broad ones did
function tuftGeo() {
  const pos = [], col = [], idx = [];
  let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const N = 12;
  for (let b = 0; b < N; b++) {
    const a = b / N * Math.PI * 2 + rnd() * 0.9, lean = 0.08 + rnd() * 0.3, h = 0.5 + rnd() * 0.7, w = 0.016 + rnd() * 0.012;
    const dx = Math.cos(a), dz = Math.sin(a), px = -dz * w, pz = dx * w, tw = (rnd() - 0.5) * 0.8;
    // (rooted across a hand's breadth or more, not all from one point: next to the next tuft's, they make one sward)
    const ra = rnd() * 6.283, rr = Math.sqrt(rnd()) * 0.34, ox = Math.cos(ra) * rr, oz = Math.sin(ra) * rr;
    const dry = rnd() < 0.16, shade = 0.9 + rnd() * 0.2;
    const tint = dry ? [1.35, 1.15, 0.62] : [1, 1, 1];
    const i0 = pos.length / 3;
    // (four rings up it — the foot, two between, a point — bending over more the higher it goes, and twisting a little)
    for (const [t, wk] of [[0, 1], [0.38, 0.85], [0.72, 0.55]]) {
      const bend = lean * t * t * (1 + lean), tx = Math.cos(tw * t) * px - Math.sin(tw * t) * dx * w * 0.3, tz = Math.cos(tw * t) * pz - Math.sin(tw * t) * dz * w * 0.3;
      const y = h * t * (1 - lean * t * 0.35);
      pos.push(ox + dx * bend - tx * wk, y, oz + dz * bend - tz * wk, ox + dx * bend + tx * wk, y, oz + dz * bend + tz * wk);
      const k = (0.42 + t * 0.68) * shade;
      for (let q = 0; q < 2; q++) col.push(k * tint[0], k * tint[1], k * tint[2]);
    }
    { const bend = lean * (1 + lean); pos.push(ox + dx * bend, h * (1 - lean * 0.35), oz + dz * bend); const k = 1.24 * shade; col.push(k * tint[0], k * tint[1], k * tint[2]); }
    idx.push(i0, i0 + 1, i0 + 3, i0, i0 + 3, i0 + 2, i0 + 2, i0 + 3, i0 + 5, i0 + 2, i0 + 5, i0 + 4, i0 + 4, i0 + 5, i0 + 6);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  // (lit as if from above, like the ground it stands on, not edge-on to the sun)
  const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  return g;
}
// (the grass of brown ground, litter and dry drifts: a dull olive, not the litter's own brown)
const OLIVE = new THREE.Color(0x6a7038);
const hash = (i, j, k) => { const h = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return h - Math.floor(h); };

export class Grass {
  constructor(w) {
    this.w = w; density();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });
    // (both faces lit as the top one: a blade's back isn't its underside, and flipped it came out black)
    mat.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", THREE.ShaderChunk.normal_fragment_begin.replace("normal *= faceDirection;", "")); };
    addSway(mat); translucent(mat, 0.75, [1.05, 1.2, 0.7]); parting(mat);
    this.mesh = new THREE.InstancedMesh(swayGeo(tuftGeo(), MAX), mat, MAX);
    this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.castShadow = false;
    this.mesh.count = 0;
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
    w.root.add(this.mesh);
    // wildflowers among it, spring and summer: a thin stem and a little head of colour
    const fg = (() => {
      const P = [], C = [], I = [];
      const stem = [0.2, 0.32, 0.12], i0 = 0;
      P.push(-0.006, 0, 0, 0.006, 0, 0, 0, 1, 0); C.push(...stem, ...stem, ...stem); I.push(0, 1, 2, 0, 2, 1);
      // (the head: a small flat star of petals, white by default — the instance colour tints it)
      const n = 5, c0 = P.length / 3; P.push(0, 1.02, 0); C.push(0.95, 0.85, 0.3);
      for (let k = 0; k < n * 2; k++) { const a = k / (n * 2) * Math.PI * 2, r = k % 2 ? 0.05 : 0.11; P.push(Math.cos(a) * r, 1.0 + (k % 2 ? 0.01 : -0.01), Math.sin(a) * r); C.push(1, 1, 1); }
      for (let k = 0; k < n * 2; k++) { const a = c0 + 1 + k, b2 = c0 + 1 + (k + 1) % (n * 2); I.push(c0, a, b2, c0, b2, a); }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals();
      const nn = g.attributes.normal; for (let k = 0; k < nn.count; k++) nn.setXYZ(k, 0, 1, 0);
      return g;
    })();
    const fmat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }); addSway(fmat);
    this.flowers = new THREE.InstancedMesh(swayGeo(fg, 1500), fmat, 1500);
    this.flowers.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(1500 * 3), 3);
    this.flowers.frustumCulled = false; this.flowers.count = 0; this.flowers.castShadow = false; this.flowers.receiveShadow = true;
    w.root.add(this.flowers);
    this.cx = Infinity; this.cz = Infinity; this.t = 0; this.snowAt = -1;
    // (what grows among and beyond the blades: tussocks, bilberry, ferns, twigs — cover.js)
    if (!w.grassAt) { w.clearing = CLEARING; w.pondK = pondK; w.coverSpots = () => [[FIRE.x, FIRE.z, 3.4], [STACK.x, STACK.z, 2.2], [BLOCK.x, BLOCK.z, 1.6]]; w.coverRects = () => w.cabinUp || w.cabin ? [[CABIN.x, CABIN.z, Math.cos(CABIN.ry), Math.sin(CABIN.ry), 3.3, 3.9]] : []; }
    if (!w.grassAt) w.wornWays = () => {
      const L = [[FIRE.x, FIRE.z, FIRE.x + 0.1, FIRE.z, 3.6]], to = (x, z, r) => L.push([FIRE.x, FIRE.z, x, z, r]), T = G.town && G.town.S;
      if (w.cabinUp || w.cabin) to(CABIN.x + Math.sin(CABIN.ry) * 4, CABIN.z + Math.cos(CABIN.ry) * 4, 0.95);
      to(STACK.x, STACK.z, 0.7); to(BLOCK.x, BLOCK.z, 0.9);
      if (T && !(G.town.streetLvl >= 3)) for (const b of T.buildings) { const d = BUILDINGS[b.type]; if (!d || d.path || b.done === false || L.length >= 16) continue; to(b.x + Math.sin(b.ry || 0) * ((d.d || 4) / 2 + 0.4), b.z + Math.cos(b.ry || 0) * ((d.d || 4) / 2 + 0.4), 0.8); }
      return L;
    };
    this.cover = new Cover(w);
  }
  hide() { this.mesh.visible = this.flowers.visible = false; this.cover.show(false); }
  update(dt) {
    const me = G.player && G.player.pos; if (!me) return;
    // (round you, or round where the picture's taken from when that's somewhere else)
    const cam = camera.position, p = cam && Math.hypot(cam.x - me.x, cam.z - me.z) > 14 ? cam : me;
    this.cover.update(dt, cam || me);
    const snow = SNOW.value;
    // (under the snow there is none to see; and none down in the cave)
    this.mesh.visible = snow < 0.55 && !(this.w.cave && this.w.cave.inside);
    // (no wildflowers: the grass is grass)
    this.flowers.visible = false;
    if (!this.mesh.visible) return;
    // (who the grass gives way to: you, then whoever is nearest you, out to 20 m)
    { const P = PUSH.value; P[0].set(me.x, me.z, 0.6, G.player.mounted || G.player.inBoat ? 0 : 1);
      const near = []; for (const a of this.w.actors || []) { const q = a && a.pos; if (!q || a === G.player) continue; const d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2; if (d < 400) near.push([d, q]); }
      near.sort((x, y) => x[0] - y[0]);
      for (let i = 1; i < 4; i++) { const n = near[i - 1]; if (n) P[i].set(n[1].x, n[1].z, 0.55, 1); else P[i].w = 0; } }
    this.t += dt;
    // laid again when you've walked a few metres, and now and then anyway (a house may have gone up)
    if (Math.hypot(p.x - this.cx, p.z - this.cz) > 3 || this.t > 6 || Math.abs(snow - this.snowAt) > 0.1) this.rebuild(p.x, p.z, snow);
    //  (while some of what's round you is still to be worked out — see rebuild — a few milliseconds more of it each frame,
    //  and laid again every so often as it comes, and once it's all done)
    else if (this.pending) {
      const ci = Math.round(this.cx / STEP), cj = Math.round(this.cz / STEP), until = performance.now() + (window.__manual ? 1e4 : 5), cache = this.cache;
      let left = false;
      for (const [di, dj] of Grass.OFFS) { const i = ci + di, j = cj + dj; if (cache.get(i * 100003 + j) !== undefined) continue; if (performance.now() > until) { left = true; break; } this.cell(i, j); }
      this.warmN = (this.warmN | 0) + 1;
      if (!left || this.warmN % 10 === 0) { const t = this.t; this.rebuild(this.cx, this.cz, this.snowAt); this.t = t; }
    }
  }
  // what never changes about a spot of ground: whether grass grows there at all, where in the cell, how tall, its colour
  // (worked out once, the first time you come near, and kept)
  cell(i, j) {
    const k = i * 100003 + j, cache = this.cache || (this.cache = new Map());
    let q = cache.get(k);
    if (q !== undefined) return q;
    if (cache.size > 250000) cache.clear();
    q = null;
    const w = this.w, x = (i + hash(i, j, 1)) * STEP, z = (j + hash(i, j, 2)) * STEP;
    // (a map of its own that says where its grass grows: a multiplayer map)
    if (w.grassAt) {
      const dens = w.grassAt(x, z);
      if (dens > 0 && hash(i, j, 3) <= dens * 1.4) {
        const c = new THREE.Color(); w.groundColour(x, z, c);
        c.multiplyScalar(1.05 + hash(i, j, 7) * 0.2);
        if (c.r > c.g * 0.95) c.lerp(OLIVE, 0.62);
        q = { x, z, y: w.heightAt(x, z), sc: 0.22 + hash(i, j, 4) * 0.2, sy: 0.8 + hash(i, j, 6) * 0.6, ry: hash(i, j, 5) * 6.283, ph: (x * 0.9 + z * 0.7) % 6.283, c, open: dens > 0.55 };
      }
      cache.set(k, q);
      return q;
    }
    // how thick it grows here: the clearing's sward, the dry drifts, a little on the moss
    const dc = Math.hypot(x - CLEARING.x, z - CLEARING.z);
    let dens = clamp((CLEARING.r + 6 - dc) / 8, 0, 1) * 0.95;
    if (dens < 0.3) dens = Math.max(dens, (Math.sin(x * 0.31 + z * 0.17) * Math.sin(x * 0.13 - z * 0.29) + 0.2) * 0.5);
    // (none in the pond; thick and lush on its banks)
    const pk = pondK(x, z);
    if (pk < 1.04) dens = 0; else if (pk < 1.9) dens = Math.max(dens, 0.85);
    // (none in the brook either, and its banks are lush)
    // (and the fields back toward the city, south of the woods: open meadow, thick with it)
    const field = clamp((z - 14) / 12, 0, 1);
    if (field > 0) dens = Math.max(dens, field * (0.7 + Math.sin(x * 0.11 + z * 0.07) * 0.2));
    const bq = w.brookAt && w.brookAt(x, z);
    if (bq && bq.d < bq.w + 0.1) dens = 0; else if (bq && bq.d < bq.w + 2.2) dens = Math.max(dens, 0.8);
    if (hash(i, j, 3) <= dens * 1.4) {
      // (the road's distance, from a coarser grid of its own: it is the slow part)
      const rk = Math.floor(x) * 100003 + Math.floor(z), rc = this.roadC || (this.roadC = new Map());
      let dr = rc.get(rk); if (dr === undefined) { dr = w.anyRoadDist ? w.anyRoadDist(Math.floor(x) + 0.5, Math.floor(z) + 0.5).d : 99; rc.set(rk, dr); }
      if (dr > 1.9 && hash(i, j, 3) <= dens * (dr < 3.4 ? 0.5 : dr < 6 ? 1.4 : 1)) {
        const c = new THREE.Color();
        w.groundColour ? w.groundColour(x, z, c) : c.set(0x6c7f38);
        c.multiplyScalar(1.05 + hash(i, j, 7) * 0.2);
        if (c.r > c.g * 0.95) c.lerp(OLIVE, 0.62);
        q = { x, z, y: w.heightAt(x, z), sc: 0.22 + hash(i, j, 4) * 0.2, sy: 0.8 + hash(i, j, 6) * 0.6, ry: hash(i, j, 5) * 6.283, ph: (x * 0.9 + z * 0.7) % 6.283, c, open: dc < CLEARING.r + 4 || field > 0.5 || (pk > 1.1 && pk < 1.9) || !!(bq && bq.d > bq.w + 0.4 && bq.d < bq.w + 2.2) };
      }
    }
    cache.set(k, q);
    return q;
  }
  rebuild(cx, cz, snow) {
    this.t = 0; this.cx = cx; this.cz = cz; this.snowAt = snow;
    const w = this.w, town = G.town, m = this.mesh, sway = m.geometry.attributes.aSway.array, cols = m.instanceColor.array;
    // what stands on the ground near here, as turned rectangles: [x, z, cos, sin, half width, half depth]
    const rects = [];
    if (town && town.S) for (const b of town.S.buildings) {
      const def = BUILDINGS[b.type]; if (!def || Math.hypot(b.x - cx, b.z - cz) > R + 14) continue;
      const bw = (def.w || 4) * (b.type === "woodshed" ? b.bays || 1 : 1);
      rects.push([b.x, b.z, Math.cos(b.ry || 0), Math.sin(b.ry || 0), bw / 2 + (def.path ? 0.1 : 0.35), (def.d || 4) / 2 + (def.path ? 0.1 : 0.35)]);
    }
    if (w.cabinUp || w.cabin) rects.push([CABIN.x, CABIN.z, Math.cos(CABIN.ry), Math.sin(CABIN.ry), 3.3, 3.9]);
    if (w.grassRects) rects.push(...w.grassRects(cx, cz, R + 14));
    const spots = w.grassAt ? [] : [[FIRE.x, FIRE.z, 3.4], [STACK.x, STACK.z, 2.2], [BLOCK.x, BLOCK.z, 1.6]];
    const paved = town && town.streetLvl >= 3 ? CLEARING.r - 2 : 0;
    const c = new THREE.Color(), d = new THREE.Object3D(), dry = new THREE.Color(0xb0a160);
    let n = 0;
    const i0 = Math.floor((cx - R) / STEP), i1 = Math.ceil((cx + R) / STEP), j0 = Math.floor((cz - R) / STEP), j1 = Math.ceil((cz + R) / STEP);
    // (nearest first, and no more of the ground new to it worked out than a few milliseconds' worth a frame: arriving
    //  somewhere fresh — a chapter's start — it was all of eighteen thousand spots at once, a third of a second's halt.
    //  The rest grows in over the next frames, out from your feet)
    const OFFS = (Grass.OFFS && Grass.OFFS.step === STEP) ? Grass.OFFS : (Grass.OFFS = Object.assign((() => { const n2 = Math.ceil(R / STEP) + 1, L = []; for (let a = -n2; a <= n2; a++) for (let b = -n2; b <= n2; b++) if (Math.hypot(a, b) * STEP <= R + STEP * 1.5) L.push([a, b, Math.hypot(a, b)]); return L.sort((p, q) => p[2] - q[2]); })(), { step: STEP }));
    const ci = Math.round(cx / STEP), cj = Math.round(cz / STEP), cache = this.cache || (this.cache = new Map()), until = performance.now() + (window.__manual ? 1e4 : 5);
    this.pending = false;
    // (the year in the sward: fresh and bright in spring, going over in late summer, straw-coloured through autumn)
    const yd = town ? ((town.day % 8) + 8) % 8 : 2, autumn = [0, 0, 0.06, 0.2, 0.42, 0.6, 0.65, 0.65][yd], fresh = yd < 2 ? 0.14 : 0;
    const spring = new THREE.Color(0x7c9a4c);
    for (const [di, dj] of OFFS) {
      if (n >= MAX) break;
      const i = ci + di, j = cj + dj;
      let q = cache.get(i * 100003 + j);
      if (q === undefined) { if (performance.now() > until) { this.pending = true; continue; } q = this.cell(i, j); }
      if (!q) continue;
      const x = q.x, z = q.z, dd = Math.hypot(x - cx, z - cz); if (dd > R) continue;
      if (paved && Math.hypot(x - FIRE.x, z - FIRE.z) < paved) continue;
      let hit = false;
      for (const [sx, sz, sr] of spots) if ((x - sx) ** 2 + (z - sz) ** 2 < sr * sr) { hit = true; break; }
      if (!hit) for (const [bx, bz, co, si, hw, hd] of rects) {
        const lx = (x - bx) * co - (z - bz) * si, lz = (x - bx) * si + (z - bz) * co;
        if (Math.abs(lx) < hw && Math.abs(lz) < hd) { hit = true; break; }
      }
      if (hit || (WORN.n.value && wornAt(x, z) > 0.45 + hash(i, j, 9) * 0.4)) continue;
      // (thinning out to nothing at the edge of what's laid, so there's no line where it stops)
      const edge = clamp((R - dd) / 6, 0, 1), sc = q.sc * (0.4 + edge * 0.6) * (1 - snow);
      d.position.set(x, q.y - 0.02, z); d.rotation.set(0, q.ry, 0); d.scale.set(sc * 1.4, sc * q.sy, sc * 1.4);
      d.updateMatrix(); m.setMatrixAt(n, d.matrix);
      sway[n * 3] = q.y; sway[n * 3 + 1] = Math.max(0.6, d.scale.y); sway[n * 3 + 2] = q.ph;
      // the ground's own green, a shade brighter, and straw-coloured in the dry drifts and late in the year
      c.copy(q.c); if (autumn) c.lerp(dry, autumn * (0.7 + Math.abs((q.ph * 7.3) % 1) * 0.6)); if (fresh) c.lerp(spring, fresh);
      cols[n * 3] = c.r; cols[n * 3 + 1] = c.g; cols[n * 3 + 2] = c.b;
      n++;
    }
    m.count = n;
    m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; m.geometry.attributes.aSway.needsUpdate = true;
    // ---- the flowers: in the open sward only, spring and summer; each its own colour, a few kinds in drifts ----
    const F = this.flowers, season = town ? town.season : w.season, fsw = F.geometry.attributes.aSway.array, fc = F.instanceColor.array;
    let nf = 0;
    if (season === "spring" || season === "summer") {
      const COLS = season === "spring" ? [[0.98, 0.98, 0.94], [0.95, 0.85, 0.2], [0.6, 0.5, 0.85]] : [[0.98, 0.98, 0.94], [0.95, 0.75, 0.15], [0.75, 0.25, 0.55], [0.35, 0.45, 0.85]];
      for (let i = i0; i <= i1 && nf < 1500; i++) for (let j = j0; j <= j1 && nf < 1500; j++) {
        const q = cache.get(i * 100003 + j); if (!q || !q.open) continue;
        if (hash(i, j, 11) > 0.13) continue;
        const x = q.x + 0.12, z = q.z - 0.1, dd = Math.hypot(x - cx, z - cz); if (dd > R - 2) continue;
        if (paved && Math.hypot(x - FIRE.x, z - FIRE.z) < paved) continue;
        let hit = false;
        for (const [sx, sz, sr] of spots) if ((x - sx) ** 2 + (z - sz) ** 2 < sr * sr) { hit = true; break; }
        if (!hit) for (const [bx, bz, co, si, hw, hd] of rects) { const lx = (x - bx) * co - (z - bz) * si, lz = (x - bx) * si + (z - bz) * co; if (Math.abs(lx) < hw && Math.abs(lz) < hd) { hit = true; break; } }
        if (hit) continue;
        const sc = (0.42 + hash(i, j, 12) * 0.25) * (1 - snow);
        d.position.set(x, q.y - 0.02, z); d.rotation.set((hash(i, j, 13) - 0.5) * 0.3, hash(i, j, 14) * 6.28, 0); d.scale.set(sc * 1.25, sc * (1.0 + hash(i, j, 15) * 0.5), sc * 1.25); d.updateMatrix();
        F.setMatrixAt(nf, d.matrix);
        // (in drifts: the kind changes slowly across the ground)
        const kc = COLS[Math.floor((Math.sin(x * 0.11) * Math.cos(z * 0.13) * 0.5 + 0.5) * COLS.length * 0.999)];
        fc[nf * 3] = kc[0]; fc[nf * 3 + 1] = kc[1]; fc[nf * 3 + 2] = kc[2];
        fsw[nf * 3] = q.y; fsw[nf * 3 + 1] = 0.6; fsw[nf * 3 + 2] = q.ph;
        nf++;
      }
    }
    F.count = nf; F.instanceMatrix.needsUpdate = true; F.instanceColor.needsUpdate = true; F.geometry.attributes.aSway.needsUpdate = true;
  }
}
