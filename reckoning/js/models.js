// ===========================================================================
//  FORESTER: RECKONING — Copyright (c) 2026 Roan Fraese / DeadlyDog Productions
// ===========================================================================

// People, trees, and the furniture of a life: all built from primitives at
// load, the way the first Forester built its sounds instead of loading them.

import { buildCabin, buildRuin, buildHearth } from "./logcabin.js";
import { layPallet, layBed } from "./bedding.js";
import { loadPose, rodEnds, ROD_GEO } from "./reload.js";
import { THREE, mat, MAT, Builder, prismGeo, makeFlame, rng, TAU, addDetail, addHook, noSnow, ownGrainAll, shine, inheritHooks } from "./core.js";
import { translucent } from "./aaa.js";
import { mergeVertices, mergeGeometries } from "../lib/utils/BufferGeometryUtils.js";
import { attachCloth, clothMerged, clothSrcOf, clothSimOf } from "./cloth.js";
import { tailor } from "./garments.js";

// ---------------------------------------------------------------------------
//  people
// ---------------------------------------------------------------------------
// A person faces +Z. `update(dt, speed)` animates the walk; `pose` switches
// the arms into holding a torch, swinging an axe, reading a writ, sitting.
const SKIN = [0xe8c4a0, 0xd9ab84, 0xc99672, 0xf0d2b4];
const HAIR = [0x3b2a1e, 0x5a3d25, 0x8a6a3c, 0x1f1a17, 0xa88a5a, 0x6b6b6b];

// Every person is built from the same few dozen shapes; they are made once.
const _geo = {};
function GEO(k, f) { if (!_geo[k]) { _geo[k] = f(); _geo[k]._shared = true; } return _geo[k]; }
function shade(hex, l) { const c = new THREE.Color(hex); c.offsetHSL(0, 0, l); return c.getHex(); }

// ---------------------------------------------------------------------------
//  a hat from another outfit: every townsperson is the one rig, so the hat made for one head fits any — taken from
//  that model, bound to this one's bones, in this one's hat colour (and this one's own hat taken off)
// ---------------------------------------------------------------------------
// (the hat's shape made over into this body's own frame and bones — as it sat on its own model's head, so on this one's
//  — so it's one more piece of this body's, and a crowd's men merge it with the rest: left on its own model's bones, a
//  merged man wore it at his hip. Made once for each hat and body)
const REFIT = new Map();
function refitHat(sm, body, key) {
  const had = REFIT.get(key); if (had) return had;
  const sb = sm.skeleton.bones, db = body.skeleton.bones, map = sb.map(b => db.findIndex(x => x.name === b.name));
  if (map.some(i => i < 0)) return null;
  const T = sb.map((b, i) => new THREE.Matrix4().copy(body.bindMatrixInverse).multiply(body.skeleton.boneInverses[map[i]].clone().invert()).multiply(sm.skeleton.boneInverses[i]).multiply(sm.bindMatrix));
  const G = sm.geometry, P = G.attributes.position, N = G.attributes.normal, UV = G.attributes.uv, SI = G.attributes.skinIndex, SW = G.attributes.skinWeight, n = P.count;
  // (and both faces of it: a brim is one sheet, drawn from its own model's two-sided cloth, and a crowd's men are merged
  //  into a cloth drawn from the front only — without its back, the hat was gone from behind. The back a copy of each
  //  vertex, n on, its normal turned about)
  const pos = new Float32Array(n * 6), nor = new Float32Array(n * 6), si = new Uint16Array(n * 8), sw = new Float32Array(n * 8), v = new THREE.Vector3(), nm = new THREE.Matrix3();
  if (!N) return null;
  for (let k = 0; k < n; k++) {
    // (a hat sits on the head alone: each vertex the bone that held it most)
    let b = 0, w = -1; for (let q = 0; q < 4; q++) { const x = SW.getComponent(k, q); if (x > w) { w = x; b = SI.getComponent(k, q); } }
    v.fromBufferAttribute(P, k).applyMatrix4(T[b]); for (const j of [k, k + n]) { pos[j * 3] = v.x; pos[j * 3 + 1] = v.y; pos[j * 3 + 2] = v.z; }
    nm.getNormalMatrix(T[b]); v.fromBufferAttribute(N, k).applyMatrix3(nm).normalize();
    nor[k * 3] = v.x; nor[k * 3 + 1] = v.y; nor[k * 3 + 2] = v.z; nor[(k + n) * 3] = -v.x; nor[(k + n) * 3 + 1] = -v.y; nor[(k + n) * 3 + 2] = -v.z;
    for (const j of [k, k + n]) { si[j * 4] = map[b]; sw[j * 4] = 1; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  g.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4)); g.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4));
  if (UV) { const uv = new Float32Array(n * 4); for (let k = 0; k < n; k++) for (const j of [k, k + n]) { uv[j * 2] = UV.getX(k); uv[j * 2 + 1] = UV.getY(k); } g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); }
  const I = G.index ? Array.from(G.index.array) : Array.from({ length: n }, (_, i) => i), J = I.slice();
  for (let i = 0; i < I.length; i += 3) J.push(I[i] + n, I[i + 2] + n, I[i + 1] + n);
  g.setIndex(J);
  g.computeBoundingBox(); g.computeBoundingSphere();
  REFIT.set(key, g);
  return g;
}
function borrowHat(P, scene, from, colour) {
  const src = MODELS[from]; if (!src) return false;
  let sm = null; src.scene.traverse(o => { if (!sm && o.isSkinnedMesh && /_hat$/i.test(o.name)) sm = o; });
  if (!sm) return false;
  let body = null; scene.traverse(o => { if (!body && o.isSkinnedMesh && /_body(_\d+)?$/i.test(o.name)) body = o; });
  if (!body) return false;
  const g = refitHat(sm, body, `${from}>${P.root.userData.modelKey || body.name}`); if (!g) return false;
  const m = sm.material.clone(); if (colour != null) m.color.set(colour);
  addDetail(m, { scale: 2, amount: 0.22, grain: 0.6, surface: "cloth" });
  const h = new THREE.SkinnedMesh(g, m); h.name = "worn_hat";
  body.parent.add(h); h.position.copy(body.position); h.quaternion.copy(body.quaternion); h.scale.copy(body.scale);
  h.bind(body.skeleton, body.bindMatrix.clone());
  h.castShadow = true; h.frustumCulled = false;
  // (seen from far off, as it is: a hat is few facets)
  h.userData.farGeo = g;
  scene.traverse(o => { if (o.isMesh && o !== h && /_hat$/i.test(o.name)) o.visible = false; });
  P.hat = h;
  return true;
}
// a hat's trimmings — the cockade or ribbon, the plume, the green sprig or wisp of straw an army wore in it for a field
// sign, the Hungarian's crane feather — built about the hat as it sits on this model's head, and skinned to the head's
// bone, so a crowd's men merge them with their other pieces (see mergeRig). trims: [{ k, c: [colour, colour…] }]
const TRIM_GEO = new Map();
const trimLeaf = (w, l) => { const g = new THREE.SphereGeometry(1, 6, 4); g.scale(w, l, w * 0.25); g.translate(0, l, 0); return g; };
function trimParts(k, bb, u) {
  // (the hat's own measure: its middle, its half-width and depth, its crown's height — and u, a metre in its space)
  const cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2, hw = (bb.max.x - bb.min.x) / 2, hd = (bb.max.z - bb.min.z) / 2, h = bb.max.y - bb.min.y, y0 = bb.min.y;
  const out = [], put = (g, c, x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => { g.scale(s * u, s * u, s * u); g.rotateZ(rz); g.rotateX(rx); g.rotateY(ry); g.translate(x, y, z); out.push([g, c]); };
  // (worn on the left of the crown, as cockades and favours were: the man's left is +x, his front +z)
  const lx = cx + hw * 0.5, lz = cz + hd * 0.3, ly = y0 + h * 0.5, out45 = Math.PI / 4;
  if (k === "cockade") {
    const a = new THREE.CylinderGeometry(0.046, 0.046, 0.01, 14); a.rotateX(Math.PI / 2);
    const b = new THREE.CylinderGeometry(0.021, 0.021, 0.014, 10); b.rotateX(Math.PI / 2);
    put(a, 0, lx, ly, lz, 0, out45); put(b, 1, lx + 0.004 * u, ly, lz + 0.004 * u, 0, out45);
  } else if (k === "plume") {
    // (an ostrich feather: from the left of the crown, laid back along the brim and curling down over it behind — one
    //  soft blade swept along the curve, broad in the middle, the fronds rippling along its edges)
    const curve = new THREE.CatmullRomCurve3([0, 0.2, 0.42, 0.62, 0.8, 1].map(t => new THREE.Vector3(lx - t * hw * 0.3, y0 + h * (0.6 + Math.sin(t * Math.PI * 0.9) * 0.34 - t * t * 0.42), lz - t * hd * 1.2)));
    const N = 22, R = 8, pos = [], idx = [], T = new THREE.Vector3(), Nn = new THREE.Vector3(), Bn = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i <= N; i++) {
      const t = i / N, P = curve.getPointAt(t); curve.getTangentAt(t, T);
      Bn.crossVectors(T, UP).normalize(); Nn.crossVectors(Bn, T).normalize();
      // (wide across, thin through; tapered at the quill and the tip; the edge rippled into fronds)
      const w = (0.008 + Math.sin(Math.min(1, t * 1.15) * Math.PI) * 0.03) * u, th = (0.006 + Math.sin(t * Math.PI) * 0.016) * u;
      for (let j = 0; j < R; j++) {
        const a = j / R * Math.PI * 2, c = Math.cos(a), fr = 1 + 0.18 * Math.sin(t * 40 + j) * Math.abs(c);
        pos.push(P.x + Bn.x * c * w * fr + Nn.x * Math.sin(a) * th - Nn.x * c * c * w * 0.35, P.y + Bn.y * c * w * fr + Nn.y * Math.sin(a) * th - Nn.y * c * c * w * 0.35, P.z + Bn.z * c * w * fr + Nn.z * Math.sin(a) * th - Nn.z * c * c * w * 0.35);
      }
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < R; j++) { const a = i * R + j, b = i * R + (j + 1) % R, c = a + R, d = b + R; idx.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); out.push([g, 0]);
  } else if (k === "sprig") {
    // (a sprig of green — oak or fir — tucked in at the left, its leaves fanned up)
    for (let i = 0; i < 5; i++) put(trimLeaf(0.014, 0.045), 0, lx, ly, lz, 0, out45, (i - 2) * 0.32 - 0.25);
  } else if (k === "straw") {
    for (let i = 0; i < 7; i++) { const g = new THREE.CylinderGeometry(0.003, 0.003, 0.11, 4); g.translate(0, 0.05, 0); put(g, 0, lx, ly, lz, (i % 3 - 1) * 0.12, out45, (i - 3) * 0.12 - 0.3); }
  } else if (k === "kuchma") {
    // (the Zaporozhian's tall cap of black lambskin, worn over his own, with the red cloth bag — the shlyk — sewn in its
    //  crown and hung down over the side, a tassel at its end; the fur ruffled, not a drum)
    const r = Math.max(hw, hd) * 1.18, top = y0 + Math.max(h, 0.1 * u) + 0.035 * u, fur = new THREE.CylinderGeometry(r * 1.12, r, top - y0 + 0.02 * u, 20, 6, true);
    const p = fur.attributes.position;
    for (let i = 0; i < p.count; i++) { const n = Math.sin(i * 12.9898) * 43758.5453, f = 1 + ((n - Math.floor(n)) - 0.5) * 0.16; p.setXYZ(i, p.getX(i) * f, p.getY(i), p.getZ(i) * f); }
    fur.computeVertexNormals(); put(fur, 0, cx, (y0 + top) / 2 - 0.01 * u, cz);
    const crown = new THREE.SphereGeometry(r * 1.08, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2); crown.scale(1, 0.32, 1); put(crown, 1, cx, top - 0.01 * u, cz);
    // (the bag: from the crown, over the left side and down)
    const bag = new THREE.CatmullRomCurve3([[0, 0.0, -0.05], [0.45, 0.03, -0.15], [0.9, 0.0, -0.25], [1.16, -0.08, -0.3], [1.22, -0.2, -0.3]].map(([x, y, z]) => new THREE.Vector3(cx + x * r, top + y * u, cz + z * r)));
    put(new THREE.TubeGeometry(bag, 14, 0.034, 8, false), 1, 0, 0, 0);
    const tb = bag.getPointAt(1), tassel = new THREE.ConeGeometry(0.018, 0.05, 8); put(tassel, 2, tb.x, tb.y - 0.03 * u, tb.z);
  } else if (k === "lace") {
    // (a tape or a lace round the edge of the brim: worsted for a corporal, silver or gold for a sergeant or an officer)
    const r = Math.max(hw, hd) * 0.97, g = new THREE.TorusGeometry(r, 0.0065, 4, 40); g.rotateX(Math.PI / 2); g.scale(hw / Math.max(hw, hd), 1, hd / Math.max(hw, hd));
    put(g, 0, cx, y0 + h * 0.08, cz);
  } else if (k === "bag") {
    // (a grenadier's cap: its cloth bag from the crown hung down behind, a tassel at its end)
    const top = y0 + h * 0.92, bag = new THREE.CatmullRomCurve3([[0, 0, 0.1], [0, 0.02, -0.25], [0, -0.12, -0.75], [0.1, -0.35, -1.0], [0.12, -0.55, -1.02]].map(([x, yy, z]) => new THREE.Vector3(cx + x * hw, top + yy * h, cz + z * hd)));
    put(new THREE.TubeGeometry(bag, 14, 0.032, 8, false), 0, 0, 0, 0);
    const tb = bag.getPointAt(1), tassel = new THREE.ConeGeometry(0.018, 0.05, 8); put(tassel, 1, tb.x, tb.y - 0.03 * u, tb.z);
  } else if (k === "aigrette") {
    // (a crane's or heron's feather standing up from a jewel at the front)
    const j = new THREE.SphereGeometry(0.018, 8, 6); put(j, 1, cx, y0 + h * 0.62, cz + hd * 0.92);
    put(trimLeaf(0.012, 0.09), 0, cx, y0 + h * 0.66, cz + hd * 0.85, -0.25);
  }
  return out;
}
function trimHat(P, scene, trims) {
  let hat = P.hat || null;
  if (!hat) scene.traverse(o => { if (!hat && o.isSkinnedMesh && /_hat$/i.test(o.name) && o.visible) hat = o; });
  if (!hat) return;
  const head = hat.skeleton.bones.findIndex(b => /^head$/i.test(b.name)); if (head < 0) return;
  const G = hat.geometry; if (!G.boundingBox) G.computeBoundingBox();
  // (the models are made in metres)
  const u = 1;
  for (const t of trims) {
    const gk = `${G.uuid}|${t.k}`;
    let parts = TRIM_GEO.get(gk);
    if (!parts) {
      parts = trimParts(t.k, G.boundingBox, u).reduce((m, [g, c]) => { const ng = g.index ? g.toNonIndexed() : g; ng.deleteAttribute("uv"); (m[c] = m[c] || []).push(ng); return m; }, []).map(list => {
        const g = mergeGeometries(list); const n = g.attributes.position.count;
        const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) { si[i * 4] = head; sw[i * 4] = 1; }
        g.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4)); g.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4)); return g;
      });
      TRIM_GEO.set(gk, parts);
    }
    parts.forEach((g, i) => {
      if (!g) return;
      const m = t.k === "lace" && t.c[0] !== 0xd6ccb0 ? mat(t.c[0], { metalness: 0.7, roughness: 0.45 }) : mat(t.c[Math.min(i, t.c.length - 1)], { roughness: t.k === "aigrette" && i ? 0.4 : 0.92, surface: "cloth" }); m.userData.part = "trim";
      const sk = new THREE.SkinnedMesh(g, m); sk.name = `trim_${t.k}${i}`; sk.userData.farGeo = g;
      hat.parent.add(sk); sk.position.copy(hat.position); sk.quaternion.copy(hat.quaternion); sk.scale.copy(hat.scale);
      sk.bind(hat.skeleton, hat.bindMatrix.clone()); sk.castShadow = true; sk.frustumCulled = false;
    });
  }
}
// the marks of rank on the body (see battle.js rankDress): a sash about the waist, knotted on the left hip with its ends
// hanging, and a gorget at the throat — made to the coat as it's cut on this model, and skinned to the hips and the
// chest, so they move with him
const RANK_GEO = new Map();
// (men whose dress has a sash about the waist already: an officer's is that one, in his colour)
const OWN_SASH = /^(haiduk|janissary)/;
// how far out the man's dressed trunk reaches, by height and by the way round him: measured off the coat as it is cut
// (and what's worn over it), its sleeves left out. Steel and silk are laid on this, so they're never inside the cloth
function trunkOf(meshes, y0, y1) {
  const NA = 36, NY = 24, R = new Float32Array(NA * NY), v = new THREE.Vector3(); let zc = 0;
  for (const m of meshes) {
    const P = m.geometry.attributes.position, SI = m.geometry.attributes.skinIndex, SW = m.geometry.attributes.skinWeight, arm = m.skeleton.bones.map(b => /arm|hand|shoulder/i.test(b.name));
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i); const fy = (v.y - y0) / (y1 - y0) * (NY - 1); if (fy < -0.5 || fy > NY - 0.5) continue;
      let k = 0; for (let q = 0; q < 4; q++) if (arm[SI.getComponent(i, q)]) k += SW.getComponent(i, q); if (k > 0.45) continue;
      const r = Math.hypot(v.x, v.z - zc), a = Math.round(((Math.atan2(v.x, v.z - zc) / (Math.PI * 2)) % 1 + 1) % 1 * NA) % NA, j = Math.round(fy);
      if (r > R[j * NA + a]) R[j * NA + a] = r;
    }
  }
  // (the gaps filled from round about, and the folds evened out)
  for (let it = 0; it < 8; it++) { const S = R.slice(); for (let j = 0; j < NY; j++) for (let a = 0; a < NA; a++) if (!S[j * NA + a]) { const n = [S[j * NA + (a + 1) % NA], S[j * NA + (a + NA - 1) % NA], j ? S[(j - 1) * NA + a] : 0, j < NY - 1 ? S[(j + 1) * NA + a] : 0].filter(x => x > 0); if (n.length) R[j * NA + a] = n.reduce((x, y) => x + y) / n.length; } }
  for (let it = 0; it < 2; it++) { const S = R.slice(), g = (j, a) => S[Math.min(NY - 1, Math.max(0, j)) * NA + (a + NA) % NA]; for (let j = 0; j < NY; j++) for (let a = 0; a < NA; a++) R[j * NA + a] = Math.max(g(j, a) * 0.985, (g(j, a) * 2 + g(j, a + 1) + g(j, a - 1) + g(j + 1, a) + g(j - 1, a)) / 6); }
  return (y, t) => { const fy = Math.min(NY - 1.001, Math.max(0, (y - y0) / (y1 - y0) * (NY - 1))), j = Math.floor(fy), u = fy - j, fa = ((t / (Math.PI * 2)) % 1 + 1) % 1 * NA, a = Math.floor(fa) % NA, w = fa - Math.floor(fa), b = (a + 1) % NA;
    return (R[j * NA + a] * (1 - w) + R[j * NA + b] * w) * (1 - u) + (R[(j + 1) * NA + a] * (1 - w) + R[(j + 1) * NA + b] * w) * u; };
}
function dressRank(P, scene, o) {
  let coat = null, belt = null;
  scene.traverse(m => { if (!m.isSkinnedMesh) return; if (/_coat$/i.test(m.name)) coat = m; if (/_belt$/i.test(m.name)) belt = m; });
  if (!coat) return;
  const bones = coat.skeleton.bones, bi = n => bones.findIndex(b => b.name === n), hips = bi("hips"), chest = bi("chest");
  if (hips < 0 || chest < 0) return;
  const CG = coat.geometry; if (!CG.boundingBox) CG.computeBoundingBox(); const C = CG.boundingBox;
  const B = belt ? (belt.geometry.boundingBox || (belt.geometry.computeBoundingBox(), belt.geometry.boundingBox)) : null;
  const skin = (g, bone) => { const n = g.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) { si[i * 4] = bone; sw[i * 4] = 1; } g.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4)); g.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4)); return g; };
  const flat = g => { const n = g.index ? g.toNonIndexed() : g; if (n.attributes.uv) n.deleteAttribute("uv"); return n; };
  const pieces = [];
  const over = []; scene.traverse(m => { if (m.isSkinnedMesh && /_(sash|belt|leather_b|vest|linen|linen2)$/i.test(m.name)) over.push(m); });
  let trunk = null; const T = () => trunk ||= trunkOf([coat, ...over], 0.95, C.max.y - 0.03);
  // (the sash lies just over the sword belt, at the small of the back)
  const waist = () => (B ? Math.max(B.max.y, 1.065) : 1.065) + 0.032;
  const sheet = (NA, NY, at, shut = true) => { const pos = [], idx = []; for (let j = 0; j <= NY; j++) for (let i = 0; i <= NA; i++) pos.push(...at(i / NA, j / NY)); for (let j = 0; j < NY; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i, b = a + 1, c = a + NA + 1, d = c + 1; idx.push(a, b, c, c, b, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    if (shut) { const n = g.attributes.normal; for (let j = 0; j <= NY; j++) { const a = j * (NA + 1), b = a + NA, x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); } } return g; };
  const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const geoOf = (key, bone, make) => { for (const f of ["", "|far"]) if (!RANK_GEO.has(key + f)) RANK_GEO.set(key + f, skin(flat(make(!!f)), bone)); return [RANK_GEO.get(key), RANK_GEO.get(key + "|far")]; };
  if (o.waistSash != null && !OWN_SASH.test(P.root.userData.modelKey || "")) {
    const gs = geoOf(`${CG.uuid}|sash`, hips, far => {
      // (silk wound round the waist over the coat, in soft folds)
      const wy = waist(), H = 0.085, t = T();
      const ring = sheet(far ? 14 : 44, far ? 2 : 7, (u, v) => { const a = u * Math.PI * 2, y = wy + (v - 0.5) * H + Math.sin(a) * 0.008, r = Math.max(t(y, a), t(wy, a)) + 0.004 + 0.011 * Math.sin(v * Math.PI) + (far ? 0 : 0.0028 * Math.sin(v * 15 + a * 3)); return [Math.sin(a) * r, y, Math.cos(a) * r]; });
      // (the knot on the left hip, and its two ends hanging to the thigh, fringed)
      const a0 = 1.25, r0 = t(wy, a0) + 0.014, kx = Math.sin(a0) * r0, kz = Math.cos(a0) * r0;
      const knot = new THREE.SphereGeometry(0.034, far ? 6 : 12, far ? 4 : 9); knot.scale(0.65, 1, 0.9); knot.rotateY(a0 - Math.PI / 2); knot.translate(kx, wy, kz);
      const ends = [-0.09, 0.1].map((sp, j) => sheet(far ? 2 : 6, far ? 2 : 9, (u, v) => { const w = 0.018 + 0.024 * Math.sqrt(v), L = 0.3 - j * 0.06, y = wy - 0.015 - v * L, a = a0 + sp * (0.5 + v) + (u - 0.5) * w * 2 / r0, r = Math.max(t(Math.max(0.97, y), a), r0 - 0.01) + 0.012 + j * 0.006 + 0.005 * Math.cos(u * 12) * v; return [Math.sin(a) * r, y - (u - 0.5) * sp * 0.1, Math.cos(a) * r]; }, false));
      return mergeGeometries([ring, knot, ...ends].map(flat)); });
    const m = mat(o.waistSash, { roughness: 0.75, surface: "cloth", side: THREE.DoubleSide }); pieces.push([...gs, m, "sash"]);
  }
  if (o.cuirass != null) {
    const gs = geoOf(`${CG.uuid}|cuirass${o.waistSash != null ? "s" : ""}`, chest, far => {
      // (breast and back: two plates meeting under the arms, cut low at the throat and round the arm holes, the breast
      //  with its ridge down the middle, the rim turned out at the waist; two straps over the shoulders hold them)
      const t = T(), y0 = waist() + (o.waistSash != null ? 0.03 : -0.012), top = C.max.y, NA = far ? 20 : 64, NY = far ? 5 : 16;
      const topY = a => { const c = Math.cos(a), side = Math.abs(Math.sin(a)); const fr = c > 0 ? top - 0.085 : top - 0.06; return fr - (fr - (top - 0.225)) * ss(0.62, 0.97, side) - (c > 0 ? 0.018 : 0) * (1 - ss(0, 0.45, side)); };
      const rad = (y, a) => { let r = 0; for (const d of [-0.02, 0, 0.02]) r = Math.max(r, t(y + d, a), t(y, a + d * 3)); return r; };
      const shell = sheet(NA, NY, (u, v) => { const a = u * Math.PI * 2, y = y0 + (topY(a) - y0) * v, fr = Math.max(0, Math.cos(a)); let r = rad(y, a) + 0.013; r += 0.016 * Math.pow(fr, 14) * (1 - ss(0.55, 1, v)) + 0.012 * fr * Math.sin(Math.min(1, v * 1.4) * Math.PI); r += 0.016 * (1 - ss(0, 0.09, v)) + 0.005 * ss(0.94, 1, v); return [Math.sin(a) * r, y, Math.cos(a) * r]; });
      // (the straps lie on the shoulders: how high the coat is there, from front to back)
      const top2 = e => { const P = CG.attributes.position, N = 17, h = new Float32Array(N), Z = k => -0.12 + k * 0.015; for (let i = 0; i < P.count; i++) { const x = P.getX(i) * e, y = P.getY(i); if (x < 0.06 || x > 0.115 || y < top - 0.2) continue; const k = Math.round((P.getZ(i) + 0.12) / 0.015); if (k >= 0 && k < N && y > h[k]) h[k] = y; }
        return z => { let y = 0, w = 0; for (let k = 0; k < N; k++) if (h[k]) { const d = Math.exp(-Math.pow((Z(k) - z) / 0.014, 2)); y += h[k] * d; w += d; } return w > 1e-3 ? y / w : top - 0.1; }; };
      const straps = [-1, 1].map(e => { const hy = top2(e); let zf = 0.13, zb = -0.13; const lim = top - 0.105; while (zf > 0.02 && hy(zf) < lim) zf -= 0.004; while (zb < -0.02 && hy(zb) < lim) zb += 0.004;
        return sheet(far ? 1 : 4, far ? 5 : 18, (u, v) => { const x = e * (0.088 + (u - 0.5) * 0.034), z = zf + 0.014 + (zb - zf - 0.028) * v, end = Math.max(0, 1 - Math.min(v, 1 - v) / 0.12); return [x, hy(Math.min(zf, Math.max(zb, z))) + 0.009 - end * end * 0.035, z + (v < 0.5 ? 1 : -1) * end * 0.006]; }, false); });
      return mergeGeometries([shell, ...straps].map(flat)); });
    const m = mat(o.cuirass, { metalness: 0.8, roughness: 0.38, side: THREE.DoubleSide }); pieces.push([...gs, m, "cuirass"]);
  }
  if (o.gorget != null) {
    const gs = geoOf(`${CG.uuid}|gorget${o.cuirass != null ? "c" : ""}`, chest, far => {
      // (a crescent of plate hung at the throat, over the cravat's ends, lying on the breast)
      const t = T(), cy = C.max.y - 0.085, lift = o.cuirass != null ? 0.03 : 0.012;
      return sheet(far ? 6 : 20, far ? 1 : 4, (u, v) => { const e = (u - 0.5) * 2, w = 0.052 * Math.sqrt(Math.max(0, 1 - e * e * 0.92)), x = e * 0.066, y = cy + e * e * 0.046 - v * w, a = Math.atan2(x, t(y, 0)); return [x, y, Math.cos(a) * (Math.max(t(y, 0), t(y, a)) + lift + 0.006 * Math.sin(v * Math.PI))]; }, false); });
    const m = mat(o.gorget, { metalness: 0.85, roughness: 0.3, side: THREE.DoubleSide }); pieces.push([...gs, m, "gorget"]);
  }
  for (const [g, gf, m, n] of pieces) {
    m.userData.part = "trim";
    const sk = new THREE.SkinnedMesh(g, m); sk.name = `rank_${n}`; sk.userData.farGeo = gf;
    coat.parent.add(sk); sk.position.copy(coat.position); sk.quaternion.copy(coat.quaternion); sk.scale.copy(coat.scale);
    sk.bind(coat.skeleton, coat.bindMatrix.clone()); sk.castShadow = true; sk.frustumCulled = false;
  }
}
// a winged hussar's wings (o.wings: true or 1 for the pair on the back plate, 2 for a single wing up the middle of
// the back in its stead): a wooden rail rising from the small of the back, up behind the head and curling forward over it,
// eagle feathers set in a row along its back edge, dark brown and white. Made once for each coat cut and skinned to the
// chest, one piece in vertex colours, so a battle's crowd merges it with the rest of the man (see mergeRig)
const WING_GEO = new Map();
function wingGeo(C, back, pair, far) {
  const pos = [], col = [], idx = [], dark = new THREE.Color(0x30241a), pale = new THREE.Color(0xd4cab6), brown = new THREE.Color(0x5a4430), wood = new THREE.Color(0x3a2a1c);
  const V = new THREE.Vector3(), push = (v, c) => { pos.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b); return pos.length / 3 - 1; };
  const top = C.max.y, xs = pair ? [-1, 1] : [0];
  for (const s of xs) {
    const x0 = s * 0.085, lean = s * 0.05;
    // (the rail: from the back plate below the shoulder blades, up and a little back, then over and forward above the head)
    const P = [new THREE.Vector3(x0, top - 0.42, back - 0.03), new THREE.Vector3(x0 + lean * 0.4, top + 0.1, back - 0.03),
      new THREE.Vector3(x0 + lean, top + 0.62, back - 0.1), new THREE.Vector3(x0 + lean, top + 0.66, back + 0.22)];
    const at = t => { const u = 1 - t; return new THREE.Vector3().addScaledVector(P[0], u * u * u).addScaledVector(P[1], 3 * u * u * t).addScaledVector(P[2], 3 * u * t * t).addScaledVector(P[3], t * t * t); };
    const tan = t => at(Math.min(1, t + 0.01)).sub(at(Math.max(0, t - 0.01))).normalize();
    // (the rail itself: a squared batten, leather-covered, five-sided round)
    const NS = far ? 8 : 18, NR = far ? 3 : 5, r0 = pos.length / 3;
    for (let i = 0; i <= NS; i++) {
      const t = i / NS, c = at(t), T = tan(t), n = new THREE.Vector3(0, T.z, -T.y).normalize(), b = new THREE.Vector3().crossVectors(T, n).normalize(), rr = 0.016 - t * 0.006;
      for (let k = 0; k < NR; k++) { const a = k / NR * TAU; push(V.copy(c).addScaledVector(n, Math.cos(a) * rr).addScaledVector(b, Math.sin(a) * rr * 0.7), wood); }
    }
    for (let i = 0; i < NS; i++) for (let k = 0; k < NR; k++) { const a = r0 + i * NR + k, b = r0 + i * NR + (k + 1) % NR, c = a + NR, d = b + NR; idx.push(a, c, b, b, c, d); }
    // (the feathers: set in the rail's back edge, raked toward its top, longest at the shoulder of the curve)
    const NF = far ? 16 : 38;
    for (let f = 0; f < NF; f++) {
      const t = 0.1 + f / (NF - 1) * 0.86, root = at(t), T = tan(t), n = new THREE.Vector3(0, T.z, -T.y).normalize();
      const d = n.multiplyScalar(0.55).addScaledVector(T, 0.85).normalize(), w = new THREE.Vector3(1, 0, 0).cross(d).normalize();
      const L = (0.13 + Math.sin(Math.PI * Math.min(1, t * 1.15)) * 0.12) * (0.92 + ((f * 7) % 5) * 0.04), hk = far ? 1.8 : 1;
      const C0 = f % 2 ? pale : dark, CT = f % 2 ? brown : dark;
      const ST = far ? [[0, 0.004], [0.5, 0.017 * hk], [1, 0.003]] : [[0, 0.003], [0.12, 0.012], [0.5, 0.017], [0.82, 0.013], [1, 0.002]], f0 = pos.length / 3;
      for (const [u, hw] of ST) {
        // (each a little curved, the tip falling back from the rake)
        const c = root.clone().addScaledVector(d, u * L).addScaledVector(T, -u * u * L * 0.18), k = u > 0.75 ? (u - 0.75) / 0.25 : 0, cc = C0.clone().lerp(CT, k);
        push(V.copy(c).addScaledVector(w, -hw), cc); push(V.copy(c).setX(c.x + 0.004), cc); push(V.copy(c).addScaledVector(w, hw), cc); push(V.copy(c).setX(c.x - 0.004), cc);
      }
      for (let i = 0; i < ST.length - 1; i++) for (let k = 0; k < 4; k++) { const a = f0 + i * 4 + k, b = f0 + i * 4 + (k + 1) % 4, c = a + 4, e = b + 4; idx.push(a, b, c, b, e, c); }
      idx.push(f0, f0 + 2, f0 + 1, f0, f0 + 3, f0 + 2);
    }
    // (and the socket the rail stands in, strapped to the back plate)
    const s0 = pos.length / 3, sc = at(0), sx = 0.03, sy = 0.07, sz = 0.025;
    for (const [dx, dy, dz] of [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]) push(V.set(sc.x + dx * sx, sc.y + dy * sy + 0.04, sc.z + dz * sz + 0.01), wood);
    for (const q of [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [3, 7, 6, 2], [0, 4, 7, 3], [1, 2, 6, 5]]) idx.push(s0 + q[0], s0 + q[1], s0 + q[2], s0 + q[0], s0 + q[2], s0 + q[3]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  return g;
}
function dressWings(P, scene, o) {
  let coat = null; scene.traverse(m => { if (m.isSkinnedMesh && /_coat$/i.test(m.name)) coat = m; });
  if (!coat) return;
  const bones = coat.skeleton.bones, chest = bones.findIndex(b => b.name === "chest"); if (chest < 0) return;
  const CG = coat.geometry, pair = o.wings !== 2, key = `${CG.uuid}|wings${pair ? 2 : 1}`; let g = WING_GEO.get(key);
  if (!g) {
    if (!CG.boundingBox) CG.computeBoundingBox(); const C = CG.boundingBox, A = CG.attributes.position, y = C.max.y - 0.12;
    // (the back of the coat at the shoulder blades, where the plate sits)
    let back = 0; for (let i = 0; i < A.count; i++) if (Math.abs(A.getY(i) - y) < 0.08 && Math.abs(A.getX(i)) < 0.15) back = Math.min(back, A.getZ(i));
    // (and as seen from far off — past fifteen yards, see rigFar — with fewer and broader feathers)
    const skin = g => { g.computeVertexNormals(); const n = g.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) { si[i * 4] = chest; sw[i * 4] = 1; }
      g.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4)); g.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4)); return g; };
    g = skin(wingGeo(C, back || C.min.z * 0.5, pair)); WING_GEO.set(key, g); WING_GEO.set(key + "|far", skin(wingGeo(C, back || C.min.z * 0.5, pair, true)));
  }
  const m = mat(0xffffff, { vertexColors: true, roughness: 0.82, surface: "none", side: THREE.DoubleSide }); m.userData.part = "wings";
  const sk = new THREE.SkinnedMesh(g, m); sk.name = "wings"; sk.userData.farGeo = WING_GEO.get(key + "|far");
  coat.parent.add(sk); sk.position.copy(coat.position); sk.quaternion.copy(coat.quaternion); sk.scale.copy(coat.scale);
  sk.bind(coat.skeleton, coat.bindMatrix.clone()); sk.castShadow = true; sk.frustumCulled = false;
}
// the stroke on a rigged body, over whatever its clip has the bones doing: each bone turned about the body's own axes
// (taken into the bone's frame), so the rig's own bone rolls don't matter
const _q = new THREE.Quaternion(), _qi = new THREE.Quaternion(), _ax = new THREE.Vector3();
function turnBone(b, root, ax, ang) {
  if (!b || !ang) return;
  // the axis, from the body's frame into the bone's parent's frame, then applied on top of the bone's own turn
  b.parent.getWorldQuaternion(_qi); root.getWorldQuaternion(_q); _qi.invert().multiply(_q);
  _ax.copy(ax).applyQuaternion(_qi).normalize();
  b.quaternion.premultiply(_q.setFromAxisAngle(_ax, ang));
}
const AX = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
function swimBones(P, dt) {
  const B = P.bones || {}, k = P.swimK, c = ((P.poseT || 0) * 0.55) % 1;
  const out = c < 0.3 ? c / 0.3 : c < 0.65 ? 1 : 1 - (c - 0.65) / 0.35, wide = c < 0.3 ? 0 : c < 0.65 ? (c - 0.3) / 0.35 : 1 - (c - 0.65) / 0.35;
  const kick = Math.sin(c * Math.PI * 2);
  P.root.updateMatrixWorld(true);
  P._swimBack = ["upper_arm.L", "upper_arm.R", "forearm.L", "forearm.R", "thigh.L", "thigh.R", "shin.L", "shin.R", "neck"].filter(n => B[n]).map(n => [B[n], B[n].quaternion.clone()]);
  for (const [side, s] of [["L", 1], ["R", -1]]) {
    // (arms: raised forward over the head, swept out to the side, drawn back in)
    turnBone(B["upper_arm." + side], P.body, AX.x, -(1.2 + out * 1.4) * k);
    turnBone(B["upper_arm." + side], P.body, AX.z, s * wide * 0.9 * k);
    turnBone(B["forearm." + side], P.body, AX.x, -(1 - out) * 0.9 * k);
    // (legs: a frog kick)
    turnBone(B["thigh." + side], P.body, AX.x, kick * 0.35 * k);
    turnBone(B["thigh." + side], P.body, AX.z, s * Math.max(0, kick) * 0.3 * k);
    turnBone(B["shin." + side], P.body, AX.x, Math.max(0, -kick) * 0.8 * k);
  }
  // (the head held up out of the water)
  turnBone(B.neck, P.body, AX.x, -0.9 * k);
}
function swimLay(P, dt) {
  P.swimK = (P.swimK || 0) + ((P.pose === "swim" ? 1 : 0) - (P.swimK || 0)) * Math.min(1, dt * 4);
  const k = P.swimK;
  P.body.rotation.x = (P.body.rotation.x || 0) * (1 - k) + 1.3 * k;
  P.body.position.y = 0.86 * k; P.body.position.z = -0.75 * k;
}
// ---- a long arm held in both hands ----
// The weapon is set at the right shoulder — at the cheek when aiming, slanted across the chest at the ready — and each
// hand brought onto its grip by bending the arm at the shoulder and the elbow (a two-bone reach: the elbow kept down
// and out, as a man's is when he shoulders a gun). P.aimHold(obj, {base, grips, aim, ready}) sets it; null lets go.
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3(), _f = new THREE.Vector3();
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qc = new THREE.Quaternion();
// (where a bone is, and how it's turned, read straight off its world matrix: aimPlace has the whole man placed first,
//  and each swing places what hangs from the bone it turned, so these are fresh — three's own getters would place
//  every bone up to the scene again for each, near two thousand times a frame in a battle)
const _ws = new THREE.Vector3(), _wp = new THREE.Vector3();
const wPos = (o, v) => v.setFromMatrixPosition(o.matrixWorld), wQuat = (o, q) => (o.matrixWorld.decompose(_wp, q, _ws), q);
function swing(bone, fromW, toW) {
  // turn a bone so that a direction (world) on it points along another
  _qa.setFromUnitVectors(fromW.clone().normalize(), toW.clone().normalize());
  wQuat(bone, _qb); wQuat(bone.parent, _qc);
  bone.quaternion.copy(_qc.invert().multiply(_qa.multiply(_qb)));
  bone.updateMatrixWorld(true);
}
function reach(up, fore, hand, T, pole) {
  if (!up || !fore || !hand) return;
  const u = wPos(up, _a), e0 = wPos(fore, _b), h0 = wPos(hand, _c);
  const palm = _d.copy(h0).sub(e0).normalize().multiplyScalar(0.07).add(h0);
  const A = u.distanceTo(e0), Bl = e0.distanceTo(palm), toT = _e.copy(T).sub(u), dist = toT.length();
  const d = Math.max(Math.abs(A - Bl) + 1e-3, Math.min(A + Bl - 1e-3, dist)), dir = toT.normalize();
  const pl = _f.copy(pole).sub(u); pl.addScaledVector(dir, -pl.dot(dir)); if (pl.lengthSq() < 1e-8) pl.set(0, -1, 0); pl.normalize();
  const x = (A * A - Bl * Bl + d * d) / (2 * d), hh = Math.sqrt(Math.max(0, A * A - x * x));
  const elbow = u.clone().addScaledVector(dir, x).addScaledVector(pl, hh);
  swing(up, e0.clone().sub(u), elbow.clone().sub(u));
  const e1 = wPos(fore, new THREE.Vector3()), h1 = wPos(hand, new THREE.Vector3());
  const palm1 = h1.clone().sub(e1).normalize().multiplyScalar(0.07).add(h1);
  swing(fore, palm1.sub(e1), T.clone().sub(e1));
}
function aimPlace(P, dt) {
  const H = P.aimH; if (!H) return;
  const B = P.bones || {}, root = P.root, obj = H.obj;
  P.aimK = (P.aimK ?? 0) + ((P.aimWant ? 1 : 0) - (P.aimK ?? 0)) * Math.min(1, dt * 7);
  const k = P.aimK * P.aimK * (3 - 2 * P.aimK);
  // (placed now only what the hold reads — where the man stands, and each arm from the shoulder out — not every piece
  //  of him: the rest is placed as he's drawn, and fifty men aiming each placed whole was most of a millisecond)
  const shR = B["upper_arm.R"] || P.armR, shL = B["upper_arm.L"] || P.armL;
  root.updateWorldMatrix(true, false);
  for (const s of [shR, shL]) if (s) { s.parent.updateWorldMatrix(true, false); s.updateMatrixWorld(true); }
  const sR = root.worldToLocal(shR.getWorldPosition(new THREE.Vector3())), sL = root.worldToLocal(shL.getWorldPosition(new THREE.Vector3()));
  const inw = Math.sign(sL.x - sR.x) || 1;
  // loading (reload.js): stood up before the chest, muzzle up, the free hand going to the lock, the muzzle, the rod
  // a pike's hold (a spear, a bayonet): low in both hands, the point up before the face; the thrust drawn back a hand's
  // breadth, then driven straight out along its line, held a moment, and recovered
  if (H.pike) {
    const t = P.thrustT ?? 9, e = x => x * x * (3 - 2 * x);
    const th = t < 0.12 ? -0.35 * e(t / 0.12) : t < 0.24 ? -0.35 + 1.35 * e((t - 0.12) / 0.12) : t < 0.36 ? 1 : t < 0.7 ? 1 - e((t - 0.36) / 0.34) : 0;
    const L = (a, b) => a + (b - a) * th, at = H.ready.map((v, i) => L(v, H.lunge[i]));
    obj.position.set(sR.x + inw * at[0], sR.y + at[1], sR.z + at[2]);
    obj.quaternion.setFromEuler(new THREE.Euler(-L(H.lift, H.lunge[3]), 0, -inw * L(H.across, H.lunge[4]), "ZYX")).multiply(H.base);
    obj.updateMatrixWorld(true);
  }
  if (H.bow) { bowPlace(P, H, obj, k, sR, sL, inw, root); return; }
  const LP = !H.pike && P.load && obj.userData.muzzle ? loadPose(P.load.kind, P.load.e) : null, up = LP ? LP.up : 0, pr = LP ? LP.prime : 0;
  const LOADAT = P.load && P.load.kind === "pistol" ? [0.16, -0.3, 0.3] : [0.2, -0.62, 0.32];
  if (!H.pike) {
  const at = H.ready.map((v, i) => { const a0 = v + (H.aim[i] - v) * k; return a0 + (LOADAT[i] - a0) * up + (H.ready[i] - a0) * pr; });
  obj.position.set(sR.x + inw * at[0], sR.y + at[1], sR.z + at[2]);
  // (at the ready the muzzle up and across the body; aimed, level and straight ahead; loading, straight up)
  const xr = -(H.lift ?? 0.95) * (1 - k), zr = -inw * (H.across ?? 0.55) * (1 - k);
  let ex = xr * (1 - up) - 1.45 * up, ez = zr * (1 - up) + inw * 0.6 * pr;
  // SHOULDERED: a man in good heart carries his musket on his left shoulder, as the drill had it — the barrel resting on
  // the shoulder and sloped up and back, the butt in his left hand before his belly, the right arm free. As his nerve goes
  // (P.shoulderWant, set by the battle from it) he brings it down into the ready across his chest, and holds it there; to
  // load or to aim he takes it down whatever his heart (H.shoulder: muskets only)
  if (H.shoulder) {
    // (taken off the shoulder briskly to load or to aim, put back on it unhurriedly)
    const want = P.load || P.aimWant ? 0 : (P.shoulderWant || 0), S0 = P.shoulderS ?? 0;
    P.shoulderS = S0 + (want - S0) * Math.min(1, dt * (want < S0 ? 6 : 1.6));
    const s0 = P.shoulderS * P.shoulderS * (3 - 2 * P.shoulderS);
    P.shoulderK = s0 * (1 - k) * (1 - up) * (1 - pr);
  } else P.shoulderK = 0;
  const sk = P.shoulderK;
  if (sk > 0.001) {
    // the barrel's line, sloped back over the shoulder (in the man's own frame), and the point of it that rests there
    const SX = -2.0, SZ = inw * 0.1;
    const d = new THREE.Vector3(0, Math.sin(-SX), Math.cos(SX));
    const rest = new THREE.Vector3(sL.x - inw * 0.08, sL.y + 0.09, sL.z - 0.03);
    const o = rest.addScaledVector(d, -0.36);
    obj.position.lerp(o, sk);
    ex += (SX - ex) * sk; ez += (SZ - ez) * sk;
  }
  obj.quaternion.setFromEuler(new THREE.Euler(ex, 0, ez, "ZYX")).multiply(H.base);
  obj.updateMatrixWorld(true);
  }
  // (the ramrod, out of its pipes and down the bore)
  if (obj.userData.muzzle) {
    let rod = obj.userData.rod;
    const kind = P.load ? P.load.kind : "musket", RE = P.load ? rodEnds(kind, P.load.e) : { show: false }, rodL = ROD_GEO[kind].L;
    if (RE.show && !rod) { rod = obj.userData.rod = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 1, 6), new THREE.MeshStandardMaterial({ color: 0x5a3a20, roughness: 0.6 })); obj.add(rod); }
    if (rod) {
      rod.visible = !!RE.show;
      if (RE.show) { const a = new THREE.Vector3(0, RE.R[0], RE.R[1]), b = new THREE.Vector3(0, RE.T[0], RE.T[1]); rod.position.copy(a).add(b).multiplyScalar(0.5); rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize()); rod.scale.set(1, rodL, 1); }
    }
    if (obj.userData.rodMesh) obj.userData.rodMesh.visible = !RE.show;
    obj.userData.rodTop = RE.show ? (RE.R[0] > RE.T[0] ? RE.R : RE.T) : null;
  }
  obj.visible = !P.aimHidden;
  if (!P.bones || P.aimHidden) return;
  P._aimBack = ["upper_arm.L", "upper_arm.R", "forearm.L", "forearm.R"].filter(n => B[n]).map(n => [B[n], B[n].quaternion.clone()]);
  const down = new THREE.Vector3(0, -1, 0).transformDirection(root.matrixWorld);
  const grips = H.grips.slice();
  // (the free hand's place while loading — at the lock, at the muzzle, on top of the rod)
  if (LP && LP.hand && obj.userData.muzzle) {
    const mz = obj.userData.muzzle.position, rod = obj.userData.rod;
    const tp = obj.userData.rodTop;
    grips[1] = LP.hand === "lock" ? new THREE.Vector3(0.06, mz.y * 0.05, 0.05) : LP.hand === "muzzle" || !tp ? new THREE.Vector3(mz.x, mz.y + 0.04, mz.z) : new THREE.Vector3(0, tp[0] - 0.05, tp[1]);
  }
  // (shouldered: the left hand at the butt, below the comb; the right arm let go to hang as the clip has it, eased)
  const skG = H.shoulder ? (P.shoulderK || 0) : 0;
  if (skG > 0.001 && grips[1] && !LP) grips[1] = grips[1].clone().lerp(new THREE.Vector3(0, -0.32, -0.06), skG);
  // (and the right hand, let go of the wrist, hanging at his side by the skirt of his coat)
  const hangR = skG > 0.001 ? root.localToWorld(new THREE.Vector3(sR.x - inw * 0.06, sR.y - 0.6, sR.z + 0.04)) : null;
  grips.forEach((gp, i) => {
    if (!gp) return;
    const s = i === 0 ? "R" : "L", T = obj.localToWorld(gp.clone());
    if (i === 0 && hangR) T.lerp(hangR, skG);
    const sh = wPos(i === 0 ? shR : shL, new THREE.Vector3());
    const outw = new THREE.Vector3(i === 0 ? -inw : inw, 0, 0).transformDirection(root.matrixWorld);
    const pole = sh.clone().addScaledVector(down, 0.5).addScaledVector(outw, 0.35);
    reach(B["upper_arm." + s], B["forearm." + s], B["hand." + s], T, pole);
  });
}
// ---- a bow, held as an archer holds one ----
// Carried: hanging in the left hand at the side, upright, the string toward the leg. Drawn (P.aimWant): the left arm
// out straight before the left shoulder with the bow upright in the fist, a little canted, and the right hand bringing
// the string back to the cheek. It used to be hung off the left hand like any tool: lying flat at the hip like a stick,
// and drawn with both arms held straight out and the right hand nowhere near the string.
const _bq0 = new THREE.Quaternion(), _bq1 = new THREE.Quaternion(), _bm = new THREE.Matrix4(), _sv0 = new THREE.Vector3(), _sv1 = new THREE.Vector3(), _sv2 = new THREE.Vector3();
function bowPlace(P, H, obj, k, sR, sL, inw, root) {
  const B = P.bones || {};
  const L = (a, b) => a + (b - a) * k;
  // the grip: down at the side, or out at arm's length; the nock: on the string at rest, or at the cheek
  // (P.bowUp: the bow arm raised for a high shot — in a battle's volley, forty-odd degrees into the sky)
  const e = P.bowUpS = (P.bowUpS ?? 0) + ((P.bowUp || 0) * (k > 0.3 ? 1 : 0) - (P.bowUpS ?? 0)) * 0.08;
  const G = new THREE.Vector3(L(sL.x + inw * 0.1, sL.x - inw * 0.04), L(sL.y - 0.6, sL.y + 0.03 + 0.6 * Math.sin(e)), L(sL.z + 0.08, sL.z + 0.6 * Math.cos(e)));
  const cheek = new THREE.Vector3(sR.x + inw * 0.13, sR.y + 0.12, sR.z + 0.07);
  // (the bow's own frame: up along the limbs, +z from the grip toward the string and the archer)
  const zD = cheek.clone().sub(G); const draw = zD.length(); zD.normalize();
  const yD = new THREE.Vector3(Math.sin(-inw * 0.12), 1, 0).normalize(); yD.addScaledVector(zD, -yD.dot(zD)).normalize();
  _bm.makeBasis(new THREE.Vector3().crossVectors(yD, zD), yD, zD); _bq1.setFromRotationMatrix(_bm);
  // (carried: upright, a little forward at the top, the string toward the leg)
  const zC = new THREE.Vector3(inw, 0, 0), yC = new THREE.Vector3(0, 1, 0.2).normalize(); yC.addScaledVector(zC, -yC.dot(zC)).normalize();
  _bm.makeBasis(new THREE.Vector3().crossVectors(yC, zC), yC, zC); _bq0.setFromRotationMatrix(_bm);
  obj.position.copy(G); obj.quaternion.copy(_bq0).slerp(_bq1, k); obj.updateMatrixWorld(true);
  // the string: from tip to tip, through the nock — drawn back as far as the cheek
  const st = obj.userData.string, back = obj.userData.back, tip = obj.userData.tip;
  const nz = back + 0.02 + Math.max(0, draw - back - 0.02) * k;
  if (st) st.set(_sv0.set(0, tip, back), _sv1.set(0, 0.012, nz), _sv2.set(0, -tip, back));
  if (obj.userData.arrow) { obj.userData.arrow.visible = k > 0.6; obj.userData.arrow.position.z = nz - 0.37; }
  obj.visible = !P.aimHidden;
  if (!P.bones || P.aimHidden) return;
  P._aimBack = ["upper_arm.L", "upper_arm.R", "forearm.L", "forearm.R"].filter(n => B[n]).map(n => [B[n], B[n].quaternion.clone()]);
  const down = new THREE.Vector3(0, -1, 0).transformDirection(root.matrixWorld);
  const shR = B["upper_arm.R"], shL = B["upper_arm.L"];
  // the left hand on the grip, always; the right on the string only as it's drawn
  const hands = [["L", new THREE.Vector3(0, 0, 0.01), shL, inw]];
  if (k > 0.05) hands.push(["R", new THREE.Vector3(0, 0.012, nz), shR, -inw]);
  for (const [s, gp, sh, out] of hands) {
    const T = obj.localToWorld(gp.clone()), sw = sh.getWorldPosition(new THREE.Vector3());
    const outw = new THREE.Vector3(out, 0, 0).transformDirection(root.matrixWorld);
    // (the drawing elbow up and out behind, level with the shoulder; the bow arm's straight)
    const pole = s === "R" ? sw.clone().addScaledVector(outw, 0.5).addScaledVector(down, -0.05) : sw.clone().addScaledVector(down, 0.5).addScaledVector(outw, 0.35);
    reach(B["upper_arm." + s], B["forearm." + s], B["hand." + s], T, pole);
  }
}
// ---- the bow: a short composite bow of the steppe, as the Crimean Tatars and the Ottomans carried it ----
// horn on the belly, sinew on the back, the whole lacquered; a leather-bound grip; stiff ears of bone-tipped wood at
// either end, bent forward, with the string's bridges where they turn. Upright along y, as the model it replaces was:
// built facing the archer and turned about once inside, so a holder's half-turn brings its tips back toward them.
// opts.string: its own string, tip to tip (for the armoury's table; a held bow has its string drawn by the hands)
// a strip swept along a curve: wide along N (the plane the curve lies across), thin through it — its width and thickness
// each a function of how far along it is (0 to 1); off: moved that far through it, toward the curve's inside
function stripGeo(pts, wide, thick, N, off = 0) {
  const c = new THREE.CatmullRomCurve3(pts), S = 28, R = 10, pos = [], idx = [], n = new THREE.Vector3();
  for (let i = 0; i <= S; i++) {
    const t = i / S, p = c.getPoint(t), tg = c.getTangent(t); n.crossVectors(N, tg).normalize();
    for (let j = 0; j < R; j++) { const a = j / R * Math.PI * 2, w = Math.cos(a) * wide(t), h = Math.sin(a) * thick(t) + off; pos.push(p.x + N.x * w + n.x * h, p.y + N.y * w + n.y * h, p.z + N.z * w + n.z * h); }
  }
  for (let i = 0; i < S; i++) for (let j = 0; j < R; j++) { const a = i * R + j, b = i * R + (j + 1) % R; idx.push(a, a + R, b, b, a + R, b + R); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}
let _bowMats = null;
export function makeBow(opts = {}) {
  const M = _bowMats ||= {
    limb: Object.assign(mat(0x7a2e1c, { roughness: 0.42 }), { name: "bow_wood" }), belly: Object.assign(mat(0x2a201a, { roughness: 0.38 }), { name: "bow_horn" }),
    ear: Object.assign(mat(0x7a5634, { surface: "wood" }), { name: "bow_wood_ear" }), bone: mat(0xe4d8bc, { roughness: 0.5 }),
    grip: Object.assign(mat(0x2e1e12, { roughness: 0.9 }), { name: "bow_cloth" }), gilt: mat(0xb8913c, { metalness: 0.65, roughness: 0.38 }),
  };
  const outer = new THREE.Group(), g = new THREE.Group(); g.rotation.y = Math.PI; outer.add(g);
  // (a strip swept along a curve in the bow's plane: wide across it (x), thin through it — its width and thickness
  //  each a function of how far along it is)
  const X = new THREE.Vector3(1, 0, 0), sweep = (pts, wide, thick, m, off = 0) => { const mesh = new THREE.Mesh(stripGeo(pts, wide, thick, X, off), m); mesh.name = m.name || ""; g.add(mesh); return mesh; };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  for (const sy of [1, -1]) {
    // the working limb: out of the grip, curving back toward the archer (+z), broad and flat, narrowing to the knee
    const limb = [V(0, 0.06 * sy, -0.012), V(0, 0.2 * sy, 0.02), V(0, 0.34 * sy, 0.075), V(0, 0.45 * sy, 0.13), V(0, 0.52 * sy, 0.165)];
    sweep(limb, t => 0.019 - 0.007 * t, t => 0.0075 - 0.0015 * t, M.limb);
    // (the horn of the belly showing along its face, dark)
    sweep(limb, t => 0.016 - 0.006 * t, t => 0.004, M.belly, -0.0055);
    // the ear: stiff, bent forward again, ending in a bone tip with the nock
    const ear = [V(0, 0.515 * sy, 0.163), V(0, 0.575 * sy, 0.162), V(0, 0.63 * sy, 0.15), V(0, 0.675 * sy, 0.128)];
    sweep(ear, t => 0.0115 - 0.003 * t, t => 0.0085, M.ear);
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.0062, 0.0085, 0.03, 8), M.bone); tip.position.set(0, 0.684 * sy, 0.123); tip.rotation.x = sy * 0.42; g.add(tip);
    // (the string bridge where limb meets ear, a bone pad; and a gilt band over the joint)
    const br = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.016, 0.01), M.bone); br.position.set(0, 0.518 * sy, 0.172); g.add(br);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.0125, 0.0022, 5, 14), M.gilt); band.position.set(0, 0.5 * sy, 0.158); band.rotation.x = Math.PI / 2 + 0.55 * sy; band.scale.set(1.15, 0.7, 1); g.add(band);
    // (and a painted band of gilt near the grip)
    const b2 = new THREE.Mesh(new THREE.TorusGeometry(0.0185, 0.0018, 5, 16), M.gilt); b2.position.set(0, 0.105 * sy, -0.006); b2.rotation.x = Math.PI / 2 + 0.2 * sy; b2.scale.set(1.05, 0.52, 1); g.add(b2);
  }
  // the grip: thick, bound in dark leather, a gilt ring at each end
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.12, 12), M.grip); grip.name = "bow_cloth"; grip.scale.set(1, 1, 0.82); grip.position.z = -0.014; g.add(grip);
  for (const sy of [1, -1]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.019, 0.0026, 5, 16), M.gilt); r.rotation.x = Math.PI / 2; r.scale.set(1, 0.82, 1); r.position.set(0, 0.062 * sy, -0.014); g.add(r); }
  // (the arrow-shelf: a small bone plate on the left of the grip where the arrow rides)
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.03, 0.026), M.bone); shelf.position.set(0.02, 0.07, -0.01); g.add(shelf);
  if (opts.string) { const S = bowString(); g.add(S.obj); S.set(V(0, 0.66, 0.15), V(0, 0, 0.15), V(0, -0.66, 0.15)); }
  outer.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return outer;
}
// a bowstring that takes the light as the bow does (a drawn line glowed white in any light, even at night): two lengths
// of waxed linen, tip to the nocking point and on to the other tip, laid each time it's moved — set(a, nock, b)
let _strMat = null;
export function bowString(r = 0.0016) {
  const m = _strMat ||= mat(0x6c5e46, { roughness: 0.8 });
  const obj = new THREE.Group(), up = new THREE.Vector3(0, 1, 0), tmp = new THREE.Vector3();
  const geo = new THREE.CylinderGeometry(r, r, 1, 5, 1, true).translate(0, 0.5, 0);
  const s1 = new THREE.Mesh(geo, m), s2 = new THREE.Mesh(geo, m); s1.castShadow = s2.castShadow = false; obj.add(s1, s2);
  const lay = (s, a, b) => { tmp.subVectors(b, a); const L = tmp.length() || 1e-4; s.position.copy(a); s.quaternion.setFromUnitVectors(up, tmp.multiplyScalar(1 / L)); s.scale.set(1, L, 1); };
  return { obj, set(a, n, b) { lay(s1, a, n); lay(s2, n, b); } };
}
// a bow for a body to hold (P.aimWant: drawn): `limbs` the bow itself, upright along y, its belly toward -z
export function bowHold(P, limbs) {
  if (!P.aimHold) return null;
  const g = new THREE.Group();
  limbs.rotation.set(0, Math.PI, 0); limbs.traverse(o => { if (o.isMesh) o.castShadow = true; });
  g.add(limbs);
  const string = bowString(); g.add(string.obj);
  // (an arrow on the string while it's drawn)
  const am = modelCopy("arrow"); let arrow = null;
  if (am) { arrow = am.scene; arrow.rotation.y = Math.PI; arrow.position.z = 0.2; arrow.visible = false; g.add(arrow); }
  g.userData = { string, back: 0.15, tip: 0.66, arrow };
  P.aimHold(g, { bow: true, grips: [] });
  return g;
}
// a long arm for a body to hold (see aimPlace): the musket, the pistol or the crossbow, with where it sits and how it's
// turned — its barrel brought round to point the way the body faces, its top up. P.aimWant: aiming, or at the ready.
const GUN_BASE = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0)));
const XBOW_BASE = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
export function shoulderArm(P, kind) {
  const m = kind === "crossbow" ? makeCrossbow() : kind === "pistol" ? makePistol() : makeMusket();
  m.traverse(o => { if (o.isMesh) o.castShadow = true; });
  const grips = m.userData.grips || [];
  // [inward, up, forward] from the right shoulder: aimed, and at the ready
  const how = kind === "pistol"
    ? { base: GUN_BASE, grips, aim: [0.08, 0.04, 0.56], ready: [-0.02, -0.42, 0.2], lift: -0.7, across: 0 }
    : kind === "crossbow"
      ? { base: XBOW_BASE, grips, aim: [0.12, 0.04, 0.24], ready: [0.14, -0.3, 0.26], lift: 0.5, across: 0.4 }
      : { base: GUN_BASE, grips, aim: [0.15, 0.05, 0.22], ready: [0.12, -0.3, 0.24], lift: 0.95, across: 0.55, shoulder: true };
  P.aimHold(m, how);
  return m;
}
// a spear, or a musket with its bayonet fixed, held as a pike was for the push: low, in both hands, the right at the
// butt end by the hip and the left a forearm's length ahead of it, the point up before the face (see aimPlace)
export function pikeHold(P, obj, kind) {
  if (!P.aimHold) return false;
  let g0 = null;
  if (kind === "spear") g0 = -0.3;
  else { const c = [obj, ...obj.children].find(o => o.userData && o.userData.grips && o.userData.grips.length); g0 = c ? c.userData.grips[0].y + (c === obj ? 0 : c.position.y) : 0.25; }
  const grips = [new THREE.Vector3(0, g0, 0), new THREE.Vector3(0, g0 + 0.4, 0)];
  const back = kind === "spear" ? 0.3 : 0;   // (the spear's own middle is where it's held: the musket's, its butt)
  P.aimHold(obj, { base: GUN_BASE, grips, pike: true, ready: [0.0, -0.52, -0.08 + back], lunge: [0.08, -0.4, 0.26 + back, 0.08, 0.1], lift: 0.42, across: 0.28 });
  P.aimWant = false;
  return true;
}
// warm subsurface skin scatter so faces and hands don't read as matte clay or shiny plastic
function warmSkin(m) {
  if (!m) return m;
  m.roughness = Math.max(m.roughness ?? 0.72, 0.72);
  return addHook(m, sh => {
    sh.fragmentShader = sh.fragmentShader.replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
      { float sss = pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 1.6);
        reflectedLight.directDiffuse += diffuseColor.rgb * vec3(0.45, 0.14, 0.08) * sss * 0.45; }`);
  }, "warmskin");
}
const CROWD_MODELS = new Set(["townsman", "townswoman", "musketeer", "janissary", "strelets", "haiduk", "watchman", "watchman_tricorn", "watchwoman", "watchwoman_tricorn", "raider", "warrior", "warrior_braids"]);
// (filled in by face.js when it loads: models.js can't import it, as it imports models.js)
export const FACE = { fit: null, person: null, off: null, show: null };
export function makePerson(o = {}) {
  const r = rng(o.seed ?? Math.floor(Math.random() * 1e9));
  const skin = o.skin ?? r.pick(SKIN), hair = o.hair ?? r.pick(HAIR);
  const coat = o.coat ?? r.pick([0x5b4a3a, 0x3e4a5c, 0x6a3b32, 0x4d5a3c, 0x7a6a55, 0x3b3b40]);
  const legs = o.legs ?? r.pick([0x3a3028, 0x2e2e33, 0x4a4035, 0x5a5048]);
  const skirt = !!o.skirt;
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  // (no two of a crowd the same size: the townsfolk, the soldiers, the watch, the men of the woods each their own height —
  //  most of them near the middle, now and then a short one or a tall — and their own build, slight to heavy. Named
  //  people, and you, are as they were made)
  if (o.scale == null && o.build == null && CROWD_MODELS.has(o.model)) {
    const v = rng((o.seed ?? Math.floor(Math.random() * 1e9)) * 7 + 13), g = () => (v() + v() + v() - 1.5) / 1.5;   // (≈ −1…1, most near 0)
    o = { ...o, scale: Math.max(0.9, Math.min(1.1, 1 + g() * 0.06)), build: [0.9, 0.96, 1, 1, 1.04, 1.1, 1.16][Math.floor(v() * 7)] };
  }
  const s = o.scale ?? 1;
  body.scale.setScalar(s);
  // (broader or slighter about the shoulders and middle, the height as it was)
  if (o.build && o.build !== 1) { body.scale.x = s * o.build; body.scale.z = s * o.build; }

  const M = c => mat(c, { roughness: 0.95, surface: "cloth" });
  const skinM = warmSkin(mat(skin, { roughness: 0.72, surface: "none" }));
  const add = (parent, geo, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); parent.add(m); return m;
  };
  const brass = mat(0xb8913a, { metalness: 0.8, roughness: 0.35 });
  const hips = new THREE.Group(); hips.position.y = 0.92; body.add(hips);
  // skirts and coat-tails: each person's own copy of the shape, so it can be pushed about by the legs
  const cloth = [];
  const addCloth = (geo, material, y) => {
    const m = add(hips, geo, material, 0, y);
    cloth.push({ m, base: Float32Array.from(geo.attributes.position.array), y });
    return m;
  };

  // legs: breeches to the knee, stockings, buckled shoes
  const mkLeg = side => {
    const p = new THREE.Group(); p.position.set(side * 0.095, 0, 0); hips.add(p);
    add(p, GEO("thigh", () => new THREE.CylinderGeometry(0.078, 0.062, 0.48, 10)), M(legs), 0, -0.24);
    add(p, GEO("knee", () => new THREE.SphereGeometry(0.062, 10, 8)), M(legs), 0, -0.48);
    add(p, GEO("shin", () => new THREE.CylinderGeometry(0.056, 0.042, 0.38, 10)), M(o.stockings ?? 0xd8d0c0), 0, -0.67);
    const shoe = add(p, GEO("shoe", () => { const g = new THREE.CapsuleGeometry(0.05, 0.14, 4, 8); g.rotateX(Math.PI / 2); g.scale(1.02, 0.72, 1.04); return g; }), mat(0x1f1914, { roughness: 0.62, surface: "none" }), 0, -0.875, 0.04);
    add(shoe, GEO("heel", () => new THREE.BoxGeometry(0.08, 0.036, 0.065)), mat(0x16120f, { roughness: 0.7, surface: "none" }), 0, -0.025, -0.045);
    add(shoe, GEO("buckle", () => new THREE.BoxGeometry(0.054, 0.028, 0.01)), brass, 0, 0.032, 0.068);
    return p;
  };
  const legL = mkLeg(-1), legR = mkLeg(1);

  // the body: tapered to the waist, flattened front to back
  const torso = add(hips, GEO("torso", () => { const g = new THREE.CylinderGeometry(0.2, 0.165, 0.56, 14); g.scale(1, 1, 0.66); return g; }), M(coat), 0, 0.3);
  void torso;
  add(hips, GEO("shoulders", () => { const g = new THREE.SphereGeometry(0.2, 14, 8, 0, TAU, 0, Math.PI / 2); g.scale(1, 0.42, 0.66); return g; }), M(coat), 0, 0.575);
  if (o.vest) add(hips, GEO("vest", () => new THREE.BoxGeometry(0.2, 0.4, 0.02)), M(o.vest), 0, 0.3, 0.128);
  if (!skirt) {
    // coat buttons down the front, and the turned-back facings either side
    for (let i = 0; i < 5; i++) add(hips, GEO("button", () => new THREE.SphereGeometry(0.013, 6, 4)), brass, o.vest ? 0.105 : 0, 0.48 - i * 0.085, 0.132);
    for (const sd of [-1, 1]) add(hips, GEO("facing", () => new THREE.BoxGeometry(0.045, 0.5, 0.012)), M(o.cuff ?? 0xd9d2c3), sd * 0.125, 0.3, 0.128, 0, 0, sd * 0.06);
  }
  if (skirt) {
    // bodice laced, a full skirt with a darker hem, an apron tied at the waist
    add(hips, GEO("lace", () => new THREE.BoxGeometry(0.04, 0.3, 0.012)), M(o.apron ?? 0xe6dcc8), 0, 0.34, 0.13);
    addCloth(new THREE.CylinderGeometry(0.19, 0.37, 0.86, 18, 6), M(o.skirtColor ?? coat), -0.4);
    addCloth(new THREE.CylinderGeometry(0.372, 0.378, 0.08, 18), M(shade(o.skirtColor ?? coat, -0.08)), -0.8);
    if (o.apron) {
      const ap = addCloth(new THREE.CylinderGeometry(0.2, 0.37, 0.72, 12, 5, true, -0.75, 1.5), mat(o.apron, { roughness: 0.95, side: THREE.DoubleSide }), -0.33); ap.position.z = 0.012;
      add(hips, GEO("waistband", () => new THREE.CylinderGeometry(0.172, 0.172, 0.05, 14)), mat(o.apron), 0, 0.03);
    }
    add(hips, GEO("shawl", () => { const g = new THREE.CylinderGeometry(0.13, 0.23, 0.14, 14, 1, true); return g; }), mat(o.shawl ?? shade(coat, 0.12), { roughness: 1, side: THREE.DoubleSide }), 0, 0.56);
  } else if (o.longCoat !== false) {
    // the skirts of the coat, open at the front
    addCloth(new THREE.CylinderGeometry(0.17, 0.25, 0.46, 14, 4, true, 0.55, TAU - 1.1), mat(coat, { roughness: 0.95, side: THREE.DoubleSide }), -0.2);
  }
  add(hips, GEO("belt", () => { const g = new THREE.CylinderGeometry(0.172, 0.172, 0.05, 14); g.scale(1, 1, 0.7); return g; }), M(0x2a1f16), 0, 0.04);

  // arms: shoulder, sleeve, forearm, a deep cuff, a hand
  const mkArm = side => {
    const p = new THREE.Group(); p.position.set(side * 0.222, 0.53, 0); hips.add(p);
    add(p, GEO("shoulderBall", () => new THREE.SphereGeometry(0.056, 10, 8)), M(coat), 0, 0);
    add(p, GEO("upperArm", () => new THREE.CylinderGeometry(0.056, 0.05, 0.28, 10)), M(coat), 0, -0.15);
    add(p, GEO("forearm", () => new THREE.CylinderGeometry(0.05, 0.043, 0.24, 10)), M(coat), 0, -0.38);
    add(p, GEO("cuff", () => new THREE.CylinderGeometry(0.064, 0.058, 0.08, 10)), M(o.cuff ?? 0xd9d2c3), 0, -0.47);
    const h = add(p, GEO("hand", () => { const g = new THREE.SphereGeometry(0.044, 10, 8); g.scale(0.75, 1.12, 0.5); return g; }), skinM, 0, -0.56);
    p.userData.hand = h;
    return p;
  };
  const armL = mkArm(-1), armR = mkArm(1);

  // the head
  const neck = new THREE.Group(); neck.position.y = 0.6; hips.add(neck);
  add(neck, GEO("neck", () => new THREE.CylinderGeometry(0.045, 0.052, 0.11, 10)), skinM, 0, 0.03);
  add(neck, GEO("coatCollar", () => { const g = new THREE.CylinderGeometry(0.082, 0.105, 0.035, 14); g.scale(1, 1, 0.78); return g; }), M(shade(coat, -0.04)), 0, -0.008);
  add(neck, GEO("stock", () => new THREE.CylinderGeometry(0.057, 0.072, 0.064, 12)), M(o.collar ?? 0xe6e0d4), 0, 0.014);
  if (o.collar === 0xffffff || o.bands) add(neck, GEO("bands", () => new THREE.BoxGeometry(0.07, 0.1, 0.01)), M(0xffffff), 0, -0.04, 0.09);
  const head = add(neck, GEO("head", () => { const g = new THREE.SphereGeometry(0.118, 18, 14); g.scale(0.9, 1.08, 0.98); return g; }), skinM, 0, 0.17);
  // (no separate jaw: the head is one smooth shape, with no chin standing out)
  for (const sx of [-1, 1]) {
    add(neck, GEO("ear", () => { const g = new THREE.SphereGeometry(0.026, 8, 6); g.scale(0.5, 1, 0.8); return g; }), skinM, sx * 0.105, 0.165, -0.005);
    add(neck, GEO("eyeWhite", () => { const g = new THREE.SphereGeometry(0.014, 8, 6); g.scale(1.2, 0.75, 0.6); return g; }), mat(0xe8e2d8, { roughness: 0.3 }), sx * 0.04, 0.185, 0.103);
    add(neck, GEO("pupil", () => new THREE.SphereGeometry(0.009, 6, 4)), mat(o.eyes ?? r.pick([0x3a2a1a, 0x2e4a6a, 0x3e5a3a, 0x4a3a2a]), { roughness: 0.2 }), sx * 0.04, 0.185, 0.111);
    if (skirt) add(neck, GEO("brow", () => new THREE.BoxGeometry(0.042, 0.009, 0.012)), M(shade(hair, -0.05)), sx * 0.041, 0.212, 0.108, 0, 0, sx * -0.12);
    else add(neck, GEO("browM", () => new THREE.BoxGeometry(0.048, 0.015, 0.016)), M(shade(hair, -0.1)), sx * 0.041, 0.209, 0.108, 0, 0, sx * -0.05);
  }
  add(neck, GEO("nose", () => { const g = new THREE.ConeGeometry(0.018, 0.05, 6); g.rotateX(Math.PI / 2 + 0.35); return g; }), skinM, 0, 0.16, 0.115);
  add(neck, GEO("mouth", () => new THREE.BoxGeometry(0.038, 0.008, 0.01)), mat(0x8a4a42), 0, 0.118, 0.1);
  // hair
  const hairM = mat(hair, { roughness: 0.85, surface: "none" });
  add(neck, GEO("hairCap", () => { const g = new THREE.SphereGeometry(0.126, 16, 10, 0, TAU, 0, Math.PI * 0.5); g.scale(0.94, 1.08, 1.02); return g; }), hairM, 0, 0.182, -0.012, -0.25);
  add(neck, GEO("hairBack", () => { const g = new THREE.SphereGeometry(0.12, 12, 8); g.scale(0.92, 0.9, 0.7); return g; }), hairM, 0, 0.15, -0.04);
  if (o.longHair === "short") add(neck, GEO("queue", () => new THREE.CapsuleGeometry(0.035, 0.08, 4, 6)), hairM, 0, 0.06, -0.1, 0.25);
  else if (o.longHair || skirt) {
    add(neck, GEO("longHair", () => { const g = new THREE.CylinderGeometry(0.1, 0.08, 0.26, 12, 1, true, Math.PI * 0.62, Math.PI * 0.76); return g; }), mat(hair, { roughness: 0.85, side: THREE.DoubleSide }), 0, 0.07, 0);
    if (skirt && !o.hat) add(neck, GEO("bun", () => new THREE.SphereGeometry(0.055, 10, 8)), hairM, 0, 0.2, -0.12);
  }
  if (o.beard) {
    const bm = M(o.beard === true ? hair : o.beard);
    add(neck, GEO("beard", () => { const g = new THREE.SphereGeometry(0.075, 10, 8, 0, TAU, Math.PI * 0.4, Math.PI * 0.6); g.scale(1.05, 1.15, 0.9); return g; }), bm, 0, 0.13, 0.035);
    add(neck, GEO("moustache", () => new THREE.BoxGeometry(0.07, 0.018, 0.02)), bm, 0, 0.135, 0.108);
  }

  const hat = o.hat;
  const hatM = M(o.hatColor ?? 0x1e1a18);
  if (hat === "tricorn") {
    add(neck, GEO("tricornCrown", () => new THREE.CylinderGeometry(0.11, 0.125, 0.1, 14)), hatM, 0, 0.3);
    // three brims turned up
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * TAU;
      add(neck, GEO("tricornSide", () => new THREE.BoxGeometry(0.28, 0.1, 0.03)), hatM, Math.sin(a) * 0.13, 0.3, Math.cos(a) * 0.13, 0, a, 0);
    }
    add(neck, GEO("tricornTrim", () => new THREE.TorusGeometry(0.125, 0.006, 4, 16)), brass, 0, 0.255, 0, Math.PI / 2);
  } else if (hat === "hat") {
    add(neck, GEO("brimFlat", () => new THREE.CylinderGeometry(0.22, 0.22, 0.018, 20)), hatM, 0, 0.27);
    add(neck, GEO("crownTall", () => new THREE.CylinderGeometry(0.105, 0.12, 0.17, 16)), hatM, 0, 0.36);
    add(neck, GEO("hatband", () => new THREE.CylinderGeometry(0.122, 0.122, 0.03, 16)), M(0x3a2e24), 0, 0.29);
  } else if (hat === "cap") {
    add(neck, GEO("capDome", () => { const g = new THREE.SphereGeometry(0.135, 14, 8, 0, TAU, 0, Math.PI * 0.5); g.scale(1, 0.75, 1.05); return g; }), hatM, 0, 0.215, -0.01);
    add(neck, GEO("capRoll", () => new THREE.TorusGeometry(0.13, 0.018, 6, 18)), hatM, 0, 0.215, -0.01, Math.PI / 2);
  } else if (hat === "bonnet") {
    const bM = mat(o.hatColor ?? 0xf0ebe0, { roughness: 0.9, side: THREE.DoubleSide });
    add(neck, GEO("bonnet", () => { const g = new THREE.SphereGeometry(0.142, 14, 10, 0, TAU, 0, Math.PI * 0.62); g.scale(1, 1.02, 1.08); return g; }), bM, 0, 0.19, -0.02, -0.35);
    add(neck, GEO("bonnetRuffle", () => new THREE.TorusGeometry(0.128, 0.014, 5, 20, Math.PI * 1.2)), bM, 0, 0.18, 0.04, 0.2, 0, -Math.PI * 0.1 + Math.PI);
  } else if (hat === "helmet") {
    const steel = mat(0x9a9da2, { metalness: 0.75, roughness: 0.35 });
    add(neck, GEO("morionDome", () => { const g = new THREE.SphereGeometry(0.14, 16, 8, 0, TAU, 0, Math.PI * 0.5); g.scale(1, 1.2, 1.1); return g; }), steel, 0, 0.215);
    add(neck, GEO("morionBrim", () => { const g = new THREE.TorusGeometry(0.17, 0.035, 4, 20); g.rotateX(Math.PI / 2); g.scale(1, 1, 1.3); return g; }), steel, 0, 0.215);
    add(neck, GEO("morionComb", () => { const g = new THREE.CylinderGeometry(0.13, 0.13, 0.015, 16, 1, false, 0, Math.PI); g.rotateZ(Math.PI / 2); return g; }), steel, 0, 0.3, 0);
  }
  if (o.sash) {
    // a baldric, shoulder to hip, front and back
    add(hips, GEO("sashF", () => new THREE.BoxGeometry(0.07, 0.62, 0.015)), M(o.sash), 0, 0.3, 0.135, 0, 0, 0.62);
    add(hips, GEO("sashB", () => new THREE.BoxGeometry(0.07, 0.62, 0.015)), M(o.sash), 0, 0.3, -0.135, 0, 0, -0.62);
  }
  if (o.chain) add(hips, GEO("chain", () => new THREE.TorusGeometry(0.1, 0.012, 6, 16)), mat(0xd4af37, { metalness: 0.9, roughness: 0.3 }), 0, 0.46, 0.08, 1.15);

  root.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = false; } });

  // held things hang off the right hand
  const held = new THREE.Group(); held.position.y = -0.58; armR.add(held);
  const heldL = new THREE.Group(); heldL.position.y = -0.58; armL.add(heldL);

  const P = {
    colors: { skin: o.skinColor ?? skin, coat: o.coat ?? coat, linen: o.linenColor ?? 0xd9d2c3 },   // (what your own hands and sleeves are, first person)
    root, body, hips, legL, legR, armL, armR, neck, head, held, heldL,
    // (a long arm in both hands: see aimPlace)
    aimHold(obj, how) {
      if (this.aimH && this.aimH.obj !== obj) this.root.remove(this.aimH.obj);
      this.aimH = obj ? { obj, ...how } : null;
      if (obj) { this.root.add(obj); this.aimK = this.aimWant ? 1 : 0; }
    },
    phase: r() * TAU, walkAmt: 0, pose: "idle", poseT: 0, look: 0, sitting: 0,
    update(dt, speed = 0) {
      this.poseT += dt; if (this.thrustT != null) this.thrustT += dt;
      const moving = speed > 0.15;
      this.walkAmt += ((moving ? Math.min(1, speed / 1.6) : 0) - this.walkAmt) * Math.min(1, dt * 8);
      this.phase += dt * (2.2 + speed * 2.4) * (moving ? 1 : 0.3);
      const w = this.walkAmt, sw = Math.sin(this.phase);
      const run = Math.min(1, Math.max(0, (speed - 2.5) / 2));
      legL.rotation.x = sw * (0.55 + run * 0.35) * w;
      legR.rotation.x = -sw * (0.55 + run * 0.35) * w;
      hips.position.y = 0.92 + Math.abs(Math.cos(this.phase)) * 0.04 * w - this.sitting * 0.42;
      body.rotation.x = run * 0.18;
      body.rotation.y = 0;
      const breathe = Math.sin(this.poseT * 1.6) * 0.02;
      let aL = -sw * 0.45 * w * (1 + run * 0.6), aR = sw * 0.45 * w * (1 + run * 0.6), zL = 0.06, zR = -0.06;
      armL.rotation.set(aL + breathe, 0, zL);
      armR.rotation.set(aR - breathe, 0, zR);
      const t = this.poseT;
      switch (this.pose) {
        case "torch": armR.rotation.set(-1.25, 0, -0.15); break;
        case "lantern": armR.rotation.set(-0.35, 0, -0.1); break;
        case "writ": armR.rotation.set(-1.15, 0.25, 0.1); armL.rotation.set(-1.15, -0.25, -0.1); break;
        case "point": armR.rotation.set(-1.5, 0, -0.1); break;
        case "hold": armR.rotation.set(-0.9, 0.3, 0.1); armL.rotation.set(-0.9, -0.3, -0.1); break;
        case "armsCrossed": armR.rotation.set(-1.1, -0.9, 0); armL.rotation.set(-1.1, 0.9, 0); break;
        case "reach": armR.rotation.set(-1.4, 0, 0); armL.rotation.set(-1.4, 0, 0); break;
        case "chop": {
          // a felling swing: wind back to the right, sweep through level, follow round to the left
          const c = (t * 1.25) % 1;
          const e = x => x * x * (3 - 2 * x);
          const twist = c < 0.45 ? -0.95 * e(c / 0.45) : c < 0.62 ? -0.95 + 1.75 * e((c - 0.45) / 0.17) : 0.8 - 0.8 * e(Math.min(1, (c - 0.62) / 0.38));
          body.rotation.y = twist * 0.25;   // (the stroke from the shoulders: the trunk turns a little, not wrung round)
          armR.rotation.set(-1.35, 0, -0.35 + twist * 0.3); armL.rotation.set(-1.3, 0, 0.45 + twist * 0.3);
          body.rotation.x = 0.08;
          break;
        }
        case "hammer": { const c = (t * 2.2) % 1; armR.rotation.set(-1.0 - Math.sin(c * Math.PI) * 1.2, 0, -0.1); armL.rotation.set(-0.8, 0, 0.1); body.rotation.x = 0.35; break; }
        case "sit": armR.rotation.set(-0.7, 0.2, 0); armL.rotation.set(-0.7, -0.2, 0); break;
        case "grieve": armR.rotation.set(-1.9, -0.6, 0); armL.rotation.set(-1.9, 0.6, 0); neck.rotation.x = 0.4; break;
        case "bound": armR.rotation.set(0.35, -0.5, 0.2); armL.rotation.set(0.35, 0.5, -0.2); break;
        case "swim": {
          // a breaststroke, laid out along the water: arms out in front, a wide sweep, drawn in; the legs a frog kick
          const c = (t * 0.55) % 1, out = c < 0.3 ? c / 0.3 : c < 0.65 ? 1 : 1 - (c - 0.65) / 0.35, wide = c < 0.3 ? 0 : c < 0.65 ? (c - 0.3) / 0.35 : 1 - (c - 0.65) / 0.35;
          armR.rotation.set(-1.4 - out * 1.5, 0, -0.2 - wide * 1.0); armL.rotation.set(-1.4 - out * 1.5, 0, 0.2 + wide * 1.0);
          const kick = Math.sin(c * Math.PI * 2);
          legL.rotation.set(kick * 0.35, 0, 0.15 + Math.max(0, kick) * 0.3); legR.rotation.set(kick * 0.35, 0, -0.15 - Math.max(0, kick) * 0.3);
          break;
        }
      }
      // (in the water, the whole body laid along it, its back at the surface)
      swimLay(this, dt);
      if (this.pose !== "grieve") neck.rotation.x += ((this.pose === "sit" ? 0.1 : 0) - neck.rotation.x) * Math.min(1, dt * 6);
      // the cloth follows the legs: each point swings with the leg on its side, more the lower it hangs
      if (cloth.length && root.visible) {
        const aL = legL.rotation.x, aR = legR.rotation.x;
        for (const c of cloth) {
          // (not one hidden under a model of the body: bent and its shading worked out again every frame for no one)
          if (!c.m.visible) continue;
          const pos = c.m.geometry.attributes.position, b = c.base;
          for (let i = 0; i < pos.count; i++) {
            const x = b[i * 3], y = b[i * 3 + 1], z = b[i * 3 + 2];
            const depth = Math.max(0, -(y + c.y) - 0.05);
            if (depth <= 0) { pos.setXYZ(i, x, y, z); continue; }
            // left of the middle follows the left leg, right the right, blended across the front and back
            const k = Math.min(1, Math.max(0, (x / 0.16 + 1) / 2));
            const a = (aL * (1 - k) + aR * k) * 0.8;
            pos.setXYZ(i, x, y + depth * (1 - Math.cos(a)), z - depth * Math.sin(a));
          }
          pos.needsUpdate = true;
          c.m.geometry.computeVertexNormals();
        }
      }
      neck.rotation.y += (this.look - neck.rotation.y) * Math.min(1, dt * 5);
      if (this.sitting > 0.01) { legL.rotation.x = -1.45 * this.sitting; legR.rotation.x = -1.45 * this.sitting; }
      // (a long arm, placed at the shoulder; a body of the model's own bends its arms to it after its clip, below)
      if (!this.bones && this.aimH) aimPlace(this, dt);
    },
    setPose(p) { if (p === "armsCrossed") p = "idle";   // (the arms-crossed stance came out as both hands raised: retired, they stand at ease)
      if (p !== this.pose) { this.pose = p; this.poseT = 0; if (p === "punch") this.thrustT = 0; } },
    // a child's head is big for the body; it evens out as they grow
    setHeadScale(k) { this.headK = k; neck.scale.setScalar(k); if (this.headBone) this.headBone.scale.setScalar(k); },
  };
  if (o.model && MODELS[o.model]) useModel(P, o.model, { coat, legs, vest: o.vest, cuff: o.cuff ?? o.vest, skirt: skirt ? (o.skirtColor ?? coat) : undefined, apron: o.apron, hat: o.hatColor, sash: o.waistSash != null && OWN_SASH.test(o.model) ? o.waistSash : o.sash, hide: o.hide, stance: ((o.seed ?? (o.name ? o.name.length * 7 : 3)) * 0.7548777 + (coat >>> 0) * 0.0091) % 1, neck: ((o.seed ?? 0) * 0.6180339 + (coat >>> 0) * 0.0137) % 1, skin: o.skinColor, hair: o.hairColor, iris: o.eyeColor, stockings: o.stockingsColor, linen: o.linenColor });
  // (a real face, where one's been made for them: see face.js
  //  — or, for anyone else, one of the crowd's, made when they first come near: see face.js crowdFaces)
  if (o.model && MODELS[o.model] && FACE.person) FACE.person(P, o);
  // a hat of another outfit's than this one's own
  if (o.hatStyle && o.hatStyle !== o.model && P.modelScene) borrowHat(P, P.modelScene, o.hatStyle, o.hatColor);
  if (o.trim && o.trim.length && P.modelScene) trimHat(P, P.modelScene, o.trim);
  if ((o.waistSash != null || o.gorget != null || o.cuirass != null) && P.modelScene) dressRank(P, P.modelScene, o);
  if (o.wings && P.modelScene) dressWings(P, P.modelScene, o);
  if (o.headScale && o.headScale !== 1) P.setHeadScale(o.headScale);
  noSnow(P.root);
  return P;
}

// ---------------------------------------------------------------------------
//  models from Blender
// ---------------------------------------------------------------------------
// Anything listed in models/manifest.json is loaded at start, and replaces the
// shape built in code with the same name. See models/README.md.
export const MODELS = {};
const CLOTH_PARTS = new Set(["coat", "cuff", "legs", "stockings", "linen", "vest", "skirt", "apron", "hat", "sash", "cloth", "rope", "sail", "flag"]);
const BARE_PARTS = new Set(["skin", "eyes", "iris", "hair", "beard", "tash", "metal", "leather", "belt"]);
export async function loadModels(base = "models/") {
  let list;
  try { const r = await fetch(base + "manifest.json", { cache: "no-cache" }); if (!r.ok) return; list = await r.json(); } catch (e) { return; }
  const keys = Object.keys(list).filter(k => !k.startsWith("_") && list[k]);
  if (!keys.length) return;
  await loaderReady();
  await Promise.all(keys.map(k => fetchModel(k, base + list[k])));
  // (the people as seen from far off — see rigFar — after, not holding up the start)
  if (Array.isArray(list._far)) for (const k of list._far) if (MODELS[k] && !MODELS[k + "_far"]) fetchModel(k + "_far", base + k + "_far.glb");
}
// the loader, fetched once
let _loader = null, _loaderP = null;
function loaderReady() {
  // (the models are packed by tools/packmodels.mjs; meshoptimizer's decoder unpacks them as they load)
  return _loaderP || (_loaderP = Promise.all([import("../lib/loaders/GLTFLoader.js"), import("../lib/utils/SkeletonUtils.js"), import("../lib/libs/meshopt_decoder.module.js")]).then(([{ GLTFLoader }, SU, { MeshoptDecoder }]) => { _clone = SU.clone; _loader = new GLTFLoader(); _loader.setMeshoptDecoder(MeshoptDecoder); }));
}
// what a model's material is named for decides its grain: a building's plaster, brick and tiles get their own
const SURF_BY_NAME = { steel: "none", brass: "none", rod: "wood", fur: "none", hide: "none", plaster: "plaster", brick: "brick", stone: "stone", tiles: "tiles", roof: "log", wood: "wood", log: "log", glass: "none", iron: "none", soot: "none", horn: "none",
  // (a tree's bark and needles; a ship's hull; the oven's clay; a candle's wax; a burned house's char and ash; the far city's water and roofs)
  bark: "bark", needles: "needles", pbr: "none", hull: "wood", clay: "plaster", wax: "none", char: "wood", ash: "none", water: "none", copper: "none", earth: "none", house: "plaster" };
const _loading = {};
const BUILDING = k => /^town\//.test(k) || ["home_2", "cabin", "cabin_burned", "woodshed", "well"].includes(k);
// ---- the logs of a log wall: round, and their ends sawn ----
// (as the files have them each log is a ten-sided prism with its ends smoothed into its sides, so a wall's corners
//  showed rows of soft tan blobs. Each log's length gets true round normals, out from its own axis, and each end a flat
//  face and its place on a sawn round — drawn in roundLogMat with the photographed end of a log)
function roundLogs(geo) {
  if (!geo || geo.userData.roundLogs || !geo.index || !geo.attributes.normal) return;
  geo.userData.roundLogs = true;
  const P = geo.attributes.position, N = geo.attributes.normal, I = geo.index, n = P.count;
  const par = new Int32Array(n); for (let i = 0; i < n; i++) par[i] = i;
  const f = x => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; };
  for (let t = 0; t < I.count; t += 3) { const a = f(I.getX(t)), b = f(I.getX(t + 1)), c = f(I.getX(t + 2)); par[a] = c; par[b] = c; }
  const comps = new Map(); for (let i = 0; i < n; i++) { const r = f(i); let L = comps.get(r); if (!L) comps.set(r, (L = [])); L.push(i); }
  const end = new Float32Array(n * 3);
  for (const v of comps.values()) {
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (const i of v) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const ex = x1 - x0, ey = y1 - y0, ez = z1 - z0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2;
    if (Math.min(ex, ez) < 0.02 && Math.max(ex, ez) < 0.7 && ey < 0.7 && ey > 0.05) {
      // (an end: flat across the log, facing out along it)
      const ax = ex < ez ? 0 : 2; let sum = 0; for (const i of v) sum += ax === 0 ? N.getX(i) : N.getZ(i);
      const sg = sum >= 0 ? 1 : -1, r = Math.max(ey, ax === 0 ? ez : ex) / 2;
      for (const i of v) { N.setXYZ(i, ax === 0 ? sg : 0, 0, ax === 2 ? sg : 0); end[i * 3] = (ax === 0 ? P.getZ(i) - cz : P.getX(i) - cx) / r * sg; end[i * 3 + 1] = (P.getY(i) - cy) / r; end[i * 3 + 2] = 1; }
    } else if (Math.max(ex, ez) > 4 * ey && ey > 0.05) {
      // (a log's length: round, out from its axis)
      const ax = ex > ez ? 0 : 2;
      for (const i of v) { const dy = P.getY(i) - cy, dh = ax === 0 ? P.getZ(i) - cz : P.getX(i) - cx, l = Math.hypot(dy, dh) || 1; N.setXYZ(i, ax === 2 ? dh / l : 0, dy / l, ax === 0 ? dh / l : 0); }
    }
  }
  N.needsUpdate = true; geo.setAttribute("aLogEnd", new THREE.BufferAttribute(end, 3));
}
// (the logs peeled and weathered: the files' orange pine greyed toward the silver-brown of a wall some winters old;
//  the ends, a sawn round's rings and checks)
function roundLogMat(m) {
  const tex = logTex("log_end_a");
  return addHook(m, sh => {
    sh.uniforms.uLogEnd = { value: tex };
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 aLogEnd; varying vec3 vLogEnd;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvLogEnd = aLogEnd;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vLogEnd; uniform sampler2D uLogEnd;").replace("#include <color_fragment>", `#include <color_fragment>
      if (vLogEnd.z > 0.5) { diffuseColor.rgb = texture2D(uLogEnd, vLogEnd.xy * 0.46 + 0.5).rgb * vec3(0.86, 0.8, 0.74); }
      else { float lw = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(lw) * vec3(1.0, 0.9, 0.78), 0.38) * 0.9; }`);
  }, "roundlog");
}
// (the bought animals' clips, mended. The bear's standing clip reared it up on its hind legs to graze, and its run stood
//  it on end; its walk and run carried it forward from where it was and snapped it back each stride; and on all fours its
//  paws were a foot deep in the ground — so it stands as it looks about, runs on its walk (quickened), keeps its place,
//  and is set on the ground. The wolf's look about (the maker's demo clip) dropped it fifty metres into the ground, or laid it on
//  its side in the air: it stands as it does standing)
function mendBeast(k, gltf) {
  const clips = gltf.animations || [], clip = n => clips.find(c => c.name === n);
  const same = (to, from) => { if (to && from) { to.tracks = from.tracks.map(t => t.clone()); to.duration = from.duration; } };
  if (k === "bear") {
    for (const c of clips) c.tracks = c.tracks.filter(t => !/^Root_\d+\.position$/.test(t.name));
    same(clip("Idle"), clip("Look")); same(clip("Run"), clip("Walk"));
    gltf.scene.position.y += 0.54;
  }
  if (k === "wolf") same(clip("Look"), clip("Idle"));
}
// (the spruce's needles: the model's clumps of facets — the trees round the clearing, the ones you fell — stood near to
//  like cut green glass. In their place, over the same trunk, the whole crown the forest's own spruces wear: see trees.js)
function spruceCards(mesh) {
  const old = mesh.geometry; old.computeBoundingBox(); const H = old.boundingBox.max.y / 1.01;
  const g = SHAPES("spruce")[0][0].clone(); g.scale(H, H, H); g.computeBoundingSphere(); g.computeBoundingBox();
  mesh.geometry = g;
  mesh.material = TREE.spruceMat;
  // (and its bare limbs drawn in to end among the needles: as long as the old crown was wide, they stood out past the new
  //  one all round, like the ribs of an umbrella)
  let top = mesh; while (top.parent) top = top.parent;
  top.traverse(o => { if (!o.isMesh || o === mesh || o.geometry.userData.drawnIn) return; o.geometry.userData.drawnIn = true; const P = o.geometry.attributes.position; if (!P) return;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), r2 = Math.hypot(x, z), lim = Math.max(0.3, 0.1 * (H - P.getY(i))); if (r2 > lim) { const k = (lim + (r2 - lim) * 0.12) / r2; P.setXYZ(i, x * k, P.getY(i), z * k); } }
    P.needsUpdate = true; o.geometry.computeBoundingBox(); o.geometry.computeBoundingSphere(); });
}
// the watch's steel hat as a morion: a tall round crown with a comb along its top, and a narrow brim swept up to a point
// before and behind. (The model's was a broad saucer, a brim a quarter of a metre out with the crown hardly above it: a
// sombrero.) Built where the model's sat on the head, and hung from the same bone.
function morionGeo(old) {
  const P = old.attributes.position, SI = old.attributes.skinIndex, SW = old.attributes.skinWeight;
  let y0 = 9, cx = 0, cz = 0, mnx = 9, mxx = -9, mnz = 9, mxz = -9;
  for (let i = 0; i < P.count; i++) { y0 = Math.min(y0, P.getY(i)); mnx = Math.min(mnx, P.getX(i)); mxx = Math.max(mxx, P.getX(i)); mnz = Math.min(mnz, P.getZ(i)); mxz = Math.max(mxz, P.getZ(i)); }
  cx = (mnx + mxx) / 2; cz = (mnz + mxz) / 2; y0 += 0.005;
  let bone = 0, bw = -1; for (let q = 0; q < 4; q++) if (SW.getComponent(0, q) > bw) { bw = SW.getComponent(0, q); bone = SI.getComponent(0, q); }
  const pos = [], uv = [], idx = [];
  const grid = (nu, nv, f) => { const b = pos.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = f(i / nu, j / nv); pos.push(p[0] + cx, p[1], p[2] + cz); uv.push(i / nu, j / nv); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = b + j * (nu + 1) + i, c = a + nu + 1; idx.push(a, c, a + 1, a + 1, c, c + 1); } };
  const RX = 0.1, RZ = 0.113, H = 0.12;
  // (the crown: straight up a little, then rounded over)
  const crownR = v => { const t = Math.max(0, (v - 0.22) / 0.78); return Math.sqrt(Math.max(0, 1 - t * t)) * (1 + 0.04 * Math.sin(Math.min(1, v / 0.3) * Math.PI / 2)); };
  grid(32, 14, (u, v) => { const a = u * TAU, r = crownR(v); return [Math.sin(a) * RX * r, y0 + H * v, Math.cos(a) * RZ * r]; });
  // (the comb: a thin plate front to back over the top)
  const topAt = z => { const t = Math.min(1, Math.abs(z) / (RZ * 1.04)); const v = 0.22 + 0.78 * Math.sqrt(Math.max(0, 1 - t * t)); return y0 + H * v; };
  grid(20, 2, (u, v) => { const z = (u * 2 - 1) * RZ * 0.92, h = 0.03 * Math.sqrt(Math.max(0, 1 - (u * 2 - 1) ** 2)); return [0, topAt(z) - 0.01 + (h + 0.01) * v, z]; });
  // (the brim: out from the crown's foot, rising to its points fore and aft, a little down at the sides)
  grid(40, 4, (u, w) => { const a = u * TAU, c = Math.cos(a), rx = RX + (0.118 - RX) * w, rz = RZ + (0.158 - RZ) * w;
    return [Math.sin(a) * rx, y0 + 0.004 + 0.038 * Math.pow(Math.abs(c), 4) * Math.pow(w, 1.4) - 0.008 * w * (1 - Math.abs(c)), Math.cos(a) * rz]; });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals();
  const n = pos.length / 3, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { si[i * 4] = bone; sw[i * 4] = 1; }
  g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(sw, 4));
  if (old.attributes.color) { const c = new Float32Array(n * 3).fill(1); g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3)); }
  g.userData.morion = true; g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}
function narrowApron(g) {
  g.userData.narrowed = true;
  const P = g.attributes.position, N = g.attributes.normal, n = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    if (y > 0.95) continue;
    const r = Math.hypot(x, z), a = Math.atan2(x, z); if (Math.abs(a) > 1.9) continue;
    // (more at the hem, where it had spread widest; none at the waist)
    const k = 1 - 0.24 * Math.min(1, (0.95 - y) / 0.3), a2 = a * k, d = a2 - a;
    const tuck = y > 0.84 ? 0.94 : 1.0;
    P.setXYZ(i, Math.sin(a2) * r * tuck, y, Math.cos(a2) * r * tuck);
    if (N) { n.fromBufferAttribute(N, i).applyAxisAngle(_Y_AXIS, d); N.setXYZ(i, n.x, n.y, n.z); }
  }
  P.needsUpdate = true; if (N) N.needsUpdate = true; g.computeBoundingBox(); g.computeBoundingSphere();
}
const _Y_AXIS = new THREE.Vector3(0, 1, 0);
async function fetchModel(k, url) {
  try {
    MODELS[k] = await _loader.loadAsync(url);
    if (k === "bear" || k === "wolf") mendBeast(k, MODELS[k]);
    // (an apron covers the front of the skirt: the models' wrapped two-thirds of the way round to the sides, and over the
    //  dark skirt it stood like a pale sack. Drawn in toward the front by the angle round the body — the same distance
    //  out, so it still lies on the skirt — below the waistband, which goes all the way round)
    MODELS[k].scene.traverse(o => { if (o.isMesh && /_apron$/.test(o.material.name || "") && !o.userData.made && !o.geometry.userData.narrowed) narrowApron(o.geometry); });
    // (and the skirts, aprons and coat-skirts hung in folds: see garments.js)
    if (!(typeof location !== "undefined" && /[?&]untailored/.test(location.search))) try { tailor(k, MODELS[k].scene); } catch (e) { console.warn("tailor", k, e); }
    if (k === "spruce") MODELS[k].scene.traverse(o => { if (o.isMesh && /needles/.test(o.material.name || "")) spruceCards(o); });
    // the same grain and weathering as everything built in code; a person's materials are named for
    // what they are, so cloth gets the weave and skin gets nothing
    MODELS[k].scene.traverse(o => {
      if (!o.isMesh || !o.material || !o.material.isMeshStandardMaterial || o.material.userData.detail) return;
      // (the stuff it's made of is the last word of its name; Blender's ".001" on a copy is no part of it)
      const m = o.material, n = (m.name || "").split("_").pop().replace(/\.\d+$/, "");
      m.userData.detail = true;
      m.userData.part = n;
      m.userData.surface = CLOTH_PARTS.has(n) ? "cloth" : BARE_PARTS.has(n) ? "none" : SURF_BY_NAME[n] || "auto";
      // (a quarry's and a mine's stone is the rock of the hill, broken — not a mason's wall)
      if (n === "stone" && /quarry|mine/.test(k)) m.userData.surface = "rock";
      // (a real animal's fur and eyes are painted in its own textures: no grain laid over them)
      // (the real ships' hulls and rigging as photographed: no grain over them; their sails, cloth)
      if (/^ship_(dutch|pinnace)/.test(k)) { m.userData.surface = n === "sail" ? "cloth" : "none"; if (n === "sail") m.side = THREE.DoubleSide; }
      if (/^(deer|doe|hare|bear|boar|wolf|fox|horse|elephant|giraffe|camel|polarbear)$/.test(k)) {
        m.userData.surface = "none";
        // (never left out for being "off screen": the wolf's skin hangs under a node fifty metres from where its bones
        //  put it, and three judged it from there — it was culled wherever it stood, and no wolf was ever seen)
        if (o.isSkinnedMesh) o.frustumCulled = false;
        // (fur and hide are matte: a soft sheen at most, never the gloss of wet paint the files came with)
        m.roughness = Math.max(m.roughness ?? 1, 0.88); m.metalness = 0; if (m.roughnessMap) m.roughnessMap = null; if (m.metalnessMap) m.metalnessMap = null;
        // (and no baked shadow map: the horse's, laid over the game's own light and shadow, all but blacked it out)
        if (m.aoMap) m.aoMap = null;
        if (m.specularIntensity != null) m.specularIntensity = 0.3;
        // (the wolf's and the bear's files say their fur bends light a thousand times as glass does, with a black sheen:
        //  the bear was drawn as a black hole in the shape of a bear, and the wolf not at all)
        if (m.ior != null && m.ior > 3) m.ior = 1.45;
        if (m.specularColor && m.specularColor.getHex() === 0) m.specularColor.set(0xffffff);
        // (and the coats as they are in a northern wood, not as painted: the red deer's had come out a bright copper-pink
        //  and the fox's a flame orange, louder than anything else in the world; and the brown bear's painted all but black)
        // (drawn part way toward the brown of the coat's own lightness, not toward grey: greyed, the deer's went mauve)
        const coat = { deer: [0.5, "1.22, 0.96, 0.7"], doe: [0.5, "1.22, 0.96, 0.7"], fox: [0.7, "1.3, 0.92, 0.6"], bear: [0.15, "2.9, 1.65, 1.2"] }[k];
        if (coat && !/eye/i.test(m.name || "")) addHook(m, sh => {
          sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
            { float fl = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = mix(fl * vec3(${coat[1]}), diffuseColor.rgb, ${coat[0].toFixed(2)}); }`);
        }, "coat" + k);
      }
      // (the dead branches on the ground weathered silver-grey, as fallen wood goes: as photographed, dark and thin in the
      //  grass, they lay about the meadow like black spiders)
      if (/^branch_/.test(k)) m.color.setRGB(2.0, 1.95, 1.88);
      // (the guns' stocks walnut, oiled and handled dark: the photographed wood came out a bright orange-red in the sun)
      if (/^(musket|pistol)$/.test(k) && n === "pbr") addHook(m, sh => {
        sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
          { float wl = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = mix(wl * vec3(1.25, 0.95, 0.72), diffuseColor.rgb, 0.45) * 0.82; }`);
      }, "walnut");
      if (n === "glass") { m.roughness = 0.15; m.metalness = 0.4; }
      // (bright metal — a gun's furniture, a blade — with no reflection to show goes black: kept only a little metal)
      if (n === "steel" || n === "brass" || n === "iron") m.metalness = Math.min(m.metalness, n === "iron" ? 0.3 : 0.4);
      // (a hat of steel — the watch's morion — is polished metal, not felt: no weave on it, and bright, since with no
      // reflection to show a metal goes dark)
      // (a steel helmet: dark polished iron with the sun's sheen on it — it was a pale grey that read as white in daylight)
      if (n === "hat" && m.metalness > 0.2 && o.isSkinnedMesh && !o.geometry.userData.morion) o.geometry = morionGeo(o.geometry);
      if (n === "hat" && m.metalness > 0.2) { m.userData.part = "helmet"; m.side = THREE.DoubleSide; m.userData.surface = "none"; m.metalness = 0.55; m.roughness = 0.42; m.color.set(0x5e6064); m.emissive.set(0x050506); }
      // (iron worn dull with use and weather: polished pale grey and glossy, it read as a plastic dome)
      // a building is solid, closed shapes: drawn from the outside only (both sides drawn, the back of one face fights
      // the face behind it — a gable built of two, a frame against its wall — and flickers); and its trim — timber,
      // iron, glass — always drawn in front of the plaster or brick it lies on
      if (BUILDING(k)) {
        if (n === "log" && o.geometry && !/burned/.test(k)) { roundLogs(o.geometry); if (o.geometry.attributes.aLogEnd) roundLogMat(m); }
        m.side = THREE.FrontSide;
        if (/^(wood|iron|glass|metal|log|roof)$/.test(n)) { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2; }
      }
      if (n === "skin") warmSkin(m);
      if (n === "leather" || n === "belt" || n === "shoe" || n === "boots") m.roughness = Math.max(m.roughness ?? 0.6, 0.56);
      // (a tree's needles and leaves thin away when you stand inside it, so you can see out)
      addDetail(m, { scale: 2, amount: 0.22, grain: 0.6, surface: m.userData.surface, seeThrough: /needle|lea[fv]|foliage|canopy/i.test(m.name || "") ? 3.6 : 0 });
      if (/needle|lea[fv]|foliage|canopy/i.test(m.name || "")) translucent(m, /needle/i.test(m.name || "") ? 0.7 : 1.0);
      shine(m);
    });
  }
  catch (e) { console.warn("Reckoning: could not load model", k, url, e); }
}
// ---- a ship's canvas ----
// (the model's sails lie furled on their yards, as a ship's do at anchor: at sea each yard's sail is let fall from it,
//  full of the wind — [mast's z, the yard's height, half the sail's breadth at its head and at its foot, its drop, a course?]
//  in the model's own measures; the courses, the lowest, are the first taken in when she shortens sail)
const RIG = [[5.6, 8.9, 2.76, 3.0, 4.3, 1], [5.6, 15.36, 1.8, 2.6, 6.0, 0], [-0.6, 10.1, 2.76, 3.0, 5.4, 1], [-0.6, 17.7, 1.8, 2.6, 7.2, 0], [-6.4, 7.35, 2.76, 2.9, 2.0, 1], [-6.4, 12.1, 1.8, 2.6, 4.3, 0]];
// (one sail of unit drop and unit belly, its breadth its own: drawn to its drop and filled by scaling)
function sailGeo(h0, h1, col) {
  const g = new THREE.PlaneGeometry(1, 1, 8, 8), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const u = P.getX(i) + 0.5, v = 0.5 - P.getY(i), x = (2 * u - 1) * (h0 + (h1 - h0) * v);
    P.setXYZ(i, x, -v, Math.sin(Math.PI * Math.pow(v, 0.85)) * (1 - 0.45 * (2 * u - 1) ** 2));
  }
  if (col) g.setAttribute("color", new THREE.Float32BufferAttribute(new Array(P.count).fill(col).flat(), 3));
  g.computeVertexNormals(); return g;
}

// a ship's sails set (the ship model's lie furled on their yards, as at anchor): one let fall from each yard, hidden
// and furled till its owner gives it k (0 furled, 1 set) and scales it — or all set at once with full
export function shipSails(scene, full = false) {
  let furl = null; scene.traverse(o => { if (o.isMesh && o.material && /sail/.test(o.material.name || "")) furl = o; });
  if (!furl) return [];
  const C = furl.geometry.attributes.color, col = C ? [0.97, 0.95, 0.9].map((w, j) => { let t = 0; for (let i = 0; i < C.count; i++) t += [C.getX(i), C.getY(i), C.getZ(i)][j]; return t / C.count * w; }) : null;   // (the furled canvas's own colour, weathered a shade)
  // (cut: how far her rigging must be shot away before this sail is lost — each its own, the main topsail never)
  return RIG.map(([z, y, h0, h1, drop, course], i) => {
    const sl = new THREE.Mesh(sailGeo(h0, h1, col), furl.material); sl.position.set(0, y - 0.15, z + 0.3); sl.castShadow = true; sl.receiveShadow = true;
    if (full) sl.scale.set(1, drop, 0.9); else { sl.scale.set(1, 0.001, 0.001); sl.visible = false; }
    scene.add(sl); return { m: sl, drop, course: !!course, k: full ? 1 : 0, ph: Math.random() * 6, cut: i === 3 ? 0 : 0.2 + Math.random() * 0.55 };
  });
}
// a model that is only fetched when first wanted (the town's buildings, in every style):
// resolves once it is there; until then modelCopy(key) is null
export function ensureModel(key) {
  if (MODELS[key] || key === "cabin" || key === "cabin_town") return Promise.resolve(true);
  return _loading[key] || (_loading[key] = loaderReady().then(() => fetchModel(key, `models/${key}.glb`)).then(() => !!MODELS[key]));
}
let _clone = null;
// a fresh copy of a loaded model, shadows on, or null if there is none
let SACK = null, SACK_CORD = null;
export function modelCopy(key) {
  // (the log cabins are built, not loaded: see logcabin.js — the settlers' plainer than your own, there being a street of them)
  if ((key === "cabin" || key === "cabin_town") && !(MODELS[key] && MODELS[key].made)) MODELS[key] = { scene: buildCabin(key === "cabin"), animations: [], made: true };
  if (key === "cabin_hearth" && !MODELS[key]) MODELS[key] = { scene: buildHearth(-1.2, -2.62, false), animations: [], made: true };
  if (key === "cabin_burned" && !(MODELS[key] && MODELS[key].made)) MODELS[key] = { scene: buildRuin(), animations: [], made: true };
  const g = MODELS[key]; if (!g) return null;
  const scene = _clone ? _clone(g.scene) : g.scene.clone(true);
  scene.traverse(m => { if (m.isMesh) { m.castShadow = !m.userData.noShadow; m.receiveShadow = true; } });
  shareSkeletons(scene);
  return { scene, animations: g.animations || [] };
}
// (a rigged person's pieces — coat, cuffs, hat, skin, hair, eyes — came each with a skeleton of its own over the same
//  bones: twenty-odd pieces a person, each worked out and sent to the graphics card every frame, half the time a
//  frame took in a street of nine. Pieces over the very same bones, bound the same, now share one)
function shareSkeletons(root) {
  const seen = [];
  const same = (a, b) => a.bones.length === b.bones.length && a.bones.every((x, i) => x === b.bones[i]) && a.boneInverses.every((m, i) => m.equals(b.boneInverses[i]));
  root.traverse(o => {
    if (!o.isSkinnedMesh || !o.skeleton) return;
    const sk = seen.find(s => s !== o.skeleton && same(s, o.skeleton));
    if (sk) o.skeleton = sk; else if (!seen.includes(o.skeleton)) seen.push(o.skeleton);
  });
}
// Swap a built person for a Blender one. The code-built skeleton keeps working
// underneath, unseen, so held things and poses still have somewhere to hang;
// the model plays its own Idle / Walk / Run / Sit / Chop animations if it has them.
// the mean of a mesh's painted colours (once per geometry)
function paintedMean(geo) {
  if (geo.userData.mean) return geo.userData.mean;
  const c = geo.attributes.color, n = c.count, m = [0, 0, 0];
  for (let i = 0; i < n; i++) { m[0] += c.getX(i); m[1] += c.getY(i); m[2] += c.getZ(i); }
  return geo.userData.mean = m.map(v => v / (n || 1));
}
// ---- clothes as they were worn: no dye stayed bright for long, nothing was white for long. Every colour faded and
// dulled; a linen apron or shirt the grey-cream of unbleached cloth that's been washed in cold water; and on all of it
// the dirt — mud splashed up from the ground, heaviest at the hems, the shoes and stockings, blotches and stains, and
// grime worked into the creases ----
const WORN_PARTS = new Set(["coat", "cuff", "legs", "stockings", "linen", "vest", "skirt", "apron", "hat", "sash", "cloth"]);
export function wornColour(c) {
  // (worked in sRGB, as the eye sees it: in three's linear space a white's "lightness" was already low, and halving it
  //  left an apron that still read as white)
  const S = THREE.SRGBColorSpace, h = {}; c.getHSL(h, S);
  // (dye fades with wear and sun, greyer and if anything lighter, not darker — the dirt is laid on by wornCloth's mud and
  //  grime: darkened as well, every coat in the game went to a black silhouette)
  let l = h.l * 0.86 + 0.035, sat = h.s * 0.45;
  // (white and near-white: unbleached, greyed, a little yellow-brown)
  if (h.l > 0.7) { l = 0.55 + (h.l - 0.7) * 0.35; sat = Math.min(Math.max(sat, 0.1), 0.18); c.setHSL(0.09, sat, l, S); return c; }
  c.setHSL(h.h, sat, l, S); return c;
}
// ---- the cloth itself, close to: not one photograph of knitting laid over every coat at a centimetre a stitch — a
// wool coat read as a jumper. Broadcloth is woven fine and fulled, its twill barely there under a felted nap, with the
// soft sheen wool has where it turns from the eye; linen a plain weave of uneven thread, slubs in it; stockings knitted;
// a hat felt. And below the waist — coat-skirts, petticoats, aprons — the cloth hangs in folds. (Worked in the cloth's
// own frame, on its bind-pose shape, so the weave stays put on it as it moves; the fine weave fades out before it can
// shimmer, and a crowd merged into one shape — skin and all under one material — is left without it.)
const CLOTH_KIND = { coat: 1, cuff: 1, legs: 1, vest: 1, skirt: 1, sash: 1, cloth: 1, linen: 2, apron: 2, stockings: 3, hat: 4 };
function clothMaterial(src, kind) {
  let m = src.clone();
  if (m.isMeshStandardMaterial && !m.isMeshPhysicalMaterial) {
    const pm = new THREE.MeshPhysicalMaterial(); THREE.MeshStandardMaterial.prototype.copy.call(pm, m);
    pm.defines = { ...(m.defines || {}), STANDARD: "", PHYSICAL: "" }; m = pm;
  }
  m.userData.weave = kind;
  if (m.isMeshPhysicalMaterial) {
    // (wool's sheen: a pale bloom along the edges turning away; linen and felt less of it)
    m.sheen = kind === 2 ? 0.12 : 0.22; m.sheenRoughness = 0.8;
    m.sheenColor = new THREE.Color().copy(m.color || new THREE.Color(1, 1, 1)).multiplyScalar(1.6);
  }
  m.roughness = kind === 2 ? 0.86 : 0.96;
  return m;
}
export function unweave(m) { if (m && m.userData.weave) { m.defines = { ...(m.defines || {}), CLOTH_NOWEAVE: 1 }; m.userData.weave = 0; if (m.isMeshPhysicalMaterial) m.sheen = 0; m.needsUpdate = true; } return m; }
const WEAVE_HOOKS = [];
// (arm: how far out the arm hangs from the middle in the model's own pose, for a sleeve's creases; legs: breeches')
function weaveHook(kind, part = "", arm = 0, laced = false) { const key = kind + part + arm + (laced ? "L" : ""); return WEAVE_HOOKS[key] || (WEAVE_HOOKS[key] = sh => {
  sh.fragmentShader = "#define CLOTH_WEAVE " + kind + "\n" + (part === "coat" && arm ? "#define CLOTH_ARM " + arm.toFixed(3) + "\n" : "") + (part === "coat" && laced ? "#define CLOTH_LACED\n" : "") + (part === "legs" ? "#define CLOTH_LEGS\n" : "") + sh.fragmentShader;
  sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vCwP; varying vec3 vCwN; attribute vec2 aFold; varying vec2 vCwF; attribute float aOcc; varying float vCwO;")
    .replace("#include <begin_vertex>", "#include <begin_vertex>\nvCwP = position; vCwN = normal; vCwF = aFold; vCwO = aOcc;");
  sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
    varying vec3 vCwP; varying vec3 vCwN; varying vec2 vCwF; varying float vCwO;
    float cwH = 0.0;
    float cwHash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
    float cwNoise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(cwHash(i), cwHash(i + vec3(1,0,0)), f.x), mix(cwHash(i + vec3(0,1,0)), cwHash(i + vec3(1,1,0)), f.x), f.y),
                 mix(mix(cwHash(i + vec3(0,0,1)), cwHash(i + vec3(1,0,1)), f.x), mix(cwHash(i + vec3(0,1,1)), cwHash(i + vec3(1,1,1)), f.x), f.y), f.z); }
    // (one plane's weave: u along the weft, v up the warp, in metres; returns the thread's height 0..1 and how much of
    //  it is left after fading the finest of it out where a pixel covers several threads)
    vec2 cwWeave(vec2 uv, int kind) {
      if (kind == 1) { // twill, 1.7 mm, under a nap
        float f = 1.0 / 0.0017; vec2 c = uv * f; float aa = 1.0 - smoothstep(0.3, 0.75, length(fwidth(c)));
        float tw = 0.5 + 0.5 * sin(6.2832 * (c.x + c.y)), cr = 0.5 + 0.5 * sin(6.2832 * c.x) * sin(6.2832 * c.y);
        return vec2(mix(tw, cr, 0.3), aa);
      }
      if (kind == 2) { // plain weave, 1.1 mm, thick and thin threads
        float f = 1.0 / 0.0011; vec2 c = uv * f; float aa = 1.0 - smoothstep(0.3, 0.75, length(fwidth(c)));
        float sx = cwNoise(vec3(floor(c.x) * 0.37, uv.y * 30.0, 1.0)), sy = cwNoise(vec3(uv.x * 30.0, floor(c.y) * 0.37, 2.0));
        float a = abs(sin(3.1416 * c.x)) * (0.75 + sx * 0.5), b = abs(sin(3.1416 * c.y)) * (0.75 + sy * 0.5);
        float over = step(0.5, fract((floor(c.x) + floor(c.y)) * 0.5));
        return vec2(mix(a, b, over) * 0.8 + 0.1, aa);
      }
      if (kind == 3) { // stocking knit: columns of little V stitches, 2.6 mm
        float f = 1.0 / 0.0026; vec2 c = uv * f; float aa = 1.0 - smoothstep(0.3, 0.75, length(fwidth(c)));
        float col = fract(c.x), v = fract(c.y * 1.4 + abs(col - 0.5) * 1.2);
        return vec2(sin(3.1416 * col) * (0.55 + 0.45 * sin(3.1416 * v)), aa);
      }
      return vec2(0.5, 0.0); // felt: nap only
    }`)
    .replace("#include <color_fragment>", `#include <color_fragment>
    #if defined(CLOTH_WEAVE) && !defined(CLOTH_NOWEAVE)
    {
      int kind = CLOTH_WEAVE;
      vec3 p = vCwP, an = abs(normalize(vCwN));
      // (lace at a cravat's ends: a net of thread round open diamonds, every third one worked solid as a little flower;
      //  the holes left open, the coat seen through them)
      if (kind == 2 && vCwF.y < -0.5) {
        float lt = clamp(-vCwF.y - 1.0, 0.0, 1.0);   // (0 where the lace begins, 1 at its edge)
        vec2 q = vec2(p.x + p.y, p.x - p.y) / 0.0032, f = abs(fract(q) - 0.5), cell = floor(q);
        float solid = step(0.5, fract((cell.x + cell.y * 2.0) / 3.0 + 0.1)) * step(length(f), 0.3);
        // (a worked band where it's sewn on, then the net, and its edge in scallops)
        if (lt > 0.12 && max(f.x, f.y) < 0.33 && solid < 0.5) discard;
        if (lt > 0.86 + 0.12 * abs(sin(p.x * 520.0))) discard;
        diffuseColor.rgb *= 1.06;
      } vec3 w = pow(an, vec3(4.0)); w /= (w.x + w.y + w.z);
      vec2 a = cwWeave(p.zy, kind), b = cwWeave(p.xz, kind), c = cwWeave(p.xy, kind);
      float wv = a.x * w.x + b.x * w.y + c.x * w.z, aa = a.y * w.x + b.y * w.y + c.y * w.z;
      // (the nap: fibres raised and felted, a fine fuzz of light and dark; and the fulling's broad unevenness)
      float nap = cwNoise(p * 420.0) * 0.6 + cwNoise(p * 1100.0) * 0.4, napAA = 1.0 - smoothstep(0.4, 1.0, length(fwidth(p * 420.0)));
      float broad = cwNoise(p * 9.0 + 3.0) * 0.6 + cwNoise(p * 31.0) * 0.4;
      float weaveK = kind == 1 ? 0.7 : kind == 2 ? 0.9 : kind == 3 ? 1.0 : 0.0, napK = kind == 2 ? 0.35 : kind == 4 ? 1.0 : 0.8;
      // (folds where it hangs free below the waist: long soft runs down it, wider apart in a full skirt)
      float hang = (kind == 1 || kind == 2) ? smoothstep(1.02, 0.86, p.y) : 0.0;
      float fold = 0.0;
      if (hang > 0.0) { vec2 d = p.xz / max(length(p.xz), 1e-4);   // (round the body, with no seam where the angle wraps)
        fold = (cwNoise(vec3(d * 3.5, p.y * 1.6)) * 0.7 + cwNoise(vec3(d * 8.5, p.y * 3.0 + 5.0)) * 0.3) * hang; }
      // (the gathers at the top of a skirt or an apron: drawn in on the waist-string into fine pleats a centimetre and a half
      //  apart, opening out and fading as the cloth falls into its folds; counted round the body a whole number of times,
      //  so they meet behind without a seam)
      float gk = vCwF.y * smoothstep(0.8, 0.95, p.y), gat = 0.0;
      if (gk > 0.0) { float ang = atan(p.x, p.z);
        // (never quite even: each pleat its own depth, wandering a little as it falls, some running out sooner)
        float g1 = sin(ang * 84.0 + sin(ang * 7.0) * 2.0 + sin(ang * 23.0 + p.y * 40.0) * 0.6);
        float dep = cwNoise(vec3(ang * 13.4, p.y * 6.0, 7.0));
        gk *= 1.0 - smoothstep(0.7, 1.9, fwidth(p.x) * 84.0 / max(length(p.xz), 0.05));   // (too fine for the screen: let go, not left to crawl)
        gat = (g1 > 0.0 ? sqrt(g1) : -g1 * g1) * gk * (0.35 + 0.65 * dep) * smoothstep(0.8 + dep * 0.08, 0.95, p.y); }
      // (height in metres, for the light: threads a fifth of a millimetre, folds a centimetre and more — the folds' own
      //  shape is in the cloth itself now (garments.js); this is the small give and drag over it)
      cwH = (wv - 0.5) * aa * weaveK * 0.00022 + (nap - 0.5) * napAA * napK * 0.00012 + fold * 0.012 + gat * 0.0019;
      float shade = 1.0 + (wv - 0.5) * aa * weaveK * 0.34 + (nap - 0.5) * napAA * napK * 0.2 + (broad - 0.5) * 0.14;
      shade *= 1.0 - (1.0 - fold / max(hang, 0.001)) * hang * 0.12;
      // (and the hollows of the folds darker, the light not getting in, the crests catching a little more of it)
      float fd = vCwF.x;
      shade *= (1.0 - 0.38 * smoothstep(0.1, -0.9, fd)) * (1.0 + 0.06 * smoothstep(0.3, 1.0, fd)) * (1.0 - 0.16 * max(0.0, -gat));
      #ifdef CLOTH_ARM
      // (a sleeve worn a while keeps its creases: rings of them in the crook of the elbow, deepest in front where the arm
      //  bends, and the sleeve bunched above the cuff; and its seam down the back of the arm. Round the arm as it hangs
      //  in the model's own pose)
      { float ax = abs(p.x) - CLOTH_ARM, az = p.z + 0.01, ar = length(vec2(ax, az));
        float onArm = (1.0 - smoothstep(0.06, 0.08, ar)) * smoothstep(0.165, 0.185, abs(p.x)) * smoothstep(1.4, 1.34, p.y) * smoothstep(1.06, 1.085, p.y);
        if (onArm > 0.0) {
          float ang = atan(az, ax), front = 0.5 + 0.5 * az / max(ar, 1e-3);
          float ey = p.y - 1.19, el = exp(-ey * ey / 0.003) * (0.3 + 0.7 * front * front);
          float cr = sin(ey * 230.0 + sin(ang * 2.0) * 1.4 + cwNoise(vec3(ang * 2.0, p.y * 25.0, 3.0)) * 2.4);
          float wy = p.y - 1.105, wr = exp(-wy * wy / 0.0009);
          float cr2 = sin(wy * 320.0 + ang + cwNoise(vec3(ang * 3.0, p.y * 40.0, 5.0)) * 2.6);
          float wrk = (cr * el * (0.5 + 0.5 * cwNoise(vec3(ang * 4.0, p.y * 12.0, 9.0))) + cr2 * wr * 0.6) * onArm;
          float seam = (1.0 - smoothstep(0.004, 0.009, abs(ar * (ang + 1.9)))) * onArm;
          cwH += wrk * 0.0016 - seam * 0.0005;
          shade *= (1.0 - 0.14 * max(0.0, -wrk)) * (1.0 - 0.22 * seam);
        }
        // (the body's seams: down the middle of the back, and at each side a little behind the arm)
        float body = (1.0 - onArm) * smoothstep(0.96, 0.99, p.y) * smoothstep(1.47, 1.42, p.y);
        float back = (1.0 - smoothstep(0.0012, 0.0035, abs(p.x))) * step(p.z, 0.0);
        float sa = abs(atan(p.x, p.z)), side = (1.0 - smoothstep(0.004, 0.009, abs(sa - 1.85) * length(p.xz))) * smoothstep(0.19, 0.17, abs(p.x));
        float sm_ = max(back, side) * body;
        cwH -= sm_ * 0.0006; shade *= 1.0 - 0.25 * sm_;
        // (and the drag of the cloth across the small of the back, where the waist is drawn in)
        float dragY = p.y - 1.03, drag = exp(-dragY * dragY / 0.002) * smoothstep(0.02, -0.06, p.z) * body;
        float dw = sin(dragY * 140.0 + p.x * 9.0 + cwNoise(vec3(p.x * 20.0, p.y * 10.0, 1.0)) * 2.0) * drag;
        cwH += dw * 0.0012; shade *= 1.0 - 0.08 * max(0.0, -dw);
      }
      #endif
      #ifdef CLOTH_LACED
      // (a laced bodice: its two fronts meeting not quite edge to edge down the middle, the shift showing dark between)
      { float op = (1.0 - smoothstep(0.004, 0.007, abs(p.x))) * smoothstep(0.03, 0.06, p.z) * smoothstep(1.09, 1.12, p.y) * smoothstep(1.33, 1.3, p.y);
        float edge = (1.0 - smoothstep(0.0, 0.0025, abs(abs(p.x) - 0.0075))) * smoothstep(0.03, 0.06, p.z) * smoothstep(1.09, 1.12, p.y) * smoothstep(1.33, 1.3, p.y);
        cwH -= op * 0.0012 - edge * 0.0004; shade *= (1.0 - 0.55 * op) * (1.0 + 0.08 * edge); }
      #endif
      #ifdef CLOTH_LEGS
      // (breeches: creased behind the knee where they bend, and in fine "whiskers" from the fork across the thigh)
      { float lx = abs(p.x) - 0.09, lr = length(vec2(lx, p.z)), front = p.z / max(lr, 1e-3);
        float ky = p.y - 0.56, kn = exp(-ky * ky / 0.0018) * smoothstep(0.2, -0.6, front);
        float kc = sin(ky * 260.0 + lx * 30.0 + cwNoise(vec3(lx * 30.0, p.y * 30.0, 2.0)) * 2.4) * kn;
        float wh = smoothstep(0.74, 0.8, p.y) * smoothstep(0.9, 0.84, p.y) * smoothstep(-0.1, 0.5, front) * smoothstep(0.1, 0.02, abs(p.x));
        float wc = sin((p.y + abs(p.x) * 1.3) * 210.0 + cwNoise(vec3(p.x * 25.0, p.y * 25.0, 4.0)) * 2.0) * wh;
        float lw = kc + wc * 0.8;
        cwH += lw * 0.0014; shade *= 1.0 - 0.13 * max(0.0, -lw);
      }
      #endif
      // (and cloth worn a while never lies quite smooth: it gives and bunches a little everywhere over the body under it,
      //  a few millimetres in a hand's breadth — without it a coat was a painted shell. And its creases: rings of them
      //  round the sleeves, long soft runs down the breast and back where it hangs from the shoulders, and the cloth
      //  bunched in short creases over the hips where the waist is drawn in. Ridged noise stretched along each, so a
      //  crease is a thin groove and not a ripple; patchy, never all over)
      if (kind != 3) {
        float lump = cwNoise(p * 16.0 + 11.0) * 0.65 + cwNoise(p * 38.0 + 2.0) * 0.35;
        cwH += (lump - 0.5) * (kind == 4 ? 0.001 : 0.0026); shade *= 1.0 + (lump - 0.5) * 0.07;
        float cwPatch = smoothstep(0.35, 0.75, cwNoise(p * 7.0 + 21.0));
        float arm = 0.0;
        #ifdef CLOTH_ARM
        { float ax = abs(p.x) - CLOTH_ARM, ar = length(vec2(ax, p.z + 0.01));
          arm = (1.0 - smoothstep(0.06, 0.08, ar)) * smoothstep(0.165, 0.185, abs(p.x)) * smoothstep(1.42, 1.36, p.y) * smoothstep(1.16, 1.2, p.y); }   // (not on a cuff: stiff, turned back, it never creases)
        #endif
        // (a sleeve's: each crease running only part way round, slanting, its spacing wandering — even rings all the way
        //  round read as a quilted tube)
        float wy = p.y + (cwNoise(vec3(p.x * 18.0, p.y * 6.0, p.z * 18.0) + 3.0) - 0.5) * 0.035 + (p.x + p.z) * 0.12;
        float ring = (1.0 - abs(2.0 * cwNoise(vec3(p.x * 13.0, wy * 58.0, p.z * 13.0) + 5.0) - 1.0)) * smoothstep(0.3, 0.6, cwNoise(vec3(p.x * 40.0, wy * 22.0, p.z * 40.0) + 17.0));
        float run = 1.0 - abs(2.0 * cwNoise(vec3(p.x * 34.0, p.y * 3.5, p.z * 34.0) + 8.0) - 1.0);
        float bunch = 1.0 - abs(2.0 * cwNoise(vec3(p.x * 14.0, p.y * 75.0, p.z * 14.0) + 13.0) - 1.0);
        float body = (kind == 1 || kind == 2) ? (1.0 - arm) * smoothstep(0.95, 1.0, p.y) * smoothstep(1.45, 1.38, p.y) : 0.0;
        float hips = body * exp(-pow((p.y - 1.04) / 0.045, 2.0)) * smoothstep(0.08, 0.16, abs(p.x));
        float cr = pow(ring, 5.0) * arm * (0.3 + 0.5 * cwPatch) + pow(run, 6.0) * body * (1.0 - hips) * cwPatch * 0.8 + pow(bunch, 5.0) * hips;
        cwH -= cr * 0.0016; shade *= 1.0 - 0.16 * cr;
      }
      diffuseColor.rgb *= shade;
    }
    #endif`)
    // (the shade in the hollows, baked on the points as the model loaded — garments.js occlusion: the sky's light and its
    //  sheen kept out of them, and the sun's a little, for the small shadows a shadow map is too coarse to cast)
    .replace("#include <aomap_fragment>", `#if defined(CLOTH_WEAVE) && !defined(CLOTH_NOWEAVE)
    { float ao = 1.0 - vCwO; reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao;
      reflectedLight.directDiffuse *= mix(1.0, ao, 0.5); reflectedLight.directSpecular *= ao; }
    #endif
    #include <aomap_fragment>`)
    .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
    #if defined(CLOTH_WEAVE) && !defined(CLOTH_NOWEAVE)
    {
      vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
      vec3 R1 = cross(sy, normal), R2 = cross(normal, sx); float det = dot(sx, R1);
      vec3 grad = sign(det) * (dFdx(cwH) * R1 + dFdy(cwH) * R2);
      normal = normalize(abs(det) * normal - grad);
    }
    #endif`);
}); }
// how far out from the middle the arms hang in a model's own pose (its sleeves' creases are laid round them)
const ARM_X = {};
function armOf(key, scene) {
  if (ARM_X[key] !== undefined) return ARM_X[key];
  let sum = 0, n = 0;
  scene.traverse(o => { if (!o.isMesh || !(/_body/.test(o.name) || o.userData.made) || !/_coat$/.test(o.material?.name || "")) return; const P = o.geometry.attributes.position, x0 = o.userData.made ? 0.19 : 0.17;
    for (let i = 0; i < P.count; i++) { const y = P.getY(i), x = Math.abs(P.getX(i)); if (y > 1.1 && y < 1.3 && x > x0) { sum += x; n++; } } });
  return (ARM_X[key] = n > 20 ? Math.round(sum / n * 200) / 200 : 0);
}
// (a bodice laced up the front: a woman's, whose model has a skirt, and her lacing re-made — see garments.js)
const LACED = {};
function lacedOf(key, scene) { if (LACED[key] !== undefined) return LACED[key]; let l = false; scene.traverse(o => { if (o.isMesh && o.geometry?.userData.bodice) l = true; }); return (LACED[key] = l); }
function wornCloth(m, part) {
  m.userData.worn = true;
  if (m.color) {
    // (a colour painted in the model's vertices was divided out of the tint, see above: worn as it stands, the tint's
    //  own brightness kept relative)
    const vc = m.userData.vcMean; if (vc) m.color.multiply(new THREE.Color(vc[0], vc[1], vc[2]));
    wornColour(m.color);
    if (vc) { m.color.r /= Math.max(0.04, vc[0]); m.color.g /= Math.max(0.04, vc[1]); m.color.b /= Math.max(0.04, vc[2]); }
  }
  m.roughness = Math.max(m.roughness ?? 0.9, 0.9);
  // (a skirt's or an apron's hem in the mud of the street, a hand's breadth up it: mud to the knee, as on the stockings,
  //  laid a brown wash over half an apron)
  const mudTop = part === "apron" ? 0.2 : /^(skirt|coat)$/.test(part || "") ? 0.42 : 0.75;
  // (white linen at the throat washed more often than a coat: its grime and stains a good deal fainter — the coat's on
  //  a cravat read as grey smudges)
  const stainK = part === "linen" ? 0.35 : part === "apron" ? 0.6 : 1;
  addHook(m, sh => {
    sh.fragmentShader = "#define MUD_TOP " + mudTop.toFixed(2) + "\n#define STAIN_K " + stainK.toFixed(2) + "\n" + sh.fragmentShader;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWornP;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvWornP = position;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vWornP;
      float wH(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      float wN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(wH(i), wH(i + vec3(1,0,0)), f.x), mix(wH(i + vec3(0,1,0)), wH(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(wH(i + vec3(0,0,1)), wH(i + vec3(1,0,1)), f.x), mix(wH(i + vec3(0,1,1)), wH(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        {
          vec3 wp = vWornP;
          float n1 = wN(wp * 7.0), n2 = wN(wp * 23.0 + 4.0), n3 = wN(wp * 2.3 + 9.0);
          // (mud from the ground: up the hem and the stockings, ragged at its upper edge)
          float mud = 1.0 - smoothstep(0.1, max(0.16, MUD_TOP + (n1 - 0.5) * 0.35), wp.y);   // (never below where it starts: turned about, it laid a hard-edged brown blot on every apron)
          vec3 mudC = vec3(0.24, 0.19, 0.13);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.45 + mudC * 0.45, clamp(mud * (0.7 + n2 * 0.6), 0.0, 0.92));
          // (stains: broad blotches, darker and browner)
          // (soaked in unevenly, its edge broken and fading: a hard-edged even blot read as a grey patch sewn on an apron)
          float st = smoothstep(0.52, 0.8, n3 * 0.6 + n1 * 0.25 + n2 * 0.15) * (0.35 + 0.4 * wN(wp * 60.0));
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.7, 0.63, 0.52), st * STAIN_K);
          // (and the fine grime ground into the weave, never even)
          diffuseColor.rgb *= 1.0 - (1.0 - n2) * 0.2 * STAIN_K;
        }`);
  }, "worn" + mudTop + "|" + stainK);
}
// ---- skin as it was lived in: weathered by sun and wind, a little tanned, ruddy in the cheeks, the nose and the ears,
// never one even colour; its pores and fine creases catching the light; less shine than a doll's, an oily sheen only on
// the nose and brow; and the day's grime on it, smudged on the face and worked into the hands ----
function weatheredSkin(m) {
  m.userData.weathered = true;
  m.roughness = 0.68;
  addHook(m, sh => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vSkP;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvSkP = position;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vSkP;
      float skH(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      float skN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(skH(i), skH(i + vec3(1,0,0)), f.x), mix(skH(i + vec3(0,1,0)), skH(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(skH(i + vec3(0,0,1)), skH(i + vec3(1,0,1)), f.x), mix(skH(i + vec3(0,1,1)), skH(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        float skFace = 0.0;
        {
          vec3 p = vSkP;
          // (sun and wind: a touch darker and warmer all over)
          diffuseColor.rgb *= vec3(0.93, 0.86, 0.8);
          // (the face: ruddy cheeks, nose and ears, by where they lie on the head)
          float head = smoothstep(1.4, 1.46, p.y);
          float cheek = exp(-pow((abs(p.x) - 0.042) / 0.022, 2.0) - pow((p.y - 1.585) / 0.03, 2.0)) * smoothstep(0.03, 0.08, p.z);
          float nose = exp(-pow(p.x / 0.016, 2.0) - pow((p.y - 1.6) / 0.03, 2.0)) * smoothstep(0.08, 0.11, p.z);
          float ear = exp(-pow((abs(p.x) - 0.075) / 0.012, 2.0) - pow((p.y - 1.6) / 0.03, 2.0));
          float red = clamp(cheek * 0.8 + nose * 0.9 + ear * 0.7, 0.0, 1.0) * head;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.08, 0.78, 0.74), red * 0.75);
          // (blotchy, uneven: no skin is one colour)
          float bl = skN(p * 30.0), bl2 = skN(p * 55.0 + 3.0);
          diffuseColor.rgb *= 0.93 + bl * 0.1;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.05, 0.88, 0.85), smoothstep(0.62, 0.85, bl2) * 0.25);
          // (grime: smudges on the face, worked into the hands)
          float hands = 1.0 - head;
          // (a face washed now and then: only a trace of it there — smudges four centimetres across, at the old strength,
          //  read up close as lumps and blotches)
          float sm = smoothstep(0.55, 0.85, skN(p * 24.0 + 7.0)) * (0.12 + hands * 0.73);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.55, 0.48), sm);
          skFace = head;
        }`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        // (the shine of the nose and brow, matt elsewhere; rough and dry on hands)
        { vec3 p = vSkP; float tz = exp(-pow(p.x / 0.03, 2.0) - pow((p.y - 1.64) / 0.06, 2.0)) * skFace;
          roughnessFactor = mix(0.74, 0.52, tz) + (skN(p * 40.0) - 0.5) * 0.08 + (1.0 - skFace) * 0.08; }`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        // (pores and fine creases: a fine bump in the light — pore-sized, a couple of millimetres: at seven, as it was, a
        //  face seen close looked lumpy, dimpled all over)
        { float hgt = skN(vSkP * 420.0); vec2 dh = vec2(dFdx(hgt), dFdy(hgt));
          float fw = abs(dh.x) + abs(dh.y);
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1); vec3 grad = sign(det) * (dh.x * r1 + dh.y * r2);
          normal = normalize(abs(det) * normal - grad * 0.0012 * (1.0 - smoothstep(0.04, 0.12, fw))); }`);
  }, "skin");
}
// ---- hair, not a painted cap: fine strands running down it, darker toward the roots, a greasy sheen caught along them
// here and there (nobody washed it much), and never quite even ----
// ---- a wound in the cloth (and the skin): blood soaking out from where the blow went in, spreading for some seconds,
// running further down than up, near black and wet at the middle. Up to four on a man; their places in the model's own
// space, so they move with him ----
const WOUND_T = { get value() { return performance.now() / 1000; } };
function woundHook(P) {
  return sh => {
    sh.uniforms.uWound = P.woundU; sh.uniforms.uWoundR = P.woundR; sh.uniforms.uWT = WOUND_T;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWdP;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvWdP = position;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vWdP; uniform vec4 uWound[4]; uniform float uWoundR[4]; uniform float uWT;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        float wB = 0.0;
        for (int i = 0; i < 4; i++) {
          float R = uWoundR[i]; if (R <= 0.0) continue;
          vec4 w = uWound[i]; float age = max(0.0, uWT - w.w), r = min(R, 0.02 + age * 0.03);
          vec3 dv = vWdP - w.xyz; dv.y *= dv.y < 0.0 ? 0.45 : 1.6;
          float n = fract(sin(dot(floor(vWdP * 140.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          wB = max(wB, smoothstep(r, r * 0.35, length(dv) + (n - 0.5) * 0.025));
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.17, 0.012, 0.01) * (0.7 + 0.3 * wB), wB * 0.92);`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.32, wB * 0.75);");
  };
}
function strandHair(m) {
  m.userData.strands = true;
  m.roughness = 0.62;
  addHook(m, sh => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vHrP;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvHrP = position;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vHrP;
      float hrH(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      float hrN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(hrH(i), hrH(i + vec3(1,0,0)), f.x), mix(hrH(i + vec3(0,1,0)), hrH(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(hrH(i + vec3(0,0,1)), hrH(i + vec3(1,0,1)), f.x), mix(hrH(i + vec3(0,1,1)), hrH(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        float hrS;
        { vec3 p = vHrP;
          // (strands: fine across, long down)
          hrS = hrN(vec3(p.x * 520.0, p.y * 22.0, p.z * 520.0)) * 0.6 + hrN(vec3(p.x * 180.0, p.y * 9.0, p.z * 180.0)) * 0.4;
          diffuseColor.rgb *= 0.72 + hrS * 0.5;
          // (the lighter strands catching the light, lifting even black hair off a solid cap)
          diffuseColor.rgb += (diffuseColor.rgb * 1.4 + vec3(0.025, 0.02, 0.015)) * smoothstep(0.62, 0.95, hrS);
          // (darker toward the crown and the roots, uneven in clumps)
          diffuseColor.rgb *= 0.85 + hrN(p * 18.0) * 0.25;
        }`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        roughnessFactor = clamp(mix(0.85, 0.42, smoothstep(0.55, 0.85, hrS)), 0.3, 1.0);`);
  }, "hair");
}
// (a hidden thing's place left as it was: three works out every object's place each frame, seen or not; one with
//  nothing hung on it not even visited — a hidden skinned piece would otherwise turn its bind matrix over every time)
// ---- how people stand. The library's idle has them at attention on both feet, the arms hung straight and the palms to
// the front, like figures in a shop. Here the weight's on one leg and the other knee let go, the hips and shoulders a
// little aslant to each other, the elbows bent and the hands turned in to the thigh: each of them their own way of it,
// some on the left leg and some on the right. Turns added to the clip's own, worked out once in the model's own frame ----
const EASY = new Map();
function easyTurns(P, key, act, v) {
  const side = v < 0.5 ? 1 : -1, n = Math.floor((v * 2 % 1) * 4), id = `${key}|${side}|${n}`; if (EASY.has(id)) return EASY.get(id);
  const B = P.bones, first = new Map(); for (const t of act.getClip().tracks) { const [b, prop] = t.name.split("."); if (prop === "quaternion") first.set(b, new THREE.Quaternion().fromArray(t.values, 0)); }
  const wq = b => { const q = new THREE.Quaternion(); for (let o = b; o && o.isBone; o = o.parent) q.premultiply(first.get(o.name) || o.quaternion); return q; };
  const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), D = Math.PI / 180, out = [], k = [0.8, 1, 1.2, 1.35][n];
  const add = (name, ...turns) => { const b = B[name]; if (!b) return; const W = wq(b), R = new THREE.Quaternion(); for (const [ax, a] of turns) R.premultiply(new THREE.Quaternion().setFromAxisAngle(ax, a * D)); out.push([b.name, W.clone().invert().multiply(R).multiply(W)]); };
  const loose = side > 0 ? "L" : "R", s = side;   // (the leg let go: the left is at +x)
  add("hips", [Z, -2.4 * s * k]); add("spine", [Z, 2.6 * s * k]); add("chest", [Z, 1.6 * s * k], [Y, 2.5 * s]); add("neck", [Z, -1.2 * s * k]); add("head", [Y, -4 * s], [X, 1.5]);
  for (const q of ["L", "R"]) { const sg = q === "L" ? 1 : -1, let_ = q === loose;
    add("thigh." + q, [X, let_ ? -4.5 * k : 0.5], [Z, 2.4 * s * k + (let_ ? 2.5 * sg : -0.8 * sg)], [Y, let_ ? 9 * sg : 4 * sg]);
    add("shin." + q, [X, let_ ? 9 * k : 0]); add("foot." + q, [X, let_ ? -4.5 * k : 0]);
    const full = /woman|sister|albers/.test(key) ? 4.5 : 0;   // (clear of a full skirt)
    add("upper_arm." + q, [X, let_ ? 2 : 5], [Z, sg * ((let_ ? -1 : 1.5) + full)]);
    add("forearm." + q, [Y, -9 * sg], [X, (let_ ? -12 : -18) * k]); add("hand." + q, [Y, -12 * sg], [X, -4], [Z, -3 * sg]); }
  EASY.set(id, out); return out;
}
const _eq = new THREE.Quaternion(), _e1 = new THREE.Quaternion();
function standEasy(P, key, act, v) {
  const L = P._easy || (P._easy = easyTurns(P, key, act, v).map(([n, q]) => [P.bones[n], q, /[L]$/.test(n) && /arm|hand/.test(n) ? 1 : /[R]$/.test(n) && /arm|hand/.test(n) ? 2 : 0])), back = [];
  for (const [b, q, arm] of L) { if (arm === 1 && P._gripL || arm === 2 && P._gripR) continue;   // (an arm with something in its hand is the clip's own)
    back.push([b, b.quaternion.clone()]); b.quaternion.multiply(_eq.copy(_e1).slerp(q, P.easeK)); }
  P._easeBack = back;
}
const stay = () => {};
function freeze(o, on) { o.matrixAutoUpdate = !on; o.matrixWorldAutoUpdate = !on; if (!on) { o.matrixWorldNeedsUpdate = true; delete o.updateMatrixWorld; } else if (!o.children.length) o.updateMatrixWorld = stay; }
function useModel(P, key, colors = {}) {
  const m = modelCopy(key); if (!m) return;
  P.root.userData.modelKey = key;
  // (the shapes built in code, hidden under the model for good: their places no longer worked out every frame either —
  //  sixty-odd a man, which in a battle of a hundred was most of the scene's work of placing things)
  P.root.traverse(o => { if (o.isMesh) { o.visible = false; freeze(o, true); } });
  P.body.add(m.scene); P.modelScene = m.scene;
  // (each hand twice in the model — at rest, and closed to hold: shown as the hand needs, see P.update — found by name
  //  before the colours below rename their materials)
  { const H = { L: { rest: [], grip: [] }, R: { rest: [], grip: [] } }; let any = false;
    m.scene.traverse(o => { if (!o.isMesh) return; const t = /hand(rest|grip)([LR])_skin/i.exec(`${o.name} ${o.parent ? o.parent.name : ""} ${o.material && o.material.name || ""}`); if (t) { H[t[2].toUpperCase()][t[1].toLowerCase()].push(o); any = true; } });
    if (any) {
      P.handParts = H;
      // (grip: each hand closed or at rest; a battle's men are set closed before their pieces are merged into one)
      P.setGrip = (l, r) => { for (const [s, on] of [["L", l], ["R", r]]) { for (const o of H[s].grip) o.visible = !!on; for (const o of H[s].rest) o.visible = !on; } P._gripL = !!l; P._gripR = !!r; };
      P.setGrip(false, false);
    } }
  // (what's worn at the neck: a cravat was for the better-off and for best; a labouring man had his shirt's own collar,
  //  turned down. The model has both, and each man one of them)
  { let plain = null, tied = null; m.scene.traverse(o => { if (!o.isMesh) return; if (/_linen_b$/.test(o.name)) plain = o; else if (/_linen$/.test(o.name)) tied = o; });
    if (plain && tied) { const no = (colors.neck ?? 0) > 0.42 ? tied : plain; no.visible = false; no.parent.remove(no); } }
  // this person's own colours on the parts that vary: one model, a varied crowd
  const own = {};
  m.scene.traverse(o => {
    if (!o.isMesh || !o.material) return;
    // (the eye colour asked for is the iris's: given to the "eyes" — the whites — it stained every white brown or blue,
    //  and with the painted shading on them every man looked out of two black holes)
    const part = o.material.userData.part, want = part === "eyes" ? undefined : colors[part === "beard" || part === "tash" ? "hair" : part === "iris" ? "eyes" : part];
    // (a part left off altogether: the watch's sash, when the uniform has none)
    if (colors.hide && colors.hide.includes(part)) { o.visible = false; return; }
    if (want === undefined || want === null) return;
    if (!own[part]) {
      const kind = WORN_PARTS.has(part) && CLOTH_KIND[part] || 0;
      own[part] = kind ? clothMaterial(o.material, kind) : o.material.clone(); own[part].color.set(want);
      // (a part painted in the model — skin, hair — has its colours in its vertices, and the tint multiplied them: a
      //  dark-haired model could only ever be darker. Divided by what's painted there, the colour asked for is the
      //  colour seen, its shading kept)
      const vc = o.material.vertexColors && o.geometry.attributes.color;
      // (the iris tinted as it's painted, light to dark: brightened to its mean, a brown eye lit up amber)
      if (vc && part === "iris") { const mean = paintedMean(o.geometry); for (const c of ["r", "g", "b"]) own[part].color[c] /= Math.max(0.1, mean[c === "r" ? 0 : c === "g" ? 1 : 2] * 2.6); }
      if (vc && part !== "iris") { const mean = paintedMean(o.geometry); own[part].userData.vcMean = mean; own[part].color.r /= Math.max(0.04, mean[0]); own[part].color.g /= Math.max(0.04, mean[1]); own[part].color.b /= Math.max(0.04, mean[2]); }
      addDetail(own[part], { scale: 2, amount: 0.22, grain: 0.6, surface: kind ? "none" : o.material.userData.surface });
    }
    o.material = own[part];
  });
  // (the clothes as worn, not as dyed: see wornCloth)
  m.scene.traverse(o => {
    if (!o.isMesh || !o.material || Array.isArray(o.material)) return;
    const part = o.material.userData.part;
    if (!WORN_PARTS.has(part)) return;
    if (!own[part]) { const kind = CLOTH_KIND[part] || 0; own[part] = kind ? clothMaterial(o.material, kind) : o.material.clone();
      addDetail(own[part], { scale: 2, amount: 0.22, grain: 0.6, surface: kind ? "none" : o.material.userData.surface }); own[part].userData.part = part; }
    if (!own[part].userData.worn) { wornCloth(own[part], part); if (own[part].userData.weave) { { const arm = part === "coat" ? armOf(key, m.scene) : 0, laced = part === "coat" && lacedOf(key, m.scene); addHook(own[part], weaveHook(own[part].userData.weave, part, arm, laced), "weave" + own[part].userData.weave + part + arm + (laced ? "L" : "")); } if (own[part].sheenColor) own[part].sheenColor.copy(own[part].color).multiplyScalar(1.6); } }
    o.material = own[part];
  });
  // (skin as it was in the 1680s, out of doors: see weatheredSkin)
  m.scene.traverse(o => {
    if (!o.isMesh || !o.material || Array.isArray(o.material) || o.material.userData.part !== "skin") return;
    if (!own.skin) { own.skin = o.material.clone(); own.skin.userData.part = "skin"; }
    if (!own.skin.userData.weathered) weatheredSkin(own.skin);
    o.material = own.skin;
  });
  // (blood where he's hit, soaking out from the wound: see woundHook and gore.js)
  P.woundU = { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, -10, 0, 0)) }; P.woundR = { value: [0, 0, 0, 0] }; P.woundN = 0;
  { const done = new Set(); m.scene.traverse(o => {
    if (!o.isMesh || !o.material || Array.isArray(o.material) || done.has(o.material)) return;
    const part = o.material.userData.part; if (!(WORN_PARTS.has(part) || part === "skin")) return;
    if (!own[part] || own[part] !== o.material) return;
    done.add(o.material); addHook(o.material, woundHook(P), "wound");
  }); }
  // (eyes as eyes: the whites never white — a little yellowed, veined at the corners — and wet, catching the light)
  m.scene.traverse(o => {
    if (!o.isMesh || !o.material || Array.isArray(o.material)) return;
    const part = o.material.userData.part; if (part !== "eyes" && part !== "iris") return;
    if (!own[part]) { own[part] = o.material.clone(); own[part].userData.part = part; if (o.material.userData.detail) addDetail(own[part], o.material.userData.detail); }
    const e = own[part]; if (e.userData.wet) { o.material = e; return; }
    e.userData.wet = true;
    // (the whites' painted shading is dark — about a fifth — so the white is set against it: a white seen as a white,
    //  the shading at its corners kept)
    if (part === "eyes" && e.vertexColors && o.geometry.attributes.color) { const mean = paintedMean(o.geometry); e.color.setRGB(0.74 / Math.max(0.05, mean[0]), 0.68 / Math.max(0.05, mean[1]), 0.6 / Math.max(0.05, mean[2])); }
    else if (e.color) e.color.multiply(part === "eyes" ? new THREE.Color(0.8, 0.74, 0.66) : new THREE.Color(0.75, 0.72, 0.7));
    e.roughness = 0.12; if ("metalness" in e) e.metalness = 0;
    o.material = e;
  });
  // (hair as hair: see strandHair)
  m.scene.traverse(o => {
    if (!o.isMesh || !o.material || Array.isArray(o.material)) return;
    const part = o.material.userData.part; if (part !== "hair" && part !== "beard" && part !== "tash") return;
    if (!own[part]) { own[part] = o.material.clone(); own[part].userData.part = part; if (o.material.userData.detail) addDetail(own[part], o.material.userData.detail); }
    if (!own[part].userData.strands) strandHair(own[part]);
    o.material = own[part];
  });
  // (skirts, aprons and coat-tails that swing: see cloth.js)
  try { attachCloth(P, m.scene); } catch (e) { console.error("cloth", e); }
  const mixer = new THREE.AnimationMixer(m.scene);
  const clip0 = name => m.animations.find(a => a.name.toLowerCase() === name) || m.animations.find(a => a.name.toLowerCase().includes(name));
  // (a felling stroke from the arms and shoulders: the trunk turned only a little with it, not wrung round at the waist)
  const steady = {};
  const clip = name => {
    const c = clip0(name); if (!c || name !== "chop") return c;
    if (steady[name]) return steady[name];
    const k = c.clone(), rest = new THREE.Quaternion(), q = new THREE.Quaternion();
    for (const t of k.tracks) {
      const [bone, prop] = t.name.split("."); if (prop !== "quaternion" || !/^(root|hips|spine|chest)$/i.test(bone)) continue;
      const b = m.scene.getObjectByName(bone); if (!b) continue;
      rest.copy(b.quaternion); t.values = t.values.slice();
      for (let i = 0; i < t.values.length; i += 4) { q.fromArray(t.values, i); rest.clone().slerp(q, 0.2).toArray(t.values, i); }
    }
    return steady[name] = k;
  };
  const acts = {};
  for (const n of ["idle", "walk", "run", "sit", "chop", "torch", "lantern", "hold", "writ", "point", "armscrossed", "bound", "grieve", "reach", "hammer", "punch", "eat", "stir", "talk", "guard", "strafe", "overhead", "hit", "dig", "reap", "sow", "gather", "saw", "whittle", "slash", "ready", "hitchest", "hithead", "crouch", "crouchwalk"]) { const c = clip(n); if (c && (c.name.toLowerCase() === n || !["hit", "crouch"].includes(n))) acts[n] = mixer.clipAction(c); }
  // (the blows and the flinch play once and hold their last frame till the pose moves on)
  for (const n of ["overhead", "hit", "slash", "hitchest", "hithead"]) if (acts[n]) { acts[n].setLoop(THREE.LoopOnce, 1); acts[n].clampWhenFinished = true; }
  // (a model made before the sword-work came: the old felling stroke for the cut, and its guard)
  if (!acts.slash && acts.chop) acts.slash = acts.chop;
  P.has = n => !!acts[n];
  // the legs of a walk without its arms, and the arms of a held pose without its legs, so a man can
  // carry a lantern and walk at the same time
  const ARM = /shoulder|arm|elbow|wrist|hand|finger|thumb/i;
  const part = (c, arms) => { if (!c) return null; const k = c.clone(); k.tracks = k.tracks.filter(t => ARM.test(t.name.split(".")[0]) === arms); k.name = c.name + (arms ? "·arms" : "·legs"); return mixer.clipAction(k); };
  for (const n of ["walk", "run"]) if (acts[n]) acts[n + "Legs"] = part(clip(n), false);
  for (const n of ["torch", "lantern", "writ", "bound", "hold", "guard"]) if (acts[n]) acts[n + "Arms"] = part(clip(n), true);
  // (and for a man in the saddle: the seat from the waist down, and from the waist up the cut, the thrust, the guard or
  //  the sabre held out at the point for the charge — so a trooper fights from his horse, not sits on it like a sack)
  const UP = /shoulder|arm|elbow|wrist|hand|finger|thumb|spine|chest|neck|head/i;
  const upper = (c, up) => { if (!c) return null; const k = c.clone(); k.tracks = k.tracks.filter(t => UP.test(t.name.split(".")[0]) === up); k.name = c.name + (up ? "·up" : "·low"); return mixer.clipAction(k); };
  if (acts.sit) acts.sitLow = upper(clip("sit"), false);
  for (const n of ["overhead", "slash", "punch", "guard", "point"]) if (acts[n]) { acts[n + "Up"] = upper(acts[n].getClip(), true); if (n === "overhead" || n === "slash") { acts[n + "Up"].setLoop(THREE.LoopOnce, 1); acts[n + "Up"].clampWhenFinished = true; } }
  let cur = null, curArms = null;
  // (each person their own tempo, a touch quicker or slower; and a standing clip — breathing, talking, a held pose —
  // starts anywhere in its loop, so a crowd doesn't breathe and shift its weight all together, like clockwork)
  const tempo = 0.93 + Math.random() * 0.14;
  const LOOSE = new Set(["idle", "talk", "guard", "sit", "eat", "stir", "gather", "saw", "whittle", "dig", "reap", "sow", "torch", "lantern", "hold", "writ", "point", "armscrossed", "bound", "grieve", "reach"]);
  const play = (n, fade = 0.25) => {
    const a = acts[n] || acts.idle; if (!a || a === cur) return;
    a.reset().fadeIn(fade).play();
    if (LOOSE.has(n) || (!acts[n] && a === acts.idle)) { a.time = Math.random() * a.getClip().duration; a.timeScale = tempo; }
    if (cur) cur.fadeOut(fade); cur = a;
  };
  const playA = (a, fade) => { if (!a || a === cur) return; a.reset().fadeIn(fade).play(); if (cur) cur.fadeOut(fade); cur = a; };
  P.clipNow = () => cur && cur.getClip().name;                 // (for the tests, and for the sound of work)
  P.clipPhase = () => { if (!cur) return 0; const d = cur.getClip().duration || 1; return ((cur.time % d) + d) % d / d; };
  // a blow landing on them: a flinch over whatever they're doing, for a moment
  // (to the body or the head, as it comes: a flinch of its own each time)
  P.flinch = (head) => {
    const opts = [acts.hitchest, acts.hithead, acts.hit].filter(Boolean); if (!opts.length) return;
    P.flinchA = head && acts.hithead ? acts.hithead : opts[Math.floor(Math.random() * opts.length)];
    P.flinchT = 0.5; P.flinchA.reset(); if (cur === P.flinchA) P.flinchA.play();
  };
  const playArms = n => { const a = n ? acts[n] : null; if (a === curArms) return; if (a) a.reset().fadeIn(0.25).play(); if (curArms) curArms.fadeOut(0.25); curArms = a; };
  let headB = null, neckB = null;
  m.scene.traverse(o => { if (!o.isBone) return; if (!headB && /^head$/i.test(o.name)) headB = o; if (!neckB && /^neck$/i.test(o.name)) neckB = o; });
  P.headBone = headB;
  // (by the rig's names, as Blender wrote them: the loader takes the dots out — upper_arm.L comes in as upper_armL)
  P.bones = {}; m.scene.traverse(o => { if (o.isBone) { P.bones[o.name] = o; P.bones[o.name.replace(/([LR])$/, ".$1")] ??= o; } });
  // held things follow the model's right hand, if it has a bone by that name
  // (the rig's own names: handR / handL, or hand.R, hand_R, RightHand)
  let hand = null, handL = null;
  m.scene.traverse(o => {
    if (!o.isBone) return;
    if (!hand && /^hand[._]?r$|(hand.*(\.r|_r|right))|(right.*hand)/i.test(o.name)) hand = o;
    if (!handL && /^hand[._]?l$|(hand.*(\.l|_l|left))|(left.*hand)/i.test(o.name)) handL = o;
  });
  // (a bone runs out along the fingers; what is held stands up out of the fist, square to them — a quarter turn —
  // and sits in the palm, a little past the wrist)
  //  (where the model marks it — grip_R, grip_L, the hole through its closed hand — exactly there, so what is held goes
  //  through the fist and not beside it)
  const gR = m.scene.getObjectByName("grip_R"), gL = m.scene.getObjectByName("grip_L");
  if (hand) { hand.add(P.held); if (gR && gR.parent === hand) P.held.position.copy(gR.position); else P.held.position.set(0, 0.07, 0); P.held.rotation.set(-Math.PI / 2, 0, 0); }
  if (handL) { handL.add(P.heldL); if (gL && gL.parent === handL) P.heldL.position.copy(gL.position); else P.heldL.position.set(0, 0.07, 0); P.heldL.rotation.set(-Math.PI / 2, 0, 0); }
  const base = P.update.bind(P);
  P.update = function (dt, speed = 0) {
    base(dt, speed);
    // (a hand closes when there's something in it, and opens again when there isn't)
    //  (a paper is held open-handed, by its side, between the thumb and the fingers: no fist for that)
    if (this.setGrip && !this.gripFixed) { const fist = h => h.children.some(c => !c.userData.pinch), r = fist(this.held), l = fist(this.heldL); if (r !== this._gripR || l !== this._gripL) this.setGrip(l, r); }
    // (let go — a ragdoll, ragdoll.js — the clips leave it alone)
    if (this.rag) return;
    // the model does its own moving, so the code-built body stands straight
    P.body.rotation.x = 0; P.hips.position.y = 0.92;
    let pose = (this.pose || "idle").toLowerCase();
    if (pose === "swim") pose = "idle";
    // in a fight and doing nothing else: the guard, not standing about
    // (the guard: never the library's crouched sword-stance, which looked like nothing a soldier does after a blow)
    if (this.fight && (pose === "idle" || pose === "reach" && !acts.reach) && acts.guard) pose = "guard";
    // walking and running win over a held pose, except for what the hands must keep doing (a load carried, a light held)
    const keepsHands = ["torch", "lantern", "writ", "bound", "hold", "guard"].includes(pose);
    const moving = speed > 0.15 && this.sitting <= 0.5;
    const ONCE = pose === "chop" || pose === "hammer" || pose === "punch" || pose === "overhead" || pose === "slash";
    const lat = this.strafe || 0, fwd = this.fwd || 0;
    if (this.flinchT > 0 && this.flinchA && this.sitting <= 0.5) {
      // hit: the flinch, whatever else
      this.flinchT -= dt; playArms(null); playA(this.flinchA, 0.08);
    } else if (this.crouching && acts.crouch && !ONCE && this.sitting <= 0.5) {
      // down low — behind cover, or creeping: crouched, still or on the move
      playArms(null); play(moving && acts.crouchwalk ? "crouchwalk" : "crouch", 0.25);
      if (cur === acts.crouchwalk) cur.timeScale = Math.max(0.5, Math.min(1.6, speed / 1.2));
    } else if (this.fight && moving && acts.strafe && Math.abs(lat) > Math.abs(fwd) * 0.8 && !ONCE) {
      // stepping round them sideways, guard up: the sidestep, played the way they're going
      playArms(null); play("strafe", 0.15); cur.timeScale = Math.sign(lat || 1) * Math.min(1.6, Math.max(0.6, Math.abs(lat) / 1.2));
    } else if (keepsHands && moving && acts[pose + "Arms"] && acts.walkLegs) {
      // walking with something held: the legs walk, the arms keep hold
      play(speed > 2.1 && acts.runLegs ? "runLegs" : "walkLegs"); playArms(pose + "Arms");
    } else if (this.sitting > 0.5 && acts.sitLow && acts[pose + "Up"] && (ONCE || pose === "guard" || pose === "point")) {
      // in the saddle with a blade: sat, and fighting from the waist up
      play("sitLow", 0.2); playArms(pose + "Up"); this.wasSeated = true;
    } else {
      playArms(null);
      // (sitting down or getting up takes a moment, not a blink: the blend into the seat and out of it is slow)
      const seated = this.sitting > 0.5, rising = seated !== !!this.wasSeated; this.wasSeated = seated;
      play(seated ? (pose === "eat" && acts.eat ? "eat" : "sit") : ONCE ? pose : speed > 2.1 && !keepsHands ? "run" : speed > 0.15 && !keepsHands ? "walk" : acts[pose] ? pose : "idle", rising ? 0.7 : ONCE ? 0.12 : 0.25);
    }
    // (played as fast as the feet carry them, so a planted foot stays planted: the clips go 1.1 and 4.3 m/s at full
    // speed, measured with tools/blender/footspeed.py)
    if (cur && (cur === acts.walk || cur === acts.run || cur === acts.walkLegs || cur === acts.runLegs)) cur.timeScale = Math.max(cur === acts.run || cur === acts.runLegs ? 0.6 : 0.5, speed / (cur === acts.run || cur === acts.runLegs ? 4.3 : 1.1)) * (fwd < -0.2 && this.fight ? -1 : 1);
    // (last frame's turn of the head taken off first: the mixer only writes a bone when its clip changes it, so a turn
    // left on would be added to again and again, and the head would wind round)
    if (this.lookApplied) { if (headB) headB.rotateY(-this.lookApplied * 0.65); if (neckB) neckB.rotateY(-this.lookApplied * 0.3); this.lookApplied = 0; }
    // (last frame's stroke taken off first, as the head's turn is: a bone the clip doesn't move would keep it, and add to it)
    if (this._swimBack) { for (const [b, q] of this._swimBack) b.quaternion.copy(q); this._swimBack = null; }
    if (this._aimBack) { for (const [b, q] of this._aimBack) b.quaternion.copy(q); this._aimBack = null; }
    if (this._handBack) { for (const [b, q] of this._handBack) b.quaternion.copy(q); this._handBack = null; }
    if (this._torchBack) { for (const [b, q] of this._torchBack) b.quaternion.copy(q); this._torchBack = null; }
    if (this._easeBack) { for (const [b, q] of this._easeBack) b.quaternion.copy(q); this._easeBack = null; }
    mixer.update(dt);
    { const at = cur === acts.idle && !moving && !this.fight && !this.aimH && !(this.sitting > 0.1) ? 1 : 0; this.easeK = (this.easeK ?? at) + (at - (this.easeK ?? at)) * Math.min(1, dt * 5); if (this.easeK > 0.02) standEasy(this, key, acts.idle, colors.stance ?? 0); }
    aimPlace(this, dt);
    torchOverhead(this, dt);
    // swimming: laid along the water (as the code-built body is), the arms and legs in their stroke over the clip
    swimLay(this, dt);
    if (this.swimK > 0.02) swimBones(this, dt);
    // the head turned toward whoever they're watching, over what the clip is doing: most of it in the head, some in
    // the neck, eased in and out
    this.lookS = (this.lookS || 0) + ((this.look || 0) - (this.lookS || 0)) * Math.min(1, dt * 5);
    if (Math.abs(this.lookS) > 0.002) { if (headB) headB.rotateY(this.lookS * 0.65); if (neckB) neckB.rotateY(this.lookS * 0.3); this.lookApplied = this.lookS; }
    // (an empty hand hangs as a hand does, in line with the forearm and turned a little in toward the thigh: the clips
    //  had the wrists cocked outward, the fingers pointing away from the body)
    if (cur === acts.idle || cur === acts.walk || cur === acts.run || cur === acts.talk || cur === acts.walkLegs || cur === acts.runLegs) relaxHands(this);
  };
}
// the empty hands straightened (see above): each turned so it carries on the line of its forearm, a touch in toward the
// body, and put back next frame before the clip moves it again
const _rhF = new THREE.Vector3(), _rhH = new THREE.Vector3(), _rhC = new THREE.Vector3(), _rhV = new THREE.Vector3(), _rhQ = new THREE.Quaternion(), _rhW = new THREE.Quaternion(), _rhP = new THREE.Quaternion(), _rhI = new THREE.Quaternion();
function relaxHands(P) {
  if (P.rag || (P.swimK || 0) > 0.02 || !P.bones) return;
  const hips = P.bones.hips; if (!hips) return;
  hips.getWorldPosition(_rhC);
  for (const s of ["L", "R"]) {
    if (s === "L" ? P._gripL : P._gripR) continue;
    const f = P.bones["forearm." + s], h = P.bones["hand." + s]; if (!f || !h) continue;
    h.updateWorldMatrix(true, false);
    f.getWorldPosition(_rhF); h.getWorldPosition(_rhH);
    const dir = _rhV.subVectors(_rhH, _rhF).normalize();
    // (a touch in toward the thigh, across the body's own line)
    const inw = new THREE.Vector3(_rhC.x - _rhH.x, 0, _rhC.z - _rhH.z); if (inw.lengthSq() > 1e-6) dir.addScaledVector(inw.normalize(), 0.12).normalize();
    h.getWorldQuaternion(_rhW);
    const axis = new THREE.Vector3(0, 1, 0).applyQuaternion(_rhW);
    _rhQ.setFromUnitVectors(axis, dir); _rhQ.slerp(_rhI, 0.15);
    (P._handBack ||= []).push([h, h.quaternion.clone()]);
    f.getWorldQuaternion(_rhP);
    h.quaternion.copy(_rhP.invert().multiply(_rhQ.multiply(_rhW)));
    h.updateMatrixWorld(true);
  }
}

// a torch carried high: the left arm raised over the head whatever the clip is doing (a raider's, to see by and be
// seen by), eased up and down, and put back next frame before the clip moves it again
const _toU = new THREE.Vector3(0, 1, 0), _toA = new THREE.Vector3(), _toB = new THREE.Vector3(), _toL = new THREE.Vector3(), _toF = new THREE.Vector3(), _toD = new THREE.Vector3(), _toQ = new THREE.Quaternion(), _toW = new THREE.Quaternion(), _toP = new THREE.Quaternion();
function torchOverhead(P, dt) {
  P.torchK = (P.torchK || 0) + ((P.torchUp && !P.rag && !((P.swimK || 0) > 0.02) ? 1 : 0) - (P.torchK || 0)) * Math.min(1, dt * 4);
  if (P.torchK < 0.01 || !P.bones) return;
  const ua = P.bones["upper_arm.L"], fa = P.bones["forearm.L"], ha = P.bones["hand.L"], ur = P.bones["upper_arm.R"];
  if (!ua || !fa || !ha || !ur) return;
  ua.getWorldPosition(_toA); ur.getWorldPosition(_toB);
  _toL.subVectors(_toA, _toB).setY(0).normalize();
  _toF.crossVectors(_toL, _toU).normalize();
  const k = P.torchK, back = P._torchBack ||= [];
  // (each bone runs along its own y: turned so that y goes the way wanted, the turn eased in by k)
  const aim = (b, dir) => {
    b.updateWorldMatrix(true, false); b.getWorldQuaternion(_toW);
    _toD.set(0, 1, 0).applyQuaternion(_toW);
    _toQ.setFromUnitVectors(_toD, dir); _toQ.slerp(_toP.identity(), 1 - k);
    back.push([b, b.quaternion.clone()]);
    b.parent.getWorldQuaternion(_toP);
    b.quaternion.copy(_toP.invert().multiply(_toQ.multiply(_toW)));
    b.updateMatrixWorld(true);
  };
  aim(ua, _toD.set(0, 0, 0).addScaledVector(_toU, 0.86).addScaledVector(_toL, 0.42).addScaledVector(_toF, 0.12).normalize().clone());
  aim(fa, _toD.set(0, 0, 0).addScaledVector(_toU, 0.97).addScaledVector(_toL, 0.04).addScaledVector(_toF, 0.2).normalize().clone());
  // the fist turned so the torch in it stands upright, the flame on top
  const t = P.heldL.children.find(c => c.userData.flameObj);
  if (t) {
    t.updateWorldMatrix(true, false); t.getWorldQuaternion(_toW);
    _toD.set(0, 1, 0).applyQuaternion(_toW);
    ha.getWorldQuaternion(_toP);
    _toQ.setFromUnitVectors(_toD, _toU); _toQ.slerp(new THREE.Quaternion(), 1 - k);
    back.push([ha, ha.quaternion.clone()]);
    const want = _toQ.multiply(_toP);
    fa.getWorldQuaternion(_toW);
    ha.quaternion.copy(_toW.invert().multiply(want));
    ha.updateMatrixWorld(true);
  }
}

// things for hands
export function makeTorch(light = true) {
  const g = new THREE.Group();
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.6, 6), mat(0x4a3322));
  stick.position.y = 0.05; stick.rotation.x = 0; g.add(stick);
  const rag = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.1, 6), mat(0x2a2018)); rag.position.y = 0.36; g.add(rag);
  const L = light ? new THREE.PointLight(0xff8a3a, 6, 14, 1.6) : null;
  const f = makeFlame(1.5, L); f.position.y = 0.38; g.add(f);
  g.userData.flameObj = f;
  g.rotation.x = Math.PI / 2 - 0.3;
  return g;
}
export function makeLantern(light = true) {
  const g = new THREE.Group();
  // (a real one, scanned: a wooden lantern, its horn panes and its ring — hung from its top, as it's carried)
  { const m = modelCopy("prop_lantern"); if (m) {
    m.scene.position.y = -0.37; g.add(m.scene);
    m.scene.traverse(o => { if (o.isMesh && /glass/.test((o.material && o.material.name) || "")) { o.material = o.material.clone(); o.material.emissive = new THREE.Color(0xffb060); o.material.emissiveIntensity = 1.2; } });
    if (light) { const L = new THREE.PointLight(0xffc27a, 5, 12, 1.6); L.position.y = -0.2; g.add(L); g.userData.light = L; }
    return g; } }
  const frame = mat(0x2b2622, { metalness: 0.5, roughness: 0.5 });
  const top = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.08, 4), frame); top.position.y = 0.02; top.rotation.y = Math.PI / 4; g.add(top);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.15, 0.11), new THREE.MeshBasicMaterial({ color: 0xffd08a }));
  glass.position.y = -0.1; g.add(glass);
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.02, 0.13), frame); base.position.y = -0.18; g.add(base);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.008, 4, 8, Math.PI), frame); handle.position.y = 0.06; g.add(handle);
  g.position.y = -0.1;
  if (light) { const L = new THREE.PointLight(0xffc27a, 5, 12, 1.6); L.position.y = -0.1; g.add(L); g.userData.light = L; }
  return g;
}
// ---------------------------------------------------------------------------
//  tools and arms
// ---------------------------------------------------------------------------
// Every tool is made the way the rest of the forest is: a few honest shapes, faceted, in the colours of what they're made
// of — and what they're made of is their making: 1 wood, 2 stone, 3 copper, 4 bronze, 5 iron (the old felling axe and
// Henning's spade are worn iron too). Each is held by the grip at the origin and points up +Y.
// (for the furniture: a log, a ball, and a box with its edges rounded off — a straw tick, a quilt)
const CYL8 = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
const BALL = new THREE.SphereGeometry(0.5, 12, 8);
const RBOX = (() => {
  const g = new THREE.BoxGeometry(1, 1, 1, 6, 4, 8), p = g.attributes.position, R = [0.08, 0.4, 0.04];
  for (let i = 0; i < p.count; i++) {
    const v = [p.getX(i), p.getY(i), p.getZ(i)], inn = v.map((a, k) => Math.max(-0.5 + R[k], Math.min(0.5 - R[k], a)));
    const n = v.map((a, k) => (a - inn[k]) / R[k]), l = Math.hypot(...n) || 1;
    p.setXYZ(i, ...inn.map((a, k) => a + n[k] / l * R[k] * Math.min(1, l)));
  }
  g.computeVertexNormals(); return g;
})();
const _tm = {};
const tmat = (k, f) => _tm[k] || (_tm[k] = f());
const STUFF = t => tmat("s" + t, () => t === 1 ? mat(0x9a7448, { surface: "wood", flatShading: true }) : t === 2 ? mat(0x8e897d, { surface: "rock", flatShading: true })
  : t === 3 ? mat(0xb8703e, { metalness: 0.35, roughness: 0.5, flatShading: true }) : t === 4 ? mat(0xa8843e, { metalness: 0.35, roughness: 0.5, flatShading: true })
  : t === 0 ? mat(0x55585e, { metalness: 0.35, roughness: 0.6, flatShading: true }) : mat(0x6e737a, { metalness: 0.4, roughness: 0.5, flatShading: true }));
// the bright, ground edge of a metal blade
const EDGE = t => tmat("e" + t, () => mat(t === 3 ? 0xe0a070 : t === 4 ? 0xe0c27a : 0xc4c8ce, { metalness: 0.45, roughness: 0.32, flatShading: true }));
const WOOD = () => tmat("wood", () => mat(0x8a6440, { surface: "wood", flatShading: true }));
const WOOD_DARK = () => tmat("wooddark", () => mat(0x5a3e26, { surface: "wood", flatShading: true }));
const LEATHER = () => tmat("leather", () => mat(0x3a2818, { surface: "none", flatShading: true }));
const CORD = () => tmat("cord", () => mat(0x8a7450, { surface: "cloth", roughness: 1, flatShading: true }));
const _tg = {};
const tgeo = (k, f) => _tg[k] || (_tg[k] = f());
// a haft: a little faceted, tapered, from `from` to `from + len` up the grip
function haftGeo(len, r0, r1, segs = 7, from = -0.1, bow = 0) {
  return tgeo(`haft${len}|${r0}|${r1}|${segs}|${from}|${bow}`, () => {
    const g = new THREE.CylinderGeometry(r1, r0, len, segs, 8);
    if (bow) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const h = p.getY(i) / len + 0.5; p.setZ(i, p.getZ(i) + bow * Math.sin(h * Math.PI) * (1 - h)); } }
    g.translate(0, from + len / 2, 0); g.computeVertexNormals(); return g;
  });
}
// a flat shape (in forward z, up y), cut from a plate `depth` thick lying across the grip
function plateGeo(key, pts, depth, bevel = 0.003, taper = null) {
  return tgeo(key, () => {
    const sh = new THREE.Shape(); sh.moveTo(pts[0][0], pts[0][1]);
    for (const q of pts.slice(1)) q.length === 4 ? sh.quadraticCurveTo(q[0], q[1], q[2], q[3]) : sh.lineTo(q[0], q[1]);
    const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 1, curveSegments: 5, steps: 1 });
    g.translate(0, 0, -depth / 2); g.rotateY(-Math.PI / 2);
    if (taper) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * taper(p.getZ(i), p.getY(i))); }
    g.computeVertexNormals(); return g;
  });
}
const mesh = (g, m, parent, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; parent.add(o); return o; };
// a few turns of cord or leather round a haft
const wrap = (g, y, h, r, m = CORD()) => mesh(tgeo(`wrap${h}|${r}`, () => new THREE.CylinderGeometry(r, r, h, 7)), m, g, 0, y);

// The felling axe: a bearded head forged round its eye, thick at the poll and drawn thin to its ground edge, a wedge in
// the eye and cord whipped under it, on a hickory haft with a swell and a knob for the hand.
const AXE_SHAPE = [[-0.032, 0.668], [-0.034, 0.588], [0.0, 0.578, 0.045, 0.584], [0.098, 0.588, 0.128, 0.506], [0.188, 0.548, 0.19, 0.612], [0.188, 0.676, 0.158, 0.712], [0.1, 0.672, 0.04, 0.672], [0.004, 0.676, -0.032, 0.668]];
const AXE_EDGE = [[0.124, 0.512], [0.186, 0.55, 0.19, 0.612], [0.188, 0.676, 0.156, 0.708], [0.16, 0.68, 0.17, 0.612], [0.168, 0.556, 0.124, 0.512]];
const axeTaper = (z) => 1 - 0.8 * Math.max(0, Math.min(1, (z - 0.03) / 0.15));
// (a real one in your hands where there is one — scanned worn wood and forged iron, from Poly Haven — for the iron and
//  the steel; the copper and the bronze heads are the built ones, their own colour)
const realTool = k => { const m = modelCopy(k); if (!m) return null; const g = new THREE.Group(); g.add(m.scene); return g; };
export function makeAxe(tier) {
  const t = tier >= 3 && tier <= 5 ? tier : 0;
  if (t === 0 || t === 5) { const r = realTool("axe"); if (r) return r; }
  const g = new THREE.Group();
  mesh(haftGeo(0.8, 0.0175, 0.016, 8, -0.1, 0.03), WOOD(), g);
  mesh(tgeo("axeKnob", () => new THREE.CylinderGeometry(0.02, 0.024, 0.04, 8)), WOOD(), g, 0, -0.085);
  mesh(plateGeo("axeHead", AXE_SHAPE, 0.034, 0.004, axeTaper), STUFF(t), g);
  mesh(plateGeo("axeEdge", AXE_EDGE, 0.009, 0.001), EDGE(t), g);
  mesh(tgeo("axeWedge", () => new THREE.BoxGeometry(0.008, 0.012, 0.03)), WOOD_DARK(), g, 0, 0.676, -0.003);
  wrap(g, 0.53, 0.04, 0.0205);
  return g;
}
// the arms, held by the grip
const BLADE_SHAPE = len => [[0.026, 0], [0.024, len * 0.8], [0.0, len, 0, len], [-0.024, len * 0.8], [-0.026, 0]];
export function makeSword(tier) {
  const t = tier === 1 ? 1 : tier === 3 || tier === 4 ? tier : 5;
  if (t === 5) { const m = modelCopy("sword"); if (m) { const g = new THREE.Group(); g.add(m.scene); return g; } }
  const g = new THREE.Group(), fitting = tmat("brass", () => mat(0x8a7040, { metalness: 0.5, roughness: 0.45, flatShading: true }));
  if (t === 1) {
    // a wooden sword: a cudgel cut flat, a crosspiece lashed on
    mesh(plateGeo("woodBlade", [[0.03, 0], [0.028, 0.7], [0, 0.82], [-0.028, 0.7], [-0.03, 0]], 0.024, 0.004), WOOD(), g, 0, 0.24);
    mesh(tgeo("woodGuard", () => new THREE.BoxGeometry(0.03, 0.035, 0.18)), WOOD_DARK(), g, 0, 0.23);
    wrap(g, 0.23, 0.05, 0.02);
    mesh(haftGeo(0.24, 0.018, 0.017, 7, -0.03), WOOD_DARK(), g);
    return g;
  }
  // a plain blade of the age: chamfered edges, a fuller down the middle, a guard with its ends turned, a wire-bound grip
  mesh(plateGeo("blade", BLADE_SHAPE(0.86), 0.01, 0.003), STUFF(t), g, 0, 0.24);
  mesh(tgeo("fuller", () => new THREE.BoxGeometry(0.015, 0.6, 0.008)), tmat("fuller", () => mat(0x3a3c40, { metalness: 0.4, roughness: 0.6 })), g, 0, 0.56);
  mesh(tgeo("guard", () => new THREE.BoxGeometry(0.026, 0.026, 0.16)), fitting, g, 0, 0.23);
  for (const sd of [-1, 1]) mesh(tgeo("quillon", () => new THREE.BoxGeometry(0.022, 0.022, 0.05)), fitting, g, 0, 0.245, sd * 0.095, sd * -0.5, 0, 0);
  mesh(haftGeo(0.24, 0.016, 0.018, 7, -0.01), LEATHER(), g);
  for (let i = 0; i < 4; i++) wrap(g, 0.02 + i * 0.05, 0.008, 0.0185, fitting);
  mesh(tgeo("pommel", () => new THREE.OctahedronGeometry(0.03, 0)), fitting, g, 0, -0.03);
  return g;
}
export function makeSpear() {
  { const m = modelCopy("spear"); if (m) { const g = new THREE.Group(); g.add(m.scene); return g; } }
  const g = new THREE.Group();
  mesh(haftGeo(1.9, 0.02, 0.017, 7, -0.45), WOOD(), g);
  mesh(tgeo("spearSocket", () => new THREE.CylinderGeometry(0.016, 0.022, 0.1, 7)), STUFF(5), g, 0, 1.48);
  mesh(plateGeo("spearHead", [[0, 0], [0.04, 0.05, 0.035, 0.12], [0.02, 0.2, 0, 0.26], [-0.02, 0.2, -0.035, 0.12], [-0.04, 0.05, 0, 0]], 0.012, 0.004), STUFF(5), g, 0, 1.52);
  return g;
}
export function makeBattleAxe() {
  { const m = modelCopy("battleaxe"); if (m) { const g = new THREE.Group(); g.add(m.scene); return g; } }
  const g = makeAxe(5); g.scale.set(1.15, 1.2, 1.15);
  mesh(tgeo("bAxeSpike", () => { const c = new THREE.ConeGeometry(0.02, 0.1, 4); c.rotateX(-Math.PI / 2); return c; }), STUFF(5), g, 0, 0.63, -0.08);
  return g;
}
// a war club of the Eastern Woodlands: a curved haft of maple ending in a carved ball, a little spike set in it
export function makeWarClub() {
  const g = new THREE.Group();
  mesh(tgeo("warclubHaft", () => {
    const c = new THREE.CylinderGeometry(0.016, 0.022, 0.62, 7, 8), p = c.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, p.getZ(i) - 0.06 * Math.pow((y + 0.31) / 0.62, 2)); }
    c.translate(0, 0.24, 0); c.computeVertexNormals(); return c;
  }), WOOD(), g);
  mesh(tgeo("warclubBall", () => new THREE.SphereGeometry(0.055, 10, 8)), WOOD_DARK(), g, 0, 0.58, -0.075);
  mesh(tgeo("warclubSpike", () => { const c = new THREE.ConeGeometry(0.012, 0.06, 5); c.rotateX(-Math.PI / 2); return c; }), STUFF(5), g, 0, 0.58, -0.14);
  for (let i = 0; i < 3; i++) mesh(tgeo("warclubWrap" + i, () => new THREE.TorusGeometry(0.021, 0.004, 4, 10).rotateX(Math.PI / 2)), LEATHER(), g, 0, 0.0 + i * 0.03, 0);
  return g;
}
// a club: a cudgel of root-wood, gnarled and knotted
export function makeClub() {
  const g = new THREE.Group();
  mesh(tgeo("club", () => {
    const c = new THREE.CylinderGeometry(0.055, 0.02, 0.72, 7, 6), p = c.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = 1 + 0.18 * Math.sin(y * 31 + i) * Math.max(0, y / 0.36 + 0.3); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
    c.translate(0, 0.28, 0); c.computeVertexNormals(); return c;
  }), WOOD_DARK(), g);
  for (let i = 0; i < 4; i++) mesh(tgeo("knot", () => new THREE.DodecahedronGeometry(0.018, 0)), LEATHER(), g, Math.sin(i * 1.7) * 0.05, 0.42 + i * 0.06, Math.cos(i * 1.7) * 0.05);
  return g;
}
// a dagger: a long knife with a cross and a pommel (the Blender one; a knife's shape till it loads)
export function makeDagger() {
  const M = mergedModel("dagger"), m = M ? { scene: M.clone() } : modelCopy("dagger"); if (m) { const g = new THREE.Group(); g.add(m.scene); return g; }
  const g = makeKnife(); g.scale.set(1, 1.5, 1); return g;
}
// a bayonet fixed on a musket: its socket — a short iron sleeve with a crooked neck — slid over the muzzle and
// turned, the blade standing out beside and below the barrel, so the musket still loads and fires
const BAYONETS = {}, BAYONET_IRON = {};
export function addBayonet(m) {
  if (!m || m.userData.bayonet) return m && m.userData.bayonet;
  const muzY = m.userData.muzzle ? m.userData.muzzle.position.y : 1.13, key = `bayonet_${muzY.toFixed(3)}`;
  // (made once for each length of barrel, as a piece or two, and copied: a company's bayonets are many)
  let b = BAYONETS[key] && BAYONETS[key].clone();
  if (!b) {
    b = new THREE.Group();
    // (the socket and its neck one piece of iron, made once for the length and shared: the dagger's model, painted,
    //  can't be joined to them, so they had stayed two pieces and their own iron on every musket in a company)
    const IR = BAYONET_IRON[key] ??= (() => {
      const sock = new THREE.CylinderGeometry(0.017, 0.017, 0.085, 10, 1, true).translate(0, muzY - 0.05, 0.032), neck = new THREE.BoxGeometry(0.012, 0.012, 0.045).translate(0, muzY - 0.03, 0.006);
      return { geo: mergeGeometries([sock, neck]), mat: mat(0x55595f, { metalness: 0.4, roughness: 0.45 }) };
    })();
    { const ir = new THREE.Mesh(IR.geo, IR.mat); ir.name = "bayonet_iron"; b.add(ir); }
    const d = makeDagger(); d.position.set(0, muzY - 0.06, -0.014); b.add(d);
    b.traverse(o => { if (o.isMesh) o.castShadow = true; });
    // (kept, made one, once the dagger's model is in to make it from)
    const mg = MODELS.dagger && mergeMeshes(b, key); if (mg) { BAYONETS[key] = mg; b = mg.clone(); }
  }
  b.name = key; m.add(b); m.userData.bayonet = b; return b;
}
// the musket with its bayonet fixed, held as a pike is (for the steel, close in): the right hand at the wrist of the
// stock (here, where a haft's grip is), the left on the fore-end
export function makeBayonetMusket() {
  const g = new THREE.Group(), m = makeMusket();
  m.position.y = 0.07; g.add(m); addBayonet(m);
  if (m.userData.rodMesh) g.userData.rodMesh = m.userData.rodMesh;
  return g;
}
export function makeKnife() {
  const g = new THREE.Group();
  mesh(plateGeo("knifeBlade", [[-0.014, 0], [0.016, 0], [0.018, 0.12, 0, 0.2], [-0.012, 0.1, -0.014, 0]], 0.006, 0.0015), STUFF(5), g, 0, 0.11);
  mesh(tgeo("knifeBolster", () => new THREE.BoxGeometry(0.014, 0.012, 0.036)), STUFF(4), g, 0, 0.105);
  mesh(haftGeo(0.11, 0.015, 0.016, 7, 0), WOOD_DARK(), g);
  return g;
}
// a sickle: a short handle with an iron ferrule, and the blade curving out and round from the top of it, its inner
// edge bright where it is whetted
export function makeSickle() {
  const g = new THREE.Group();
  mesh(haftGeo(0.15, 0.017, 0.019, 7, -0.03), WOOD(), g);
  wrap(g, 0.115, 0.022, 0.021, STUFF(5));
  const arc = (r0, r1, a0, a1, n = 12) => { const o = [], ins = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; o.push([Math.cos(a) * r1, Math.sin(a) * r1]); ins.push([Math.cos(a) * (r0 + (r1 - r0) * 0.15 * (i / n)), Math.sin(a) * r0]); } return [...o, ...ins.reverse()]; };
  mesh(plateGeo("sickleBlade", arc(0.115, 0.145, -0.25, Math.PI * 1.05), 0.006, 0.0015), STUFF(5), g, 0, 0.14, -0.13);
  mesh(plateGeo("sickleEdge", arc(0.11, 0.122, -0.15, Math.PI * 0.98), 0.008, 0), EDGE(5), g, 0, 0.14, -0.13);
  return g;
}
// a saw: a tapered blade with its teeth along the edge, and a handle with a grip cut through it
export function makeSaw() {
  { const r = realTool("saw"); if (r) return r; }
  const g = new THREE.Group(), teeth = [];
  for (let i = 0; i <= 24; i++) teeth.push([-0.055 - (i % 2 ? 0.012 : 0), 0.06 + 0.6 * i / 24]);
  mesh(plateGeo("sawBlade", [[0.05, 0.06], [0.03, 0.68], ...teeth.reverse().map(([z, y]) => [z * (1 - 0.35 * (y - 0.06) / 0.62), y])], 0.003, 0), STUFF(5), g, 0, 0, 0.005);
  mesh(tgeo("sawHandle", () => {
    const sh = new THREE.Shape(); sh.moveTo(-0.05, -0.06); sh.lineTo(0.07, -0.06); sh.quadraticCurveTo(0.09, 0.04, 0.06, 0.1); sh.lineTo(-0.065, 0.1); sh.quadraticCurveTo(-0.08, 0.02, -0.05, -0.06);
    const h = new THREE.Path(); h.moveTo(-0.025, -0.03); h.lineTo(0.035, -0.03); h.quadraticCurveTo(0.045, 0.03, 0.03, 0.06); h.lineTo(-0.025, 0.06); h.lineTo(-0.025, -0.03); sh.holes.push(h);
    const e = new THREE.ExtrudeGeometry(sh, { depth: 0.026, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.003, bevelSegments: 1, curveSegments: 4 }); e.translate(0, 0, -0.013); e.rotateY(-Math.PI / 2); e.computeVertexNormals(); return e;
  }), WOOD(), g, 0, 0.02, 0);
  return g;
}
// a hammer by its making: a wooden mallet, a stone lashed to a haft, or a forged head with a face and a peen
export function makeHammer(tier = (G_TOOLS() || {}).hammer || 5) {
  if (tier >= 3) { const r = realTool("hammer"); if (r) return r; }
  const g = new THREE.Group();
  mesh(haftGeo(0.38, 0.016, 0.014, 7, -0.05), WOOD(), g);
  if (tier <= 1) mesh(tgeo("mallet", () => { const c = new THREE.CylinderGeometry(0.045, 0.045, 0.15, 8); c.rotateX(Math.PI / 2); return c; }), WOOD_DARK(), g, 0, 0.3);
  else if (tier === 2) { mesh(tgeo("stoneHammer", () => { const d = new THREE.DodecahedronGeometry(0.05, 0); d.scale(0.9, 0.8, 1.5); return d; }), STUFF(2), g, 0, 0.3); wrap(g, 0.3, 0.06, 0.02, LEATHER()); }
  else {
    mesh(tgeo("hammerHead", () => { const c = new THREE.CylinderGeometry(0.023, 0.026, 0.13, 8); c.rotateX(Math.PI / 2); return c; }), STUFF(tier), g, 0, 0.3, 0.015);
    mesh(tgeo("hammerFace", () => { const c = new THREE.CylinderGeometry(0.029, 0.026, 0.022, 8); c.rotateX(Math.PI / 2); return c; }), EDGE(tier), g, 0, 0.3, 0.09);
    mesh(tgeo("hammerPeen", () => new THREE.BoxGeometry(0.03, 0.012, 0.05)), STUFF(tier), g, 0, 0.3, -0.07);
  }
  return g;
}
// kitchen tools, gripped at the origin, pointing +Y: a wooden ladle, and a flat wooden spatula for turning
export function makeLadle() {
  { const r = realTool("spoon"); if (r) return r; }
  const g = new THREE.Group(), wood = mat(0x9a7448, { surface: "wood" });
  const h = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.011, 0.36, 6), wood); h.position.y = 0.16; g.add(h);
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), wood); b.position.y = 0.34; b.rotation.x = Math.PI / 2; g.add(b);
  return g;
}
export function makeSpatula() {
  const g = new THREE.Group(), wood = mat(0x9a7448, { surface: "wood" });
  const h = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.011, 0.26, 6), wood); h.position.y = 0.11; g.add(h);
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.11, 0.07), wood); b.position.y = 0.29; g.add(b);
  return g;
}
// a spade, gripped at the origin, pointing +Y: a long haft with a T at the end, an iron socket, and the blade: square at
// the shoulders where the foot goes, rounded to the cutting edge
export function makeSpade(tier = (G_TOOLS() || {}).spade || 2) {
  const t = tier >= 3 ? tier : 0;
  if (t === 0 || t === 5) { const r = realTool("spade"); if (r) return r; }
  const g = new THREE.Group();
  mesh(haftGeo(0.86, 0.019, 0.017, 7, -0.12), WOOD(), g);
  mesh(tgeo("spadeT", () => { const c = new THREE.CylinderGeometry(0.016, 0.016, 0.13, 6); c.rotateX(Math.PI / 2); return c; }), WOOD(), g, 0, -0.12);
  mesh(tgeo("spadeSocket", () => new THREE.CylinderGeometry(0.02, 0.028, 0.1, 7)), STUFF(t), g, 0, 0.76);
  mesh(plateGeo("spadeBlade", [[-0.09, 0], [0.09, 0], [0.092, 0.14], [0.085, 0.22, 0, 0.25], [-0.085, 0.22, -0.092, 0.14], [-0.09, 0]], 0.01, 0.002), STUFF(t), g, 0, 0.8);
  mesh(plateGeo("spadeEdge", [[-0.06, 0.215], [0, 0.248, 0.06, 0.215], [0, 0.236, -0.06, 0.215]], 0.012, 0), EDGE(t), g, 0, 0.8);
  for (const sd of [-1, 1]) mesh(tgeo("spadeTread", () => new THREE.BoxGeometry(0.03, 0.012, 0.07)), STUFF(t), g, 0, 0.806, sd * 0.055);
  return g;
}
// something to eat, held at the origin: a heel of bread, a joint of meat, a few berries in the palm
export function makeFood(kind) {
  const g = new THREE.Group();
  if (kind === "canteen") {
    // the costrel: a little keg on its side, bound with iron, a stopper in its top
    const keg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.07, 12).rotateZ(Math.PI / 2), mat(0x8a6038, { surface: "wood" })); keg.position.y = 0.05; g.add(keg);
    for (const dx of [-0.022, 0.022]) { const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.004, 4, 14), mat(0x3a3c40, { metalness: 0.6 })); hoop.rotation.y = Math.PI / 2; hoop.position.set(dx, 0.05, 0); g.add(hoop); }
    const stop = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.02, 6), mat(0xc8a878)); stop.position.y = 0.11; g.add(stop);
    return g;
  }
  if (kind === "dish") {
    // a wooden bowl with something hot in it (the bowl a real one, turned and worn: Poly Haven's)
    const rb = modelCopy("prop_bowl");
    if (rb) { g.add(rb.scene); const stew = new THREE.Mesh(new THREE.CircleGeometry(0.068, 16), mat(0x6a3a22, { surface: "none", roughness: 0.35 })); stew.rotation.x = -Math.PI / 2; stew.position.y = 0.036; g.add(stew); return g; }
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.045, 0.045, 10), mat(0x8a6440, { surface: "wood" })); bowl.position.y = 0.02; g.add(bowl);
    const stew = new THREE.Mesh(new THREE.CircleGeometry(0.062, 10), mat(0x6a3a22, { surface: "none", roughness: 0.35 })); stew.rotation.x = -Math.PI / 2; stew.position.y = 0.04; g.add(stew);
    return g;
  }
  if (kind === "mushrooms") {
    for (const [x, z, s] of [[0, 0, 1], [0.05, 0.03, 0.7]]) {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.014 * s, 0.018 * s, 0.05 * s, 6), mat(0xe8dec4, { surface: "none" })); st.position.set(x, 0.025 * s, z); g.add(st);
      const cp = new THREE.Mesh(new THREE.SphereGeometry(0.035 * s, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x8a5634, { surface: "none" })); cp.position.set(x, 0.045 * s, z); g.add(cp);
    }
    return g;
  }
  if (kind === "fish") {
    // a perch: olive-backed, barred, a pale belly and an orange tail
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), mat(0x6a7a3e, { surface: "none", roughness: 0.4 })); b.scale.set(2.2, 0.9, 0.55); b.position.y = 0.04; g.add(b);
    const t = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.05, 4), mat(0xc8642e, { surface: "none" })); t.rotation.z = -Math.PI / 2; t.position.set(-0.13, 0.04, 0); t.scale.set(1, 1, 0.3); g.add(t);
    return g;
  }
  if (kind === "meat" || kind === "venison" || kind === "hare" || kind === "boar") {
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.05, 0), mat(kind === "boar" ? 0xb06a5a : kind === "hare" ? 0xa04a3a : 0x8a3a2a, { surface: "none" })); m.scale.set(1.3, 0.8, 1); m.position.y = 0.05; g.add(m);
    const fat = new THREE.Mesh(new THREE.DodecahedronGeometry(0.03, 0), mat(0xe8d0b0, { surface: "none" })); fat.position.set(0.03, 0.07, 0.02); g.add(fat);
    const bone = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.011, 0.09, 5), mat(0xe8e0cc, { surface: "none" })); bone.position.set(-0.05, 0.02, 0); bone.rotation.z = 1.2; g.add(bone);
  } else if (kind === "blackberries") {
    for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.013, 0), mat(0x2a1430, { surface: "none", roughness: 0.4 })); b.position.set(Math.sin(i * 2.1) * 0.02, 0.03 + (i % 2) * 0.012, Math.cos(i * 2.1) * 0.02); g.add(b); }
  } else if (modelCopy("food_bread")) {
    // a country loaf, its crust as photographed (ambientCG's, CC0)
    g.add(modelCopy("food_bread").scene);
  } else {
    const loaf = new THREE.Mesh(new THREE.SphereGeometry(0.055, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.6), mat(0xb07a3a, { surface: "none" })); loaf.scale.set(1.2, 0.8, 0.9); loaf.position.y = 0.02; g.add(loaf);
    const crumb = new THREE.Mesh(new THREE.CircleGeometry(0.05, 7), mat(0xe8d8b0, { surface: "none" })); crumb.rotation.y = Math.PI / 2; crumb.position.set(0.066, 0.035, 0); crumb.scale.set(0.9, 0.7, 1); g.add(crumb);
  }
  return g;
}
// a sheaf of rye, bound round the middle, the ears at the top (carried in the arms, from the field to the stores)
export function makeSheaf() {
  const g = new THREE.Group(), straw = mat(0xc9a85a, { surface: "none" }), ear = mat(0xa8823e, { surface: "none" });
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, r = 0.012 + (i % 3) * 0.012, x = Math.sin(a) * r, z = Math.cos(a) * r;
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.5, 4), straw); s.position.set(x, 0.25, z); s.rotation.set(z * 2, 0, -x * 2); g.add(s);
    const e = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.05, 2, 4), ear); e.position.set(x * 1.8, 0.53, z * 1.8); e.rotation.set(z * 4, 0, -x * 4); g.add(e);
  }
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.008, 4, 10), mat(0x8a6a34, { surface: "none" })); band.rotation.x = Math.PI / 2; band.position.y = 0.24; g.add(band);
  g.rotation.z = 0.5;
  return g;
}
// a sack of grain, tied at the neck
export function makeSack() {
  const g = new THREE.Group(), cloth = mat(0xb39a72, { surface: "none", roughness: 1 });
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), cloth); b.scale.set(1, 1.15, 0.85); b.position.y = 0.13; g.add(b);
  const n = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.07, 6), cloth); n.position.y = 0.29; g.add(n);
  const t = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.007, 4, 8), mat(0x6a5030, { surface: "none" })); t.rotation.x = Math.PI / 2; t.position.y = 0.28; g.add(t);
  return g;
}
// a pickaxe by its making: a wooden point (fire-hardened), two wedges of stone lashed either side, or a forged crescent
const PICK_SHAPE = [[-0.27, -0.075], [-0.13, 0.045, 0, 0.05], [0.13, 0.045, 0.27, -0.075], [0.12, -0.005, 0, -0.012], [-0.12, -0.005, -0.27, -0.075]];
export function makePick(tier = 1) {
  // (the real one for every pick: the built wooden and stone ones were crude beside it)
  { const r = realTool("pick"); if (r) return r; }
  const g = new THREE.Group();
  mesh(haftGeo(0.78, 0.023, 0.019, 7, -0.08), WOOD(), g);
  wrap(g, 0.04, 0.16, 0.026, LEATHER());
  if (tier <= 1) {
    mesh(plateGeo("pickWood", [[-0.22, -0.06], [-0.1, 0.04, 0, 0.055], [0.1, 0.04, 0.22, -0.06], [0.1, 0.0, 0, -0.005], [-0.1, 0.0, -0.22, -0.06]], 0.05, 0.006), WOOD_DARK(), g, 0, 0.655);
    wrap(g, 0.66, 0.07, 0.03);
  } else if (tier === 2) {
    for (const sd of [-1, 1]) mesh(tgeo("pickStone", () => { const c = new THREE.ConeGeometry(0.05, 0.22, 5); c.rotateX(Math.PI / 2); c.scale(0.9, 0.8, 1); return c; }), STUFF(2), g, 0, 0.66, sd * 0.13, sd < 0 ? Math.PI : 0, 0, 0);
    wrap(g, 0.66, 0.08, 0.032); mesh(tgeo("pickCross", () => new THREE.BoxGeometry(0.03, 0.03, 0.06)), CORD(), g, 0, 0.66);
  } else {
    mesh(tgeo("pickEye", () => new THREE.BoxGeometry(0.055, 0.075, 0.07)), STUFF(tier), g, 0, 0.66);
    mesh(plateGeo("pickHead", PICK_SHAPE, 0.032, 0.006), STUFF(tier), g, 0, 0.655);
    for (const sd of [-1, 1]) mesh(tgeo("pickTip", () => { const c = new THREE.ConeGeometry(0.01, 0.04, 4); c.rotateX(Math.PI / 2); return c; }), EDGE(tier), g, 0, 0.585, sd * 0.262, sd < 0 ? Math.PI - 0.5 : 0.5, 0, 0);
  }
  return g;
}
// what is in your own hands: your own sword and axe by their making, the rest as anyone's
export function makeOwnArm(kind, smithSword = false) {
  const t = G_TOOLS();
  // (a wooden sword of your own gives way to the smith's steel one, as on the hotbar)
  if (kind === "sword" && t && t.sword > 0 && (!smithSword || t.sword >= 3)) return makeSword(t.sword);
  if ((kind || "axe") === "axe" && t && t.axe >= 3) return makeAxe(t.axe);
  return makeArm(kind);
}
// ---- firearms, as the gunsmiths of Suhl and Liège made them in the 1680s ----
// A side view of the stock drawn as a line round its edge — (along the barrel, up from it) pairs — and given its
// thickness, rounded at the edges; laid so the barrel runs up +Y and the top of the gun faces +Z.
function stockFrom(P, thick, m) {
  const sh = new THREE.Shape(); sh.moveTo(P[0][0], P[0][1]); for (const [a, b] of P.slice(1)) sh.lineTo(a, b);
  const bev = Math.min(0.008, thick * 0.3);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: thick - bev * 2, bevelEnabled: true, bevelThickness: bev, bevelSize: bev * 0.8, bevelSegments: 2, curveSegments: 4 });
  geo.translate(0, 0, -(thick - bev * 2) / 2);
  geo.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)));
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, m);
}
// a part along the barrel (from y0 to y1, its axis at z), round or eight-sided
function along(r0, r1, y0, y1, z, m, sides = 12) { const c = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, y1 - y0, sides), m); c.position.set(0, (y0 + y1) / 2, z); if (sides === 8) c.rotation.y = Math.PI / 8; return c; }
// a flintlock on the right of the stock (x = side): the lock plate, the cock with its flint held in its jaws, the
// steel (frizzen) standing over the pan, and its spring; k sizes it (1 a musket's, smaller a pistol's)
function flintlock(g, side, y, z, k, iron, steel) {
  const add = (m, x, yy, zz, rx = 0) => { m.position.set(x, yy, zz); m.rotation.x = rx; g.add(m); return m; };
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.15 * k, 0.03 * k), iron); add(plate, side, y + 0.06 * k, z);
  plate.scale.set(1, 1, 1);
  // (the plate's ends pointed, as they were)
  for (const e of [-1, 1]) { const tip = new THREE.Mesh(new THREE.CylinderGeometry(0, 0.015 * k, 0.03 * k, 4), iron); tip.scale.z = 0.25; tip.rotation.z = e > 0 ? 0 : Math.PI; add(tip, side, y + 0.06 * k + e * 0.09 * k, z); tip.rotation.y = Math.PI / 4; }
  // the cock: a swan neck rising from its tumbler, the jaws at the top gripping the flint, the screw through them
  const cg = new THREE.Group(); cg.position.set(side + 0.006, y + 0.015 * k, z + 0.004); g.add(cg);
  const neck = new THREE.Mesh(new THREE.TorusGeometry(0.018 * k, 0.0045 * k, 5, 10, Math.PI * 0.9), steel); neck.rotation.y = Math.PI / 2; neck.position.set(0, 0.014 * k, 0.014 * k); cg.add(neck);
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.008 * k, 0.012 * k, 0.018 * k), steel); jaw.position.set(0, 0.032 * k, 0.03 * k); cg.add(jaw);
  const flint = new THREE.Mesh(new THREE.BoxGeometry(0.009 * k, 0.014 * k, 0.005 * k), new THREE.MeshStandardMaterial({ color: 0x5a5650, roughness: 0.6 })); flint.position.set(0, 0.044 * k, 0.03 * k); cg.add(flint);
  const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.0025 * k, 0.0025 * k, 0.022 * k, 6), steel); screw.position.set(0, 0.034 * k, 0.04 * k); cg.add(screw);
  cg.rotation.x = -0.15;
  // the steel over the pan, and the pan
  const friz = new THREE.Mesh(new THREE.BoxGeometry(0.008 * k, 0.006 * k, 0.03 * k), steel); add(friz, side + 0.002, y + 0.07 * k, z + 0.03 * k, -0.25);
  const pan = new THREE.Mesh(new THREE.BoxGeometry(0.012 * k, 0.018 * k, 0.006 * k), iron); add(pan, side + 0.001, y + 0.068 * k, z + 0.014 * k);
  const spring = new THREE.Mesh(new THREE.BoxGeometry(0.004 * k, 0.04 * k, 0.005 * k), steel); add(spring, side + 0.003, y + 0.105 * k, z + 0.002 * k, 0.15);
  return cg;
}
const GUNM = () => ({ wood: mat(0x4e2f19, { surface: "wood" }), iron: mat(0x2c2e33, { metalness: 0.75, roughness: 0.42 }), steel: mat(0x6e737a, { metalness: 0.85, roughness: 0.3 }), brass: mat(0xb48c3c, { metalness: 0.7, roughness: 0.32 }) });
// a musket: a flintlock of the Dutch pattern — a walnut stock with a dropped butt and a slim wrist, the lock on its
// right, brass at the butt, the trigger guard and the ramrod pipes, a long iron barrel octagonal at the breech and
// round to the muzzle, a blade sight at the end. Held at the wrist of the stock, pointing +Y along the barrel.
// (the model made in Blender — tools/blender/arms.py — once it has loaded; the one built here till then)
// (a held thing made of many pieces — a musket is seven: stock, horn, soot, brass, iron, steel, rod — drawn as few: the
//  pieces of one finish made one shape, their colours already in their vertices, once for every copy; a battle's
//  hundred muskets were seven hundred draws and their shadows. The ramrod stays a piece of its own: it's drawn out to load)
const MERGED = {};
function mergedModel(key) {
  if (MERGED[key] !== undefined) return MERGED[key];
  const src = MODELS[key]; if (!src) return null;
  return MERGED[key] = mergeMeshes(src.scene, key);
}
// (any still thing of plain-coloured pieces made into a piece or two by finish, metal and not; null if it can't be)
// (flat: a painted thing too, each piece's paint worked into its colour as the paint's own average — the far copy of a
//  musket, see fromModel — its finish plain, no grain or maps)
function mergeMeshes(root, key, { flat = false } = {}) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), buckets = new Map(), keep = [], metals = new Set();
  let ok = true;
  root.traverse(o => {
    if (!o.isMesh) return;
    const m = o.material, g = o.geometry;
    if (Array.isArray(m) || o.isSkinnedMesh || (m.map && !flat) || !g.attributes.position || !g.attributes.normal) { ok = false; return; }
    if (!flat && /_rod(\.\d+)?$/.test(m.name || "")) { keep.push(o); return; }
    const k = (m.metalness || 0) > 0.2 ? "metal" : "plain";
    // (flat, far off: one piece, the metal's vertices marked to shine — see METAL_HOOK)
    (buckets.get(flat ? "far" : k) || buckets.set(flat ? "far" : k, []).get(flat ? "far" : k)).push(o); if (k === "metal") metals.add(o);
  });
  if (!ok || buckets.size === 0) return null;
  const out = new THREE.Group(); out.name = root.name;
  const c = new THREE.Color();
  for (const [k, list] of buckets) {
    const geos = list.map(o => {
      const g = o.geometry.clone();
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
      // (the piece's own colour, if it has one, worked into its vertices)
      const n = g.attributes.position.count, col = new Float32Array(n * 3), C = g.attributes.color, vc = o.material.vertexColors && C;
      let mc = o.material.color || c.set(0xffffff); if (flat && o.material.map) { const a = avgTex(o.material.map); if (a) mc = mc.clone().multiply(a); }
      for (let i = 0; i < n; i++) { col[i * 3] = (vc ? C.getX(i) : 1) * mc.r; col[i * 3 + 1] = (vc ? C.getY(i) : 1) * mc.g; col[i * 3 + 2] = (vc ? C.getZ(i) : 1) * mc.b; }
      for (const a of Object.keys(g.attributes)) if (!["position", "normal"].includes(a)) g.deleteAttribute(a);
      g.setAttribute("color", new THREE.BufferAttribute(col, 3));
      return g;
    });
    let nv = 0, ni = 0; for (const g of geos) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), Cc = new Float32Array(nv * 3), I = new Uint32Array(ni), Mt = flat ? new Float32Array(nv) : null; let at = 0, ii = 0;
    for (const [gi, g] of geos.entries()) {
      const n = g.attributes.position.count;
      if (Mt) { const o = list[gi], am = o.geometry.attributes.aMetal; if (metals.has(o)) Mt.fill(1, at, at + n); else if (am) for (let k = 0; k < n; k++) Mt[at + k] = am.getX(k); }
      // (read a value at a time: a model's attributes may be interleaved, or packed small)
      for (const [A, out] of [[g.attributes.position, P], [g.attributes.normal, N], [g.attributes.color, Cc]]) for (let k = 0; k < n; k++) { out[(at + k) * 3] = A.getX(k); out[(at + k) * 3 + 1] = A.getY(k); out[(at + k) * 3 + 2] = A.getZ(k); }
      if (g.index) for (let k = 0; k < g.index.count; k++) I[ii++] = g.index.getX(k) + at; else for (let k = 0; k < n; k++) I[ii++] = k + at;
      at += n; g.dispose();
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(P, 3)); geo.setAttribute("normal", new THREE.BufferAttribute(N, 3)); geo.setAttribute("color", new THREE.BufferAttribute(Cc, 3)); geo.setIndex(new THREE.BufferAttribute(I, 1));
    geo.computeBoundingSphere(); geo._shared = true;
    const m0 = list.find(o => !metals.has(o))?.material || list[0].material, mat = flat ? new THREE.MeshStandardMaterial({ roughness: m0.roughness ?? 0.8, metalness: (m0.metalness || 0) > 0.2 ? 0 : m0.metalness ?? 0 }) : m0.clone(); mat.color = new THREE.Color(0xffffff); mat.vertexColors = true; mat.name = `${key}_${k}`;
    if (Mt) { if (Mt.some(v => v)) { geo.setAttribute("aMetal", new THREE.BufferAttribute(Mt, 1)); addHook(mat, METAL_HOOK, "aMetal"); } }
    // (and its grain and finish, which a copy of a material doesn't carry)
    if (!flat) { mat.onBeforeCompile = m0.onBeforeCompile; if (m0.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey) mat.customProgramCacheKey = m0.customProgramCacheKey; }
    const mesh = new THREE.Mesh(geo, mat); mesh.name = `${key}_${k}`; mesh.castShadow = true; mesh.receiveShadow = true; out.add(mesh);
  }
  for (const o of keep) { const r = o.clone(); r.position.set(0, 0, 0); r.quaternion.identity(); r.scale.set(1, 1, 1); r.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)); r.castShadow = true; r.receiveShadow = true; out.add(r); }
  return out;
}
// a painted texture's average colour, from a few pixels of it (linear, as three works in)
const AVG = new WeakMap();
function avgTex(t) {
  if (!t || !t.image) return null; if (AVG.has(t)) return AVG.get(t);
  let c = null;
  try { const cv = document.createElement("canvas"); cv.width = cv.height = 4; const x = cv.getContext("2d"); x.drawImage(t.image, 0, 0, 4, 4); const d = x.getImageData(0, 0, 4, 4).data;
    let r = 0, g = 0, b = 0; for (let i = 0; i < 64; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; } c = new THREE.Color().setRGB(r / 4080, g / 4080, b / 4080, THREE.SRGBColorSpace); } catch (e) { c = null; }
  AVG.set(t, c); return c;
}
// ---- a gun far off: the painted model of seven pieces, past twenty yards, swapped for a plain copy of it in one or two
// (a musket at that distance is a dark stick: its seven draws each, the length of a battle line, were near four hundred)
const FARS = {}, LOD_GUNS = new Set(), _lp = new THREE.Vector3();
export function lodGuns(c, scene) {
  for (const g of LOD_GUNS) {
    let r = g; while (r.parent) r = r.parent;
    // (one gone from the scene once it's been in it — dropped, or its world gone — let go, with its own model back on; one
    //  not yet put in it, or held in another scene, left as it is)
    const L = g.userData.lod, b = g.userData.bayonet;
    if (r !== scene) { if (L.seen) { LOD_GUNS.delete(g); L.near.visible = true; L.far.visible = false; if (L.farB) L.farB.visible = false; if (b) b.visible = true; } continue; }
    L.seen = true;
    const e = g.matrixWorld.elements, far = (e[12] - c.x) ** 2 + (e[13] - c.y) ** 2 + (e[14] - c.z) ** 2 > 400;
    // (a bayonet fixed: far off, the musket's far copy with the bayonet worked into it, not two pieces more on the muzzle)
    const F = b ? (L.farB ??= farBayonet(g, L.far, b)) || L.far : L.far, F0 = F === L.far ? L.farB : L.far;
    if (F0 && F0.visible) F0.visible = false;
    if (F.visible !== far) F.visible = far;
    if (L.near.visible === far) L.near.visible = !far;
    if (b && b.visible === (far && F !== L.far)) b.visible = !(far && F !== L.far);
  }
}
const FAR_B = {};
function farBayonet(g, far, b) {
  const key = b.name || "b";
  let M = FAR_B[key];
  if (M === undefined) {
    const t = new THREE.Group(), fc = far.clone(), bc = b.clone(); fc.visible = bc.visible = true; bc.traverse(o => { o.visible = true; });
    t.add(fc, bc); M = FAR_B[key] = mergeMeshes(t, "musket_farB", { flat: true });
  }
  if (!M) return null;
  const c = M.clone(); c.visible = false; c.traverse(o => { if (o.isMesh) o.castShadow = false; }); g.add(c); return c;
}
function fromModel(key, muzzle, grips) {
  const M = mergedModel(key), m = M ? { scene: M.clone() } : modelCopy(key); if (!m) return null;
  const g = new THREE.Group(); g.add(m.scene);
  if (!M && MODELS[key]) { const F = FARS[key] !== undefined ? FARS[key] : (FARS[key] = mergeMeshes(MODELS[key].scene, `${key}_far`, { flat: true }));
    if (F) { const fc = F.clone(); fc.visible = false; fc.traverse(o => { if (o.isMesh) o.castShadow = false; }); g.add(fc); g.userData.lod = { near: m.scene, far: fc }; LOD_GUNS.add(g); } }
  // (the ramrod lying in its pipes: a piece of its own, hidden while it's drawn)
  m.scene.traverse(o => { if (o.isMesh && o.material && /_rod(\.\d+)?$/.test(o.material.name || "")) g.userData.rodMesh = o; });
  g.userData.muzzle = new THREE.Object3D(); g.userData.muzzle.position.set(...muzzle); g.add(g.userData.muzzle);
  g.userData.grips = grips.map(p => new THREE.Vector3(...p));
  return g;
}
export function makeMusket() {
  const fm = fromModel("musket", [0, 1.13, 0.032], [[0, -0.07, -0.02], [0, 0.3, -0.016]]); if (fm) return fm;
  const g = new THREE.Group(), M = GUNM();
  // the stock, in side view: the butt (dropped, its toe down), the narrow wrist, the lock's flat, and the long fore-end
  g.add(stockFrom([[-0.42, 0.006], [-0.42, -0.128], [-0.33, -0.112], [-0.2, -0.082], [-0.1, -0.052], [-0.03, -0.046], [0.05, -0.04], [0.2, -0.03], [0.6, -0.022], [0.94, -0.016], [0.95, 0.012], [0.6, 0.014], [0.2, 0.017], [0.04, 0.02], [-0.04, 0.012], [-0.12, 0.004], [-0.3, 0.006]], 0.042, M.wood));
  // the comb, a little raised where the cheek lies
  { const comb = stockFrom([[-0.4, 0.004], [-0.4, 0.016], [-0.18, 0.012], [-0.14, 0.004]], 0.03, M.wood); g.add(comb); }
  // the barrel: eight-sided at the breech, round on to the muzzle, a ring there, a blade sight; the tang along the wrist
  g.add(along(0.0165, 0.0165, 0.03, 0.3, 0.03, M.iron, 8));
  g.add(along(0.015, 0.0125, 0.3, 1.12, 0.03, M.iron, 14));
  g.add(along(0.0145, 0.0145, 1.1, 1.125, 0.03, M.iron, 14));
  { const sight = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.012, 0.008), M.brass); sight.position.set(0, 1.1, 0.047); g.add(sight); }
  { const tang = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.09, 0.004), M.iron); tang.position.set(0, -0.03, 0.017); tang.rotation.x = 0.08; g.add(tang); }
  // the ramrod under the barrel, its brass-tipped end at the muzzle, and the pipes that hold it
  g.add(along(0.0045, 0.0045, 0.12, 1.1, 0.002, mat(0x6a4a2a, { surface: "wood" }), 6));
  g.add(along(0.0055, 0.0055, 1.09, 1.105, 0.002, M.brass, 8));
  for (const y of [0.42, 0.7, 0.98]) { const pipe = along(0.0075, 0.0075, y, y + 0.03, 0.002, M.brass, 8); g.add(pipe); }
  // the barrel bands (brass) round barrel and fore-end together
  for (const y of [0.55, 0.85]) { const b = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.0035, 5, 14), M.brass); b.rotation.x = Math.PI / 2; b.position.set(0, y, 0.008); b.scale.set(0.85, 1, 1.35); g.add(b); }
  // the lock, on the right
  flintlock(g, 0.023, -0.005, 0.004, 1, M.iron, M.steel);
  // and the side plate opposite it, brass
  { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.13, 0.016), M.brass); sp.position.set(-0.022, 0.05, -0.004); g.add(sp); }
  // the trigger and its guard, the butt plate, the sling swivels
  { const tr = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.008, 0.026), M.steel); tr.position.set(0, 0.0, -0.058); tr.rotation.x = -0.35; g.add(tr); }
  { const gd = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.0035, 5, 14, Math.PI), M.brass); gd.rotation.y = Math.PI / 2; gd.rotation.z = Math.PI; gd.position.set(0, 0.0, -0.045); gd.scale.set(1, 1.6, 1); g.add(gd); }
  { const bp = stockFrom([[-0.428, 0.008], [-0.428, -0.13], [-0.418, -0.13], [-0.418, 0.008]], 0.046, M.brass); g.add(bp); }
  for (const y of [-0.24, 0.62]) { const sw = new THREE.Mesh(new THREE.TorusGeometry(0.009, 0.002, 4, 10), M.iron); sw.rotation.y = Math.PI / 2; sw.position.set(0, y, y < 0 ? -0.105 : -0.03); g.add(sw); }
  g.userData.muzzle = new THREE.Object3D(); g.userData.muzzle.position.set(0, 1.13, 0.03); g.add(g.userData.muzzle);
  // where two hands hold it: the right round the wrist, the left under the fore-end
  g.userData.grips = [new THREE.Vector3(0, -0.07, -0.02), new THREE.Vector3(0, 0.3, -0.014)];
  return g;
}
// the musket in your own hands: the model's pieces as they are, not made one, so the lock can work — the cock (its neck,
// its jaws, their screw, and the flint they grip) lifted out of the steel to swing on its tumbler, and the steel over the
// pan to fly open on its pivot when the flint strikes it — and sights on it to aim by, a notch at the breech and a blade
// at the muzzle, their tops level along the barrel (SIGHT_Z, the line the eye looks down). null till the model is in.
export const SIGHT_Z = 0.058;
export function fpMusket({ sights = true } = {}) {
  const m = MODELS.musket && modelCopy("musket"); if (!m) return null;
  const g = new THREE.Group(); g.add(m.scene); m.scene.updateMatrixWorld(true);
  let steel = null, horn = null;
  m.scene.traverse(o => { if (!o.isMesh) return; const n = (o.material && o.material.name) || o.name || ""; if (/_steel/.test(n)) steel = o; else if (/_horn/.test(n)) horn = o; if (/_rod(\.\d+)?$/.test(n)) g.userData.rodMesh = o; });
  const PIV = new THREE.Vector3(0.027, 0.0, 0.015), FPIV = new THREE.Vector3(0.027, 0.066, 0.022);
  if (steel && steel.geometry.index) {
    // (its pieces told apart as the islands of faces that hang together; each one sorted by where it lies — the cock's
    //  are those standing up behind the pan, the steel's the one upright in front of it, the rest stay as they are)
    const geo = steel.geometry, P = geo.attributes.position, I = geo.index.array, n = P.count, par = new Int32Array(n).map((_, i) => i), rep = new Map();
    const f = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; }, u = (a, c) => { a = f(a); c = f(c); if (a !== c) par[a] = c; };
    for (let i = 0; i < n; i++) { const k = `${P.getX(i).toFixed(4)},${P.getY(i).toFixed(4)},${P.getZ(i).toFixed(4)}`; if (rep.has(k)) u(i, rep.get(k)); else rep.set(k, i); }
    for (let t = 0; t < I.length; t += 3) { u(I[t], I[t + 1]); u(I[t], I[t + 2]); }
    const bb = new Map(); for (let i = 0; i < n; i++) { const r = f(i), b = bb.get(r) || { y0: 9, y1: -9, z0: 9, z1: -9, x0: 9 }; b.y0 = Math.min(b.y0, P.getY(i)); b.y1 = Math.max(b.y1, P.getY(i)); b.z0 = Math.min(b.z0, P.getZ(i)); b.z1 = Math.max(b.z1, P.getZ(i)); b.x0 = Math.min(b.x0, P.getX(i)); bb.set(r, b); }
    const partOf = r => { const b = bb.get(r); if (b.x0 < 0.015) return 0; if (b.y1 < 0.04 && b.z1 > 0.05) return 1; if (b.y0 > 0.055 && b.y1 < 0.07 && b.z1 > 0.045) return 2; return 0; };
    const lists = [[], [], []];
    for (let t = 0; t < I.length; t += 3) lists[partOf(f(I[t]))].push(I[t], I[t + 1], I[t + 2]);
    if (lists[1].length && lists[2].length) {
      const piece = (list, piv) => { const gg = geo.clone(); gg.setIndex(list); gg.translate(-piv.x, -piv.y, -piv.z); const mm = new THREE.Mesh(gg, steel.material); const holder = new THREE.Group(); holder.position.copy(piv); holder.add(mm); return holder; };
      const rest = geo.clone(); rest.setIndex(lists[0]); steel.geometry = rest;
      const cock = piece(lists[1], PIV), friz = piece(lists[2], FPIV);
      // (the flint goes with the cock, in its jaws)
      if (horn) { horn.removeFromParent(); horn.geometry = horn.geometry.clone().translate(-PIV.x, -PIV.y, -PIV.z); cock.add(horn); }
      g.add(cock, friz); g.userData.lock = { cock, friz, pan: new THREE.Vector3(0.03, 0.052, 0.03) };
    }
  }
  // the sights: a notch of two little posts at the breech, a blade at the muzzle (a gunsmith's work, bought — without
  //  them, the bare barrel to look along, as an issue musket of 1683 had)
  if (sights) {
  const brass = (() => { let b = null; m.scene.traverse(o => { if (!b && o.isMesh && /_brass/.test((o.material && o.material.name) || "")) b = o.material; }); return b || new THREE.MeshStandardMaterial({ color: 0xb48c3c, metalness: 0.8, roughness: 0.35 }); })();
  const iron = (() => { let b = null; m.scene.traverse(o => { if (!b && o.isMesh && /_iron/.test((o.material && o.material.name) || "")) b = o.material; }); return b || brass; })();
  // (the rear: a low leaf of iron across the breech, its top a shallow curve, a V filed down into the middle of it; the
  //  front: a small brass blade standing on the barrel near the muzzle, its top rounded — the barleycorn the eye sets
  //  in the bottom of the V)
  {
    const S = new THREE.Shape(), w = 0.009, h = 0.0085, vw = 0.0028, vd = 0.0036;
    S.moveTo(-w, 0); S.lineTo(w, 0); S.lineTo(w, h * 0.55); S.quadraticCurveTo(w * 0.6, h, vw, h); S.lineTo(0, h - vd); S.lineTo(-vw, h); S.quadraticCurveTo(-w * 0.6, h, -w, h * 0.55); S.lineTo(-w, 0);
    const geo = new THREE.ExtrudeGeometry(S, { depth: 0.0025, bevelEnabled: true, bevelThickness: 0.0004, bevelSize: 0.0003, bevelSegments: 1, curveSegments: 6 });
    // (stood up across the barrel: its face to the eye, its foot on the barrel's top)
    // (its shoulders level with the line the eye looks down, the V below it — the blade's rounded tip stood up in the
    //  V, level with the shoulders, as the sight picture is taken)
    geo.rotateX(Math.PI / 2); geo.translate(0, 0.0012, SIGHT_Z - h * 0.97);
    const leaf = new THREE.Mesh(geo, iron); leaf.position.set(0, 0.115, 0); g.add(leaf);
    // (and its foot, a little dovetailed block on the barrel)
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.009, 0.004), iron); foot.position.set(0, 0.116, SIGHT_Z - h * 0.97 - 0.0015); g.add(foot);
  }
  {
    const S = new THREE.Shape(), bw = 0.0017, bh = 0.0085;
    S.moveTo(-bw * 1.6, 0); S.lineTo(bw * 1.6, 0); S.lineTo(bw, bh - bw); S.absarc(0, bh - bw, bw, 0, Math.PI, false); S.lineTo(-bw * 1.6, 0);
    const geo = new THREE.ExtrudeGeometry(S, { depth: 0.008, bevelEnabled: false, curveSegments: 8 });
    // (its length along the barrel, its rounded top just at the line of the V's bottom)
    geo.translate(0, 0, -0.004); geo.rotateX(Math.PI / 2); geo.rotateY(0); geo.translate(0, 0, SIGHT_Z - bh);
    // (polished brass catches the light whichever way it falls: a glint of its own, so the bead reads against the field)
    const bm = brass.clone(); bm.emissive = new THREE.Color(0x6a4a14); bm.emissiveIntensity = 0.9;
    const blade = new THREE.Mesh(geo, bm); blade.position.set(0, 1.096, 0); g.add(blade);
  }
  }
  g.userData.muzzle = new THREE.Object3D(); g.userData.muzzle.position.set(0, 1.13, 0.032); g.add(g.userData.muzzle);
  g.userData.grips = [new THREE.Vector3(0, -0.07, -0.02), new THREE.Vector3(0, 0.3, -0.016)];
  return g;
}
// a horseman's pistol: a flintlock with a walnut stock running nearly to the muzzle, the butt dropped steeply to a
// brass-capped pommel, a long barrel octagonal at the breech, a brass muzzle cap and the ramrod beneath. Built like
// the musket: the barrel up +Y, its top to +Z, held at the grip.
export function makePistol() {
  const fm = fromModel("pistol", [0, 0.336, 0.022], [[0, -0.08, -0.05]]); if (fm) return fm;
  const g = new THREE.Group(), M = GUNM();
  g.add(stockFrom([[0.3, 0.012], [0.04, 0.016], [-0.01, 0.01], [-0.05, -0.02], [-0.085, -0.06], [-0.11, -0.095], [-0.12, -0.112], [-0.095, -0.128], [-0.06, -0.11], [-0.03, -0.07], [0.0, -0.045], [0.04, -0.03], [0.3, -0.012]], 0.03, M.wood));
  g.add(along(0.0118, 0.0118, 0.02, 0.12, 0.022, M.iron, 8));
  g.add(along(0.011, 0.0095, 0.12, 0.33, 0.022, M.iron, 12));
  { const cap = along(0.0125, 0.0125, 0.29, 0.31, 0.012, M.brass, 10); g.add(cap); }
  g.add(along(0.0035, 0.0035, 0.06, 0.32, 0.0, mat(0x6a4a2a, { surface: "wood" }), 6));
  g.add(along(0.0045, 0.0045, 0.315, 0.327, 0.0, M.brass, 8));
  flintlock(g, 0.016, -0.012, 0.004, 0.72, M.iron, M.steel);
  // the pommel cap, brass, with its spurs up the sides of the grip
  { const pm = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 8), M.brass); pm.position.set(0, -0.112, -0.118); pm.scale.set(0.8, 0.9, 1.1); g.add(pm); }
  for (const sd of [-1, 1]) { const spur = new THREE.Mesh(new THREE.BoxGeometry(0.002, 0.05, 0.008), M.brass); spur.position.set(sd * 0.0155, -0.09, -0.095); spur.rotation.x = 0.85; g.add(spur); }
  { const tr = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.006, 0.02), M.steel); tr.position.set(0, -0.005, -0.045); tr.rotation.x = -0.4; g.add(tr); }
  { const gd = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0028, 5, 12, Math.PI), M.brass); gd.rotation.y = Math.PI / 2; gd.rotation.z = Math.PI; gd.position.set(0, -0.004, -0.032); gd.scale.set(1, 1.5, 1); g.add(gd); }
  { const sight = new THREE.Mesh(new THREE.BoxGeometry(0.0025, 0.008, 0.005), M.brass); sight.position.set(0, 0.315, 0.034); g.add(sight); }
  g.userData.muzzle = new THREE.Object3D(); g.userData.muzzle.position.set(0, 0.335, 0.022); g.add(g.userData.muzzle);
  g.userData.grips = [new THREE.Vector3(0, -0.06, -0.07)];
  return g;
}
// a crossbow of the time, as a German hunter would carry one: a walnut tiller, its butt dropped for the cheek and set
// with bone; a steel prod, swept back, lashed to the front with cord; a horn nut that holds the string; a long
// trigger lever under the stock; a stirrup; sights to look down; and a windlass on the side to span it. Built
// pointing away down -z. userData.span(k) bends the prod and draws the string back (0 loosed, 1 spanned at the nut).
export function makeCrossbow() {
  const g = new THREE.Group();
  const wood = mat(0x5a3820, { surface: "wood" }), dark = mat(0x3e2614, { surface: "wood" }), bone = mat(0xe6dcc4, { roughness: 0.55 });
  const steel = mat(0x8c9198, { metalness: 0.75, roughness: 0.32 }), blued = mat(0x3a3e46, { metalness: 0.7, roughness: 0.38 });
  const cord = mat(0x3a2c1e, { roughness: 0.95 }), horn = mat(0xd6c49a, { roughness: 0.5 }), str = mat(0x7a6c52, { roughness: 0.85 });
  const prodM = mat(0x4a4f58, { metalness: 0.78, roughness: 0.3 });
  const add = (m, x = 0, y = 0, z = 0) => { m.position.set(x, y, z); g.add(m); return m; };
  // the tiller: its side drawn (forward is -z), and given its thickness — a long slim fore-end, the grip where the hand
  //  closes under the lock, and the butt dropping away in a full curve to sit against the cheek; well rounded at every edge
  const sh = new THREE.Shape(), Vv = (x, y) => new THREE.Vector2(x, y);
  sh.moveTo(-0.272, 0.016); sh.lineTo(-0.12, 0.028); sh.lineTo(0.06, 0.031); sh.lineTo(0.465, 0.026);
  sh.quadraticCurveTo(0.478, 0.003, 0.465, -0.02);
  sh.splineThru([Vv(0.3, -0.026), Vv(0.13, -0.031), Vv(0.02, -0.036), Vv(-0.06, -0.045), Vv(-0.14, -0.062), Vv(-0.21, -0.078), Vv(-0.255, -0.084)]);
  sh.quadraticCurveTo(-0.285, -0.084, -0.286, -0.055); sh.splineThru([Vv(-0.284, -0.018), Vv(-0.272, 0.016)]);
  const tg = new THREE.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.007, bevelSegments: 4, curveSegments: 10 });
  tg.translate(0, 0, -0.015); tg.rotateY(Math.PI / 2);       // (the drawing's x becomes forward, -z)
  // (oiled walnut: smooth, its grain too fine to see at arm's length — the wood texture laid on this shape ran across it)
  add(new THREE.Mesh(tg, Object.assign(mat(0x5a3820, { roughness: 0.55 }), { name: "crossbow_wood" })));
  // bone let into the butt's sides: a leaf of it, its edge a line of dots; a band round the butt's heel; and dots
  //  down the fore-end
  const leaf = new THREE.Shape(); leaf.moveTo(-0.05, 0); leaf.quadraticCurveTo(0, 0.02, 0.05, 0); leaf.quadraticCurveTo(0, -0.02, -0.05, 0);
  const leafG = new THREE.ExtrudeGeometry(leaf, { depth: 0.0016, bevelEnabled: false, curveSegments: 10 });
  for (const sd of [-1, 1]) {
    const pl = new THREE.Mesh(leafG, bone); pl.rotation.set(0.24 * sd, sd * Math.PI / 2, 0); pl.rotation.order = "YXZ"; pl.position.set(sd * 0.0232, -0.036, 0.19); g.add(pl);
    for (let i = 0; i < 5; i++) add(new THREE.Mesh(new THREE.SphereGeometry(0.0032, 8, 5), bone), sd * 0.0225, -0.003, 0.02 - i * 0.075);
    // (the lock plates' rivets)
    for (const z of [-0.145, -0.095]) add(new THREE.Mesh(new THREE.SphereGeometry(0.0035, 6, 4), steel), sd * 0.0282, 0.006, z);
  }
  add(new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.003, 0.3), bone), 0, 0.0335, 0.02);
  // the groove the bolt lies in, darker, and its spring clip
  add(new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.003, 0.34), dark), 0, 0.0345, -0.27);
  const clip = add(new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.002, 0.06), steel), 0, 0.042, -0.15); clip.rotation.x = 0.12;
  // the lock: plates either side, and the horn nut that the string catches on
  for (const sd of [-1, 1]) add(new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.032, 0.07), steel), sd * 0.027, 0.006, -0.12);
  const nut = add(new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.034, 12).rotateZ(Math.PI / 2), horn), 0, 0.034, -0.12);
  // the long trigger lever under the stock, and its pivot
  const trig = new THREE.Group(); trig.position.set(0, -0.045, -0.1); g.add(trig);
  const lever = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.008, 0.2), steel); lever.position.set(0, -0.012, 0.1); lever.rotation.x = -0.12; trig.add(lever);
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.05, 8).rotateZ(Math.PI / 2), blued), 0, -0.04, -0.1);
  // sights: a notched leaf behind, a bead in front
  for (const sd of [-1, 1]) add(new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.022, 0.004), blued), sd * 0.005, 0.046, -0.03);
  add(new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.006, 0.004), blued), 0, 0.037, -0.03);
  add(new THREE.Mesh(new THREE.SphereGeometry(0.0045, 8, 6), steel), 0, 0.044, -0.445);
  // the steel prod: each half swept back from the root, flat-sectioned, with a nock at the tip
  const root = new THREE.Vector3(0, 0.022, -0.42), halves = [];
  for (const sd of [-1, 1]) {
    const h = new THREE.Group(); h.position.copy(root); g.add(h);
    // (flat and broad at the root, a steel spring tapering to its tips; blued, its edges worn bright)
    const pts = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(sd * 0.1, 0, 0.004), new THREE.Vector3(sd * 0.2, -0.001, 0.016), new THREE.Vector3(sd * 0.3, -0.002, 0.04)];
    h.add(new THREE.Mesh(stripGeo(pts, t => 0.019 - 0.009 * t, t => 0.0075 - 0.0028 * t, new THREE.Vector3(0, 1, 0)), prodM));
    // (the nock: a turned-back iron eye the string loops into, and a whipping of cord below it)
    const nock = new THREE.Mesh(new THREE.TorusGeometry(0.008, 0.0028, 6, 10), steel); nock.position.set(sd * 0.3, -0.002, 0.041); nock.rotation.y = Math.PI / 2; h.add(nock);
    const whip = new THREE.Mesh(new THREE.CylinderGeometry(0.0115, 0.0115, 0.026, 8).rotateZ(Math.PI / 2), cord); whip.position.set(sd * 0.272, -0.0018, 0.033); whip.rotation.y = -sd * 0.28; whip.scale.set(1, 1, 0.62); h.add(whip);
    halves.push({ h, sd });
  }
  // the bridle: cord bound round prod and stock where they meet, and the iron that keeps them
  for (const dx of [-0.026, 0.026]) { const w = add(new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.005, 5, 12), cord), dx, 0.012, -0.42); w.rotation.y = Math.PI / 2; }
  add(new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.012, 0.03), blued), 0, 0.036, -0.42);
  // the stirrup, for a foot when it's spanned by hand
  // (out in front of the prod, a D of iron for the foot, tipped a little down)
  const stir = add(new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.0045, 6, 16, Math.PI), blued), 0, 0.006, -0.47); stir.rotation.set(-Math.PI / 2 + 0.35, 0, 0);
  stir.scale.set(1, 1.35, 1);
  // (the stock's nose shod in iron where the prod is set into it)
  add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.052, 0.006), blued), 0, 0.002, -0.473);
  // the windlass on the right of the stock: its drum, and the crank that winds it
  const drum = add(new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.02, 14).rotateZ(Math.PI / 2), blued), 0.04, -0.01, -0.03);
  const crank = new THREE.Group(); crank.position.set(0.054, -0.01, -0.03); g.add(crank);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.075, 0.01), steel); arm.position.y = 0.035; crank.add(arm);
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.03, 8).rotateZ(Math.PI / 2), dark); knob.position.set(0.017, 0.07, 0); crank.add(knob);
  void drum; void nut;
  // the string: two lengths of cord from the nocks to where it's held
  const strand = () => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.0034, 0.0034, 1, 6).translate(0, 0.5, 0), str); g.add(m); return m; };
  const S1 = strand(), S2 = strand(), up = new THREE.Vector3(0, 1, 0), tmp = new THREE.Vector3();
  const lay = (m, a, b) => { tmp.subVectors(b, a); const L = tmp.length(); m.position.copy(a); m.quaternion.setFromUnitVectors(up, tmp.normalize()); m.scale.set(1, L, 1); };
  // a bolt in the groove: stout, a squared iron head, two vanes
  const bolt = new THREE.Group();
  bolt.add(new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0065, 0.3, 6).rotateX(Math.PI / 2), mat(0xa88458, { surface: "wood" })));
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.045, 4).rotateX(-Math.PI / 2), steel); head.position.z = -0.17; bolt.add(head);
  for (const sd of [-1, 1]) { const v = new THREE.Mesh(new THREE.BoxGeometry(0.0015, 0.016, 0.05), mat(0x7a2e22)); v.position.set(sd * 0.006, 0.006, 0.13); v.rotation.z = sd * 0.5; bolt.add(v); }
  bolt.position.set(0, 0.043, -0.26); g.add(bolt);
  g.userData = { bolt, crank, trig, span(k) {
    k = Math.max(0, Math.min(1, k));
    const bend = 0.05 + 0.2 * k, tips = [];
    for (const { h, sd } of halves) {
      h.rotation.y = sd > 0 ? -bend : bend;
      // (where the nock is, now)
      const x = sd * (0.3 * Math.cos(bend) - 0.04 * Math.sin(bend)), z = 0.3 * Math.sin(bend) + 0.04 * Math.cos(bend);
      tips.push(new THREE.Vector3(root.x + x, root.y - 0.002, root.z + z));
    }
    const mid = new THREE.Vector3(0, 0.034, tips[0].z + (-0.12 - tips[0].z) * k);
    lay(S1, tips[0], mid); lay(S2, tips[1], mid);
  } };
  g.userData.span(1);
  // where two hands hold it: the right round the wrist of the tiller at the trigger, the left under the fore-end
  g.userData.grips = [new THREE.Vector3(0.012, -0.06, 0.02), new THREE.Vector3(-0.006, -0.05, -0.2)];
  return g;
}
export const makeArm = kind => ({ bayonet: makeBayonetMusket, sword: makeSword, spear: makeSpear, battleaxe: makeBattleAxe, warclub: makeWarClub, club: makeClub, knife: makeKnife, musket: makeMusket, pistol: makePistol, dagger: makeDagger, pick: () => makePick((G_TOOLS() || {}).pick || 1) })[kind]?.() || makeAxe();
// (the pick's making is the player's, read from the game at the moment it is made)
let _toolsOf = () => null;
export const setToolSource = f => { _toolsOf = f; };
const G_TOOLS = () => _toolsOf();

export function makeScroll(read = false) {
  const g = new THREE.Group();
  // (held as a paper is: by its side, between the thumb and the fingers — the hand open, see setGrip — the fingers lying
  //  along it, the sheet running on past them. In the hand's frame its edge runs the way the fist's hole would, and the
  //  sheet out the way the fingers point)
  //  — read: held up by its side edge facing the one reading it, the fingers behind it and the thumb before; carried:
  //  hanging by its side edge along the fingers, which lie on it
  const p = new THREE.Mesh(read ? new THREE.BoxGeometry(0.28, 0.36, 0.004) : new THREE.BoxGeometry(0.004, 0.36, 0.28), mat(0xe8dcc0));
  p.position.set(read ? 0.12 : 0.006, -0.06, read ? 0.06 : 0.11); g.add(p);
  const seal = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.01, 10), mat(0x9a1b1b));
  if (read) { seal.rotation.x = Math.PI / 2; seal.position.set(0.12, -0.19, 0.055); } else { seal.rotation.z = Math.PI / 2; seal.position.set(0.012, -0.19, 0.17); }
  g.add(seal);
  g.userData.pinch = true;
  return g;
}
// (held as a guard holds it: grounded and upright at his side, its point to the sky — kept so whatever the hand that
//  holds it is doing, its blade turned the way he faces)
const _hq = new THREE.Quaternion(), _hf = new THREE.Vector3(), _hy = new THREE.Vector3(0, 1, 0);
let HALBERD = null;
export function makeHalberd() {
  const g = new THREE.Group(), s = new THREE.Group(); g.add(s);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.021, 2.14, 10), mat(0x5a4030)); shaft.position.y = 0.6; s.add(shaft);
  // (the head, forged in one: an axe's blade hollowed above and below its edge, a beak behind it, a long four-sided
  //  spike over them, and two straps nailed down the staff to hold it)
  if (!HALBERD) {
    const sh = new THREE.Shape(); sh.moveTo(0.012, 0.09); sh.quadraticCurveTo(0.09, 0.07, 0.19, 0.15); sh.quadraticCurveTo(0.235, 0.02, 0.175, -0.13); sh.quadraticCurveTo(0.09, -0.05, 0.012, -0.07);
    sh.lineTo(-0.012, -0.05); sh.quadraticCurveTo(-0.07, -0.03, -0.15, -0.085); sh.quadraticCurveTo(-0.1, 0.03, -0.012, 0.06); sh.closePath();
    const head = new THREE.ExtrudeGeometry(sh, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.006, bevelSegments: 1, curveSegments: 8 }); head.translate(0, 0, -0.003); head.rotateY(-Math.PI / 2);
    const spike = new THREE.CylinderGeometry(0.0015, 0.017, 0.42, 4); spike.translate(0, 0.29, 0); const sock = new THREE.CylinderGeometry(0.021, 0.025, 0.2, 10); sock.translate(0, 0, 0);
    const straps = [-1, 1].map(k => new THREE.BoxGeometry(0.005, 0.42, 0.018).translate(k * 0.021, -0.29, 0)), butt = new THREE.ConeGeometry(0.022, 0.09, 8).rotateX(Math.PI).translate(0, -2.03, 0);
    HALBERD = [head, spike, sock, ...straps, butt];
  }
  const steel = mat(0x8f949a, { metalness: 0.75, roughness: 0.38 }); for (const q of HALBERD) { const m = new THREE.Mesh(q, steel); m.position.y = 1.56; s.add(m); }
  shaft.onBeforeRender = () => {
    g.getWorldQuaternion(_hq);
    // (the way the holder faces: the hand's own forward, laid flat)
    _hf.set(0, 0, 1).applyQuaternion(_hq); _hf.y = 0; if (_hf.lengthSq() < 1e-6) _hf.set(0, 0, 1);
    const yaw = Math.atan2(_hf.x, _hf.z);
    s.quaternion.copy(_hq.invert()).multiply(new THREE.Quaternion().setFromAxisAngle(_hy, yaw));
    s.updateMatrixWorld(true);
  };
  return g;
}

// ---------------------------------------------------------------------------
//  trees
// ---------------------------------------------------------------------------
// Geometries shared by the instanced forest and by the single choppable trees.
// Their vertex colours are shading, not colour: light where the sun finds the
// tips, dark in the hollows and undersides, multiplied by each material's hue.

// one tier of spruce boughs: a cone whose skirt is ragged and droops at the tips
function spruceTierGeo(N = 16, underY = 0.3) {
  const r = rng(11);
  const pos = [], col = [], idx = [];
  const v = (x, y, z, c) => { pos.push(x, y, z); col.push(c, c, c); return pos.length / 3 - 1; };
  const apex = v(0, 1, 0, 1.15);
  const mid = [], rim = [];
  for (let i = 0; i < N; i++) {
    const a = i / N * TAU, tip = i % 2 === 0;
    const rm = 0.5 + r() * 0.06;
    mid.push(v(Math.cos(a) * rm, 0.5 + r() * 0.05, Math.sin(a) * rm, 0.95));
    const rr = tip ? 1.0 + r() * 0.08 : 0.74 + r() * 0.06;
    rim.push(v(Math.cos(a) * rr, tip ? -0.04 - r() * 0.05 : 0.1, Math.sin(a) * rr, tip ? 1.05 : 0.6));
  }
  const under = v(0, underY, 0, 0.35);
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    idx.push(apex, mid[j], mid[i]);
    idx.push(mid[i], mid[j], rim[j], mid[i], rim[j], rim[i]);
    idx.push(under, rim[i], rim[j]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
// a clump of leaves: a lumpy ball, dark underneath
function leafClumpGeo(detail = 2, lump = 0.22) {
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute("normal"); g.deleteAttribute("uv");
  g = mergeVertices(g);
  const p = g.attributes.position, c = new Float32Array(p.count * 3), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x * 5.1 + v.y * 2.3) * 0.5 + Math.sin(v.z * 4.7 - v.x * 3.1) * 0.35 + Math.sin(v.y * 7.9 + v.z * 1.7) * 0.25;
    v.multiplyScalar(1 + n * lump);
    p.setXYZ(i, v.x, v.y, v.z);
    const k = 0.5 + (v.y * 0.5 + 0.5) * 0.6 + n * 0.12;
    c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = k;
  }
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  g.computeVertexNormals();
  return g;
}
// ---- foliage as foliage: leaves and needles drawn on cards, cut out round their edges, in place of solid lumps ----
// (painted in greys, so each kind keeps its own green from its material and each tree its own tint; the corner square
//  is solid, for the dense heart of a crown, which has no edges)
const FOL_CORE = [0.03, 0.03];
function foliageTex(kind) {
  if (typeof document === "undefined") return null;
  const S = 256, cv = document.createElement("canvas"); cv.width = cv.height = S;
  const c = cv.getContext("2d"), r = rng(kind === "needle" ? 7 : 13);
  c.fillStyle = "rgb(150,150,150)"; c.fillRect(0, S - 16, 16, 16);              // (the solid corner)
  const g = v => `rgb(${v},${v},${v})`;
  if (kind === "needle") {
    // a spruce spray: the twig along the middle from the trunk (left) to the tip (right), side twigs, needles all along
    const twig = (x0, y0, x1, y1, n, len) => {
      c.strokeStyle = g(70); c.lineWidth = 2; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
      for (let i = 0; i < n; i++) {
        const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, a = Math.atan2(y1 - y0, x1 - x0);
        for (const sd of [-1, 1]) { const b = a + sd * (0.9 + r() * 0.5) - 0.3, l = len * (0.7 + r() * 0.5) * (1 - t * 0.35);
          c.strokeStyle = g(110 + Math.floor(r() * 100)); c.lineWidth = 1.6; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l); c.stroke(); }
      }
    };
    twig(4, S / 2, S - 6, S / 2 + 6, 70, 22);
    for (let k = 0; k < 7; k++) { const x = 30 + k * 30, sd = k % 2 ? 1 : -1; twig(x, S / 2, x + 40 + r() * 20, S / 2 + sd * (50 + r() * 30), 22, 15); }
  } else {
    // a spray of leaves: small pointed ovals every way, lighter and darker, on thin stalks
    for (let i = 0; i < 95; i++) {
      const x = 20 + r() * (S - 40), y = 20 + r() * (S - 52), a = r() * TAU, L = 14 + r() * 12, W = L * (0.42 + r() * 0.15);
      c.save(); c.translate(x, y); c.rotate(a);
      c.fillStyle = g(105 + Math.floor(r() * 110));
      c.beginPath(); c.moveTo(-L / 2, 0); c.quadraticCurveTo(0, -W, L / 2, 0); c.quadraticCurveTo(0, W, -L / 2, 0); c.fill();
      c.strokeStyle = g(80); c.lineWidth = 1; c.beginPath(); c.moveTo(-L / 2, 0); c.lineTo(L / 2, 0); c.stroke();
      c.restore();
    }
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// (photographed: art/tex/needle.png and leaf.png, from ambientCG's CC0 leaf atlases — see tools/make_foliage.py; the
//  drawn ones above are kept for anything that can't load them)
import { BOUGHS, SHAPES, bushGeo } from "./trees.js";
const FOL_LOADER = typeof document !== "undefined" ? new THREE.TextureLoader() : null;
const folPhoto = kind => {
  if (!FOL_LOADER) return foliageTex(kind);
  const t = FOL_LOADER.load(`art/tex/${kind}.png`, undefined, undefined, () => { const c = foliageTex(kind); if (c) { t.image = c.image; t.needsUpdate = true; } });
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
};
export const FOL = { needle: folPhoto("needle"), leaf: folPhoto("leaf") };
// (cards and the solid heart in one geometry: positions, greys, uvs, and normals bent outward from the crown's middle so
//  the cards are lit as a rounded crown, not as so many flat boards)
function cardsGeo(core, cards) {
  const pos = [], col = [], uv = [], nrm = [], idx = [];
  if (core) {
    const p = core.attributes.position, cc = core.attributes.color, ix = core.index;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); const k = cc ? cc.getX(i) * 0.7 : 0.6; col.push(k, k, k); uv.push(FOL_CORE[0], FOL_CORE[1]); const n = new THREE.Vector3(p.getX(i), p.getY(i) - 0.4, p.getZ(i)).normalize(); nrm.push(n.x, n.y, n.z); }
    for (let i = 0; i < ix.count; i++) idx.push(ix.getX(i));
  }
  for (const q of cards) {
    const b = pos.length / 3;
    for (const [P, U, K] of q) { pos.push(P.x, P.y, P.z); uv.push(U[0], U[1]); col.push(K, K, K); const n = new THREE.Vector3(P.x, P.y - 0.35, P.z).normalize(); nrm.push(n.x * 0.6, n.y * 0.6 + 0.55, n.z * 0.6); }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3)); g.setIndex(idx);
  g.normalizeNormals(); g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}
// a spruce's tier: a dark heart, and boughs drooping out all round it, each a spray of needles
function spruceTierCards(N = 16) {
  // (the solid heart of the tier narrower, and hollowed up underneath almost to its top: from below, standing under a
  //  spruce, you see its boughs against the sky and not the flat dark lid of a cone)
  const core = spruceTierGeo(Math.max(6, N / 2), 0.6); core.scale(0.3, 0.95, 0.3);
  const r = rng(23), cards = [], V = THREE.Vector3;
  for (let k = 0; k < N; k++) {
    const a = k / N * TAU + r() * 0.35, ca = Math.cos(a), sa = Math.sin(a), tx = -sa, tz = ca;
    // (each bough out from the trunk at its own height, longer or shorter, so a tier's edge is ragged and the tiers run
    //  into one another — not a shelf with a lit rim, one over another)
    const y0 = 0.48 + r() * 0.32, r1 = 0.82 + r() * 0.28, y1 = -0.06 - r() * 0.22, w = 0.22 + r() * 0.08;
    // (drooping as a spruce's do: down from the trunk, sagging through the middle, the tip turned up a little)
    const tilt = (r() - 0.5) * 0.3, sag = 0.08 + r() * 0.1;
    const p0 = new V(ca * 0.05, y0, sa * 0.05), pm = new V(ca * r1 * 0.58, y0 + (y1 - y0) * 0.78 - sag, sa * r1 * 0.58), p1 = new V(ca * r1, y1 + 0.05, sa * r1);
    const side = new V(tx * w, tilt * w, tz * w), sideM = side.clone().multiplyScalar(1.08), sideT = side.clone().multiplyScalar(0.8);
    // (shaded darker toward the trunk, the tips only a little lighter, each bough its own — no bright rim all round)
    const kk = 0.9 + r() * 0.2, k0 = 0.68 * kk, km = 0.84 * kk, k1 = 0.94 * kk;
    cards.push([[p0.clone().sub(side), [0, 0], k0], [pm.clone().sub(sideM), [0.58, 0], km], [pm.clone().add(sideM), [0.58, 1], km], [p0.clone().add(side), [0, 1], k0]]);
    cards.push([[pm.clone().sub(sideM), [0.58, 0], km], [p1.clone().sub(sideT), [1, 0], k1], [p1.clone().add(sideT), [1, 1], k1], [pm.clone().add(sideM), [0.58, 1], km]]);
  }
  return cardsGeo(core, cards);
}
// a clump of leaves: a small dark heart and sprays of leaves set every way round it
function leafClumpCards(n = 22, detail = 1) {
  const core = leafClumpGeo(detail, 0.22); core.scale(0.62, 0.62, 0.62);
  const r = rng(31), cards = [], V = THREE.Vector3;
  for (let k = 0; k < n; k++) {
    const u = r() * 2 - 1, a = r() * TAU, s = Math.sqrt(1 - u * u), c0 = new V(s * Math.cos(a), u * 0.85, s * Math.sin(a)).multiplyScalar(0.62 + r() * 0.25);
    const out = c0.clone().normalize(), t1 = new V(0, 1, 0).cross(out); if (t1.lengthSq() < 1e-4) t1.set(1, 0, 0); t1.normalize();
    const t2 = out.clone().cross(t1).normalize(), rot = r() * TAU, hs = 0.38 + r() * 0.14;
    const e1 = t1.clone().multiplyScalar(Math.cos(rot)).addScaledVector(t2, Math.sin(rot)).multiplyScalar(hs), e2 = t1.clone().multiplyScalar(-Math.sin(rot)).addScaledVector(t2, Math.cos(rot)).multiplyScalar(hs);
    const k0 = 0.75 + (out.y * 0.5 + 0.5) * 0.4;
    cards.push([[c0.clone().sub(e1).sub(e2), [0, 0], k0], [c0.clone().add(e1).sub(e2), [1, 0], k0], [c0.clone().add(e1).add(e2), [1, 1], k0], [c0.clone().sub(e1).add(e2), [0, 1], k0]]);
  }
  return cardsGeo(core, cards);
}
// a trunk, darker and damper at its foot
function trunkGeo() {
  const g = new THREE.CylinderGeometry(0.16, 0.3, 1, 9, 4).translate(0, 0.5, 0);
  const p = g.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const k = 0.62 + p.getY(i) * 0.45; c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = k; }
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  return g;
}

// ---- the wind in the trees: every tree bends from its foot, the crown most, each to its own slow beat, and the gusts
// roll across the forest in waves. aSway, per tree: [its foot's height, its height, its phase]
export const SWAY = { t: { value: 0 }, k: { value: 0.2 }, dir: { value: new THREE.Vector2(0.92, 0.38) } };
export function addSway(material) {
  const prev = material.onBeforeCompile, key = material.customProgramCacheKey;
  material.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.uniforms.uSwayT = SWAY.t; sh.uniforms.uSwayK = SWAY.k; sh.uniforms.uSwayDir = SWAY.dir;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 aSway; uniform float uSwayT, uSwayK; uniform vec2 uSwayDir;")
      .replace("#include <project_vertex>", `
        vec4 swW = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          swW = instanceMatrix * swW;
        #endif
        swW = modelMatrix * swW;
        if (aSway.y > 0.5) {
          float hk = clamp((swW.y - aSway.x) / aSway.y, 0.0, 1.2); hk *= hk;
          float T = uSwayT, gust = 0.55 + 0.45 * sin(T * 0.55 - dot(swW.xz, uSwayDir) * 0.07);
          float A = (aSway.y + 2.0) * (0.006 + 0.028 * uSwayK) * gust;
          float w = sin(T * (2.6 - aSway.y * 0.06) + aSway.z) + 0.35 * sin(T * 3.7 + aSway.z * 1.7);
          vec2 off = uSwayDir * (A * w + aSway.y * 0.012 * uSwayK * gust) + vec2(-uSwayDir.y, uSwayDir.x) * A * 0.35 * sin(T * 1.3 + aSway.z * 2.3);
          swW.xz += off * hk;
        }
        vec4 mvPosition = viewMatrix * swW;
        gl_Position = projectionMatrix * mvPosition;`);
  };
  material.customProgramCacheKey = () => (key ? key.call(material) : "") + "sway";
  material.needsUpdate = true;
  return material;
}
// the same shape, with a sway for each of n instances (the shape's own buffers shared, not copied)
// a real model's one mesh, to be drawn many times over (an InstancedMesh): its shape and its material — swaying in the
// wind, if asked (a fern, a bush) — or null, if it isn't to be had
// (a scanned plant's leaves lit as leaves: both faces alike — seen from low down, the undersides of the fronds were lit as
//  if turned from the sky, and the ferns in the meadow lay about like black spiders — no gloss, and the sun through them)
function leafLight(m) {
  addHook(m, sh => {
    sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", THREE.ShaderChunk.normal_fragment_begin.replace("normal *= faceDirection;", ""))
      .replace("#include <aomap_fragment>", `reflectedLight.directSpecular *= 0.15; reflectedLight.indirectSpecular *= 0.15;
        #if NUM_DIR_LIGHTS > 0
        { float tr = max(dot(-normalize(vViewPosition), directionalLights[0].direction), 0.0);
          reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * (0.1 + 0.4 * tr * tr * tr) * vec3(0.85, 1.05, 0.6); }
        #elif NUM_SUN_LIGHTS > 0
        { float tr = max(dot(-normalize(vViewPosition), sunLights[0].direction), 0.0);
          reflectedLight.directDiffuse += diffuseColor.rgb * sunLights[0].color * (0.1 + 0.4 * tr * tr * tr) * vec3(0.85, 1.05, 0.6); }
        #endif
        #include <aomap_fragment>`);
  }, "leaflight");
}
export function realPart(key, sway = false) {
  const M = MODELS[key]; if (!M) return null; let mesh = null; M.scene.traverse(o => { if (!mesh && o.isMesh) mesh = o; });
  if (!mesh) return null;
  if (/^(fern|nettle)$/.test(key) && !mesh.material.userData.leafLit) { mesh.material.userData.leafLit = true; leafLight(mesh.material); }
  // (a plant: its leaves cut out of their cards by the texture's own alpha, both faces drawn, stirring in the wind)
  if (sway && !mesh.material.userData.swayed) { const m = mesh.material; m.userData.swayed = true; m.side = THREE.DoubleSide; m.alphaTest = 0.45; m.transparent = false; m.depthWrite = true; addSway(m); }
  return { geo: mesh.geometry, mat: mesh.material };
}
// bracken, as it grows in a European wood: each frond a stalk standing up out of the litter, then its blade — a broad
// triangle, cut twice over into little lobes — arched out level and drooping at the tip; six or so to a clump. (The
// scanned fern was a hothouse one, broad glossy fronds in a rosette, and the woods read as a jungle's floor.)
function brackenTex() {
  const S = 512, cv = document.createElement("canvas"); cv.width = cv.height = S; const c = cv.getContext("2d");
  const r = rng(77), base = 0.3;               // (v below `base` is the bare stalk)
  const at = v => S - v * S;                   // (v up the frond to the canvas's y)
  c.lineCap = "round";
  // the stalk and rachis
  c.strokeStyle = "rgb(120,112,62)"; c.lineWidth = 5; c.beginPath(); c.moveTo(S / 2, at(0)); c.lineTo(S / 2, at(0.98)); c.stroke();
  // the pinnae: in pairs a little out of step, longest near the blade's foot, curving up to the tip
  const N = 15;
  for (let i = 0; i < N; i++) {
    const f = i / N, v0 = base + f * (0.95 - base), len = (1 - f) * 0.46 + 0.03;
    for (const side of [-1, 1]) {
      const vv = v0 + (side > 0 ? 0.012 : 0), ang = 0.5 + f * 0.5;        // (swept up toward the tip)
      const x0 = S / 2, y0 = at(vv), dx = Math.cos(ang) * side, dy = -Math.sin(ang);
      const L = len * S;
      c.strokeStyle = "rgb(105,118,52)"; c.lineWidth = 2.2; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x0 + dx * L, y0 + dy * L * 0.55); c.stroke();
      // the pinnules: small rounded lobes both sides of the pinna, shrinking out to its tip
      const n = Math.max(3, Math.round(L / 9));
      for (let j = 0; j < n; j++) {
        const g = (j + 0.5) / n, px = x0 + dx * L * g, py = y0 + dy * L * 0.55 * g, w = (1 - g * 0.75) * (5 + len * 26);
        const gr = 96 + r() * 26 | 0, rr = 80 + r() * 24 | 0, bb = 42 + r() * 16 | 0;
        c.fillStyle = `rgb(${rr},${gr},${bb})`;
        for (const s2 of [-1, 1]) {
          c.save(); c.translate(px, py); c.rotate(Math.atan2(dy * 0.55, dx) + s2 * (Math.PI / 2 - 0.5) * (side > 0 ? 1 : -1) * -1);
          c.beginPath(); c.ellipse(w * 0.5, 0, w * 0.55, Math.max(1.6, w * 0.2), 0, 0, Math.PI * 2); c.fill(); c.restore();
        }
      }
    }
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true; return t;
}
function brackenGeo() {
  const r = rng(4242), pos = [], uv = [], col = [], nrm = [], idx = [], V = THREE.Vector3;
  const F = 5, SEG = 12, base = 0.3;
  for (let f = 0; f < F; f++) {
    const yaw = f / F * TAU + r() * 0.6, d = new V(Math.cos(yaw), 0, Math.sin(yaw)), side = new V(-d.z, 0, d.x);
    const Ls = 0.6 + r() * 0.4, Lb = 0.6 + r() * 0.3, lean0 = 0.08 + r() * 0.15, ox = (r() - 0.5) * 0.25, oz = (r() - 0.5) * 0.25;
    const tilt = (r() - 0.5) * 0.3, k = 0.85 + r() * 0.3, b0 = pos.length / 3;
    let p = new V(ox, 0, oz);
    for (let i = 0; i <= SEG; i++) {
      const s = i / SEG, v = s;
      // (the angle off the upright: near straight up the stalk, swinging out level along the blade, and over at the tip)
      const bl = Math.max(0, (s - base) / (1 - base)), th = lean0 + (1.3 - lean0) * Math.min(1, bl * 2.2) + bl * bl * 0.2;
      const dir = new V(0, Math.cos(th), 0).addScaledVector(d, Math.sin(th));
      if (i > 0) p = p.clone().addScaledVector(dir, (s <= base ? Ls / (base * SEG) : Lb / ((1 - base) * SEG)));
      const W = s < base - 0.03 ? 0.05 : Lb * 1.25, sd = side.clone().applyAxisAngle(dir, tilt);
      const up = new V().crossVectors(sd, dir).normalize(); if (up.y < 0) up.negate();
      for (const u of [0, 0.5, 1]) {
        const q = p.clone().addScaledVector(sd, (u - 0.5) * W);
        if (u === 0.5) q.addScaledVector(up, W * 0.06);          // (the rachis a ridge: the blade a shallow V)
        pos.push(q.x, q.y, q.z); uv.push(u, v);
        const n = up.clone().addScaledVector(sd, (u - 0.5) * -0.6).normalize(); nrm.push(n.x, n.y, n.z);
        const g = (0.7 + 0.3 * s) * k; col.push(g, g, g);
      }
      if (i > 0) { const a = b0 + (i - 1) * 3, b = b0 + i * 3; idx.push(a, b, a + 1, a + 1, b, b + 1, a + 1, b + 1, a + 2, a + 2, b + 1, b + 2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}
let _bracken = null;
export function brackenPart() {
  if (_bracken) return _bracken;
  if (typeof document === "undefined") return null;
  const m = new THREE.MeshStandardMaterial({ map: brackenTex(), alphaTest: 0.45, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.85, vertexColors: true });
  leafLight(m); addSway(m); m.userData.leafLit = m.userData.swayed = true;
  return _bracken = { geo: brackenGeo(), mat: m };
}
// many of one real thing, set down where `list` says ([{x, y, z, ry, s, sy?}]): one draw for all of them
export function realMany(key, list, { shadow = false, cell = 0 } = {}) {
  const P = realPart(key); if (!P || !list.length) return null;
  // (given a cell size, made in squares of ground that size, each its own: so those behind you or past the fog aren't
  //  drawn — the woods' nettles, six thousand facets a plant, were all drawn the length of the road from anywhere on it)
  if (cell > 0) {
    const by = new Map(); for (const q of list) { const k = Math.floor(q.x / cell) + "," + Math.floor(q.z / cell); (by.get(k) || by.set(k, []).get(k)).push(q); }
    const g = new THREE.Group(); g.userData.cells = [];
    for (const l of by.values()) { const m = realMany(key, l, { shadow }); if (m) { g.add(m); m.boundingSphere && g.userData.cells.push(m); } }
    return g;
  }
  const m = new THREE.InstancedMesh(P.geo, P.mat, list.length), d = new THREE.Object3D();
  list.forEach((q, i) => { d.position.set(q.x, q.y, q.z); d.rotation.set(q.rx || 0, q.ry || 0, q.rz || 0); d.scale.set(q.s, q.sy ?? q.s, q.sz ?? q.s); d.updateMatrix(); m.setMatrixAt(i, d.matrix); });
  m.castShadow = shadow; m.receiveShadow = true; m.computeBoundingSphere();
  return m;
}
export function swayGeo(geo, n) {
  const g = new THREE.BufferGeometry();
  g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
  g.boundingSphere = geo.boundingSphere; g.boundingBox = geo.boundingBox;
  g.setAttribute("aSway", new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n) * 3), 3));
  g.userData.base = geo;
  return g;
}
export const TREE = {
  trunk: trunkGeo(),
  // (a pine's limb: a tapering pole from its foot at the origin up the y axis, a unit long, a little crooked)
  limb: (() => { const g = new THREE.CylinderGeometry(0.55, 1, 1, 6, 3).translate(0, 0.5, 0), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + Math.sin(y * 4) * 0.6); }
    g.computeVertexNormals(); const c = new Float32Array(p.count * 3).fill(0.9); g.setAttribute("color", new THREE.BufferAttribute(c, 3)); return g; })(),
  cone: spruceTierCards(16),
  blob: leafClumpCards(22, 1),
  // (far off, the same trees with fewer boughs and sprays: nobody can count them at a hundred metres)
  coneFar: spruceTierCards(9),
  blobFar: leafClumpCards(10, 0),
  // (the old solid shapes, for what is drawn without a cut-out leaf — ferns' fronds and hedges built into one mesh)
  coneSolid: spruceTierGeo(),
  blobSolid: leafClumpGeo(2, 0.22),
  trunkMat: addDetail(new THREE.MeshStandardMaterial({ color: 0x64503f, roughness: 0.96, vertexColors: true }), { scale: 3, amount: 0.32, grain: 1.0, surface: "bark" }),
  birchMat: addDetail(new THREE.MeshStandardMaterial({ color: 0xe4e0d4, roughness: 0.86, vertexColors: true }), { scale: 2.2, amount: 0.5, grain: 0.3, surface: "bark" }),
  spruceMat: addDetail(new THREE.MeshStandardMaterial({ map: BOUGHS, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide, color: 0x3a4a2e, roughness: 0.86, vertexColors: true }), { scale: 2.5, amount: 0.22, grain: 0.65, surface: "none", seeThrough: 3.6, rim: false, cards: true }),
  pineMat: addDetail(new THREE.MeshStandardMaterial({ map: BOUGHS, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide, color: 0x4b5e38, roughness: 0.88, vertexColors: true }), { scale: 2.5, amount: 0.22, grain: 0.65, surface: "none", seeThrough: 3.6, rim: false, cards: true }),
  leafMat: addDetail(new THREE.MeshStandardMaterial({ map: BOUGHS, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide, color: 0x5f7038, roughness: 0.84, vertexColors: true }), { scale: 2.5, amount: 0.22, grain: 0.65, surface: "none", seeThrough: 3.6, rim: false, cards: true }),
  // (the trees of the other biomes: the broadleaf oak, the savanna's acacia, the rain forest's giants, the palm, desert scrub)
  frond: frondGeo(),
  oakMat: addDetail(new THREE.MeshStandardMaterial({ map: BOUGHS, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide, color: 0x506632, roughness: 0.86, vertexColors: true }), { scale: 2.5, amount: 0.24, grain: 0.65, surface: "none", seeThrough: 3.6, rim: false, cards: true }),
  acaciaMat: addDetail(new THREE.MeshStandardMaterial({ map: BOUGHS, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide, color: 0x7a8640, roughness: 0.9, vertexColors: true }), { scale: 2.5, amount: 0.22, grain: 0.6, surface: "none", seeThrough: 3.6, rim: false, cards: true }),
  jungleMat: addDetail(new THREE.MeshStandardMaterial({ map: BOUGHS, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide, color: 0x3a6630, roughness: 0.85, vertexColors: true }), { scale: 2.5, amount: 0.22, grain: 0.6, surface: "none", seeThrough: 3.6, rim: false, cards: true }),
  scrubMat: addDetail(new THREE.MeshStandardMaterial({ map: BOUGHS, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide, color: 0x7c8256, roughness: 0.95, vertexColors: true }), { scale: 2.5, amount: 0.25, grain: 0.6, surface: "none", rim: false, cards: true }),
  palmMat: addDetail(new THREE.MeshStandardMaterial({ color: 0x4f8030, roughness: 0.8, side: THREE.DoubleSide }), { scale: 2.5, amount: 0.18, grain: 0.5, surface: "needles", seeThrough: 3.6 }),
  palmTrunkMat: addDetail(new THREE.MeshStandardMaterial({ color: 0x8a7a62, roughness: 1, vertexColors: true }), { scale: 3, amount: 0.25, grain: 0.9, surface: "bark" }),
};
for (const k of ["trunk", "limb", "cone", "blob", "frond"]) TREE[k]._shared = true;
// (the sun through the leaves and needles, seen from under or behind a tree)
for (const k of ["spruceMat", "pineMat", "leafMat", "oakMat", "acaciaMat", "jungleMat", "scrubMat", "palmMat"]) translucent(TREE[k], k === "spruceMat" || k === "pineMat" ? 0.7 : 1.0);
// (a pine's and a spruce's trunk in its real bark — the same photographed pine bark as the logs, its colour and its
//  relief — wrapped round the trunk a whole number of times, so it meets itself, and laid on in metres up it, however
//  tall the tree; under the grain, the snow and the axe's notches as before)
let _barkTex = null;
// (a birch's: no photograph of one to be had free, so painted — white, its lenticels the short dark dashes running across
//  the trunk, here and there the black diamond scar of a branch long gone, and the bark's papery sheen uneven)
let _birchTex = null;
function birchBarkTex() {
  if (_birchTex) return _birchTex;
  const r = rng(131), t = paint(512, (g, S) => {
    g.fillStyle = "#f1eee6"; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${r() < 0.5 ? "200,195,182" : "255,255,252"},${0.2 + r() * 0.3})`; g.fillRect(r() * S, r() * S, 20 + r() * 80, 2 + r() * 6); }
    for (let i = 0; i < 480; i++) { const x = r() * S, y = r() * S, w = 8 + r() * (r() < 0.18 ? 70 : 26), h = 1.6 + r() * 3.4; g.fillStyle = `rgba(30,27,24,${0.55 + r() * 0.4})`; g.fillRect(x, y, w, h); if (x + w > S) g.fillRect(x - S, y, w, h); }
    for (let i = 0; i < 9; i++) { const x = r() * S, y = r() * S, w = 10 + r() * 18; g.fillStyle = "rgba(26,23,21,0.9)"; g.beginPath(); g.moveTo(x - w, y); g.lineTo(x, y - w * 0.45); g.lineTo(x + w, y); g.lineTo(x, y + w * 0.45); g.fill(); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.userData.shared = true;
  return (_birchTex = t);
}
export function addBark(material, birch = false) {
  if (typeof document === "undefined") return material;
  _barkTex ??= ["log_bark", "log_bark_n"].map((n, i) => { const t = new THREE.TextureLoader().load("art/tex/" + n + ".jpg"); if (!i) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.userData.shared = true; return t; });
  addHook(material, sh => {
    sh.uniforms.uBark = { value: birch ? birchBarkTex() : _barkTex[0] }; sh.uniforms.uBarkN = { value: _barkTex[1] };
    if (birch) sh.defines = { ...(sh.defines || {}), BARK_BIRCH: "" };
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vBLocal; varying vec2 vBS;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vBLocal = position; vBS = vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));
        #ifdef USE_INSTANCING
          vBS *= vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
        #endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vBLocal; varying vec2 vBS; uniform sampler2D uBark, uBarkN;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        // (round it: as many times as its girth at the foot holds a hand-span of bark plates, at least twice)
        float bN = max(2.0, floor(6.2832 * 0.3 * vBS.x / 0.55 + 0.5));
        float bA = atan(vBLocal.z, vBLocal.x), bA2 = atan(-vBLocal.z, -vBLocal.x);
        vec2 bUv = vec2(bA / 6.2832 * bN, vBLocal.y * vBS.y / 0.75);
        // (the slope of the angle across the pixel, from whichever of two angles has no seam here: where the wrap meets
        //  itself, one jumps a whole turn and would blur the bark to a grey line)
        vec2 bD1 = vec2(dFdx(bA), dFdy(bA)), bD2 = vec2(dFdx(bA2), dFdy(bA2));
        vec2 bDa = (abs(bD1.x) + abs(bD1.y) < abs(bD2.x) + abs(bD2.y) ? bD1 : bD2) * bN / 6.2832;
        vec2 bGx = vec2(bDa.x, dFdx(bUv.y)), bGy = vec2(bDa.y, dFdy(bUv.y));
        vec3 bC = textureGrad(uBark, bUv, bGx, bGy).rgb;
        #ifdef BARK_BIRCH
          diffuseColor.rgb *= bC * 1.06;
          // (and at its foot the white gives way to the old tree's dark, cracked bark, ragged at its upper edge)
          float bH = vBLocal.y * vBS.y;
          diffuseColor.rgb *= mix(vec3(0.3, 0.27, 0.24), vec3(1.0), smoothstep(0.2, 0.9 + 0.35 * sin(bA * 3.0 + 1.0) + 0.2 * sin(bA * 7.0), bH));
        #else
          // (as a change about the bark's own mean — its linear mean, as the sample is: divided by the mean as stored, in
          //  sRGB, every trunk came out a third as bright as it should, and blue: navy-black pines and spruces)
          diffuseColor.rgb *= mix(vec3(1.0), bC / vec3(0.121, 0.088, 0.063), 0.9);
        #endif`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        {
          vec3 bq0 = dFdx(-vViewPosition), bq1 = dFdy(-vViewPosition); vec2 bs0 = bGx, bs1 = bGy;
          vec3 bq1p = cross(bq1, normal), bq0p = cross(normal, bq0);
          vec3 bT = bq1p * bs0.x + bq0p * bs1.x, bB = bq1p * bs0.y + bq0p * bs1.y;
          float bDet = max(dot(bT, bT), dot(bB, bB)), bSc = bDet == 0.0 ? 0.0 : inversesqrt(bDet);
          vec3 bMap = textureGrad(uBarkN, bUv, bGx, bGy).xyz * 2.0 - 1.0; bMap.xy *= 1.3 * faceDirection;
          #ifdef BARK_BIRCH
            bMap.xy *= 0.25;   // (a birch's bark is smooth: only a little of the pine's relief, for its papery unevenness)
          #endif
          normal = normalize(mat3(bT * bSc, bB * bSc, normal) * bMap);
        }`);
  }, birch ? "birch" : "bark");
  material.needsUpdate = true;
  return material;
}
addBark(TREE.trunkMat); addBark(TREE.birchMat, true);
for (const k of ["trunkMat", "birchMat", "spruceMat", "pineMat", "leafMat", "oakMat", "acaciaMat", "jungleMat", "scrubMat", "palmMat", "palmTrunkMat"]) addSway(TREE[k]);
// a palm's frond: a long leaf arched up and over and drooping at its tip, its leaflets a narrow blade either side
function frondGeo() {
  const P = [], I = [], C = [], N = 9;
  for (let i = 0; i <= N; i++) {
    const k = i / N, x = k, y = Math.sin(k * Math.PI * 0.8) * 0.32 - k * k * 0.55, w = 0.17 * (1 - k * 0.85) + 0.015;
    P.push(x, y - 0.03, -w, x, y + 0.02, 0, x, y - 0.03, w);
    const sh = 0.75 + k * 0.25; C.push(sh, sh, sh, sh, sh, sh, sh, sh, sh);
  }
  for (let i = 0; i < N; i++) { const a = i * 3; I.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals();
  return g;
}

// A single tree as its own group, pivoted at the base so it can fall.
export function makeSpruce(h = 9, seed = 1) {
  const r = rng(seed);
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(TREE.trunk, TREE.trunkMat); trunk.scale.set(1.1, h * 0.55, 1.1); g.add(trunk);
  const [leaf, wood] = SHAPES("spruce")[seed % 2];
  for (const [geo, m] of [[leaf, TREE.spruceMat], [wood, TREE.trunkMat]]) { const o = new THREE.Mesh(geo, m); o.scale.setScalar(h); o.rotation.y = r() * TAU; g.add(o); }
  g.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  return g;
}

// Instanced forest: returns meshes to add; `list` is [{x,y,z,h,kind,rot}]
export function forestInstances(list, far = false) {
  const dummy = new THREE.Object3D();
  const kinds = { spruce: [], pine: [], birch: [], oak: [], acacia: [], jungle: [], palm: [], scrub: [] };
  for (const t of list) (kinds[t.kind] || kinds.spruce).push(t);
  const out = [];
  const col = new THREE.Color();
  // no two trees quite the same green
  const tint = (m, i, hex, seed, dl = 0.07, dh = 0.02) => {
    const a = Math.sin(seed * 12.9898) * 43758.5453, f = a - Math.floor(a);
    const b = Math.sin(seed * 78.233) * 12543.123, g = b - Math.floor(b);
    col.set(0xffffff).offsetHSL((g - 0.5) * dh, 0, (f - 0.5) * dl * 2);
    m.setColorAt(i, col);
  };
  const nTr = kinds.spruce.length + kinds.pine.length + kinds.oak.length + kinds.acacia.length + kinds.jungle.length;
  const trunks = new THREE.InstancedMesh(swayGeo(TREE.trunk, nTr), TREE.trunkMat, nTr);
  const birchTr = new THREE.InstancedMesh(swayGeo(TREE.trunk, kinds.birch.length), TREE.birchMat, kinds.birch.length);
  // (each piece of a tree gets the tree's own sway: its foot, its height, its beat)
  const sway = (m, i, t) => { const a = m.geometry.attributes.aSway.array; a[i * 3] = t.y - 0.2; a[i * 3 + 1] = t.h; a[i * 3 + 2] = (t.x * 0.37 + t.z * 0.61) % 6.283; };
  let ti = 0;
  // (each tree: its bole, and then the one whole crown of its kind — see trees.js — and the crown's limbs, a unit high,
  //  stood on the same foot, turned and leant with it and grown to its height)
  // bole: [how thick, how far up (of its height), lean]
  const SPRUCE_BARK = new THREE.Color(0.56, 0.58, 0.62), WHITE = new THREE.Color(1, 1, 1);
  const crowns = [], BOLE = { spruce: [1.1, 0.55, 0.03], pine: [1.0, 0.62, 0.04], birch: [0.5, 0.58, 0.02], oak: [1.45, 0.34, 0.04], acacia: [0.65, 0.46, 0.05], jungle: [1.35, 0.7, 0.02], scrub: null };
  let bi = 0;
  for (const kind in BOLE) {
    const L = kinds[kind]; if (!L.length) continue;
    const shapes = SHAPES(kind, far), leafM = TREE[{ spruce: "spruceMat", pine: "pineMat", birch: "leafMat" }[kind] || kind + "Mat"], woodM = kind === "birch" ? TREE.birchMat : TREE.trunkMat;
    const seedOf = t => t.x * 0.37 + t.z * 1.13, pickOf = t => { const a = Math.sin(seedOf(t) * 3.17) * 9127.31; return Math.floor((a - Math.floor(a)) * shapes.length) % shapes.length; };
    const by = shapes.map(() => []); for (const t of L) by[pickOf(t)].push(t);
    by.forEach((list, v) => {
      if (!list.length) return;
      const leaf = new THREE.InstancedMesh(swayGeo(shapes[v][0], list.length), leafM, list.length), wood = new THREE.InstancedMesh(swayGeo(shapes[v][1], list.length), woodM, list.length);
      wood.userData.wood = true;
      list.forEach((t, i) => {
        const seed = seedOf(t), B = BOLE[kind]; t.slots ??= [];
        dummy.position.set(t.x, t.y - 0.2, t.z); dummy.rotation.set(B ? Math.sin(t.rot * 3.7) * B[2] : 0, t.rot, 0);
        if (B) {
          const m = kind === "birch" ? birchTr : trunks, k = kind === "birch" ? bi++ : ti++;
          dummy.scale.set(B[0], t.h * B[1], B[0]); dummy.updateMatrix(); sway(m, k, t); m.setMatrixAt(k, dummy.matrix); t.slots.push([m, k]);
          // (a spruce's bark grey and dark, a pine's red)
          if (m === trunks) m.setColorAt(k, kind === "spruce" ? SPRUCE_BARK : WHITE);
        }
        // (a little wider or slimmer than its fellows)
        const w = t.h * (1 + Math.sin(seed * 1.9) * 0.09); dummy.scale.set(w, t.h, w); dummy.updateMatrix();
        sway(leaf, i, t); leaf.setMatrixAt(i, dummy.matrix); tint(leaf, i, 0, seed, kind === "birch" ? 0.09 : 0.07, 0.03); t.slots.push([leaf, i]);
        sway(wood, i, t); wood.setMatrixAt(i, dummy.matrix); t.slots.push([wood, i]);
      });
      crowns.push(leaf, wood);
    });
  }
  // the palm: a slender, leaning, ringed trunk, and a head of fronds arching out from the top
  const palmTr = new THREE.InstancedMesh(swayGeo(TREE.trunk, kinds.palm.length), TREE.palmTrunkMat, Math.max(1, kinds.palm.length));
  const fronds = new THREE.InstancedMesh(swayGeo(TREE.frond, kinds.palm.length * 9), TREE.palmMat, Math.max(1, kinds.palm.length * 9));
  let pti = 0, fi = 0;
  for (const t of kinds.palm) {
    const lean = 0.12 + Math.sin(t.rot * 3.1) * 0.08;
    dummy.position.set(t.x, t.y - 0.2, t.z); dummy.rotation.set(lean, t.rot, 0); dummy.scale.set(0.62, t.h, 0.62); dummy.updateMatrix();
    sway(palmTr, pti, t); palmTr.setMatrixAt(pti++, dummy.matrix); (t.slots ??= []).push([palmTr, pti - 1]);
    // (the top of the leaning trunk)
    const tx = t.x + Math.sin(t.rot) * Math.sin(lean) * t.h, tz = t.z + Math.cos(t.rot) * Math.sin(lean) * t.h, ty = t.y - 0.2 + Math.cos(lean) * t.h;
    const seed = t.x * 0.61 + t.z * 0.37;
    for (let i = 0; i < 9; i++) {
      const a = t.rot + i * (Math.PI * 2 / 9) + Math.sin(seed + i) * 0.2, L = t.h * (0.42 + Math.sin(seed * 2 + i) * 0.06);
      dummy.position.set(tx, ty, tz); dummy.rotation.set(0, a, (Math.sin(seed + i * 1.7) - 0.3) * 0.25); dummy.scale.set(L, L, L); dummy.updateMatrix();
      sway(fronds, fi, t); fronds.setMatrixAt(fi, dummy.matrix); t.slots.push([fronds, fi]); tint(fronds, fi++, 0, seed, 0.08, 0.03);
    }
  }
  palmTr.count = pti; fronds.count = fi; trunks.count = ti; birchTr.count = bi;
  // (a kind with no trees of it in the patch left out: drawn empty, it was a draw of nothing, and a battle's patches of
  //  wood had a dozen kinds each)
  for (const m of [trunks, birchTr, ...crowns, palmTr, fronds]) { if (m.count === 0) { m.dispose(); continue; } m.userData.far = far; m.castShadow = !far && m !== trunks && m !== birchTr && m !== palmTr && !m.userData.wood; m.receiveShadow = true; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.computeBoundingSphere(); out.push(m); }
  return out;
}

// ---------------------------------------------------------------------------
//  furniture and props, into a Builder
// ---------------------------------------------------------------------------
export const P = {
  crate(b, x, z, s = 1, y = 0, ry = 0) {
    // (real ones, scanned: a cargo lot of two long crates side by side, two high — the size of the old box; a small one
    //  alone where it's small)
    if (b.object) {
      const big = s >= 0.75, g = new THREE.Group();
      const parts = big ? [[-0.265, 0, 0.02], [0.265, 0, -0.03], [-0.25, 0.46, -0.02], [0.27, 0.46, 0.03]] : [[0, 0, 0]];
      let ok = true, k = 0;
      for (const [px, py, pz] of parts) {
        const m = modelCopy(big ? "prop_crate" : "prop_crate_s"); if (!m) { ok = false; break; }
        m.scene.position.set(px, py, pz); m.scene.rotation.y = (((x * 13.7 + z * 5.3 + k++ * 2.9) % 1) - 0.5) * 0.08; g.add(m.scene);
      }
      if (ok) {
        b.object(g, x, y, z, ry, 1); g.userData.prop = true;
        if (big) g.scale.set(s / 1.06, s / 0.92, s / 1.16); else g.scale.setScalar(s / 0.83);
        return;
      }
    }
    b.box(1 * s, 1 * s, 1 * s, x, y + 0.5 * s, z, 0x8a6a45, ry, 0.08);
    b.box(1.02 * s, 0.1 * s, 1.02 * s, x, y + 0.9 * s, z, 0x6a4f32, ry);
    b.box(1.02 * s, 0.1 * s, 1.02 * s, x, y + 0.1 * s, z, 0x6a4f32, ry);
  },
  barrel(b, x, z, y = 0) {
    // (a real one, scanned — its staves and iron hoops — where it's loaded)
    { const m = b.object && modelCopy("prop_barrel"); if (m) { b.object(m.scene, x, y, z, (x * 7.3 + z * 3.1) % 6.283, 0.82); m.scene.userData.prop = true; return; } }
    b.add(new THREE.CylinderGeometry(0.34, 0.3, 0.95, 10), 0x7a5634, x, y + 0.475, z, 0, 0, 0, 1, 1, 1, 0.08);
    b.add(new THREE.CylinderGeometry(0.355, 0.355, 0.05, 10), 0x3a3a3a, x, y + 0.2, z);
    b.add(new THREE.CylinderGeometry(0.355, 0.355, 0.05, 10), 0x3a3a3a, x, y + 0.75, z);
  },
  // (a chest bound with iron, scanned — the size asked for)
  chest(b, x, z, ry = 0, w = 0.9) { const m = b.object && modelCopy("prop_chest"); if (!m) return false; b.object(m.scene, x, 0, z, ry, w / 0.93); return true; },
  sack(b, x, z, y = 0, ry = 0) {
    // (a grain sack: full and sagging at the bottom, slumped a little to one side, gathered at the neck and tied with
    //  cord, the tuft of its mouth above — hemp, its colour by where it stands)
    if (!SACK) {
      const prof = [[0, 0], [0.2, 0.005], [0.27, 0.04], [0.3, 0.12], [0.29, 0.3], [0.26, 0.42], [0.18, 0.52], [0.075, 0.585], [0.06, 0.6], [0.07, 0.63], [0.1, 0.68], [0.06, 0.7], [0, 0.69]];
      const g = new THREE.LatheGeometry(prof.map(([r, h]) => new THREE.Vector2(r, h)), 14), P = g.attributes.position;
      for (let i = 0; i < P.count; i++) {
        const px = P.getX(i), py = P.getY(i), pz = P.getZ(i), a = Math.atan2(pz, px), k = 1 + 0.07 * Math.sin(a * 3 + py * 7) + 0.04 * Math.sin(a * 5 - py * 11);
        P.setXYZ(i, px * k * 1.08 + py * py * 0.12, py * (1 - 0.05 * Math.cos(a)), pz * k * 0.9);
      }
      g.computeVertexNormals(); SACK = g;
      SACK_CORD = new THREE.TorusGeometry(0.068, 0.01, 4, 10).rotateX(Math.PI / 2);
    }
    // (old hemp, greyed and grubby from the quay and the cart: tan, it read in the low sun as a shining gold bag)
    const hue = (Math.abs(Math.sin(x * 12.9 + z * 78.2)) * 0.16), c = new THREE.Color(0x7a6e5c).offsetHSL(0, 0, (hue - 0.08) * 0.6);
    const sc = 0.9 + hue;
    b.add(SACK, c.getHex(), x, y, z, 0, ry, 0, sc, sc * 0.92, sc, 0.04);
    const cx = Math.cos(ry), sx = Math.sin(ry), off = 0.6 * 0.6 * 0.12 * sc;
    b.add(SACK_CORD, 0x5a4a32, x + cx * off, y + 0.6 * sc * 0.92, z - sx * off, 0, ry, 0, sc, sc, sc);
  },
  table(b, x, z, w = 2, d = 0.9, ry = 0) {
    // (a real trestle table where a long one stands, the length asked for)
    { const m = w >= 1.6 && b.object && modelCopy("prop_table"); if (m) { b.object(m.scene, x, 0, z, ry, 1); m.scene.scale.set(w / 2.56, 1, d / 0.93); return; } }
    const c = Math.cos(ry), s = Math.sin(ry);
    b.box(w, 0.08, d, x, 0.78, z, 0x6b4a2e, ry);
    for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const ox = lx * (w / 2 - 0.1), oz = lz * (d / 2 - 0.1);
      b.box(0.08, 0.76, 0.08, x + ox * c + oz * s, 0.38, z - ox * s + oz * c, 0x4f3620, ry);
    }
  },
  bench(b, x, z, w = 1.8, ry = 0) {
    // (a real one, scanned: a settle of worn painted boards with its back, the length asked for)
    { const m = b.object && modelCopy("prop_bench"); if (m) { b.object(m.scene, x, 0, z, ry, 1); m.scene.scale.set(w / 1.18, 1, 1); return; } }
    b.box(w, 0.06, 0.32, x, 0.46, z, 0x6b4a2e, ry);
    const c = Math.cos(ry), s = Math.sin(ry);
    for (const lx of [-1, 1]) { const ox = lx * (w / 2 - 0.12); b.box(0.06, 0.44, 0.28, x + ox * c, 0.22, z - ox * s, 0x4f3620, ry); }
  },
  // a bed: a frame of peeled logs, posts at the corners, a headboard of three rails; on it a fat straw tick, a sheet
  // turned down over a thick wool quilt that hangs over the sides, and a plump pillow (the bedding goes on b.cloth, when
  // the builder has one, so it's drawn as cloth and not as more timber)
  bed(b, x, z, ry = 0) {
    const c = Math.cos(ry), s = Math.sin(ry), at = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
    const cl = b.cloth || b, LOG = 0x7a5534, END = 0x9a7048;
    const post = (lx, lz, h) => { const [px, pz] = at(lx, lz); b.add(CYL8, LOG, px, h / 2, pz, 0, ry, 0, 0.13, h, 0.13); b.add(CYL8, END, px, h + 0.005, pz, 0, ry, 0, 0.12, 0.012, 0.12); };
    const rail = (lz, y, len = 1.0, r = 0.1) => { const [px, pz] = at(0, lz); b.add(CYL8, LOG, px, y, pz, 0, ry, Math.PI / 2, r, len, r); };
    const side = (lx, y) => { const [px, pz] = at(lx, 0); b.add(CYL8, LOG, px, y, pz, Math.PI / 2, ry, 0, 0.1, 1.98, 0.1); };
    post(-0.47, -0.97, 0.95); post(0.47, -0.97, 0.95); post(-0.47, 0.97, 0.55); post(0.47, 0.97, 0.55);
    rail(-0.97, 0.42); rail(-0.97, 0.62); rail(-0.97, 0.82); rail(0.97, 0.42); rail(0.97, 0.5);
    side(-0.47, 0.3); side(0.47, 0.3);
    // (slats under the tick)
    { const [px, pz] = at(0, 0); b.box(0.86, 0.04, 1.86, px, 0.31, pz, 0x6a4a2c, ry); }
    // (the tick, the quilt and the pillow: see bedding.js)
    layBed(cl, x, 0.33, z, ry);
  },
  // a straw pallet on the floor: a lumpy tick, a wool blanket with a band woven at its ends, a pillow (see bedding.js)
  pallet(b, x, z, ry = 0) { layPallet(b.cloth || b, x, 0, z, ry, Math.round(Math.abs(x * 7 + z * 3)) % 2); },
  shelf(b, x, z, w = 1.6, ry = 0) {
    // an open case: sides, a back, four boards, and on them books, ledgers and boxes, each its own size and colour
    const c = Math.cos(ry), s = Math.sin(ry), at = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
    const WOOD = 0x5a3e28, DARK = 0x3e2a1a;
    { const [px, pz] = at(0, -0.17); b.box(w, 2.2, 0.04, px, 1.1, pz, DARK, ry); }
    for (const sx of [-1, 1]) { const [px, pz] = at(sx * (w / 2 - 0.03), 0); b.box(0.06, 2.2, 0.4, px, 1.1, pz, WOOD, ry); }
    { const [px, pz] = at(0, 0); b.box(w, 0.06, 0.42, px, 2.22, pz, WOOD, ry); }
    const COLS = [0x5c3a30, 0x2e3e5a, 0x5a4a22, 0x3e4a32, 0x4a2e22, 0x7a6a4a, 0x2a2622];   // (no bright red: an upright red reads as brick)
    let seed = Math.abs(Math.floor(x * 73 + z * 31)) + 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 4; i++) {
      const y = 0.08 + i * 0.52;
      { const [px, pz] = at(0, 0); b.box(w - 0.1, 0.04, 0.38, px, y, pz, WOOD, ry); }
      // (along the board: a run of books, now and then a gap, a box, or one lying flat)
      let lx = -w / 2 + 0.1;
      while (lx < w / 2 - 0.14) {
        const r = rnd();
        if (r < 0.08) { lx += 0.12; continue; }
        if (r < 0.16) { const bw = 0.22, [px, pz] = at(lx + bw / 2, 0.02); b.box(bw, 0.16, 0.26, px, y + 0.1, pz, 0x7a5a3a, ry); lx += bw + 0.03; continue; }
        if (r < 0.22) { const [px, pz] = at(lx + 0.14, 0.02); b.box(0.28, 0.05, 0.22, px, y + 0.045, pz, COLS[Math.floor(rnd() * COLS.length)], ry); b.box(0.26, 0.05, 0.2, px, y + 0.095, pz, COLS[Math.floor(rnd() * COLS.length)], ry); lx += 0.32; continue; }
        const bw = 0.04 + rnd() * 0.05, bh = 0.24 + rnd() * 0.16, [px, pz] = at(lx + bw / 2, 0.02 + rnd() * 0.03);
        b.box(bw, bh, 0.24 + rnd() * 0.06, px, y + 0.02 + bh / 2, pz, COLS[Math.floor(rnd() * COLS.length)], ry);
        lx += bw + 0.004;
      }
    }
  },

  hearth(b, x, z, ry = 0) {
    b.box(1.8, 1.2, 0.8, x, 0.6, z, 0x6e665e, ry, 0.05);
    b.box(1.2, 0.8, 0.6, x + Math.sin(ry) * 0.12, 0.4, z + Math.cos(ry) * 0.12, 0x1a1512, ry);
    b.box(2.0, 0.14, 0.95, x, 1.25, z, 0x5a4e44, ry);
    b.box(1.0, 1.9, 0.6, x - Math.sin(ry) * 0.1, 2.3, z - Math.cos(ry) * 0.1, 0x6e665e, ry, 0.05);
  },
  cart(b, x, z, ry = 0) {
    const c = Math.cos(ry), s = Math.sin(ry);
    b.box(1.5, 0.12, 2.6, x, 0.75, z, 0x7a5a3a, ry);
    b.box(1.5, 0.5, 0.08, x + 1.26 * s, 1.0, z + 1.26 * c, 0x6a4a2e, ry);
    b.box(1.5, 0.5, 0.08, x - 1.26 * s, 1.0, z - 1.26 * c, 0x6a4a2e, ry);
    b.box(0.08, 0.5, 2.6, x + 0.71 * c, 1.0, z - 0.71 * s, 0x6a4a2e, ry);
    b.box(0.08, 0.5, 2.6, x - 0.71 * c, 1.0, z + 0.71 * s, 0x6a4a2e, ry);
    for (const sd of [-1, 1]) b.add(new THREE.CylinderGeometry(0.5, 0.5, 0.1, 12), 0x4a3526, x + sd * 0.82 * c, 0.5, z - sd * 0.82 * s, 0, ry, Math.PI / 2);
    b.box(0.1, 0.1, 1.6, x + 1.9 * s + 0.3 * c, 0.6, z + 1.9 * c - 0.3 * s, 0x5a4030, ry);
    b.box(0.1, 0.1, 1.6, x + 1.9 * s - 0.3 * c, 0.6, z + 1.9 * c + 0.3 * s, 0x5a4030, ry);
  },
  // a pile of logs, rows of four and three laid alternately, as high as it takes — real logs, bark and sawn ends
  logPile(x, z, n = 6, ry = 0, y = 0) {
    const L = [];
    let k = 0;
    for (let row = 0; k < n; row++) for (let i = 0, per = row % 2 ? 3 : 4; i < per && k < n; i++, k++) {
      const ox = (i - (per - 1) / 2) * 0.34;
      L.push({ x: ox, y: y + 0.16 + row * 0.29, z: 0, len: 2.2, r: 0.16, dir: "z" });
    }
    const m = makeLogs(L, k * 7 + 3); m.position.set(x, 0, z); m.rotation.y = ry;
    return m;
  },
};

// ---------------------------------------------------------------------------
//  logs: bark round the sides, sawn ends with their growth rings
// ---------------------------------------------------------------------------
// Both painted once, in code. A log is a cylinder whose side takes the bark
// (the furrows run along its length) and whose two ends take the end grain.
let _logMats = null;
function paint(size, fn) { const c = document.createElement("canvas"); c.width = c.height = size; fn(c.getContext("2d"), size); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
// (a birch's logs are white: their own bark and their own pale ends)
const _logMatsK = {};
// (the logs as photographed, CC0: Poly Haven's pine bark round the sides — its colour, its normal map and its roughness
//  — and ambientCG's sawn rounds for the ends, two of them, each with its ring of bark; see tools/make_logtex.py. A log's
//  ends are one round or the other, by the log)
let _logReal = null;
function logTex(name, srgb = true, wrap = false) {
  const t = new THREE.TextureLoader().load("art/tex/" + name + ".jpg");
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (wrap) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 1.6); }
  t.userData.shared = true; return t;
}
function logReal() {
  if (_logReal) return _logReal;
  if (typeof document === "undefined") return null;
  const side = new THREE.MeshStandardMaterial({ map: logTex("log_bark", true, true), normalMap: logTex("log_bark_n", false, true), roughnessMap: logTex("log_bark_r", false, true), roughness: 1, normalScale: new THREE.Vector2(1.4, 1.4) });
  side.userData.surface = "none";
  const caps = ["a", "b"].map(k => { const m = new THREE.MeshStandardMaterial({ map: logTex("log_end_" + k), normalMap: logTex("log_end_" + k + "_n", false), roughness: 0.82 }); m.userData.surface = "none"; return [side, m, m]; });
  return (_logReal = caps);
}
export function logMats(kind, v = 0) {
  if (kind === "birch") return _logMatsK.birch || (_logMatsK.birch = birchLogMats());
  // (in the fire: the bark charred black, the cut ends glowing)
  if (kind === "char") { const R = logReal(); if (R) return _logMatsK.char || (_logMatsK.char = (() => {
    const side = R[0][0].clone(); side.color = new THREE.Color(0x2c2622); side.roughness = 1;
    // (the ends glowing unevenly, along their rings and cracks, as a burning end does — not a flat orange disc)
    const end = R[0][1].clone(); end.color = new THREE.Color(0x1e1612); end.emissive = new THREE.Color(0xe8581c); end.emissiveMap = end.map; end.emissiveIntensity = 0.6;
    return [side, end, end]; })()); }
  { const R = logReal(); if (R) return R[v & 1]; }
  if (_logMats) return _logMats;
  const r = rng(77);
  const bark = paint(256, (g, S) => {
    g.fillStyle = "#5e422c"; g.fillRect(0, 0, S, S);
    // furrows along the log, lighter ridges between, and here and there a crack across
    for (let i = 0; i < 70; i++) {
      const x = r() * S, w = 2 + r() * 7, l = r() < 0.5 ? 0.28 : 0.1;
      g.fillStyle = r() < 0.55 ? `rgba(30,18,10,${0.25 + r() * 0.35})` : `rgba(150,118,84,${l})`;
      g.beginPath(); g.moveTo(x, 0);
      for (let y = 0; y <= S; y += 16) g.lineTo(x + Math.sin(y * 0.05 + i) * 3 + (r() - 0.5) * 3, y);
      for (let y = S; y >= 0; y -= 16) g.lineTo(x + w + Math.sin(y * 0.05 + i) * 3, y);
      g.fill();
    }
    for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(25,15,8,${0.3 + r() * 0.3})`; g.fillRect(r() * S, r() * S, 6 + r() * 16, 1.5 + r() * 1.5); }
    for (let i = 0; i < 1800; i++) { g.fillStyle = `rgba(${r() < 0.5 ? "0,0,0" : "200,170,130"},${r() * 0.12})`; g.fillRect(r() * S, r() * S, 1, 2 + r() * 3); }
  });
  bark.wrapS = bark.wrapT = THREE.RepeatWrapping; bark.repeat.set(2, 2);
  const end = paint(256, (g, S) => {
    const c = S / 2;
    const grd = g.createRadialGradient(c, c, 4, c, c, c);
    grd.addColorStop(0, "#c49a64"); grd.addColorStop(0.75, "#d9b47e"); grd.addColorStop(0.88, "#c79a60"); grd.addColorStop(0.9, "#4a3322"); grd.addColorStop(1, "#3a281a");
    g.fillStyle = grd; g.fillRect(0, 0, S, S);
    // growth rings, a little off round, closer toward the bark
    for (let k = 1; k < 22; k++) {
      const rad = c * 0.86 * Math.pow(k / 22, 0.8);
      g.strokeStyle = `rgba(120,78,40,${0.25 + r() * 0.3})`; g.lineWidth = 1 + r() * 1.4;
      g.beginPath(); for (let a = 0; a <= 64; a++) { const t = a / 64 * Math.PI * 2, q = rad * (1 + Math.sin(t * 3 + k) * 0.02); a ? g.lineTo(c + Math.cos(t) * q, c + Math.sin(t) * q) : g.moveTo(c + Math.cos(t) * q, c + Math.sin(t) * q); } g.stroke();
    }
    // the pith, and a check or two splitting out from it
    g.fillStyle = "#7a5230"; g.beginPath(); g.arc(c, c, 3, 0, 7); g.fill();
    g.strokeStyle = "rgba(60,36,18,0.7)"; g.lineWidth = 1.5;
    for (let i = 0; i < 2; i++) { const t = r() * 7; g.beginPath(); g.moveTo(c, c); g.lineTo(c + Math.cos(t) * c * 0.6, c + Math.sin(t) * c * 0.6); g.stroke(); }
  });
  const side = new THREE.MeshStandardMaterial({ map: bark, roughness: 0.95 });
  const cap = new THREE.MeshStandardMaterial({ map: end, roughness: 0.85 });
  bark.userData.shared = end.userData.shared = true;
  return (_logMats = [side, cap, cap]);
}
function birchLogMats() {
  const r = rng(91);
  const bark = paint(256, (g, S) => {
    g.fillStyle = "#ece8de"; g.fillRect(0, 0, S, S);
    // the black marks across the white: lenticels in dashes, and a dark knot or two where branches were
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(28,26,24,${0.45 + r() * 0.45})`; g.fillRect(r() * S, r() * S, 1.5 + r() * 2.5, 6 + r() * 22); }
    for (let i = 0; i < 4; i++) { const x = r() * S, y = r() * S, w = 8 + r() * 12; g.fillStyle = "rgba(34,30,28,0.85)"; g.beginPath(); g.moveTo(x, y - w); g.lineTo(x + w * 0.6, y); g.lineTo(x, y + w); g.lineTo(x - w * 0.6, y); g.fill(); }
    for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${r() < 0.5 ? "120,115,105" : "255,255,250"},${r() * 0.18})`; g.fillRect(r() * S, r() * S, 2 + r() * 3, 1); }
  });
  bark.wrapS = bark.wrapT = THREE.RepeatWrapping; bark.repeat.set(2, 2);
  const end = paint(256, (g, S) => {
    const c = S / 2, grd = g.createRadialGradient(c, c, 4, c, c, c);
    grd.addColorStop(0, "#d8c49e"); grd.addColorStop(0.8, "#efe2c4"); grd.addColorStop(0.9, "#e6d8b8"); grd.addColorStop(0.93, "#f2efe8"); grd.addColorStop(1, "#d8d4ca");
    g.fillStyle = grd; g.fillRect(0, 0, S, S);
    for (let k = 1; k < 18; k++) { const rad = c * 0.86 * Math.pow(k / 18, 0.8); g.strokeStyle = `rgba(170,140,100,${0.15 + r() * 0.2})`; g.lineWidth = 1 + r(); g.beginPath(); g.arc(c, c, rad, 0, 7); g.stroke(); }
    g.fillStyle = "#a07a50"; g.beginPath(); g.arc(c, c, 3, 0, 7); g.fill();
  });
  bark.userData.shared = end.userData.shared = true;
  const side = new THREE.MeshStandardMaterial({ map: bark, roughness: 0.8 }), cap = new THREE.MeshStandardMaterial({ map: end, roughness: 0.85 });
  return [side, cap, cap];
}
// (a log as a log is: not a turned post, but thicker at its butt end, uneven in its girth, swelling at a knot or two;
//  the cut ends follow its outline. The bark and end-grain textures lie on it as before)
const LOG_GEO = (() => {
  const g = new THREE.CylinderGeometry(1, 1, 1, 20, 12), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x);
    let k = 1 + 0.035 * Math.sin(3 * a + y * 4) + 0.022 * Math.sin(5 * a - y * 9 + 1) + 0.012 * Math.sin(9 * a + 2);
    k += 0.05 * Math.exp(-((y - 0.18) ** 2) * 160) * Math.max(0, Math.cos(a - 1.2)) + 0.04 * Math.exp(-((y + 0.27) ** 2) * 200) * Math.max(0, Math.cos(a + 2));
    k *= 1.05 - (y + 0.5) * 0.1;
    // (and no trunk grows quite straight: a gentle sweep along it, the sawn ends left square)
    p.setXYZ(i, x * k + 0.22 * (1 - 4 * y * y) + 0.06 * Math.sin(y * 9), y, z * k);
  }
  g.computeVertexNormals(); g._shared = true; return g;
})();
// many logs in one draw: [{x,y,z,len,r,dir:"x"|"z"}], each a touch uneven
// ---- a stump: no two alike, and each kind its own. A spruce's (the brown fir) dark red-brown and scaly, its roots
// spread shallow; a pine's thick-plated, grey at the foot and fox-orange above, the cut face warm and beaded with resin,
// a few stout roots going down; a birch's slim and low, white with black marks, its bark peeling in curls at the cut,
// the face pale and often gone dark at the heart. Each from a seed, so the same tree leaves the same stump ----
const RING_TEX = {}, BARK_TEX = {};
const STUMP_KIND = {
  spruce: { face: "#d8b884", ring: [120, 78, 40], rim: "#33251b", r: 0.24, h: [0.22, 0.6], roots: [3, 6], rootK: 1.0 },
  pine:   { face: "#e2b676", ring: [150, 92, 40], rim: "#33251b", r: 0.26, h: [0.3, 0.7], roots: [2, 4], rootK: 1.25, resin: true },
  birch:  { face: "#efe2c4", ring: [180, 150, 110], rim: "#f2efe8", r: 0.17, h: [0.15, 0.42], roots: [2, 4], rootK: 0.8, curls: true, rot: 0.55 },
  oak:    { face: "#d4b07a", ring: [130, 90, 50], rim: "#33251b", r: 0.34, h: [0.3, 0.6], roots: [4, 6], rootK: 1.35 },
  acacia: { face: "#caa070", ring: [140, 90, 50], rim: "#33251b", r: 0.17, h: [0.2, 0.45], roots: [2, 3], rootK: 0.9 },
  jungle: { face: "#e0c290", ring: [150, 110, 70], rim: "#33251b", r: 0.46, h: [0.4, 0.9], roots: [5, 7], rootK: 1.9 },
  palm:   { face: "#c8b28a", ring: [150, 130, 100], rim: "#4e4536", r: 0.15, h: [0.3, 0.6], roots: [0, 0], rootK: 0.6 },
  scrub:  { face: "#c0a274", ring: [130, 100, 70], rim: "#5a4a38", r: 0.07, h: [0.08, 0.16], roots: [0, 0], rootK: 0.5 },
};
function ringTex(v, kind) {
  const key = kind + v; if (RING_TEX[key]) return RING_TEX[key];
  const K = STUMP_KIND[kind] || STUMP_KIND.spruce;
  let sd = v * 9301 + 49297 + kind.length * 77; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d");
  const cx = 64 + (rnd() - 0.5) * 18, cy = 64 + (rnd() - 0.5) * 18;
  x.fillStyle = K.face; x.fillRect(0, 0, 128, 128);
  // the rings, each year its own width, dark latewood between pale
  let r = 2 + rnd() * 3; const n = 14 + Math.floor(rnd() * 16), [R, Gc, B] = K.ring;
  for (let i = 0; i < n && r < 92; i++) { x.strokeStyle = `rgba(${R + rnd() * 30},${Gc + rnd() * 20},${B + rnd() * 15},${(kind === "birch" ? 0.25 : 0.45) + rnd() * 0.35})`; x.lineWidth = 0.8 + rnd() * 1.4; x.beginPath(); x.ellipse(cx, cy, r, r * (0.92 + rnd() * 0.12), rnd(), 0, Math.PI * 2); x.stroke(); r += 2 + rnd() * 4.5; }
  // the heart: darker; in a birch, often rotten through
  const heart = kind === "birch" && rnd() < (K.rot || 0) ? 26 + rnd() * 14 : 14;
  const g = x.createRadialGradient(cx, cy, 0, cx, cy, heart); g.addColorStop(0, kind === "birch" && heart > 20 ? "rgba(70,44,26,0.9)" : "rgba(110,64,30,0.7)"); g.addColorStop(1, "rgba(110,64,30,0)"); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  // a pine's resin, welling up in amber beads
  if (K.resin) for (let k = 0; k < 5 + rnd() * 6; k++) { const a = rnd() * 6.28, d = 20 + rnd() * 38; x.fillStyle = `rgba(${200 + rnd() * 40},${140 + rnd() * 40},40,0.85)`; x.beginPath(); x.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 1.5 + rnd() * 2.5, 0, 6.28); x.fill(); }
  x.strokeStyle = "rgba(50,30,15,0.8)"; x.lineWidth = 1.5;
  for (let k = 0, m = Math.floor(rnd() * 3); k < m; k++) { const a = rnd() * Math.PI * 2, l = 25 + rnd() * 35; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a) * l, cy + Math.sin(a) * l); x.stroke(); }
  x.strokeStyle = "rgba(90,60,30,0.22)"; x.lineWidth = 2;
  for (let k = 0; k < 6; k++) { const yy = 20 + rnd() * 88; x.beginPath(); x.moveTo(0, yy); x.lineTo(128, yy + (rnd() - 0.5) * 20); x.stroke(); }
  // the bark round the edge: a pine's thick, a birch's thin and white
  x.strokeStyle = K.rim; x.lineWidth = kind === "pine" ? 10 : kind === "birch" ? 4 : 7; x.beginPath(); x.arc(64, 64, 61, 0, Math.PI * 2); x.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return RING_TEX[key] = t;
}
// the bark, wrapped round the stump
function barkTex(kind, v) {
  const key = kind + v; if (BARK_TEX[key]) return BARK_TEX[key];
  let sd = v * 7919 + 104729 + kind.length * 31; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const c = document.createElement("canvas"); c.width = 256; c.height = 128; const x = c.getContext("2d");
  if (kind === "birch") {
    x.fillStyle = "#ebe7dd"; x.fillRect(0, 0, 256, 128);
    // grey shading and the black marks across: the lenticels, and dark diamonds where branches were
    for (let k = 0; k < 60; k++) { x.fillStyle = `rgba(30,28,26,${0.5 + rnd() * 0.4})`; x.fillRect(rnd() * 256, rnd() * 128, 4 + rnd() * 18, 1 + rnd() * 2); }
    for (let k = 0; k < 3; k++) { const px = rnd() * 256, py = 30 + rnd() * 98, w = 10 + rnd() * 16; x.fillStyle = "rgba(34,30,28,0.9)"; x.beginPath(); x.moveTo(px - w, py); x.lineTo(px, py - w * 0.6); x.lineTo(px + w, py); x.lineTo(px, py + w * 0.6); x.fill(); }
    // (darker and rougher at the very foot)
    const gr = x.createLinearGradient(0, 128, 0, 80); gr.addColorStop(0, "rgba(40,36,32,0.75)"); gr.addColorStop(1, "rgba(40,36,32,0)"); x.fillStyle = gr; x.fillRect(0, 0, 256, 128);
  } else if (kind === "pine") {
    // plates of bark between deep furrows: grey-brown at the foot, fox-orange higher up
    const gr = x.createLinearGradient(0, 128, 0, 0); gr.addColorStop(0, "#5e4a3c"); gr.addColorStop(0.6, "#7a5038"); gr.addColorStop(1, "#b0602e"); x.fillStyle = gr; x.fillRect(0, 0, 256, 128);
    for (let k = 0; k < 40; k++) { const px = rnd() * 256, py = rnd() * 128, w = 12 + rnd() * 22, h = 8 + rnd() * 18; x.fillStyle = `rgba(${150 + rnd() * 60},${80 + rnd() * 40},${40 + rnd() * 20},${0.35 + rnd() * 0.3})`; x.fillRect(px, py, w, h); }
    x.strokeStyle = "rgba(30,18,10,0.85)"; x.lineWidth = 2.5;
    for (let k = 0; k < 18; k++) { let px = rnd() * 256; x.beginPath(); x.moveTo(px, 128); for (let y = 128; y > 0; y -= 12) { px += (rnd() - 0.5) * 8; x.lineTo(px, y); } x.stroke(); }
  } else if (kind === "palm") {
    // a palm's: grey-brown, ringed round where the old fronds fell
    x.fillStyle = "#8a7a62"; x.fillRect(0, 0, 256, 128);
    for (let y = 4; y < 128; y += 9 + rnd() * 4) { x.fillStyle = `rgba(60,50,38,${0.4 + rnd() * 0.3})`; x.fillRect(0, y, 256, 2 + rnd() * 2); }
  } else if (kind === "oak" || kind === "jungle" || kind === "acacia") {
    // grey and deep-ridged (an oak's), smoother and paler (the rain forest's), rough and dark (the acacia's)
    x.fillStyle = kind === "jungle" ? "#8a867a" : kind === "acacia" ? "#4e4034" : "#5a524a"; x.fillRect(0, 0, 256, 128);
    x.strokeStyle = kind === "jungle" ? "rgba(60,58,50,0.35)" : "rgba(28,24,20,0.7)"; x.lineWidth = kind === "jungle" ? 1.5 : 3;
    for (let k = 0; k < 22; k++) { let px = rnd() * 256; x.beginPath(); x.moveTo(px, 128); for (let y = 128; y > 0; y -= 10) { px += (rnd() - 0.5) * 10; x.lineTo(px, y); } x.stroke(); }
  } else {
    // a spruce's: dark red-brown, in small round scales
    x.fillStyle = "#4e3626"; x.fillRect(0, 0, 256, 128);
    for (let k = 0; k < 220; k++) { const px = rnd() * 256, py = rnd() * 128; x.fillStyle = rnd() < 0.5 ? `rgba(110,70,46,${0.4 + rnd() * 0.4})` : `rgba(30,20,14,${0.35 + rnd() * 0.4})`; x.beginPath(); x.ellipse(px, py, 3 + rnd() * 5, 2 + rnd() * 3, rnd(), 0, 6.28); x.fill(); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping;
  return BARK_TEX[key] = t;
}
// what's left of the tree is the tree's own trunk: as thick as it was where the axe went through, the same nine
// facets turned the same way, and the same bark — the trunk's own material, not a stump's guess at one. (Each kind's
// trunk in the forest: the one trunk shape, widened by the first number and stood up by the second times its height)
const TRUNK_SHAPE = { spruce: [1.1, 0.55], pine: [1.0, 0.9], birch: [0.5, 0.78], oak: [1.45, 0.46], acacia: [0.65, 0.62], jungle: [1.35, 0.88], palm: [0.62, 1] };
const _stumpBark = {};
function stumpBark(kind) {
  const src = kind === "birch" ? TREE.birchMat : kind === "palm" ? TREE.palmTrunkMat : TREE.trunkMat;
  return _stumpBark[kind] ??= (m => src === TREE.trunkMat ? addBark(m) : src === TREE.birchMat ? addBark(m, true) : m)(addDetail(new THREE.MeshStandardMaterial({ color: src.color.clone(), roughness: src.roughness, vertexColors: true }), { ...src.userData.detail }));
}
// (the trunk's shading: darker at its foot, as the tree's own vertex colours have it)
function trunkShade(geo, y0, span) {
  const p = geo.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const k = 0.62 + Math.max(0, Math.min(1, (p.getY(i) + y0) / span)) * 0.45; c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = k; }
  geo.setAttribute("color", new THREE.BufferAttribute(c, 3));
  return geo;
}
export function makeStump(t, kind = "spruce") {
  if (!STUMP_KIND[kind]) kind = "spruce";
  const K = STUMP_KIND[kind], TS = TRUNK_SHAPE[kind];
  let sd = Math.abs(Math.floor((t.x || 0) * 73.1 + (t.z || 0) * 191.7)) + 11; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const big = Math.max(0.6, Math.min(1.6, (t.h || 10) / 10));
  const h = K.h[0] + rnd() * (K.h[1] - K.h[0]), tilt = 0.08 + rnd() * 0.3, dirA = rnd() * Math.PI * 2;
  // (the trunk's foot is 0.2 below the tree's point, the stump's 0.02: its radius where the stump stands and is cut)
  const span = TS ? (t.h || 10) * TS[1] : 1, at = y => TS ? TS[0] * (0.3 - 0.14 * Math.min(1, (y + 0.18) / span)) : K.r * big;
  const r = at(h), rb = at(0);
  const g = new THREE.Group();
  const bark = TS ? stumpBark(kind) : new THREE.MeshStandardMaterial({ map: barkTex(kind, Math.floor(rnd() * 4)), roughness: 0.95 });
  // (a pine's, a spruce's or an oak's cut face as photographed, the same sawn rounds as the logs' ends; the others painted)
  const fv = Math.floor(rnd() * 6), real = (kind === "spruce" || kind === "pine" || kind === "oak") && logReal();
  const face = real ? real[fv & 1][1] : new THREE.MeshStandardMaterial({ map: ringTex(fv, kind), roughness: 0.95 });
  const geo = new THREE.CylinderGeometry(r, rb * (TS ? 1.04 : 1.25), h, TS ? 9 : 12, 1);
  if (TS) trunkShade(geo, h / 2 + 0.18, span);
  // (the top cut on a slant, which way at random)
  const p = geo.attributes.position, cA = Math.cos(dirA), sA = Math.sin(dirA);
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setY(i, p.getY(i) + Math.tan(tilt) * (p.getX(i) * cA + p.getZ(i) * sA));
  geo.computeVertexNormals();
  const trunk = new THREE.Mesh(geo, [bark, face, bark]); trunk.position.y = h / 2; trunk.castShadow = trunk.receiveShadow = true; g.add(trunk);
  const topAt = (lx, lz) => h / 2 + Math.tan(tilt) * (lx * cA + lz * sA);
  // the hinge: torn fibres standing up along the high side, where it broke as it went over
  const pale = new THREE.MeshStandardMaterial({ color: kind === "birch" ? 0xece0c4 : kind === "pine" ? 0xe0b070 : 0xd2b07c, roughness: 0.9, flatShading: true });
  for (let k = 0, n = 3 + Math.floor(rnd() * 5); k < n; k++) {
    const a = dirA + (rnd() - 0.5) * 1.6, rr = r * (0.35 + rnd() * 0.55), sh = (kind === "birch" ? 0.04 : 0.05) + rnd() * 0.14;
    const lx = Math.cos(a) * rr, lz = Math.sin(a) * rr;
    const sp = new THREE.Mesh(new THREE.ConeGeometry(0.01 + rnd() * 0.016, sh, 4), pale);
    sp.position.set(lx, topAt(lx, lz) + sh / 2 - 0.01, lz); sp.rotation.set((rnd() - 0.5) * 0.4, rnd() * 3, (rnd() - 0.5) * 0.4); trunk.add(sp);
  }
  // a birch's bark, peeling back in curls at the cut
  if (K.curls) {
    const white = new THREE.MeshStandardMaterial({ color: 0xf0ece2, roughness: 0.7, side: THREE.DoubleSide });
    for (let k = 0, n = 2 + Math.floor(rnd() * 3); k < n; k++) {
      const a = rnd() * 6.28, lx = Math.cos(a) * r, lz = Math.sin(a) * r;
      const cu = new THREE.Mesh(new THREE.CylinderGeometry(0.018 + rnd() * 0.012, 0.018, 0.05 + rnd() * 0.05, 8, 1, true, 0, Math.PI * 1.4), white);
      cu.position.set(lx * 1.02, topAt(lx, lz) - 0.03, lz * 1.02); cu.rotation.set(Math.PI / 2, -a, 0); trunk.add(cu);
    }
  }
  // a pine's resin, run down the bark from the cut in a drip or two
  if (K.resin) {
    const amber = new THREE.MeshStandardMaterial({ color: 0xd8902a, roughness: 0.25, metalness: 0.1, transparent: true, opacity: 0.85 });
    for (let k = 0, n = 1 + Math.floor(rnd() * 3); k < n; k++) {
      const a = rnd() * 6.28, lx = Math.cos(a) * r * 1.03, lz = Math.sin(a) * r * 1.03, len = 0.05 + rnd() * 0.1;
      const dr = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, len, 3, 6), amber); dr.position.set(lx, topAt(lx, lz) - len / 2 - 0.02, lz); trunk.add(dr);
    }
  }
  // the roots: swells running out and down into the ground — a spruce's many and shallow, a pine's few and stout
  const rootM = bark;
  for (let k = 0, n = K.roots[0] + Math.floor(rnd() * (K.roots[1] - K.roots[0] + 1)); k < n; k++) {
    const a = k / n * Math.PI * 2 + rnd() * 0.8, L = r * (0.8 + rnd() * 0.7) * K.rootK;
    // (rounded, not a spike: blunt where it dives into the ground, smooth-sided, drawn as the bark is)
    const rgeo = new THREE.CylinderGeometry(r * 0.07 * K.rootK, r * (0.42 + rnd() * 0.18) * K.rootK, L, 12, 3); if (TS) trunkShade(rgeo, -1, 1);
    { const rp = rgeo.attributes.position; for (let i = 0; i < rp.count; i++) { const y = rp.getY(i) / L + 0.5, k = 1 - 0.35 * y * (1 - y) * 4 * 0.5; rp.setX(i, rp.getX(i) * k); rp.setZ(i, rp.getZ(i) * k); } rgeo.computeVertexNormals(); }
    const rt = new THREE.Mesh(rgeo, rootM);
    // (the cone's tip turned out along the ground and a little down into it, its thick end against the trunk)
    rt.rotation.order = "YXZ"; rt.rotation.y = -a; rt.rotation.z = -(Math.PI / 2 + 0.18 + rnd() * 0.15); rt.scale.set(0.55, 1, 0.95);   // (flattened: a root spreads, it doesn't stand)
    rt.position.set(Math.cos(a) * (r * 0.7 + L * 0.45), 0.0, Math.sin(a) * (r * 0.7 + L * 0.45)); rt.castShadow = true; g.add(rt);
  }
  // (and, now and then, moss on the low side of a spruce or a pine)
  if (kind !== "birch" && rnd() < 0.4) { const ms = new THREE.Mesh(new THREE.SphereGeometry(r * 0.5, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x4a6a2a, { surface: "needles" })); ms.scale.set(1.3, 0.35, 1); ms.position.set(-Math.cos(dirA) * r * 0.9, 0.04, -Math.sin(dirA) * r * 0.9); g.add(ms); }
  // (turned as the tree stood, so its facets carry on where the trunk's were)
  g.rotation.y = TS && t.rot != null ? t.rot : rnd() * 6.28;
  return g;
}
export function makeLogs(list, seed = 1, kind = null) {
  const r = rng(seed), o = new THREE.Object3D();
  // (each log's place worked out first, and which of the two sawn ends it has; then a draw for each)
  const M = list.map(l => {
    o.position.set(l.x, l.y, l.z);
    // (a log lies along x or z, or stands up: "y")
    o.rotation.set(l.dir === "z" ? Math.PI / 2 : 0, l.ry || 0, l.dir === "x" ? Math.PI / 2 : 0);
    o.rotateY(r() * Math.PI * 2);   // (each turned about its own length)
    const rr = l.r * (0.88 + r() * 0.24);
    o.scale.set(rr, l.len * (0.94 + r() * 0.1), rr);
    o.updateMatrix(); return { m: o.matrix.clone(), v: r() < 0.5 ? 0 : 1 };
  });
  const two = !kind && logReal();
  const draw = sub => {
    const m = new THREE.InstancedMesh(LOG_GEO, logMats(kind, sub.length ? sub[0].v : 0), sub.length);
    sub.forEach((q, i) => m.setMatrixAt(i, q.m)); m.castShadow = true; m.receiveShadow = true; return m;
  };
  if (!two) return draw(M);
  const g = new THREE.Group();
  for (const v of [0, 1]) { const sub = M.filter(q => q.v === v); if (sub.length) g.add(draw(sub)); }
  return g;
}

// ---------------------------------------------------------------------------
//  a moored ship: a hull, two masts, furled sails
// ---------------------------------------------------------------------------
export function makeShip(len = 18, seed = 3) {
  const r = rng(seed);
  const b = new Builder();
  const w = len * 0.28, dark = 0x3a2a1e;
  b.box(w, 1.8, len * 0.8, 0, 1.2, 0, 0x5a3e28, 0, 0.05);
  // bow wedge
  b.box(w * 0.707, 1.8, w * 0.707, 0, 1.2, len * 0.4, 0x5a3e28, Math.PI / 4);
  b.box(w * 0.707, 0.25, w * 0.707, 0, 2.15, len * 0.4, dark, Math.PI / 4);
  b.box(w + 0.1, 0.25, len * 0.8, 0, 2.15, 0, dark);
  b.box(w * 0.9, 1.4, len * 0.2, 0, 2.9, -len * 0.3, 0x6a4a30); // stern castle
  b.box(w + 0.12, 0.3, len * 0.8, 0, 0.35, 0, 0x2a2622);
  for (const [mz, mh] of [[len * 0.1, len * 0.9], [-len * 0.14, len * 0.72]]) {
    b.add(new THREE.CylinderGeometry(0.12, 0.18, mh, 8), 0x6a4a30, 0, 2 + mh / 2, mz);
    for (const yf of [0.45, 0.8]) {
      b.add(new THREE.CylinderGeometry(0.07, 0.07, w * 1.8, 6), 0x6a4a30, 0, 2 + mh * yf, mz, 0, 0, Math.PI / 2);
      b.add(new THREE.CylinderGeometry(0.2, 0.2, w * 1.6, 8), 0xd8ceb4, 0, 2 + mh * yf - 0.18, mz, 0, 0, Math.PI / 2, 1, 1, 1, 0.1);
    }
  }
  b.add(new THREE.CylinderGeometry(0.08, 0.1, len * 0.5, 6), 0x6a4a30, 0, 3, len * 0.55, -1.2, 0, 0);
  const m = b.build();
  const g = new THREE.Group(); g.add(m);
  g.userData.bob = r() * 10;
  return g;
}

// ---- a horse: a cavalry remount of the 1680s, shaped rather than boxed — the deep barrel and the rounded quarters,
// the shoulder and the thigh standing out of the side, a crested neck and a long, wedge-shaped head; legs that taper
// from forearm to cannon, with knee, fetlock and pastern; the hoof. Its coat by its seed: socks and a blaze or a star,
// as no two horses are marked alike. A trooper's saddle on it, the cloth under it bordered, pistol holsters at the
// pommel, the bridle and the bit, the stirrups hanging.
// facing +Z, standing on y = 0. { root, legs: [fl, fr, bl, br], neck, gait(dt, speed), strike(), rear(), lift, falls }
// — gait goes with the pace; falls is which hooves came down this frame (for the hoofbeats); strike() throws the head
// and surges forward under a rider's blow; rear() up on its hind legs (a pike in its chest); lift is how far the
// saddle rose with it (the rider goes up too)
const HSPH = new THREE.SphereGeometry(1, 14, 10), HTAPER = {}, HCONE = new THREE.ConeGeometry(1, 1, 6), HTOR = new THREE.TorusGeometry(1, 0.16, 5, 12);
const taper = (rt, rb, seg = 10) => HTAPER[rt + "," + rb] ??= new THREE.CylinderGeometry(rt, rb, 1, seg);
let HORSE_MAT = null;
const G_T = () => performance.now() / 1000;
// a horse: the real one (models/horse.glb, a draught horse sculpted and rigged by BlueMesh, CC BY 4.0) when it's loaded —
// its coat tinted to the colour asked for, walking and galloping on its own legs as fast as the horse goes — with the
// built one's workings kept underneath it (its gaits, its rearing, the lift of the saddle, the beat of its hooves for
// the sounds), unseen; else the built one, as it always was
// (the top of its back where the saddle goes, measured on the model: its height, and how far back of its middle)
const HORSE_BACK = 1.44, HORSE_SADDLE_Z = -0.12, HORSE_COLLAR_Z = 0.33;
const GREY_MAPS = new WeakMap();
function greyMap(t) {
  if (GREY_MAPS.has(t)) return GREY_MAPS.get(t);
  const im = t.image; if (!im || !im.width || typeof document === "undefined") return t;
  const cv = document.createElement("canvas"); cv.width = im.width; cv.height = im.height;
  const c = cv.getContext("2d"); c.filter = "grayscale(1) contrast(0.85)"; c.drawImage(im, 0, 0);
  const g = new THREE.CanvasTexture(cv); g.colorSpace = t.colorSpace; g.flipY = t.flipY; g.wrapS = t.wrapS; g.wrapT = t.wrapT;
  GREY_MAPS.set(t, g); return g;
}
export function makeHorse(coat = 0x6a4428, seed = 1, opts = {}) {
  const H = makeBuiltHorse(coat, seed, opts), m = modelCopy("horse");
  if (!m || !m.animations.length) return H;
  H.root.traverse(o => { if (o.isMesh) o.visible = false; });
  const bod = H.root.children[0];
  bod.add(m.scene); H.model = m.scene;
  // (the coat: the sculpt is a chestnut; any other colour is that, tinted)
  // (a grey or a white is no tint of a chestnut: its coat is the same hair, the colour taken out, and then lightened)
  const want = new THREE.Color(coat), base = new THREE.Color(0x8a5232), hsl = want.getHSL({}), grey = hsl.s < 0.18;
  const tint = grey ? new THREE.Color(1, 1, 1).multiplyScalar(Math.min(2.2, 0.6 + hsl.l * 2.4)).multiply(want.clone().multiplyScalar(1 / Math.max(want.r, want.g, want.b, 0.01)))
    : (() => { const w = want.clone().convertLinearToSRGB(), b0 = base.clone().convertLinearToSRGB(), t = new THREE.Color(Math.min(1.5, w.r / b0.r), Math.min(1.5, w.g / b0.g), Math.min(1.5, w.b / b0.b)); return t.convertSRGBToLinear(); })();
  m.scene.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); if (grey && o.material.map) o.material.map = greyMap(o.material.map); o.material.color.multiply(tint); o.castShadow = true; o.receiveShadow = true; } });
  // (a riding horse's tack — the cloth and the saddle on its back; a draught horse's is its collar and traces, in the cart)
  if (!opts.draught) {
    const cloth = [0x7a2a22, 0x2a3a5a, 0x2a4a32, 0x6a5a2a][seed % 4];
    const tack = new THREE.Group(), cm = mat(cloth, { surface: "cloth", roughness: 0.95 }), lm = mat(0x3a2416, { surface: "none", roughness: 0.7 });
    // (the cloth a thin blanket over the back, just wider than the saddle; the saddle on it, high at the pommel and the
    //  cantle; the stirrup leathers down each side)
    // (the cloth hangs: over the back and down each flank, a bordered edge along the bottom — a flat dome laid on the
    //  back stood out past the horse's sides like a plate)
    const BL = 0.62, bg = new THREE.CylinderGeometry(0.24, 0.24, BL, 22, 1, true, Math.PI / 2 - 0.12, Math.PI + 0.24); bg.rotateX(Math.PI / 2);
    const cmD = mat(cloth, { surface: "cloth", roughness: 0.95, side: THREE.DoubleSide }), tm = mat(0xb89048, { surface: "cloth", roughness: 0.8, side: THREE.DoubleSide });
    const blanket = new THREE.Mesh(bg, cmD); blanket.scale.set(1.0, 1.25, 1.0); blanket.position.set(0, HORSE_BACK - 0.285, HORSE_SADDLE_Z - 0.02); tack.add(blanket);
    for (const t0 of [Math.PI / 2 - 0.12, Math.PI * 1.5 + 0.04]) { const tg = new THREE.CylinderGeometry(0.243, 0.243, BL + 0.01, 3, 1, true, t0, 0.08); tg.rotateX(Math.PI / 2); const tr = new THREE.Mesh(tg, tm); tr.scale.copy(blanket.scale); tr.position.copy(blanket.position); tack.add(tr); }
    const seat = new THREE.Mesh(new THREE.SphereGeometry(0.2, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2), lm); seat.scale.set(0.95, 0.38, 1.35); seat.position.set(0, HORSE_BACK - 0.03, HORSE_SADDLE_Z); tack.add(seat);
    for (const z of [0.24, -0.25]) { const r = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 6), lm); r.scale.set(1.6, 0.8, 0.6); r.position.set(0, HORSE_BACK + 0.04, HORSE_SADDLE_Z + z); tack.add(r); }
    for (const sd of [-1, 1]) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.4, 0.03), lm); st.position.set(sd * 0.27, HORSE_BACK - 0.27, HORSE_SADDLE_Z + 0.05); st.rotation.z = sd * 0.12; tack.add(st); }
    tack.traverse(o => { if (o.isMesh) o.castShadow = true; });
    bod.add(tack);
  } else {
    // (a cart horse's harness: the stuffed leather collar round the base of its neck, the wooden hames along it, and the
    //  traces from the hames back along its sides to the cart)
    const tack = new THREE.Group(), lm = mat(0x3a2416, { surface: "none", roughness: 0.75 }), wm = mat(0x6a4a2a, { surface: "wood" });
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.065, 10, 22), lm); collar.scale.set(1, 1.35, 1); collar.position.set(0, HORSE_BACK - 0.02, HORSE_COLLAR_Z); collar.rotation.x = -0.8; tack.add(collar);
    for (const sd of [-1, 1]) {
      const hame = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.7, 6), wm); hame.position.set(sd * 0.27, HORSE_BACK - 0.02, HORSE_COLLAR_Z + 0.03); hame.rotation.x = -0.8; tack.add(hame);
      const trace = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.045, 1.5), lm); trace.position.set(sd * 0.3, HORSE_BACK - 0.33, HORSE_COLLAR_Z - 0.78); trace.rotation.x = -0.05; tack.add(trace);
    }
    tack.traverse(o => { if (o.isMesh) o.castShadow = true; });
    bod.add(tack);
  }
  const mix = new THREE.AnimationMixer(m.scene), act = {};
  for (const c of m.animations) act[c.name] = mix.clipAction(c);
  let cur = null;
  const play = (n, ts) => { const a = act[n] || act.Walk; if (!a) return; if (a !== cur) { a.reset().play(); if (cur) a.crossFadeFrom(cur, 0.3, false); for (const o of Object.values(act)) if (o !== a && o !== cur) o.stop(); cur = a; } a.timeScale = ts; };
  const gait = H.gait;
  H.gait = (dt, speed) => {
    const ph = gait(dt, speed);
    // (its walk is made for a metre and a bit a second, its gallop for about eight)
    if (speed < 0.25) play("Idle", 1); else if (speed < 5) play("Walk", Math.max(0.5, Math.min(3, speed / 1.2))); else play("Run", Math.max(0.6, Math.min(1.8, speed / 8)));
    mix.update(dt);
    return ph;
  };
  return H;
}
function makeBuiltHorse(coat = 0x6a4428, seed = 1, { draught = false } = {}) {
  HORSE_MAT ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0 });
  const rr = (() => { let s = (Math.imul(seed + 7, 2654435761) ^ 0x9e3779b9) >>> 0; const f = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; for (let i = 0; i < 4; i++) f(); return f; })();
  const c = new THREE.Color(coat), hide = coat;
  // (the mane, tail and lower legs: black on a bay, darker on the rest; a grey's go paler)
  const grey = c.r > 0.45 && Math.abs(c.r - c.b) < 0.08, bay = !grey && c.r > c.b * 1.3;
  const dark = grey ? 0xb8b4ac : bay ? 0x1c1612 : c.clone().multiplyScalar(0.55).getHex(), hoofC = 0x2a221c, white = 0xe8e2d6;
  const muz = c.clone().multiplyScalar(0.7).getHex(), leather = 0x3a2416, cloth = [0x7a2a22, 0x2a3a5a, 0x2a4a32, 0x6a5a2a][Math.floor(rr() * 4)], trim = 0xc8a050, iron = 0x6a6a68;
  const socks = [0, 1, 2, 3].map(() => rr() < 0.22), face = rr() < 0.3 ? "blaze" : rr() < 0.4 ? "star" : null;
  const parts = [];
  const B = () => { const b = new Builder(); parts.push(b); return b; };
  const e = (b, col, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) => b.add(HSPH, col, x, y, z, rx, ry, rz, sx, sy, sz);
  const cyl = (b, col, rt, rb, len, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sz = 1) => b.add(taper(rt, rb), col, x, y, z, rx, ry, rz, sx, len, sz);
  const box = (b, col, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => b.add(BOXG, col, x, y, z, rx, ry, rz, w, h, d);
  const root = new THREE.Group(), bod = new THREE.Group(); root.add(bod);
  // ---- the body ----
  const body = B();
  e(body, hide, 0, 1.2, 0, 0.27, 0.32, 0.72);                       // the barrel
  e(body, hide, 0, 1.2, 0.54, 0.25, 0.33, 0.32);                    // the chest
  e(body, hide, 0, 1.02, 0.66, 0.19, 0.17, 0.14);                   // the breast
  e(body, hide, 0, 1.42, 0.46, 0.12, 0.12, 0.3);                    // the withers
  e(body, hide, 0, 1.26, -0.5, 0.29, 0.32, 0.38);                   // the quarters
  e(body, hide, 0, 1.42, -0.52, 0.2, 0.12, 0.32);                   // the croup
  e(body, hide, 0, 1.0, -0.02, 0.23, 0.16, 0.55);                   // the belly
  for (const s of [-1, 1]) {
    e(body, hide, s * 0.15, 1.17, 0.58, 0.11, 0.27, 0.18, -0.35);   // the shoulder
    e(body, hide, s * 0.155, 1.15, -0.56, 0.13, 0.3, 0.24, 0.25);   // the thigh
  }
  e(body, dark, 0, 1.38, -0.86, 0.06, 0.07, 0.1);                   // the dock
  if (draught) {
    // a draught horse's harness: the collar round its neck, the hames on it, the traces back along its sides to the
    //  cart, the saddle-pad and the breeching over its quarters
    b_ring(body, leather, 0, 1.34, 0.74, 0.27, 0, 1.25);
    for (const s of [-1, 1]) { box(body, iron, 0.03, 0.42, 0.04, s * 0.22, 1.34, 0.76, 0, 0, s * 0.15); box(body, leather, 0.03, 0.05, 1.5, s * 0.28, 1.12, -0.1); }
    box(body, leather, 0.42, 0.06, 0.3, 0, 1.53, 0.12);
    box(body, leather, 0.62, 0.05, 0.05, 0, 1.18, -0.82);
  } else {
    // the cloth, a soldier's shabraque: over the back and down each side, bordered
    box(body, cloth, 0.36, 0.025, 0.8, 0, 1.53, -0.03);
    for (const s of [-1, 1]) {
      box(body, cloth, 0.025, 0.42, 0.8, s * 0.262, 1.33, -0.03, 0, 0, s * 0.2);
      box(body, trim, 0.03, 0.035, 0.82, s * 0.302, 1.125, -0.03, 0, 0, s * 0.2);
      // the girth, the stirrup leather and its iron
      box(body, leather, 0.025, 0.36, 0.06, s * 0.27, 1.06, 0.2, 0, 0, s * 0.25);
      box(body, leather, 0.018, 0.4, 0.035, s * 0.33, 1.3, 0.06);
      b_ring(body, iron, s * 0.335, 1.08, 0.06, 0.055);
      // the pistol holsters, either side of the pommel, under their bearskin caps
      cyl(body, leather, 0.035, 0.05, 0.3, s * 0.2, 1.48, 0.42, 0.95, 0, s * 0.35);
      e(body, 0x1a1612, s * 0.22, 1.6, 0.34, 0.06, 0.05, 0.07);
    }
    box(body, leather, 0.42, 0.025, 0.06, 0, 0.88, 0.2);              // the girth under the belly
    // the saddle: the seat, the pommel before it and the cantle behind
    box(body, leather, 0.32, 0.05, 0.5, 0, 1.565, 0.0);
    e(body, leather, 0, 1.62, 0.25, 0.12, 0.07, 0.06);
    e(body, leather, 0, 1.635, -0.25, 0.16, 0.08, 0.05);
    box(body, leather, 0.44, 0.04, 0.035, 0, 1.24, 0.86, 0, 0, 0);   // the breastplate strap
  }
  bod.add(body.build(HORSE_MAT));
  // ---- the neck and the head ----
  const neck = new THREE.Group(); neck.position.set(0, 1.38, 0.76); neck.rotation.x = -0.75; bod.add(neck);
  const nb = B();
  cyl(nb, hide, 0.12, 0.21, 0.88, 0, 0, 0.36, Math.PI / 2, 0, 0, 0.7, 1.15);
  e(nb, hide, 0, 0.11, 0.34, 0.07, 0.08, 0.42);                     // the crest
  // the mane: falling to the off side in locks
  for (let i = 0; i < 9; i++) { const z = -0.02 + i * 0.09; box(nb, dark, 0.03, 0.13 + rr() * 0.05, 0.1, 0.06, 0.13 - i * 0.004, z, 0, 0, -0.5 - rr() * 0.2); }
  for (const s of [-1, 1]) box(nb, leather, 0.012, 0.012, 0.72, s * 0.105, -0.01, 0.44);   // the reins along the neck
  neck.add(nb.build(HORSE_MAT));
  const head = new THREE.Group(); head.position.set(0, 0.0, 0.8); head.rotation.x = 1.25; neck.add(head);
  const hb = B();
  e(hb, hide, 0, 0.03, 0.04, 0.11, 0.12, 0.14);                     // the poll and the brow
  e(hb, hide, 0, -0.06, 0.06, 0.1, 0.1, 0.12);                      // the jowl
  cyl(hb, hide, 0.07, 0.1, 0.44, 0, 0, 0.27, Math.PI / 2, 0, 0, 0.95, 1.12);   // the long face
  e(hb, muz, 0, -0.02, 0.5, 0.075, 0.08, 0.09);                     // the muzzle
  for (const s of [-1, 1]) {
    e(hb, 0x120c0a, s * 0.04, 0.0, 0.57, 0.018, 0.024, 0.016);      // the nostrils
    e(hb, 0x0c0808, s * 0.098, 0.06, 0.08, 0.024, 0.026, 0.026);    // the eyes
    b_cone(hb, hide, s * 0.055, 0.17, -0.03, 0.035, 0.14, -0.25, s * 0.15);   // the ears
    box(hb, leather, 0.012, 0.022, 0.34, s * 0.102, 0.02, 0.2);     // the cheekpieces
    b_ring(hb, iron, s * 0.082, -0.06, 0.47, 0.022, Math.PI / 2);   // the bit's rings
  }
  b_ring(hb, leather, 0, 0.0, 0.37, 0.088, 0, 1.15);                // the noseband
  e(hb, dark, 0, 0.13, 0.1, 0.045, 0.03, 0.1);                      // the forelock
  if (face === "blaze") e(hb, white, 0, 0.088, 0.26, 0.032, 0.02, 0.24);
  else if (face === "star") e(hb, white, 0, 0.11, 0.1, 0.035, 0.02, 0.04);
  head.add(hb.build(HORSE_MAT));
  // ---- the tail: the dock and the hair hanging from it, in two lengths so it swings ----
  const tail = new THREE.Group(); tail.position.set(0, 1.37, -0.9); tail.rotation.x = -1.2; bod.add(tail);
  const tb = B(); cyl(tb, dark, 0.05, 0.07, 0.4, 0, 0, -0.2, -Math.PI / 2, 0, 0, 0.8, 1); tail.add(tb.build(HORSE_MAT));
  const tail2 = new THREE.Group(); tail2.position.z = -0.38; tail.add(tail2);
  const t2 = B(); cyl(t2, dark, 0.075, 0.055, 0.5, 0, 0, -0.24, -Math.PI / 2, 0, 0, 0.55, 1);   // (the hair spreading as it falls) tail2.add(t2.build(HORSE_MAT));
  // ---- the legs: forearm or gaskin hung from the shoulder or hip; then the knee or hock, the cannon, the fetlock, the
  //  pastern and the hoof ----
  const legs = [];
  [[-0.14, 0.56], [0.14, 0.56], [-0.15, -0.56], [0.15, -0.56]].forEach(([x, z], i) => {
    const front = i < 2, l = new THREE.Group(); l.position.set(x, 1.02, z); bod.add(l);
    const ub = B();
    e(ub, hide, 0, -0.06, 0, 0.085, 0.15, 0.11);
    cyl(ub, hide, 0.075, 0.048, 0.5, 0, -0.25, 0);
    if (front) e(ub, hide, 0, -0.5, 0.005, 0.052, 0.06, 0.055);    // the knee
    else e(ub, hide, 0, -0.49, -0.03, 0.05, 0.065, 0.075);          // the hock, its point behind
    l.add(ub.build(HORSE_MAT));
    const low = new THREE.Group(); low.position.y = -0.5; l.add(low);
    const lb = B(), sk = socks[i] ? white : bay ? dark : hide;
    cyl(lb, socks[i] ? white : bay ? dark : hide, 0.04, 0.037, 0.34, 0, -0.17, 0);
    e(lb, sk, 0, -0.35, -0.005, 0.048, 0.05, 0.055);                // the fetlock
    cyl(lb, sk, 0.034, 0.04, 0.09, 0, -0.41, 0.018, -0.3);          // the pastern
    cyl(lb, hoofC, 0.048, 0.062, 0.085, 0, -0.475, 0.032);          // the hoof
    low.add(lb.build(HORSE_MAT));
    l.userData.low = low; legs.push(l);
  });
  root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  // its gaits as a horse has them: a four-beat walk, a trot on the diagonals, a gallop with the hinds and then the fores
  // (fore left, fore right, hind left, hind right: when each comes down, and for how much of the stride); the stride
  // lengthens with the pace, and a hoof on the ground sweeps back exactly as fast as the horse goes over it
  const GAITS = { walk: { off: [0.25, 0.75, 0, 0.5], duty: 0.62, stride: 1.8 }, trot: { off: [0, 0.5, 0.5, 0], duty: 0.42, stride: 3.0 }, gallop: { off: [0.55, 0.65, 0, 0.1], duty: 0.3, stride: 5.6 } };
  let ph = 0, strikeT = 0, rearT = 0, ext = 0;
  const H = { root, legs, neck, lift: 0, back: 0, falls: [] };
  H.strike = () => { strikeT = 0.6; };
  // (a rear: up fast, a moment balanced at the top pawing the air, and down heavily — REAR seconds in all)
  const REAR = 1.9;
  H.rear = () => { if (rearT <= 0) rearT = REAR; };
  H.gait = (dt, speed) => {
    const g = speed < 2.6 ? GAITS.walk : speed < 6.2 ? GAITS.trot : GAITS.gallop, still = Math.min(1, speed / 0.8);
    const ph0 = ph; ph = (ph + dt * speed / g.stride) % 1;
    const A = Math.min(0.62, g.duty * g.stride / 2.0) * still;
    H.falls.length = 0;
    legs.forEach((l, i) => {
      const u = (ph + g.off[i]) % 1, u0 = (ph0 + g.off[i]) % 1, front = i < 2;
      // (a hoof down: the moment its stance begins — heard)
      if (speed > 0.5 && u < u0 && u0 > 0.5) H.falls.push(i);
      let a, fold = 0;
      if (u < g.duty) a = -A + 2 * A * (u / g.duty);
      else { const q = (u - g.duty) / (1 - g.duty), sm = q * q * (3 - 2 * q); a = A - 2 * A * sm; fold = Math.sin(q * Math.PI) * (front ? 1.2 : 0.8) * still; }
      l.rotation.x = a;
      l.userData.low.rotation.x += ((front ? fold : -fold * 0.7) - l.userData.low.rotation.x) * Math.min(1, dt * 30);
    });
    const k = Math.min(1, speed / 9);
    // (at the gallop the neck stretches out and the body rocks with each bound, rising as the fores push off)
    ext += ((g === GAITS.gallop ? 1 : 0) - ext) * Math.min(1, dt * 3);
    const beat = Math.sin(ph * Math.PI * 2 * (g === GAITS.walk ? 2 : 1));
    // a blow from the saddle: the horse surges into it, head thrown up and to the side
    strikeT = Math.max(0, strikeT - dt); const sk = Math.sin(Math.min(1, (0.6 - strikeT) / 0.6) * Math.PI) * (strikeT > 0 ? 1 : 0);
    // reared: up on the hinds and down again, the forelegs pawing
    rearT = Math.max(0, rearT - dt);
    // (how far up: up fast, eased out; held, swaying for balance; down eased in, with a jolt as the fores land)
    let rk = 0, jolt = 0; if (rearT > 0) { const u = 1 - rearT / REAR;
      rk = u < 0.2 ? 1 - (1 - u / 0.2) ** 2 : u < 0.66 ? 1 - 0.07 * (1 - Math.cos((u - 0.2) / 0.46 * Math.PI * 3)) / 2 : 1 - ((u - 0.66) / 0.34) ** 2;
      if (u > 0.94) jolt = Math.sin((u - 0.94) / 0.06 * Math.PI); }
    // up on the hinds: the body turned about the hips, not its middle — the hindquarters stay on the ground, sat back
    //  low on the hocks; (pivoting about the middle, the rump went down into the earth)
    const th = rk * 0.95, crouch = rk * 0.08, HY = 1.02, HZ = -0.56, c = Math.cos(th), sn = Math.sin(th);
    bod.rotation.x = -(beat * 0.035 * ext * still) - th - sk * 0.06;
    bod.position.y = Math.abs(beat) * 0.03 * k * still + (HY - (HY * c + HZ * sn)) - crouch - jolt * 0.06;
    bod.position.z = rk > 0 ? HZ - (-HY * sn + HZ * c) : 0;
    // (the saddle where the rearing body has it now — up, and back toward the hips — for the rider to sit in)
    const SY = 1.62, SZ = 0.02;
    H.lift = (bod.position.y + SY * c + SZ * sn - SY) + sk * 0.02; H.back = rk > 0 ? -(bod.position.z - SY * sn + SZ * c - SZ) : 0;
    if (rk > 0) {
      // (the fores folded up under the chest and striking out at the air by turns; the hinds kept under him, the hooves
      //  where they stood, bent at the hock)
      const paw = Math.max(0, Math.min(1, (rk - 0.4) / 0.6));
      legs[0].rotation.x = -1.15 * rk + Math.sin((REAR - rearT) * 9) * 0.45 * paw; legs[1].rotation.x = -1.15 * rk + Math.sin((REAR - rearT) * 9 + 2.2) * 0.45 * paw;
      legs[0].userData.low.rotation.x = 1.7 * rk - Math.max(0, Math.sin((REAR - rearT) * 9)) * 0.6 * paw; legs[1].userData.low.rotation.x = 1.7 * rk - Math.max(0, Math.sin((REAR - rearT) * 9 + 2.2)) * 0.6 * paw;
      legs[2].rotation.x = legs[3].rotation.x = th - 0.12 * rk; legs[2].userData.low.rotation.x = legs[3].userData.low.rotation.x = -0.3 * rk;
    }
    // the head nods with each stride (twice at the walk), the tail lifts and streams with the pace
    neck.rotation.x = -0.75 + ext * 0.28 * still + beat * (0.05 + 0.05 * k) * still - sk * 0.45 + rk * 0.35 + jolt * 0.15;
    neck.rotation.y = sk * 0.25;
    tail.rotation.x = -1.2 + k * 0.8 + Math.sin(ph * Math.PI * 4) * 0.08 * k + rk * 0.7;   // (reared: the tail down, clamped)
    tail2.rotation.x = -0.32 * (1 - k) + k * 0.3 + Math.sin(ph * Math.PI * 2 + 1) * 0.12 * k;
    tail2.rotation.y = Math.sin(G_T() * 0.7 + seed) * 0.08 * (1 - k);   // (swishing at the flies, standing)
    return ph;
  };
  return H;
}
const BOXG = new THREE.BoxGeometry(1, 1, 1);
// ---- a scaling ladder: two rough poles and the rungs lashed across them, long enough to reach a town's parapet. Its
//  foot at the origin, running up +Y, the rails either side along Z ----
export function makeLadder(len = 7) {
  const b = new Builder(), wood = 0x6a5236, dark = 0x4a3826;
  for (const s of [-1, 1]) b.add(taper(0.045, 0.06, 6), wood, 0, len / 2, s * 0.26, 0, 0, s * 0.012, 1, len, 1);
  for (let y = 0.35; y < len - 0.2; y += 0.36) b.add(BOXG, dark, 0, y, 0, 0, 0, 0, 0.05, 0.05, 0.56);
  const m = b.build(MAT.solid); m.castShadow = true;
  const g = new THREE.Group(); g.add(m); return g;
}
function b_ring(b, col, x, y, z, r, ry = 0, sy = 1) { b.add(HTOR, col, x, y, z, 0, ry, 0, r, r * sy, r); }
function b_cone(b, col, x, y, z, r, h, rx = 0, rz = 0) { b.add(HCONE, col, x, y, z, rx, 0, rz, r, h, r); }

// ---------------------------------------------------------------------------
//  the beasts of the wider world, built here: a body, four legs that swing at the hip and bend at the knee (named as the
//  hunt's models are, so they walk and run and graze the same), a neck and a head with what each has on it — antlers,
//  horns, a mane, a trunk and tusks, a hump; its coat, striped or spotted, and a tail. Stats in mp/fauna.js
// ---------------------------------------------------------------------------
const BEAST = {
  moose:     { col: 0x4a3426, belly: 0x3a2a1e, leg: 0x2a201a, neck: [0.5, 0.55], head: [0.42, 0.15], snout: 0.22, ears: 0.1, antlers: "palm", tail: 0.08 },
  reindeer:  { col: 0x8a7a66, belly: 0xd8d0c0, leg: 0x5a4a3a, neck: [0.4, 0.75], head: [0.3, 0.11], snout: 0.12, ears: 0.08, antlers: "branch", tail: 0.08 },
  beaver:    { col: 0x5a3a24, belly: 0x4a3020, leg: 0x2a1e14, neck: [0.08, 0.3], head: [0.16, 0.11], snout: 0.06, ears: 0.03, tail: 0.32, flatTail: 0x2a2a2a },
  wolf:      { col: 0x7a7a74, belly: 0xc8c4b8, leg: 0x6a6a64, neck: [0.25, 0.5], head: [0.24, 0.1], snout: 0.16, ears: 0.09, pointy: true, tail: 0.45, bushy: true },
  bear:      { col: 0x5a3e28, belly: 0x4a3220, leg: 0x3a2a1c, neck: [0.2, 0.35], head: [0.3, 0.17], snout: 0.12, ears: 0.06, tail: 0.06 },
  polarbear: { col: 0xeee8da, belly: 0xe0d8c8, leg: 0xe0d8c8, neck: [0.32, 0.25], head: [0.3, 0.15], snout: 0.14, ears: 0.05, tail: 0.06 },
  fox:       { col: 0xc06a2a, belly: 0xf0e8dc, leg: 0x3a2a1e, neck: [0.14, 0.5], head: [0.14, 0.07], snout: 0.1, ears: 0.07, pointy: true, tail: 0.38, bushy: true, tip: 0xf4f0e8 },
  bison:     { col: 0x4a3220, belly: 0x3a2618, leg: 0x2a1c12, neck: [0.2, -0.2], head: [0.38, 0.22], snout: 0.12, ears: 0.06, horns: "short", hump: 0.55, shaggy: 0x2e1e12, tail: 0.3 },
  horse:     { col: 0x8a6a48, belly: 0x7a5a3a, leg: 0x3a2a1e, neck: [0.62, 0.85], head: [0.5, 0.13], snout: 0.22, ears: 0.09, pointy: true, mane: 0x2a1e14, tail: 0.6 },
  lion:      { col: 0xc8a060, belly: 0xe0c890, leg: 0xb89050, neck: [0.22, 0.5], head: [0.3, 0.16], snout: 0.12, ears: 0.06, lionMane: 0x7a4a22, tail: 0.65, tuft: 0x3a2a1a },
  zebra:     { col: 0xf0f0ea, belly: 0xf4f4ee, leg: 0xf0f0ea, neck: [0.5, 0.8], head: [0.45, 0.12], snout: 0.2, ears: 0.1, pointy: true, mane: 0x1a1a1a, tail: 0.45, coat: "stripes" },
  antelope:  { col: 0xb8844a, belly: 0xf0e8d8, leg: 0xa87a44, neck: [0.4, 0.8], head: [0.28, 0.1], snout: 0.12, ears: 0.09, pointy: true, horns: "straight", tail: 0.15 },
  elephant:  { col: 0x8a8680, belly: 0x7e7a74, leg: 0x7e7a74, neck: [0.25, 0.3], head: [0.6, 0.55], snout: 0, ears: 0.6, bigEars: true, trunk: 1.4, tusks: true, tail: 0.6 },
  giraffe:   { col: 0xe0b468, belly: 0xf0dcb0, leg: 0xe8c890, neck: [1.8, 1.15], head: [0.45, 0.12], snout: 0.18, ears: 0.1, horns: "ossicones", mane: 0x7a4a22, tail: 0.7, coat: "patches" },
  camel:     { col: 0xc8a070, belly: 0xd8b888, leg: 0xb89060, neck: [0.95, 0.75], head: [0.45, 0.13], snout: 0.18, ears: 0.06, hump: 0.6, tail: 0.4 },
  kangaroo:  { col: 0xa8784e, belly: 0xd8c0a0, leg: 0x8a6040, neck: [0.25, 1.2], head: [0.24, 0.1], snout: 0.12, ears: 0.14, pointy: true, tail: 1.0, thickTail: true, upPitch: 0.75 },
  tiger:     { col: 0xd87a2a, belly: 0xf0e8d8, leg: 0xd87a2a, neck: [0.24, 0.45], head: [0.3, 0.16], snout: 0.12, ears: 0.06, tail: 0.85, coat: "stripes" },
  jaguar:    { col: 0xd8a050, belly: 0xf0e0c0, leg: 0xd8a050, neck: [0.2, 0.45], head: [0.26, 0.14], snout: 0.1, ears: 0.05, tail: 0.65, coat: "spots" },
  monkey:    { col: 0x6a5038, belly: 0xa88a6a, leg: 0x5a4030, neck: [0.06, 0.8], head: [0.13, 0.11], snout: 0.05, ears: 0.05, tail: 0.6, upPitch: 0.5 },
  capybara:  { col: 0x7a5a3a, belly: 0x6a4a30, leg: 0x5a4028, neck: [0.1, 0.3], head: [0.3, 0.15], snout: 0.1, ears: 0.04, tail: 0 },
  goat:      { col: 0x9a8a72, belly: 0xc8bca8, leg: 0x6a5e4e, neck: [0.32, 0.8], head: [0.24, 0.1], snout: 0.12, ears: 0.07, pointy: true, horns: "curved", tail: 0.08 },
  penguin:   { col: 0x1e1e22, belly: 0xf4f4f0, leg: 0xe08a2a, neck: [0, 0], head: [0.13, 0.11], snout: 0.08, beak: 0xe08a2a, ears: 0, tail: 0, upright: true },
  muskox:    { col: 0x3a2a1e, belly: 0x2e2018, leg: 0x2a1e14, neck: [0.15, 0.1], head: [0.32, 0.18], snout: 0.1, ears: 0.05, horns: "muskox", shaggy: 0x2a1c12, tail: 0.1 },
};
const _coat = {};
function coatTex(kind, base) {
  if (_coat[kind]) return _coat[kind];
  const c = document.createElement("canvas"); c.width = 256; c.height = 128; const x = c.getContext("2d");
  x.fillStyle = "#" + base.toString(16).padStart(6, "0"); x.fillRect(0, 0, 256, 128);
  const pat = BEAST[kind].coat;
  if (pat === "stripes") { x.fillStyle = "#141414"; for (let i = 0; i < 26; i++) { const px = i * 10 + Math.sin(i) * 3; x.beginPath(); x.moveTo(px, 0); x.quadraticCurveTo(px + 8, 64, px - 2, 128); x.lineTo(px + 4, 128); x.quadraticCurveTo(px + 13, 64, px + 5, 0); x.fill(); } }
  if (pat === "spots") for (let i = 0; i < 90; i++) { const px = Math.random() * 256, py = Math.random() * 128; x.strokeStyle = "#2a1a10"; x.lineWidth = 2.5; x.beginPath(); x.arc(px, py, 3 + Math.random() * 3, 0, 5.5); x.stroke(); }
  if (pat === "patches") { x.fillStyle = "#e8d8b0"; x.fillRect(0, 0, 256, 128); for (let j = 0; j < 7; j++) for (let i = 0; i < 14; i++) { x.fillStyle = "#8a4a1e"; const px = i * 19 + (j % 2) * 9, py = j * 19; x.beginPath(); x.moveTo(px + 2, py + 2); x.lineTo(px + 16, py + 3); x.lineTo(px + 15, py + 16); x.lineTo(px + 3, py + 15); x.fill(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return _coat[kind] = t;
}
export function makeBeast(kind, S) {
  const V = BEAST[kind]; if (!V || !S) return null;
  const root = new THREE.Group(), M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, ...o });
  const coatM = V.coat ? M(0xffffff, { map: coatTex(kind, V.col) }) : M(V.col), bellyM = M(V.belly), legM = V.coat === "stripes" ? coatM : M(V.leg);
  const add = (geo, mat, parent, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.set(rx, ry, rz); m.castShadow = true; parent.add(m); return m; };
  const BALL = new THREE.SphereGeometry(1, 12, 9), CYL = new THREE.CylinderGeometry(1, 1, 1, 8), CONE = new THREE.ConeGeometry(1, 1, 7);
  const r = S.r, h = S.h, len = S.len, body = new THREE.Group(); root.add(body);
  if (V.upright) {
    // (a penguin: stood up on its feet, black back and white front, flippers at its sides)
    add(BALL, coatM, body, 0, h, 0, r, h * 0.95, r * 0.9); add(BALL, bellyM, body, 0, h * 0.95, r * 0.25, r * 0.85, h * 0.85, r * 0.75);
    for (const sx of [-1, 1]) add(BALL, coatM, body, sx * r * 0.95, h * 1.05, 0, r * 0.12, h * 0.5, r * 0.35, 0, 0, sx * 0.2);
    const legs = ["legFL", "legFR", "legHL", "legHR"].map((n, i) => { const g = new THREE.Group(); g.name = n; g.position.set((i % 2 ? 1 : -1) * r * 0.4, 0.06, i < 2 ? 0.04 : -0.04); add(BALL, legM, g, 0, -0.03, 0.04, 0.05, 0.02, 0.09); root.add(g); return g; });
    void legs;
    const neck = new THREE.Group(); neck.name = "neck"; neck.position.set(0, h * 1.75, 0); root.add(neck);
    add(BALL, coatM, neck, 0, 0.04, 0.02, V.head[1], V.head[1], V.head[1]); add(CONE, M(V.beak), neck, 0, 0.04, V.head[1] + 0.04, 0.025, 0.09, 0.025, Math.PI / 2);
    return root;
  }
  if (V.upPitch) body.rotation.x = -V.upPitch * 0.45;
  // the body: the barrel of it, a paler belly under, and a hump on some
  add(BALL, coatM, body, 0, h, 0, r, r * 1.02, len + r * 0.6);
  add(BALL, bellyM, body, 0, h - r * 0.35, 0, r * 0.85, r * 0.7, len + r * 0.3);
  if (V.hump) add(BALL, coatM, body, 0, h + r * 0.75, V.shaggy ? len * 0.4 : 0, r * 0.65, r * V.hump, len * 0.5);
  if (V.shaggy) add(BALL, M(V.shaggy), body, 0, h + r * 0.1, len * 0.45, r * 1.12, r * 1.15, len * 0.7);
  // the legs: from the hip and the shoulder, a thigh and a shank, the knee between (hind legs bigger on a kangaroo)
  const hipY = h - r * 0.35;
  ["legFL", "legFR", "legHL", "legHR"].forEach((n, i) => {
    const front = i < 2, sx = i % 2 ? 1 : -1, g = new THREE.Group(); g.name = n;
    const big = V.thickTail && !front ? 1.6 : V.thickTail && front ? 0.45 : 1;
    const L = (V.thickTail && front ? hipY * 0.55 : hipY), lr = Math.max(0.025, r * 0.17) * big;
    g.position.set(sx * r * 0.55, hipY, (front ? 1 : -1) * len * 0.78); root.add(g);
    add(CYL, legM, g, 0, -L * 0.25, 0, lr * 1.25, L * 0.5, lr * 1.25);
    const low = new THREE.Group(); low.name = n + "Low"; low.position.y = -L * 0.5; g.add(low);
    add(CYL, legM, low, 0, -L * 0.25, 0, lr * 0.8, L * 0.5, lr * 0.8);
    add(BALL, M(V.coat === "stripes" ? 0x1a1a1a : 0x2a221c), low, 0, -L * 0.5 + lr * 0.4, lr * (V.thickTail && !front ? 2.5 : 0.4), lr, lr * 0.6, lr * (V.thickTail && !front ? 3 : 1.3));
  });
  // the tail
  if (V.tail) {
    const tg = new THREE.Group(); tg.position.set(0, h + r * 0.2, -len - r * 0.5); tg.rotation.x = V.thickTail ? -0.55 : V.bushy ? -0.45 : -0.6; root.add(tg);   // (hanging back and down: a kangaroo's resting on the ground behind it)
    if (V.flatTail) add(BALL, M(V.flatTail), tg, 0, -0.05, -V.tail * 0.5, r * 0.6, 0.03, V.tail * 0.55, -0.9);
    else if (V.bushy) { add(BALL, coatM, tg, 0, 0, -V.tail * 0.5, r * 0.32, r * 0.32, V.tail * 0.55); if (V.tip) add(BALL, M(V.tip), tg, 0, 0, -V.tail * 0.95, r * 0.22, r * 0.22, V.tail * 0.15); }
    else { add(CYL, coatM, tg, 0, 0, -V.tail * 0.5, V.thickTail ? r * 0.28 : 0.025, V.tail, V.thickTail ? r * 0.28 : 0.025, Math.PI / 2); if (V.tuft) add(BALL, M(V.tuft), tg, 0, 0, -V.tail, 0.06, 0.06, 0.09); if (V.mane && kind === "horse" || kind === "zebra") add(BALL, M(V.mane), tg, 0, -0.1, -V.tail * 0.6, 0.06, V.tail * 0.5, 0.06); }
  }
  // the neck and the head on it
  const neck = new THREE.Group(); neck.name = "neck"; neck.position.set(0, h + r * 0.45, len + r * 0.35); root.add(neck);
  const [nl, na] = V.neck, nx = Math.cos(na) * nl, ny = Math.sin(na) * nl;
  if (nl > 0.05) add(CYL, coatM, neck, 0, ny / 2, nx / 2, r * 0.42 * (V.bigEars ? 1.3 : 1), Math.hypot(nx, ny) + 0.05, r * 0.42 * (V.bigEars ? 1.3 : 1), Math.atan2(nx, ny));
  if (V.mane && nl > 0.2) add(BALL, M(V.mane), neck, 0, ny / 2 + r * 0.25, nx / 2 - r * 0.15, 0.04, Math.hypot(nx, ny) * 0.55, r * 0.22, Math.atan2(nx, ny));
  if (V.lionMane) add(BALL, M(V.lionMane), neck, 0, ny, nx, V.head[1] * 1.9, V.head[1] * 2.0, V.head[1] * 1.6);
  const head = new THREE.Group(); head.position.set(0, ny, nx); neck.add(head);
  const [hl, hr] = V.head;
  add(BALL, coatM, head, 0, 0, hl * 0.3, hr, hr, hl * 0.6);
  if (V.snout) add(BALL, coatM, head, 0, -hr * 0.25, hl * 0.6 + V.snout * 0.4, hr * 0.6, hr * 0.55, V.snout * 0.7);
  add(BALL, M(0x141414), head, 0, -hr * 0.2, hl * 0.6 + V.snout * 1.05 + 0.01, hr * 0.22, hr * 0.18, 0.02);
  for (const sx of [-1, 1]) {
    add(BALL, M(0x101010, { roughness: 0.3 }), head, sx * hr * 0.75, hr * 0.25, hl * 0.55, 0.018, 0.018, 0.012);
    if (V.bigEars) add(BALL, coatM, head, sx * hr * 1.0, 0, hl * 0.1, 0.05, V.ears, V.ears * 0.8, 0, sx * 0.4);
    else if (V.ears) add(V.pointy ? CONE : BALL, coatM, head, sx * hr * 0.6, hr * 0.95, hl * 0.15, V.ears * 0.4, V.ears, V.ears * 0.25, 0, 0, -sx * 0.3);
    // what grows on the head
    if (V.antlers === "branch") { const a = new THREE.Group(); a.position.set(sx * hr * 0.4, hr * 0.8, hl * 0.2); a.rotation.set(-0.4, 0, -sx * 0.5); head.add(a); add(CYL, M(0xd8c8a8), a, 0, 0.25, 0, 0.018, 0.5, 0.018); for (let k = 0; k < 3; k++) add(CYL, M(0xd8c8a8), a, 0, 0.15 + k * 0.13, 0.08, 0.012, 0.18, 0.012, 0.9); }
    if (V.antlers === "palm") { const a = new THREE.Group(); a.position.set(sx * hr * 0.6, hr * 0.7, hl * 0.1); a.rotation.set(0, 0, -sx * 1.2); head.add(a); add(BALL, M(0xc8b898), a, 0, 0.3, 0, 0.32, 0.3, 0.06); add(CYL, M(0xc8b898), a, 0, 0.1, 0, 0.03, 0.2, 0.03); }
    if (V.horns === "short") add(CONE, M(0x2a2420), head, sx * hr * 0.85, hr * 0.5, hl * 0.2, 0.04, 0.16, 0.04, 0, 0, -sx * 1.2);
    if (V.horns === "straight") add(CONE, M(0x2a2420), head, sx * hr * 0.4, hr * 1.3, hl * 0.05, 0.02, 0.4, 0.02, -0.5);
    if (V.horns === "curved") add(new THREE.TorusGeometry(0.16, 0.025, 5, 10, Math.PI * 1.1), M(0x5a5248), head, sx * hr * 0.4, hr * 0.9, 0, 1, 1, 1, 0, Math.PI / 2, 0);
    if (V.horns === "ossicones") { add(CYL, coatM, head, sx * hr * 0.4, hr * 1.2, hl * 0.05, 0.02, 0.16, 0.02); add(BALL, M(0x3a2a1a), head, sx * hr * 0.4, hr * 1.3, hl * 0.05, 0.03, 0.03, 0.03); }
    if (V.horns === "muskox") add(new THREE.TorusGeometry(0.14, 0.03, 5, 10, Math.PI), M(0xd8ccb0), head, sx * hr * 0.75, hr * 0.5, hl * 0.1, 1, 1, 1, 0, Math.PI / 2, -sx * 0.6);
    if (V.tusks) add(CONE, M(0xf0ead8), head, sx * hr * 0.35, -hr * 0.6, hl * 0.75, 0.04, 0.5, 0.04, -1.2);
  }
  if (V.trunk) { const tr = new THREE.Group(); tr.position.set(0, -hr * 0.1, hl * 0.85); tr.rotation.x = 0.25; head.add(tr); add(CYL, coatM, tr, 0, -V.trunk * 0.5, 0, 0.09, V.trunk, 0.09); }
  return root;
}

// ---------------------------------------------------------------------------
//  a rowing boat: a clinker-built hull of overlapping planks, pointed at the bow and square at the stern, two thwarts
//  across it, and a pair of oars in their tholes (g.userData.oars, to be swung). Lies along z, bow toward +z; the
//  waterline at y 0
// ---------------------------------------------------------------------------
// A rowing boat, clinker-built as the boats of the Elbe and the Baltic were: five strakes each side, each plank
// lapped over the one below it (the step of every lap catches the light), a sheer that rises to a sharp stem at the
// bow and a broad transom at the stern; tarred below the waterline, a green top strake, oiled oak above and inside.
// Ribs inside, two thwarts and a stern seat, the bottom boards, a rail along each gunwale, and a pair of oars in their
// tholes. Its wood grain is its own (it moves; the world's grain would slide over it). Faces +z, the waterline at
// y = 0.1 as it floats (it's set 0.1 below the water). And a cover over its inside that the water can't be drawn
// through, so the sea doesn't seem to stand in it.
export function makeRowboat() {
  const g = new THREE.Group();
  const L = 3.7, W = 1.32, N = 28, STR = 5;
  const tar = mat(0x2a221c, { surface: "wood", roughness: 0.7 }), oak = mat(0x8c6a44, { surface: "wood" }), green = mat(0x34503e, { surface: "wood", roughness: 0.75 });
  const inside = mat(0x9a774e, { surface: "wood" }), dark = mat(0x5a3e28, { surface: "wood" }), iron = mat(0x3a3a3c, { metalness: 0.5, roughness: 0.5 });
  // the lines: half-beam, keel height and sheer height along the length (t: 0 the stern, 1 the bow)
  const half = t => W / 2 * (t < 0.55 ? 1 - Math.pow((0.55 - t) / 0.55, 2) * 0.38 : Math.pow(Math.cos((t - 0.55) / 0.45 * Math.PI / 2), 0.85));
  const keel = t => -0.12 + (t > 0.72 ? Math.pow((t - 0.72) / 0.28, 2) * 0.42 : 0) + (t < 0.12 ? (0.12 - t) / 0.12 * 0.1 : 0);
  const sheer = t => 0.42 + 0.17 * Math.pow(2 * t - 1, 2) + (t > 0.5 ? (t - 0.5) * 0.12 : 0);
  // a point of the hull: t along, s up the side (0 the keel, 1 the gunwale), side ±1
  const P = (t, s, sx) => { const hb = half(t), k = keel(t), sh = sheer(t); return [sx * hb * Math.pow(Math.sin(s * Math.PI / 2), 0.55), k + (sh - k) * (1 - Math.cos(s * Math.PI / 2)), -L / 2 + t * L]; };
  const sheet = (rows, cols, at, m, flip, off = 0) => {
    const pos = [], idx = [];
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { const v = at(i / cols, j / rows); pos.push(v[0], v[1], v[2]); }
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1; if (flip) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const o = new THREE.Mesh(geo, m); o.castShadow = true; o.receiveShadow = true; g.add(o); return o;
  };
  // the strakes, outside: each its band of the side, its lower edge standing proud of the plank below (the lap)
  for (const sx of [-1, 1]) for (let k = 0; k < STR; k++) {
    const s0 = k / STR, s1 = (k + 1) / STR, m = k < 2 ? tar : k === STR - 1 ? green : oak;
    sheet(2, N, (u, v) => { const t = 0.004 + u * 0.992, s = s0 + (s1 - s0) * v, p = P(t, s, sx), lap = (1 - v) * 0.016 * Math.sin(Math.PI * Math.min(1, t * 1.15)); return [p[0] + sx * lap, p[1] - lap * 0.4, p[2]]; }, m, sx > 0);
    // (and the same plank seen from inside, a hair in, the inside's own oiled colour)
    sheet(1, N, (u, v) => { const t = 0.01 + u * 0.98, s = s0 + (s1 - s0) * v, p = P(t, s, sx * 0.975); return [p[0], p[1] + 0.012, p[2]]; }, inside, sx < 0);
  }
  // the keel along the bottom, the stem rising at the bow
  const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; o.receiveShadow = true; g.add(o); return o; };
  for (let i = 0; i < 10; i++) { const t0 = 0.02 + i * 0.07, t1 = t0 + 0.075, a = P(t0, 0, 0), b = P(t1, 0, 0), len = Math.hypot(b[1] - a[1], b[2] - a[2]); add(new THREE.BoxGeometry(0.07, 0.09, len + 0.02), tar, 0, (a[1] + b[1]) / 2 - 0.035, (a[2] + b[2]) / 2, -Math.atan2(b[1] - a[1], b[2] - a[2])); }
  { const a = P(0.72, 0, 0), b = P(1, 0, 0), top = sheer(1) + 0.12, pts = []; for (let i = 0; i <= 6; i++) { const t = 0.72 + i / 6 * 0.28; pts.push(P(t, 0, 0)); } pts.push([0, top, L / 2 + 0.02]);
    for (let i = 0; i < pts.length - 1; i++) { const a2 = pts[i], b2 = pts[i + 1], len = Math.hypot(b2[1] - a2[1], b2[2] - a2[2]); add(new THREE.BoxGeometry(0.08, 0.1, len + 0.03), dark, 0, (a2[1] + b2[1]) / 2, (a2[2] + b2[2]) / 2 + 0.01, -Math.atan2(b2[1] - a2[1], b2[2] - a2[2])); } void a; void b; }
  // the transom: the stern's flat board, filling the section at t = 0
  { const sh = new THREE.Shape(), M = 10; for (let i = 0; i <= M; i++) { const p = P(0.004, i / M, 1); i ? sh.lineTo(p[0], p[1]) : sh.moveTo(p[0], p[1]); } for (let i = M; i >= 0; i--) { const p = P(0.004, i / M, -1); sh.lineTo(p[0], p[1]); }
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: false }); const o = add(geo, oak, 0, 0, -L / 2 - 0.03); void o; }
  // the gunwale rails, a rubbing strake, and the ribs inside
  for (const sx of [-1, 1]) for (let i = 0; i < N; i++) {
    const t0 = 0.01 + i / N * 0.97, t1 = t0 + 0.97 / N, a = P(t0, 1, sx), b = P(t1, 1, sx), len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const o = add(new THREE.BoxGeometry(0.06, 0.05, len + 0.01), dark, (a[0] + b[0]) / 2 + sx * 0.012, (a[1] + b[1]) / 2 + 0.02, (a[2] + b[2]) / 2);
    o.rotation.y = Math.atan2(b[0] - a[0], b[2] - a[2]); o.rotation.x = -Math.atan2(b[1] - a[1], Math.hypot(b[0] - a[0], b[2] - a[2])); o.rotation.order = "YXZ";
  }
  for (let r = 0; r < 9; r++) { const t = 0.1 + r * 0.085; for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) { const a = P(t, 0.06 + k * 0.235, sx * 0.94), b = P(t, 0.06 + (k + 1) * 0.235, sx * 0.94), len = Math.hypot(b[0] - a[0], b[1] - a[1]); const o = add(new THREE.BoxGeometry(0.035, len + 0.02, 0.045), inside, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.012, a[2]); o.rotation.z = -Math.atan2(b[0] - a[0], b[1] - a[1]); } }
  // the bottom boards, the thwarts and the stern seat
  { const p = P(0.45, 0.12, 1); add(new THREE.BoxGeometry(p[0] * 1.5, 0.03, L * 0.62), inside, 0, p[1] + 0.01, -0.12); }
  const thwart = (t, dy = 0.17) => { const p = P(t, 1, 1); add(new THREE.BoxGeometry(p[0] * 2 - 0.06, 0.045, 0.26), oak, 0, p[1] - dy, p[2]); add(new THREE.BoxGeometry(0.06, p[1] - dy - keel(t) - 0.04, 0.06), dark, 0, (p[1] - dy + keel(t)) / 2 + 0.02, p[2]); };
  thwart(0.5); thwart(0.72);
  { const p = P(0.1, 1, 1); add(new THREE.BoxGeometry(p[0] * 2 - 0.1, 0.045, 0.42), oak, 0, p[1] - 0.2, p[2] + 0.1); }
  // the tholes: a pair of pins either side, the oar between them
  const lock = P(0.5, 1, 1);
  for (const sx of [-1, 1]) for (const dz of [-0.06, 0.06]) add(new THREE.CylinderGeometry(0.014, 0.016, 0.13, 6), iron, sx * (lock[0] + 0.01), lock[1] + 0.09, lock[2] + 0.08 + dz);
  // the oars: a loom with its grip, out through the tholes to a long blade. (Each turns about its thole: rotation.y
  // swings it fore and aft, rotation.z lifts the blade out of the water and dips it in)
  const oars = [];
  for (const sx of [-1, 1]) {
    const o = new THREE.Group(); o.position.set(sx * (lock[0] + 0.01), lock[1] + 0.07, lock[2] + 0.08); g.add(o);
    const loom = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.03, 2.5, 8), oak); loom.rotation.z = Math.PI / 2; loom.position.x = sx * 0.85; o.add(loom);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.18, 8), dark); grip.rotation.z = Math.PI / 2; grip.position.x = -sx * 0.48; o.add(grip);
    const bs = new THREE.Shape(); bs.moveTo(0, -0.025); bs.lineTo(0.62, -0.075); bs.quadraticCurveTo(0.7, 0, 0.62, 0.075); bs.lineTo(0, 0.025); bs.lineTo(0, -0.025);
    const bg = new THREE.ExtrudeGeometry(bs, { depth: 0.018, bevelEnabled: false }); bg.translate(0, 0, -0.009); if (sx < 0) bg.rotateY(Math.PI);
    const blade = new THREE.Mesh(bg, oak); blade.position.x = sx * 2.05; blade.rotation.x = Math.PI / 2; o.add(blade);
    for (const m of [loom, grip, blade]) m.castShadow = true;
    o.userData.side = sx; oars.push(o);
  }
  g.userData.oars = oars; g.userData.bladeR = 2.4;   // (from the thole to the middle of the blade)
  // the cover: the hull's inside at a hand above the waterline, drawn into the depth only and last of the solid
  // things, so the water (drawn after) can't show through inside the boat — but whatever's in the boat still shows
  { const pos = [], idx = [], Y = 0.2, M = 24;
    for (let i = 0; i <= M; i++) { const t = 0.01 + i / M * 0.98; let s = 0; for (let k = 0; k < 40; k++) { const sm = (k + 0.5) / 40; if (P(t, sm, 1)[1] < Y) s = sm; } const p = P(t, s, 1); pos.push(-p[0] * 0.98, Y, p[2], p[0] * 0.98, Y, p[2]); }
    for (let i = 0; i < M; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
    const cover = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide })); cover.renderOrder = 50; cover.userData.noShadow = true; g.add(cover); }
  ownGrainAll(g);
  return g;
}

// a shipyard: a slipway of timbers running down into the water, a ship's ribs standing on it, a great open shed on
// posts beside it, a crane, and timber stacked. Faces +z (the slipway's foot in the water); w across, d deep
export function makeShipyard(w = 14, d = 24) {
  const b = new Builder(), WD = 0x7a5634, DK = 0x4e3624, PL = 0x9a7448;
  // the slipway: two long ways, and the cross-timbers between them, sloping down toward the water
  for (let i = 0; i < 12; i++) { const z = -d * 0.15 + i * (d * 0.9 / 12), y = 0.5 - i * 0.18; b.box(4.2, 0.18, 0.32, -w * 0.18, y, z, DK); }
  for (const sx of [-1, 1]) b.add(new THREE.BoxGeometry(0.3, 0.3, d * 0.95), WD, -w * 0.18 + sx * 1.7, -0.3, d * 0.3, -0.09, 0, 0);
  // a ship's ribs on the slipway, a keel along under them
  b.box(0.3, 0.35, d * 0.55, -w * 0.18, 0.9, d * 0.05, DK);
  for (let i = 0; i < 9; i++) { const z = -d * 0.18 + i * (d * 0.5 / 9), k = Math.sin((i + 0.5) / 9 * Math.PI); for (const sx of [-1, 1]) b.add(new THREE.CylinderGeometry(0.1, 0.12, 3.2 * (0.7 + 0.3 * k), 6), PL, -w * 0.18 + sx * 1.4 * k, 2.2, z, 0, 0, sx * 0.45); }
  // the shed: posts and a long pitched roof, open at the sides
  const sx0 = w * 0.25;
  for (const px of [-2.6, 2.6]) for (let i = 0; i < 4; i++) b.box(0.3, 4.4, 0.3, sx0 + px, 2.2, -d * 0.35 + i * 4, DK);
  for (const s of [-1, 1]) b.add(new THREE.BoxGeometry(3.4, 0.14, 14), 0x5a4232, sx0 + s * 1.5, 5.0, -d * 0.35 + 6, 0, 0, -s * 0.5);
  // timber stacked in the shed
  for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) b.add(new THREE.CylinderGeometry(0.2, 0.2, 5, 8), WD, sx0 - 1.6 + i * 0.42, 0.25 + r * 0.38, -d * 0.3 + 2, Math.PI / 2, 0, 0);
  // the crane: a mast, a jib out over the slipway, and its rope
  b.box(0.45, 9, 0.45, -w * 0.45, 4.5, d * 0.1, DK);
  b.add(new THREE.BoxGeometry(0.25, 0.25, 7), WD, -w * 0.45 + 1.8, 8.4, d * 0.1, 0, Math.PI / 2 - 0.4, 0);
  b.add(new THREE.CylinderGeometry(0.02, 0.02, 4, 4), 0xd8ceb4, -w * 0.45 + 4.3, 6.4, d * 0.1 + 1.6);
  const m = b.build(MAT.solid);
  const g = new THREE.Group(); g.add(m);
  return g;
}

// ---- a soldier made one: for a battle's crowd ----
// A rigged person is a score of skinned pieces — coat, cuffs, hat, skin, hair, buttons — each with a skeleton of its
// own to work out every frame and a draw of its own. A hundred and fifty of them on a field was three thousand: too
// many. So for a battle's men the pieces showing are made into one or two (the cloth and skin; the metal), sharing one
// skeleton, each piece's tint baked into its colours. The pieces themselves are kept, hidden, for anything that asks
// for them.
// (a texture read back, small, to colour a merged crowd's vertices where the pieces had a picture — a face's skin, its
//  brows and lips — instead of the plain white under it: every soldier's face and hands came out chalk-white)
const SKIN_BAKE = [0.76, 0.62, 0.53], ONE = [1, 1, 1];   // (a shade deeper than weatheredSkin's, as a merged face has no blotch or grime to break it up, and under a low evening sun the paler ones blew out chalk-white)
const _texRead = new WeakMap();
function texReader(tex) {
  const img = tex && tex.image; if (!img || !img.width || typeof document === "undefined") return null;
  let R = _texRead.get(img);
  if (R === undefined) {
    R = null;
    try {
      const S = 128, cv = document.createElement("canvas"); cv.width = cv.height = S; const x = cv.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0, S, S);
      const d = x.getImageData(0, 0, S, S).data, lin = new Float32Array(S * S * 3);
      for (let i = 0; i < S * S; i++) for (let k = 0; k < 3; k++) lin[i * 3 + k] = Math.pow(d[i * 4 + k] / 255, 2.2);
      R = { S, lin };
    } catch (e) {}
    _texRead.set(img, R);
  }
  if (!R) return null;
  const flip = tex.flipY;
  return (u, v, out) => { const S = R.S, X = Math.min(S - 1, Math.max(0, Math.floor((u - Math.floor(u)) * S))), vv = v - Math.floor(v), Y = Math.min(S - 1, Math.max(0, Math.floor((flip ? 1 - vv : vv) * S))), i = (Y * S + X) * 3; out[0] = R.lin[i]; out[1] = R.lin[i + 1]; out[2] = R.lin[i + 2]; return out; };
}
// (the cloth's metal marked in its vertices: there it shines as the metal pieces of a crowd do)
const METAL_HOOK = sh => {
  sh.vertexShader = "attribute float aMetal;\nvarying float vMetal;\n" + sh.vertexShader.replace("void main() {", "void main() {\n  vMetal = aMetal;");
  sh.fragmentShader = "varying float vMetal;\n" + sh.fragmentShader
    .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 0.42, vMetal);")
    .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\n  metalnessFactor = mix(metalnessFactor, 0.6, vMetal);");
};
const RIG_SHAPES = new Map(), TEX_UNDER = new Map();
// (a man made one let go of, however it's done: only his own colours given back, not the shape he shares with the rest)
function unshareDispose() { for (const k of Object.keys(this.attributes)) if (k !== "color") this.deleteAttribute(k); this.setIndex(null); THREE.BufferGeometry.prototype.dispose.call(this); }
// a merged man's shape, from his pieces (or the far model's pieces of the same names: geoOf), in his colours — the shape
// shared by every man of the same pieces, the colours his own
function bakeShape(list, geoOf, gkey, shiny, plain) {
  let nv = 0, ni = 0; for (const o of list) { const g = geoOf(o); nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const shared = RIG_SHAPES.get(gkey);
  const col = new Float32Array(nv * 3), mk = !shared;
  const pos = mk && new Float32Array(nv * 3), nor = mk && new Float32Array(nv * 3), si = mk && new Uint16Array(nv * 4), sw = mk && new Float32Array(nv * 4), idx = mk && new Uint32Array(ni), acl = mk && new Float32Array(nv * 2), met = mk && shiny.size && plain ? new Float32Array(nv) : null;
  let sim = null;
  let v0 = 0, i0 = 0;
  const c = new THREE.Color(), parts = [];
  for (const o of list) {
    // (where each piece's colours lie in the whole: so a wound can darken his coat without making him many again)
    parts.push({ part: o.material.userData && o.material.userData.part, start: v0, count: geoOf(o).attributes.position.count });
    if (clothSimOf(o)) sim = clothSimOf(o);
    // (a piece made to flow — see cloth.js — merged as it flows: the merged mesh swings with the same hem)
    const g = geoOf(o), AO = g.attributes.aOcc, AC = g.attributes.aCloth, P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, m = o.material.color || c.set(0xffffff);
    const UV = g.attributes.uv, map = UV && o.material.map;
    // (its picture's colour under each vertex, read once for the piece and its picture)
    let T = null;
    if (map) { const tk = g.uuid + "|" + map.uuid; T = TEX_UNDER.get(tk); if (T === undefined) { const rd = texReader(map), tc = [1, 1, 1]; T = rd ? new Float32Array(P.count * 3) : null; if (T) for (let k = 0; k < P.count; k++) { rd(UV.getX(k), UV.getY(k), tc); T[k * 3] = tc[0]; T[k * 3 + 1] = tc[1]; T[k * 3 + 2] = tc[2]; } TEX_UNDER.set(tk, T); } }
    const skinPart = o.material.userData && o.material.userData.part === "skin", vc = C && o.material.vertexColors, worn = o.material.userData && o.material.userData.worn;
    // (skin: the sun and the weather's tan, and the grime, as weatheredSkin lays on one man's — without it a crowd's
    //  faces and hands were chalk-white beside his)
    const sk = skinPart ? SKIN_BAKE : ONE, kr = m.r * sk[0], kg = m.g * sk[1], kb = m.b * sk[2];
    for (let k = 0; k < P.count; k++) {
      const j = v0 + k;
      let r = kr, gg = kg, b = kb;
      if (vc) { r *= C.getX(k); gg *= C.getY(k); b *= C.getZ(k); }
      if (T) { r *= T[k * 3]; gg *= T[k * 3 + 1]; b *= T[k * 3 + 2]; }
      col[j * 3] = r; col[j * 3 + 1] = gg; col[j * 3 + 2] = b;
      // (the mud up a worn piece's hem baked in: a crowd's merged pieces have no shader of their own for it)
      // (the hollows' shade, as on one man's: see garments.js occlusion)
      if (AO) { const ao = 1 - AO.getX(k) * 0.55; col[j * 3] *= ao; col[j * 3 + 1] *= ao; col[j * 3 + 2] *= ao; }
      if (worn) { const y = P.getY(k), u = Math.max(0, Math.min(1, (y - 0.08) / 0.54)), mud = 1 - u * u * (3 - 2 * u), k2 = 1 - mud * 0.45; col[j * 3] = col[j * 3] * k2 + mud * 0.07; col[j * 3 + 1] = col[j * 3 + 1] * k2 + mud * 0.055; col[j * 3 + 2] = col[j * 3 + 2] * k2 + mud * 0.035; }
      if (!mk) continue;
      pos[j * 3] = P.getX(k); pos[j * 3 + 1] = P.getY(k); pos[j * 3 + 2] = P.getZ(k);
      if (N) { nor[j * 3] = N.getX(k); nor[j * 3 + 1] = N.getY(k); nor[j * 3 + 2] = N.getZ(k); }
      for (let q = 0; q < 4; q++) { si[j * 4 + q] = SI.getComponent(k, q); sw[j * 4 + q] = SW.getComponent(k, q); }
      if (AC) { acl[j * 2] = AC.getX(k); acl[j * 2 + 1] = AC.getY(k); }
    }
    if (mk) {
      if (met && shiny.has(o)) met.fill(1, v0, v0 + P.count);
      if (g.index) for (let k = 0; k < g.index.count; k++) idx[i0 + k] = g.index.getX(k) + v0;
      else for (let k = 0; k < P.count; k++) idx[i0 + k] = k + v0;
    }
    i0 += g.index ? g.index.count : P.count; v0 += P.count;
  }
  let SH = shared;
  if (!SH) {
    const g0 = new THREE.BufferGeometry(); g0.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g0.computeBoundingSphere(); g0.computeBoundingBox();
    SH = { position: g0.attributes.position, normal: new THREE.BufferAttribute(nor, 3), skinIndex: new THREE.Uint16BufferAttribute(si, 4), skinWeight: new THREE.BufferAttribute(sw, 4), index: new THREE.BufferAttribute(idx, 1), aCloth: new THREE.BufferAttribute(acl, 2), aMetal: met && new THREE.BufferAttribute(met, 1), sphere: g0.boundingSphere, box: g0.boundingBox };
    RIG_SHAPES.set(gkey, SH);
  }
  const geo = new THREE.BufferGeometry();
  for (const k of ["position", "normal", "skinIndex", "skinWeight"]) geo.setAttribute(k, SH[k]);
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3)); geo.setIndex(SH.index);
  geo.boundingSphere = SH.sphere.clone(); geo.boundingBox = SH.box.clone(); geo.dispose = unshareDispose;
  if (sim) geo.setAttribute("aCloth", SH.aCloth);
  if (SH.aMetal) geo.setAttribute("aMetal", SH.aMetal);
  return { geo, parts, sim, SH, col };
}
// (a far model's pieces by name, found once)
const FAR_BY = new WeakMap();
function farPieces(F) { let m = FAR_BY.get(F); if (!m) { m = new Map(); F.scene.traverse(o => { if (o.isSkinnedMesh && !m.has(o.name)) m.set(o.name, o.geometry); }); FAR_BY.set(F, m); } return m; }
// a man made one, as seen from far off (past fifteen yards) or near: his far shape or his own; one hurt keeps his own,
// which his stains are on
let _farMade = 0;
export function rigFar(P, far) {
  for (const list of [P.root && P.root.userData.merged, P._lod && P._lod.made]) if (list) for (const m of list) {
    // (one a frame or so at most)
    if (far && !m.userData.lod && m.userData.farLater && MODELS[(P.root.userData.modelKey || "") + "_far"] && performance.now() - _farMade > 15) { _farMade = performance.now(); if (m.userData.farLater()) m.userData.farLater = null; }
    const L = m.userData.lod; if (!L || m.userData.noFar) continue;
    const g = far ? L.far : L.near; if (m.geometry !== g) m.geometry = g;
  }
}
export function mergeRig(root) {
  const parts = [];
  root.traverse(o => { if (o.isSkinnedMesh && !Array.isArray(o.material) && o.geometry.attributes.skinIndex && !o.userData.noMerge) { let v = true; for (let p = o; p && p !== root; p = p.parent) if (!p.visible) { v = false; break; } if (v) parts.push(o); } });
  if (parts.length < 3) return null;
  const bones = parts[0].skeleton.bones, bind = parts[0].bindMatrix;
  root.updateMatrixWorld(true);
  const W0 = parts[0].matrixWorld, near = (A, B) => A.elements.every((v, i) => Math.abs(v - B.elements[i]) < 1e-4);
  const same = o => o.skeleton.bones.length === bones.length && o.skeleton.bones.every((b, i) => b === bones[i]) && o.bindMatrix.equals(bind) && near(o.matrixWorld, W0);
  const buckets = new Map();
  for (const o of parts) { if (!same(o)) continue; const metal = (o.material.metalness || 0) > 0.3 ? 1 : 0; (buckets.get(metal) || buckets.set(metal, []).get(metal)).push(o); }
  // (a lone piece of metal — a musketeer's buttons and buckles — made one with the cloth, its vertices marked to shine as
  //  metal does: left alone it was a draw of its own for every man in a battle)
  const shiny = new Set();
  if (buckets.get(1) && buckets.get(1).length === 1 && buckets.get(0) && buckets.get(0).length >= 2) { const o = buckets.get(1)[0]; shiny.add(o); buckets.get(0).push(o); buckets.delete(1); }
  const made = [];
  for (const [metal, list] of buckets) {
    if (list.length < 2) continue;
    // (the shape of the whole the same for every man made of the same pieces — only his colours his own: made once and
    //  shared, so making a man one is the colouring alone, and a crowd's hundred copies of it aren't kept)
    const gkey = list.map(o => o.geometry.uuid + (shiny.has(o) ? "m" : "")).join();
    const { geo, parts, sim, SH, col } = bakeShape(list, o => o.geometry, gkey, shiny, !metal);
    // (and the same man as seen from far off: a third of the facets — models/*_far.glb, tools/farmodels.mjs — on the
    //  same bones, in the same colours; drawn past fifteen yards, see rigFar)
    // (a hat of another outfit's, and a hat's trimmings, as they are near: few facets either way)
    const farOf = () => { const FM = root.userData.modelKey && MODELS[root.userData.modelKey + "_far"], by = FM && farPieces(FM); if (!by) return null;
      const geoOf = o => o.userData.farGeo || by.get(o.name);
      return list.every(o => geoOf(o)) ? bakeShape(list, geoOf, gkey + "|far", shiny, !metal).geo : null; };
    const farGeo = farOf();
    // (the material: the first piece's own — its finish and its grain — white, so the baked colours show as they were)
    const M0 = list.find(o => !/skin|eyes|iris/.test(o.name)) || list[0], mat = unweave((clothSrcOf(M0.material) || M0.material).clone()); mat.color = new THREE.Color(0xffffff); mat.vertexColors = true; mat.map = null;
    if (!metal) { mat.metalness = 0; mat.roughness = Math.max(0.7, mat.roughness ?? 0.85); mat.envMap = null; }
    // (the steel of a crowd — pike heads, bayonets, locks — the sky in it as on one man's; its maps were the pieces' own)
    else { mat.metalnessMap = null; mat.roughnessMap = null; mat.metalness = Math.max(mat.metalness, 0.6); mat.roughness = Math.min(mat.roughness ?? 0.4, 0.45); mat.envMap = null;
      const src = clothSrcOf(M0.material) || M0.material; if (mat.userData.detail && typeof mat.userData.detail === "object") { addDetail(mat, mat.userData.detail); inheritHooks(src, mat); } shine(mat); }
    const sk = new THREE.SkinnedMesh(geo, mat); sk.name = "merged_" + (metal ? "metal" : "cloth");
    sk.userData.parts = parts; sk.userData.base = col.slice();
    sk.castShadow = true; sk.receiveShadow = true; sk.frustumCulled = false;
    list[0].parent.add(sk); sk.bind(list[0].skeleton, bind);
    if (sim) sk.userData.unCloth = clothMerged(sim, sk);
    if (SH.aMetal) addHook(sk.material, METAL_HOOK, "aMetal");
    if (farGeo) sk.userData.lod = { near: geo, far: farGeo };
    // (made before the far model had come: made far when it has, and he's first far — see rigFar)
    else if (root.userData.modelKey) sk.userData.farLater = () => { const g = farOf(); if (g) sk.userData.lod = { near: geo, far: g }; return !!g; };
    for (const o of list) { o.visible = false; freeze(o, true); }
    made.push(sk); made.hidden = (made.hidden || []).concat(list);
  }
  if (!made.length) return null;
  root.userData.merged = made;
  // (and made many again, if anything ever needs the pieces themselves)
  return () => { root.userData.merged = null; for (const m of made) { if (m.userData.unCloth) m.userData.unCloth(); m.parent && m.parent.remove(m); const L = m.userData.lod; if (L) { m.geometry = L.near; L.far.dispose(); } m.geometry.dispose(); m.material.dispose(); } for (const o of made.hidden) { o.visible = true; freeze(o, false); } };
}
// a person of a town's crowd far off drawn as one piece, as a battle's men are (see mergeRig), and as his own pieces again
// close by — each a dozen and a half pieces, a market's crowd looked across was eight hundred draws. Made the first
// time he's far, and kept; made again if his hands have closed or opened on something since; never for one hurt (his
// stains are on his own pieces). far: whether he's far now; returns whether it made one (one a frame is enough)
export function rigLod(P, far, canMake) {
  let L = P._lod;
  // (a crowd face let go of first: made one mesh with it on, he'd have no head far off)
  if (far && P.crowdOn && FACE.off) FACE.off(P);
  if (L && L.none) return false;
  const sig = `${P._gripL}${P._gripR}`;
  if (far && (P.woundN > 0 || P._soaked)) far = false;
  if (L && L.far === far && (!far || L.sig === sig)) return false;
  const pieces = on => {
    for (const m of L.made) m.visible = !on;
    for (const o of L.made.hidden) { o.visible = on; freeze(o, !on); }
    if (on && P.setGrip) P.setGrip(P._gripL, P._gripR);
    L.far = !on;
  };
  if (!far) { if (L && L.far) pieces(true); return false; }
  if (L && L.sig !== sig) { if (L.far) pieces(true); L.drop(); if (P.setGrip) P.setGrip(P._gripL, P._gripR); P._lod = L = null; }
  if (!L) {
    if (!canMake) return false;
    const was = P.root.userData.merged, drop = (() => { try { return mergeRig(P.root); } catch (e) { return null; } })();
    if (!drop) { P._lod = { none: true }; return false; }
    P._lod = L = { drop, made: P.root.userData.merged, sig, far: true };
    // (and left out when he's behind the eye, as his pieces were: his bounds as he stands now, with room to move in)
    for (const m of L.made) { m.computeBoundingSphere(); if (m.boundingSphere) { m.boundingSphere.radius *= 1.3; m.frustumCulled = true; } }
    // (not a battle man's merging: wounds and stains go on to his own pieces)
    P.root.userData.merged = was || null;
    return true;
  }
  pieces(false); return false;
}
