// ===========================================================================
//  FORESTER: RECKONING — Copyright (c) 2026 Roan Fraese / DeadlyDog Productions
// ===========================================================================

// GARMENTS. The models' skirts, aprons and coat-skirts were cut as smooth cones with a ripple in them: from a little way
// off they read as bells of painted tin. Here, as each person's model loads, the cloth is hung as cloth hangs — a full
// skirt gathered at the waist into a few deep folds that broaden and deepen to the hem, the hem itself rising and
// falling with them; the front of it flattened where the apron lies over it, and the apron in its own few soft folds
// laid on top; the skirts of a coat pleated at the hips and the back, where the 1680s cut them full, and plain in front
// where the pockets are. The cloth is first cut finer (each triangle into four) so a fold has the points to bend on; the
// light is bent with it. The same folds are read again by the cloth's shader (see models.js weaveHook) for its shading.

import { THREE } from "./core.js";

// ---- each triangle into four: a fold needs the points to bend on ----
function subdivide(g, only = null) {
  const idx = g.index ? g.index.array : null; if (!idx) return g;
  const A = g.attributes, n0 = A.position.count, names = Object.keys(A);
  const mids = new Map(), extra = [];
  const mid = (a, b) => { const k = a < b ? a * n0 + b : b * n0 + a; let m = mids.get(k); if (m === undefined) { m = n0 + extra.length; extra.push([a, b]); mids.set(k, m); } return m; };
  const tris = [];
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i], b = idx[i + 1], c = idx[i + 2];
    if (only && !only(a, b, c)) { tris.push(a, b, c); continue; }
    const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
    tris.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
  }
  const n1 = n0 + extra.length, out = new THREE.BufferGeometry();
  for (const nm of names) {
    const src = A[nm], s = src.itemSize, Arr = src.array.constructor, dst = new Arr(n1 * s);
    // (the stored numbers as they are: a colour packed into bytes stays in bytes)
    const raw = src.isInterleavedBufferAttribute ? (i, k) => src.data.array[i * src.data.stride + src.offset + k] : (i, k) => src.array[i * s + k];
    for (let i = 0; i < n0; i++) for (let k = 0; k < s; k++) dst[i * s + k] = raw(i, k);
    if (nm === "skinIndex" || nm === "skinWeight") continue;   // (the bones, below)
    for (let e = 0; e < extra.length; e++) { const [a, b] = extra[e]; for (let k = 0; k < s; k++) dst[(n0 + e) * s + k] = (raw(a, k) + raw(b, k)) / 2; }
    out.setAttribute(nm, new THREE.BufferAttribute(dst, s, src.normalized));
  }
  // (a point between two takes both ends' bones, half each, the four strongest kept)
  if (A.skinIndex && A.skinWeight) {
    const SI = A.skinIndex, SW = A.skinWeight, WINT = SW.normalized && !(SW.array instanceof Float32Array), WMAX = WINT ? (SW.array instanceof Uint8Array ? 255 : 65535) : 1, si = new SI.array.constructor(n1 * 4), sw = new SW.array.constructor(n1 * 4);
    const rI = (i, k) => SI.array[i * 4 + k], rW = (i, k) => SW.array[i * 4 + k];
    for (let i = 0; i < n0; i++) for (let k = 0; k < 4; k++) { si[i * 4 + k] = rI(i, k); sw[i * 4 + k] = rW(i, k); }
    for (let e = 0; e < extra.length; e++) {
      const [a, b] = extra[e], acc = new Map();
      for (const v of [a, b]) for (let k = 0; k < 4; k++) { const w = rW(v, k); if (w > 0) { const j = rI(v, k); acc.set(j, (acc.get(j) || 0) + w / 2); } }
      const top = [...acc].sort((p, q) => q[1] - p[1]).slice(0, 4), sum = top.reduce((s, p) => s + p[1], 0) || 1;
      // (weights kept as the file keeps them: whole numbers to 255 when it packs them small, summing to the full)
      // (rounded, and what rounding lost or gained given to the strongest: never more than the full, which a byte
      //  stored as a wrapped-round weight that flung the point a metre off)
      const ws = top.map(p => WINT ? Math.round(p[1] / sum * WMAX) : p[1] / sum);
      if (WINT && ws.length) ws[0] += WMAX - ws.reduce((a, b) => a + b, 0);
      for (let k = 0; k < 4; k++) { si[(n0 + e) * 4 + k] = top[k] ? top[k][0] : 0; sw[(n0 + e) * 4 + k] = k < ws.length ? Math.max(0, ws[k]) : 0; }
    }
    out.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4, SI.normalized));
    out.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4, SW.normalized));
  }
  out.setIndex(new THREE.BufferAttribute(n1 > 65535 ? new Uint32Array(tris) : new Uint16Array(tris), 1));
  if (!only) for (const gr of g.groups) out.addGroup(gr.start * 4, gr.count * 4, gr.materialIndex);
  out.userData = { ...g.userData };
  return out;
}

// ---- the folds: a field round the body (a: the angle from the front, t: 0 at the waist, 1 at the hem) giving how
// far out the cloth stands. Rounded crests, the folds wandering a little as they fall, never quite evenly spaced ----
export function foldField(spec) {
  const { n, amp, seed = 0 } = spec, ph = [1.7, 4.1, 2.9, 0.6].map(p => p + seed * 1.37);
  const theta = (a, t) => a * n + 0.9 * Math.sin(a * 2 + ph[0]) + 0.45 * Math.sin(a * 3 + ph[1]) + t * 0.7 * Math.sin(a * 1 + ph[2]);
  const F = (a, t) => {
    const th = theta(a, t), c = Math.cos(th);
    // (a crest is a round tube of cloth, a valley a sharper crease between two)
    const prof = c > 0 ? Math.pow(c, 0.75) : -Math.pow(-c, 1.25);
    return amp(a, t) * (prof * 0.85 + 0.15 * Math.cos(th * 2 + ph[3]));
  };
  F.amp = amp; return F;
}

// ---- hang one piece on its fold field: out along the radius from the hips, the light bent to match ----
const _n = new THREE.Vector3();
function hang(g, F, opts) {
  const { top, bot, cx = 0, cz = 0, k = 1, rw = null, hem = 0, keep = null, gather = 0 } = opts;
  const P = g.attributes.position, N = g.attributes.normal, span = Math.max(0.1, top - bot), e = 0.004;
  // (how deep in a fold each point lies, -1 in the hollow to 1 on the crest, scaled by how deep the folds are there:
  //  for the shader, which darkens the hollows the light can't get into)
  // (and, second, how gathered it is: a skirt's and an apron's top drawn in on its string into fine pleats)
  const fa_ = g.attributes.aFold ? g.attributes.aFold.array : new Float32Array(P.count * 2);
  for (let i = 0; i < P.count; i++) {
    let x = P.getX(i) - cx, y = P.getY(i), z = P.getZ(i) - cz;
    if (y > top || (keep && keep(x, y, z))) continue;
    const t = Math.min(1, Math.max(0, (top - y) / span));
    let r = Math.hypot(x, z); if (r < 1e-4) continue;
    const a = Math.atan2(x, z), sa = Math.sin(a), ca = Math.cos(a);
    // (the flare drawn in, toward the waist's own width at this angle)
    if (k !== 1 && rw) { const w = rw(a); if (r > w) r = w + (r - w) * (1 - (1 - k) * Math.min(1, t * 1.6)); }
    const f = F(a, t), R = r + f;
    const fa = (F(a + e, t) - F(a - e, t)) / (2 * e), ft = (F(a, Math.min(1, t + 0.02)) - F(a, Math.max(0, t - 0.02))) / (Math.min(1, t + 0.02) - Math.max(0, t - 0.02) || 1);
    // (and the hem rising and falling with the folds: the crests hang a little lower)
    const dy = hem && F.amp ? -hem * Math.pow(t, 4) * Math.max(-1, Math.min(1, (F.own ? F.own(a, t) : f) / (F.amp(a, t) + 1e-4))) * Math.min(1, F.amp(a, t) / 0.025) : 0;
    P.setXYZ(i, sa * R + cx, y + dy, ca * R + cz);
    fa_[i * 2 + 1] = gather;
    if (F.amp) fa_[i * 2] = Math.max(-1, Math.min(1, (F.own ? F.own(a, t) : f) / (F.amp(a, t) + 1e-4))) * Math.min(1, F.amp(a, t) / 0.02);
    if (N) {
      _n.fromBufferAttribute(N, i);
      const nr = _n.x * sa + _n.z * ca;                     // (how much of the normal faces out from the body)
      const fy = -ft / span;                                 // (the slope down the cloth, per metre)
      const tx = ca, tz = -sa;                               // (round the body)
      _n.x += nr * (-(fa / R) * tx); _n.z += nr * (-(fa / R) * tz); _n.y += nr * (-fy);
      _n.normalize(); N.setXYZ(i, _n.x, _n.y, _n.z);
    }
  }
  if (!g.attributes.aFold) g.setAttribute("aFold", new THREE.BufferAttribute(fa_, 2));
  P.needsUpdate = true; if (N) N.needsUpdate = true;
  g.computeBoundingBox(); g.computeBoundingSphere();
}

// the waist's width at each angle round the body, measured from the top of the piece
function waistOf(g, top) {
  const B = 36, sum = new Float32Array(B), cnt = new Float32Array(B), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const y = P.getY(i); if (y < top - 0.03) continue; const x = P.getX(i), z = P.getZ(i), b = Math.floor(((Math.atan2(x, z) / (Math.PI * 2)) + 1) % 1 * B) % B; sum[b] += Math.hypot(x, z); cnt[b]++; }
  let last = 0.18; const w = new Float32Array(B);
  for (let b = 0; b < B; b++) { w[b] = cnt[b] ? sum[b] / cnt[b] : 0; }
  for (let b = 0; b < B; b++) if (!w[b]) { w[b] = last; } else last = w[b];
  return a => { const u = (((a / (Math.PI * 2)) % 1) + 1) % 1 * B, b0 = Math.floor(u) % B, b1 = (b0 + 1) % B, f = u - Math.floor(u); return w[b0] * (1 - f) + w[b1] * f; };
}

// the bodice's width at each angle, just above the waist: the body's own cloth there
function bodiceOf(scene, who) {
  const B = 36, mx = new Float32Array(B); let any = false;
  scene.traverse(o => { if (!o.isMesh || !/_body/.test(o.name) || !/_coat$/.test(o.material?.name || "")) return;
    const P = o.geometry.attributes.position;
    for (let i = 0; i < P.count; i++) { const y = P.getY(i); if (y < 0.97 || y > 1.04) continue; const x = P.getX(i), z = P.getZ(i), b = Math.floor(((Math.atan2(x, z) / (Math.PI * 2)) + 1) % 1 * B) % B; mx[b] = Math.max(mx[b], Math.hypot(x, z)); any = true; } });
  if (!any) return null;
  for (let b = 0; b < B; b++) if (!mx[b]) mx[b] = mx[(b + B - 1) % B] || mx[(b + 1) % B];
  return a => { const u = (((a / (Math.PI * 2)) % 1) + 1) % 1 * B, b0 = Math.floor(u) % B, b1 = (b0 + 1) % B, f = u - Math.floor(u); return mx[b0] * (1 - f) + mx[b1] * f; };
}
// draw a piece's top in to sit `gap` out from the bodice, less and less down to the hips; a band at the top (the
// apron's) made narrower too
function pullWaist(g, top, bodice, gap, band = false) {
  const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    let x = P.getX(i), y = P.getY(i), z = P.getZ(i); const r = Math.hypot(x, z); if (r < 1e-4) continue;
    const a = Math.atan2(x, z), want = bodice(a) + gap, over = r - want;
    if (band && y > 0.925) { y = 0.952 + (y - 0.952) * 0.6; }
    const w = band && y > 0.925 ? 1 : 1 - sm(top - 0.03, top - 0.2, y);
    if (over > 0 && w > 0) { const r2 = r - over * w * 0.9; x *= r2 / r; z *= r2 / r; }
    P.setXYZ(i, x, y, z);
  }
  P.needsUpdate = true;
}
// (the clothes of the newest models were cut and hung on a dressmaker's dummy before they came here — see
// tools/wardrobe — their folds are their own: nothing here re-hangs them)
export const made = o => (o.userData.made || (o.parent && o.parent.userData.made)) === 2;
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const SEED = k => { let h = 7; for (const c of k) h = (h * 31 + c.charCodeAt(0)) % 997; return h / 97; };

// ---- the whole wardrobe of one model, as it loads ----
export function tailor(key, scene) {
  if (!/_far$/.test(key)) try { tailorCravat(key, scene); tailorBodice(key, scene); } catch (e) { console.warn("cravat", key, e); }
  const near = !/_far$/.test(key), who = key.replace(/_far$/, ""), seed = SEED(who);
  const mesh = {};
  scene.traverse(o => { if (!o.isMesh || !o.geometry || o.geometry.userData.tailored) return; const nm = (o.material?.name || "").split("_").pop().replace(/\.\d+$/, ""); if (o.name === who + "_" + nm || o.name === key + "_" + nm) if (!made(o)) mesh[nm] = o;
    // (theirs the gathers at the waist all the same, drawn by the shader: a skirt's and an apron's top on its string)
    else if ((nm === "skirt" || nm === "apron") && !o.geometry.attributes.aFold) { const n = o.geometry.attributes.position.count, f = new Float32Array(n * 2); for (let i = 0; i < n; i++) f[i * 2 + 1] = 1; o.geometry.setAttribute("aFold", new THREE.BufferAttribute(f, 2)); } });
  const cut = o => { if (near) { o.geometry = subdivide(o.geometry); } o.geometry.userData.tailored = true; return o.geometry; };
  // the skirt and the apron over it
  if (mesh.skirt) {
    const g0 = mesh.skirt.geometry; g0.computeBoundingBox(); const top = g0.boundingBox.max.y, bot = g0.boundingBox.min.y;
    if (top - bot > 0.6) {
      // (the skirt's waist drawn in to the bodice's: on a broad woman it stood out from her like a barrel's rim, the
      //  apron's band round it a ring)
      const bodice = bodiceOf(scene, who);
      if (bodice) { pullWaist(g0, top, bodice, 0.012); if (mesh.apron) pullWaist(mesh.apron.geometry, top, bodice, 0.02, true); }
      const rw = waistOf(g0, top);
      // (a wide woman's skirt flared out to a bell half again her width: drawn in to hang more nearly straight)
      let hemX = 0; const P = g0.attributes.position; for (let i = 0; i < P.count; i++) if (P.getY(i) < bot + 0.05) hemX = Math.max(hemX, Math.abs(P.getX(i)));
      const wX = rw(Math.PI / 2), k = hemX > 0.41 ? Math.max(0.6, (0.41 - wX) / (hemX - wX)) : 1;
      const apron = !!mesh.apron;
      const amp = (a, t) => (0.004 + 0.034 * Math.pow(t, 1.1)) * (apron ? 1 - 0.7 * sm(1.25, 0.75, Math.abs(a)) : 1);
      const F = foldField({ n: 13, amp, seed });
      hang(cut(mesh.skirt), F, { top, bot, k, rw, hem: 0.014, gather: 1 });
      mesh.skirt.geometry.userData.folds = { n: 13, seed, top, bot };
      if (mesh.apron) {
        const ga = mesh.apron.geometry; ga.computeBoundingBox();
        const atop = ga.boundingBox.max.y;
        // (the apron lies on the skirt: carried by the skirt's own folds where it touches it, with a few of its own)
        const FA = foldField({ n: 11, amp: (a, t) => 0.003 + 0.018 * Math.pow(t, 0.9), seed: seed + 3 });
        const at0 = atop - 0.04, FB = (a, t) => F(a, Math.min(1, Math.max(0, (top - (at0 - t * (at0 - 0.24))) / (top - bot)))) + FA(a, t) + FA.amp(a, t);   // (its folds stand out from the skirt, never into it)
        FB.amp = FA.amp; FB.own = FA;
        hang(cut(mesh.apron), FB, { top: atop - 0.04, bot: 0.24, k, rw, hem: 0.006, gather: 1, keep: (x, y) => y > 0.925 });
      }
    }
  }
  // the skirts of a coat: pleated at the hips and behind, plain in front by the pockets
  if (mesh.coat) {
    const g0 = mesh.coat.geometry; g0.computeBoundingBox(); const bot = g0.boundingBox.min.y, top = 0.955;
    if (bot < 0.75) {
      // (the pleats in two fans, one behind each hip where the side vents open; the back's two panels between them
      //  hang plainer, in a few soft folds; the fronts plain)
      const fan = a => Math.exp(-Math.pow((Math.abs(a) - 1.95) / 0.38, 2));
      const amp = (a, t) => (0.002 + 0.03 * Math.pow(t, 1.1)) * (0.1 + 0.25 * sm(1.05, 1.55, Math.abs(a)) + 0.75 * fan(a));
      // (a forest man's tunic or breechcloth is no tailor's coat: a few loose folds all round, no pleats)
      const rough = /raider|warrior/.test(who);
      const F = rough ? foldField({ n: 7, amp: (a, t) => 0.003 + 0.012 * t, seed: seed + 7 }) : foldField({ n: 19, amp, seed: seed + 7 });
      // (the cuffs, low on the arms, are none of the skirts': left where they are)
      const P0 = g0.attributes.position, low = (a, b, c) => P0.getY(a) < 0.975 && P0.getY(b) < 0.975 && P0.getY(c) < 0.975;
      if (near) mesh.coat.geometry = subdivide(g0, low); mesh.coat.geometry.userData.tailored = true;
      hang(mesh.coat.geometry, F, { top, bot, hem: 0.006, keep: (x, y) => Math.abs(x) > 0.2 && y > 0.94 });
    }
  }
  if (near) try { occlusion(scene); } catch (e) { console.warn("occlusion", key, e); }
}

// ---- the shade in the cloth's hollows: under a collar, in the armpits, where a coat's skirts close over the breeches,
// between the folds of a skirt, under an apron's band. The light of the sky gets in there less, and a tailor's dummy lit
// evenly all over read as painted tin. Worked out once as the model loads, for every point of it: how much of the sky
// above that point the rest of the person hides, each little patch of their surface close by taken as a disc (Bunnell's
// way, after GPU Gems 2). Kept on the points as aOcc, 0 open to the sky, 1 shut in; the shaders darken by it. ----
function occlusion(scene) {
  scene.updateMatrixWorld(true);
  const meshes = []; let dressed = false;
  scene.traverse(o => { if (o.isMesh && o.geometry?.attributes.position && o.geometry.index && !o.geometry.attributes.aOcc) { meshes.push(o); if (/_(coat|skirt|linen|legs|vest|apron)(\.\d+)?$/.test(o.material?.name || "")) dressed = true; } });
  if (!meshes.length || !dressed) return;   // (people only: a ship or a tree has its own)
  // the emitters: the triangles, merged by 2 cm cells (each mesh apart, so a coat and the body under it never blend)
  const R = 0.09, CELL = 0.02, em = new Map(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  const ck = (x, y, z) => ((x + 1024) * 2048 + (y + 1024)) * 2048 + (z + 1024);
  meshes.forEach((o, mi) => {
    const P = o.geometry.attributes.position, I = o.geometry.index.array, M = o.matrixWorld;
    for (let i = 0; i < I.length; i += 3) {
      a.fromBufferAttribute(P, I[i]).applyMatrix4(M); b.fromBufferAttribute(P, I[i + 1]).applyMatrix4(M); c.fromBufferAttribute(P, I[i + 2]).applyMatrix4(M);
      n.crossVectors(e1.subVectors(b, a), e2.subVectors(c, a)); const ar = n.length() / 2; if (ar < 1e-9) continue;
      const cx = (a.x + b.x + c.x) / 3, cy = (a.y + b.y + c.y) / 3, cz = (a.z + b.z + c.z) / 3;
      const k = ck(Math.floor(cx / CELL), Math.floor(cy / CELL), Math.floor(cz / CELL)) * 64 + mi;
      let q = em.get(k); if (!q) em.set(k, q = [0, 0, 0, 0, 0, 0, 0]);
      q[0] += cx * ar; q[1] += cy * ar; q[2] += cz * ar; q[3] += n.x / 2; q[4] += n.y / 2; q[5] += n.z / 2; q[6] += ar;
    }
  });
  // (and filed by 9 cm cells, to find those near a point: sorted by cell into one array)
  const ne = em.size, E = new Float32Array(ne * 7), cellOf = new Float64Array(ne); let j = 0;
  for (const q of em.values()) { const ar = q[6], nl = Math.hypot(q[3], q[4], q[5]) || 1, o7 = j * 7;
    E[o7] = q[0] / ar; E[o7 + 1] = q[1] / ar; E[o7 + 2] = q[2] / ar; E[o7 + 3] = q[3] / nl; E[o7 + 4] = q[4] / nl; E[o7 + 5] = q[5] / nl; E[o7 + 6] = ar / Math.PI;
    cellOf[j] = ck(Math.floor(E[o7] / R), Math.floor(E[o7 + 1] / R), Math.floor(E[o7 + 2] / R)); j++; }
  const order = Array.from({ length: ne }, (_, i) => i).sort((p, q) => cellOf[p] - cellOf[q]), S = new Float32Array(ne * 7), span = new Map();
  order.forEach((id, k) => { S.set(E.subarray(id * 7, id * 7 + 7), k * 7); const cl = cellOf[id], sp = span.get(cl); if (sp) sp[1] = k + 1; else span.set(cl, [k, k + 1]); });
  const nm = new THREE.Matrix3(), v = new THREE.Vector3(), vn = new THREE.Vector3(), R2 = R * R;
  for (const o of meshes) {
    const g = o.geometry; if (!g.attributes.normal) g.computeVertexNormals();
    const P = g.attributes.position, N = g.attributes.normal, out = new Float32Array(P.count); nm.getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); vn.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
      const gx = Math.floor(v.x / R), gy = Math.floor(v.y / R), gz = Math.floor(v.z / R), vx = v.x, vy = v.y, vz = v.z, nx = vn.x, ny = vn.y, nz = vn.z; let occ = 0;
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
        const sp = span.get(ck(gx + dx, gy + dy, gz + dz)); if (!sp) continue;
        for (let k = sp[0] * 7, k1 = sp[1] * 7; k < k1; k += 7) { const X = S[k] - vx, Y = S[k + 1] - vy, Z = S[k + 2] - vz, d2 = X * X + Y * Y + Z * Z;
          if (d2 < 1e-6 || d2 > R2) continue; const d = Math.sqrt(d2), cr = (X * nx + Y * ny + Z * nz) / d;
          if (cr < 0.08) continue;   // (beside the point, in its own plane, or behind it: none of its sky)
          // (a little disc of surface seen face on or edge on; either face of the cloth hides alike)
          const ce = Math.max(0.25, Math.abs(X * S[k + 3] + Y * S[k + 4] + Z * S[k + 5]) / d);
          occ += (1 - 1 / Math.sqrt(S[k + 6] / d2 + 1)) * Math.min(1, cr * 2) * ce * (1 - d2 / R2); }
      }
      out[i] = Math.min(1, occ * 1.6);
    }
    g.setAttribute("aOcc", new THREE.BufferAttribute(out, 1));
  }
}

// ---- the cravat: the models' was a ball at the throat over two strips three points wide, and read as a mushroom on
// every man's breast. Cut away and made again — a neckcloth knotted loosely under the stock, its two ends falling over
// the waistcoat, gathered narrow at the knot and broadening, each bowed a little over the breast and the one lying over
// the other, a band of lace at their ends (open: see the lace in models.js weaveHook). For the magistrate, his bands:
// two tabs of lawn from under the collar, a hair apart, a little splayed ----
function chestSurface(scene, who) {
  // the front of whatever he wears over the breast, as a height map: (x, y) in 8 mm cells -> how far forward it stands
  const C = 0.008, map = new Map();
  scene.traverse(o => { if (!o.isMesh) return; const nm = (o.material?.name || "").split("_").pop(); if (!/^(vest|coat|cuff|sash|metal)$/.test(nm)) return;
    const P = o.geometry.attributes.position;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); if (Math.abs(x) > 0.12 || y < 1.05 || y > 1.48 || z < 0.02) continue;
      const k = Math.round(x / C) + "," + Math.round(y / C); if (!(map.get(k) > z)) map.set(k, z); } });
  if (!map.size) return null;
  return (x, y) => { let best = -1, wsum = 0, zs = 0; const cx = Math.round(x / C), cy = Math.round(y / C);
    for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) { const z = map.get((cx + dx) + "," + (cy + dy)); if (z === undefined) continue; const w = 1 / (1 + dx * dx + dy * dy); zs += z * w; wsum += w; best = Math.max(best, z); }
    return wsum ? Math.max(zs / wsum, best - 0.0015) : 0.09; };
}
function newCravat(g, surf, bands) {
  const P = g.attributes.position, n0 = P.count, cut = new Uint8Array(n0);
  for (let i = 0; i < n0; i++) cut[i] = P.getY(i) < 1.455 || P.getZ(i) > 0.075 ? 1 : 0;
  const old = [...g.index.array], keep = [];
  for (let i = 0; i < old.length; i += 3) if (!cut[old[i]] && !cut[old[i + 1]] && !cut[old[i + 2]]) keep.push(old[i], old[i + 1], old[i + 2]);
  // (its bones and its shade from the nearest of the old cravat's points)
  const src = []; for (let i = 0; i < n0; i++) if (cut[i]) src.push(i);
  if (!src.length) return null;
  const near = (x, y, z) => { let b = src[0], bd = 1e9; for (const i of src) { const d = (P.getX(i) - x) ** 2 + (P.getY(i) - y) ** 2 + (P.getZ(i) - z) ** 2; if (d < bd) { bd = d; b = i; } } return b; };
  const V = [], T = [], lace = [];
  const grid = (R, Cn, at, laceAt) => {
    // two layers, front and back, a hair apart, so it has a back to it however it turns
    const base = V.length / 3;
    for (const side of [0, 1]) for (let i = 0; i < R; i++) for (let j = 0; j < Cn; j++) { const p = at(i / (R - 1), j / (Cn - 1)); V.push(p[0], p[1], p[2] - side * 0.0012); lace.push(laceAt ? laceAt(i / (R - 1), j / (Cn - 1)) : 0); }
    const id = (s, i, j) => base + s * R * Cn + i * Cn + j;
    for (let i = 0; i < R - 1; i++) for (let j = 0; j < Cn - 1; j++) {
      T.push(id(0, i, j), id(0, i + 1, j), id(0, i, j + 1), id(0, i, j + 1), id(0, i + 1, j), id(0, i + 1, j + 1));
      T.push(id(1, i, j), id(1, i, j + 1), id(1, i + 1, j), id(1, i, j + 1), id(1, i + 1, j + 1), id(1, i + 1, j));
    }
  };
  const ss = t => t * t * (3 - 2 * t);
  if (bands) {
    // the bands: two tabs, 12 cm long, from under the collar's front
    for (const sd of [-1, 1]) grid(10, 5, (t, u) => {
      const y = 1.462 - 0.125 * t, w = 0.03 + 0.004 * t, c = 0.002 + 0.002 * t, x = sd > 0 ? c + u * w : -c - w + u * w;
      const z = surf(x, y) + 0.004 + 0.002 * Math.sin(u * Math.PI) + 0.003 * t * t;
      return [x, y, z]; });
  } else {
    // the knot: a soft roll of cloth wound round under the stock, wider than high, its turns showing
    grid(9, 13, (t, u) => {
      const a = (u - 0.5) * Math.PI * 1.15, b = (0.5 - t) * Math.PI;
      const rx = 0.026, ry = 0.014, rz = 0.011, turn = 1 + 0.08 * Math.sin(a * 5 + b);
      const x = Math.sin(a) * Math.cos(b) * rx * turn, y = 1.44 + Math.sin(b) * ry * turn;
      return [x, y, surf(x, y) + 0.006 + Math.cos(a) * Math.cos(b) * rz * turn]; });
    // the two ends, the right over the left
    for (const sd of [-1, 1]) grid(12, 7, (t, u) => {
      const y = 1.437 - 0.15 * t, w = (0.012 + 0.03 * ss(Math.min(1, t * 1.6))) * (1 + 0.1 * t);
      const xc = sd * (0.004 + 0.014 * t) + 0.004 * Math.sin(t * 3.0 + sd);
      const uu = u * 2 - 1, x = xc + uu * w;
      // (bowed out over the breast, the edges turning under, a soft wave down its length; the top end over the other)
      const z = surf(x, y) + 0.004 + (sd > 0 ? 0.0035 : 0) + 0.005 * (1 - uu * uu) * Math.min(1, t * 3) + 0.0015 * Math.sin(t * 9 + uu * 2 + sd);
      return [x, y, z]; }, (t) => t > 0.8 ? 1 + (t - 0.8) / 0.2 : 0);
  }
  // add it to the linen
  const n1 = n0 + V.length / 3, A = g.attributes, out = new THREE.BufferGeometry();
  for (const nm of Object.keys(A)) {
    const s = A[nm].itemSize, src_ = A[nm].array, dst = new src_.constructor(n1 * s); dst.set(src_.subarray(0, n0 * s));
    // (its shade the old cravat's lightest: the old one's shading was its own lumps')
    let lite = src[0]; if (nm === "color") { let bl = -1; for (const i of src) { const l = src_[i * s] + src_[i * s + 1] + src_[i * s + 2]; if (l > bl) { bl = l; lite = i; } } }
    if (nm !== "position" && nm !== "normal") for (let v = 0; v < V.length / 3; v++) { const b = nm === "color" ? lite : near(V[v * 3], V[v * 3 + 1], V[v * 3 + 2]); for (let k = 0; k < s; k++) dst[(n0 + v) * s + k] = src_[b * s + k]; }
    if (nm === "position") dst.set(V, n0 * 3);
    out.setAttribute(nm, new THREE.BufferAttribute(dst, s, A[nm].normalized));
  }
  out.setIndex(new THREE.BufferAttribute(new Uint32Array(keep.concat(T.map(i => i + n0))), 1));
  // (its light: worked out for the new part alone, the old parts keeping theirs)
  const tmp = new THREE.BufferGeometry(); tmp.setAttribute("position", new THREE.BufferAttribute(new Float32Array(V), 3)); tmp.setIndex(T); tmp.computeVertexNormals();
  out.attributes.normal.array.set(tmp.attributes.normal.array, n0 * 3);
  // (the lace marked for the shader: aFold's second number below zero)
  const fa = new Float32Array(n1 * 2); for (let v = 0; v < lace.length; v++) fa[(n0 + v) * 2 + 1] = -lace[v];
  out.setAttribute("aFold", new THREE.BufferAttribute(fa, 2));
  out.userData = { ...g.userData, tailored: true };
  out.computeBoundingBox(); out.computeBoundingSphere();
  return out;
}
export function tailorCravat(key, scene) {
  const who = key.replace(/_far$/, "");
  let lin = null; scene.traverse(o => { if (o.isMesh && o.name === key + "_linen" && !o.geometry.userData.cravat) lin = o; });
  if (!lin || !lin.geometry.index || made(lin)) return;
  const P = lin.geometry.attributes.position; let low = 0; for (let i = 0; i < P.count; i++) if (P.getY(i) < 1.455) low++;
  // (only a man's: a woman's linen is her kerchief and her cuffs, low on her too)
  if (low < 6 || !/brother|father|jakob|magistrate|watchman|musketeer|townsman/.test(who) || /watchwoman/.test(who)) return;
  const surf = chestSurface(scene, who); if (!surf) return;
  const g = newCravat(lin.geometry, surf, who === "magistrate"); if (!g) return;
  g.userData.cravat = true; lin.geometry = g;
}

// ---- a woman's bodice: the lacing was six white staples across the front; laced now with a cord, crossed from eyelet
// to eyelet down the opening, the opening itself drawn in the shader (CLOTH_LACED). And the kerchief over her shoulders
// laid in soft folds from the neck, as linen falls — it was a stiff flat triangle ----
function parts(g) {
  const P = g.attributes.position, I = g.index.array, par = new Int32Array(P.count).map((_, i) => i);
  const f = i => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
  for (let i = 0; i < I.length; i += 3) { const a = f(I[i]); par[f(I[i + 1])] = a; par[f(I[i + 2])] = a; }
  const C = new Map();
  for (let i = 0; i < P.count; i++) { const r = f(i); let c = C.get(r); if (!c) C.set(r, c = { v: [], x0: 9, x1: -9, y0: 9, y1: -9 }); c.v.push(i); const x = P.getX(i), y = P.getY(i); c.x0 = Math.min(c.x0, x); c.x1 = Math.max(c.x1, x); c.y0 = Math.min(c.y0, y); c.y1 = Math.max(c.y1, y); }
  return { comp: i => f(i), list: [...C.values()], C };
}
function tube(V, T, a, b, r, seg = 6) {
  const base = V.length / 3, d = new THREE.Vector3().subVectors(b, a), up = Math.abs(d.y) > 0.9 * d.length() ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
  const u = new THREE.Vector3().crossVectors(d, up).normalize(), w = new THREE.Vector3().crossVectors(d, u).normalize();
  for (const p of [a, b]) for (let k = 0; k < seg; k++) { const t = k / seg * Math.PI * 2; V.push(p.x + (u.x * Math.cos(t) + w.x * Math.sin(t)) * r, p.y + (u.y * Math.cos(t) + w.y * Math.sin(t)) * r, p.z + (u.z * Math.cos(t) + w.z * Math.sin(t)) * r); }
  for (let k = 0; k < seg; k++) { const k2 = (k + 1) % seg; T.push(base + k, base + seg + k, base + k2, base + k2, base + seg + k, base + seg + k2); }
}
export function tailorBodice(key, scene) {
  let lin = null; scene.traverse(o => { if (o.isMesh && o.name === key + "_linen" && !o.geometry.userData.bodice) lin = o; });
  if (!lin || !lin.geometry.index || made(lin)) return false;
  const g = lin.geometry, P = g.attributes.position, { comp, list } = parts(g);
  const lacing = list.filter(c => c.y1 - c.y0 < 0.008 && c.x1 - c.x0 < 0.05 && c.x1 < 0.03 && c.y1 < 1.31 && c.y0 > 1.05);
  if (lacing.length < 3) return false;
  const kerchief = list.reduce((a, c) => (c.v.length > (a ? a.v.length : 0) ? c : a), null);
  const gone = new Set(); for (const c of lacing) for (const v of c.v) gone.add(comp(v));
  const kRoot = comp(kerchief.v[0]);
  // the kerchief cut finer, the lacing's staples cut away
  const I = g.index.array, keep = [];
  for (let i = 0; i < I.length; i += 3) if (!gone.has(comp(I[i]))) keep.push(I[i], I[i + 1], I[i + 2]);
  const g1 = g.clone(); g1.setIndex(keep);
  const inK = new Uint8Array(P.count); for (const v of kerchief.v) inK[v] = 1;
  let g2 = subdivide(g1, (a, b, c) => inK[a] && inK[b] && inK[c]); g2 = subdivide(g2, (a, b, c) => { const Q = g2.attributes.position; return Q.getY(a) < 1.5 && Q.getY(b) < 1.5 && Q.getY(c) < 1.5 && Q.getY(a) > 1.28 && Math.hypot(Q.getX(a), Q.getZ(a)) > 0.068; });
  // (the folds: out from inside the breast, so the cloth's two faces move together; rising from the neck, deepening
  //  toward the point and the shoulders' edges)
  const Q = g2.attributes.position, F = foldField({ n: 11, amp: (a, t) => 0.002 + 0.009 * t, seed: 4 }), d = new THREE.Vector3();
  for (let i = 0; i < Q.count; i++) {
    const x = Q.getX(i), y = Q.getY(i), z = Q.getZ(i), r = Math.hypot(x, z); if (y > 1.49 || y < 1.28 || r < 0.068) continue;
    const t = Math.min(1, Math.max(0, (1.48 - y) / 0.17 + (r - 0.07) * 2.5)), a_ = Math.atan2(x, z), f = F(a_, t) + 0.8 * F.amp(a_, t);   // (out from the bodice, never into it)
    d.set(x, (y - 1.2) * 0.6, z).normalize(); Q.setXYZ(i, x + d.x * f, y + d.y * f, z + d.z * f);
  }
  // the lacing: a cord crossed down the opening, from eyelet to eyelet, on the bodice
  const surf = chestSurface(scene, key); const V = [], T = [];
  if (surf) {
    const ys = []; for (let k = 0; k < 7; k++) ys.push(1.3 - k * 0.031);
    const at = (x, y) => new THREE.Vector3(x, y, surf(x, y) + 0.0035);
    for (let k = 0; k < ys.length - 1; k++) for (const sd of [-1, 1]) tube(V, T, at(sd * 0.016, ys[k]), at(-sd * 0.016, ys[k + 1]), 0.0016);
    // (and its ends tied in a little bow at the top)
    for (const sd of [-1, 1]) { tube(V, T, at(0, ys[0] + 0.002), at(sd * 0.012, ys[0] + 0.012), 0.0018); tube(V, T, at(sd * 0.012, ys[0] + 0.012), at(sd * 0.004, ys[0] - 0.006), 0.0018); tube(V, T, at(0, ys[0]), at(sd * 0.006, ys[0] - 0.04), 0.0014); }
  }
  let out = g2;
  if (V.length) {
    const n0 = g2.attributes.position.count, n1 = n0 + V.length / 3, A = g2.attributes; out = new THREE.BufferGeometry();
    const anchor = lacing[0].v[0];
    for (const nm of Object.keys(A)) { const s = A[nm].itemSize, sa = A[nm].array, dst = new sa.constructor(n1 * s); dst.set(sa.subarray(0, n0 * s));
      if (nm === "position") dst.set(V, n0 * 3); else for (let v = n0; v < n1; v++) for (let k = 0; k < s; k++) dst[v * s + k] = sa[anchor * s + k];
      if (nm === "color") for (let v = n0; v < n1; v++) for (let k = 0; k < 3; k++) dst[v * s + k] = sa[anchor * s + k] * 0.72;   // (the cord a shade darker than the linen)
      out.setAttribute(nm, new THREE.BufferAttribute(dst, s, A[nm].normalized)); }
    out.setIndex(new THREE.BufferAttribute(new Uint32Array([...g2.index.array, ...T.map(i => i + n0)]), 1));
  }
  out.computeVertexNormals(); out.userData = { ...g.userData, bodice: true, tailored: true }; out.computeBoundingBox(); out.computeBoundingSphere();
  lin.geometry = out;
  return true;
}
