// ===========================================================================
//  FORESTER: RECKONING — Copyright (c) 2026 Roan Fraese / DeadlyDog Productions
// ===========================================================================

// CLOTH. Skirts, aprons and the skirts of a coat are cloth: a net of points from the waist to the hem — six rings of
// twelve — the top ring sewn to the waist and the rest free, falling under their own weight (heavy, damped: no sway of
// its own, no wind), each held to its neighbours so the cloth can't stretch (though it can bunch and fold), kept out of
// the legs, the body, the things about its wearer and the ground. Standing, a little of the garment's own hang draws it back toward how it was cut; once its
// wearer goes over, that lets go, and it falls, crumples and spreads like the cloth it is.
//
// Worked out once a frame for each person that is drawn (just before it is), from where the hips and the legs are; laid
// on the mesh in its shader after the skin has been bent by the bones, each vertex carried by the four points of the net
// around it. Each person's own: its clothes' materials are its own copies.

import { THREE, addDetail, addHook, inheritHooks } from "./core.js";

const R = 5, S = 12, N = (R + 1) * S, _d3 = new THREE.Vector3();      // (rings below the waist; points round each ring)
const PARTS = /_(skirt|apron|coat)$/;
const _m = new THREE.Matrix4(), _n3 = new THREE.Matrix3(), _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const id = (r, s) => r * S + ((s % S) + S) % S;

// where each vertex lies on the net: round the body (0..1) and down it (0 the waist, 1 the hem of the longest piece)
function prepare(geo, top, lo, hipX, hipZ, arms) {
  if (geo.userData.cloth) return geo.userData.cloth;
  const p = geo.attributes.position, n = p.count, span = Math.max(0.15, top - lo);
  const at = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const x = p.getX(i) - hipX, z = p.getZ(i) - hipZ;
    let a = Math.atan2(z, x) / (Math.PI * 2); if (a < 0) a += 1;
    at[i * 2] = a; at[i * 2 + 1] = Math.max(0, Math.min(1, (top - p.getY(i)) / span));
    // (a sleeve that reaches below the waist goes with the arm, and is none of the skirts')
    if (arms && at[i * 2 + 1] > 0) { let w = 0; for (let k = 0; k < 4; k++) if (arms.has(geo.attributes.skinIndex.getComponent(i, k))) w += geo.attributes.skinWeight.getComponent(i, k); if (w > 0.3) at[i * 2 + 1] = 0; }
  }
  geo.setAttribute("aCloth", new THREE.BufferAttribute(at, 2));
  return (geo.userData.cloth = { si: geo.attributes.skinIndex, sw: geo.attributes.skinWeight, at, reweighted: false });
}
// (hung from the hips, not the legs: the net moves the cloth, and the legs push the net. Tied to the thighs as the
//  model had it, it went where the thigh went, stiff as a board)
function reweight(info, hip, legs) {
  if (info.reweighted) return; info.reweighted = true;
  const { si, sw, at } = info;
  for (let v = 0; v < si.count; v++) {
    const f = at[v * 2 + 1]; if (f <= 0) continue;
    const fall = Math.min(1, f * 2.5);
    let moved = 0; const w = [sw.getX(v), sw.getY(v), sw.getZ(v), sw.getW(v)], ix = [si.getX(v), si.getY(v), si.getZ(v), si.getW(v)];
    for (let k = 0; k < 4; k++) if (legs.has(ix[k]) && w[k] > 0) { const m = w[k] * fall; w[k] -= m; moved += m; }
    if (!moved) continue;
    let h = ix.indexOf(hip); if (h < 0) { h = w.indexOf(Math.min(...w)); moved += w[h]; ix[h] = hip; w[h] = 0; }
    w[h] += moved; si.setXYZW(v, ...ix); sw.setXYZW(v, ...w);
  }
  si.needsUpdate = true; sw.needsUpdate = true;
}
// the net at rest, in the shape's own space: each ring's height, and how far out the cloth hangs there, point by point,
// measured from the garment itself
function restNet(pieces, top, lo, hipX, hipZ) {
  const sum = new Float32Array(N), cnt = new Float32Array(N);
  for (const g of pieces) {
    const p = g.attributes.position, at = g.attributes.aCloth.array;
    for (let i = 0; i < p.count; i++) {
      const rr = at[i * 2 + 1] * R, r = Math.round(rr); if (Math.abs(rr - r) > 0.35 || r === 0) continue;
      const s = Math.round(at[i * 2] * S) % S;
      sum[id(r, s)] += Math.hypot(p.getX(i) - hipX, p.getZ(i) - hipZ); cnt[id(r, s)]++;
    }
  }
  const rad = new Float32Array(N);
  for (let s = 0; s < S; s++) rad[id(0, s)] = 0.16;
  for (let r = 1; r <= R; r++) for (let s = 0; s < S; s++) {
    let v = cnt[id(r, s)] ? sum[id(r, s)] / cnt[id(r, s)] : 0;
    // (a gap — the front of an open coat — filled from either side, else from the ring above)
    if (!v) { const a = cnt[id(r, s - 1)] ? sum[id(r, s - 1)] / cnt[id(r, s - 1)] : 0, b = cnt[id(r, s + 1)] ? sum[id(r, s + 1)] / cnt[id(r, s + 1)] : 0; v = a && b ? (a + b) / 2 : a || b || rad[id(r - 1, s)] + 0.02; }
    rad[id(r, s)] = Math.max(v, rad[id(r - 1, s)] * 0.95);
  }
  const span = top - lo, pts = [];
  for (let r = 0; r <= R; r++) for (let s = 0; s < S; s++) {
    const a = s / S * Math.PI * 2, k = rad[id(r, s)];
    pts.push(new THREE.Vector3(hipX + Math.cos(a) * k, top - r / R * span, hipZ + Math.sin(a) * k));
  }
  return pts;
}

function hangNet(rest, hx, hz) {
  const pts = rest.map(p => p.clone());
  // (each ring no narrower than the one above it — but pushed out a few centimetres at most: a coat's pockets stand out
  //  at the hip, and held to them, its open front below stood out from the legs like a board)
  for (let s = 0; s < S; s++) {
    let m = 0;
    for (let r = 0; r <= R; r++) {
      const p = pts[id(r, s)], dx = p.x - hx, dz = p.z - hz, d = Math.hypot(dx, dz);
      let k = d;
      if (r > 1 && d < m && d > 1e-4) { k = Math.min(m, d + 0.04); p.x = hx + dx / d * k; p.z = hz + dz / d * k; }
      m = k;
    }
  }
  return pts;
}

// the shader: after the skin's bones have bent it, each vertex carried by the four points of the net around it
const CLOTH_GLSL = `
  { float rf = aCloth.y * ${R}.0; int r0 = min(int(floor(rf)), ${R}), r1 = min(r0 + 1, ${R}); float fr = rf - float(r0);
    float sf = aCloth.x * ${S}.0; int s0 = int(floor(sf)) % ${S}, s1 = (s0 + 1) % ${S}; float fs = fract(sf);
    vec3 d0 = mix(uClothD[r0 * ${S} + s0], uClothD[r0 * ${S} + s1], fs), d1 = mix(uClothD[r1 * ${S} + s0], uClothD[r1 * ${S} + s1], fs);
    transformed += mix(d0, d1, fr);
    // (and the cloth itself kept off the legs, every thread of it: the net's points stand a hand apart, and between them
    //  a knee put forward came through the front of a coat)
    float lk = smoothstep(0.02, 0.16, aCloth.y);
    if (lk > 0.0 && uClothL[0].w > 0.0) for (int k = 0; k < 4; k++) { vec4 A = uClothL[k * 2], B = uClothL[k * 2 + 1]; vec3 ab = B.xyz - A.xyz; float u = clamp(dot(transformed - A.xyz, ab) / max(1e-5, dot(ab, ab)), 0.0, 1.0);
      vec3 q = transformed - A.xyz - ab * u; float l = length(q), r = mix(A.w, B.w, u) + uClothO; if (l < r && l > 1e-4) transformed += q * ((r - l) * 0.72 / l * lk); } }`;   // (most of the way: a pocket's flap stays outside its pocket)
const CLOTH_DECL = `attribute vec2 aCloth; uniform vec3 uClothD[${N}]; uniform vec4 uClothL[8]; uniform float uClothO;`;
// (each cloth material's own original, without the cloth: kept apart from userData, which a copy turns to plain JSON)
const CLOTH_SRC = new WeakMap();
export const clothSrcOf = m => CLOTH_SRC.get(m);
// (and each cloth mesh's simulation: likewise kept out of userData — a loop in it would throw when copied)
const SIM_OF = new WeakMap();
export const clothSimOf = o => SIM_OF.get(o);
function clothMaterial(src, uni) {
  // (a copy: its grain laid on again — a copy keeps none of the shader — and whatever else was on it, then the cloth)
  const m = src.clone();
  CLOTH_SRC.set(m, src);
  if (src.userData.detail) addDetail(m, src.userData.detail);
  inheritHooks(src, m);
  addHook(m, sh => {
    sh.uniforms.uClothD = uni; sh.uniforms.uClothL = uni.legs; sh.uniforms.uClothO = uni.over;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\n" + CLOTH_DECL).replace("#include <skinning_vertex>", "#include <skinning_vertex>" + CLOTH_GLSL);
  }, "cloth");
  return m;
}
// its shadow: cast from the cloth where it has moved to, not where the bones alone would have left it
function clothDepth(uni) {
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  d.onBeforeCompile = sh => {
    sh.uniforms.uClothD = uni; sh.uniforms.uClothL = uni.legs; sh.uniforms.uClothO = uni.over;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\n" + CLOTH_DECL).replace("#include <skinning_vertex>", "#include <skinning_vertex>" + CLOTH_GLSL);
  };
  d.customProgramCacheKey = () => "clothdepth" + N;
  return d;
}
// (as one flat array of numbers, not N vectors: three hands that to the GPU as it is, where vectors it copied out into
//  one each time a piece was drawn — every man's coat, in the shadow too, every frame)
const newUni = (over = 0) => ({ value: new Float32Array(N * 3), legs: { value: new Float32Array(32) }, over: { value: over } });

// put cloth on a person: their model's scene, as made for them (see useModel)
export function attachCloth(P, scene) {
  const meshes = [];
  scene.traverse(o => { if (o.isSkinnedMesh && o.material && !Array.isArray(o.material) && (PARTS.test(o.material.name || "") || o.userData.made === 2 && /_(sash|metal)$/.test(o.material.name || "") && !/_b$/.test(o.name))) meshes.push(o); });
  // (a coat's buttons and the ends of a sash go with the coat; the coat first, the net is hung from it)
  const trim = o => /_(sash|metal)$/.test(o.material.name); meshes.sort((a, b) => trim(a) - trim(b)); if (meshes.length && trim(meshes[0])) return null;
  if (!meshes.length) return null;
  const bones = meshes[0].skeleton.bones, bi = n => bones.findIndex(b => b.name === n);
  const hipI = bi("hips"); if (hipI < 0) return null;
  const B = n => bones[bi(n)] || bones[bi(n.replace(".", ""))];   // (the loader takes the dots out of their names: for want of this the legs were never found, and pushed nothing)
  const hips = bones[hipI], legs = [["thigh.L", "shin.L"], ["shin.L", "foot.L"], ["thigh.R", "shin.R"], ["shin.R", "foot.R"]].map(([a, b]) => [B(a), B(b)]).filter(([a, b]) => a && b);
  const legSet = new Set(bones.map((b, i) => /^(thigh|shin)/.test(b.name) ? i : -1).filter(i => i >= 0));
  const armSet = new Set(bones.map((b, i) => /^(shoulder|upper_arm|forearm|hand)/.test(b.name) ? i : -1).filter(i => i >= 0));
  // (where the hips are in the shape's own space at rest)
  const hipRest = new THREE.Vector3().setFromMatrixPosition(_m.copy(meshes[0].skeleton.boneInverses[hipI]).invert().premultiply(new THREE.Matrix4().copy(meshes[0].bindMatrix).invert()));
  // (only what hangs below the waist: a coat's body above it, sleeves and all, is left as it was)
  const hanging = meshes.filter(o => { o.geometry.computeBoundingBox(); return o.geometry.boundingBox.min.y < hipRest.y - (trim(o) ? 0.02 : 0.25); });
  if (hanging.every(trim)) return null;
  if (!hanging.length) return null;
  const top = hipRest.y + 0.02, lo = Math.min(...hanging.filter(o => !trim(o)).map(o => o.geometry.boundingBox.min.y));
  const C = { P, slim: meshes.some(o => /_skirt$/.test(o.material.name)), hips, legs, spine: B("spine"), parts: [], frame: -1, t: 0, pts: null };
  const geos = [];
  for (const o of hanging) {
    // (the flowing shape a copy of the model's, made once and shared by everyone wearing it)
    const g0 = o.geometry;
    let g = g0.userData.clothGeo;
    if (!g) { g = g0.clone(); g.userData = { clothSrc: g0 }; g0.userData.clothGeo = g; }
    o.geometry = g; geos.push(g);
    const info = prepare(g, top, lo, hipRest.x, hipRest.z, armSet);
    if (/_metal$/.test(o.material.name) && !info.own) { info.own = true; const q = g.attributes.position; for (let i = 0; i < q.count; i++) if (Math.abs(q.getX(i)) < 0.036 && q.getY(i) > 0.8) info.at[i * 2 + 1] = 0; }   // (a waistcoat's buttons: the waistcoat's)
    reweight(info, hipI, legSet);
    const uni = newUni(/_apron$/.test(o.material.name) ? 0.014 : /_sash$/.test(o.material.name) ? 0.012 : /_metal$/.test(o.material.name) ? 0.003 : 0);
    o.material = clothMaterial(o.material, uni); o.customDepthMaterial = clothDepth(uni);
    C.parts.push({ o, uni }); SIM_OF.set(o, C);
    o.onBeforeRender = renderer => step(C, renderer.info.render.frame);
  }
  // (the net at rest: worked out once for each model, from all its hanging pieces together)
  C.rest = geos[0].userData.clothNet ??= restNet(geos.filter((g, i) => !trim(hanging[i])), top, lo, hipRest.x, hipRest.z);
  C.hipRest = hipRest;
  // (how it hangs: as made, but never drawn in going down — the shapes as made bellied out over the knees and tucked in
  //  at the hem, so every skirt and apron stood like a jar; cloth falls straight from the widest of hips and knees, or
  //  flares)
  C.hang = geos[0].userData.clothHang ??= hangNet(C.rest, hipRest.x, hipRest.z);
  // (the cloth's own lengths between neighbouring points, as it hangs: down, and round)
  C.down = new Float32Array(N); C.round = new Float32Array(N);
  for (let r = 1; r <= R; r++) for (let s = 0; s < S; s++) C.down[id(r, s)] = C.hang[id(r, s)].distanceTo(C.hang[id(r - 1, s)]);
  for (let r = 0; r <= R; r++) for (let s = 0; s < S; s++) C.round[id(r, s)] = C.hang[id(r, s)].distanceTo(C.hang[id(r, s + 1)]);
  P.cloth = C;
  return C;
}

// a person's pieces made one (a battle's crowd, see mergeRig): the one mesh moves with the same net as the pieces did
export function clothMerged(C, sk) {
  const uni = newUni();
  sk.material = clothMaterial(sk.material, uni); sk.customDepthMaterial = clothDepth(uni);
  const part = { o: sk, uni }; C.parts.push(part);
  sk.onBeforeRender = renderer => step(C, renderer.info.render.frame);
  return () => { const i = C.parts.indexOf(part); if (i >= 0) C.parts.splice(i, 1); };
}

// a point kept out of a capsule (a leg, the body): pushed out to its surface, along the shortest way
function outOf(p, a, b, rad) {
  _b.subVectors(b, a); const L2 = _b.lengthSq();
  const t = L2 ? Math.max(0, Math.min(1, _c.subVectors(p, a).dot(_b) / L2)) : 0;
  _c.copy(a).addScaledVector(_b, t);
  const d = p.distanceTo(_c);
  if (d >= rad) return false;
  if (d > 1e-5) p.sub(_c).multiplyScalar(rad / d).add(_c); else p.y += rad;
  return true;
}

// a point kept out of a solid thing (a collider of the world: a box, a turned box, or a round post), pushed out sideways
// the shortest way
function offObject(p, o) {
  if (p.y > o.y1 || p.y < o.y0) return;
  const pad = 0.015;
  if (o.type === "box") {
    if (p.x <= o.x0 - pad || p.x >= o.x1 + pad || p.z <= o.z0 - pad || p.z >= o.z1 + pad) return;
    const l = p.x - o.x0 + pad, r = o.x1 + pad - p.x, n = p.z - o.z0 + pad, f = o.z1 + pad - p.z, m = Math.min(l, r, n, f);
    if (m > 0.25) return;   // (a thing he's stood inside of, not met: left alone, or the hem leapt to its edge)
    if (m === l) p.x -= l; else if (m === r) p.x += r; else if (m === n) p.z -= n; else p.z += f;
  } else if (o.type === "obox") {
    const wx = p.x - o.x, wz = p.z - o.z, u = wx * o.c - wz * o.s, v = wx * o.s + wz * o.c, hu = o.hw + pad, hv = o.hd + pad;
    if (Math.abs(u) >= hu || Math.abs(v) >= hv) return;
    if (Math.min(hu - Math.abs(u), hv - Math.abs(v)) > 0.25) return;
    let nu = u, nv = v;
    if (hu - Math.abs(u) < hv - Math.abs(v)) nu = Math.sign(u || 1) * hu; else nv = Math.sign(v || 1) * hv;
    p.x = o.x + nu * o.c + nv * o.s; p.z = o.z - nu * o.s + nv * o.c;
  } else {
    const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), rr = o.r + pad;
    if (d >= rr || rr - d > 0.25) return;
    if (d > 1e-5) { p.x = o.x + dx / d * rr; p.z = o.z + dz / d * rr; } else p.x += rr;
  }
}

// one step of the cloth, once a frame however many pieces of it are drawn
const G_ = new THREE.Vector3(0, -9.8, 0);
const _W = new THREE.Matrix4(), _T = new THREE.Matrix4();
// (how often a net is worked, by how far it is from the eye: every frame near to, every other or third further off, and
//  past seventy metres not at all — its hem stays as it last hung, which no one can tell at that distance. A battle's
//  hundred and sixty skirts and coats each worked every frame took the field from sixty frames a second to twenty)
function step(C, frame) {
  if (C.frame === frame) return; C.frame = frame;
  const cam = typeof window !== "undefined" && window.__camera;
  if (cam && C.pts) {
    const h = C.hips.matrixWorld.elements, e = cam.matrixWorld.elements, d2 = (h[12] - e[12]) ** 2 + (h[13] - e[13]) ** 2 + (h[14] - e[14]) ** 2;
    const every = d2 > 4900 ? 0 : d2 > 1225 ? 3 : d2 > 324 ? 2 : 1;
    if (every === 0) { C.last = performance.now() / 1000; return; }
    if (every > 1 && (frame + (C.phase ??= Math.floor(Math.random() * 3))) % every) return;
  }
  const now = performance.now() / 1000, dt = Math.min(1 / 30, C.last ? now - C.last : 1 / 60); C.last = now;
  if (dt <= 0) return;
  // (worked as the piece is drawn, the scene's places all just worked out: read as they stand, not worked out again from
  //  the scene down for every net)
  const hips = C.hips;
  const HW = hips.matrixWorld, scale = _v.setFromMatrixScale(HW).y || 1;
  // (shape space to the world, through the hips as they stand now: a point hung wholly from the hips goes where the skin
  //  carries it — the hips now, times their inverse at rest, times where the shape was bound)
  const mesh = C.parts[0].o, sk = mesh.skeleton, hipI = sk.bones.indexOf(hips);
  _W.multiplyMatrices(HW, sk.boneInverses[hipI]).multiply(mesh.bindMatrix);
  if (!C.T) C.T = C.rest.map(() => new THREE.Vector3());
  const T = C.T; for (let i = 0; i < N; i++) T[i].copy(C.rest[i]).applyMatrix4(_W);
  // (and where it would hang, standing: the pull of the cut is toward that)
  if (!C.TT) C.TT = C.rest.map(() => new THREE.Vector3());
  const TT = C.TT; for (let i = 0; i < N; i++) TT[i].copy(C.hang[i]).applyMatrix4(_W);
  if (!C.pts || T[0].distanceTo(C.pts[0]) > 3) { C.pts = TT.map(p => p.clone()); C.prev = TT.map(p => p.clone()); }
  const P = C.pts, Q = C.prev;
  // (how upright the hips are: 1 standing, 0 lying — and how much of the garment's cut it keeps)
  const up = Math.max(0, _a.set(0, 1, 0).applyMatrix3(_n3.setFromMatrix4(HW)).normalize().y), keep = Math.max(0, (up - 0.55) / 0.45);
  /* (a body that isn't in the world, as a portrait's: no ground and nothing about it but itself) */
  const Gw = typeof window !== "undefined" && !(C.P && C.P.offWorld) && window.G, gy = Gw && Gw.world && Gw.world.heightAt ? (x, z) => Gw.world.heightAt(x, z) : null;
  const at = o => new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
  const legs = C.legs.map(([a, b]) => [at(a), at(b)]);
  const pelvis = at(hips), chest = C.spine ? at(C.spine) : pelvis.clone();
  const seat = C.P && C.P.sitting > 0.5 ? pelvis.y - 0.1 * scale : null;
  // (the ground once, under the hips: under one person it's as good as flat — looked up for every point of the net, six
  //  times over, it was most of the cost)
  const g0 = gy ? gy(pelvis.x, pelvis.z) + 0.02 : null;
  const LR = [0.112 * scale, 0.082 * scale], BR = 0.122 * scale, pull = (1 - Math.pow(0.18, dt)) * keep * keep;
  const minR = (0.45 + 0.43 * keep) / 1.06;
  // (and the things about him — a bench, a table, a barrel, a wall, a trunk: the cloth that meets one is pushed aside by it)
  const col = Gw && Gw.world && Gw.world.col, objs = col && col.near ? [...col.near(pelvis.x, pelvis.z, 1)].filter(o => !o.disabled && o.y1 > (g0 ?? pelvis.y - 1) - 0.1 && o.y0 < pelvis.y) : [];
  // (not sat on something, though: the seat under him is the seat's business, above)
  if (seat) objs.length = 0;
  // move: what is left of its last step, weight, and while standing the garment's own hang
  for (let r = 1; r <= R; r++) for (let s = 0; s < S; s++) {
    const i = id(r, s), p = P[i], q = Q[i];
    // (heavy wool, damped hard: it doesn't sway or flap of itself, in the wind or from the way you move — only a knee
    //  or a thing it meets moves it, and it settles back)
    _a.subVectors(p, q).multiplyScalar(0.38);
    q.copy(p); p.add(_a).addScaledVector(G_, dt * dt);
    if (pull > 0) p.lerp(TT[i], pull * (0.35 + 0.65 * r / R));
  }
  // hold it together: sewn to the waist; never longer than the cloth between neighbours (though free to bunch); out of
  // the legs, the body and the ground
  for (let s = 0; s < S; s++) P[id(0, s)].copy(T[id(0, s)]);
  for (let it = 0; it < 6; it++) {
    for (let r = 1; r <= R; r++) for (let s = 0; s < S; s++) {
      // (down from the point above: the one above pinned at the waist, else the two share the correction)
      const i = id(r, s), j = id(r - 1, s), L = C.down[i] * scale * 1.02;
      _a.subVectors(P[i], P[j]); const d = _a.length();
      if (d > L) { const k = (d - L) / d; if (r === 1) P[i].addScaledVector(_a, -k); else { P[i].addScaledVector(_a, -k * 0.5); P[j].addScaledVector(_a, k * 0.5); } }
      // (round, to the next along the ring)
      const n = id(r, s + 1), Ln = C.round[i] * scale * 1.06;
      _a.subVectors(P[n], P[i]); const dn = _a.length();
      if (dn > Ln) { const k = (dn - Ln) / dn * 0.5; P[i].addScaledVector(_a, k); P[n].addScaledVector(_a, -k); }
      // (and not much shorter, while standing: a skirt's hem is a ring of cloth that keeps its round — left free to
      //  shrink, gravity drew the hem in under the knees and every skirt stood like a jar; fallen, it bunches as it likes)
      else if (dn < Ln * minR && dn > 1e-6) { const k = (dn - Ln * minR) / dn * 0.5; P[i].addScaledVector(_a, k); P[n].addScaledVector(_a, -k); }
    }
    for (let r = 1; r <= R; r++) for (let s = 0; s < S; s++) {
      const p = P[id(r, s)];
      for (let k = 0; k < legs.length; k++) outOf(p, legs[k][0], legs[k][1], LR[k & 1]);   // (the thigh in its breeches, fuller than the shin)
      outOf(p, pelvis, chest, BR);
      // (sitting — on a bench, a log, in the saddle — the seat under him: cloth over it rests on it and falls from its edge)
      if (seat && Math.hypot(p.x - pelvis.x, p.z - pelvis.z) < 0.3 * scale && p.y < seat) p.y = seat;
      for (const o of objs) offObject(p, o);
      if (g0 !== null) { const g = g0; if (p.y < g) { p.y = g; const q = Q[id(r, s)]; q.x = p.x * 0.6 + q.x * 0.4; q.z = p.z * 0.6 + q.z * 0.4; } }
    }
  }
  // (each piece: how far each point of the net is from where the bones alone would put it, in the piece's own space)
  for (const part of C.parts) {
    const o = part.o;
    _n3.setFromMatrix4(_T.copy(o.matrixWorld).invert());
    const U = part.uni.value, d = _d3, LU = part.uni.legs.value;
    // (the legs as the piece has them: knee-breeches full at the thigh, a boot or a stocking below)
    for (let k = 0; k < legs.length && k < 4; k++) for (let e = 0; e < 2; e++) { d.copy(legs[k][e]).applyMatrix4(_T); const i = (k * 2 + e) * 4; LU[i] = d.x; LU[i + 1] = d.y; LU[i + 2] = d.z; LU[i + 3] = C.slim ? [0.108, 0.09, 0.086, 0.058][(k & 1) * 2 + e] : [0.128, 0.113, 0.106, 0.066][(k & 1) * 2 + e]; }
    for (let i = 0; i < N; i++) { d.subVectors(P[i], T[i]); if (d.lengthSq() > 1.44) d.setLength(1.2); d.applyMatrix3(_n3).toArray(U, i * 3); }
  }
}
