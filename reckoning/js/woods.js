// ===========================================================================
//  FORESTER: RECKONING — Copyright (c) 2026 Roan Fraese / DeadlyDog Productions
// ===========================================================================

// The old woods, far from Hamburg: a road that goes on long enough to leave
// the bells behind, and at the end of it a clearing with a burned cabin.

import { THREE, rockGeo, mergeGeos, Builder, Collision, MAT, mat, rng, prismGeo, makeFlame, TAU, clamp, addDetail, SNOW, ROOFED, ROOFSIZE, ownGrainAll, fadeLimbs, skyLit, camera } from "./core.js";
import { addBillet, BILLET_MAT } from "./firewood.js";
import { WorldBase, G } from "./engine.js";
import { BOUGHS, bushGeo } from "./trees.js";
import { P, forestInstances, makeSpruce, TREE, FOL, modelCopy, ensureModel, SWAY, swayGeo, addSway, realPart, realMany, makeLogs, brackenPart } from "./models.js";
import { grassTexture } from "./hamburg.js";
import { INK, TREEC, TOWN, tree, road, label, seen, oreIcon, caveIcon, relief } from "./map.js";
import { buildHearth, WINDOW } from "./logcabin.js";
import { FURNITURE, DEFAULT_HOME, DEFAULT_CHEST, ROOM, furnishClear, fitsRoom } from "./furnish.js";
// the house your cabin becomes: its windows (wall, where along it, the height of the middle — as home.py builds them),
// the stair in the corner by the door, and the height of the loft floor above the room
const HOME_WINDOWS = [["front", -1.875, 1.65], ["back", 0.625, 1.65], ["left", 1.2, 1.65], ["right", -1.2, 1.65], ["right", 0.0, 1.65],
  ["front", -0.625, 4.45], ["front", 0.625, 4.45], ["back", 0.625, 4.45], ["back", 1.875, 4.45], ["left", -1.2, 4.45], ["left", 1.2, 4.45], ["right", -1.2, 4.45], ["right", 0.0, 4.45]];
// (the stair runs along the right-hand wall, its foot toward the middle of the room, climbing toward the front)
const HOME_STAIR = { x0: 1.5, x1: 2.25, z0: 0.3, z1: 1.9 }, HOME_LOFT = 2.8;
import { ROCKS } from "./body.js";
import { AUDIO } from "./audio.js";
import { UI } from "./ui.js";

// the road out of the city winds: round hills, round bogs, round other people's land
const ROAD_PTS = [[0, 30], [0, 10], [9, -16], [24, -38], [18, -62], [-4, -78], [-24, -98], [-30, -124], [-14, -146], [10, -154], [28, -172],
  [24, -198], [4, -212], [-14, -230], [-12, -252], [4, -266], [20, -276], [30, -290]];
// where other tracks leave it: t is how far along the road, side is -1 left / 1 right (flipped if it would cross back)
export const FORKS = [
  { t: 0.07, side: 1, sign: ["Lübeck", "Altona"] },
  { t: 0.17, side: -1, sign: ["Lübeck", "Wandsbek"] },
  { t: 0.29, side: 1, sign: ["Lübeck", "Bergedorf"] },
  { t: 0.42, side: -1 },
  { t: 0.61, side: 1 },
  { t: 0.72, side: -1 },
  { t: 0.83, side: 1 },
];
export const CLEARING = { x: 34, z: -318, r: 23 };
export const CABIN = { x: 36, z: -325, ry: 0.35 };
// the deer ride: beech and spruce east of the clearing, where the roe graze and the hares sit out
export const HUNT = { x: 74, z: -332, r: 34 };
// how far into the forest round the clearing you may walk, once you live there
export const ROAM = 100;
// each ring of forest cleared as the settlement grows is this deep
export const RING = 14;
// a pond in a hollow at the edge of the deer ride, where the roe come down to drink
export const POND = { x: 115, z: -330, r: 10 };
// its shore, an irregular round: how far out it lies at a bearing a
export const pondR = a => POND.r * (1 + 0.16 * Math.sin(3 * a + 1) + 0.09 * Math.sin(5 * a + 2) + 0.05 * Math.sin(8 * a));
// how far into the pond a point is: under 1 is water, 1 the water's edge
export const pondK = (x, z) => { const dx = x - POND.x, dz = z - POND.z; return Math.hypot(dx, dz) / pondR(Math.atan2(dz, dx)); };
const MAP_K = 5;
// smooth value noise, 0..1: a lattice of fixed random heights, eased between
function hash2(i, j) { let h = (i * 374761393 + j * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
function vnoise(x, z) {
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash2(i, j), b = hash2(i + 1, j), c = hash2(i, j + 1), d = hash2(i + 1, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
// is a point inside a polygon ([[x, z], ...])?
export function inPoly(poly, x, z) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}                 // the map's sheet: pixels to the metre
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const STACK = { x: 28.5, z: -321.5 };
const BLOCK = { x: 41.5, z: -316 };
const FIRE = { x: 33.5, z: -311.5 };


// a ground's normals, each corner the average of the facets round it (the ground is drawn facet by facet, every corner
// its own in each: shared out by where they stand)
function smoothNormals(geo) {
  const pos = geo.attributes.position, n = pos.count, acc = new Map(), key = i => Math.round(pos.getX(i) * 8) * 1000003 + Math.round(pos.getZ(i) * 8);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let t = 0; t < n; t += 3) {
    a.fromBufferAttribute(pos, t); b.fromBufferAttribute(pos, t + 1).sub(a); c.fromBufferAttribute(pos, t + 2).sub(a); b.cross(c);
    if (b.y < 0) b.negate();
    for (let k = 0; k < 3; k++) { const kk = key(t + k); const v = acc.get(kk); if (v) { v[0] += b.x; v[1] += b.y; v[2] += b.z; } else acc.set(kk, [b.x, b.y, b.z]); }
  }
  const nor = geo.attributes.normal && geo.attributes.normal.count === n ? geo.attributes.normal : new THREE.BufferAttribute(new Float32Array(n * 3), 3);
  for (let i = 0; i < n; i++) { const v = acc.get(key(i)), l = Math.hypot(v[0], v[1], v[2]) || 1; nor.setXYZ(i, v[0] / l, v[1] / l, v[2] / l); }
  geo.setAttribute("normal", nor); nor.needsUpdate = true;
}

export class Woods extends WorldBase {
  constructor() {
    super(Collision);
    this.col = new Collision(6);
    this.openTracks = new Set();       // forks you may walk down; the rest are barred
    this.name = "woods";
    this.outdoors = true;   // (out in the weather: the cold and the heat count here)
    const root = this.root, r = rng(3071);

    // the road, as a smooth curve sampled into points
    const curve = new THREE.CatmullRomCurve3(ROAD_PTS.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, "centripetal");
    this.road = curve.getSpacedPoints(700).map(v => ({ x: v.x, z: v.z }));
    this.roadLen = curve.getLength();
    // the forks: tracks that leave the road, bend away, and peter out in the trees
    this.branches = FORKS.map((f, n) => {
      const k = Math.floor(f.t * (this.road.length - 1));
      const a = this.road[k], b = this.road[Math.min(this.road.length - 1, k + 4)];
      const dl = Math.hypot(b.x - a.x, b.z - a.z) || 1, fx = (b.x - a.x) / dl, fz = (b.z - a.z) / dl;
      const make = side => {
        const rx = -fz * side, rz = fx * side;           // to that side
        const pts = [[a.x, a.z]];
        let dx = fx * 0.55 + rx * 0.84, dz = fz * 0.55 + rz * 0.84;
        let x = a.x, z = a.z;
        for (const [len, turn] of [[12, 0.15], [18, 0.2], [18, -0.1], [16, 0.12]]) {
          const c = Math.cos(turn * side), s = Math.sin(turn * side);
          [dx, dz] = [dx * c - dz * s, dx * s + dz * c];
          x += dx * len; z += dz * len; pts.push([x, z]);
        }
        return pts;
      };
      // the track must not wander back to the road further on
      const far = pts => Math.min(...pts.slice(2).map(([x, z]) => Math.min(...this.road.filter((_, i) => Math.abs(i - k) > 30).map(p => Math.hypot(p.x - x, p.z - z)))));
      let pts = make(f.side);
      if (far(pts) < 22) { const o = make(-f.side); if (far(o) > far(pts)) { pts = o; f.side = -f.side; } }
      const c = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, "centripetal");
      const sp = c.getSpacedPoints(60).map(v => ({ x: v.x, z: v.z }));
      return { fork: f, n, k, at: a, pts: sp, dir: { x: fx, z: fz } };
    });

    // ---- the pond's water level: a hand below the lowest of its bank, all the way round ----
    { let lo = Infinity; for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2, r = pondR(a) * 1.08; lo = Math.min(lo, this.groundAt(POND.x + Math.cos(a) * r, POND.z + Math.sin(a) * r)); }
      this.pondLevel = lo - 0.22; }
    // ---- the brook: out of the pond at the lowest of its bank and away downhill, to a boggy pool in a hollow ----
    this.makeBrook();
    // ---- terrain ----
    const size = 760, seg = 190;
    const tg = new THREE.PlaneGeometry(size, size, seg, seg);
    tg.rotateX(-Math.PI / 2);
    tg.translate(10, 0, -150);
    const pos0 = tg.attributes.position;
    for (let i = 0; i < pos0.count; i++) pos0.setY(i, this.heightAt(pos0.getX(i), pos0.getZ(i)));
    // (the grid's heights kept, to know where the drawn ground itself lies between them)
    this.tGrid = { x0: 10 - size / 2, z0: -150 - size / 2, cell: size / seg, n: seg + 1, h: Float32Array.from({ length: pos0.count }, (_, i) => pos0.getY(i)) };
    // low-poly, like everything else: every facet flat and of one colour — needle-brown litter, moss,
    // dark bare earth and old leaves, laid in slow drifts, a little grassier out in the clearing
    const geo = tg.toNonIndexed(); tg.dispose();
    const pos = geo.attributes.position, colors = new Float32Array(pos.count * 3);
    const PAL = { litter: new THREE.Color(0x4b3e31), leaf: new THREE.Color(0x6a4c31), moss: new THREE.Color(0x3f5624), earth: new THREE.Color(0x30261c), grass: new THREE.Color(0x5a6634), road: new THREE.Color(0x7c6446),
      fern: new THREE.Color(0x345422), dry: new THREE.Color(0x6f6a3a), stone: new THREE.Color(0x6c695f) };
    const hash = (x, z) => { const h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return h - Math.floor(h); };
    const vn = (x, z) => { const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
      return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
    const c = new THREE.Color();
    // the colour of the ground at a point: litter, drifts of dry grass and leaves, moss, bracken, bare earth, stone on
    // the banks, grass in the clearing, the road's dust. (The road itself takes its edges from this, so it melts in.)
    const groundAt = (x, z, steep, c) => {
      const moss = vn(x * 0.09, z * 0.09), bare = vn(x * 0.12 + 31, z * 0.12 + 17), leaf = vn(x * 0.16 + 9, z * 0.16 + 4);
      const fern = vn(x * 0.07 + 51, z * 0.07 + 77), dry = vn(x * 0.05 + 13, z * 0.05 + 91);
      c.copy(PAL.litter);
      if (dry > 0.6) c.lerp(PAL.dry, Math.min(1, (dry - 0.6) * 3.5));          // sunny drifts of old dry grass
      if (leaf > 0.6) c.lerp(PAL.leaf, Math.min(0.8, (leaf - 0.6) * 4));       // beech leaves under the broadleaves
      if (moss > 0.55) c.lerp(PAL.moss, Math.min(1, (moss - 0.55) * 4));
      if (fern > 0.64) c.lerp(PAL.fern, Math.min(0.9, (fern - 0.64) * 4));     // bracken in the damp
      if (bare > 0.66) c.lerp(PAL.earth, Math.min(0.85, (bare - 0.66) * 4));
      if (steep > 0.12) c.lerp(PAL.stone, Math.min(0.9, (steep - 0.12) * 5));
      const dc = Math.hypot(x - CLEARING.x, z - CLEARING.z);
      if (dc < CLEARING.r + 8) c.lerp(PAL.grass, clamp((CLEARING.r + 8 - dc) / 10, 0, 1) * 0.75);
      // the fields back toward the city, where no trees stand: meadow, greener in the hollows, drier on the rises
      const field = clamp((z - 12) / 14, 0, 1);
      if (field > 0) c.lerp(PAL.grass, field * 0.8).lerp(PAL.dry, field * clamp(dry - 0.35, 0, 0.5));
      const d = this.anyRoadDist(x, z).d;
      if (d < 3) c.lerp(PAL.road, clamp((3 - d) / 2, 0, 1) * 0.7);
      // the pond's banks: damp, mossy and green down to the water, dark mud right at its edge
      const pk = pondK(x, z);
      if (pk < 2.2) c.lerp(PAL.moss, clamp((2.2 - pk) / 1.0, 0, 1) * 0.75).lerp(PAL.earth, clamp((1.15 - pk) / 0.2, 0, 1) * 0.6);
      return c;
    };
    this.groundColour = (x, z, out = new THREE.Color()) => {
      // (the slope from the ground either side)
      const e = 0.8, sx = this.heightAt(x + e, z) - this.heightAt(x - e, z), sz = this.heightAt(x, z + e) - this.heightAt(x, z - e);
      return groundAt(x, z, 1 - 1 / Math.hypot(sx / (2 * e), 1, sz / (2 * e)), out);
    };
    // (the colour taken at each corner of the grid and blended across the facets between: one flat colour to a facet
    //  laid every track, drift and bank out in ruler-straight polygons four metres across)
    const cornerCol = new Map();
    for (let t = 0; t < pos.count; t++) {
      const x = pos.getX(t), z = pos.getZ(t), key = Math.round(x * 4) * 100003 + Math.round(z * 4);
      let cc = cornerCol.get(key);
      if (!cc) {
        this.groundColour(x, z, c);
        c.multiplyScalar(0.88 + vn(x * 0.21 + 7, z * 0.21 + 3) * 0.24);     // a little lighter and darker, in drifts
        cornerCol.set(key, (cc = [c.r, c.g, c.b]));
      }
      colors[t * 3] = cc[0]; colors[t * 3 + 1] = cc[1]; colors[t * 3 + 2] = cc[2];
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    smoothNormals(geo);
    const tg2 = geo;
    // (lit smooth, as the ground rolls: drawn flat, every slope and hollow showed as a mosaic of four-metre facets)
    this.terrainMat = addDetail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.98 }), { scale: 1.15, amount: 0.085, grain: 0.24, surface: "ground" });
    const terrain = this.terrain = new THREE.Mesh(tg2, this.terrainMat);
    SNOW.value = 0;
    terrain.receiveShadow = true;
    root.add(terrain);

    const bEnd = this.branches[3].pts, be = bEnd[bEnd.length - 1], bp = bEnd[bEnd.length - 6];
    const bl = Math.hypot(be.x - bp.x, be.z - bp.z) || 1;
    const burnerAt = { x: be.x + (be.x - bp.x) / bl * 6, z: be.z + (be.z - bp.z) / bl * 6 };
    // ---- the forest ----
    const list = [];
    const taken = new Map();
    const cellK = (x, z) => Math.floor(x / 3.4) + "," + Math.floor(z / 3.4);
    const tries = 6500;
    for (let i = 0; i < tries; i++) {
      const t = this.road[Math.floor(r() * this.road.length)];
      const a = r() * TAU, rad = 5 + Math.pow(r(), 0.9) * 70;
      const x = t.x + Math.cos(a) * rad, z = t.z + Math.sin(a) * rad;
      if (this.anyRoadDist(x, z).d < 4.5) continue;
      if (z > 16) continue;                            // the fields behind: open ground back to the city
      if (Math.hypot(x - burnerAt.x, z - burnerAt.z) < 17) continue;   // the charcoal burner's clearing
      const dc = Math.hypot(x - CLEARING.x, z - CLEARING.z);
      if (dc < CLEARING.r + 14) continue;             // the clearing and the ring of choppable trees
      if (dc < CLEARING.r + 14 + 3 * RING && r() < 0.78) continue;   // (thinner where the settlement will grow)
      if (pondK(x, z) < 1.9) continue;                // (nor in the pond, nor on its banks)
      { const bq = this.brookAt(x, z); if (bq && bq.d < bq.w + 2.5) continue; }   // (nor in the brook)
      const k = cellK(x, z);
      if (taken.has(k)) continue;
      taken.set(k, 1);
      const kind = r() < 0.62 ? "spruce" : r() < 0.6 ? "pine" : "birch";
      const h = kind === "spruce" ? r.range(8, 16) : kind === "pine" ? r.range(10, 17) : r.range(7, 11);
      list.push({ x, z, y: this.heightAt(x, z), h, kind, rot: r() * TAU });
      // (every trunk solid — up from the ground it stands on — not only those by the road)
      { const t = list[list.length - 1]; t.col = this.col.addCircle(x, z, kind === "birch" ? 0.2 : 0.3, t.y + 12); }
    }
    // and the woods close round the charcoal burner's clearing too
    for (let i = 0; i < 800; i++) {
      const a = r() * TAU, rad = 17 + Math.pow(r(), 0.8) * 45;
      const x = burnerAt.x + Math.cos(a) * rad, z = burnerAt.z + Math.sin(a) * rad;
      if (this.anyRoadDist(x, z).d < 4.5) continue;
      if (pondK(x, z) < 1.9) continue;                // (nor in the pond, nor on its banks)
      { const bq = this.brookAt(x, z); if (bq && bq.d < bq.w + 2.5) continue; }   // (nor in the brook)
      const k = cellK(x, z);
      if (taken.has(k)) continue;
      taken.set(k, 1);
      const kind = r() < 0.7 ? "spruce" : r() < 0.5 ? "pine" : "birch";
      const h = kind === "spruce" ? r.range(8, 16) : kind === "pine" ? r.range(10, 17) : r.range(7, 11);
      list.push({ x, z, y: this.heightAt(x, z), h, kind, rot: r() * TAU });
      { const t = list[list.length - 1]; t.col = this.col.addCircle(x, z, kind === "birch" ? 0.2 : 0.3, t.y + 12); }
    }
    // and all the way round the clearing, deep, so it sits in a forest and not at the edge of the world;
    // the deer ride east of it is a glade in that forest, thinned rather than cleared
    for (let i = 0; i < 3200; i++) {
      const a = r() * TAU, rad = CLEARING.r + 14 + Math.pow(r(), 0.85) * 95;
      const x = CLEARING.x + Math.cos(a) * rad, z = CLEARING.z + Math.sin(a) * rad;
      if (this.anyRoadDist(x, z).d < 4.5) continue;
      if (Math.hypot(x - burnerAt.x, z - burnerAt.z) < 17) continue;
      const dh = Math.hypot(x - HUNT.x, z - HUNT.z);
      if (dh < HUNT.r * 0.9 && r() < (dh < HUNT.r * 0.5 ? 0.9 : 0.6)) continue;
      // the woods thin toward the clearing: that band is where the settlement will grow, a ring at a time
      if (rad < CLEARING.r + 14 + 3 * RING && r() < 0.78) continue;
      if (pondK(x, z) < 1.9) continue;                // (nor in the pond, nor on its banks)
      { const bq = this.brookAt(x, z); if (bq && bq.d < bq.w + 2.5) continue; }   // (nor in the brook)
      const k = cellK(x, z);
      if (taken.has(k)) continue;
      taken.set(k, 1);
      const kind = dh < HUNT.r * 1.4 ? (r() < 0.45 ? "birch" : r() < 0.5 ? "pine" : "spruce") : r() < 0.65 ? "spruce" : r() < 0.6 ? "pine" : "birch";
      const h = kind === "spruce" ? r.range(8, 16) : kind === "pine" ? r.range(10, 17) : r.range(7, 11);
      list.push({ x, z, y: this.heightAt(x, z), h, kind, rot: r() * TAU });
      const tree = list[list.length - 1];
      tree.col = this.col.addCircle(x, z, kind === "birch" ? 0.2 : 0.3, tree.y + 12);
    }
    // the forest in tiles of eighty metres, so what is behind you or past the haze is never drawn
    // (as one piece, every tree was drawn every frame, and twice over for the shadows)
    this.forestTiles = [];
    { const TILE = 80, tiles = new Map();
      for (const t of list) { const k = Math.floor(t.x / TILE) + "," + Math.floor(t.z / TILE); if (!tiles.has(k)) tiles.set(k, []); tiles.get(k).push(t); }
      for (const [k, trees] of tiles) {
        const g = new THREE.Group(), gf = new THREE.Group();
        for (const m of forestInstances(trees)) g.add(m);
        for (const m of forestInstances(trees, true)) gf.add(m);
        const [i, j] = k.split(",").map(Number);
        this.forestTiles.push({ g, gf, x: (i + 0.5) * TILE, z: (j + 0.5) * TILE });
        root.add(g, gf); gf.visible = false;
      } }
    this.forest = list;
    // (where the trees stand thick: a grid of ten-metre cells, for how deep in the wood a place is — see canopyAt)
    this.treeGrid = new Map(); for (const t of list) { const k = Math.floor(t.x / 10) + "," + Math.floor(t.z / 10); let c = this.treeGrid.get(k); if (!c) this.treeGrid.set(k, c = []); c.push(t); }
    this.bakeCanopy();
    this.mapTrees = list.map((t, i) => (t._mi = i, { x: t.x, z: t.z, k: t.kind }));
    this.treeCount = list.length;

    // undergrowth: bushes, ferns, stones. The bushes and the clumps of fern are each their own, so a stroke of the
    // axe (or a blade) cuts one down — and it stays down; the stones are fixed
    const ub = new Builder(), shrubs = [], stones = [];
    // (the bushes hazel and bramble and young beech: taller than they're wide, a duller, greyer green than the hothouse
    //  mounds they were — from what each already drew, so every other place in the wood stays where it was)
    const bushLook = q => { const v = (q.ry * 7.3) % 1; q.sy = 0.75 + v * 0.7; q.sx *= 0.85; q.sz *= 0.85; q.col = [0x4d5c33, 0x56653a, 0x5c6a3e, 0x4a5832, 0x66703f][Math.floor(v * 5)]; };
    for (let i = 0; i < 800; i++) {
      const t = this.road[Math.floor(r() * this.road.length)];
      const a = r() * TAU, rad = 3.5 + r() * 45;
      const x = t.x + Math.cos(a) * rad, z = t.z + Math.sin(a) * rad;
      if (this.anyRoadDist(x, z).d < 3) continue;
      if (Math.hypot(x - CLEARING.x, z - CLEARING.z) < CLEARING.r - 4) continue;
      if (Math.hypot(x - burnerAt.x, z - burnerAt.z) < 13) continue;
      if (pondK(x, z) < 1.25) continue;
      { const bq = this.brookAt(x, z); if (bq && bq.d < bq.w + 0.8) continue; }
      const y = this.heightAt(x, z);
      const k = r();
      if (k < 0.45) shrubs.push({ kind: "bush", x, z, y, col: r.pick([0x3e5a2e, 0x4a6a34, 0x55703a]), ry: r() * 3, sx: r.range(0.6, 1.3), sy: r.range(0.4, 0.8), sz: r.range(0.6, 1.3) }), bushLook(shrubs[shrubs.length - 1]);
      else if (k < 0.8) { const f = { kind: "fern", x, z, y, fronds: [] }; for (let j = 0; j < 5; j++) f.fronds.push([x + r.range(-0.4, 0.4), z + r.range(-0.4, 0.4), r.range(-0.5, 0.5), r.range(-0.5, 0.5)]); shrubs.push(f); }
      else stones.push({ x, y, z, a: r(), b: r(), c: r(), sx: r.range(0.5, 1.4), sy: r.range(0.3, 0.7), sz: r.range(0.5, 1.2), v: r() });
    }
    // (the stones: real ones, scanned — a boulder or a smaller stone, half sunk — or the built ones if those can't be had)
    if (realPart("rock_b") && realPart("rock_c")) {
      // (set by the lowest ground under its footprint, not the ground at its middle: on a slope that left an edge in the air)
      const foot = (q, rad) => { let h = q.y; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; h = Math.min(h, this.heightAt(q.x + Math.cos(a) * rad, q.z + Math.sin(a) * rad)); } return h; };
      const A = stones.filter(q => q.v < 0.45), Bs = stones.filter(q => q.v >= 0.45), pl = (q, k) => ({ x: q.x, y: foot(q, 0.5 * k * Math.max(q.sx, q.sz)) - 0.12 * k, z: q.z, ry: q.a * 6.28, rx: (q.b - 0.5) * 0.3, s: q.sx * k, sy: q.sy * k * 1.6, sz: q.sz * k });
      for (const m of [realMany("rock_b", A.map(q => pl(q, 0.9))), realMany("rock_c", Bs.map(q => pl(q, 0.7)))]) if (m) root.add(m);
    } else for (const q of stones) ub.add(rockGeo(0.5), 0x7a7870, q.x, q.y + 0.1, q.z, q.a, q.b, q.c, q.sx, q.sy, q.sz, 0.08);
    root.add(ub.build(MAT.rough, { shadow: false }));
    // (old deadwood in among the trees: trunks long fallen, and nettles and small herbs about
    //  them — real ones, scanned)
    { const old = [], logs = [], herbs = [], herbs2 = [];
      for (let i = 0; i < 260; i++) {
        const t = this.road[Math.floor(r() * this.road.length)], a = r() * TAU, rad = 6 + r() * 50, x = t.x + Math.cos(a) * rad, z = t.z + Math.sin(a) * rad;
        if (this.anyRoadDist(x, z).d < 3.5 || Math.hypot(x - CLEARING.x, z - CLEARING.z) < CLEARING.r + 2 || pondK(x, z) < 1.4) continue;
        { const bq = this.brookAt(x, z); if (bq && bq.d < bq.w + 1) continue; }
        const y = this.heightAt(x, z), k = r();
        if (k < 0.12) old.push({ x, y: y - 0.06, z, ry: r() * 6.28, s: 0.7 + r() * 0.6, v: r() });
        else if (k < 0.2) logs.push({ x, y: y - 0.12, z, ry: r() * 6.28, s: 0.55 + r() * 0.4 });
        else if (k < 0.6) herbs.push({ x, y: y - 0.01, z, ry: r() * 6.28, s: 1.4 + r() * 1.8 });
        else herbs2.push({ x, y: y - 0.01, z, ry: r() * 6.28, s: 1.6 + r() * 1.6 });
      }
      // (no stumps: the user wants none anywhere in the game)
      for (const m of [realMany("log_a", logs, { shadow: true }), realMany("nettle", herbs, { cell: 80 }), realMany("nettle", herbs2.map(q => ({ ...q, s: q.s * 0.7 })), { cell: 80 })]) if (m) { root.add(m); if (m.userData.cells) (this.farCells || (this.farCells = [])).push(...m.userData.cells); }
      // (dry branches down among the trees and along the tracks' edges, grey and barked — scanned; their own draw, so
      //  the rest of the wood's places stay where they were)
      { const rb = rng(9137), BR = [[], [], []];
        for (let i = 0; i < 800; i++) {
          const t = this.road[Math.floor(rb() * this.road.length)], a = rb() * TAU, rad = 2.6 + rb() * 40, x = t.x + Math.cos(a) * rad, z = t.z + Math.sin(a) * rad;
          if (this.anyRoadDist(x, z).d < 2.2 || Math.hypot(x - CLEARING.x, z - CLEARING.z) < CLEARING.r || pondK(x, z) < 1.2) continue;
          { const bq = this.brookAt(x, z); if (bq && bq.d < bq.w + 0.5) continue; }
          BR[Math.floor(rb() * 3)].push({ x, y: this.heightAt(x, z) - 0.03, z, ry: rb() * 6.28, rz: (rb() - 0.5) * 0.12, s: 1.0 + rb() * 0.8 });
        }
        for (const [k, list] of [["branch_a", BR[0]], ["branch_b", BR[1]], ["branch_c", BR[2]]]) { const m = realMany(k, list); if (m) root.add(m); } }
      // (and you can't walk through a fallen trunk or a stump)
      for (const q of logs) { const L = 2 * q.s, cx = Math.cos(q.ry), sz = -Math.sin(q.ry); for (let k = -1; k <= 1; k++) this.col.addCircle(q.x + cx * L * k * 0.66, q.z + sz * L * k * 0.66, 0.5 * q.s, q.y + 1); }
    }
    {
      const leafM = this.shrubLeaf = new THREE.MeshStandardMaterial({ roughness: 1, map: BOUGHS, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide, vertexColors: true }); addDetail(leafM, { scale: 2, amount: 0.18, grain: 0.5, surface: "none", rim: false, cards: true }); addSway(leafM);
      const bushes = shrubs.filter(q => q.kind === "bush"), ferns = shrubs.filter(q => q.kind === "fern");
      // (real ones, scanned: a bush of the woods, a fern — or the built clumps if those can't be had)
      // (Poly Haven's shrubs are the dry country's — sparse and twiggy, out of South Africa — not a European wood's dense
      //  green bushes: those stay as they're built)
      // (and the ferns bracken, drawn: the scanned fern was a hothouse one, and read as a jungle's floor)
      const RB = null, RF = brackenPart() || realPart("fern", true);
      const bm = RB ? new THREE.InstancedMesh(swayGeo(RB.geo, bushes.length), RB.mat, bushes.length) : new THREE.InstancedMesh(swayGeo(bushGeo(), bushes.length), leafM, bushes.length);
      const fm = RF ? null : new THREE.InstancedMesh(swayGeo(TREE.coneSolid, ferns.length * 5), leafM, ferns.length * 5);
      // (a bush stirs in the wind, and a fern frond more)
      const sw = (m, i, q, h) => m.geometry.attributes.aSway.array.set([q.y - 0.05, h, (q.x * 0.71 + q.z * 0.43) % 6.283], i * 3);
      const d = new THREE.Object3D(), c = new THREE.Color();
      bushes.forEach((q, n) => { sw(bm, n, q, 1.6); d.position.set(q.x, RB ? q.y - 0.05 : q.y + 0.3, q.z); d.rotation.set(0, q.ry, 0); if (RB) d.scale.set(q.sx * 0.65, q.sy * 1.2, q.sz * 0.65); else d.scale.set(q.sx, q.sy, q.sz); d.updateMatrix(); bm.setMatrixAt(n, d.matrix); bm.setColorAt(n, RB ? c.setHSL(0.25 + (q.sx - 1) * 0.05, 0.25, 0.42 + (q.sy - 0.6) * 0.3) : c.set(q.col).multiplyScalar(1.7)); q.slots = [[bm, n]]; });
      let fi = 0;
      // (the scanned ferns made in squares of eighty yards, each its own, as the nettles are: drawn the length of the road
      //  from anywhere on it, they were half a million facets; those far off or behind you now aren't drawn. A clump cut
      //  is still its square's one place — see hideShrub)
      const fms = [];
      if (RF) { const by = new Map(); for (const q of ferns) { const k = Math.floor(q.x / 80) + "," + Math.floor(q.z / 80); (by.get(k) || by.set(k, []).get(k)).push(q); }
        for (const l of by.values()) {
          const m = new THREE.InstancedMesh(swayGeo(RF.geo, l.length), RF.mat, l.length);
          l.forEach((q, n) => { sw(m, n, q, 1.2); d.position.set(q.x, q.y - 0.02, q.z); d.rotation.set(0, (q.x * 1.7 + q.z) % 6.28, 0); const h = ((q.x * 3.1 + q.z * 1.3) % 1 + 1) % 1; d.scale.setScalar(0.85 + h * 0.5); d.updateMatrix(); m.setMatrixAt(n, d.matrix); m.setColorAt(n, c.setHSL(0.17 + h * 0.06, 0.28 + h * 0.12, 0.36 + h * 0.1)); q.slots = [[m, n]]; });
          // (its bounds a little wider than the clumps, for their stir in the wind)
          m.computeBoundingSphere(); m.boundingSphere.radius += 1; m.userData.far = 110; fms.push(m);
        }
        (this.farCells || (this.farCells = [])).push(...fms);
      } else for (const q of ferns) { q.slots = []; for (const [fx, fz, rx, rz] of q.fronds) { sw(fm, fi, q, 1.2); d.position.set(fx, q.y, fz); d.rotation.set(rx, 0, rz); d.scale.set(0.12, 0.7, 0.12); d.updateMatrix(); fm.setMatrixAt(fi, d.matrix); fm.setColorAt(fi, c.set(0x5a7a3a)); q.slots.push([fm, fi++]); } }
      for (const m of [bm, ...(RF ? fms : [fm])]) { m.castShadow = false; m.receiveShadow = true; m.frustumCulled = !!m.userData.far; root.add(m); }
      this.shrubs = shrubs;
      // (those already cut, in this save)
      const gone = new Set(G.loadCut ? G.loadCut() : []);
      shrubs.forEach((q, n) => { q.id = n; if (gone.has(n)) this.hideShrub(q); });
    }
    this.makeBerryBushes();

    // ---- the road: a narrow cart track, two ruts and grass up the middle; the forks fainter still ----
    const rPos = [], rCol = [], rIdx = [];
    const C = h => new THREE.Color(h);
    const GRASS = C(0x7c8a5c), EDGE = C(0x8a7a5a), DIRT = C(0x7a6848), RUT = C(0x4e4232), MID = C(0x6c7448);
    // across the track, from the grass on one side to the grass on the other: [offset in half-widths, colour, height]
    // [offset, colour, height, how much of the ground's own colour shows]: the edges fade out into whatever the ground is
    // there — litter, moss, dry grass, stone — and the grass up the middle is that ground's own green, not one green everywhere
    const XS = [[-1.85, EDGE, 0.006, 1], [-1.4, EDGE, 0.016, 0.7], [-1.0, EDGE, 0.03, 0.35], [-0.66, RUT, 0.0, 0.12], [-0.4, DIRT, 0.03, 0.15], [0, MID, 0.05, 0.6],
      [0.4, DIRT, 0.03, 0.15], [0.66, RUT, 0.0, 0.12], [1.0, EDGE, 0.03, 0.35], [1.4, EDGE, 0.016, 0.7], [1.85, EDGE, 0.006, 1]];
    const tc = new THREE.Color(), gc = new THREE.Color();
    const track = (R, W0, W1, seed) => {
      const base = rPos.length / 3, n = XS.length;
      for (let i = 0; i < R.length; i++) {
        const a = R[Math.max(0, i - 1)], b = R[Math.min(R.length - 1, i + 1)];
        const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
        const nx = -dz / l, nz = dx / l;
        const f = i / (R.length - 1);
        // the width wanders, as a track worn by carts and weather does
        const W = (W0 + (W1 - W0) * f) * (1 + 0.2 * Math.sin(i * 0.31 + seed) + 0.1 * Math.sin(i * 1.7 + seed * 3));
        for (let j = 0; j < n; j++) {
          const [o, c, h, mix] = XS[j];
          const edge = Math.abs(o) >= 1;
          const jit = edge ? (r() - 0.5) * 0.3 : (r() - 0.5) * 0.06;
          const x = R[i].x + nx * (o * W + jit), z = R[i].z + nz * (o * W + jit);
          rPos.push(x, this.heightAt(x, z) + h + (r() - 0.5) * (mix >= 1 ? 0 : 0.02), z);
          this.groundColour(x, z, gc);
          tc.copy(c).offsetHSL(0, 0, (r() - 0.5) * 0.06).lerp(gc, mix);
          // fainter towards the end of a fork: the ground takes it back
          if (W1 < W0) tc.lerp(gc, f * f * 0.8);
          rCol.push(tc.r, tc.g, tc.b);
        }
        if (i > 0) for (let j = 0; j < n - 1; j++) {
          const p0 = base + (i - 1) * n + j, p1 = p0 + 1, q0 = base + i * n + j, q1 = q0 + 1;
          rIdx.push(p0, q0, p1, p1, q0, q1);
        }
      }
    };
    track(this.road, 0.95, 0.95, 1.3);
    this.branches.forEach((br, n) => track(br.pts, 0.75, 0.3, n * 2.7));
    const rg = new THREE.BufferGeometry();
    rg.setAttribute("position", new THREE.Float32BufferAttribute(rPos, 3));
    rg.setAttribute("color", new THREE.Float32BufferAttribute(rCol, 3));
    rg.setIndex(rIdx);
    rg.computeVertexNormals();
    // wound the other way round: flip if it faces down
    if (rg.attributes.normal.getY(0) < 0) { const ix = rg.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } rg.computeVertexNormals(); }
    const roadMesh = new THREE.Mesh(rg, addDetail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), { scale: 2, amount: 0.12, grain: 0.4, surface: "ground" }));
    roadMesh.receiveShadow = true;
    root.add(roadMesh);
    // stones kicked to the sides, tufts in the middle
    const sb2 = new Builder();
    const strew = (R, W, every) => {
      for (let i = 0; i < R.length; i += every) {
        const a = R[i], b = R[Math.min(R.length - 1, i + 1)];
        const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
        if (r() < 0.7) { const o = (r() < 0.5 ? -1 : 1) * W * (0.9 + r() * 0.5); const x = a.x + nx * o, z = a.z + nz * o; sb2.add(rockGeo(0.12), r.pick([0x7a7870, 0x8a857a, 0x6a665e]), x, this.heightAt(x, z) + 0.04, z, r(), r(), r(), r.range(0.6, 1.8), r.range(0.4, 0.8), r.range(0.6, 1.5), 0.08); }
        if (r() < 0.5) { const x = a.x + nx * (r() - 0.5) * 0.3, z = a.z + nz * (r() - 0.5) * 0.3; for (let k = 0; k < 3; k++) sb2.add(TREE.coneSolid, 0x6a7a3a, x + (r() - 0.5) * 0.2, this.heightAt(x, z) + 0.02, z + (r() - 0.5) * 0.2, (r() - 0.5) * 0.6, 0, (r() - 0.5) * 0.6, 0.05, 0.22, 0.05); }
      }
    };
    strew(this.road, 0.95, 3);
    for (const br of this.branches) strew(br.pts, 0.6, 2);
    root.add(sb2.build(MAT.rough, { shadow: false }));

    // ---- at the forks: signposts near the city, and every track ends at a fallen tree ----
    const sb = new Builder();
    for (const br of this.branches) {
      const { at, dir, fork } = br;
      const side = fork.side, rx = -dir.z * side, rz = dir.x * side;
      if (fork.sign) {
        // on the far side of the junction from the fork, arms pointing down each way
        const px = at.x - rx * 2.6, pz = at.z - rz * 2.6, py = this.heightAt(px, pz);
        sb.box(0.14, 2.6, 0.14, px, py + 1.3, pz, 0x5a4432);
        const arm = (ax, az, y, len) => { const ry = Math.atan2(ax, az) + Math.PI / 2; sb.box(len, 0.24, 0.05, px + ax * len * 0.5, py + y, pz + az * len * 0.5, 0xb09a78, ry, 0.05); sb.box(len * 0.08, 0.24, 0.07, px + ax * len * 0.96, py + y, pz + az * len * 0.96, 0x3a2a1e, ry); };
        arm(dir.x, dir.z, 2.25, 1.1);
        const bd = br.pts[6], bl = Math.hypot(bd.x - at.x, bd.z - at.z) || 1;
        arm((bd.x - at.x) / bl, (bd.z - at.z) / bl, 1.85, 1.0);
      }
      if (br.n === 3) { this.buildBurner(br); continue; }
      // (the track to the cave runs on to its mouth: nothing fallen across it)
      if (br.n === this.caveBranch().n) continue;
      // the dead end: a spruce fallen across the track
      const e = br.pts[br.pts.length - 4], e2 = br.pts[br.pts.length - 1];
      const ey = this.heightAt(e.x, e.z), ang = Math.atan2(e2.x - e.x, e2.z - e.z);
      // (the spruce itself, lying where it came down — or, if it can't be had, a pole and lumps of green)
      const fallen = modelCopy("spruce");
      if (fallen) {
        const g = new THREE.Group(), th = ang + Math.PI / 2;
        fallen.scene.scale.setScalar(0.95); fallen.scene.rotation.set(Math.PI / 2, 0, 0.6);
        g.add(fallen.scene); g.rotation.y = th; g.position.set(e.x - Math.sin(th) * 4.6, ey + 0.26, e.z - Math.cos(th) * 4.6);
        // (its needles lit as the sky now falls on them: their light was turned out from the standing trunk, and lying
        //  down that is sideways and under, and the whole crown went black)
        const upL = new THREE.Vector3(0, 1, 0).applyQuaternion(fallen.scene.quaternion.clone().invert());
        fallen.scene.traverse(o => { if (o.isMesh && o.geometry.attributes.uv && o.geometry.attributes.normal) { const gg = o.geometry.clone(), nn = gg.attributes.normal, v = new THREE.Vector3(); for (let i = 0; i < nn.count; i++) { v.fromBufferAttribute(nn, i).multiplyScalar(0.35).addScaledVector(upL, 0.8).normalize(); nn.setXYZ(i, v.x, v.y, v.z); } o.geometry = gg; } });
        root.add(g); ownGrainAll(g);
      } else {
        sb.add(new THREE.CylinderGeometry(0.22, 0.3, 9, 8), 0x4e3a2a, e.x, ey + 0.28, e.z, Math.PI / 2, ang + Math.PI / 2, 0.05);
        for (let j = 0; j < 4; j++) sb.add(TREE.blobSolid, 0x2f4a2c, e.x + Math.sin(ang + Math.PI / 2) * (2 + j * 1.2), ey + 0.7, e.z + Math.cos(ang + Math.PI / 2) * (2 + j * 1.2), 0, j, 0, 1.1, 0.8, 1.1, 0.08);
      }
      this.col.addCircle(e.x, e.z, 1.6, this.heightAt(e.x, e.z) + 2);
    }
    root.add(sb.build(MAT.rough));

    // ---- far behind: the city, a row of spires on the skyline ----
    const city = new THREE.Group();
    const cm = new THREE.MeshBasicMaterial({ color: 0x5a6070, fog: false, transparent: true, opacity: 0.55 });
    for (const [x, h, w] of [[-60, 40, 6], [-30, 55, 5], [0, 70, 6], [20, 48, 5], [45, 38, 7], [70, 30, 10], [-80, 22, 20], [100, 18, 30]]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.55, w), cm); b.position.set(x, h * 0.27, 0); city.add(b);
      const s = new THREE.Mesh(new THREE.ConeGeometry(w * 0.6, h * 0.45, 8), cm); s.position.set(x, h * 0.55 + h * 0.22, 0); city.add(s);
    }
    const wallM = new THREE.Mesh(new THREE.BoxGeometry(300, 12, 4), cm); wallM.position.set(0, 6, 0); city.add(wallM);
    city.position.set(0, -4, 520);
    // Hamburg across the fields, made in Blender, if it is there
    const sky = modelCopy("hamburg_skyline");
    if (sky) {
      city.clear();
      // distance takes the light out of it: flat, pale, a little see-through against the sky
      sky.scene.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.material = new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xc8ccd4, fog: false, transparent: true, opacity: 0.72, depthWrite: false }); } });
      sky.scene.rotation.y = Math.PI;
      city.add(sky.scene);
      city.position.set(0, this.rawAt(0, 205) - 1, 205);
    }
    root.add(city);
    this.city = city;

    // ---- the clearing ----
    this.buildClearing();
    this.buildRocks(r);

    this.lightPool = [];
    for (let i = 0; i < 2; i++) { const L = new THREE.PointLight(0xff8a3a, 0, 16, 1.6); root.add(L); this.lightPool.push(L); }
    this.t = 0;
  }

  // ---- rocks to break with a pick: grey stone near the clearing, copper farther out, iron deep in ----
  buildRocks(r) {
    this.rocks = [];
    // (a weathered granite grey: at full white the stone's own colours stood out near white in the shade of the wood)
    const rockMat = addDetail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, color: 0x9a9890 }), { scale: 2, amount: 0.25, grain: 0.6, surface: "rock" });
    // a boulder: a rough ball of facets, each a slightly different grey
    const boulder = (size, pale = false) => {
      const geo = rockGeo(size, Math.floor(r() * 6)), sh = geo.attributes.shade, col = geo.attributes.color;
      const g0 = (pale ? 0.62 : 0.5) + r() * 0.1, mossy = !pale && r() < 0.6, nrm = geo.attributes.normal;
      for (let i = 0; i < sh.count; i++) {
        const k = sh.getX(i) * g0, up = nrm.getY(i);
        // (moss and lichen on the tops of the darker stones, where the rain sits)
        const m = mossy ? Math.max(0, up - 0.45) * 1.3 : 0;
        col.setXYZ(i, k * (1 - m * 0.45), k * (pale ? 0.99 : 0.97) * (1 + m * 0.05), k * (pale ? 1.02 : 0.92) * (1 - m * 0.55));
      }
      return geo;
    };
    const FLECK = { copper: [mat(0x3aa878, { surface: "none" }), mat(0xc87a3e, { surface: "none" })], tin: [mat(0x3c4048, { surface: "none" }), mat(0xc8ccd6, { surface: "none", metalness: 0.4, roughness: 0.4 })], iron: [mat(0xa0442a, { surface: "none" }), mat(0x7a3420, { surface: "none" })] };
    // a rock of a kind, at a spot (the caves put theirs down with this too)
    const makeAt = (kind, x, z) => {
        const y = this.heightAt(x, z), g = new THREE.Group(); g.position.set(x, y, z);
        const big = 0.7 + r() * 0.35;
        // (each stone let down until its foot is in the ground all round — set by the ground at its middle, on a slope its
        //  downhill side stood in the air — but never more than a little under half of it buried)
        const settle = m => {
          m.updateMatrix(); const geo = m.geometry, P = geo.attributes.position, v = new THREE.Vector3();
          geo.computeBoundingBox(); const lo = geo.boundingBox.min.y, hi = geo.boundingBox.max.y; let gap = -Infinity;
          for (let i = 0; i < P.count; i++) { if (P.getY(i) > lo + (hi - lo) * 0.3) continue; v.fromBufferAttribute(P, i).applyMatrix4(m.matrix); gap = Math.max(gap, y + v.y - this.heightAt(x + v.x, z + v.z)); }
          const dy = Math.max(0, Math.min(gap + 0.04, (hi - lo) * 0.45)); m.position.y -= dy; return dy;
        };
        let main = null;
        for (let j = 0; j < 3; j++) {
          const m = new THREE.Mesh(boulder(big * (j ? 0.5 : 1), kind === "tin"), rockMat);
          m.position.set(j ? (r() - 0.5) * 1.3 : 0, big * (j ? 0.18 : 0.4), j ? (r() - 0.5) * 1.3 : 0);
          // (lying with the slope, as a stone comes to rest, rather than upright on it)
          { const px = x + m.position.x, pz = z + m.position.z, e = 0.6, n = new THREE.Vector3(this.heightAt(px - e, pz) - this.heightAt(px + e, pz), 2 * e, this.heightAt(px, pz - e) - this.heightAt(px, pz + e)).normalize();
            m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 3)); }
          settle(m); if (!j) main = m;
          m.castShadow = m.receiveShadow = true; g.add(m);
        }
        // the ore shows in the rock: flecks set into its faces all round
        //  (fourteen of them in two colours, each colour made one mesh: two draws for a stone's flecks, not fourteen)
        if (FLECK[kind]) {
          const two = [[], []];
          for (let j = 0; j < 14; j++) {
            const f = new THREE.IcosahedronGeometry(0.09 + r() * 0.05, 0);
            const u = r() * TAU, v = r() * 1.1;
            f.translate(Math.cos(u) * Math.cos(v) * big * 0.92, Math.sin(v) * big * 0.62, Math.sin(u) * Math.cos(v) * big * 0.92); two[j % 2].push(f);
          }
          two.forEach((list, k) => {
            let n = 0; for (const f of list) n += f.attributes.position.count;
            const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); let o = 0;
            for (const f of list) { pos.set(f.attributes.position.array, o * 3); nor.set(f.attributes.normal.array, o * 3); o += f.attributes.position.count; f.dispose(); }
            const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
            main.add(new THREE.Mesh(geo, FLECK[kind][k]));   // (on the stone itself, so they lie as it lies)
          });
        }
        // (the three stones made one mesh, and the flecks set where the first stone put them: a rock is one draw, and two
        //  more for its ore, rather than three and fourteen)
        {
          const stones = g.children.slice();
          for (const f of main.children.slice()) { main.updateMatrix(); f.geometry.applyMatrix4(main.matrix); main.remove(f); g.add(f); }
          const geos = stones.map(m => { m.updateMatrix(); return (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrix); });
          const one = new THREE.Mesh(mergeGeos(geos), rockMat); one.castShadow = one.receiveShadow = true;
          geos.forEach(q => q.dispose()); for (const m of stones) { g.remove(m); m.geometry.dispose(); }
          g.add(one);
        }
        this.root.add(g);
        const rock = { kind, x, z, y, g, hp: ROCKS[kind].hp, gone: 0, col: this.col.addCircle(x, z, big * 0.9, y + 1.4) };
        rock.col.y0 = Math.min(rock.col.y0, y - 5);
        this.rocks.push(rock);
        return rock;
    };
    this.makeRock = makeAt;
    const place = (kind, n, r0, r1, a0 = 0, a1 = TAU) => {
      for (let tries = 0, k = 0; k < n && tries < n * 40; tries++) {
        const a = a0 + r() * (a1 - a0), rad = r0 + r() * (r1 - r0);
        const x = CLEARING.x + Math.cos(a) * rad, z = CLEARING.z + Math.sin(a) * rad;
        if (this.anyRoadDist(x, z).d < 4 || Math.hypot(x - HUNT.x, z - HUNT.z) < HUNT.r * 0.6) continue;
        if (this.rocks.some(o => Math.hypot(o.x - x, o.z - z) < 7)) continue;
        makeAt(kind, x, z); k++;
      }
    };
    place("stone", 12, CLEARING.r + 6, CLEARING.r + 34);
    place("copper", 6, 70, 115, Math.PI * 0.6, Math.PI * 1.3);       // off to the west, past the clearing
    place("tin", 5, 60, 105, Math.PI * 1.0, Math.PI * 1.45);        // pale rock, south-west, not far from the copper
    place("iron", 5, 95, CLEARING.r + ROAM - 6, Math.PI * 1.35, Math.PI * 1.9);   // deep in the forest to the south, as far as you may go
  }
  // the rock in front of you, within reach of a pick
  rockAhead(p, fwd) {
    let best = null, bd = 2.6;
    for (const k of this.rocks || []) {
      if (k.gone > 0) continue;
      const dx = k.x - p.x, dz = k.z - p.z, d = Math.hypot(dx, dz);
      if (d < bd && (dx * fwd.x + dz * fwd.z) / (d || 1) > 0.35) { bd = d; best = k; }
    }
    return best;
  }
  // a broken rock lies as rubble, and is whole again after a while, when no one is looking
  breakRock(k) { k.gone = 240; k.g.visible = false; k.col.disabled = true; }
  tickRocks(dt) {
    for (const k of this.rocks || []) if (k.gone > 0 && (k.gone -= dt) <= 0) {
      const p = G.player && G.player.pos;
      if (p && Math.hypot(p.x - k.x, p.z - k.z) < 25) { k.gone = 20; continue; }
      k.gone = 0; k.hp = ROCKS[k.kind].hp; k.g.visible = true; k.col.disabled = false;
    }
  }

  // on the map: stamped forest, the road and its forks, the clearing, and the city behind
  minimap(c, X, Z, S, big) {
    const W = c.canvas.width, H = c.canvas.height, pad = 12;
    // down in the cave: the cave's own map, and its ore
    if (this.cave && this.cave.inside) {
      this.cave.drawMap(c, X, Z, S);
      for (const k of this.cave.rocks) if (!k.gone && this.cave.seen.some(i => { const h = this.cave.halls[i]; return Math.hypot(k.x - h.x, k.z - h.z) < h.r + 1; })) oreIcon(c, X(k.x), Z(k.z), k.kind, Math.max(3.6, S * 1.2));
      return;
    }
    const vis = (x, z) => { const px = X(x), pz = Z(z); return px > -pad && px < W + pad && pz > -pad && pz < H + pad; };
    // the lie of the land under everything: hills shaded, and contours
    { const R = this.mapRelief(); if (R) c.drawImage(R.cv, X(R.b.x0), Z(R.b.z0), (R.b.x1 - R.b.x0) * S, (R.b.z1 - R.b.z0) * S); }
    const ts = Math.max(2.2, Math.min(4.2, S * 1.6));
    // the wash, the forest, the clearing and the road never change: drawn once onto a sheet the size of the country,
    // and only the piece in view copied out (looked at closer than the sheet holds, the trees in view are drawn as before)
    const dev = S * (c.getTransform ? Math.abs(c.getTransform().a) || 1 : 1);
    if (dev <= MAP_K * 1.35) {
      const L = this.mapLayer(), lb = L.b;
      c.drawImage(L.cv, X(lb.x0), Z(lb.z0), (lb.x1 - lb.x0) * S, (lb.z1 - lb.z0) * S);
    } else {
      const fz = Z(16);
      if (fz < H) { c.fillStyle = "rgba(200,190,120,0.35)"; c.fillRect(0, Math.max(0, fz), W, H); }
      c.fillStyle = TREEC;
      // (only the cells in view)
      const g = this.mapTreeGrid(), x0 = Math.floor((CLEARING.x + (0 - pad - X(CLEARING.x)) / S) / 20), x1 = Math.floor((CLEARING.x + (W + pad - X(CLEARING.x)) / S) / 20);
      const z0 = Math.floor((CLEARING.z + (0 - pad - Z(CLEARING.z)) / S) / 20), z1 = Math.floor((CLEARING.z + (H + pad - Z(CLEARING.z)) / S) / 20);
      for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) for (const t of g.get(i + "," + j) || []) tree(c, X(t.x), Z(t.z), ts, t.k);
      this.mapClearing(c, X, Z, S);
      pondMap(c, X, Z, this);
      const rw = Math.max(2.2, Math.min(4.5, S * 1.9));
      for (const br of this.branches) road(c, br.pts, X, Z, rw * 0.6);
      road(c, this.road, X, Z, rw);
    }
    // the cave's mouth, once found: a dark arch in the hillside
    const cv = this.cave;
    if (cv && cv.found && cv.mouthAt && vis(cv.mouthAt.x, cv.mouthAt.z)) caveIcon(c, X(cv.mouthAt.x), Z(cv.mouthAt.z), Math.max(5.5, S * 2.2));
    // the other settlements, and their roads
    for (const col of this.colonies || []) {
      road(c, col.road.map(([x, z]) => ({ x, z })), X, Z, Math.max(2.2, Math.min(4.5, S * 1.9)) * 0.8);
      c.fillStyle = "rgba(214,200,150,0.9)"; c.beginPath(); c.arc(X(col.x), Z(col.z), col.r * S, 0, Math.PI * 2); c.fill();
    }
    // the ground won from the forest beyond the old edge
    if (this.lobes && this.lobes.length) {
      c.fillStyle = "rgba(214,200,150,0.9)";
      for (const l of this.lobes) { c.beginPath(); l.poly.forEach(([x, z], i) => i ? c.lineTo(X(x), Z(z)) : c.moveTo(X(x), Z(z))); c.closePath(); c.fill(); }
    }
    this.mapGroundEdge(c, X, Z, S);
    c.fillStyle = TREEC;
    for (const t of this.fellable) if (t.state === "up" || t.state === "shake") tree(c, X(t.x), Z(t.z), ts * 1.1, "spruce");
    // rocks you can break: grey stone, copper green, iron red
    for (const k of this.rocks || []) if (!k.gone && vis(k.x, k.z)) oreIcon(c, X(k.x), Z(k.z), k.kind, Math.max(4.4, S * 1.2));
    // the cabin
    c.fillStyle = this.cabin && this.cabin.visible ? TOWN : "#3a3530";
    c.save(); c.translate(X(CABIN.x), Z(CABIN.z)); c.rotate(-CABIN.ry); c.fillRect(-2.5 * S, -3 * S, 5 * S, 6 * S); c.strokeStyle = INK; c.strokeRect(-2.5 * S, -3 * S, 5 * S, 6 * S); c.restore();
  }
  // the clearing on the map: the old ground, and what has been won from the forest since
  mapClearing(c, X, Z, S) {
    c.fillStyle = "rgba(214,200,150,0.9)"; c.beginPath(); c.arc(X(CLEARING.x), Z(CLEARING.z), CLEARING.r * S, 0, Math.PI * 2); c.fill();
  }
  // the edge of all the ground that is yours, drawn once round the outside of it: the old clearing, what has been won from
  // the forest beyond it, and the settlements out in the forest — where they meet, no line runs through the middle
  // (each piece's outline is drawn twice as thick, then every piece's inside is cut out of the lines, leaving only the
  // outer half of the edge where nothing else lies)
  mapGroundEdge(c, X, Z, S) {
    const shapes = [];
    const circle = (x, z, r) => { const p = new Path2D(); p.arc(X(x), Z(z), r * S, 0, Math.PI * 2); shapes.push(p); };
    circle(CLEARING.x, CLEARING.z, CLEARING.r);
    for (const l of this.lobes || []) { const p = new Path2D(); l.poly.forEach(([x, z], i) => i ? p.lineTo(X(x), Z(z)) : p.moveTo(X(x), Z(z))); p.closePath(); shapes.push(p); }
    for (const col of this.colonies || []) circle(col.x, col.z, col.r);
    const W = c.canvas.width, H = c.canvas.height;
    const o = (this._edgeCv ??= document.createElement("canvas"));
    if (o.width !== W || o.height !== H) { o.width = W; o.height = H; }
    const k = o.getContext("2d");
    k.setTransform(1, 0, 0, 1, 0, 0); k.clearRect(0, 0, W, H); k.setTransform(c.getTransform());
    k.strokeStyle = INK; k.lineWidth = 2; k.setLineDash([3, 3]);
    for (const p of shapes) k.stroke(p);
    k.setLineDash([]); k.globalCompositeOperation = "destination-out";
    for (const p of shapes) k.fill(p);
    k.globalCompositeOperation = "source-over";
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(o, 0, 0); c.restore();
  }
  // (what the sheets below cover: the map and a margin round it, and all the forest besides — cut at the map's margin,
  //  the woods ended on the map in ruled lines where the real ones only thin out)
  sheetBounds(m = 60) {
    const mb = this.mapBounds, b = { x0: mb.x0 - m, x1: mb.x1 + m, z0: mb.z0 - m, z1: mb.z1 + m };
    if (!this._treeExt) { const e = this._treeExt = [Infinity, -Infinity, Infinity, -Infinity]; for (const t of this.mapTrees) { e[0] = Math.min(e[0], t.x); e[1] = Math.max(e[1], t.x); e[2] = Math.min(e[2], t.z); e[3] = Math.max(e[3], t.z); } }
    const e = this._treeExt, p = m - 50;
    b.x0 = Math.floor(Math.min(b.x0, e[0] - p)); b.x1 = Math.ceil(Math.max(b.x1, e[1] + p)); b.z0 = Math.floor(Math.min(b.z0, e[2] - p)); b.z1 = Math.ceil(Math.max(b.z1, e[3] + p));
    return b;
  }
  // the sheet: MAP_K pixels to the metre, over the map and a margin round it; drawn again only when told to
  mapLayer() {
    const b = this.sheetBounds(), K = MAP_K;
    if (this._mapLayer && !this._mapDirty && this._mapLayer.key === `${b.x0},${b.x1},${b.z0},${b.z1}`) return this._mapLayer;
    const cv = (this._mapLayer && this._mapLayer.cv) || document.createElement("canvas");
    cv.width = Math.round((b.x1 - b.x0) * K); cv.height = Math.round((b.z1 - b.z0) * K);
    const c = cv.getContext("2d"), X = x => (x - b.x0) * K, Z = z => (z - b.z0) * K;
    c.clearRect(0, 0, cv.width, cv.height);
    const fz = Z(16);
    if (fz < cv.height) { c.fillStyle = "rgba(200,190,120,0.35)"; c.fillRect(0, Math.max(0, fz), cv.width, cv.height); }
    // (a tree a metre and a half across, as the minimap has always shown them)
    c.fillStyle = TREEC;
    for (const t of this.mapTrees) if (!t.gone) tree(c, X(t.x), Z(t.z), 1.6 * K, t.k);
    this.mapClearing(c, X, Z, K);
    pondMap(c, X, Z, this);
    const rw = 1.9 * K;
    for (const br of this.branches) road(c, br.pts, X, Z, rw * 0.6);
    road(c, this.road, X, Z, rw);
    this._mapLayer = { cv, b, key: `${b.x0},${b.x1},${b.z0},${b.z1}` }; this._mapDirty = false;
    return this._mapLayer;
  }
  // the relief, on a sheet of its own (three pixels to the metre), drawn again only if the country grows
  mapRelief() {
    const b = this.sheetBounds(110), key = `${b.x0},${b.x1},${b.z0},${b.z1}`;
    if (this._relief && this._relief.key === key) return this._relief;
    // (worked out a few milliseconds at a time between frames, not all at once — the ground's height, asked for at
    //  seventy thousand points, held the game still for a third of a second as a chapter began; the map goes without
    //  its shading the moment or two till it's ready)
    if (!this._reliefJob || this._reliefJob.key !== key) {
      const step = 2, nx = Math.ceil((b.x1 - b.x0) / step) + 1, nz = Math.ceil((b.z1 - b.z0) / step) + 1, H = new Float32Array(nx * nz), job = this._reliefJob = { key };
      let j = 0;
      const run = () => {
        if (this._reliefJob !== job) return;
        const t0 = performance.now();
        while (j < nz && performance.now() - t0 < 6) { for (let i = 0; i < nx; i++) H[j * nx + i] = this.groundAt(b.x0 + i * step, b.z0 + j * step); j++; }
        if (j < nz) { setTimeout(run, 16); return; }
        this._reliefJob = null;
        const K = 3, cv = document.createElement("canvas");
        cv.width = Math.round((b.x1 - b.x0) * K); cv.height = Math.round((b.z1 - b.z0) * K);
        const c = cv.getContext("2d");
        const at = (x, z) => H[Math.min(nz - 1, Math.max(0, Math.round((z - b.z0) / step))) * nx + Math.min(nx - 1, Math.max(0, Math.round((x - b.x0) / step)))];
        relief(c, at, b, x => (x - b.x0) * K, z => (z - b.z0) * K, { step, every: 1.5, shade: 0.9 });
        // (and its edges faded out over the last fifty metres, so the hills don't stop at a ruled line)
        c.globalCompositeOperation = "destination-in";
        const F = 50 * K, W = cv.width, Hh = cv.height, fade = (x0, y0, x1, y1) => { const g = c.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "#000"); return g; };
        const m = document.createElement("canvas"); m.width = W; m.height = Hh; const mc = m.getContext("2d");
        mc.fillStyle = "#000"; mc.fillRect(0, 0, W, Hh); mc.globalCompositeOperation = "destination-in";
        for (const [x0, y0, x1, y1] of [[0, 0, F, 0], [W, 0, W - F, 0], [0, 0, 0, F], [0, Hh, 0, Hh - F]]) { mc.fillStyle = fade(x0, y0, x1, y1); mc.fillRect(0, 0, W, Hh); }
        c.drawImage(m, 0, 0); c.globalCompositeOperation = "source-over";
        this._relief = { cv, b, key };
      };
      run();
    }
    return this._relief || null;
  }
  mapTreeGrid() {
    if (this._treeGrid && !this._gridDirty) return this._treeGrid;
    this._gridDirty = false;
    const g = new Map();
    for (const t of this.mapTrees) { if (t.gone) continue; const k = Math.floor(t.x / 20) + "," + Math.floor(t.z / 20); let l = g.get(k); if (!l) g.set(k, l = []); l.push(t); }
    return this._treeGrid = g;
  }
  mapLabels(c, X, Z, S, set) {
    const L = (text, wx, wz, dy, size) => { if (seen(set, wx, wz)) label(c, text, X(wx), Z(wz) + dy, size); };
    L((G.town && G.town.w === this && G.town.S.name) || "The Clearing", CLEARING.x, CLEARING.z, CLEARING.r * S + 14, 15);
    for (const col of this.colonies || []) label(c, col.name, X(col.x), Z(col.z) + col.r * S + 12, 14);
    if (this.cave && this.cave.found && this.cave.mouthAt && !this.cave.inside) label(c, "the cave", X(this.cave.mouthAt.x), Z(this.cave.mouthAt.z) + 16, 12);
    L("the road north-east", -40, -120, 0, 13);
    L("The old woods", 70, -200, 0, 18);
    L("to Hamburg", 0, 40, 0, 14);
    for (const br of this.branches) { const e = br.pts[br.pts.length - 1]; if (br.fork.sign) L("to " + br.fork.sign[1], e.x, e.z, 11, 11); }
    if (this.burner) L("the charcoal burner", this.burner.camp.x, this.burner.camp.z, 14, 12);
    if (this.huntOpen) L("the deer ride", HUNT.x, HUNT.z, 0, 12);
    L("the pond", POND.x, POND.z, POND.r * S + 12, 11);
    // the tribes' camps: a little banner in each one's colour, and the lord's name
    if (this.tribes && !(this.cave && this.cave.inside)) for (const k of this.tribes.list()) {
      const px = X(k.x), py = Z(k.z), col = "#" + k.colour.toString(16).padStart(6, "0");
      c.save(); c.strokeStyle = "#3a2a1a"; c.lineWidth = 1.6; c.beginPath(); c.moveTo(px, py + 6); c.lineTo(px, py - 9); c.stroke();
      c.fillStyle = col; c.beginPath(); c.moveTo(px, py - 9); c.lineTo(px + 9, py - 6); c.lineTo(px, py - 3); c.closePath(); c.fill(); c.stroke(); c.restore();
      label(c, k.name.replace(/^the /, ""), px, py + 17, 11);
      label(c, k.offer ? `${k.lord}: men for hire` : k.lord, px, py + 29, 9);
    }
    // the raiders' camps: a red cross, known to the settlement whether you've been there or not
    if (this.camps && !(this.cave && this.cave.inside)) for (const k of this.camps.list()) {
      const px = X(k.x), py = Z(k.z);
      c.save(); c.strokeStyle = k.cleared ? "rgba(90, 70, 50, 0.6)" : "#9a2e22"; c.lineWidth = 2.4;
      c.beginPath(); c.moveTo(px - 5, py - 5); c.lineTo(px + 5, py + 5); c.moveTo(px + 5, py - 5); c.lineTo(px - 5, py + 5); c.stroke(); c.restore();
      label(c, k.cleared ? "an empty camp" : "raiders' camp", px, py + 15, 11);
    }
  }
  get mapTitle() { return this.cave && this.cave.inside ? "The Cave" : "The Road North-East"; }
  get mapBounds() {
    if (this.cave && this.cave.inside) { const b = this.cave.b; return { x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1 }; }
    // the road's country — and as far again as your settlements, the ground you've claimed and the camps near them reach
    const b = { x0: -90, x1: 110, z0: -350, z1: 60 };
    const take = (x, z, r) => { b.x0 = Math.min(b.x0, x - r); b.x1 = Math.max(b.x1, x + r); b.z0 = Math.min(b.z0, z - r); b.z1 = Math.max(b.z1, z + r); };
    for (const c of this.colonies || []) take(c.x, c.z, c.r + 40);
    const S = G.town && G.town.w === this ? G.town.S : null;
    for (const l of (S && S.lobes) || []) for (const [x, z] of l.poly || []) take(x, z, 25);
    for (const k of this.camps ? this.camps.list() : []) take(k.x, k.z, 30);
    for (const k of this.tribes ? this.tribes.list() : []) take(k.x, k.z, 30);
    for (const k of ["x0", "z0"]) b[k] = Math.floor(b[k] / 10) * 10;
    for (const k of ["x1", "z1"]) b[k] = Math.ceil(b[k] / 10) * 10;
    // (a bigger country: the sheet and its fog drawn again to fit)
    const key = `${b.x0},${b.x1},${b.z0},${b.z1}`;
    if (key !== this._mbKey) { if (this._mbKey) this._mapDirty = this._gridDirty = true; this._mbKey = key; }
    return b;
  }
  // gentle hills, flattened where the road runs and in the clearing
  // the ground, and the pads dug level into it for buildings: inside a pad its own height, and round it a bank
  // sloping back up (or down) to the ground as it was
  heightAt(x, z) {
    // (the pond frozen over: you stand on the ice, not on its bed)
    if (this.pond && this.pond.frozen && Math.abs(x - POND.x) < POND.r * 1.4 && Math.abs(z - POND.z) < POND.r * 1.4 && pondK(x, z) < 1.02) return Math.max(this.groundAt(x, z), this.pondLevel + 0.02);
    const h = this.groundAt(x, z);
    const P = this.pads; if (!P || !P.length) return h;
    let out = h;
    for (const p of P) {
      if (x < p.x0 || x > p.x1 || z < p.z0 || z > p.z1) continue;
      const dx = x - p.x, dz = z - p.z, lx = Math.abs(dx * p.c - dz * p.s), lz = Math.abs(dx * p.s + dz * p.c);
      const d = Math.max(lx - p.hw, lz - p.hd);
      if (d <= 0) return p.y;
      if (d < p.bank) { const k = d / p.bank, e = k * k * (3 - 2 * k); out = p.y + (out - p.y) * e; }
    }
    return out;
  }
  // a building's pad: the ground under it cut (or made up) to one level, y, with a bank a couple of metres wide round it
  addPad(key, x, z, ry, w, d, y, bank = 2.2) {
    this.pads ??= []; this.padKeys ??= new Map();
    if (this.padKeys.has(key)) { const o = this.padKeys.get(key); if (Math.abs(o.y - y) < 0.01 && o.x === x && o.z === z && o.ry === ry && o.hw === w / 2) return; this.pads.splice(this.pads.indexOf(o), 1); }
    const hw = w / 2, hd = d / 2, r = Math.hypot(hw, hd) + bank;
    const p = { key, x, z, ry, c: Math.cos(ry), s: Math.sin(ry), hw, hd, y, bank, x0: x - r, x1: x + r, z0: z - r, z1: z + r };
    this.pads.push(p); this.padKeys.set(key, p);
    this.dirtyGround = this.dirtyGround ? { x0: Math.min(this.dirtyGround.x0, p.x0), x1: Math.max(this.dirtyGround.x1, p.x1), z0: Math.min(this.dirtyGround.z0, p.z0), z1: Math.max(this.dirtyGround.z1, p.z1) } : { x0: p.x0, x1: p.x1, z0: p.z0, z1: p.z1 };
  }
  // the terrain made again where pads have been dug: its points lowered (or raised) to them, the cut faces bare earth
  reshapeGround() {
    const D = this.dirtyGround; if (!D || !this.terrain) return; this.dirtyGround = null;
    const geo = this.terrain.geometry, pos = geo.attributes.position, col = geo.attributes.color;
    const earth = new THREE.Color(0x4a3a2a), c = new THREE.Color();
    for (let t = 0; t < pos.count; t += 3) {
      let inside = false;
      for (let k = 0; k < 3; k++) { const x = pos.getX(t + k), z = pos.getZ(t + k); if (x >= D.x0 && x <= D.x1 && z >= D.z0 && z <= D.z1) { inside = true; break; } }
      if (!inside) continue;
      let moved = 0;
      for (let k = 0; k < 3; k++) {
        const x = pos.getX(t + k), z = pos.getZ(t + k), y0 = pos.getY(t + k), y = this.heightAt(x, z);
        if (Math.abs(y - y0) > 0.01) { pos.setY(t + k, y); moved = Math.max(moved, Math.abs(y - this.groundAt(x, z))); }
      }
      // (a face dug more than a hand's depth shows the earth)
      if (moved > 0.15) for (let k = 0; k < 3; k++) { c.setRGB(col.getX(t + k), col.getY(t + k), col.getZ(t + k)).lerp(earth, Math.min(0.75, moved * 0.5)); col.setXYZ(t + k, c.r, c.g, c.b); }
    }
    pos.needsUpdate = true; col.needsUpdate = true; smoothNormals(geo); geo.computeBoundingSphere();
  }
  // the ground as it lies, before anyone dug into it
  // the road's own level: the ground under it evened out over some metres either side, as a cart track is worn — the
  // hills kept, the lumps gone (taken straight from the ground under it, it rose and fell by 5 to 20 cm every few
  // metres, and you bobbed along it). Between two of its points, the level between theirs, so there's no step.
  roadLevel(rd, x, z) {
    const pts = rd.branch ? rd.branch.pts : this.road; if (!pts || !pts.length) return this.rawAt(rd.x, rd.z);
    const key = rd.branch ? "_y" : "_roadY";
    let Y = pts[key];
    if (!Y) {
      const raw = pts.map(p => this.rawAt(p.x, p.z)), n = raw.length;
      // (the window by distance, about six metres each side, twice over for a gentle curve)
      const smooth = a => { const out = new Array(n); for (let i = 0; i < n; i++) { let sum = 0, c = 0, d = 0;
        for (let j = i; j >= 0 && d <= 6; j--) { sum += a[j]; c++; if (j > 0) d += Math.hypot(pts[j].x - pts[j - 1].x, pts[j].z - pts[j - 1].z); }
        d = 0; for (let j = i + 1; j < n; j++) { d += Math.hypot(pts[j].x - pts[j - 1].x, pts[j].z - pts[j - 1].z); if (d > 6) break; sum += a[j]; c++; }
        out[i] = sum / c; } return out; };
      let ys = smooth(smooth(raw));
      // (a fork leaves the road at the road's own level, and comes to its own over its first dozen metres: smoothed
      //  apart, the two met at a step a quarter of a metre high)
      if (rd.branch) { const p0 = pts[0], m = this.roadDist(p0.x, p0.z), off = this.roadLevel(m, p0.x, p0.z) - ys[0];
        let d = 0; for (let i = 0; i < n; i++) { if (i) d += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); const f = clamp(1 - d / 12, 0, 1); ys[i] += off * f * f * (3 - 2 * f); } }
      Y = Object.defineProperty(pts, key, { value: ys, enumerable: false, configurable: true })[key];
    }
    const i = rd.i, a = pts[i], j = i + 1 < pts.length ? i + 1 : i - 1, b = pts[j];
    if (!b || j < 0) return Y[i];
    const ex = b.x - a.x, ez = b.z - a.z, L2 = ex * ex + ez * ez || 1, t = clamp(((x - a.x) * ex + (z - a.z) * ez) / L2, 0, 1);
    return Y[i] + (Y[j] - Y[i]) * t;
  }
  groundAt(x, z) {
    if (this.cave && this.cave.holds(x, z)) return this.cave.floorAt(x, z);
    let h = this.rawAt(x, z);
    const rd = this.road ? (this.branches ? this.anyRoadDist(x, z) : this.roadDist(x, z)) : null;
    const dc = Math.hypot(x - CLEARING.x, z - CLEARING.z);
    const flatC = clamp((dc - CLEARING.r + 4) / 14, 0, 1);
    const clearingH = this._ch ?? (this._ch = this.rawAt(CLEARING.x, CLEARING.z));
    if (rd) {
      const k = clamp((rd.d - 2) / 8, 0, 1);
      const roadH = this.roadLevel(rd, x, z);
      h = roadH + (h - roadH) * k;
    }
    h = clearingH + (h - clearingH) * flatC;
    // the pond: its bed scooped out under the water, and the bank drawn down to meet it
    if (this.pondLevel !== undefined && Math.abs(x - POND.x) < POND.r * 2.8 && Math.abs(z - POND.z) < POND.r * 2.8) {
      const k = pondK(x, z), L = this.pondLevel;
      if (k < 1) h = Math.min(h, L - 0.12 - 1.35 * (1 - k * k));
      else if (k < 2.1) { const e = (k - 1) / 1.1, s = e * e * (3 - 2 * e); h = Math.min(h, L + 0.06 + (h - L - 0.06) * s); }
    }
    // the brook's bed, a little below its water; its banks drawn down to meet it
    const bq = this.brook && this.brookAt(x, z);
    if (bq && bq.d < 4) {
      const W = bq.w, L = bq.y;
      if (bq.pool && bq.d < W) h = Math.min(h, L - 0.08 - 0.45 * (1 - (bq.d / W) ** 2));
      else { const e = Math.min(1, Math.max(0, bq.d - W * 0.5) / (4 - W * 0.5)), s = e * e * (3 - 2 * e); h = Math.min(h, L + 0.05 + Math.max(0, h - L - 0.05) * s); }
    }
    return h;
  }
  // the lie of the land: the long swells, and over them rounded hills, a few sharp ridges and hollows, and small humps
  rawAt(x, z) {
    const swell = Math.sin(x * 0.021) * 2.2 + Math.cos(z * 0.017) * 2.6 + Math.sin((x + z) * 0.043) * 0.9 + Math.cos(x * 0.09 - z * 0.07) * 0.35;
    const hills = (vnoise(x / 55, z / 55) - 0.5) * 7.5;
    const ridge = (1 - Math.abs(vnoise(x / 38 + 11, z / 38 - 7) * 2 - 1)) ** 2 * 3.2 - 1.2;
    const bumps = (vnoise(x / 12 - 3, z / 12 + 5) - 0.5) * 1.1;
    return swell + hills + ridge + bumps;
  }
  roadDist(x, z) {
    let best = Infinity, bi = 0;
    const R = this.road;
    // coarse then fine
    for (let i = 0; i < R.length; i += 8) { const d = (R[i].x - x) ** 2 + (R[i].z - z) ** 2; if (d < best) { best = d; bi = i; } }
    for (let i = Math.max(0, bi - 8); i < Math.min(R.length, bi + 9); i++) { const d = (R[i].x - x) ** 2 + (R[i].z - z) ** 2; if (d < best) { best = d; bi = i; } }
    return { d: Math.sqrt(best), i: bi, t: bi / (R.length - 1), x: R[bi].x, z: R[bi].z };
  }
  // the nearest of the road and its forks: {d, x, z, branch} (branch is null on the road itself)
  // which fork leads to the cave, and where its mouth is: at the end of the track nearest the clearing that isn't the
  // charcoal burner's, well off the main road and clear of the deer ride
  caveBranch() {
    if (this._caveBr !== undefined) return this._caveBr;
    let best = null;
    for (const br of this.branches || []) {
      if (br.n === 3) continue;
      const pts = br.pts, e = pts[pts.length - 1], p = pts[pts.length - 7], l = Math.hypot(e.x - p.x, e.z - p.z) || 1, dx = (e.x - p.x) / l, dz = (e.z - p.z) / l;
      const x = e.x + dx * 6, z = e.z + dz * 6;
      if (Math.hypot(x - HUNT.x, z - HUNT.z) < HUNT.r + 6 || Math.hypot(x - CLEARING.x, z - CLEARING.z) < CLEARING.r + 14 || this.roadDist(x, z).d < 14) continue;
      const score = Math.hypot(br.at.x - CLEARING.x, br.at.z - CLEARING.z);
      if (!best || score < best.score) best = { x, z, ry: Math.atan2(-dx, -dz), n: br.n, score };
    }
    return (this._caveBr = best || { x: CLEARING.x + 70, z: CLEARING.z, ry: -Math.PI / 2, n: -1 });
  }
  anyRoadDist(x, z) {
    const m = this.roadDist(x, z);
    // (measured squared, with nothing made until the end, and a fork whose bounds are further off than the nearest
    //  point yet found passed over whole: this was asked for every height in the woods, and took over a second of a
    //  chapter's building)
    let bh = m.d, bd = m.d * m.d, bb = null, bi = m.i, bx = m.x, bz = m.z;
    for (const b of this.branches || []) {
      const P = b.pts; if (!P.length) continue;
      let q = b._bounds;
      if (!q || q.n !== P.length) { q = b._bounds = { n: P.length, x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity }; for (const p of P) { q.x0 = Math.min(q.x0, p.x); q.x1 = Math.max(q.x1, p.x); q.z0 = Math.min(q.z0, p.z); q.z1 = Math.max(q.z1, p.z); } }
      const ox = x < q.x0 ? q.x0 - x : x > q.x1 ? x - q.x1 : 0, oz = z < q.z0 ? q.z0 - z : z > q.z1 ? z - q.z1 : 0;
      if (ox * ox + oz * oz > bd * (1 + 1e-9)) continue;
      for (let i = 0; i < P.length; i++) {
        const p = P[i], dx = p.x - x, dz = p.z - z, d = dx * dx + dz * dz;
        // (the squares only to pass over what's plainly further; the nearest decided by the distance itself, as it always
        //  was, so where two points sit on one another the same one wins)
        if (d > bd * (1 + 1e-9)) continue;
        const h = Math.hypot(dx, dz); if (h < bh) { bh = h; bd = d; bb = b; bi = i; bx = p.x; bz = p.z; }
      }
    }
    return { d: bh, x: bx, z: bz, branch: bb, i: bi };
  }
  // how far along the road you are, 0 to 1
  progress(x = G.player.pos.x, z = G.player.pos.z) { return this.roadDist(x, z).t; }
  constrain(p) {
    if (this.cave && this.cave.holds(p.x, p.z)) return;
    const dc = Math.hypot(p.x - CLEARING.x, p.z - CLEARING.z);
    const rd = this.anyRoadDist(p.x, p.z);
    // inside the clearing you go where you like; its edge holds you, except where the road leaves it
    if (dc < CLEARING.r + 10) return;
    // and once you live here (a bow, or a settlement), the whole forest round it is yours to walk, a long way out
    if (this.huntOpen || this.settled) {
      const R = CLEARING.r + ROAM;
      if (dc < R) return;
      if (dc < R + 6 && rd.d > 14) { const k = R / dc; p.x = CLEARING.x + (p.x - CLEARING.x) * k; p.z = CLEARING.z + (p.z - CLEARING.z) * k; return; }
    }
    if (dc < CLEARING.r + 12 && rd.d > 14) { const k = (CLEARING.r + 10) / dc; p.x = CLEARING.x + (p.x - CLEARING.x) * k; p.z = CLEARING.z + (p.z - CLEARING.z) * k; return; }
    const lim = 14;
    if (rd.d > lim) { const k = lim / rd.d; p.x = rd.x + (p.x - rd.x) * k; p.z = rd.z + (p.z - rd.z) * k; if (!this._warned || G.time - this._warned > 8) { this._warned = G.time; this.onTooFar && this.onTooFar(); } }
    if (!rd.branch && rd.i < 3 && p.z > this.road[0].z) p.z = this.road[0].z;
    // a wrong track is barred a few steps in, unseen; only the ones the story opens can be walked
    if (rd.branch && !this.openTracks.has(rd.branch.n) && rd.i > 5) {
      const q = rd.branch.pts[5];
      p.x = q.x + (p.x - rd.x); p.z = q.z + (p.z - rd.z);
      if (!this._barred || G.time - this._barred > 6) { this._barred = G.time; this.onBarred && this.onBarred(rd.branch.n); }
    }
  }

  buildClearing() {
    const root = this.root, C = CLEARING, r = rng(88);
    const y0 = this.heightAt(C.x, C.z);
    this.cy = y0;
    // a patch of ash where the cabin burned
    const ash = new THREE.Mesh(new THREE.CircleGeometry(5.5, 20), mat(0x3a3530, { surface: "none" }));
    ash.rotation.x = -Math.PI / 2; ash.position.set(CABIN.x, y0 + 0.03, CABIN.z); ash.receiveShadow = true;
    root.add(ash); this.ash = ash; ash.visible = false;   // (the burned cabin brings its own: see logcabin.js)

    // ---- the burned cabin ----
    this.burned = new THREE.Group();
    const bb = new Builder();
    const charred = [0x1e1a17, 0x2a2420, 0x332b25, 0x241f1b];
    const logs = (len, n, x, z, ry, burntTo) => {
      for (let i = 0; i < n; i++) {
        const l = len * (i < burntTo ? 1 : r.range(0.3, 0.9));
        const off = (len - l) / 2 * (r() < 0.5 ? -1 : 1);
        bb.add(new THREE.CylinderGeometry(0.17, 0.17, l, 7), r.pick(charred), x + Math.cos(ry) * off, 0.17 + i * 0.3, z - Math.sin(ry) * off, Math.PI / 2, ry + Math.PI / 2, 0);
      }
    };
    // cabin local frame: 5 wide (x), 6 deep (z), front at +z
    const cw = 5, cd = 6;
    const place = (lx, lz) => { const c = Math.cos(CABIN.ry), s = Math.sin(CABIN.ry); return [CABIN.x + lx * c + lz * s, CABIN.z - lx * s + lz * c]; };
    let [x, z] = place(0, -cd / 2); logs(cw, 6, x, z, CABIN.ry, 3);
    [x, z] = place(-cw / 2, 0); logs(cd, 5, x, z, CABIN.ry + Math.PI / 2, 2);
    [x, z] = place(cw / 2, 0); logs(cd, 3, x, z, CABIN.ry + Math.PI / 2, 1);
    [x, z] = place(-1.6, cd / 2); logs(1.8, 4, x, z, CABIN.ry, 2);
    [x, z] = place(1.6, cd / 2); logs(1.8, 2, x, z, CABIN.ry, 1);
    // fallen roof beams, leaning in
    for (let i = 0; i < 5; i++) {
      const [bx, bz] = place(r.range(-1.8, 1.8), r.range(-2, 2));
      bb.add(new THREE.CylinderGeometry(0.12, 0.14, r.range(2.5, 4.5), 6), r.pick(charred), bx, 0.6, bz, r.range(0.8, 1.3), r() * TAU, r.range(-0.3, 0.3));
    }
    // corner posts
    for (const [lx, lz, h] of [[-2.5, -3, 2.4], [2.5, -3, 1.4], [-2.5, 3, 1.9], [2.5, 3, 0.8]]) { const [px, pz] = place(lx, lz); bb.box(0.26, h, 0.26, px, h / 2, pz, 0x1a1614); }
    // the stone chimney, which fire does not take
    const [chx, chz] = place(-1.2, -3.3); bb.box(1.2, 4.2, 0.9, chx, 2.1, chz, 0x6a6660, CABIN.ry, 0.06);
    const bm = bb.build(); bm.position.y = y0; this.burned.add(bm);
    const ruinModel = modelCopy("cabin_burned");
    if (ruinModel) { bm.visible = false; ruinModel.scene.position.set(CABIN.x, y0, CABIN.z); ruinModel.scene.rotation.y = CABIN.ry; this.burned.add(ruinModel.scene); }
    root.add(this.burned);
    this.burnedCols = [];
    {
      const c = Math.cos(CABIN.ry), s = Math.sin(CABIN.ry);
      const wall = (lx0, lz0, lx1, lz1, h) => {
        const n = Math.ceil(Math.hypot(lx1 - lx0, lz1 - lz0) / 0.5);
        for (let i = 0; i <= n; i++) {
          const lx = lx0 + (lx1 - lx0) * i / n, lz = lz0 + (lz1 - lz0) * i / n;
          this.burnedCols.push(this.col.addCircle(CABIN.x + lx * c + lz * s, CABIN.z - lx * s + lz * c, 0.28, y0 + h));
        }
      };
      wall(-2.5, -3, 2.5, -3, 3); wall(-2.5, -3, -2.5, 3, 3); wall(2.5, -3, 2.5, 3, 3); wall(-2.5, 3, -0.7, 3, 3); wall(0.7, 3, 2.5, 3, 3);
      this.cabinFrame = { c, s };
    }

    // ---- the rebuilt cabin (hidden until it is) ----
    this.cabin = new THREE.Group();
    const cb = new Builder();
    const logC = [0x8a6440, 0x7a5634, 0x946a44];
    const wallLogs = (len, n, lx, lz, along, skip) => {
      for (let i = 0; i < n; i++) {
        if (skip && skip(i)) continue;
        const [px, pz] = place(lx, lz);
        cb.add(new THREE.CylinderGeometry(0.18, 0.18, len, 8), r.pick(logC), px, 0.18 + i * 0.33, pz, Math.PI / 2, CABIN.ry + (along ? Math.PI / 2 : 0), 0, 1, 1, 1, 0.05);
      }
    };
    wallLogs(cw + 0.5, 8, 0, -cd / 2, true);
    wallLogs(cd + 0.5, 8, -cw / 2, 0, false);
    wallLogs(cd + 0.5, 8, cw / 2, 0, false);
    wallLogs(1.9, 8, -1.55, cd / 2, true); wallLogs(1.9, 8, 1.55, cd / 2, true);
    const [lx, lz] = place(0, cd / 2); cb.add(new THREE.CylinderGeometry(0.18, 0.18, 1.4, 8), 0x8a6440, lx, 2.35, lz, Math.PI / 2, CABIN.ry + Math.PI / 2, 0);
    cb.add(new THREE.CylinderGeometry(0.18, 0.18, 1.4, 8), 0x8a6440, lx, 2.68, lz, Math.PI / 2, CABIN.ry + Math.PI / 2, 0);
    // roof
    const roof = prismGeo(cw + 0.2, 2.2, cd + 0.2, 0.55);
    cb.add(roof, 0x5a4636, CABIN.x, 2.72, CABIN.z, 0, CABIN.ry, 0);
    // gables filled with planks
    const [chx2, chz2] = place(-1.2, -3.3); cb.box(1.2, 5.6, 0.9, chx2, 2.8, chz2, 0x6a6660, CABIN.ry, 0.06);
    // the door they hewed
    const [dx, dz] = place(0, cd / 2 + 0.05);
    cb.box(1.1, 2.1, 0.12, dx, 1.05, dz, 0x6a4a2e, CABIN.ry);
    for (const yy of [0.4, 1.7]) cb.box(1.1, 0.12, 0.05, dx + Math.sin(CABIN.ry) * 0.07, yy, dz + Math.cos(CABIN.ry) * 0.07, 0x4a3420, CABIN.ry);
    const cm = cb.build(); cm.position.y = y0; this.cabin.add(cm);
    // a cabin made in Blender, if there is one, stands in for this one
    const cabinModel = modelCopy("cabin");
    if (cabinModel) { cm.visible = false; cabinModel.scene.position.set(CABIN.x, y0, CABIN.z); cabinModel.scene.rotation.y = CABIN.ry; this.cabin.add(cabinModel.scene); cabinModel.scene.add(chinking()); this.cabinChimney = new THREE.Object3D(); this.cabinChimney.position.set(-1.2, 5.8, -3.41); cabinModel.scene.add(this.cabinChimney); }
    // the door hangs on its own hinge in the model, so it can be swung
    this.cabinY = y0;
    this.doorNode = cabinModel ? cabinModel.scene.getObjectByName("door") : null; this.cabinModelOn = !!cabinModel;
    this.doorBase = this.doorNode ? this.doorNode.rotation.y : 0;
    this.doorA = 0; this.doorOpen = false;
    // a window with light in it, for the last evening
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.6, 0.06), MAT.lit);
    const [wx, wz] = place(cw / 2 + 0.2, 0.5); win.position.set(wx, y0 + 1.5, wz); win.rotation.y = CABIN.ry + Math.PI / 2;
    this.cabin.add(win);
    // (the model has its own window, in the right-hand wall: the candlelight is set back in that, and only seen from
    // outside after dark — from inside, or by day, it is an open window)
    if (cabinModel) { win.geometry = new THREE.BoxGeometry(WINDOW.w, WINDOW.y1 - WINDOW.y0, 0.02); const [x2, z2] = place(2.55, WINDOW.z); win.position.set(x2, y0 + (WINDOW.y0 + WINDOW.y1) / 2, z2); this.winPane = win; }
    this.cabin.visible = false;
    root.add(this.cabin);

    // ---- the chopping block, with an axe left in it ----
    const blk = new Builder();
    // (a chopping bench, as the woods' people made them: a half-log hewn flat on top, the round under, standing on four
    //  splayed legs pegged into it, its top scored with old cuts — no round of trunk that could be taken for a stump,
    //  and no crate either)
    { const TOP = 0.55, half = new THREE.CylinderGeometry(0.23, 0.24, 0.92, 12, 1, false, Math.PI, Math.PI);
      blk.add(half, 0x5e4229, BLOCK.x, TOP - 0.012, BLOCK.z, 0, 0, Math.PI / 2, 1, 1, 1, 0.05);
      blk.box(0.92, 0.024, 0.46, BLOCK.x, TOP, BLOCK.z, 0xa88a62, 0, 0.04);
      for (let k = 0; k < 5; k++) blk.box(0.012, 0.012, 0.3 + (k % 2) * 0.08, BLOCK.x - 0.16 + k * 0.075, TOP + 0.013, BLOCK.z + (k % 3 - 1) * 0.03, 0x6a4f34, 0.3 + k * 0.25);
      const leg = new THREE.CylinderGeometry(0.035, 0.045, 0.62, 6);
      for (const a of [-1, 1]) for (const b of [-1, 1]) blk.add(leg, 0x6b5640, BLOCK.x + a * 0.36, 0.27, BLOCK.z + b * 0.15, -b * 0.28, 0, a * 0.18, 1, 1, 1, 0.08); }
    // a sawbuck beside it: two X-frames of rough poles, pegged where they cross and joined by a rail, a log lying in
    //  their V's ready for the saw (not four straight posts under a plank)
    { const pole = new THREE.CylinderGeometry(0.042, 0.05, 1.3, 7), X0 = BLOCK.x + 1.3;
      for (const s of [-0.62, 0.62]) for (const a of [-0.52, 0.52]) blk.add(pole, 0x6b5640, X0 + s, 0.56, BLOCK.z, a, 0, 0, 1, 1, 1, 0.08);
      blk.add(pole, 0x64503a, X0, 0.56, BLOCK.z, 0, 0, Math.PI / 2, 0.9, 1.05, 0.9);
      const log = new THREE.CylinderGeometry(0.13, 0.14, 1.7, 10), end = new THREE.CylinderGeometry(0.125, 0.125, 0.012, 10);
      blk.add(log, 0x4c3c2c, X0 + 0.05, 0.83, BLOCK.z, 0, 0, Math.PI / 2, 1, 1, 1, 0.06);
      for (const e of [-1, 1]) blk.add(end, 0xb48e62, X0 + 0.05 + e * 0.856, 0.83, BLOCK.z, 0, 0, Math.PI / 2); }
    const bm2 = blk.build(); bm2.position.y = y0; root.add(bm2);
    // (collider tops are heights in the world, and the clearing stands well above nought)
    this.col.addCircle(BLOCK.x, BLOCK.z, 0.45, this.heightAt(BLOCK.x, BLOCK.z) + 0.55);
    this.col.addRect(BLOCK.x + 1.3, BLOCK.z, 1.8, 0.8, this.heightAt(BLOCK.x + 1.3, BLOCK.z) + 0.9);
    this.blockAxe = new THREE.Group();
    const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.75, 6), mat(0x6a4a30)); haft.position.y = 0.3; this.blockAxe.add(haft);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.12, 0.17), mat(0x585c62, { metalness: 0.8, roughness: 0.42 })); head.position.set(0, -0.05, 0.05); this.blockAxe.add(head);
    this.blockAxe.position.set(BLOCK.x, y0 + 0.64, BLOCK.z); this.blockAxe.rotation.set(0.5, 0.8, 0.15);
    root.add(this.blockAxe);
    // a door, once one is hewn, leans on the sawhorse
    this.doorProp = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.1, 0.12), mat(0x7a5634));
    this.doorProp.position.set(BLOCK.x + 1.3, y0 + 1.0, BLOCK.z - 0.55); this.doorProp.rotation.x = 0.25; this.doorProp.visible = false;
    root.add(this.doorProp);

    // ---- the stack, which grows as logs are carried to it ----
    this.stack = new THREE.Group(); root.add(this.stack);
    this.stackN = -1; this.setStack(0);
    this.stackCol = this.col.addRect(STACK.x, STACK.z, 1.6, 2.6, this.heightAt(STACK.x, STACK.z) + 0.5);

    // ---- a fire ring ----
    const fr = new Builder();
    // (the stones round it: a real ring of fire-blackened stones, scanned — or built ones if it can't be had)
    { const pit = realMany("firepit", [{ x: FIRE.x, y: this.heightAt(FIRE.x, FIRE.z) - 0.06, z: FIRE.z, ry: 0.4, s: 1.0 }], { shadow: true });
      if (pit) root.add(pit); else for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; fr.add(rockGeo(0.2), 0x6a6660, FIRE.x + Math.cos(a) * 0.65, 0.1, FIRE.z + Math.sin(a) * 0.65, i, i, 0, 1, 0.8, 1, 0.1); } }
    // (the wood in the fire: split lengths crossed over the embers, their bark charred black, their ends glowing; and
    //  the two logs to sit on, real bark and sawn ends, see makeLogs)
    { const H = Math.PI / 2;
      const burn = makeLogs([0, 1, 2, 3].map(i => ({ x: FIRE.x, y: 0.1 + i * 0.03, z: FIRE.z, len: 0.85, r: 0.065, dir: "x", ry: i * 0.8 + H })), 31, "char"); burn.position.y = y0; root.add(burn);
      const seats = makeLogs([{ x: FIRE.x - 1.9, y: 0.2, z: FIRE.z + 0.3, len: 1.8, r: 0.2, dir: "x", ry: 0.3 + H }, { x: FIRE.x + 1.9, y: 0.2, z: FIRE.z + 0.4, len: 1.8, r: 0.2, dir: "x", ry: -0.3 + H }], 37); seats.position.y = y0; root.add(seats); }
    const fm = fr.build(); fm.position.y = y0; root.add(fm);
    this.col.addCircle(FIRE.x, FIRE.z, 0.7, this.heightAt(FIRE.x, FIRE.z) + 0.4);
    this.fire = null;

    // ---- the ring of trees you can fell ----
    this.fellable = [];
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * TAU + r.range(-0.05, 0.05);
      const d = C.r + r.range(2, 12);
      const tx = C.x + Math.cos(a) * d, tz = C.z + Math.sin(a) * d;
      // leave the road's mouth open
      if (this.roadDist(tx, tz).d < 5) continue;
      const h = r.range(8, 12);
      const sm = modelCopy("spruce");
      let g;
      if (sm) { g = new THREE.Group(); sm.scene.scale.setScalar(h / 10); sm.scene.rotation.y = r() * TAU; g.add(sm.scene); }
      else g = makeSpruce(h, i * 7 + 1);
      const ty = this.heightAt(tx, tz);
      g.position.set(tx, ty - 0.1, tz);
      root.add(g);
      ownGrainAll(g); fadeLimbs(g);
      const t = { g, x: tx, z: tz, y: ty, h, hp: 4, state: "up", angle: a, col: this.col.addCircle(tx, tz, 0.32, ty + 12), fall: 0, claimed: null };
      if (sm) t.ringOwn = sm.scene;
      this.fellable.push(t);
    }
    this.buildRingInst(root);
  }
  // the ring drawn as one: while a tree of it stands untouched it's an instance of the two meshes every spruce is made of
  // (its bark and its needles), and its own copy is hidden; struck, falling, felled or cleared, its own copy takes over.
  // (forty-odd trees were two draws each, and two more for their shadows)
  buildRingInst(root) {
    this.ringInst = null;
    const all = this.fellable.filter(t => t.ringOwn); if (all.length < 4) return;
    root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const lists = all.map(t => { const a = []; t.ringOwn.traverse(o => { if (o.isMesh) a.push(o); }); return a; }), first = lists[0];
    if (!first.length || !lists.every(a => a.length === first.length && a.every((o, k) => o.geometry === first[k].geometry && o.material === first[k].material && !o.isSkinnedMesh))) return;
    all.forEach((t, i) => { t.ringM = lists[i].map(o => new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)); t._prox = undefined; });
    // (in six arcs round the clearing, each its own instances, so the trees behind you aren't drawn: the ring was made
    //  in order round it)
    const ARCS = 6, per = Math.ceil(all.length / ARCS), groups = [];
    for (let a = 0; a < all.length; a += per) {
      const trees = all.slice(a, a + per);
      const ims = first.map(o => { const im = new THREE.InstancedMesh(o.geometry, o.material, trees.length); im.castShadow = o.castShadow; im.receiveShadow = o.receiveShadow; im.name = o.name + "_ring"; for (let i = 0; i < trees.length; i++) im.setMatrixAt(i, ZERO); root.add(im); return im; });
      trees.forEach((t, i) => { t.ringI = i; });
      groups.push({ ims, trees });
    }
    this.ringInst = groups;
    this.syncRingInst();
  }
  syncRingInst() {
    if (!this.ringInst) return;
    for (const R of this.ringInst) {
      let dirty = false;
      for (const t of R.trees) {
        const prox = t.state === "up" && t.g.visible && t.g.parent != null && !t.g.rotation.x && !t.g.rotation.z;
        if (prox === t._prox) continue;
        t._prox = prox; dirty = true; t.ringOwn.visible = !prox;
        R.ims.forEach((im, k) => im.setMatrixAt(t.ringI, prox ? t.ringM[k] : ZERO));
      }
      if (dirty) for (const im of R.ims) { im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); }
    }
  }
  // ---- the settlement grows: a ring of the forest past the edge becomes trees to fell ----
  // ring k runs from CLEARING.r + 14 + (k - 1) * RING to CLEARING.r + 14 + k * RING. The same trees every time, in the same order,
  // so a saved list of felled trees still means the same ones.
  clearRing(k) {
    this.ringsDone ??= new Set();
    if (this.ringsDone.has(k)) return this.fellable.filter(t => t.ring === k);
    this.ringsDone.add(k);
    const r0 = CLEARING.r + 14 + (k - 1) * RING, r1 = r0 + RING, out = [];
    const touched = new Set();
    for (const s of this.forest) {
      const d = Math.hypot(s.x - CLEARING.x, s.z - CLEARING.z);
      if (d < r0 || d >= r1) continue;
      // one already taken for felling by hand: it belongs to the ring now
      if (s.adopted) { if (s.adopted.state !== "gone") { s.adopted.ring = k; out.push(s.adopted); } continue; }
      if (s.gone) continue;
      if (this.anyRoadDist(s.x, s.z).d < 5) continue;
      const t = this.adopt(s, touched); t.ring = k; out.push(t);
    }
    for (const m of touched) m.instanceMatrix.needsUpdate = true;
    return out;
  }
  // ground marked out beyond the edge (a polygon, [[x, z], ...]): every tree on it becomes one to fell, tagged with the claim
  clearArea(poly, tag) {
    const xs = poly.map(p => p[0]), zs = poly.map(p => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const out = [], touched = new Set();
    for (const s of this.forest) {
      if (s.x < x0 || s.x > x1 || s.z < z0 || s.z > z1 || !inPoly(poly, s.x, s.z)) continue;
      if (s.adopted) { if (s.adopted.state !== "gone") { s.adopted.lobe = tag; out.push(s.adopted); } continue; }
      if (s.gone) continue;
      if (this.anyRoadDist(s.x, s.z).d < 5) continue;
      const t = this.adopt(s, touched); t.lobe = tag; out.push(t);
    }
    // (and the trees already standing in the clearing's own ring that fall inside it)
    for (const t of this.fellable) if (!t.lobe && !t.wild && (t.state === "up" || t.state === "shake") && inPoly(poly, t.x, t.z) && !out.includes(t)) { t.lobe = tag; out.push(t); }
    for (const m of touched) m.instanceMatrix.needsUpdate = true;
    return out;
  }
  // the forest taken away round a spot, for good (a cave's mouth, a new clearing): no trees, no stumps
  // (keep(x, z): any to be left standing)
  clearScenery(x, z, r, road = null, keep = null) {
    const touched = new Set();
    for (const s of this.forest) {
      if (s.gone) continue;
      if (Math.hypot(s.x - x, s.z - z) > r && !(road && road(s.x, s.z))) continue;
      if (keep && keep(s.x, s.z)) continue;
      s.gone = true;
      for (const [m, i] of s.slots || []) { m.setMatrixAt(i, ZERO); touched.add(m); }
      if (s.col) s.col.disabled = true;
      if (s._mi != null && this.mapTrees[s._mi]) this.mapTrees[s._mi].gone = true;
    }
    for (const t of this.fellable) if ((t.state === "up" || t.state === "shake") && (Math.hypot(t.x - x, t.z - z) <= r || (road && road(t.x, t.z)))) { t.g.visible = false; t.state = "gone"; t.col.disabled = true; t.dug = true; }
    for (const m of touched) m.instanceMatrix.needsUpdate = true;
    this._mapDirty = this._gridDirty = true;
  }
  // a scenery tree, as a group of its own: each of its pieces in the forest (the near, full ones) copied out as a
  // one-tree instance of the same shape, stuff and tint — so when it becomes a tree you can fell, it doesn't change
  pieces(s) {
    const near = (s.slots || []).filter(([m]) => !m.userData.far);
    if (!near.length) return null;
    // (merged, one mesh to a material — crown and trunk — rather than a mesh to every tier: an adopted tree drew
    // eight times over, and the woodcutters adopt dozens of them)
    const byMat = new Map(), M = new THREE.Matrix4(), C = new THREE.Color(), inv = new THREE.Matrix4().makeTranslation(-s.x, -(s.y - 0.1), -s.z), N = new THREE.Matrix3(), v = new THREE.Vector3();
    const sway = [s.y - 0.2, s.h, (s.x * 0.37 + s.z * 0.61) % 6.283];
    for (const [m, i] of near) {
      m.getMatrixAt(i, M);
      if (M.elements[0] === 0 && M.elements[5] === 0) continue;       // (already gone)
      M.premultiply(inv); N.getNormalMatrix(M);
      if (m.instanceColor) m.getColorAt(i, C); else C.setRGB(1, 1, 1);
      const g = m.geometry.userData.base || m.geometry, P = g.attributes.position, Nn = g.attributes.normal, Cl = g.attributes.color, Ix = g.index;
      let b = byMat.get(m.material); if (!b) byMat.set(m.material, b = { p: [], n: [], c: [], s: [], i: [] });
      const o = b.p.length / 3;
      for (let k = 0; k < P.count; k++) {
        v.fromBufferAttribute(P, k).applyMatrix4(M); b.p.push(v.x, v.y, v.z);
        v.fromBufferAttribute(Nn, k).applyMatrix3(N).normalize(); b.n.push(v.x, v.y, v.z);
        b.c.push((Cl ? Cl.getX(k) : 1) * C.r, (Cl ? Cl.getY(k) : 1) * C.g, (Cl ? Cl.getZ(k) : 1) * C.b);
        b.s.push(...sway);
      }
      if (Ix) for (let k = 0; k < Ix.count; k++) b.i.push(o + Ix.getX(k)); else for (let k = 0; k < P.count; k++) b.i.push(o + k);
    }
    if (!byMat.size) return null;
    const grp = new THREE.Group();
    for (const [mat, b] of byMat) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(b.p, 3)); geo.setAttribute("normal", new THREE.Float32BufferAttribute(b.n, 3));
      geo.setAttribute("color", new THREE.Float32BufferAttribute(b.c, 3)); geo.setAttribute("aSway", new THREE.Float32BufferAttribute(b.s, 3));
      geo.setIndex(b.i); geo.computeBoundingSphere(); geo.userData.sway = sway;
      const one = new THREE.Mesh(geo, mat); one.castShadow = true; one.receiveShadow = true;
      grp.add(one);
    }
    return grp;
  }
  // a scenery tree becomes one you can fell: the instance goes, and a tree of its own stands where it stood
  adopt(s, touched) {
    // (read the tree out of the forest before it goes: its own pieces, placed and tinted as they were)
    const same = this.pieces(s);
    s.gone = true;
    // (on the map it's drawn as a tree of its own now, while it stands)
    if (s._mi != null && this.mapTrees[s._mi]) { this.mapTrees[s._mi].gone = true; this._mapDirty = this._gridDirty = true; }
    for (const [m, i] of s.slots || []) { m.setMatrixAt(i, ZERO); if (touched) touched.add(m); else m.instanceMatrix.needsUpdate = true; }
    if (s.col) s.col.disabled = true;
    let g = same;
    if (!g) {
      const model = modelCopy(s.kind) || modelCopy("spruce");
      if (model) { g = new THREE.Group(); model.scene.scale.setScalar(s.h / 10); model.scene.rotation.y = s.rot; g.add(model.scene); }
      else g = makeSpruce(s.h, Math.floor(s.x * 7));
    }
    g.position.set(s.x, s.y - 0.1, s.z);
    this.root.add(g); ownGrainAll(g); fadeLimbs(g);
    const t = { g, x: s.x, z: s.z, y: s.y, h: s.h, hp: s.kind === "birch" ? 3 : 4, state: "up", angle: Math.atan2(s.z - CLEARING.z, s.x - CLEARING.x), col: s.col && !s.col.disabled ? s.col : this.col.addCircle(s.x, s.z, s.kind === "birch" ? 0.24 : 0.32, s.y + 12), fall: 0, claimed: null, src: s };
    s.adopted = t;
    this.fellable.push(t);
    return t;
  }
  // any tree in the forest can be felled: the one in front of you, within an axe's reach, is taken up
  // for felling as you swing at it (it isn't saved as felled — it grows back in time, out of sight)
  adoptNear(pl, reach = 2.4) {
    if (!this.forest) return null;
    const f = pl.forward();
    let best = null, bd = reach;
    for (const t of this.fellable) {
      if (t.state !== "up" && t.state !== "shake") continue;
      const dx = t.x - pl.pos.x, dz = t.z - pl.pos.z, d = Math.hypot(dx, dz);
      if (d < bd && (dx * f.x + dz * f.z) / d > 0.45) bd = d;
    }
    for (const s of this.forest) {
      if (s.gone) continue;
      const dx = s.x - pl.pos.x, dz = s.z - pl.pos.z;
      if (Math.abs(dx) > bd || Math.abs(dz) > bd) continue;
      const d = Math.hypot(dx, dz);
      if (d < bd && (dx * f.x + dz * f.z) / d > 0.45) { bd = d; best = s; }
    }
    if (!best) return null;
    const t = this.adopt(best); t.wild = true;
    return t;
  }
  // a felled tree grows back after a while, out of sight (the town keeps its own count; this is for the chapters before it)
  regrowTick(dt) {
    if (!this.fellable) return;
    const pl = G.player;
    for (const t of this.fellable) {
      // (the town keeps its own count of its trees; a wild one grows back the same everywhere)
      if (t.state !== "gone" || t.ring || (G.town && !t.wild)) { t.goneFor = 0; continue; }
      t.goneFor = (t.goneFor || 0) + dt;
      if (t.goneFor < 240 || Math.hypot(pl.pos.x - t.x, pl.pos.z - t.z) < 18) continue;
      if (t.stump) { this.root.remove(t.stump); t.stump = null; }
      if (G.town && G.town.dropStump) G.town.dropStump(t);
      G.clearNotch && G.clearNotch(t);
      t.g.visible = true; t.g.rotation.set(0, 0, 0); t.state = "up"; t.hp = 4; t.col.disabled = false; t.claimed = null; t.goneFor = 0;
      if (!t.wild) this.onRegrow && this.onRegrow(this.fellable.indexOf(t));
    }
  }
  // the charcoal burner's camp, where his track ends: a kiln smoking under its turf, his hut, his wood
  buildBurner(br) {
    const r = rng(417), root = this.root;
    const e = br.pts[br.pts.length - 1], e2 = br.pts[br.pts.length - 6];
    const ang = Math.atan2(e.x - e2.x, e.z - e2.z);             // the way the track was going
    const fx = Math.sin(ang), fz = Math.cos(ang), rx = Math.cos(ang), rz = -Math.sin(ang);
    const at = (a, b) => [e.x + fx * a + rx * b, e.z + fz * a + rz * b];
    const H = (x, z) => this.heightAt(x, z);
    const b = new Builder();
    // (a turn that points a thing's +Y along n, as the builder takes it; and a rod from one point to another)
    const BOXG = new THREE.BoxGeometry(1, 1, 1);
    const _qq = new THREE.Quaternion(), _ee = new THREE.Euler(), UPV = new THREE.Vector3(0, 1, 0), _nn = new THREE.Vector3();
    const along = (nx, ny, nz) => { _qq.setFromUnitVectors(UPV, _nn.set(nx, ny, nz).normalize()); _ee.setFromQuaternion(_qq, "YXZ"); return [_ee.x, _ee.y, _ee.z]; };
    const rod = (x0, y0, z0, x1, y1, z1, r0, r1, color) => { const L = Math.hypot(x1 - x0, y1 - y0, z1 - z0); b.add(new THREE.CylinderGeometry(r1, r0, L, 6), color, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, ...along(x1 - x0, y1 - y0, z1 - z0)); };
    // the ground: soot and ash trodden in, in blotches, fading out into the forest floor at the edges
    const [px, pz] = at(5, 0);
    {
      const cv = document.createElement("canvas"); cv.width = cv.height = 256;
      const x = cv.getContext("2d");
      for (let i = 0; i < 70; i++) {
        const a = r() * TAU, d = Math.sqrt(r()) * 100, cx = 128 + Math.cos(a) * d, cy = 128 + Math.sin(a) * d, rr = 18 + r() * 40;
        const g = x.createRadialGradient(cx, cy, 0, cx, cy, rr);
        const k = 0.55 * (1 - d / 125);
        g.addColorStop(0, `rgba(${r() < 0.3 ? "70,64,58" : "28,24,22"},${k})`); g.addColorStop(1, "rgba(28,24,22,0)");
        x.fillStyle = g; x.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
      }
      const geo = new THREE.PlaneGeometry(24, 24, 24, 24); geo.rotateX(-Math.PI / 2);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) p.setY(i, H(px + p.getX(i), pz + p.getZ(i)) + 0.04);
      geo.computeVertexNormals();
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      const soot = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 }));
      soot.position.set(px, 0, pz); soot.receiveShadow = true; root.add(soot);
    }
    // the clamp: a beehive of stacked billets under a skin of turf and earth, a smoke-hole at its crown and vents
    // round its flanks glowing where the fire inside shows through
    const [kx, kz] = at(6, 3.5), ky = H(kx, kz);
    // one mound, a squat dome of earth and turf: its skin lumpy where the sods lie, green turf in patches over brown earth,
    // and its foot following the ground wherever the ground slopes
    const RD = 2.7, HD = 2.15;
    const domeR = y => RD * Math.sqrt(Math.max(0, 1 - (y / HD) ** 2));
    const domeN = (a, y) => { const rr = domeR(y); return [Math.cos(a) * rr / (RD * RD), y / (HD * HD), Math.sin(a) * rr / (RD * RD)]; };
    const onSkin = (a, y, out = 0) => { const n = domeN(a, y), l = Math.hypot(...n), rr = domeR(y); return { x: kx + Math.cos(a) * rr + n[0] / l * out, y: H(kx + Math.cos(a) * rr, kz + Math.sin(a) * rr) + y + n[1] / l * out, z: kz + Math.sin(a) * rr + n[2] / l * out, n: [n[0] / l, n[1] / l, n[2] / l] }; };
    {
      const geo = new THREE.SphereGeometry(1, 36, 14, 0, TAU, 0, Math.PI / 2), pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
      const earth = new THREE.Color(0x4a3e2e), turf = [new THREE.Color(0x46502e), new THREE.Color(0x3a4628), new THREE.Color(0x55573a)], c = new THREE.Color();
      const noise = (x, z) => Math.sin(x * 3.1 + z * 1.7) * 0.5 + Math.sin(x * 1.3 - z * 2.9 + 1.2) * 0.5;
      for (let k = 0; k < pos.count; k++) {
        const ux = pos.getX(k), uy = pos.getY(k), uz = pos.getZ(k);
        const wx = kx + ux * RD, wz = kz + uz * RD, lump = (noise(wx * 2.2, wz * 2.2) * 0.09 + noise(wz * 4.1, wx * 3.3) * 0.04) * Math.min(1, uy * 6);
        // (the foot of it rests on the ground where it is, not on a level floor)
        const g = H(wx, wz);
        pos.setXYZ(k, ux * (RD + lump), g + uy * HD + lump * uy - 0.04, uz * (RD + lump));
        const pk = (noise(wx * 1.6 + 7, wz * 1.6) + 1) / 2;
        c.copy(pk > 0.42 ? turf[k % 3] : earth); if (uy > 0.93) c.copy(earth).multiplyScalar(0.7);   // (bare and sooty round the smoke-hole)
        col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
      }
      geo.setAttribute("color", new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }));
      m.position.set(kx, 0, kz); m.castShadow = true; m.receiveShadow = true; root.add(m);
    }
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, p0 = onSkin(a, HD - 0.08, -0.05); rod(p0.x, p0.y, p0.z, p0.x + Math.cos(a) * 0.15, p0.y + 0.45, p0.z + Math.sin(a) * 0.15, 0.035, 0.025, 0x3a2c20); }   // sticks round the smoke-hole
    // vents round its flanks: dark holes in the turf, the fire's glow just showing in each
    const glowM = new THREE.MeshBasicMaterial({ color: 0xff6a20 });
    this.burnerGlow = [];
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * TAU + 0.3, y = 0.4 + (i % 2) * 0.3, q = onSkin(a, y, 0.01);
      const hole = new THREE.Mesh(new THREE.CircleGeometry(0.15, 10), new THREE.MeshBasicMaterial({ color: 0x0c0806 }));
      hole.position.set(q.x, q.y, q.z); hole.lookAt(q.x + q.n[0], q.y + q.n[1], q.z + q.n[2]); root.add(hole);
      const g = new THREE.Mesh(new THREE.CircleGeometry(0.08, 10), glowM.clone()); const o = onSkin(a, y, 0.02);
      g.position.set(o.x, o.y, o.z); g.lookAt(o.x + q.n[0], o.y + q.n[1], o.z + q.n[2]); root.add(g); this.burnerGlow.push(g);
    }
    // a ladder leant up its side: two rails from the ground to the shoulder of it, and the rungs between them
    { const la = Math.atan2(fx, fz) + 0.6 + Math.PI, ca = Math.cos(la), sa = Math.sin(la);
      const foot = { x: kx + ca * (RD + 0.8), z: kz + sa * (RD + 0.8) }, fy = H(foot.x, foot.z), top = onSkin(la, 1.6, 0.08);
      const side = [-sa, ca];
      for (const s2 of [-0.22, 0.22]) rod(foot.x + side[0] * s2, fy, foot.z + side[1] * s2, top.x + side[0] * s2, top.y + 0.3, top.z + side[1] * s2, 0.035, 0.03, 0x7a6248);
      for (let i = 1; i <= 7; i++) { const t = i / 8, x = foot.x + (top.x - foot.x) * t, y = fy + (top.y + 0.3 - fy) * t, z = foot.z + (top.z - foot.z) * t;
        rod(x - side[0] * 0.22, y, z - side[1] * 0.22, x + side[0] * 0.22, y, z + side[1] * 0.22, 0.022, 0.022, 0x8a7258); } }
    { const [wx0, wz0] = at(9.5, 5.5), wy0 = H(wx0, wz0);
      for (let i = 0; i < 6; i++) b.add(new THREE.CylinderGeometry(0.04, 0.05, 1.6, 5), 0x5a4432, wx0 + fx * (i - 2.5) * 0.7, wy0 + 0.8, wz0 + fz * (i - 2.5) * 0.7);
      for (let j = 0; j < 7; j++) b.box(4.0, 0.07, 0.07, wx0, wy0 + 0.25 + j * 0.19, wz0, j % 2 ? 0x7a6650 : 0x6a5640, ang + Math.PI / 2, 0.05); }
    // the next clamp, half built: a ring of billets standing on end, leaning in round a centre pole
    { const [cx, cz] = at(13, 0.5), cy = H(cx, cz);
      b.add(new THREE.CylinderGeometry(0.07, 0.08, 2.6, 6), 0x6a5440, cx, cy + 1.3, cz);
      for (let ring = 0; ring < 3; ring++) for (let i = 0, n = 10 + ring * 7; i < n; i++) {
        const a = i / n * TAU + ring * 0.2, d = 0.35 + ring * 0.42;
        b.add(new THREE.CylinderGeometry(0.075, 0.085, 1.25, 6), r.pick([0x8a6a48, 0x7a5c3e, 0x9a7a52]), cx + Math.cos(a) * d, cy + 0.6, cz + Math.sin(a) * d, Math.sin(a) * 0.18 * (ring + 1) * 0.5, 0, -Math.cos(a) * 0.18 * (ring + 1) * 0.5);
      }
      this.col.addCircle(cx, cz, 1.4, cy + 1.5); }
    // his hut: a forest hut of the kind charcoal burners kept here — a ridge pole on crossed poles at either end, two
    // roofs of bark slabs coming down to the ground, a gable of upright split logs at each end and the door in the one
    // toward the fire, and sods heaped along the eaves against the draught
    const [hx, hz] = at(9, -3.5), hy = H(hx, hz);
    { const da = Math.atan2(px - hx, pz - hz), dx = Math.sin(da), dz = Math.cos(da), sx = Math.cos(da), sz = -Math.sin(da);
      const L = 3.4, Wd = 1.7, Hr = 2.5, slope = Math.hypot(Wd, Hr), tilt = Math.atan2(Hr, Wd);
      const P2 = (a, w, y = 0) => [hx + dx * a + sx * w, hy + y, hz + dz * a + sz * w];     // (along, across, up)
      // the roofs: strips of bark, each a little different, overlapping down the length
      for (const side of [-1, 1]) for (let k = 0; k < 7; k++) {
        const a = -L / 2 + (k + 0.5) * L / 7, [x, y, z] = P2(a, side * Wd / 2, Hr / 2);
        b.add(BOXG, r.pick([0x5a4632, 0x4e3c2c, 0x64503a]), x, y, z, 0, da, -side * tilt, slope + 0.12, 0.07, L / 7 + 0.04, 0.06);
      }
      // the ridge pole, and the crossed poles at each end standing up past it
      { const [x0, y0, z0] = P2(-L / 2 - 0.35, 0, Hr + 0.04), [x1, y1, z1] = P2(L / 2 + 0.35, 0, Hr + 0.04); rod(x0, y0, z0, x1, y1, z1, 0.07, 0.07, 0x6a5440); }
      for (const a of [-L / 2 - 0.05, L / 2 + 0.05]) for (const side of [-1, 1]) {
        const [x0, y0, z0] = P2(a, side * Wd * 1.04, 0), [x1, y1, z1] = P2(a, -side * 0.32, Hr + 0.45); rod(x0, y0, z0, x1, y1, z1, 0.06, 0.045, 0x5e4a38);
      }
      // the gables: upright split logs, cut to the slope of the roof; a doorway in the front one
      for (const [a, door] of [[L / 2 - 0.04, true], [-L / 2 + 0.04, false]]) {
        for (let w = -Wd + 0.16; w <= Wd - 0.15; w += 0.21) {
          if (door && Math.abs(w) < 0.42) continue;
          const h = Hr * (1 - Math.abs(w) / Wd) - 0.05, [x, , z] = P2(a, w);
          b.add(new THREE.CylinderGeometry(0.1, 0.11, h, 6), r.pick([0x6a5440, 0x5e4a38, 0x735a42]), x, hy + h / 2, z, 0, da, 0, 1.12, 1, 0.6, 0.06);
        }
        // (and boards behind the logs, a hand inside them, so no light comes through between: the gable is shut)
        const tri = new THREE.Shape(), ow = Wd - 0.05;
        tri.moveTo(-ow, 0); if (door) { tri.lineTo(-0.42, 0); tri.lineTo(-0.42, 1.6); tri.lineTo(0.42, 1.6); tri.lineTo(0.42, 0); } tri.lineTo(ow, 0); tri.lineTo(0, Hr - 0.06); tri.closePath();
        const [x, , z] = P2(a - Math.sign(a) * 0.12, 0);
        b.add(new THREE.ExtrudeGeometry(tri, { depth: 0.04, bevelEnabled: false }), 0x3a2c20, x, hy, z, 0, da, 0, 1, 1, 1, 0.04);
      }
      { const [x, y, z] = P2(L / 2 - 0.1, 0, 0.78); b.box(0.84, 1.56, 0.06, x, y, z, 0x120d0a, da); }                  // (the dark of the doorway)
      { const [x, y, z] = P2(L / 2, 0, 1.62); b.box(0.98, 0.1, 0.16, x, y, z, 0x5e4a38, da); }                           // (the lintel)
      // sods along the eaves
      for (const side of [-1, 1]) for (let k = 0; k < 6; k++) { const [x, y, z] = P2(-L / 2 + (k + 0.5) * L / 6, side * (Wd + 0.12), 0.16); b.add(rockGeo(0.3), r.pick([0x4a5230, 0x3e3a2c, 0x46502e]), x, y, z, r(), r(), r(), 1.4, 0.55, 1.0, 0.08); }
    }
    // his fire, a log to sit on, and a kettle on a crane over it
    const [ox, oz] = at(3.2, 1.8), oy = H(ox, oz);
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; b.add(rockGeo(0.16), 0x6a665e, ox + Math.cos(a) * 0.55, oy + 0.08, oz + Math.sin(a) * 0.55, r(), r(), r(), 1, 0.7, 1, 0.08); }
    b.add(new THREE.CylinderGeometry(0.03, 0.03, 1.3, 5), 0x4a3828, ox + 0.6, oy + 0.65, oz);
    b.box(0.9, 0.04, 0.04, ox + 0.15, oy + 1.25, oz, 0x3a3028);
    b.add(new THREE.CylinderGeometry(0.13, 0.11, 0.22, 10), 0x2a2a2c, ox, oy + 0.62, oz);
    rod(ox, oy + 0.73, oz, ox, oy + 1.24, oz, 0.008, 0.008, 0x2a2a2c);          // (the pot-hook)
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; rod(ox + Math.cos(a) * 0.35, oy + 0.06, oz + Math.sin(a) * 0.35, ox - Math.cos(a) * 0.05, oy + 0.16, oz - Math.sin(a) * 0.05, 0.045, 0.04, 0x3a2a1e); }   // (the burning sticks)
    { const em = new THREE.Mesh(new THREE.CircleGeometry(0.3, 10), new THREE.MeshBasicMaterial({ color: 0x8a2a0c })); em.rotation.x = -Math.PI / 2; em.position.set(ox, oy + 0.05, oz); root.add(em); this.burnerGlow.push(em);
      const fl = makeFlame(2.4); fl.position.set(ox, oy + 0.08, oz); root.add(fl); this.flames.push(fl); }
    const [sx2, sz2] = at(2.2, 3.4); b.add(new THREE.CylinderGeometry(0.22, 0.24, 1.8, 8), 0x6a5038, sx2, H(sx2, sz2) + 0.22, sz2, 0, ang, Math.PI / 2);
    // the charcoal: a black heap of it raked out, baskets and sacks of it ready for the buyer
    const [cx3, cz3] = at(5.5, -0.8), cy3 = H(cx3, cz3);
    for (let i = 0; i < 40; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 1.1; b.add(rockGeo(0.12), r.pick([0x141210, 0x1e1a18, 0x262220]), cx3 + Math.cos(a) * d, cy3 + (1.1 - d) * 0.35 + 0.05, cz3 + Math.sin(a) * d, r(), r(), r(), 1, 0.7, 1, 0.1); }
    for (let i = 0; i < 3; i++) { const [bx2, bz2] = at(2.4 + i * 0.7, -2.6), by2 = H(bx2, bz2);
      b.add(new THREE.CylinderGeometry(0.3, 0.24, 0.42, 12, 1, true), 0xa08454, bx2, by2 + 0.21, bz2); b.add(new THREE.TorusGeometry(0.3, 0.025, 4, 14), 0x8a6e44, bx2, by2 + 0.42, bz2, Math.PI / 2, 0, 0);
      for (let k = 0; k < 7; k++) { const a = k / 7 * TAU; b.add(rockGeo(0.09), 0x18140f, bx2 + Math.cos(a) * 0.15, by2 + 0.42, bz2 + Math.sin(a) * 0.15, r(), r(), r()); }
      b.add(rockGeo(0.12), 0x18140f, bx2, by2 + 0.48, bz2); }
    // (sacks of it, in coarse cloth, tied at the neck: not wood)
    { const cloth = new Builder();
      for (let i = 0; i < 3; i++) { const [sx, sz] = at(1.4, -3.4 - i * 0.65), sy = H(sx, sz), sr = r() * 3;
        cloth.add(new THREE.SphereGeometry(0.3, 10, 8), r.pick([0x4c4438, 0x564c3e, 0x40392f]), sx, sy + 0.3, sz, 0, sr, 0, 0.95, 1.15, 0.8, 0.05);   // (black with the charcoal's dust)
        cloth.add(new THREE.CylinderGeometry(0.06, 0.1, 0.14, 8), 0x4c4438, sx, sy + 0.66, sz);
        cloth.add(new THREE.TorusGeometry(0.065, 0.016, 4, 10), 0x4a3a28, sx, sy + 0.64, sz, Math.PI / 2, 0, 0); }
      root.add(cloth.build(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: false }))); }
    // a stack of split wood waiting to be burned, a chopping block with an axe in it, a rake and a shovel
    const [wx, wz] = at(3, -5.5), wy = H(wx, wz);
    root.add(P.logPile(wx, wz, 11, ang, wy));
    const [wx2, wz2] = at(12.5, -2.8);
    root.add(P.logPile(wx2, wz2, 8, ang + 0.4, H(wx2, wz2)));
    const [cx2, cz2] = at(4.5, -1.2), cy2 = H(cx2, cz2);
    b.add(new THREE.CylinderGeometry(0.34, 0.38, 0.55, 10), 0x6a5038, cx2, cy2 + 0.27, cz2);
    b.add(new THREE.CylinderGeometry(0.025, 0.025, 0.7, 5), 0x7a5a3a, cx2 + 0.1, cy2 + 0.75, cz2, 0.5, 0, 0.3); b.box(0.04, 0.16, 0.2, cx2 + 0.24, cy2 + 0.58, cz2 + 0.1, 0x55595e, 0.3);
    b.add(new THREE.CylinderGeometry(0.03, 0.03, 2.2, 6), 0x5a4432, kx - rx * 2.9, ky + 0.9, kz - rz * 2.9, 0.3, 0, 0.2);
    b.box(0.5, 0.05, 0.1, kx - rx * 2.9 + 0.2, ky + 1.95, kz - rz * 2.9, 0x3a3a3c, 0.3);
    b.add(new THREE.CylinderGeometry(0.03, 0.03, 1.6, 6), 0x5a4432, kx - rx * 2.7 + fx * 0.9, ky + 0.75, kz - rz * 2.7 + fz * 0.9, -0.35, 0, 0.1);
    b.box(0.26, 0.32, 0.03, kx - rx * 2.7 + fx * 0.9, ky + 0.12, kz - rz * 2.7 + fz * 0.9 - 0.25, 0x55595e, 0.1);
    root.add(b.build(MAT.rough));
    this.col.addCircle(kx, kz, 2.6, ky + 2); this.col.addCircle(hx, hz, 2.0, hy + 3); this.col.addCircle(wx, wz, 1.2, wy + 1.5); this.col.addCircle(cx2, cz2, 0.4, cy2 + 0.6); this.col.addCircle(wx2, wz2, 1.1, H(wx2, wz2) + 1.4);
    // smoke from the clamp, thin and endless: soft puffs that drift and spread, not balls
    const cv = document.createElement("canvas"); cv.width = cv.height = 64;
    { const x = cv.getContext("2d"), g = x.createRadialGradient(32, 32, 2, 32, 32, 30); g.addColorStop(0, "rgba(255,255,255,0.8)"); g.addColorStop(0.5, "rgba(255,255,255,0.3)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }
    const ptex = new THREE.CanvasTexture(cv), smoke = [];
    for (let i = 0; i < 22; i++) { const m = new THREE.Sprite(skyLit(new THREE.SpriteMaterial({ map: ptex, color: 0xbcb6ac, transparent: true, opacity: 0.25, depthWrite: false }))); m.userData.t = i / 22; root.add(m); smoke.push(m); }
    this.burner = { x: hx + Math.sin(Math.atan2(px - hx, pz - hz)) * 2.7, z: hz + Math.cos(Math.atan2(px - hx, pz - hz)) * 2.7, kiln: { x: kx, y: ky + 2.1, z: kz }, smoke, face: ang + Math.PI, camp: { x: px, z: pz } };
  }
  setStack(n) {
    if (n === this.stackN) return;
    this.stackN = n;
    this.stack.clear();
    // (straight on the ground, with no boards under it)
    if (n > 0) { const p = P.logPile(STACK.x, STACK.z, Math.min(n, 24), 0, 0); p.position.y = this.cy; this.stack.add(p); }
  }
  // let it snow: k is how much lies on the ground, fall is how hard it is still coming down
  setSnow(k, fall = 0) {
    SNOW.value = k; this.snowK = k;
    this.groundTint();
    if (fall > 0 && !this.flakes) {
      const n = 4000, p = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { p[i * 3] = (Math.random() - 0.5) * 60; p[i * 3 + 1] = Math.random() * 30; p[i * 3 + 2] = (Math.random() - 0.5) * 60; }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3));
      // (each flake a soft round dot, not a square: close to the eye, a square one showed as a white tile)
      const cv = document.createElement("canvas"); cv.width = cv.height = 32;
      const cx = cv.getContext("2d"), gr = cx.createRadialGradient(16, 16, 0, 16, 16, 16);
      gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.45, "rgba(255,255,255,0.8)"); gr.addColorStop(1, "rgba(255,255,255,0)");
      cx.fillStyle = gr; cx.fillRect(0, 0, 32, 32);
      this.flakes = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.09, map: new THREE.CanvasTexture(cv), transparent: true, opacity: 0.85, depthWrite: false }));
      this.flakes.frustumCulled = false;
      this.root.add(this.flakes);
    }
    if (this.flakes) { this.flakes.visible = fall > 0; this.flakeFall = fall; }
  }
  // the ground's colour: brighter under snow, darker when the rain has soaked it
  groundTint() {
    if (!this.terrainMat) return;
    // (the ground's green turning with the year: a little fresher in spring, warmer and duller as autumn comes on)
    const T = G.town, yd = T ? ((T.day % 8) + 8) % 8 : 2, k = [-0.5, -0.4, 0, 0.25, 0.6, 0.85, 1, 1][yd];
    this._tintDay = T ? T.day : 0;
    this.terrainMat.color.setRGB(1 + k * 0.12, 1 - k * 0.05, 1 - k * 0.22 + (k < 0 ? k * 0.06 : 0)).lerp(new THREE.Color(1.7, 1.75, 1.85), this.snowK || 0).multiplyScalar(1 - (this.wet || 0) * 0.28 * (1 - (this.snowK || 0)));
  }
  // rain, k from nothing to a downpour; wind slants it
  setRain(k, wind = 0.3) {
    this.rainK = k; this.rainWind = wind;
    if (k > 0 && !this.rain) {
      const n = 3000, p = new Float32Array(n * 6), v = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const x = (Math.random() - 0.5) * 50, y = Math.random() * 24, z = (Math.random() - 0.5) * 50;
        p.set([x, y, z, x, y + 0.5, z], i * 6); v[i] = 0.85 + Math.random() * 0.3;
      }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3));
      this.rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xb4bcc8, transparent: true, opacity: 0.35, depthWrite: false, fog: true }));
      this.rain.frustumCulled = false; this.rain.userData.v = v;
      this.root.add(this.rain);
    }
    if (this.rain) this.rain.visible = k > 0;
  }
  leafFall(dt, col) {
    if (!col && !this.leaves) return;
    if (!this.leaves) {
      const N = 90, g = new THREE.PlaneGeometry(0.07, 0.05);
      this.leaves = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: 0.8 }), N);
      this.leaves.frustumCulled = false; this.leaves.count = N; this.leaves.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3);
      this.leafP = Array.from({ length: N }, () => ({ t: 1, x: 0, y: -99, z: 0, vx: 0, vz: 0, ph: Math.random() * 6 }));
      this.root.add(this.leaves); this._birchT = 0; this._birches = [];
    }
    const p = G.player.pos, M = this._lm || (this._lm = new THREE.Matrix4()), E = this._le || (this._le = new THREE.Euler()), Q = this._lq || (this._lq = new THREE.Quaternion());
    // (the birches near you, looked for now and then)
    if ((this._birchT -= dt) <= 0) { this._birchT = 2; this._birches = this.forest.filter(t => t.kind === "birch" && !t.gone && Math.abs(t.x - p.x) < 25 && Math.abs(t.z - p.z) < 25); }
    const wind = G.windV || { x: 0.4, z: 0.15 };
    this.leaves.visible = true;
    let live = 0;
    for (let i = 0; i < this.leafP.length; i++) {
      const L = this.leafP[i];
      if (L.y < -50 || L.t >= 1) {
        // a new one off a birch, now and then
        if (col && this._birches.length && Math.random() < dt * 1.2) {
          const b = this._birches[Math.floor(Math.random() * this._birches.length)];
          L.x = b.x + (Math.random() - 0.5) * 3; L.z = b.z + (Math.random() - 0.5) * 3; L.y = b.y + b.h * (0.6 + Math.random() * 0.3); L.t = 0; L.ground = this.heightAt(L.x, L.z);
          this.leaves.setColorAt(i, new THREE.Color().copy(col).offsetHSL((Math.random() - 0.5) * 0.04, 0, (Math.random() - 0.5) * 0.12));
          this.leaves.instanceColor.needsUpdate = true;
        } else { M.makeScale(0, 0, 0); this.leaves.setMatrixAt(i, M); continue; }
      }
      // (down slowly, swinging side to side as a leaf does, carried along by the wind; a while on the ground, then gone)
      if (L.y > L.ground + 0.02) { L.ph += dt * 3; L.y -= dt * (0.7 + Math.sin(L.ph) * 0.3); L.x += (wind.x * 0.6 + Math.cos(L.ph) * 0.5) * dt; L.z += (wind.z * 0.6 + Math.sin(L.ph * 0.7) * 0.4) * dt; if (L.y <= L.ground + 0.02) L.y = L.ground + 0.02; }
      else L.t += dt / 25;
      live++;
      E.set(L.y > L.ground + 0.03 ? L.ph : -Math.PI / 2, L.ph * 0.5, Math.sin(L.ph) * 0.8);
      Q.setFromEuler(E); M.compose(new THREE.Vector3(L.x, L.y, L.z), Q, new THREE.Vector3(1, 1, 1)); this.leaves.setMatrixAt(i, M);
    }
    this.leaves.instanceMatrix.needsUpdate = true;
    if (!col && !live) this.leaves.visible = false;
  }
  // mushrooms: in autumn, a day after the rain, clusters of ceps come up on the forest floor near the trees round
  // about you; pick them (F), and they are gone; left, they go over in a day or two
  mushroomsTick(dt) {
    if ((this._mushT = (this._mushT || 0) - dt) > 0) return;
    this._mushT = 4;
    const T = G.town, p = G.player && G.player.pos; if (!T || T.w !== this || !p) return;
    const list = this.mush || (this.mush = []);
    const season = T.season === "autumn" || (T.season === "summer" && T.day % 8 === 3);
    // (gone over, or out of season, or far behind you)
    for (const m of list.slice()) if (!season || T.t - m.born > T.dayLen * 1.6 || Math.hypot(m.x - p.x, m.z - p.z) > 140) this.dropMush(m);
    if (!season || (this.wet || 0) < 0.15 && !this._rainedLately) { if ((this.wet || 0) > 0.4) this._rainedLately = true; return; }
    if ((this.wet || 0) > 0.4) this._rainedLately = true;
    if (list.length >= 10) return;
    for (let tries = 0; tries < 12 && list.length < 10; tries++) {
      const a = Math.random() * Math.PI * 2, r = 22 + Math.random() * 40, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
      if (Math.hypot(x - CLEARING.x, z - CLEARING.z) < CLEARING.r + 8 || this.anyRoadDist(x, z).d < 4 || pondK(x, z) < 1.6) continue;
      const bq = this.brookAt(x, z); if (bq && bq.d < bq.w + 2) continue;
      // (in among the trees)
      if (!this.forest.some(t => !t.gone && Math.abs(t.x - x) < 4 && Math.abs(t.z - z) < 4)) continue;
      const y = this.meshHeightAt(x, z), g = new THREE.Group(), n = 3 + Math.floor(Math.random() * 4);
      for (let i = 0; i < n; i++) {
        const s = 0.6 + Math.random() * 0.8, ox = (Math.random() - 0.5) * 0.6, oz = (Math.random() - 0.5) * 0.6;
        const st = new THREE.Mesh(MUSH.stem, MUSH.stemM); st.scale.setScalar(s); st.position.set(ox, 0.04 * s, oz); g.add(st);
        const cp = new THREE.Mesh(MUSH.cap, MUSH.capM); cp.scale.set(s, s * 0.8, s); cp.position.set(ox, 0.08 * s, oz); cp.rotation.set((Math.random() - 0.5) * 0.3, 0, (Math.random() - 0.5) * 0.3); g.add(cp);
      }
      g.position.set(x, y, z); this.root.add(g);
      const m = { x, z, g, born: T.t, n };
      m.it = this.addInteract({ x, y: y + 0.2, z, reach: 2.2, hold: 1.2, anim: "pick", label: "Pick the ceps",
        use: () => { if (G.packAdd("mushrooms", Math.max(2, Math.round(n * 0.7)), "Ceps") > 0) { UI.hint && UI.hint("Ceps — a good handful.", 2); this.dropMush(m); } } });
      list.push(m);
    }
    // (the first time some come up near you, the guide's page on what the woods give)
    if (!this._toldForage && list.some(m => Math.hypot(m.x - p.x, m.z - p.z) < 25) && G.mode === "play") { this._toldForage = true; G.guide && G.guide("forage"); }
  }
  dropMush(m) { this.root.remove(m.g); this.removeInteract(m.it); const i = this.mush.indexOf(m); if (i >= 0) this.mush.splice(i, 1); }
  // under a roof, or under the ground: no rain or snow falls on you here
  sheltered() {
    const p = G.player && G.player.pos; if (!p) return false;
    return this.insideCabin(p.x, p.z) || !!(this.cave && this.cave.inside);
  }
  // the fire's strength, 0 (out) to 1 (roaring)
  setFire(k) {
    if (!this.fire) return;
    this.fire.scale.setScalar(0.25 + k * 0.85);
    this.fire.userData.flame.base = 9 * k;
    this.fire.visible = k > 0.02;
  }
  lightFire(on = true) {
    if (!on && this.fire) { this.root.remove(this.fire); this.flames.splice(this.flames.indexOf(this.fire), 1); this.lightPool[0].intensity = 0; this.fire = null; return; }
    if (on && !this.fire) {
      const L = this.lightPool[0]; L.intensity = 9; L.distance = 18;
      this.fire = makeFlame(5, L); this.fire.position.set(FIRE.x, this.cy + 0.05, FIRE.z);
      this.fire.userData.flame.base = 9;
      this.fire.userData.flame.dayDim = true;
      this.root.add(this.fire); this.flames.push(this.fire);
    }
  }
  // the brook's course, worked out from the lie of the land: downhill from the pond's outflow with a little momentum,
  // two metres a step, until the ground stops falling; its water falls a little at every step, never rising
  makeBrook() {
    let best = null;
    for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2, r = pondR(a) * 1.15, x = POND.x + Math.cos(a) * r, z = POND.z + Math.sin(a) * r, h = this.rawAt(x, z); if (!best || h < best.h) best = { a, x, z, h }; }
    // (from just inside the shore, so the water runs out of the pond itself)
    const pts = [{ x: POND.x + Math.cos(best.a) * pondR(best.a) * 0.85, z: POND.z + Math.sin(best.a) * pondR(best.a) * 0.85 }];
    let x = best.x, z = best.z, dx = Math.cos(best.a), dz = Math.sin(best.a), lowest = best.h, still = 0;
    for (let i = 0; i < 70 && still < 6; i++) {
      pts.push({ x, z });
      const e = 1.5, gx = this.rawAt(x + e, z) - this.rawAt(x - e, z), gz = this.rawAt(x, z + e) - this.rawAt(x, z - e);
      let nx = -gx, nz = -gz; const l = Math.hypot(nx, nz) || 1;
      dx = dx * 0.72 + nx / l * 0.28; dz = dz * 0.72 + nz / l * 0.28; const l2 = Math.hypot(dx, dz); dx /= l2; dz /= l2;
      x += dx * 2; z += dz * 2;
      const h = this.rawAt(x, z); if (h < lowest - 0.05) { lowest = h; still = 0; } else still++;
    }
    // (back to where it was lowest: that is the hollow it ends in)
    while (pts.length > 3 && this.rawAt(pts[pts.length - 1].x, pts[pts.length - 1].z) > lowest + 0.05) pts.pop();
    // the water's level along it: the pond's, then falling with the ground, a few centimetres a step at least
    let y = this.pondLevel;
    for (const p of pts) { y = Math.min(y - 0.02, this.rawAt(p.x, p.z) - 0.28); p.y = y; }
    // (and how wide: a stream out of the pond, wider and slower in the hollow)
    pts.forEach((p, i) => { p.w = 0.9 + 0.25 * Math.sin(i * 0.7) + (i > pts.length - 4 ? 0.6 : 0); });
    const end = pts[pts.length - 1];
    this.brook = { pts, end: { x: end.x, z: end.z, y: end.y, r: 5.5 }, grid: new Map(),
      box: [Math.min(...pts.map(p => p.x)) - 12, Math.max(...pts.map(p => p.x)) + 12, Math.min(...pts.map(p => p.z)) - 12, Math.max(...pts.map(p => p.z)) + 12] };
    // (which stretches pass near each 8 m square, for finding the nearest quickly)
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      for (let gx = Math.floor((Math.min(a.x, b.x) - 6) / 8); gx <= Math.floor((Math.max(a.x, b.x) + 6) / 8); gx++)
        for (let gz = Math.floor((Math.min(a.z, b.z) - 6) / 8); gz <= Math.floor((Math.max(a.z, b.z) + 6) / 8); gz++) { const k = gx + "," + gz; if (!this.brook.grid.has(k)) this.brook.grid.set(k, []); this.brook.grid.get(k).push(i); }
    }
  }
  // the nearest of the brook to x, z: how far (d), its water level there (y), its half-width (w); or null if it's nowhere near
  brookAt(x, z) {
    const B = this.brook; if (!B || x < B.box[0] || x > B.box[1] || z < B.box[2] || z > B.box[3]) return null;
    const E = B.end, de = Math.hypot(x - E.x, z - E.z);
    // (no pool at its end any more: the brook runs out into the boggy hollow and soaks away — one pond in the woods)
    let best = null; void de;
    const list = B.grid.get(Math.floor(x / 8) + "," + Math.floor(z / 8)); if (!list) return best;
    for (const i of list) {
      const a = B.pts[i], b = B.pts[i + 1], vx = b.x - a.x, vz = b.z - a.z, L2 = vx * vx + vz * vz;
      const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / (L2 || 1)));
      const d = Math.hypot(x - (a.x + vx * t), z - (a.z + vz * t));
      if (!best || d < best.d) best = { d, y: a.y + (b.y - a.y) * t, w: a.w + (b.w - a.w) * t };
    }
    return best;
  }
  // the height of the ground as it is drawn (its flat facets between the grid's points), which a thin thing laid on it
  // must follow — the analytic height can be a hand above or below a facet
  meshHeightAt(x, z) {
    const T = this.tGrid; if (!T) return this.heightAt(x, z);
    const gx = (x - T.x0) / T.cell, gz = (z - T.z0) / T.cell, ix = Math.max(0, Math.min(T.n - 2, Math.floor(gx))), iz = Math.max(0, Math.min(T.n - 2, Math.floor(gz)));
    const fx = gx - ix, fz = gz - iz, H = T.h, a = H[ix + T.n * iz], b = H[ix + T.n * (iz + 1)], c = H[ix + 1 + T.n * (iz + 1)], d = H[ix + 1 + T.n * iz];
    return fx + fz <= 1 ? a + (d - a) * fx + (b - a) * fz : c + (b - c) * (1 - fx) + (d - c) * (1 - fz);
  }
  // how deep the water is at x, z — the pond's, or the brook's
  waterDepth(x, z) {
    let d = this.pond ? this.pond.depthAt(x, z) : 0;
    const b = this.brookAt(x, z); if (b && b.d < b.w) d = Math.max(d, b.pool ? b.y - this.heightAt(x, z) : 0.18);
    return Math.max(0, d);
  }
  // the cabin's own frame: across (x) and back-to-door (z), to the world and back
  cabinToWorld(lx, lz) { const { c, s } = this.cabinFrame; return [CABIN.x + lx * c + lz * s, CABIN.z - lx * s + lz * c]; }
  worldToCabin(x, z) { const { c, s } = this.cabinFrame, dx = x - CABIN.x, dz = z - CABIN.z; return [dx * c - dz * s, dx * s + dz * c]; }
  // what is underfoot, for the sound of it
  surfaceAt(x, z) {
    if (this.insideCabin(x, z)) return "wood";
    if (this.pondLevel !== undefined && pondK(x, z) < 1 && this.heightAt(x, z) < this.pondLevel) return "water";
    { const b = this.brookAt(x, z); if (b && b.d < b.w) return "water"; }
    if (G.town && G.town.pathAt && G.town.pathAt(x, z)) return G.town.tierLevel >= 3 ? "stone" : "dirt";
    if (SNOW.value > 0.4) return "snow";
    if (this.anyRoadDist(x, z).d < 1.6) return "dirt";
    if (Math.hypot(x - CLEARING.x, z - CLEARING.z) < CLEARING.r + 3) return "grass";
    return "leaves";
  }
  insideCabin(x, z) { if (!this.cabinUp) return false; const [lx, lz] = this.worldToCabin(x, z); return Math.abs(lx) < 2.35 && Math.abs(lz) < 2.9; }
  showCabin() {
    this.burned.visible = false; this.cabin.visible = true;
    // a dark board under the floor, so no grass shows between the planks or at the foot of the walls (to the walls'
    //  middles, under the bottom logs: any wider and it showed outside them as a black ledge round the cabin)
    if (!this.underFloor) {
      this.underFloor = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.05, 6.1), mat(0x241a12, { surface: "none" }));
      this.underFloor.position.set(CABIN.x, this.cabinY - 0.01, CABIN.z); this.underFloor.rotation.y = CABIN.ry; this.root.add(this.underFloor);
    }
    this.underFloor.visible = true;
    // the door they hewed is hung on the cabin now, not lying by the block
    if (this.doorProp) this.doorProp.visible = false;
    // the ash is swept and trodden in; the forest floor shows through again
    this.ash.visible = false;
    for (const c of this.burnedCols) c.disabled = true;
    if (this.cabinUp) return;
    this.cabinUp = true;
    // no snow under the roof (the room itself: the walls stand inside the log ends that cross at the corners, and a box
    //  out to those ends left a bright green strip of summer grass round the cabin in the snow)
    ROOFED.value.set(CABIN.x, CABIN.z, CABIN.ry, 1); ROOFSIZE.value.set(2.54, 3.09, this.cabinY + 2.7);
    // walls of logs you can walk between: the doorway is the only way in
    const circle = (lx, lz, r, h = 3) => { const [x, z] = this.cabinToWorld(lx, lz); return this.col.addCircle(x, z, r, this.cabinY + h); };
    const wall = (lx0, lz0, lx1, lz1) => {
      const n = Math.ceil(Math.hypot(lx1 - lx0, lz1 - lz0) / 0.45);
      for (let i = 0; i <= n; i++) circle(lx0 + (lx1 - lx0) * i / n, lz0 + (lz1 - lz0) * i / n, 0.28);
    };
    wall(-2.55, -3.05, 2.55, -3.05); wall(-2.55, -3.05, -2.55, 3.05); wall(2.55, -3.05, 2.55, 3.05);
    wall(-2.55, 3.05, -0.95, 3.05); wall(0.95, 3.05, 2.55, 3.05);
    circle(-1.2, -3.6, 0.6);                                                  // the chimney, outside
    for (const lx of [-1.65, -1.2, -0.75]) circle(lx, -2.35, 0.34, 1.3);        // the hearth, in
    // the door itself, when it is shut
    this.doorCols = [-0.45, 0, 0.45].map(lx => circle(lx, 3.05, 0.26));
    const [dx, dz] = this.cabinToWorld(0, 3.05);
    this.addInteract({ x: dx, y: this.cabinY + 1.2, z: dz, reach: 2.1, label: () => this.doorOpen ? "Close the door" : "Open the door", use: () => this.setCabinDoor(!this.doorOpen) });
    // a lamp's worth of light inside, and a fire in the hearth when it is lit
    const [lx, lz] = this.cabinToWorld(0.3, -0.2);
    this.homeLight = new THREE.PointLight(0xffc48a, 0, 7.5, 1.4); this.homeLight.position.set(lx, this.cabinY + 2.3, lz); this.root.add(this.homeLight);
    this.setFurniture(null);
    this.buildFireplace();   // (the hearth is there from the first, lit or not)
  }
  setCabinDoor(open, silent = false) {
    if (open === this.doorOpen) return;
    this.doorOpen = open;
    for (const c of this.doorCols || []) c.disabled = open;
    if (!silent) AUDIO.door(open);
    if (silent) this.doorA = open ? 1 : 0;
  }
  // the fireplace in the cabin's back wall: a stone hearth, jambs and an oak mantel round a sooty firebox, its breast
  // going up into the chimney; iron dogs with the logs across them, and a crane with the kettle swung over the fire
  // (in the log cabin it stands against the back wall, under the stone chimney outside; in the house, against the
  //  front of the brick stack that comes up through the floor, between the kitchen range and the door)
  fireSpot() { return (this.homeTier || 1) >= 2 && this.cabinUp ? { CX: -1.0, ZB: -2.06, W: 0.7 } : { CX: -1.2, ZB: -2.62, W: 0.95 }; }
  buildFireplace(again = false) {
    if (!this.cabinFrame) return;
    const spot = this.fireSpot(), key = JSON.stringify(spot);
    if (this.fireplace && !again && this.fireKey === key) return;
    if (this.fireplace) { this.root.remove(this.fireplace); this.fireplace = null; }
    this.fireKey = key;
    // (in the log cabin, field stone and an oak beam: see logcabin.js)
    if ((this.homeTier || 1) < 2) {
      const g = buildHearth(spot.CX, spot.ZB); g.position.set(CABIN.x, this.cabinY, CABIN.z); g.rotation.y = CABIN.ry; this.fireplace = g; this.root.add(g);
      // (on the beam over it, and about it: a candlestick, a pewter plate stood up against the stones, a goblet and a bowl; a
      //  pail and a basket by the wall, the copper pan on its nail — scanned, CC0: Poly Haven)
      const put = (k, x, y, z, ry = 0, s = 1, rx = 0) => { const m = modelCopy(k); if (!m) return; m.scene.position.set(x, y, z); m.scene.rotation.set(rx, ry, 0, "YXZ"); m.scene.scale.setScalar(s); g.add(m.scene); };
      const X = spot.CX, Z = spot.ZB, M = 1.2; put("prop_candlestick", X - 0.74, M, Z + 0.68); put("prop_plate", X + 0.5, M + 0.12, Z + 0.66, 0.1, 1, 1.25); put("prop_goblet", X + 0.78, M, Z + 0.7, 0.6); put("prop_bowl", X - 0.38, M, Z + 0.7, 0.3);
      put("prop_pan", X + 1.32, 1.55, -2.8, 0, 1, Math.PI / 2); put("prop_bucket", -2.02, 0.07, -1.05, 0.7); return; }
    const b = new Builder(), Y = this.cabinY, ry = CABIN.ry;
    const box = (w, h, d, lx, y, lz, col) => { const [x, z] = this.cabinToWorld(lx, lz); b.box(w, h, d, x, Y + y, z, col, ry); };
    const { CX, ZB, W } = spot;                        // (the fire's middle, the wall behind it, and half its width)
    const stone = [0x8a8478, 0x7a7468, 0x948e82, 0x6e695e];
    // the hearthstone, proud of the floor, and its kerb
    const OW = W * 2, IW = OW - 0.5 * 2 * (W / 0.95) * 0.75;      // (outside width; the firebox's opening)
    const house = (this.homeTier || 1) >= 2, stone2 = house ? [0x8a4a3a, 0x7e4434, 0x94523e, 0x74402f] : stone;
    box(OW, 0.08, 1.15, CX, 0.04, ZB + 0.62, 0x6e695e);
    box(OW, 0.06, 0.12, CX, 0.09, ZB + 1.18, 0x5e594f);
    // the jambs, laid in courses of rough stone (of brick, in the house)
    const JW = (OW - IW) / 2;
    for (const sd of [-1, 1]) for (let k = 0; k < 6; k++) box(JW, 0.17, 0.66, CX + sd * (IW / 2 + JW / 2) + (k % 2 ? 0.015 : -0.015) * sd, 0.1 + k * 0.17, ZB + 0.33, stone2[(k + (sd > 0 ? 1 : 0)) % 4]);
    // the firebox: its back and sides black with soot, and the floor of ash
    box(IW, 1.0, 0.08, CX, 0.55, ZB + 0.04, 0x1a1512);
    for (const sd of [-1, 1]) box(0.06, 1.0, 0.6, CX + sd * (IW / 2 - 0.03), 0.55, ZB + 0.33, 0x221c17);
    box(IW - 0.04, 0.03, 0.6, CX, 0.1, ZB + 0.33, 0x3a3631);
    // the mantel beam across, oak, and the breast above it running up to the ceiling
    box(OW + 0.05, 0.2, 0.3, CX, 1.15, ZB + 0.6, 0x4e3420);
    box(OW - 0.1, 0.05, 0.36, CX, 1.28, ZB + 0.6, 0x5a3e26);
    box(OW - 0.3, 1.1, 0.62, CX, 1.85, ZB + 0.31, house ? 0x844634 : 0x7e786c);
    for (let k = 0; k < 4; k++) box(OW - 0.28, 0.025, 0.64, CX, 1.42 + k * 0.27, ZB + 0.31, house ? 0x6a3a2c : 0x6a655a);
    // the andirons: two iron dogs, and the logs laid across them
    for (const sd of [-1, 1]) { box(0.05, 0.05, 0.42, CX + sd * IW * 0.24, 0.15, ZB + 0.38, 0x2a2826); box(0.05, 0.26, 0.05, CX + sd * IW * 0.24, 0.24, ZB + 0.6, 0x2a2826); }
    // the crane: an iron arm on its post, swung over the fire, the kettle hanging off it
    box(0.04, 0.9, 0.04, CX - IW * 0.4, 0.6, ZB + 0.14, 0x2a2826);
    box(IW * 0.45, 0.035, 0.035, CX - IW * 0.18, 0.98, ZB + 0.28, 0x2a2826);
    box(0.015, 0.22, 0.015, CX + 0.02, 0.86, ZB + 0.3, 0x2a2826);
    const g = b.build(MAT.rough); g.castShadow = true; g.receiveShadow = true;
    // a copper pan hung on the wall beside it by the ring in its handle, its turned wooden grip up (scanned: Poly Haven,
    //  CC0)
    { const m = modelCopy("prop_pan"); if (m) { const [px, pz] = this.cabinToWorld(CX + OW / 2 + 0.28, ZB + 0.03); m.scene.position.set(px, Y + 1.3, pz); m.scene.rotation.set(Math.PI / 2, ry, 0, "YXZ"); g.add(m.scene); } }
    // the kettle: black iron, round-bellied
    const [kx, kz] = this.cabinToWorld(CX + 0.02, ZB + 0.3);
    const kettle = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), mat(0x1e1d1c, { metalness: 0.5, roughness: 0.6 })); kettle.scale.set(1, 0.85, 1); kettle.position.set(kx, Y + 0.66, kz); g.add(kettle);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.03, 10), mat(0x1e1d1c, { metalness: 0.5, roughness: 0.6 })); lid.position.set(kx, Y + 0.76, kz); g.add(lid);
    this.fireplace = g; this.root.add(g);
  }
  lightHearth(on = true) {
    this.buildFireplace();
    if (!on && this.hearth) { this.root.remove(this.hearth, this.hearthLogs); this.flames.splice(this.flames.indexOf(this.hearth), 1); this.hearth = null; return; }
    if (on && !this.hearth) {
      const L = new THREE.PointLight(0xffa560, 5, 9.5, 1.5);
      const own = (this.homeTier || 1) < 2;
      this.hearth = makeFlame(own ? 2.05 : 2.6, L);
      // (a fire along its logs, and not one white blaze: each flame of it fainter, spread to either side, and coming up among the logs)
      if (own) { const F = this.hearth.userData.flame, c = Math.cos(CABIN.ry), s = Math.sin(CABIN.ry); F.faces.forEach((sp, i) => { const u = i ? ((i % 2 ? 1 : -1) * (0.07 + 0.045 * i)) : 0, v = 0.01 + (i % 3 - 1) * 0.06; sp.position.set(u * c + v * s, 0, -u * s + v * c); sp.material.opacity = i ? 0.5 : 0.62; sp.userData.h *= 1.18; }); F.glow.material = F.glow.material.clone(); F.glow.material.opacity *= 0.55; }
      const [x, z] = this.cabinToWorld(-1.2, -2.2);                 // in the mouth of the firebox
      const sp = this.fireSpot(), [fx, fz] = this.cabinToWorld(sp.CX, sp.ZB + 0.36);
      this.hearth.position.set(fx, this.cabinY + ((this.homeTier || 1) < 2 ? 0.29 : 0.2), fz);
      // three split logs laid across the dogs, and one fallen in front
      const b = new Builder();
      const log = (this.homeTier || 1) < 2 ? [[-0.1, 0.27, 0.03], [0.06, 0.27, -0.06], [-0.02, 0.375, 0.12]] : [[-0.05, 0.2, 0], [0.07, 0.2, -0.1], [0, 0.3, 0.14]];
      for (const [oz, oy, a] of log) { const [lx, lz] = this.cabinToWorld(sp.CX + a * 0.3, sp.ZB + 0.36 + oz); addBillet(b, 0.066, 0.68, lx, this.cabinY + oy, lz, 0, CABIN.ry + a, Math.PI / 2, Math.round(oy * 30 + oz * 40), 1); }
      void x; void z;
      this.hearthLogs = b.build(BILLET_MAT); this.root.add(this.hearthLogs);
      this.hearth.userData.flame.base = 5.5;
      // (its light a little out from the fire, in the mouth of the hearth: it falls on the stones round it and the floor before it)
      if ((this.homeTier || 1) < 2) L.position.set(Math.sin(CABIN.ry) * 0.78, 0.46, Math.cos(CABIN.ry) * 0.78);
      this.root.add(this.hearth); this.flames.push(this.hearth);
    }
  }
  setHearth(k) {
    if (!this.hearth) return;
    this.hearth.scale.setScalar(0.3 + k * 0.8);
    this.hearth.userData.flame.base = 5.5 * k;
    this.hearth.visible = k > 0.02;
  }
  // the cabin rebuilt as a house, inside: whitewashed plaster between dark timbers, a boarded floor, a beam overhead
  setHomeTier(tier) {
    if (this.homeRemodel) { this.root.remove(this.homeRemodel); this.homeRemodel = null; }
    this.homeTier = tier || 1;
    if (this.fireplace) { this.buildFireplace(true); if (this.hearth) { const k = this.hearth.userData.flame.base / 5.5; this.lightHearth(false); this.lightHearth(true); this.setHearth(k || 1); } }
    if (!this.cabinUp || (tier || 1) < 2) return;
    this.homeTier = tier;
    // (no snow anywhere under the roof: the loft as well as the room below)
    ROOFED.value.w = 2; ROOFSIZE.value.z = this.cabinY + 5.5;
    const b = new Builder(), PL = 0xe8e0cc, TB = 0x3e2a1a, FL = 0x8a6440;
    const box = (w, h, d, lx, y, lz, col) => { const [x, z] = this.cabinToWorld(lx, lz); b.box(w, h, d, x, y, z, col, CABIN.ry); };
    const H = 2.35, X = 2.28, Zb = -2.82, Zf = 2.82;
    // the floor: boards, lengthwise, a little apart
    for (let i = 0; i < 9; i++) box(0.5, 0.03, 5.5, -2.0 + i * 0.5, 0.02, 0, i % 2 ? FL : 0x7e5a38);
    // plaster on the walls, round the hearth, the door and the windows (the same windows as the house has outside)
    const hole = (c, y0, y1, w) => ({ c, y0, y1, w });
    const WIN = HOME_WINDOWS.filter(w => w[2] < 2.8), wy0 = 1.65 - 0.45 - 0.07, wy1 = 1.65 + 0.45 - 0.07;
    const walls = {
      left: { holes: WIN.filter(w => w[0] === "left").map(w => hole(w[1], wy0, wy1, 0.62)), L: 5.5 },
      right: { holes: WIN.filter(w => w[0] === "right").map(w => hole(w[1], wy0, wy1, 0.62)), L: 5.5 },
      back: { holes: [hole(-1.2, 0, 1.3, 1.52), ...WIN.filter(w => w[0] === "back").map(w => hole(w[1], wy0, wy1, 0.62))], L: 4.56 },
      front: { holes: [hole(0, 0, 2.15, 1.4), ...WIN.filter(w => w[0] === "front").map(w => hole(w[1], wy0, wy1, 0.62))], L: 4.56 },
    };
    for (const [side, { holes, L }] of Object.entries(walls)) {
      const cuts = [...new Set([-L / 2, L / 2, ...holes.flatMap(h => [h.c - h.w / 2, h.c + h.w / 2])])].sort((a, b) => a - b);
      for (let i = 0; i < cuts.length - 1; i++) {
        const a0 = cuts[i], a1 = cuts[i + 1], mid = (a0 + a1) / 2;
        const gaps = holes.filter(h => Math.abs(mid - h.c) < h.w / 2).map(h => [h.y0, h.y1]).sort((a, b) => a[0] - b[0]);
        let y = 0;
        for (const [y0, y1] of [...gaps, [H, H]]) {
          if (y0 - y > 0.01) {
            if (side === "left" || side === "right") box(0.04, y0 - y, a1 - a0, side === "left" ? -X : X, (y + y0) / 2, mid, PL);
            else box(a1 - a0, y0 - y, 0.04, mid, (y + y0) / 2, side === "back" ? Zb : Zf, PL);
          }
          y = Math.max(y, y1);
        }
      }
    }
    // the timbers: posts along the walls clear of the windows, a rail under the sills, a plate at the top
    for (const lz of [-2.7, -1.8, -0.6, 0.6, 1.8, 2.7]) for (const s of [-1, 1]) box(0.12, H, 0.12, s * (X - 0.05), H / 2, lz, TB);
    for (const s of [-1, 1]) { box(0.1, 0.12, 5.5, s * (X - 0.05), 1.0, 0, TB); box(0.12, 0.14, 5.6, s * (X - 0.05), H, 0, TB); }
    for (const lx of [-2.2, 0, 1.25, 2.2]) box(0.12, H, 0.12, lx, H / 2, Zb + 0.05, TB);
    for (const lx of [-2.24, -1.4, -0.76, 0.76, 1.4, 2.2]) box(0.12, H, 0.12, lx, H / 2, Zf - 0.05, TB);
    for (const s of [-1, 1]) box(1.3, 0.12, 0.1, s * 1.6, 1.0, Zf - 0.05, TB);   // (the front rail either side of the doorway, not across it)
    box(4.6, 0.14, 0.12, 0, H, Zb + 0.05, TB); box(4.6, 0.14, 0.12, 0, H, Zf - 0.05, TB);
    // the stair up to the loft, in the corner by the door: steep, as they build them, more ladder than stair
    const S0 = HOME_STAIR;
    const steps = 14;
    for (let i = 1; i <= steps; i++) {
      const k = i / steps, lz = S0.z0 + (S0.z1 - S0.z0) * k;
      box(S0.x1 - S0.x0, 0.04, 0.2, (S0.x0 + S0.x1) / 2, HOME_LOFT * k - 0.02, lz - 0.03, i % 2 ? 0x7e5a38 : 0x8a6440);
    }
    for (const sx of [S0.x0 + 0.03, S0.x1 - 0.03]) {
      const len = Math.hypot(HOME_LOFT, S0.z1 - S0.z0), ang = Math.atan2(HOME_LOFT, S0.z1 - S0.z0);
      const g = new THREE.BoxGeometry(0.06, 0.18, len); g.rotateX(-ang); const [x, z] = this.cabinToWorld(sx, (S0.z0 + S0.z1) / 2); b.add(g, TB, x, HOME_LOFT / 2, z, 0, CABIN.ry, 0);
    }
    // the loft: its floor (the ceiling of the room below) with the stairwell left open, a rail round the well, and a
    // bed, a chest, a stool under the window
    for (let i = 0; i < 10; i++) {
      const lx = -2.25 + i * 0.5, cut = lx + 0.25 > S0.x0 + 0.05, col = i % 2 ? 0x6a4a2e : 0x5e4028;
      // (over the stair, the boards stop either side of the well)
      for (const [z0, z1] of cut ? [[-2.85, S0.z0], [S0.z1, 2.85]] : [[-2.85, 2.85]]) box(0.48, 0.05, z1 - z0, lx, HOME_LOFT - 0.025, (z0 + z1) / 2, col);
    }
    // the rail round the well: along its open side, and across its far end, where it drops away to the room below
    for (const lz of [S0.z0 + 0.04, (S0.z0 + S0.z1) / 2, S0.z1 - 0.04]) box(0.07, 1.0, 0.07, S0.x0 - 0.04, HOME_LOFT + 0.5, lz, TB);
    box(0.07, 1.0, 0.07, S0.x1 - 0.04, HOME_LOFT + 0.5, S0.z0 + 0.04, TB);
    for (const y of [0.98, 0.5]) { box(0.06, 0.07, S0.z1 - S0.z0, S0.x0 - 0.04, HOME_LOFT + y, (S0.z0 + S0.z1) / 2, TB); box(S0.x1 - S0.x0, 0.07, 0.06, (S0.x0 + S0.x1) / 2, HOME_LOFT + y, S0.z0 + 0.04, TB); }
    const L2 = HOME_LOFT;
    box(1.0, 0.32, 2.0, -1.65, L2 + 0.16, -1.6, 0x6a4a2e); box(0.9, 0.12, 1.9, -1.65, L2 + 0.36, -1.6, 0xc8b48a);    // the bed, its straw tick
    box(0.85, 0.1, 0.5, -1.65, L2 + 0.45, -2.35, 0xe8e0cc); box(0.95, 0.06, 1.2, -1.65, L2 + 0.44, -1.05, 0x7a3a2a);   // a bolster, a red blanket
    box(0.5, 0.45, 0.9, -1.95, L2 + 0.225, 1.05, 0x5a3e24); box(0.52, 0.04, 0.92, -1.95, L2 + 0.47, 1.05, 0x4a3020);     // a chest
    box(0.32, 0.45, 0.32, 0.6, L2 + 0.225, 2.35, 0x7a5634);                                                            // a stool at the front window
    // a tie-beam across, and a lantern hung from it
    box(4.6, 0.18, 0.18, 0, H + 0.05, 0, TB);
    box(0.02, 0.4, 0.02, 0.3, H - 0.2, 0, 0x2a2420); box(0.2, 0.26, 0.2, 0.3, H - 0.5, 0, 0xd9a24a);
    // the kitchen, along the wall beside the hearth: a brick range with an iron top and its fire in the front, a hood
    // up to the chimney, a work table with a board and a knife, a shelf of crocks, a pan on the wall, herbs drying
    const BR = 0x8a4a3a, IR = 0x2a2a2c, WD = 0x8a6440;
    box(0.55, 0.8, 1.05, -1.98, 0.4, -1.5, BR);
    for (const y of [0.2, 0.4, 0.6]) box(0.56, 0.015, 1.06, -1.98, y, -1.5, 0x6a3a2c);
    box(0.6, 0.045, 1.1, -1.98, 0.82, -1.5, IR);
    box(0.03, 0.3, 0.55, -1.7, 0.25, -1.5, 0x120a06);                          // the firebox mouth
    box(0.03, 0.05, 0.6, -1.69, 0.42, -1.5, IR);
    box(0.45, 0.85, 1.0, -2.04, 1.88, -1.5, PL); box(0.08, 0.08, 1.05, -1.8, 1.45, -1.5, TB);
    box(0.55, 0.06, 0.85, -1.98, 0.82, -0.45, WD);
    for (const [ax, az] of [[-1.75, -0.82], [-1.75, -0.08], [-2.2, -0.82], [-2.2, -0.08]]) box(0.06, 0.8, 0.06, ax, 0.4, az, 0x6a4a2e);
    box(0.5, 0.03, 0.8, -1.98, 0.2, -0.45, WD);
    box(0.3, 0.03, 0.4, -1.95, 0.865, -0.6, 0xb08a5a);                         // the board
    box(0.02, 0.012, 0.16, -1.88, 0.885, -0.62, 0xb8b8bc); box(0.025, 0.02, 0.08, -1.88, 0.885, -0.48, 0x3a2a1c);   // the knife
    box(0.24, 0.03, 0.85, -2.13, 1.5, -0.45, WD);                               // a shelf, and crocks on it
    for (const [cz, h, col] of [[-0.75, 0.16, 0xa07a50], [-0.55, 0.12, 0x6a5a48], [-0.32, 0.2, 0xb88a5a], [-0.12, 0.1, 0x8a6a4a]]) box(0.13, h, 0.13, -2.12, 1.515 + h / 2, cz, col);
    box(0.12, 0.12, 0.12, -1.98, 0.29, -0.6, 0x9a7a4a); box(0.14, 0.1, 0.14, -1.98, 0.27, -0.3, 0xc8a878);   // sacks and a crock below
    for (const cz of [-0.85, -0.6, -0.35, -0.1]) box(0.04, 0.2, 0.06, -2.22, 1.9, cz, 0x5a7a3a);              // herbs hung to dry
    box(0.02, 0.26, 0.26, -2.25, 1.15, -0.98, IR); box(0.02, 0.2, 0.03, -2.25, 1.38, -0.98, IR);               // a pan on its nail
    this.homeRemodel = b.build(MAT.rough);
    this.homeRemodel.position.y = this.cabinY + 0.07;
    this.root.add(this.homeRemodel);
    if (this.homeLight) this.homeLight.distance = 9;
    this.makeKitchen();
    this.setHomeOutside(tier);
    this.makeLoft();
  }
  // up the stair: walls round the loft, a rail round the well, something to stop you walking under the stair, a lamp
  makeLoft() {
    if (this.loftMade) return; this.loftMade = true;
    const F2 = this.cabinY + 0.07 + HOME_LOFT, S0 = HOME_STAIR;
    const ring = (lx, lz, r, y0, y1) => { const [x, z] = this.cabinToWorld(lx, lz); return this.col.insert({ type: "circle", x, z, r, y0, y1 }); };
    const line = (lx0, lz0, lx1, lz1, r, y0, y1) => { const n = Math.ceil(Math.hypot(lx1 - lx0, lz1 - lz0) / (r * 1.4)); for (let i = 0; i <= n; i++) ring(lx0 + (lx1 - lx0) * i / n, lz0 + (lz1 - lz0) * i / n, r, y0, y1); };
    const top = this.cabinY + 6;
    line(-2.55, -3.05, 2.55, -3.05, 0.28, F2 - 0.4, top); line(-2.55, 3.05, 2.55, 3.05, 0.28, F2 - 0.4, top);
    line(-2.55, -3.05, -2.55, 3.05, 0.28, F2 - 0.4, top); line(2.55, -3.05, 2.55, 3.05, 0.28, F2 - 0.4, top);
    line(S0.x0 - 0.06, S0.z0 + 0.05, S0.x0 - 0.06, S0.z1, 0.06, F2 - 0.3, F2 + 1.0);              // the rail round the well
    line(S0.x0, S0.z0 - 0.02, S0.x1, S0.z0 - 0.02, 0.06, F2 - 0.3, F2 + 1.0);
    line(S0.x0 + 0.1, S0.z1 - 0.15, S0.x1 - 0.1, S0.z1 - 0.15, 0.15, -5, this.cabinY + 1.25);     // (no walking in under the stair)
    line(S0.x0 - 0.08, S0.z0 + 0.6, S0.x0 - 0.08, S0.z1, 0.08, -5, this.cabinY + 0.9);               // (nor in from the side, though the foot of it is open)
    line(-2.15, -2.6, -1.15, -0.6, 0.4, F2 - 0.1, F2 + 0.45);                                       // the bed
    const [lx, lz] = this.cabinToWorld(0, 0);
    this.loftLight = new THREE.PointLight(0xffc48a, 1.2, 6.5, 1.6); this.loftLight.position.set(lx, F2 + 2.0, lz); this.root.add(this.loftLight);
    furnishClear(S0);
    if (this.furniture) this.setFurniture(this.furniture);
  }
  // where you stand in the house: on the ground floor, on the stair, or up in the loft — whichever is under your feet
  floorAt(x, z, y) {
    const g = this.heightAt(x, z);
    if (!this.loftMade || !this.cabinUp) return g;
    const [lx, lz] = this.worldToCabin(x, z);
    if (Math.abs(lx) > 2.4 || Math.abs(lz) > 2.95) return g;
    const F2 = this.cabinY + 0.07 + HOME_LOFT, S0 = HOME_STAIR;
    let best = g;
    const take = h => { if (h <= y + 0.45 && h > best) best = h; };
    if (lx > S0.x0 - 0.05 && lx < S0.x1 + 0.1 && lz > S0.z0 - 0.15 && lz < S0.z1 + 0.15) take(g + (F2 - g) * clamp((lz - S0.z0) / (S0.z1 - S0.z0), 0, 1));
    if (!(lx > S0.x0 && lz > S0.z0 && lz < S0.z1)) take(F2);
    return best;
  }
  // and outside: the log cabin gives way to a house like the settlers' own — timber and plaster, two storeys, a tiled
  // roof — with the same doorway, so the door still swings
  setHomeOutside(tier) {
    if ((tier || 1) < 2 || this.homeOutside) return;
    ensureModel("home_2").then(ok => {
      if (!ok || this.homeOutside) return;
      const m = modelCopy("home_2"); if (!m) return;
      m.scene.position.set(CABIN.x, this.cabinY, CABIN.z); m.scene.rotation.y = CABIN.ry;
      for (const c of this.cabin.children) c.visible = false;
      this.cabin.add(m.scene); this.homeOutside = m.scene;
      m.scene.traverse(o => { if (o.isMesh && /glass/i.test(o.material && o.material.name || "")) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.2; o.material.depthWrite = false; o.material.roughness = 0.05; o.material.metalness = 0; o.castShadow = false; } });
      const d = m.scene.getObjectByName("door");
      if (d) { this.doorNode = d; this.doorBase = d.rotation.y; d.rotation.y = this.doorBase + this.doorA * 1.5; }
    });
  }
  // Brambles round the clearing and along the road, heavy with blackberries: hold F to pick a handful. They fruit
  // again in a few days' time, and stand bare through the winter.
  // a bush or a clump of fern gone: its pieces shrunk to nothing where they stood
  hideShrub(q) {
    q.gone = true;
    const z = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const [m, n] of q.slots) { m.setMatrixAt(n, z); m.instanceMatrix.needsUpdate = true; }
  }
  // a stroke of the axe or a blade at a bush in front of you: down it comes, with a rustle and a scatter of leaves
  cutShrub(pl) {
    if (!this.shrubs) return false;
    const f = pl.forward();
    let best = null, bd = 1.9;
    for (const q of this.shrubs) {
      if (q.gone) continue;
      const dx = q.x - pl.pos.x, dz = q.z - pl.pos.z, d = Math.hypot(dx, dz);
      if (d < bd && (dx * f.x + dz * f.z) / (d || 1) > 0.35) { bd = d; best = q; }
    }
    if (!best) return false;
    this.hideShrub(best);
    AUDIO.whoosh && AUDIO.whoosh(0.3, false); window.SFX && window.SFX.chop && window.SFX.chop();
    leafBurst(this.root, best.x, best.y + 0.4, best.z, best.kind === "fern" ? 0x5a7a3a : 0x4a6a34);
    const cut = this.shrubs.filter(q => q.gone).map(q => q.id);
    G.saveCut && G.saveCut(cut);
    return true;
  }
  // how deep in the wood (x, z) is: 0 in the open, 1 with a dozen trees standing round within nine metres (felled ones
  // don't count; nor, round the clearing, the ring you fell, while it stands — those are counted with the rest)
  // the map of the shade under the trees (see CANOPY in core.js): three metres a texel, over the whole wood — how close the
  //  crowns stand round each spot (red) and the ground's height there (green), for the light in under them
  bakeCanopy() {
    const list = this.forest; if (!list || !list.length) return;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const t of list) { x0 = Math.min(x0, t.x); x1 = Math.max(x1, t.x); z0 = Math.min(z0, t.z); z1 = Math.max(z1, t.z); }
    x0 -= 12; z0 -= 12; x1 += 12; z1 += 12;
    const S = Math.max(3, Math.max(x1 - x0, z1 - z0) / 512), W = Math.ceil((x1 - x0) / S), H = Math.ceil((z1 - z0) / S);
    const data = new Uint16Array(W * H * 2), half = THREE.DataUtils.toHalfFloat;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = x0 + (i + 0.5) * S, z = z0 + (j + 0.5) * S, cx = Math.floor(x / 10), cz = Math.floor(z / 10);
      let sum = 0;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const c = this.treeGrid.get((cx + a) + "," + (cz + b)); if (!c) continue;
        for (const t of c) { const d2 = (t.x - x) ** 2 + (t.z - z) ** 2; if (d2 < 64) sum += 1 - Math.sqrt(d2) / 8; }
      }
      const o = (j * W + i) * 2;
      data[o] = half(Math.max(0, Math.min(1, (sum - 0.3) / 2.2)));
      data[o + 1] = half(this.heightAt(x, z));
    }
    const tex = new THREE.DataTexture(data, W, H, THREE.RGFormat, THREE.HalfFloatType);
    tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.needsUpdate = true;
    this.canopyMap = { tex, box: new THREE.Vector4(x0, z0, W * S, H * S) };
  }
  canopyAt(x, z) {
    if (!this.treeGrid) return 0;
    const cx = Math.floor(x / 10), cz = Math.floor(z / 10); let n = 0;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const c = this.treeGrid.get((cx + i) + "," + (cz + j)); if (c) for (const t of c) if (!t.gone && (t.x - x) ** 2 + (t.z - z) ** 2 < 81) n++; }
    for (const t of this.fellable || []) if (t.state === "up" && (t.x - x) ** 2 + (t.z - z) ** 2 < 81) n++;
    return Math.max(0, Math.min(1, (n - 2) / 10));
  }
  makeBerryBushes() {
    // (bare in the winter: the settlement's winter, or snow lying in a chapter that has no settlement to say so)
    const bare = () => !!(G.town && G.town.winter) || SNOW.value > 0.15;
    const r = rng(733), leaves = [];
    this.bushes = [];
    for (let i = 0, tries = 0; i < 30 && tries < 400; tries++) {
      let x, z;
      if (r() < 0.6) { const a = r() * TAU, d = CLEARING.r + 3 + r() * 30; x = CLEARING.x + Math.cos(a) * d; z = CLEARING.z + Math.sin(a) * d; }
      else { const t = this.road[Math.floor(r() * this.road.length)], a = r() * TAU, d = 4 + r() * 10; x = t.x + Math.cos(a) * d; z = t.z + Math.sin(a) * d; }
      if (this.anyRoadDist(x, z).d < 3.2 || Math.hypot(x - CLEARING.x, z - CLEARING.z) < CLEARING.r + 1 || pondK(x, z) < 1.3 || (this.brookAt(x, z) || { d: 9 }).d < 3) continue;
      const y = this.heightAt(x, z);
      if (this.col.solidAt(x, y + 0.5, z, 0.9) || this.bushes.some(b => Math.hypot(b.x - x, b.z - z) < 4)) continue;
      // the bramble: a low tangle of dark leaves (sprays of real leaves, cut out, as the woods' other bushes are — not
      //  four lumps of green facets)
      for (let j = 0; j < 4; j++) leaves.push({ x: x + r.range(-0.45, 0.45), y: y + 0.22 + r() * 0.2, z: z + r.range(-0.45, 0.45), ry: r() * 3, sx: r.range(0.45, 0.75), sy: r.range(0.35, 0.55), sz: r.range(0.45, 0.75), col: r.pick([0x46663a, 0x4e6e3e, 0x587844]) });
      // and the fruit on it: ripe black, a few still red
      const fb = new Builder();
      for (let j = 0; j < 16; j++) { const a = r() * TAU, d = 0.3 + r() * 0.45; fb.add(new THREE.IcosahedronGeometry(0.035, 0), r() < 0.8 ? 0x241030 : 0x9a2a2a, x + Math.cos(a) * d, y + 0.3 + r() * 0.45, z + Math.sin(a) * d, 0, 0, 0, 1, 1, 1, 0); }
      const fruit = fb.build(MAT.rough, { shadow: false }); this.root.add(fruit);
      const bush = { x, z, fruit, ripeAt: 0 };
      const ripe = () => G.time >= bush.ripeAt && !bare();
      bush.it = this.addInteract({ x, y: y + 0.6, z, reach: 2, hold: 1.4, anim: "sow",
        label: () => { fruit.visible = ripe(); return bare() ? "A bramble, bare for the winter" : ripe() ? "Pick blackberries" : "A bramble — picked clean; it'll fruit again in a few days"; },
        can: () => ripe(),
        use: () => {
          const n = 3 + Math.floor(Math.random() * 3), got = G.packAdd ? G.packAdd("blackberries", n, "Blackberries", "Picked off the brambles. A mouthful each — eat them (their number), or cook them into a dish.") : 0;
          if (!got) return;
          bush.ripeAt = G.time + 300 + Math.random() * 120; fruit.visible = false;
          UI.hint(`${got} blackberries${got < n ? " (your pack is full)" : ""}. Your fingers are purple.`, 2.5);
          { const F = window.__foley; F && F.strike ? F.strike("pluck", null, 0.4) : window.SFX && window.SFX.pickup && window.SFX.pickup(); }
        } });
      this.bushes.push(bush); i++;
    }
    { const m = new THREE.InstancedMesh(swayGeo(bushGeo(), leaves.length), this.shrubLeaf, leaves.length), d = new THREE.Object3D(), c = new THREE.Color();
      leaves.forEach((q, n) => { m.geometry.attributes.aSway.array.set([q.y - 0.2, 1.2, (q.x * 0.71 + q.z * 0.43) % 6.283], n * 3); d.position.set(q.x, q.y, q.z); d.rotation.set(0, q.ry, 0); d.scale.set(q.sx, q.sy, q.sz); d.updateMatrix(); m.setMatrixAt(n, d.matrix); m.setColorAt(n, c.set(q.col).multiplyScalar(1.7)); });
      m.castShadow = false; m.receiveShadow = true; m.computeBoundingSphere(); this.root.add(m); }
    // (the fruit comes back on its own time, and goes in the winter)
    this.bushTick = () => { const off = bare(); for (const b of this.bushes) b.fruit.visible = G.time >= b.ripeAt && !off; };
    G.onFrame.push(dt => { if (G.world === this && (this._bushT = (this._bushT || 0) - dt) <= 0) { this._bushT = 2; this.bushTick(); } });
  }
  makeKitchen() {
    for (const c of this.kitchenCols || []) this.col.remove(c);
    if (this.kitchenIt) this.removeInteract(this.kitchenIt);
    if (this.kitchen && this.kitchen.rig) this.root.remove(this.kitchen.rig.g);
    this.kitchenCols = []; this.kitchenIt = null; this.kitchen = null;
    // (the kitchen comes with the house: a cabin that hasn't been rebuilt has only its hearth)
    if ((this.homeTier || 1) < 2) return;
    const y0 = this.cabinY + 0.07, at = (lx, y, lz) => { const [x, z] = this.cabinToWorld(lx, lz); return new THREE.Vector3(x, y0 + y, z); };
    const top = this.cabinY + 0.9;
    this.kitchenCols = [[-1.98, -1.78, 0.32], [-1.98, -1.22, 0.32], [-1.98, -0.7, 0.3], [-1.98, -0.2, 0.3]].map(([lx, lz, r]) => { const [x, z] = this.cabinToWorld(lx, lz); return this.col.addCircle(x, z, r, top); });
    const [sx, sz] = this.cabinToWorld(-0.95, -1.5), [tx, tz] = this.cabinToWorld(-1.98, -1.5);
    this.kitchen = { at, ry: CABIN.ry, stand: [sx, sz], yaw: Math.atan2(-(tx - sx), -(tz - sz)),
      pot: [-1.98, 0.85, -1.78], pan: [-1.98, 0.85, -1.22], plate: [-1.93, 0.87, -0.22], embers: [-1.8, 0.14, -1.5] };
    this.kitchenIt = this.addInteract({ x: tx, y: this.cabinY + 1.0, z: tz, reach: 1.9, label: "Cook at the kitchen",
      can: () => !!G.openKitchen && !(G.cooking && G.cooking()), use: () => G.openKitchen() });
  }
  // what stands in the cabin: [{type, lx, lz, ry}]; null for the pallets they started with
  setFurniture(list) {
    this.furniture = list || DEFAULT_HOME();
    // every cabin has its chest, even one furnished before there was such a thing
    if (!this.furniture.some(f => f.type === "chest")) this.furniture = [...this.furniture, { ...DEFAULT_CHEST }];
    // with a stair in the corner, anything standing in its way is moved to somewhere it fits
    if (this.loftMade) {
      let moved = false;
      const list = this.furniture.map(f => ({ ...f }));
      for (const f of list) {
        if (fitsRoom(f, list)) continue;
        const [hx, hz] = [FURNITURE[f.type] ? FURNITURE[f.type].w / 2 : 0.5, FURNITURE[f.type] ? FURNITURE[f.type].d / 2 : 0.5];
        const m = Math.max(hx, hz);
        if (!(f.lx + m > HOME_STAIR.x0 - 0.1 && f.lz + m > HOME_STAIR.z0 - 0.7 && f.lz - m < HOME_STAIR.z1 + 0.2)) continue;
        search: for (const ry of [f.ry, f.ry + Math.PI / 2]) for (let lz = -2.4; lz <= 2.4; lz += 0.25) for (let lx = -2; lx <= 2; lx += 0.25) {
          const c = { ...f, lx, lz, ry };
          if (fitsRoom(c, list)) { Object.assign(f, c); moved = true; break search; }
        }
      }
      if (moved) { this.furniture = list; if (G.town && G.town.S) { G.town.S.furniture = list; G.town.persist && G.town.persist(); } }
    }
    if (this.furnGroup) this.root.remove(this.furnGroup);
    for (const c of this.furnCols || []) this.col.remove(c);
    for (const it of this.bedIts || []) this.removeInteract(it);
    this.furnCols = []; this.bedIts = [];
    const b = new Builder(); b.cloth = new Builder();
    for (const f of this.furniture) {
      const d = FURNITURE[f.type]; if (!d) continue;
      const [x, z] = this.cabinToWorld(f.lx, f.lz), ry = CABIN.ry + f.ry;
      d.build(b, x, z, ry);
      // solid along its length, as a row of posts
      const lng = Math.max(d.w, d.d), sh = Math.min(d.w, d.d), n = Math.max(1, Math.round(lng / sh));
      const along = d.w >= d.d ? [Math.cos(ry), -Math.sin(ry)] : [Math.sin(ry), Math.cos(ry)];
      for (let i = 0; i < n; i++) {
        const o = (i + 0.5) / n * lng - lng / 2;
        this.furnCols.push(this.col.addCircle(x + along[0] * o, z + along[1] * o, sh / 2 * 0.9, this.cabinY + d.h));
      }
      if (f.type === "chest") this.bedIts.push(this.addInteract({ x, y: this.cabinY + 0.6, z, reach: 2, label: "Open the chest", use: () => G.openChest && G.openChest() }));
      const W = this;
      if (d.bed) this.bedIts.push(this.addInteract({ x, y: this.cabinY + 0.5, z, reach: 2.2, get local() { return !!(W.onSleep && W.onSleep.local); }, label: () => (this.onSleep && this.onSleep.label) || "Go to bed",
        can: () => !!this.onSleep && (!this.onSleep.can || this.onSleep.can()), use: () => this.onSleep.use(f) }));
    }
    this.furnGroup = b.build(MAT.rough);
    // (the bedding: cloth, with a weave to it, not the grain of the logs)
    if (!b.cloth.empty) this.furnGroup.add(b.cloth.build(CLOTH_MAT || (CLOTH_MAT = addDetail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), { scale: 2, amount: 0.12, grain: 0.5, surface: "cloth", weather: false }))));
    this.furnGroup.position.y = this.cabinY + 0.07;
    this.root.add(this.furnGroup);
  }
  // the bed nearest a spot, in world coordinates, and how it lies
  bedSpot(i = 0) {
    const beds = this.furniture.filter(f => FURNITURE[f.type] && FURNITURE[f.type].bed);
    const f = beds[i % Math.max(1, beds.length)]; if (!f) return null;
    const [x, z] = this.cabinToWorld(f.lx, f.lz);
    return { x, z, ry: CABIN.ry + f.ry, y: this.cabinY + 0.07 + FURNITURE[f.type].h * 0.55 };
  }
  update(dt) {
    this.tickRocks(dt);
    this.syncRingInst();
    // (the nettles, square by square: only those within eighty yards or so are drawn — knee-high, among the trunks, they
    //  are lost past that; the ferns, taller, to a hundred and ten)
    if (this.farCells && (this.cellT = (this.cellT || 0) - dt) <= 0) {
      this.cellT = 0.5; const c = camera.position;
      for (const m of this.farCells) { const b = m.boundingSphere; m.visible = Math.hypot(b.center.x - c.x, b.center.z - c.z) - b.radius < (m.userData.far || 80); }
    }
    if (this.dirtyGround) this.reshapeGround();
    // tiles of forest past the haze are not drawn at all
    if ((this.tileT = (this.tileT || 0) - dt) <= 0 && this.forestTiles && G.player) {
      this.tileT = 0.4;
      const p = G.player.pos, far = (G.scene && G.scene.fog && G.scene.fog.far ? G.scene.fog.far : 220) + 70;
      // near: every facet, and shadows; further: the plainer trees; past the haze: nothing
      // (how near is near is the Forest detail setting: by the edge of each eighty-metre tile, so the one you're in is always whole)
      const nearR = G.treeNear ?? 55;
      for (const t of this.forestTiles) {
        const d = Math.hypot(t.x - p.x, t.z - p.z), e = Math.hypot(Math.max(0, Math.abs(t.x - p.x) - 40), Math.max(0, Math.abs(t.z - p.z) - 40));
        t.g.visible = e <= nearR; t.gf.visible = e > nearR && d < far;
      }
    }
    this.regrowTick(dt);
    this.t += dt;
    // the door swings to where it was sent; the lamp is lit while you are in
    if (this.doorNode) {
      this.doorA += ((this.doorOpen ? 1 : 0) - this.doorA) * Math.min(1, dt * 4);
      this.doorNode.rotation.y = this.doorBase + this.doorA * 1.5;
    }
    if (this.homeLight) {
      const want = this.insideCabin(G.player.pos.x, G.player.pos.z) ? 2.2 : 0;
      this.homeLight.intensity += (want - this.homeLight.intensity) * Math.min(1, dt * 3);
    }
    // nor does it fall there
    SWAY.t.value += dt;
    // the year in the broadleaves: the birches green through spring and summer, yellowing into autumn, gold and then
    // bare by winter (the spruce and the pine keep their needles); the bushes brown as well
    if (G.town && G.town.w === this) {
      const T = G.town, yd = ((T.day % 8) + 8) % 8 + T.frac;           // (the year is eight days: two to a season)
      // 0 green until midsummer's end, to 1 full autumn gold by the middle of autumn, 2 bare from the first of winter
      const k = yd < 4 ? 0 : yd < 5 ? yd - 4 : yd < 6 ? 1 + (yd - 5) : 2;
      if (Math.abs((this._leafK ?? -1) - k) > 0.01) {
        this._leafK = k;
        const g = new THREE.Color(0x5c6e36), gold = new THREE.Color(0xc89a30), rust = new THREE.Color(0x8a5a2a);
        const c = k <= 1 ? g.clone().lerp(gold, k) : gold.clone().lerp(rust, Math.min(1, k - 1));
        TREE.leafMat.color.copy(c);
        // (bare in winter: the clumps of leaves gone from the birches, and back in spring)
        TREE.leafMat.visible = k < 1.9;
        if (this.shrubLeaf) this.shrubLeaf.color.setRGB(1, 1, 1).lerp(new THREE.Color(0.95, 0.75, 0.45), Math.min(1, k) * 0.7);
      }
      // and in autumn, leaves coming down off the birches round you, fluttering as they go
      this.leafFall(dt, k > 0.3 && k < 1.9 ? TREE.leafMat.color : null);
    }
    // ceps under the trees, after rain, in autumn
    this.mushroomsTick(dt);
    // the woods' own voices: an owl by night, a woodpecker by day, somewhere off in the trees
    if (G.town && G.town.w === this && (this._voiceT = (this._voiceT ?? 15) - dt) <= 0) {
      this._voiceT = 18 + Math.random() * 30;
      const f = G.town.frac, p = G.player.pos, a = Math.random() * Math.PI * 2, r = 40 + Math.random() * 60, at = { x: p.x + Math.cos(a) * r, z: p.z + Math.sin(a) * r };
      const rain = (this.rainK || 0) > 0.4, inWoods = Math.hypot(p.x - CLEARING.x, p.z - CLEARING.z) > CLEARING.r + 10;
      // (and on a winter's night, now and then, a wolf a long way off instead)
      if (!rain && (f > 0.78 || f < 0.03) && G.town.winter && Math.random() < 0.4) AUDIO.wolf && AUDIO.wolf({ x: p.x + Math.cos(a) * (r + 140), z: p.z + Math.sin(a) * (r + 140) });
      else if (!rain && (f > 0.78 || f < 0.03)) AUDIO.owl && AUDIO.owl(at);
      else if (!rain && f > 0.1 && f < 0.6 && !G.town.winter && (inWoods || Math.random() < 0.3)) AUDIO.woodpecker && AUDIO.woodpecker(at);
    }
    // the brook
    if (this.brook && !this.brookV && !this._brookLoading) { this._brookLoading = true; import("./brook.js").then(m => { this.brookV = new m.Brook(this); }); }
    if (this.brookV) this.brookV.update(dt);
    // the pond
    if (!this.pond && !this._pondLoading && this.pondLevel !== undefined) { this._pondLoading = true; import("./pond.js").then(m => { this.pond = new m.Pond(this); }); }
    if (this.pond) this.pond.update(dt);
    // footprints, when there's snow lying
    if (SNOW.value > 0.4 && !this.tracks && !this._tracksLoading) { this._tracksLoading = true; import("./tracks.js").then(m => { this.tracks = new m.Tracks(this); }); }
    if (this.tracks) this.tracks.update(dt);
    // squirrels about the forest floor
    if (!this.squirrels && !this._sqLoading) { this._sqLoading = true; import("./critters.js").then(m => { this.squirrels = new m.Squirrels(this); this.butterflies = new m.Butterflies(this); this.fireflies = new m.Fireflies(this); }); }
    if (this.squirrels && !(this.cave && this.cave.inside)) { this.squirrels.update(dt); this.butterflies.update(dt); this.fireflies.update(dt); }
    // the birds overhead
    if (!this.birds && !this._birdsLoading) { this._birdsLoading = true; import("./birds.js").then(m => { this.birds = new m.Birds(this); }); }
    if (this.birds) this.birds.update(dt);
    // the grass round about you (none at the lowest forest detail)
    if ((G.treeNear ?? 55) > 0) {
      if (!this.grass && !this._grassLoading) { this._grassLoading = true; import("./grass.js").then(m => { this.grass = new m.Grass(this); }); }
      if (this.grass) this.grass.update(dt);
    } else if (this.grass) this.grass.hide();
    const under = this.sheltered();
    if (this.winPane) this.winPane.visible = MAT.lit.emissiveIntensity > 0.5 && !under;
    if (this.flakes) this.flakes.visible = this.flakeFall > 0 && !under;
    // rain: streaks falling round you, slanted by the wind, thinned out to as many as the rain is heavy
    if (this.rain) {
      this.rain.visible = this.rainK > 0 && !under;
      if (this.rain.visible) {
        const p = this.rain.geometry.attributes.position, a = p.array, v = this.rain.userData.v, c = G.player.pos, n = v.length;
        const live = Math.round(n * Math.min(1, this.rainK)), wx = this.rainWind * 2.2, wz = this.rainWind * 0.9, len = 0.35 + this.rainK * 0.3;
        for (let i = 0; i < live; i++) {
          const o = i * 6, sp = 10 * v[i];
          let x = a[o] + wx * dt, y = a[o + 1] - sp * dt, z = a[o + 2] + wz * dt;
          if (y < c.y - 3) { y += 24; x = c.x + (Math.random() - 0.5) * 50; z = c.z + (Math.random() - 0.5) * 50; }
          if (x - c.x > 25) x -= 50; else if (x - c.x < -25) x += 50;
          if (z - c.z > 25) z -= 50; else if (z - c.z < -25) z += 50;
          a[o] = x; a[o + 1] = y; a[o + 2] = z;
          a[o + 3] = x - wx / sp * len; a[o + 4] = y + len; a[o + 5] = z - wz / sp * len;
        }
        p.needsUpdate = true;
        this.rain.geometry.setDrawRange(0, live * 2);
        this.rain.material.opacity = 0.18 + this.rainK * 0.22;
      }
      // where the drops land: little rings spreading on the ground round you, and gone
      if (!this.splash) {
        const N = 220, rg = new THREE.RingGeometry(0.7, 1, 14); rg.rotateX(-Math.PI / 2);
        this.splash = new THREE.InstancedMesh(rg, new THREE.MeshStandardMaterial({ color: 0xb8c2cc, roughness: 0.3, transparent: true, opacity: 0.22, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), N);
        this.splash.frustumCulled = false; this.splash.userData.t = new Float32Array(N).fill(1); this.splash.userData.p = new Float32Array(N * 3); this.splash.userData.next = 0;
        this.root.add(this.splash);
      }
      const sp = this.splash, T = sp.userData.t, Pp = sp.userData.p, N = T.length, M4 = this._m4 || (this._m4 = new THREE.Matrix4());
      sp.visible = this.rain.visible;
      if (sp.visible) {
        const c = G.player.pos;
        let born = this.rainK * 420 * dt + (this._splashCarry || 0);
        while (born >= 1) {
          born -= 1;
          const i = sp.userData.next; sp.userData.next = (i + 1) % N;
          const a = Math.random() * 6.283, r = 0.8 + Math.sqrt(Math.random()) * 11, x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
          Pp[i * 3] = x; Pp[i * 3 + 1] = this.heightAt(x, z) + 0.02; Pp[i * 3 + 2] = z; T[i] = 0;
        }
        this._splashCarry = born;
        for (let i = 0; i < N; i++) {
          if (T[i] >= 1) { M4.makeScale(0, 0, 0); sp.setMatrixAt(i, M4); continue; }
          T[i] = Math.min(1, T[i] + dt * 3.2);
          const k = 0.02 + T[i] * 0.11;
          // (thinning as it spreads: the ring scaled flat at the end)
          M4.makeScale(k, 1, k).setPosition(Pp[i * 3], Pp[i * 3 + 1], Pp[i * 3 + 2]);
          if (T[i] > 0.7) M4.scale(new THREE.Vector3(1 - (T[i] - 0.7) * 2, 1, 1 - (T[i] - 0.7) * 2));
          sp.setMatrixAt(i, M4);
        }
        sp.instanceMatrix.needsUpdate = true;
      }
    }
    // the ground soaks up the rain, and dries again more slowly
    const wetWant = (this.rainK || 0) > 0.15 ? 1 : 0, wet0 = this.wet || 0;
    this.wet = clamp(wet0 + (wetWant ? dt / 40 * this.rainK : -dt / 150), 0, 1);
    if (Math.abs(this.wet - wet0) > 1e-5 || (G.town && G.town.day !== this._tintDay)) this.groundTint();
    if (this.flakes && this.flakes.visible) {
      const p = this.flakes.geometry.attributes.position, c = G.player.pos, sp = 2 + this.flakeFall * 5;
      for (let i = 0; i < p.count; i++) {
        let x = p.getX(i) + Math.sin(this.t * 0.7 + i) * dt * (0.3 + this.flakeFall * 2.5) + this.flakeFall * dt * 3, y = p.getY(i) - dt * sp, z = p.getZ(i);
        if (y < 0) y += 30;
        if (x - c.x > 30) x -= 60; else if (x - c.x < -30) x += 60;
        if (z - c.z > 30) z -= 60; else if (z - c.z < -30) z += 60;
        p.setXYZ(i, x, y, z);
      }
      p.needsUpdate = true;
      this.flakes.position.y = c.y - 4;
    }
    if (this.burner) for (const m of this.burner.smoke) {
      const u = (m.userData.t = (m.userData.t + dt * 0.06) % 1), k = this.burner.kiln;
      m.position.set(k.x + Math.sin(u * 9 + this.t * 0.3) * u * 1.4 + u * 3, k.y + u * 14, k.z + Math.cos(u * 7) * u * 1.2);
      m.scale.setScalar(1.0 + u * 5.5); m.material.opacity = 0.32 * (1 - u) * Math.min(1, u * 8);
    }
    // the clamp's vents and the fire's embers, breathing
    if (this.burnerGlow) this.burnerGlow.forEach((g, i) => g.material.color.setRGB(1, 0.32 + 0.12 * Math.sin(this.t * 2.3 + i * 1.7), 0.08 + 0.04 * Math.sin(this.t * 3.1 + i)));
    for (const t of this.fellable) {
      if (t.state === "falling" || t.state === "settle") {
        // (its grain in its own space from now on: tipping over, it would otherwise slide through the world's)
        if (!t.ownGrain) { t.ownGrain = true; ownGrainAll(t.g); }
        // every tree its own fall: a tall one slower, a birch quicker; a twist as it goes, a roll to one side,
        // where it comes to rest, and a little bounce when it hits the ground
        const F = t.fx || (t.fx = fallOf(t));
        // a trunk tipping over on its hinge: slow to lean (the hinge holds it at first), then faster and faster as
        // the weight gets out over the stump, until it hits the ground hard, bounces on its crown and lies still
        if (t.th == null) {
          t.th = 0.05; t.om = 0.16; t.hits = 0;
          // (a falling tree is done with swaying: the bend was measured upright, from its foot)
          t.g.traverse(o => { const a = o.geometry && o.geometry.attributes.aSway; if (a) { a.array.fill(0); a.needsUpdate = true; } });
        }
        for (let n = 0; n < 4; n++) {
          const h = dt / 4;
          t.om += F.k * Math.sin(t.th) * (t.th < 0.15 ? 0.6 : 1) * h - (t.hits ? t.om * 2 * h : 0);
          t.th += t.om * h;
          if (t.th >= F.rest && t.om > 0) {
            t.th = F.rest; t.om = -t.om * F.bounce; t.hits++;
            if (t.hits === 1) {
              t.state = "settle"; t.onDown && t.onDown();
              // needles and twigs thrown up where the crown hits the ground
              if (t.dir && G.player && Math.hypot(t.x - G.player.pos.x, t.z - G.player.pos.z) < 40) {
                const r = (t.h || 9) * 0.65, cx = t.x + t.dir.x * r, cz = t.z + t.dir.z * r;
                leafBurst(this.root || G.scene, cx, this.heightAt(cx, cz) + 0.3, cz, t.src && t.src.kind === "birch" ? 0x7a9a3a : 0x2f4a28);
              }
            }
            if (t.hits > 2 || Math.abs(t.om) < 0.12) { t.om = 0; t.state = "down"; break; }
          }
        }
        t.fall = t.th / F.rest;
        const k = t.fall * t.fall, a = t.th;
        t.g.rotation.set(0, 0, 0);
        t.g.rotateOnWorldAxis(t.axis, a);
        t.g.rotateOnWorldAxis(UP_AXIS, F.twist * k);
        if (F.roll) t.g.rotateOnWorldAxis(t.dir ? new THREE.Vector3(t.dir.x, 0, t.dir.z) : UP_AXIS, F.roll * k);
      } else if (t.state === "shake") {
        t.shake -= dt;
        t.g.rotation.z = Math.sin(t.shake * 60) * 0.01 * Math.max(0, t.shake) * 8;
        if (t.shake <= 0) { t.state = "up"; t.g.rotation.z = 0; }
      }
    }
  }
}
// a cep: a fat pale stem and a brown cap (shared by every cluster)
const MUSH = {
  stem: new THREE.CylinderGeometry(0.028, 0.038, 0.09, 6), cap: new THREE.SphereGeometry(0.06, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2),
  stemM: mat(0xe2d8bc, { surface: "none" }), capM: mat(0x8a5634, { surface: "none", roughness: 0.6 }),
};
// the clay and moss packed between the cabin's logs, and the boards under its roof: a dark lining inside the walls
// and the roof, so no daylight shows through the seams from inside (the model's own measurements: walls 2.5 out and
// 3.0 back from the middle, eaves at 2.4, the ridge at 4.96; a window in the right-hand wall, the door in front)
function chinking() {
  const g = new THREE.Group(), m = mat(0x2e2218, { surface: "none", side: THREE.DoubleSide });
  const box = (w, h, d, x, y, z, rz = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.rotation.z = rz; g.add(b); };
  const H = 2.45;
  // the side walls, the right one round its window
  box(0.04, H, 5.9, -2.5, H / 2, 0);
  box(0.04, H, 2.1, 2.5, H / 2, -1.9); box(0.04, H, 3.1, 2.5, H / 2, 1.4);
  box(0.04, 1.2, 0.7, 2.5, 0.6, -0.5); box(0.04, H - 2.1, 0.7, 2.5, (2.1 + H) / 2, -0.5);
  // the back wall, and the front round the doorway
  box(5.0, H, 0.04, 0, H / 2, -3.0);
  box(1.8, H, 0.04, -1.56, H / 2, 3.0); box(1.8, H, 0.04, 1.56, H / 2, 3.0); box(1.32, H - 2.1, 0.04, 0, (2.1 + H) / 2, 3.0);
  // the gables
  const tri = new THREE.Shape([new THREE.Vector2(-2.5, 2.4), new THREE.Vector2(2.5, 2.4), new THREE.Vector2(0, 4.85)]);
  for (const z of [-3.0, 3.0]) { const t = new THREE.Mesh(new THREE.ShapeGeometry(tri), m); t.position.z = z; g.add(t); }
  // the roof, inside its own thickness, either side of the ridge
  const slope = Math.atan(0.843), len = 3.07 / Math.cos(slope);
  for (const sx of [-1, 1]) box(len, 0.02, 6.9, sx * 1.535, 4.993 - 0.843 * 1.535, 0, -sx * slope);
  g.traverse(o => { if (o.isMesh) o.receiveShadow = true; });
  return g;
}
// the pond on the map: its shore, and the water inked in a muted blue (and the brook running out of it)
function pondMap(c, X, Z, w) {
  const B = w && w.brook;
  if (B) {
    c.strokeStyle = "rgba(92,122,138,0.85)"; c.lineCap = "round"; c.lineWidth = Math.max(1.6, Math.abs(X(1) - X(0)) * 2.0);
    c.beginPath(); B.pts.forEach((p, i) => i ? c.lineTo(X(p.x), Z(p.z)) : c.moveTo(X(p.x), Z(p.z))); c.stroke();
    // (the brook's pool: gone)
  }
  c.beginPath();
  for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2, r = pondR(a); const x = X(POND.x + Math.cos(a) * r), y = Z(POND.z + Math.sin(a) * r); i ? c.lineTo(x, y) : c.moveTo(x, y); }
  c.fillStyle = "rgba(92,122,138,0.85)"; c.fill();
  c.strokeStyle = "rgba(48,64,72,0.7)"; c.lineWidth = 1.2; c.stroke();
}
// leaves thrown up as a bush comes down, falling and fading
function leafBurst(root, x, y, z, color) {
  const geo = new THREE.PlaneGeometry(0.09, 0.06), m = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true });
  const bits = [];
  for (let i = 0; i < 16; i++) { const b = new THREE.Mesh(geo, m); b.position.set(x + (Math.random() - 0.5) * 0.6, y + Math.random() * 0.4, z + (Math.random() - 0.5) * 0.6); b.userData.v = new THREE.Vector3((Math.random() - 0.5) * 2, 1 + Math.random() * 1.5, (Math.random() - 0.5) * 2); b.rotation.set(Math.random() * 3, Math.random() * 3, 0); root.add(b); bits.push(b); }
  let t = 0;
  const tick = dt => {
    t += dt;
    for (const b of bits) { b.userData.v.y -= 4 * dt; b.userData.v.multiplyScalar(Math.pow(0.4, dt)); b.position.addScaledVector(b.userData.v, dt); b.rotation.x += dt * 4; b.rotation.y += dt * 3; }
    m.opacity = Math.max(0, 1 - t / 1.6);
    if (t > 1.6) { for (const b of bits) root.remove(b); geo.dispose(); m.dispose(); const i = G.onFrame.indexOf(tick); if (i >= 0) G.onFrame.splice(i, 1); }
  };
  G.onFrame.push(tick);
}
let CLOTH_MAT = null;
export { STACK, BLOCK, FIRE };
const UP_AXIS = new THREE.Vector3(0, 1, 0);
// how a tree falls, from where it stands (the same tree always falls the same way)
function fallOf(t) {
  const h = (x => x - Math.floor(x))(Math.sin(t.x * 12.9898 + t.z * 78.233) * 43758.5453), h2 = (x => x - Math.floor(x))(Math.sin(t.x * 39.3468 + t.z * 11.135) * 24634.634);
  const kind = t.src && t.src.kind, tall = Math.max(5, t.h || 9);
  return {
    // (the gravity on a trunk turning about its foot, 3g/2 over its height: a tall tree comes down slower)
    k: 1.5 * 9.8 / tall * (0.85 + h * 0.3) * (kind === "birch" ? 1.25 : 1),
    rest: Math.PI / 2 - 0.05 - h2 * 0.16,
    twist: (h - 0.5) * 0.7,
    roll: (h2 - 0.5) * 0.25,
    // (how much of its swing it keeps, bouncing back up off its branches)
    bounce: 0.16 + h * 0.12,
  };
}
void prismGeo;
