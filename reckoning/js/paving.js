// ===========================================================================
//  FORESTER: RECKONING — Copyright (c) 2026 Roan Fraese / DeadlyDog Productions
// ===========================================================================

// THE TOWN'S PAVING. Once the town was brick its whole clearing went under one round carpet of cobbles, a coin laid on the
// grass with the houses stood on it. A town is paved where it's walked: the market square about the fire, a street from
// it to every door — the streets branching off one another as they would have been trodden — and a step of it before each
// door; the sides and the backs of the houses stand in the grass. The edge of it is never a line: stones gone here and there, the last of them
// sunk in mud, the grass coming in between. Worked out from the houses as they stand, and again when they change.

import { THREE, cobbled, addHook } from "./core.js";

const hash = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };
const noise = (x, z) => { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b; };
const smin = (a, b, k) => { const h = Math.max(0, Math.min(1, 0.5 + 0.5 * (b - a) / k)); return b + (a - b) * h - k * h * (1 - h); };

// the plan: the square, the streets, and the strips about the houses. rects: { x, z, ry, w, d, path }
export function plan(square, rects) {
  const doors = [], segs = [], pads = [];
  for (const b of rects) {
    const s = Math.sin(b.ry), c = Math.cos(b.ry);
    // (a path laid by hand is paved as far as it goes and no more)
    if (b.path) { pads.push({ x: b.x, z: b.z, c, s, w: b.w / 2 + 0.1, d: b.d / 2 + 0.1 }); continue; }
    // (before its door and no more: the sides and the back of a house stand in the grass)
    pads.push({ x: b.x + s * (b.d / 2 + 0.6), z: b.z + c * (b.d / 2 + 0.6), c, s, w: Math.min(b.w / 2, 2.1), d: 1.0 });
    doors.push({ x: b.x + s * (b.d / 2 + 1.5), z: b.z + c * (b.d / 2 + 1.5) });
  }
  // the streets: each door in turn, the nearest first, joined to the nearest place a street already goes — but for the
  // first few, and any as near the square, straight to the square
  const on = [{ x: square.x, z: square.z, r: square.r }], left = doors.slice();
  while (left.length) {
    let bi = -1, bd = 1e9, bp = null;
    for (let i = 0; i < left.length; i++) { const p = left[i];
      const near = (x, z, r, ex = 0) => { const d = Math.hypot(p.x - x, p.z - z) - r + ex; if (d < bd) { bd = d; bi = i; bp = { x, z }; } };
      near(on[0].x, on[0].z, on[0].r, -2);
      for (const g of segs) { const dx = g.x1 - g.x0, dz = g.z1 - g.z0, t = Math.max(0, Math.min(1, ((p.x - g.x0) * dx + (p.z - g.z0) * dz) / (dx * dx + dz * dz || 1))); near(g.x0 + dx * t, g.z0 + dz * t, 0); } }
    const p = left.splice(bi, 1)[0]; if (bd < 0.6) continue;
    segs.push({ x0: bp.x, z0: bp.z, x1: p.x, z1: p.z, r: segs.length < 4 ? 1.9 : 1.55 });
  }
  return { square, segs, pads };
}
// how far outside the paving a place is, in metres (below nought: on it)
export function pavedAt(P, x, z) {
  const q = P.square;
  // (a market place, not a ring: four sides, no two of a length, its corners worn off)
  let d; { const dx = x - q.x, dz = z - q.z, r = q.r, c = 0.94, s = 0.34, u = dx * c + dz * s, v = dz * c - dx * s, ex = Math.abs(u - r * 0.12) - r * (0.98 + v / r * 0.14) + 1.2, ez = Math.abs(v + r * 0.05) - r * (0.7 + u / r * 0.16) + 1.2; d = Math.hypot(Math.max(ex, 0), Math.max(ez, 0)) + Math.min(0, Math.max(ex, ez)) - 1.2; }
  for (const g of P.segs) { const dx = g.x1 - g.x0, dz = g.z1 - g.z0, t = Math.max(0, Math.min(1, ((x - g.x0) * dx + (z - g.z0) * dz) / (dx * dx + dz * dz || 1)));
    // (never quite straight, nor quite even)
    const L = Math.hypot(dx, dz) || 1, w = Math.sin(t * Math.min(3, L / 7) * Math.PI) * (noise(g.x1, g.z1) - 0.5) * Math.min(2.2, L * 0.12), nx = -dz / L, nz = dx / L;
    d = smin(d, Math.hypot(x - g.x0 - dx * t - nx * w, z - g.z0 - dz * t - nz * w) - g.r, 1.1); }
  for (const b of P.pads) { const lx = (x - b.x) * b.c - (z - b.z) * b.s, lz = (x - b.x) * b.s + (z - b.z) * b.c, ex = Math.abs(lx) - b.w + 0.5, ez = Math.abs(lz) - b.d + 0.5;
    d = smin(d, Math.hypot(Math.max(ex, 0), Math.max(ez, 0)) + Math.min(0, Math.max(ex, ez)) - 0.5, 0.8); }
  return d + (noise(x * 0.45, z * 0.45) - 0.5) * 0.9 + (noise(x * 1.3 + 9, z * 1.3) - 0.5) * 0.4;
}

// laid: a net over the ground half a metre to the mesh, wherever the paving is or its muddy edge
export function lay(P, heightAt, { color = 0x8f877a, mud = 0.5, lift = 0.04, step = 0.55 } = {}) {
  let x0 = P.square.x - P.square.r - 2, x1 = P.square.x + P.square.r + 2, z0 = P.square.z - P.square.r - 2, z1 = P.square.z + P.square.r + 2;
  for (const b of P.pads) { const r = Math.hypot(b.w, b.d) + 2; x0 = Math.min(x0, b.x - r); x1 = Math.max(x1, b.x + r); z0 = Math.min(z0, b.z - r); z1 = Math.max(z1, b.z + r); }
  const nx = Math.ceil((x1 - x0) / step) + 1, nz = Math.ceil((z1 - z0) / step) + 1, D = new Float32Array(nx * nz), id = new Int32Array(nx * nz).fill(-1), V = [], E = [], T = [], EDGE = 1.1;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) D[j * nx + i] = pavedAt(P, x0 + i * step, z0 + j * step);
  const at = (i, j) => { const k = j * nx + i; if (id[k] < 0) { const x = x0 + i * step, z = z0 + j * step; id[k] = V.length / 3; V.push(x, heightAt(x, z) + lift, z); E.push(D[k]); } return id[k]; };
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const k = j * nx + i; if (Math.min(D[k], D[k + 1], D[k + nx], D[k + nx + 1]) > EDGE) continue;
    const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1);
    if ((i + j) & 1) T.push(a, c, b, b, c, d); else T.push(a, c, d, a, d, b);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(V, 3)); g.setAttribute("aEdge", new THREE.Float32BufferAttribute(E, 1)); g.setIndex(T); g.computeVertexNormals();
  const m = cobbled(new THREE.MeshStandardMaterial({ roughness: 0.95, color, polygonOffset: true, polygonOffsetFactor: -2, transparent: true, depthWrite: false }), { wet: 0.4, mud });
  // (the edge: the joints go first, then whole stones, and past the last of them trodden mud thins away into the grass)
  addHook(m, sh => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aEdge; varying float vEdge;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvEdge = aEdge;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vEdge; float stBare;")
      .replace("#include <roughnessmap_fragment>", `{ float n1 = stF(vStW.xz * 1.7 + 3.0), n2 = stF(vStW.xz * 0.6 + 17.0);
          float e = vEdge + (n1 - 0.5) * 0.9 + (n2 - 0.5) * 0.8;
          stBare = smoothstep(-0.75, 0.05, e - (stL.a - 0.5) * 0.9);
          vec3 earth = vec3(0.105, 0.078, 0.05) * (0.7 + 0.6 * n1) * (1.0 - cWet * 0.35);
          if (cSnow > 0.0) earth = mix(earth, vec3(0.8, 0.83, 0.88), cSnow * 0.75);
          diffuseColor.rgb = mix(diffuseColor.rgb, earth, stBare); stNr *= 1.0 - stBare; stPud *= 1.0 - stBare;
          diffuseColor.a = 1.0 - smoothstep(0.15, 0.85, e + (n1 - 0.5) * 0.5); if (diffuseColor.a < 0.02) discard; }
        #include <roughnessmap_fragment>`);
  }, "pavedge");
  const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.renderOrder = -1; return o;
}
