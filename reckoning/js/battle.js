// ===========================================================================
//  FORESTER: RECKONING — Copyright (c) 2026 Roan Fraese / DeadlyDog Productions
// ===========================================================================

// BATTLE: two companies in the field, in their colours. The ground between them worked as armies worked it in the
// 1680s — a battery of gabions with the guns behind it on each side, an earth bank, palisades and chevaux-de-frise
// before them, and between the lines whatever the country left: field walls, a broken cart, barrels, felled trees.
// Each side's guns fire round shot that ploughs through whoever stands in its way and skips on along the ground.
// Your company is yours to command (F): where to stand and in what order, when to fire and at whom, when to charge.
// The other side has its own officer.

import { THREE, rockGeo, mat, makeFlame, flicker, FLAMES, addDetail } from "./core.js";
import { mergeGeometries } from "../lib/utils/BufferGeometryUtils.js";
import { G } from "./engine.js";
import { UI } from "./ui.js";
import { AUDIO } from "./audio.js";
import { makeCannon, cloud, segDist } from "./cannon.js";
import { powderSmoke, muzzleFlash, panPuff } from "./powder.js";
import { shake } from "./fight.js";
import { P, makeLogs, makeSack, realPart } from "./models.js";
import { wayOfUniform, plateOf } from "./unitart.js";
import { FlagCloth, flagWind } from "./flagcloth.js";
import { drawDesign } from "./colours.js";

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _q1 = new THREE.Quaternion(), _z = new THREE.Vector3(0, 0, 1), _up = new THREE.Vector3(0, 1, 0);
// the drill's steps, and where each ends in the loading (0 just fired, 1 loaded)
const DRILL = [["back", 0, 0.05], ["sponge", 0.05, 0.3], ["load", 0.3, 0.42], ["ram", 0.42, 0.62], ["prime", 0.62, 0.72], ["lay", 0.72, 0.86], ["run", 0.86, 1]];

// ---- the colours of the armies of 1683, painted: each its own flag ----
// (a crown's colours on a canvas of their own, made once: for the campaign's armies on the land)
const COLOURS_CV = {};
export function coloursCanvas(key) { if (COLOURS_CV[key]) return COLOURS_CV[key]; const cv = document.createElement("canvas"); cv.width = 192; cv.height = 128; drawColours(cv.getContext("2d"), key); return COLOURS_CV[key] = cv; }
function drawColours(x, key, design = null, then = null) {
  if (design) { drawDesign(x, design, then); return; }
  const W = 192, H = 128, fill = (c, ...r) => { x.fillStyle = c; x.fillRect(...r); };
  const eagle = (c, cx, cy, s, two = true) => {
    x.fillStyle = c; x.beginPath();
    // (wings spread, a body, a tail; two heads, or one)
    x.moveTo(cx, cy - 6 * s);
    for (const sd of [1, -1]) { x.lineTo(cx + sd * 30 * s, cy - 22 * s); x.lineTo(cx + sd * 34 * s, cy - 8 * s); x.lineTo(cx + sd * 26 * s, cy - 2 * s); x.lineTo(cx + sd * 30 * s, cy + 6 * s); x.lineTo(cx + sd * 12 * s, cy + 4 * s); x.lineTo(cx + sd * 14 * s, cy + 22 * s); x.lineTo(cx, cy + 14 * s); }
    x.closePath(); x.fill();
    for (const sd of two ? [1, -1] : [1]) { x.beginPath(); x.ellipse(cx + sd * (two ? 7 : 4) * s, cy - 14 * s, 4 * s, 5 * s, 0, 0, Math.PI * 2); x.fill(); }
    x.beginPath(); x.ellipse(cx, cy, 8 * s, 12 * s, 0, 0, Math.PI * 2); x.fill();
  };
  const lily = (c, cx, cy, s) => { x.fillStyle = c; x.beginPath(); x.ellipse(cx, cy - 6 * s, 3 * s, 9 * s, 0, 0, Math.PI * 2); x.fill(); for (const sd of [1, -1]) { x.beginPath(); x.ellipse(cx + sd * 6 * s, cy - 2 * s, 2.5 * s, 7 * s, sd * 0.7, 0, Math.PI * 2); x.fill(); } fill(c, cx - 7 * s, cy + 1 * s, 14 * s, 3 * s); fill(c, cx - 1.5 * s, cy + 3 * s, 3 * s, 7 * s); };
  switch (key) {
    case "imperial": fill("#d8b13a", 0, 0, W, H); eagle("#1a1714", W / 2, H / 2 + 4, 1.4); break;
    case "saxon": for (let i = 0; i < 10; i++) fill(i % 2 ? "#1a1714" : "#d8b13a", 0, i * H / 10, W, H / 10 + 1); x.strokeStyle = "#2e7a3a"; x.lineWidth = 9; x.beginPath(); x.moveTo(-10, H + 10); x.lineTo(W + 10, -10); x.stroke(); break;
    case "bavarian": fill("#f2efe6", 0, 0, W, H); x.fillStyle = "#3a68b0"; for (let i = -2; i < 14; i++) for (let j = -2; j < 10; j++) if ((i + j) % 2 === 0) { const cx = i * 16, cy = j * 16; x.beginPath(); x.moveTo(cx, cy - 8); x.lineTo(cx + 8, cy); x.lineTo(cx, cy + 8); x.lineTo(cx - 8, cy); x.fill(); } break;
    case "swedish": fill("#2c5aa0", 0, 0, W, H); fill("#e8c040", 54, 0, 22, H); fill("#e8c040", 0, H / 2 - 11, W, 22); break;
    case "brandenburg": fill("#f2efe6", 0, 0, W, H); eagle("#a8261e", W / 2, H / 2 + 4, 1.45, false); break;
    case "french": fill("#f4f1e8", 0, 0, W, H); for (const [cx, cy] of [[48, 40], [96, 64], [144, 40], [48, 96], [144, 96], [96, 22]]) lily("#c89a2e", cx, cy, 1.1); break;
    case "english": fill("#f4f1e8", 0, 0, W, H); fill("#b8241c", W / 2 - 13, 0, 26, H); fill("#b8241c", 0, H / 2 - 13, W, 26); break;
    case "polish": fill("#c8261e", 0, 0, W, H); eagle("#f4f1e8", W / 2, H / 2 + 4, 1.45, false); break;
    case "ottoman": fill("#b8241c", 0, 0, W, H); x.fillStyle = "#f4f1e8"; for (const [cx, cy, r] of [[60, 42, 18], [132, 42, 18], [96, 92, 18]]) { x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill(); x.fillStyle = "#b8241c"; x.beginPath(); x.arc(cx + r * 0.38, cy - r * 0.08, r * 0.86, 0, Math.PI * 2); x.fill(); x.fillStyle = "#f4f1e8"; } break;
    case "dutch": fill("#e07a24", 0, 0, W, H / 3 + 1); fill("#f4f1e8", 0, H / 3, W, H / 3 + 1); fill("#2a4a8a", 0, H * 2 / 3, W, H / 3 + 1); break;
    case "muscovite": fill("#f4f1e8", 0, 0, W, H); x.strokeStyle = "#2a4aa0"; x.lineWidth = 22; x.beginPath(); x.moveTo(0, 0); x.lineTo(W, H); x.moveTo(W, 0); x.lineTo(0, H); x.stroke(); break;
    case "spanish": fill("#f4f1e8", 0, 0, W, H); x.strokeStyle = "#b8241c"; x.lineWidth = 14; x.lineCap = "round"; x.beginPath(); x.moveTo(30, 16); x.lineTo(162, 112); x.moveTo(162, 16); x.lineTo(30, 112); x.stroke(); x.fillStyle = "#b8241c"; for (const [px, py] of [[54, 34], [138, 34], [54, 94], [138, 94], [82, 54], [110, 74]]) { x.beginPath(); x.arc(px, py, 7, 0, Math.PI * 2); x.fill(); } break;
    case "danish": fill("#c8261e", 0, 0, W, H); fill("#f4f1e8", 54, 0, 20, H); fill("#f4f1e8", 0, H / 2 - 10, W, 20); break;
    case "hamburg": fill("#b8241c", 0, 0, W, H); x.fillStyle = "#f4f1e8"; fill("#f4f1e8", 56, 66, 80, 40); for (const [tx, th] of [[56, 34], [86, 48], [120, 34]]) { fill("#f4f1e8", tx, 66 - th, 16, th + 2); for (let k = 0; k < 3; k++) fill("#f4f1e8", tx + k * 6, 60 - th, 4, 6); } fill("#b8241c", 88, 84, 16, 22); break;
    case "rebels": fill("#2e5a2e", 0, 0, W, H); x.fillStyle = "#d8b84a"; x.font = "bold 19px Georgia, serif"; x.textAlign = "center"; x.fillText("FEAR NOTHING", W / 2, H / 2 - 6); x.fillText("BUT GOD", W / 2, H / 2 + 18); break;
    case "irish": fill("#2e6a3a", 0, 0, W, H); x.strokeStyle = "#d8b84a"; x.lineWidth = 6; x.beginPath(); x.moveTo(78, 100); x.lineTo(78, 30); x.quadraticCurveTo(110, 26, 122, 56); x.lineTo(78, 100); x.stroke(); x.lineWidth = 2; for (let i = 1; i < 6; i++) { x.beginPath(); x.moveTo(78 + i * 6, 32 + i * 2); x.lineTo(78 + i * 6, 100 - i * 7.5); x.stroke(); } break;
    case "scottish": fill("#1f4a96", 0, 0, W, H); x.strokeStyle = "#f4f1e8"; x.lineWidth = 22; x.beginPath(); x.moveTo(0, 0); x.lineTo(W, H); x.moveTo(W, 0); x.lineTo(0, H); x.stroke(); break;
    case "reich": fill("#d8b13a", 0, 0, W, H); eagle("#1a1714", W / 2, H / 2 + 4, 1.4); fill("#a8261e", 0, 0, W, 10); fill("#a8261e", 0, H - 10, W, 10); break;
    case "portuguese": fill("#f4f1e8", 0, 0, W, H); x.fillStyle = "#b8241c"; x.fillRect(70, 30, 52, 64); x.fillStyle = "#f4f1e8"; x.fillRect(78, 38, 36, 48); x.fillStyle = "#2a4aa0"; for (const [cx, cy] of [[96, 46], [86, 62], [106, 62], [96, 78], [96, 62]]) x.fillRect(cx - 4, cy - 5, 8, 10); break;
    case "aragonese": fill("#e2b83a", 0, 0, W, H); for (let i = 0; i < 4; i++) fill("#b8241c", 0, 10 + i * 30, W, 15); break;
    case "milanese": fill("#f4f1e8", 0, 0, W, H); fill("#b8241c", W / 2 - 12, 0, 24, H); fill("#b8241c", 0, H / 2 - 12, W, 24); x.strokeStyle = "#2a4aa0"; x.lineWidth = 7; x.beginPath(); x.moveTo(30, 100); for (let i = 0; i < 6; i++) x.quadraticCurveTo(40 + i * 22, i % 2 ? 80 : 120, 52 + i * 22, 100); x.stroke(); break;
    case "savoyard": fill("#b8241c", 0, 0, W, H); fill("#f4f1e8", W / 2 - 13, 0, 26, H); fill("#f4f1e8", 0, H / 2 - 13, W, 26); break;
    case "venetian": fill("#9a1e2a", 0, 0, W, H); eagle("#d8b13a", W / 2, H / 2 + 4, 1.3, false); for (let i = 0; i < 6; i++) { x.fillStyle = "#d8b13a"; x.beginPath(); x.moveTo(W - 30, i * 22); x.lineTo(W, i * 22 + 11); x.lineTo(W - 30, i * 22 + 22); x.fill(); } break;
    case "tuscan": fill("#d8b13a", 0, 0, W, H); x.fillStyle = "#b8241c"; for (const [cx, cy] of [[96, 26], [70, 48], [122, 48], [66, 78], [126, 78], [96, 104]]) { x.beginPath(); x.arc(cx, cy, 12, 0, Math.PI * 2); x.fill(); } break;
    case "papal": fill("#e2c040", 0, 0, W / 2, H); fill("#f4f1e8", W / 2, 0, W / 2, H); x.strokeStyle = "#8a6a2a"; x.lineWidth = 8; x.lineCap = "round"; x.beginPath(); x.moveTo(60, 30); x.lineTo(132, 100); x.moveTo(132, 30); x.lineTo(60, 100); x.stroke(); break;
    case "neapolitan": fill("#e2c040", 0, 0, W, H); x.strokeStyle = "#b8241c"; x.lineWidth = 14; x.lineCap = "round"; x.beginPath(); x.moveTo(30, 16); x.lineTo(162, 112); x.moveTo(162, 16); x.lineTo(30, 112); x.stroke(); break;
    case "sicilian": x.fillStyle = "#e2c040"; x.beginPath(); x.moveTo(0, 0); x.lineTo(W, 0); x.lineTo(0, H); x.fill(); x.fillStyle = "#b8241c"; x.beginPath(); x.moveTo(W, 0); x.lineTo(W, H); x.lineTo(0, H); x.fill(); break;
    case "cossack": fill("#a8261e", 0, 0, W, H); fill("#f4f1e8", W / 2 - 8, 20, 16, H - 40); fill("#f4f1e8", W / 2 - 34, H / 2 - 18, 68, 16); x.fillStyle = "#e2c040"; for (const [cx, cy] of [[34, 30], [158, 30], [34, 98], [158, 98]]) { x.beginPath(); x.arc(cx, cy, 7, 0, Math.PI * 2); x.fill(); } break;
    case "tatar": fill("#3a6ab0", 0, 0, W, H); x.strokeStyle = "#e2c040"; x.lineWidth = 8; x.beginPath(); x.moveTo(96, 104); x.lineTo(96, 40); x.moveTo(72, 40); x.lineTo(72, 64); x.lineTo(120, 64); x.lineTo(120, 40); x.stroke(); break;
    case "hungarian": for (let i = 0; i < 8; i++) fill(i % 2 ? "#f4f1e8" : "#b8241c", 0, i * H / 8, W, H / 8 + 1); break;
    case "transylvanian": fill("#2a4aa0", 0, 0, W, H / 2); fill("#e2c040", 0, H / 2, W, H / 2); break;
    case "moldavian": fill("#a8261e", 0, 0, W, H); x.fillStyle = "#e2c040"; x.beginPath(); x.ellipse(96, 68, 26, 30, 0, 0, Math.PI * 2); x.fill(); x.fillRect(64, 32, 10, 24); x.fillRect(118, 32, 10, 24); break;
    case "wallachian": fill("#2a4aa0", 0, 0, W, H); eagle("#e2c040", W / 2, H / 2 + 6, 1.3, false); fill("#e2c040", W / 2 - 3, 14, 6, 26); fill("#e2c040", W / 2 - 11, 20, 22, 6); break;
    case "algerine": fill("#2e7a3a", 0, 0, W, H / 3 + 1); fill("#e2c040", 0, H / 3, W, H / 3 + 1); fill("#b8241c", 0, H * 2 / 3, W, H / 3 + 1); break;
    case "tunisian": fill("#2e7a3a", 0, 0, W, H); fill("#b8241c", 0, H / 4, W, H / 2); break;
    case "tripolitan": fill("#2e7a3a", 0, 0, W, H); x.fillStyle = "#f4f1e8"; x.beginPath(); x.arc(92, 64, 30, 0, Math.PI * 2); x.fill(); x.fillStyle = "#2e7a3a"; x.beginPath(); x.arc(104, 60, 26, 0, Math.PI * 2); x.fill(); break;
    case "moroccan": fill("#b8241c", 0, 0, W, H); break;
    default: fill("#9a2a22", 0, 0, W, H);
  }
  // (worn: the cloth darker at its edges, and the weave)
  const sh = x.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, 120); sh.addColorStop(0, "rgba(0,0,0,0)"); sh.addColorStop(1, "rgba(30,20,10,0.35)"); x.fillStyle = sh; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? "0,0,0" : "255,250,230"},0.05)`; x.fillRect(Math.random() * W, Math.random() * H, 1, 1); }
}

// ---- stones: the scanned rocks (Poly Haven, CC0) cut down to a wall's stones — each one sized to its place, all of a
// kind drawn together. A stone is { x, y, z: its middle; L along the wall, h high, d into it; rx, ry, rz a little out
// of true; t its tint }.
const STONE_TINTS = [0xeee8dc, 0xe2dacb, 0xd4cdc0, 0xc8c0b0, 0xddd2bb, 0xb8b2a8, 0xe6dfcf, 0xcfc5ae];
let ROCKS = null, STONE_LIFT = globalThis.__stoneLift || 1.75;
function rockKinds() {
  if (ROCKS) return ROCKS;
  const out = [];
  for (const key of ["rock_b", "rock_c"]) {
    const full = realPart(key); if (!full) return null;
    // (the scan's own stone is a dark wet grey, right for a boulder in the woods' shade; a field wall's stones in the
    //  open are lighter, weathered and dry — its own copy of the material, the woods' left as they were)
    const m = full.mat.clone(); m.color = m.color.clone().multiplyScalar(STONE_LIFT); m.onBeforeCompile = full.mat.onBeforeCompile;
    if (full.mat.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey) m.customProgramCacheKey = full.mat.customProgramCacheKey;
    const of = geo => { geo.computeBoundingBox(); const b = geo.boundingBox; return { p: { geo, mat: m }, c: b.getCenter(new THREE.Vector3()), s: b.getSize(new THREE.Vector3()) }; };
    // (each stone of a wall is a foot or so across: the scan cut down to a sixth of its facets for them — models/*_lo.glb,
    //  made with gltfpack's simplifier — in the full scan's own paint; a boulder keeps the whole of it)
    const lo = realPart(key + "_lo"), K = of(lo ? lo.geo : full.geo); K.big = lo ? of(full.geo) : K;
    out.push(K);
  }
  return ROCKS = out;
}
const _sm = new THREE.Matrix4(), _st = new THREE.Matrix4(), _sq = new THREE.Quaternion(), _se = new THREE.Euler(), _sv = new THREE.Vector3(), _sp = new THREE.Vector3(), _sco = new THREE.Color();
function laid(stones, r) {
  const K = rockKinds(); if (!K || !stones.length) return [];
  const by = [[], []];
  // (mostly the smaller rock, of half the facets; the flat one for the long stones and those set on edge)
  for (const st of stones) by[st.k ?? (st.L > 0.5 || st.L < st.h * 0.7 ? 0 : r() < 0.3 ? 0 : 1)].push(st);
  const out = [];
  by.forEach((list, k) => {
    if (!list.length) return;
    const R = list[0].big ? K[k].big : K[k], m = new THREE.InstancedMesh(R.p.geo, R.p.mat, list.length);
    list.forEach((st, i) => {
      // (the flat rock lies long along x; the other long along z, so it's turned a quarter to lie along the wall)
      const yaw = k === 0 ? (r() < 0.5 ? 0 : Math.PI) : (r() < 0.5 ? Math.PI / 2 : -Math.PI / 2);
      if (k === 0) _sv.set(st.L / R.s.x, st.h / R.s.y, st.d / R.s.z); else _sv.set(st.d / R.s.x, st.h / R.s.y, st.L / R.s.z);
      _sq.setFromEuler(_se.set(st.rx || 0, yaw + (st.ry || 0), st.rz || 0));
      _sm.compose(_sp.set(st.x, st.y, st.z), _sq, _sv).multiply(_st.makeTranslation(-R.c.x, -R.c.y, -R.c.z));
      m.setMatrixAt(i, _sm);
      m.setColorAt(i, _sco.setHex(st.t ?? STONE_TINTS[Math.floor(r() * STONE_TINTS.length)]).multiplyScalar(0.86 + r() * 0.16));
    });
    m.computeBoundingSphere(); m.castShadow = true; m.receiveShadow = true; out.push(m);
  });
  return out;
}

// a thing built of many pieces made into one mesh to each material it's made of (hundreds of stones in a wall drawn as
// one): every plain mesh in it, in its place, merged; anything else — several materials on one mesh, instanced — left
// as it is
function merged(g) {
  g.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), by = new Map(), keep = [];
  g.traverse(o => {
    if (o === g || !o.isMesh) return;
    for (let p = o.parent; p && p !== g; p = p.parent) if (keep.includes(p)) return;
    if (o.isInstancedMesh || Array.isArray(o.material) || o.children.some(c => c.isMesh)) { keep.push(o); return; }
    const geo = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    (by.get(o.material) || by.set(o.material, []).get(o.material)).push(geo);
  });
  if (!by.size) return g;
  const out = new THREE.Group();
  for (const [m, list] of by) {
    let n = 0; for (const geo of list) n += geo.attributes.position.count;
    const Pa = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2);
    let k = 0;
    for (const geo of list) {
      const c = geo.attributes.position.count;
      Pa.set(geo.attributes.position.array, k * 3);
      if (geo.attributes.normal) N.set(geo.attributes.normal.array, k * 3);
      if (geo.attributes.uv) U.set(geo.attributes.uv.array, k * 2);
      k += c; geo.dispose();
    }
    const bg = new THREE.BufferGeometry();
    bg.setAttribute("position", new THREE.BufferAttribute(Pa, 3)); bg.setAttribute("normal", new THREE.BufferAttribute(N, 3)); bg.setAttribute("uv", new THREE.BufferAttribute(U, 2));
    bg.computeBoundingSphere();
    out.add(new THREE.Mesh(bg, m));
  }
  // (what couldn't be merged, kept in its place)
  for (const o of keep) { const w = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld); o.parent.remove(o); w.decompose(o.position, o.quaternion, o.scale); out.add(o); }
  return out;
}

// (the field's own cover — its walls, boulders, felled trees, wagons and barrels, none of which moves — gathered up once
//  it's laid: the stones of every wall and boulder one piece for each kind of stone, every log one, each paint of the
//  rest one. Each wall, each boulder, each log and each wagon had been its own few draws, and a field of twenty of them
//  two hundred, as many again in the shadows)
const _gm = new THREE.Matrix4(), _gi = new THREE.Matrix4(), _gc = new THREE.Color();
function gather(root, from) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), inst = new Map(), plain = new Map();
  const shown = o => { for (let p = o; p && p !== root; p = p.parent) if (!p.visible) return false; return true; };
  const add = (M, k, o) => (M.get(k) || M.set(k, []).get(k)).push(o);
  for (const top of root.children.slice(from)) top.traverse(o => {
    if (!o.isMesh || o.isSkinnedMesh || !shown(o) || o.matrixWorld.determinant() < 0 || o.renderOrder || o.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender) return;
    const ms = [].concat(o.material).map(m => m.uuid).join(","), sh = `${o.castShadow}${o.receiveShadow}`;
    if (o.isInstancedMesh) { if (!Object.values(o.geometry.attributes).some(a => a.isInstancedBufferAttribute)) add(inst, `${o.geometry.uuid}|${ms}|${sh}|${!!o.instanceColor}`, o); }
    else if (!Array.isArray(o.material) && !o.geometry.morphAttributes.position) add(plain, `${ms}|${sh}|${!!o.geometry.index}|${Object.entries(o.geometry.attributes).map(([n, a]) => n + a.itemSize + a.normalized + a.array.constructor.name).sort().join()}`, o);
  });
  for (const list of inst.values()) {
    if (list.length < 2) continue;
    const o0 = list[0], n = list.reduce((s, o) => s + o.count, 0), m = new THREE.InstancedMesh(o0.geometry, o0.material, n);
    let k = 0;
    for (const o of list) {
      _gi.multiplyMatrices(inv, o.matrixWorld);
      for (let i = 0; i < o.count; i++, k++) { o.getMatrixAt(i, _gm); m.setMatrixAt(k, _gm.premultiply(_gi)); if (o.instanceColor) { o.getColorAt(i, _gc); m.setColorAt(k, _gc); } }
      o.parent.remove(o);
    }
    m.castShadow = o0.castShadow; m.receiveShadow = o0.receiveShadow; m.computeBoundingSphere(); root.add(m);
  }
  for (const list of plain.values()) {
    if (list.length < 2) continue;
    const geo = mergeGeometries(list.map(o => { const g = o.geometry.clone(); g.applyMatrix4(_gi.multiplyMatrices(inv, o.matrixWorld)); return g; }));
    if (!geo) continue;
    const o0 = list[0], m = new THREE.Mesh(geo, o0.material); m.castShadow = o0.castShadow; m.receiveShadow = o0.receiveShadow; geo.computeBoundingSphere(); root.add(m);
    for (const o of list) o.parent.remove(o);
  }
}

// ---- the uniforms of 1683: the armies that came to Vienna, and their neighbours ----
export const UNIFORMS = {
  // (body: the man's dress — the musketeer's coat of the West, or the East's own; stock: the breeches and stockings a
  //  company's men had on, weighed; boots: the East's, instead)
  imperial: { name: "Imperial", note: "The Emperor's foot: pearl grey, faced red, red stockings", coat: 0xb8b2a2, vest: 0x9a2a22, legs: 0x9a9284, sash: 0x9a2a22, hat: 0x1e1c1a, stock: [[0x9a2a22, 50], [0x8a8478, 35], [0xc8c0ae, 15]] },
  saxon: { name: "Saxon", note: "The Elector of Saxony's: red coats, yellow facings", coat: 0x9a2a22, vest: 0xd8b84a, legs: 0x8a7a5a, sash: 0xd8b84a, hat: 0x1e1c1a, stock: [[0xc8c0ae, 45], [0x8a2a22, 30], [0x6a6862, 25]] },
  bavarian: { name: "Bavarian", note: "Max Emanuel's light blue, faced white, white breeches", coat: 0x4a6a9e, vest: 0xe2dcca, legs: 0xd2cab6, sash: 0xe2dcca, hat: 0x1e1c1a, stock: [[0xd8d0c0, 55], [0x4a6a9e, 30], [0x6a6862, 15]] },
  swedish: { name: "Swedish", note: "The Caroleans: blue, faced yellow, buff breeches, blue stockings", coat: 0x2c4a86, vest: 0xd4ac3a, legs: 0xc8a866, sash: 0xd4ac3a, hat: 0x22201c, stock: [[0x2c4a86, 65], [0x6a6862, 20], [0xc8c0ae, 15]] },
  brandenburg: { name: "Brandenburg", note: "Dark blue, faced red", coat: 0x1e2c4a, vest: 0x9a2222, legs: 0x2a2e3a, sash: 0x9a2222, hat: 0x161412, stock: [[0xc8c0ae, 45], [0x9a2222, 30], [0x3a3a40, 25]] },
  french: { name: "French", note: "Undyed grey-white, faced blue — red or grey stockings", coat: 0xd6d0be, vest: 0x2a3a7a, legs: 0xc8c2b0, sash: 0x2a3a7a, hat: 0x1e1c1a, stock: [[0x9a2a22, 40], [0x8a8478, 35], [0x2a3a7a, 25]] },
  english: { name: "English", note: "Red coats, faced blue, blue breeches", coat: 0xa02a22, vest: 0x2a3a6a, legs: 0x2a3a6a, sash: 0x2a3a6a, hat: 0x1e1c1a, stock: [[0x8a8478, 45], [0x2a3a6a, 30], [0xc8c0ae, 25]] },
  hamburg: { name: "Hamburg", note: "The city's own militia: brown, faced green", coat: 0x5a4632, vest: 0x3a5a3a, legs: 0x4a4035, sash: 0x8a2a22, hat: 0x2a2420, stock: [[0x6a6862, 40], [0xc8c0ae, 30], [0x5a4a3a, 30]] },
  polish: { name: "Polish", body: "haiduk", note: "Sobieski's haiduks: long blue coats, frogged red, a kolpak and red boots", coat: 0x3a5a8a, vest: 0xa02a24, legs: 0x8a2a24, sash: 0xb02a24, hat: 0x2e4a7e, boots: 0x7a2a1e },
  ottoman: { name: "Ottoman", body: "janissary", note: "The Sultan's Janissaries: the long dolama, a sash, the turban, yellow boots", coat: 0x2a3a6a, vest: 0x9a2228, legs: 0x9a2228, sash: 0xd4a83a, hat: 0xe8e2d2, boots: 0xc09a3a },
  dutch: { name: "Dutch", note: "The States' foot: blue, faced orange, grey breeches", coat: 0x2a3e6e, vest: 0xd8782a, legs: 0x6a6862, sash: 0xd8782a, hat: 0x1e1c1a, stock: [[0x6a6862, 45], [0x2a3e6e, 30], [0xc8c0ae, 25]] },
  muscovite: { name: "Muscovite", body: "strelets", note: "The Tsar's streltsy: crimson kaftans frogged green, a fur-trimmed cap, yellow boots", coat: 0x8a2234, vest: 0x2e5a2e, legs: 0x3a3a30, sash: 0x2e5a2e, hat: 0x2e5a2e, boots: 0xb08a30 },
  spanish: { name: "Spanish", note: "The King of Spain's tercios: buff, faced red", coat: 0xc8b48a, vest: 0xa8261e, legs: 0x8a7a5a, sash: 0xa8261e, hat: 0x2a2420, stock: [[0xa8261e, 40], [0x8a8478, 35], [0xc8c0ae, 25]] },
  // (two only the historical battles dress: never a side's in an ordinary battle)
  rebels: { name: "Monmouth's", hist: true, note: "The Duke of Monmouth's rebels: no uniform — their own working clothes, a green sprig or ribbon for a favour", coat: 0x6a5a44, vest: 0x4a5a3a, legs: 0x5a5246, sash: 0x3e6a34, hat: 0x2a2420, stock: [[0x6a6862, 40], [0x5a4a3a, 35], [0xc8c0ae, 25]] },
  irish: { name: "Irish", hist: true, note: "King James's Irish foot: grey coats, faced red, grey breeches", coat: 0x8a8678, vest: 0xa02a24, legs: 0x7a766a, sash: 0xa02a24, hat: 0x1e1c1a, stock: [[0x7a766a, 50], [0xa02a24, 25], [0xc8c0ae, 25]] },
  // (the nations of the New World's woods: no uniform but their own dress — stroud and deerskin, paint, the roach)
  native_north: { name: "Native", hist: true, body: "warrior_braids", note: "The warriors of the upper lakes and the north: the hair long and braided, black paint, buckskin leggings", coat: 0x6a3a24, vest: 0x6a3a24, legs: 0x8a6a48, sash: 0xb04a2a, hat: 0x6a3a24 },
  native: { name: "Native", hist: true, body: "warrior", note: "The warriors of the Eastern Woodlands: breechcloth and leggings of trade stroud, a finger-woven sash, paint, the roach and an eagle feather", coat: 0x8a2a1e, vest: 0x8a2a1e, legs: 0x2e3a5a, sash: 0xc8a050, hat: 0x9a2a1a },
  danish: { name: "Danish", note: "The King of Denmark's: grey-white, faced red, red stockings", coat: 0xd2ccbc, vest: 0xb02a24, legs: 0xb8b2a2, sash: 0xb02a24, hat: 0x1e1c1a, stock: [[0xb02a24, 55], [0x8a8478, 30], [0xc8c0ae, 15]] },
  // (every other crown of the campaign in its own coat, as near as the records of the 1680s and 90s let us: nat, not
  //  offered in the muster's colours, but worn by its own nation's armies)
  scottish: { name: "Scottish", nat: true, note: "The Scots foot of King James VII: red coats faced white, grey breeches, the blue bonnet", coat: 0xa42a20, vest: 0xe2dccc, legs: 0x7a766a, sash: 0xe2dccc, hat: 0x2a3a6e, stock: [[0x7a766a, 45], [0xc8c0ae, 30], [0x2a3a6e, 25]] },
  reich: { name: "Circle", nat: true, note: "The Empire's Circle regiments: blue coats, faced red, red stockings", coat: 0x2e4478, vest: 0xa22a22, legs: 0x8a8274, sash: 0xa22a22, hat: 0x1e1c1a, stock: [[0xa22a22, 45], [0x8a8478, 35], [0xc8c0ae, 20]] },
  portuguese: { name: "Portuguese", nat: true, note: "The terços of King Pedro II: dark blue, faced red", coat: 0x26345e, vest: 0xa8261e, legs: 0x6a6658, sash: 0xa8261e, hat: 0x1e1c1a, stock: [[0x6a6658, 45], [0xa8261e, 30], [0xc8c0ae, 25]] },
  aragonese: { name: "Aragonese", nat: true, note: "The tercios of the Crown of Aragon: yellow coats faced red, after its arms", coat: 0xc8a43a, vest: 0xa8261e, legs: 0x7a6a4e, sash: 0xa8261e, hat: 0x2a2420, stock: [[0xa8261e, 40], [0x8a8478, 35], [0xc8c0ae, 25]] },
  milanese: { name: "Milanese", nat: true, note: "The State of Milan's foot, in the King of Spain's pay: red, faced yellow", coat: 0x962a22, vest: 0xd0aa40, legs: 0x8a7a5a, sash: 0xd0aa40, hat: 0x1e1c1a, stock: [[0xc8c0ae, 40], [0x962a22, 35], [0x6a6862, 25]] },
  savoyard: { name: "Savoyard", nat: true, note: "Duke Victor Amadeus's foot: blue, faced red, red stockings", coat: 0x2c4c8a, vest: 0xa8261e, legs: 0x2c4c8a, sash: 0xa8261e, hat: 0x1e1c1a, stock: [[0xa8261e, 50], [0x6a6862, 30], [0xc8c0ae, 20]] },
  venetian: { name: "Venetian", nat: true, note: "The Serenissima's oltremarini: crimson, faced blue, blue breeches", coat: 0x8e1e2a, vest: 0x2a3a6e, legs: 0x2a3a6e, sash: 0xc8a040, hat: 0x1e1c1a, stock: [[0x2a3a6e, 40], [0xc8c0ae, 35], [0x8e1e2a, 25]] },
  tuscan: { name: "Tuscan", nat: true, note: "The Grand Duke's foot, in the Medici colours: red, faced gold", coat: 0xa22822, vest: 0xd8b04a, legs: 0x8a7e66, sash: 0xd8b04a, hat: 0x1e1c1a, stock: [[0xd8b04a, 35], [0xc8c0ae, 35], [0x8a8478, 30]] },
  papal: { name: "Papal", nat: true, note: "His Holiness's foot: yellow coats, faced red, red stockings", coat: 0xd2b048, vest: 0xa8261e, legs: 0xc8b88a, sash: 0xa8261e, hat: 0x1e1c1a, stock: [[0xa8261e, 55], [0xc8c0ae, 30], [0x8a8478, 15]] },
  neapolitan: { name: "Neapolitan", nat: true, note: "The tercios of the Kingdom of Naples: white-grey, faced blue, blue stockings", coat: 0xcfc8b6, vest: 0x2a4a8a, legs: 0xb8b0a0, sash: 0x2a4a8a, hat: 0x1e1c1a, stock: [[0x2a4a8a, 50], [0x8a8478, 30], [0xc8c0ae, 20]] },
  sicilian: { name: "Sicilian", nat: true, note: "The tercios of Sicily: buff, faced yellow and red", coat: 0xbca478, vest: 0xd0a63a, legs: 0x8a7a5a, sash: 0xa8261e, hat: 0x2a2420, stock: [[0xa8261e, 40], [0xc8c0ae, 35], [0x8a8478, 25]] },
  cossack: { name: "Cossack", nat: true, body: "strelets", note: "The Zaporozhian Host: a blue zhupan, wide red sharovary, a fur cap with a red bag", coat: 0x2e4a86, vest: 0xb02a24, legs: 0xb02a24, sash: 0xd4a83a, hat: 0x3a2a1e, boots: 0x7a2a1e },
  tatar: { name: "Tatar", nat: true, body: "strelets", note: "The Khan's horsemen: a quilted kaftan in brown and green, a fur-trimmed cap, yellow boots", coat: 0x6a5232, vest: 0x3e5a34, legs: 0x5a4a34, sash: 0x9a2a22, hat: 0x2a2018, boots: 0xb08a30 },
  hungarian: { name: "Hungarian", nat: true, body: "haiduk", note: "The hajdús of Hungary: a red dolman frogged in yellow, blue trousers, a kalpak", coat: 0xa22822, vest: 0x2a3a72, legs: 0x2a3a72, sash: 0xd4a83a, hat: 0x2a2018, boots: 0xb08a30 },
  transylvanian: { name: "Transylvanian", nat: true, body: "haiduk", note: "The Prince of Transylvania's foot: a green dolman frogged red, red trousers", coat: 0x2e5a34, vest: 0xa8261e, legs: 0xa8261e, sash: 0xd4a83a, hat: 0x2e5a34, boots: 0x7a2a1e },
  moldavian: { name: "Moldavian", nat: true, body: "haiduk", note: "The Hospodar's darabani: a red dolman, blue trousers, a black kalpak", coat: 0x9a2224, vest: 0x2a3a6a, legs: 0x2a3a6a, sash: 0xc8a040, hat: 0x1e1a16, boots: 0x6a4a2a },
  wallachian: { name: "Wallachian", nat: true, body: "haiduk", note: "The Prince of Wallachia's seimeni: dark blue, faced yellow, red boots", coat: 0x22305a, vest: 0xd4a83a, legs: 0x22305a, sash: 0xd4a83a, hat: 0x1e1a16, boots: 0x8a2a20 },
  algerine: { name: "Algerine", nat: true, body: "janissary", note: "The Odjak of Algiers: the janissary's dolama in red, a green sash", coat: 0x9a2224, vest: 0x2e5a34, legs: 0xe2dccc, sash: 0x2e5a34, hat: 0xe8e2d2, boots: 0xa8261e },
  tunisian: { name: "Tunisian", nat: true, body: "janissary", note: "The Bey of Tunis's men: green, faced red, white trousers", coat: 0x2e5a34, vest: 0xa8261e, legs: 0xe2dccc, sash: 0xa8261e, hat: 0xe8e2d2, boots: 0xc09a3a },
  tripolitan: { name: "Tripolitan", nat: true, body: "janissary", note: "The Regency of Tripoli's janissaries: white, faced green", coat: 0xd8d2c2, vest: 0x2e5a34, legs: 0xd8d2c2, sash: 0x2e5a34, hat: 0xe8e2d2, boots: 0xc09a3a },
  moroccan: { name: "Moroccan", nat: true, body: "janissary", note: "Moulay Ismail's Black Guard: the white haik, a red sash and cap", coat: 0xe2dccc, vest: 0xa8261e, legs: 0xe2dccc, sash: 0xa8261e, hat: 0xa8261e, boots: 0xc8b07a },
  // (each nation of the woods in its own: the colour of its trade stroud, its sash and paint, as their own men wore them)
  haudenosaunee: { name: "Haudenosaunee", nat: true, body: "warrior", note: "The warriors of the Five Nations: red stroud leggings, a finger-woven sash, the roach", coat: 0x8a2a1e, vest: 0x8a2a1e, legs: 0x8a2a1e, sash: 0xc8a050, hat: 0x9a2a1a },
  wabanaki: { name: "Wabanaki", nat: true, body: "warrior", note: "The warriors of the Dawnland: blue stroud, beaded, a red sash", coat: 0x2e3a5a, vest: 0x2e3a5a, legs: 0x2e3a5a, sash: 0xb04a2a, hat: 0x2a2018 },
  cherokee: { name: "Cherokee", nat: true, body: "warrior", note: "The warriors of the Cherokee towns: deerskin and red stroud, a trade-cloth sash", coat: 0x8a6a48, vest: 0x8a6a48, legs: 0x8a2a1e, sash: 0xd8b04a, hat: 0x9a2a1a },
  muscogee: { name: "Muscogee", nat: true, body: "warrior", note: "The warriors of the Muscogee towns: deerskin, blue stroud, a red sash", coat: 0x8a6a48, vest: 0x8a6a48, legs: 0x2e3a5a, sash: 0xb02a24, hat: 0x2a2018 },
  choctaw: { name: "Choctaw", nat: true, body: "warrior", note: "The warriors of the Choctaw: deerskin, white and red paint, a sash of beads", coat: 0x9a7a54, vest: 0x9a7a54, legs: 0x9a7a54, sash: 0xe2dccc, hat: 0x2a2018 },
  shawnee: { name: "Shawnee", nat: true, body: "warrior", note: "The warriors of the Shawnee: black stroud, red paint, a woven sash", coat: 0x2a2420, vest: 0x2a2420, legs: 0x2a2420, sash: 0xb04a2a, hat: 0x9a2a1a },
  illinois: { name: "Illinois", nat: true, body: "warrior", note: "The warriors of the Illinois: deerskin, quilled, a red sash", coat: 0x8a6a48, vest: 0x8a6a48, legs: 0x6a4a30, sash: 0xb02a24, hat: 0x9a2a1a },
  anishinaabe: { name: "Anishinaabe", nat: true, body: "warrior_braids", note: "The warriors of the upper lakes: buckskin, black paint, the hair long and braided", coat: 0x6a3a24, vest: 0x6a3a24, legs: 0x8a6a48, sash: 0xb04a2a, hat: 0x6a3a24 },
  dakota: { name: "Dakota", nat: true, body: "warrior_braids", note: "The warriors of the Oceti Sakowin: painted buckskin, the hair braided, an eagle feather", coat: 0x9a7a54, vest: 0x9a7a54, legs: 0x9a7a54, sash: 0x2e3a5a, hat: 0x9a7a54 },
  cree: { name: "Cree", nat: true, body: "warrior_braids", note: "The warriors of the Cree: smoked hide, red and blue stroud, the hair braided", coat: 0x5a3a26, vest: 0x5a3a26, legs: 0x2e3a5a, sash: 0xb02a24, hat: 0x5a3a26 },
  pawnee: { name: "Pawnee", nat: true, body: "warrior_braids", note: "The warriors of the Pawnee: buffalo hide and red paint, the scalp-lock standing", coat: 0x7a5a3a, vest: 0x7a5a3a, legs: 0x7a5a3a, sash: 0xa8261e, hat: 0x7a5a3a },
  osage: { name: "Osage", nat: true, body: "warrior", note: "The warriors of the Osage: deerskin, the roach, the head shaved to it, red paint", coat: 0x8a6a48, vest: 0x8a6a48, legs: 0x8a6a48, sash: 0xa8261e, hat: 0x9a2a1a },
  caddo: { name: "Caddo", nat: true, body: "warrior", note: "The warriors of the Caddo: painted deerskin, blue and red, a feathered roach", coat: 0x8a6a48, vest: 0x8a6a48, legs: 0x2e3a5a, sash: 0xa8261e, hat: 0x9a2a1a },
};
// ---- how each army's men wore it: the hat and what was stuck in it, the face, the hair ----
// body: the coat, where it wasn't the musketeer's (the Spaniard's with the red sash across it, the Tatar's sheepskins);
// hat: the cut of it (an outfit's own, see mp/look.js HAT_STYLES); trim: the hat's trimmings — the field sign or the
// favour a side wore to know its own in the smoke, a ribbon in its colours, a plume; face: how many went shaven, with a
// moustache, or bearded [clean, tash, full]; hair: the run of colours among its men
const CK = (a, b) => ({ k: "cockade", c: [a, b] }), SPRIG = { k: "sprig", c: [0x3e5a26] }, STRAW = { k: "straw", c: [0xc8b060] };
const DRESS = {
  // (the Emperor's men, the green sprig of oak or fir in the hat, their old field sign; a moustache still the fashion)
  imperial: { hat: "musketeer", trim: [SPRIG], face: [50, 45, 5] },
  saxon: { hat: "townsman", trim: [CK(0xd8b84a, 0x1e1c1a)], face: [55, 40, 5], hair: "north" },
  bavarian: { hat: "musketeer", trim: [CK(0x4a6a9e, 0xe2dcca)], face: [60, 35, 5] },
  // (the Caroleans: the cocked hat, shaven faces, their own fair hair unpowdered — the King would have it so)
  swedish: { hat: "watchman_tricorn", face: [95, 5, 0], hair: "fair" },
  brandenburg: { hat: "watchman_tricorn", trim: [CK(0x1e1c1a, 0xe2dccc)], face: [80, 20, 0], hair: "north" },
  // (the French: the hat cocked first of all, a white bow for the King's colour)
  french: { hat: "watchman_tricorn", trim: [CK(0xeae6da, 0xeae6da)], face: [70, 30, 0] },
  english: { hat: "musketeer", trim: [CK(0xa02a22, 0xe2dccc)], face: [85, 15, 0], hair: "north" },
  // (the States' men: the low round hat and an orange favour, for the Prince)
  dutch: { hat: "townsman", trim: [CK(0xd8782a, 0xd8782a)], face: [70, 25, 5], hair: "north" },
  // (the tercios: the broad hat with a red plume, the Burgundian red the Spanish field sign; the moustache and the beard)
  spanish: { body: "watchman", hat: "musketeer", trim: [{ k: "plume", c: [0xa8261e] }], face: [20, 50, 30], hair: "south" },
  portuguese: { body: "watchman", hat: "magistrate", trim: [{ k: "plume", c: [0x2a3a7a] }], face: [25, 50, 25], hair: "south" },
  danish: { hat: "musketeer", trim: [CK(0xb02a24, 0xeae6da)], face: [70, 25, 5], hair: "fair" },
  // (the city's militia: burghers in the tall hats of a Hanseatic town, beards and all)
  hamburg: { body: "watchman", hat: "magistrate", face: [45, 25, 30], hair: "north" },
  // (the blue bonnet of the Scots, and a sprig of the clan's plant in it)
  scottish: { hat: "jakob", trim: [SPRIG], face: [65, 20, 15], hair: "scots" },
  savoyard: { hat: "musketeer", trim: [CK(0x2c4c8a, 0xa8261e)], face: [40, 50, 10], hair: "south" },
  venetian: { hat: "musketeer", trim: [CK(0x8e1e2a, 0xd8b04a)], face: [30, 55, 15], hair: "south" },
  // (the East: the long moustache of the Pole, the Hungarian and the Cossack — the Hungarian's crane feather in his
  //  kalpak; the Janissary forbidden the beard, the strelets never without one)
  polish: { face: [5, 85, 10], hair: "east", trim: [STRAW] },
  hungarian: { trim: [{ k: "aigrette", c: [0x1e1c1a, 0xd8b04a] }], face: [3, 92, 5], hair: "east" },
  ottoman: { face: [5, 85, 10], hair: "east" },
  muscovite: { face: [3, 12, 85], hair: "east" },
  // (the Cossack's tall lambskin cap and its red bag)
  cossack: { trim: [{ k: "kuchma", c: [0x221c18, 0xa8261e, 0xd8b04a] }], face: [2, 95, 3], hair: "east" },
  // (the Tatar horseman in sheepskins and fur)
  tatar: { body: "raider", face: [10, 40, 50], hair: "east" },
  // (the Empire's other foot, Italy's, the Balkans' and the Barbary coast's, after their neighbours)
  reich: { hat: "musketeer", face: [55, 40, 5] }, irish: { hat: "musketeer", face: [70, 20, 10], hair: "scots" }, rebels: { hat: "townsman", face: [45, 25, 30] },
  aragonese: { hat: "musketeer", trim: [{ k: "plume", c: [0xd8b04a] }], face: [20, 50, 30], hair: "south" }, milanese: { hat: "musketeer", trim: [{ k: "plume", c: [0xa8261e] }], face: [30, 50, 20], hair: "south" },
  tuscan: { hat: "musketeer", trim: [CK(0xa22822, 0xd8b04a)], face: [35, 50, 15], hair: "south" }, papal: { hat: "musketeer", trim: [CK(0xd2b048, 0xeae6da)], face: [40, 45, 15], hair: "south" },
  neapolitan: { hat: "musketeer", trim: [{ k: "plume", c: [0xeae6da] }], face: [25, 50, 25], hair: "south" }, sicilian: { hat: "musketeer", trim: [{ k: "plume", c: [0xa8261e] }], face: [20, 50, 30], hair: "south" },
  transylvanian: { trim: [{ k: "aigrette", c: [0x1e1c1a, 0xd8b04a] }], face: [3, 92, 5], hair: "east" }, moldavian: { face: [5, 80, 15], hair: "east" }, wallachian: { face: [5, 80, 15], hair: "east" },
  algerine: { face: [5, 60, 35], hair: "east" }, tunisian: { face: [5, 60, 35], hair: "east" }, tripolitan: { face: [5, 60, 35], hair: "east" }, moroccan: { face: [5, 40, 55], hair: "east" },
};
for (const k in DRESS) if (UNIFORMS[k]) UNIFORMS[k].dress = DRESS[k];
// (each run of hair colours, weighed: the north's fairer, the south's and the East's dark)
const HAIRS = {
  fair: [[0xc8a060, 30], [0x9a6a38, 26], [0xd8c8a0, 12], [0x6e4a2a, 20], [0x4a3020, 10], [0x8a8a88, 2]],
  north: [[0x9a6a38, 22], [0x6e4a2a, 24], [0xc8a060, 16], [0x4a3020, 22], [0x2a1c12, 10], [0x7a2e1a, 3], [0x8a8a88, 3]],
  scots: [[0x7a2e1a, 18], [0x9a4a24, 12], [0x6e4a2a, 24], [0x4a3020, 24], [0xc8a060, 8], [0x2a1c12, 10], [0x8a8a88, 4]],
  south: [[0x120c08, 30], [0x1e1610, 30], [0x2a1c12, 26], [0x4a3020, 10], [0x8a8a88, 4]],
  east: [[0x1e1610, 26], [0x2a1c12, 30], [0x4a3020, 26], [0x6e4a2a, 12], [0x8a8a88, 6]],
};
// (the colours of a crown's own: what its uniform and flag are, in its armies — every one of its own, none borrowed)
export const UNI_OF_NATION = {
  scotland: "scottish", england: "english", ireland: "irish", france: "french", castile: "spanish", aragon: "aragonese", portugal: "portuguese", hre: "reich",
  brandenburg: "brandenburg", saxony: "saxon", bavaria: "bavarian", austria: "imperial", milan: "milanese", savoy: "savoyard", venice: "venetian", tuscany: "tuscan",
  papal: "papal", naples: "neapolitan", sicily: "sicilian", sweden: "swedish", denmark: "danish", poland: "polish", russia: "muscovite", cossacks: "cossack",
  crimea: "tatar", hungary: "hungarian", transylvania: "transylvanian", moldavia: "moldavian", wallachia: "wallachian", ottoman: "ottoman", algiers: "algerine", tunis: "tunisian",
  tripoli: "tripolitan", dutch: "dutch", morocco: "moroccan",
  p_iroquois: "haudenosaunee", p_wabanaki: "wabanaki", p_cherokee: "cherokee", p_creek: "muscogee", p_choctaw: "choctaw", p_shawnee: "shawnee", p_illinois: "illinois", p_anishinaabe: "anishinaabe", p_dakota: "dakota", p_cree: "cree", p_pawnee: "pawnee", p_osage: "osage", p_caddo: "caddo",
};
// a soldier of a company: its uniform, his own face and build
export function soldierLook(u, seed, base = {}) {
  // (the seeds of a company's men run one after another: stirred first, so neighbours in the line don't come out alike)
  let s = Math.imul((seed | 0) || 1, 2654435761) ^ 0x5bd1e995; const r = () => (s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 | 0, ((s >>> 0) % 1e6) / 1e6);
  r(); r();
  const pick = a => a[Math.floor(r() * a.length)];
  // (the faces of a German or northern company of the 1680s: fair for the most part, weathered or sallow in many, and a
  //  few darker — men from the south of Europe, from the Turkish wars, from the ports)
  const weighed = l => { let x = r() * l.reduce((t, [, w]) => t + w, 0); for (const [v, w] of l) if ((x -= w) <= 0) return v; return l[0][0]; };
  // (the Sultan's men: dark-skinned, brown to black)
  const skin = /^warrior/.test(u.body || "") ? weighed([[0x8a5a3a, 22], [0x9a6644, 28], [0xa8724c, 26], [0x7a4e32, 14], [0xb47e56, 10]])
    : u.body === "janissary" ? weighed([[0x3a2418, 26], [0x4a2e1e, 26], [0x5a3a26, 22], [0x6e4630, 16], [0x7e5236, 10]])
    : weighed([[0xf3d8c4, 30], [0xf1d3bc, 26], [0xeac6aa, 18], [0xe2b896, 11], [0xd4a882, 6], [0xc99a74, 4], [0xa87652, 2.5], [0x7e5236, 1.5], [0x5a3a26, 1]]);
  // (the hair: dark for the most part, brown and fair a good many, the odd red or grey; and the face shaven, as most
  //  soldiers' were, or here and there a beard)
  const D = u.dress || {};
  const hair = /^warrior/.test(u.body || "") ? weighed([[0x0e0a08, 70], [0x1a1410, 30]]) : HAIRS[D.hair] ? weighed(HAIRS[D.hair]) : u.body === "janissary" ? weighed([[0x120c08, 60], [0x1e1610, 30], [0x2a1c12, 10]]) : weighed([[0x2a1c12, 20], [0x4a3020, 24], [0x6e4a2a, 20], [0x9a6a38, 12], [0xc8a060, 9], [0x7a2e1a, 4], [0x8a8a88, 5]]);
  // (shaven: the beard's shell read as a dark mask over the jaw, and the lone moustache as a smudge under the nose)
  // (or as his army went: the moustache of the East, the Spaniard's beard, the Swede shaven)
  const face = D.face ? weighed([["clean", D.face[0]], ["tash", D.face[1]], ["full", D.face[2]]].filter(f => f[1] > 0)) : "clean";
  // (and the cloth: no two coats of a regiment came out of the same dye-vat, and none stayed as it came — faded by the
  //  sun, greyed with dust and powder, darkened by rain and grease; the breeches and stockings a man's own as often as
  //  the issue; the linen long past white)
  const wear = (c, k = 1) => {
    const a = new THREE.Color(c), g = a.r * 0.3 + a.g * 0.59 + a.b * 0.11;
    const grey = 0.22 + r() * 0.14, dust = r() * 0.16 * k, dark = 0.84 + r() * 0.2;
    const ch = v => (v + (g - v) * grey) * (1 - dust) * dark;
    a.setRGB(ch(a.r) + dust * 0.42, ch(a.g) + dust * 0.38, ch(a.b) + dust * 0.31);
    return a.getHex();
  };
  const legs = /^warrior/.test(u.body || "") ? weighed([[u.legs, 55], [0x2e3a5a, 15], [0x8a6a48, 18], [0x5a2420, 12]]) : u.body ? u.legs : weighed([[u.legs, 60], [0x5e5a50, 14], [0x564434, 14], [0x8e8470, 8], [0x3a3a3c, 4]]);
  // (the East's men in their boots; the West's in the stockings their company wore, and now and then their own)
  const stockings = u.boots ? wear(u.boots, 1.2) : wear(weighed([...(u.stock || [[0xc8c0ae, 35], [0x6a6862, 30]]), [0x5a4a3a, 8], [0x4e5262, 6]]), 1.5);
  return { body: D.body || u.body || "musketeer", skin, hair, face,
    eyes: u.body === "janissary" || /^warrior/.test(u.body || "") ? pick([0x2a1a10, 0x3a2414]) : pick([0x3a2a1a, 0x5a3a20, 0x3a5a7a, 0x4a6a4a]), linen: wear(0xe2d8c2, 1.5), stockings,
    height: 0.96 + r() * 0.08, build: 0.95 + r() * 0.1, head: 0.97 + r() * 0.06, seed, ...base,
    coat: wear(u.coat), vest: wear(u.vest, 0.8), cuff: wear(u.vest, 0.6), legs: wear(legs, 1.3), hat: hatOf(u), hatColor: wear(u.hat, 0.6), ...(D.trim ? { trim: D.trim } : {}), ...(u.body || D.body ? { sash: wear(u.sash, 0.6) } : {}) };
}
// (the hat an army's men wore: its body's own, unless it wore another's)
const hatOf = u => { const D = u.dress || {}, h = D.hat; return h && h !== (D.body || u.body || "musketeer") ? h : "hat"; };
// your own body in your company's colours (your outfit and face as they are)
// (a man takes the musketeer's coat, bandolier and hat over his own face; a woman keeps her own dress in the colours)
// (the uniform as worn, faded and dusty as the rest of the company's: fresh from the dye-vat, yours stood out from
//  every man round you)
export function inUniform(look, u) {
  const f = look && /^(townswoman|sister|albers|watchwoman)$/.test(look.body), w = soldierLook(u, (look && look.seed) || 7);
  return { ...look, ...(f ? { sash: w.sash || u.sash } : { body: w.body, hat: w.hat, trim: w.trim, stockings: w.stockings, ...(w.sash != null ? { sash: w.sash } : {}) }),
    coat: w.coat, vest: w.vest, cuff: w.cuff, legs: f ? look.legs : w.legs, hatColor: w.hatColor, linen: f ? look.linen : w.linen };
}

// RANK, AS THE FOOT OF THE 1680s WORE IT. A private and a corporal dressed alike — a corporal at most with a worsted
// tape round his hat's brim. A sergeant: a worsted sash about his waist, in his regiment's facing colour, and his hat
// laced in silver. An officer: the finer cloth of a coat made for him, not out of the issue's dye-vat; his hat laced
// and plumed; the gorget at his throat, the last of a knight's armour — silvered for a lieutenant, gilt for a
// captain; and about his waist the sash in his prince's colours: white for France, crimson for England, orange for the
// States, blue and gold for Sweden, gold and black for the Emperor. Worn on the coats of the West's foot only: the
// Janissary, the haiduk, the strelets and the warrior had their own marks of rank, not these.
//   rank: "corporal" | "sergeant" | "lieutenant" | "captain" (anything else: a private's dress)
const OFFICER_SASH = { imperial: 0xc8a43a, reich: 0xc8a43a, saxon: 0xe6e2d8, bavarian: 0x8aaed6, swedish: 0x2c4a9a, brandenburg: 0xb8bcc0, french: 0xece8dc, english: 0xa01c2c, scottish: 0xa01c2c, irish: 0xa01c2c, hamburg: 0xa82a26, dutch: 0xe0782a, spanish: 0xb4201e, aragonese: 0xb4201e, milanese: 0xb4201e, neapolitan: 0xb4201e, sicilian: 0xb4201e, danish: 0xb4201e, portuguese: 0xa01c2c, savoyard: 0x2a4aa0, venetian: 0xa01c2c, tuscan: 0xa01c2c, papal: 0xd8c050 };
export const RANK_KEYS = ["corporal", "sergeant", "lieutenant", "captain"];
export function rankDress(look, rank, u) {
  rank = String(rank || "").toLowerCase(); if (!RANK_KEYS.includes(rank) || !look || !u) return look;
  if (/^(janissary|haiduk|strelets|warrior)/.test(look.body || "")) return look;
  const key = Object.keys(UNIFORMS).find(k => UNIFORMS[k] === u) || "", officer = rank === "lieutenant" || rank === "captain";
  const gold = 0xc9a24a, silver = 0xc4c8cc;
  const lace = rank === "corporal" ? 0xd6ccb0 : rank === "captain" ? gold : silver;
  const trim = [...(look.trim || []).filter(t => t.k !== "plume" || officer), { k: "lace", c: [lace] }, ...(officer && !(look.trim || []).some(t => t.k === "plume") ? [{ k: "plume", c: [key === "french" ? 0xf2eee4 : 0xece6da] }] : [])];
  const out = { ...look, trim, rank };
  if (rank === "sergeant") out.waistSash = u.vest;
  if (officer) {
    // (the coat made for him: the colours as they came from the tailor, not faded and dusty as the men's)
    out.coat = u.coat; out.vest = u.vest; out.cuff = u.vest; out.hatColor = u.hat;
    out.waistSash = OFFICER_SASH[key] ?? u.sash ?? u.vest; out.gorget = rank === "captain" ? gold : silver;
  }
  return out;
}

// EACH ARM IN ITS OWN DRESS, as the 1680s and 90s turned them out (the West's foot and horse — the Janissary, the haiduk,
// the strelets and the warrior in their own):
//   grenadiers: no broad hat to foul the arm as the grenade is thrown — the fur cap, its cloth bag hanging behind in
//     the facing colour, tasselled (the English took it up in 1678, the French had theirs from 1670);
//   pikemen: still the corselet, breast and back, in bright steel, as the pike's last generations kept it;
//   cuirassiers: the buff leather coat under a blackened cuirass, the sash in their prince's colours, jackboots;
//   troopers of horse: a buff leather waistcoat under the coat, and jackboots;
//   the drummers and fifers: their regiment's colours reversed — the coat in the facing colour, the cuffs in the coat's —
//     with a worsted lace on the hat, so they were found in the smoke;
//   the King's Musketeers: the blue casaque over the red coat, laced in silver, the plume white.
export function armDress(look, kind, u) {
  // (the winged hussar: his half armour, and his wings on his back, whatever coat he's in — see models.js dressWings; any other man is given
  //  them by setting wings: true on his look)
  if (look && kind === "hussar") look = { ...look, wings: true, cuirass: look.cuirass ?? 0x6e7176 };
  if (!look || !u || !kind || /^(janissary|haiduk|strelets|warrior)/.test(look.body || "")) return look;
  const key = Object.keys(UNIFORMS).find(k => UNIFORMS[k] === u) || "", out = { ...look }, buff = 0xb89c6c, boots = 0x231810;
  if (kind === "grenadier") { out.hat = "raider"; out.hatColor = 0x3a2a1c; out.trim = [{ k: "bag", c: [u.vest, 0xd8c8a0] }]; }
  else if (kind === "pike" || kind === "tercio") out.cuirass = 0x63666b;
  else if (kind === "cuirassier") { out.coat = buff; out.cuff = buff; out.cuirass = 0x2a2a2e; out.waistSash = OFFICER_SASH[key] ?? u.sash ?? u.vest; out.stockings = boots; }
  else if (kind === "cavalry") { out.vest = buff; out.stockings = boots; }
  else if (kind === "band") { out.coat = look.vest ?? u.vest; out.vest = look.coat ?? u.coat; out.cuff = look.coat ?? u.coat; out.trim = [...(look.trim || []), { k: "lace", c: [0xd6ccb0] }]; }
  else if (kind === "mousquetaire") { out.coat = 0x1e3a8a; out.vest = 0xa8261e; out.cuff = 0xa8261e; out.trim = [{ k: "lace", c: [0xc4c8cc] }, { k: "plume", c: [0xf2eee4] }]; }
  return out;
}

// ---------------------------------------------------------------------------
//  the field: the works, the cover they give, and the guns
// ---------------------------------------------------------------------------
// a gabion's weave: willow rods round and round, over one stake and under the next, each row the other way about, the
// stakes showing between — drawn once on a canvas, and its light and dark serve for the bumps too
let WICKER = null;
function wickerMat() {
  if (WICKER) return WICKER;
  const N = 512, cv = document.createElement("canvas"); cv.width = cv.height = N; const x = cv.getContext("2d");
  x.fillStyle = "#30251a"; x.fillRect(0, 0, N, N);
  const STK = 18, ROWS = 44, sw = N / STK, rh = N / ROWS; let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (let s = 0; s < STK; s++) { x.fillStyle = "#4a3824"; x.fillRect(s * sw + sw / 2 - 4, 0, 8, N); }
  for (let r = 0; r < ROWS; r++) {
    const tone = [[176, 142, 100], [158, 126, 90], [184, 152, 112], [146, 120, 92], [168, 146, 112]][Math.floor(rnd() * 5)];
    for (let s = 0; s < STK; s++) {
      const over = (r + s) % 2 === 0, x0 = s * sw + sw / 2 - (over ? 0 : -4), w = sw - (over ? 0 : 8), y0 = r * rh + 1;
      const g = x.createLinearGradient(0, y0, 0, y0 + rh - 2), k = over ? 1 : 0.62;
      const c = (f) => `rgb(${tone[0] * k * f | 0},${tone[1] * k * f | 0},${tone[2] * k * f | 0})`;
      g.addColorStop(0, c(0.55)); g.addColorStop(0.35, c(1.08)); g.addColorStop(1, c(0.5));
      x.fillStyle = g; for (const o of [0, -N]) { x.beginPath(); x.ellipse(x0 + w / 2 + o, y0 + (rh - 2) / 2, w / 2 + (over ? 3 : 0), (rh - 2) / 2, 0, 0, Math.PI * 2); x.fill(); }
    }
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  WICKER = new THREE.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 2.5, roughness: 0.95, color: 0xffffff, side: THREE.DoubleSide });
  addDetail(WICKER, { scale: 3, amount: 0.12, grain: 0.3, surface: "none" });
  return WICKER;
}

// ---- a fortification coming down: not gone in a puff, but falling — the masonry slumping into its own foot, stones
//  and timbers flung out before it, the merlons toppling off, and a wall of dust rolling out over the ground after ----
const CHUNK = new THREE.DodecahedronGeometry(1, 0); CHUNK._shared = true;
const SPLINTER = new THREE.BoxGeometry(0.22, 0.22, 1); SPLINTER._shared = true;
const _o = new THREE.Object3D(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
// (the stuff of it: the first solid thing's material in the length, and whether it's wood)
function stuffOf(b) {
  let m = null; b.grp.traverse(o => { if (!m && o.isMesh && o.material && !Array.isArray(o.material)) m = o.material; });
  const wood = !!(b.gate || b.kind === "palisade");
  return { m: m || mat(wood ? 0x6a4a30 : 0x9a917f, { surface: wood ? "wood" : "stone" }), wood };
}

export class Field {
  // C: the middle of the field; dx: how far either side's line stands from it (west is side 0, east side 1)
  // fort: the side whose fort it is (0 yours, 1 theirs), or null for the open field
  // camps: a field of three or four sides (a custom battle) — no works at either end, but each company's own little
  // battery where it stands, [{ side, x, z, guns }], every side's men taking cover wherever it faces away from the shot
  // siege: a walled town's ({ side, guns: [{x, z}] }) — its defenders' guns on the wall's walk, not works in the field
  constructor(w, C, dx, battle, seed = Math.random() * 1e9, fort = null, guns = null, camps = null, siege = null) {
    this.gunsWant = guns;   // (each side's guns, as its purse paid for them: [west, east]; null, as it falls)
    this.w = w; this.C = C; this.dx = dx; this.root = new THREE.Group(); w.root.add(this.root);
    this.pieces = []; this.spots = [[], []]; this.guns = []; this.balls = []; this.cols = []; this.used = []; this.battle = !!battle;
    this.camps = camps; if (camps) { const L = []; this.spots = [L, L, L, L]; }
    let s = seed | 0 || 7; this.r = () => (s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 | 0, ((s >>> 0) % 1e6) / 1e6);
    const M = this.M = {
      earth: mat(0x4c4030, { surface: "ground" }), turf: mat(0x48522e, { surface: "needles" }), wicker: mat(0x7a5c36, { surface: "bark" }), wood: mat(0x6a4a2e, { surface: "wood" }), log: mat(0x5a4028, { surface: "log" }),
      stone: mat(0x8a8478, { surface: "rock" }), iron: mat(0x2a2b2e, { metalness: 0.4, roughness: 0.55 }), stave: mat(0x7a5634, { surface: "wood" }),
      leaf: mat(0x3e5626, { surface: "needles" }), leaf2: mat(0x4a5e2c, { surface: "needles" }), rail: mat(0x7e6a50, { surface: "wood" }),
      soot: mat(0x231d18, { surface: "wood" }), ash: mat(0x3a342e, { surface: "ground" }), boulder: mat(0x8e897f, { surface: "rock", weather: false }),
      post: mat(0x5c4834, { surface: "bark" }), hewn: mat(0xa8865e, { surface: "wood" }), tarp: mat(0x6e6650, { surface: "cloth" }),
      fleece: mat(0x8a7a62, { surface: "cloth" }), flannel: mat(0xc8b890, { surface: "cloth" }),
    };
    void M;
    this.fortSide = battle ? fort : null; this.siege = siege; this.breaks = [];
    // (the sounds of shot striking home sent for now — a siege's walls and gate, any field's guns — so the first is heard)
    { const F = window.__foley; F && F.preload && F.preload(siege ? ["wallHit", "wallFall", "hullHit"] : ["hullHit"]); }
    if (camps) for (const c of camps) this.battery(c);
    // (a town of the woods' nations: its own side has its palisade and no battery — no guns, no gabions)
    // (two armies met in the open have no works: no gabions, banks or chevaux-de-frise dug in front of them — those are a
    //  siege's or a fortified camp's — only their field guns, unlimbered on the flanks of the line)
    else if (battle) for (const side of [0, 1]) siege && side === siege.side ? this.wallGuns(side, siege) : side === this.fortSide ? this.fort(side) : w.woods === side ? null : fort != null || siege ? this.works(side) : this.fieldGuns(side);
    { const from = this.root.children.length; this.inBetween = true; this.between(battle ? 20 : 5); this.inBetween = false; gather(this.root, from); }
  }
  y(x, z) { return this.w.heightAt(x, z); }
  // set down on the ground there; its pieces merged, one mesh to each material (bake: false for what moves)
  put(m, x, z, ry = 0, dy = 0, bake = true) { if (bake) m = merged(m); m.position.set(x, this.y(x, z) + dy, z); m.rotation.y = ry; m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); this.root.add(m); return m; }
  // something solid, and a place behind it to crouch: (x, z) its middle, len along it at angle ry, high
  // (side false: no place to crouch behind it; collide false: the place, but what's solid is given on its own)
  solid(x, z, len, depth, ry, high, side, inward = null, collide = true) {
    const c = collide ? this.w.col.addOBox(x, z, len / 2, depth / 2, ry, this.y(x, z) + high) : null;
    this.pieces.push({ x, z, len, depth, ry, high, c });
    if (side === false) return;
    // (cover is behind it, from the side that's coming: for a side's own works the enemy's way; between the lines,
    //  both sides, whichever is the far side from the one shooting)
    const n = Math.max(1, Math.round(len / 1.6));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n - 0.5, px = x + Math.cos(ry) * len * t, pz = z - Math.sin(ry) * len * t;
      const nx = Math.sin(ry), nz = Math.cos(ry);
      // (a field of many sides: both faces of everything, for anyone — whichever is away from the shot is found when
      //  it's wanted)
      if (this.camps) { for (const k of inward ? [Math.sign((inward.x - px) * nx + (inward.z - pz) * nz) || 1] : [-1, 1]) this.spots[0].push({ x: px + nx * k * (depth / 2 + 0.7), z: pz + nz * k * (depth / 2 + 0.7), high, taken: null }); continue; }
      for (const sd of side == null ? [0, 1] : [side]) {
        // (the face of it away from the enemy's line)
        // (a fort's walls: on the inside of them, whichever way they face)
        const toward = sd === 0 ? -1 : 1, k = inward ? Math.sign((inward.x - px) * nx + (inward.z - pz) * nz) || 1 : Math.sign(nx * toward) || 1;
        this.spots[sd].push({ x: px + nx * k * (depth / 2 + 0.7), z: pz + nz * k * (depth / 2 + 0.7), high, taken: null });
      }
    }
  }
  // ---- room on the field: each thing claims a circle of ground, and nothing else goes down inside it ----
  // free: nothing of the field's there already (with a gap to walk through between), none of the trees left standing,
  // and the ground level enough for it
  free(x, z, rad, gap = 1.6) {
    if (this.used.some(u => Math.hypot(u.x - x, u.z - z) < u.rad + rad + gap)) return false;
    // (nothing set down in water: not its middle, and not its ends or sides either — a long wall laid half into a ford
    //  stood in the river like logs afloat)
    if (this.wet(x, z, 0.1)) return false;
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; if (this.wet(x + Math.cos(a) * rad, z + Math.sin(a) * rad, 0.1)) return false; }
    for (let i = 0; i < 9; i++) {
      const a = i / 8 * Math.PI * 2, k = i ? rad : 0, px = x + Math.cos(a) * k, pz = z + Math.sin(a) * k;
      if (this.w.col.solidAt(px, this.y(px, pz) + 0.8, pz, 0.8)) return false;
    }
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, h = this.y(x + Math.cos(a) * rad, z + Math.sin(a) * rad); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    return hi - lo < 0.7 + rad * 0.2;
  }
  claim(x, z, rad) { this.used.push({ x, z, rad }); }
  // where a field gun can stand: where it was meant to, if that's open ground; else the nearest open ground round about —
  // a town's houses come down before the guns are set out, and a gun was put inside one
  gunSpot(x, z) {
    const open = (cx, cz) => { for (let i = 0; i < 9; i++) { const a = i / 8 * Math.PI * 2, k = i ? 1.9 : 0, px = cx + Math.cos(a) * k, pz = cz + Math.sin(a) * k; if (this.w.col.solidAt(px, this.y(px, pz) + 0.7, pz, 0.6)) return false; } return true; };
    if (open(x, z)) return { x, z };
    for (let r = 2; r <= 30; r += 2) for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (open(px, pz)) return { x: px, z: pz }; }
    return { x, z };
  }
  // somewhere gen() offers that's free, claimed (or null, if nowhere was)
  find(gen, rad, tries = 40, gap) {
    for (let i = 0; i < tries; i++) { const p = gen(i); if (this.free(p.x, p.z, rad, gap)) { this.claim(p.x, p.z, rad); return p; } }
    return null;
  }
  // a point (lx along, lz across) of something set down at (x, z) turned ry
  at(x, z, ry, lx, lz) { const c = Math.cos(ry), s = Math.sin(ry); return { x: x + lx * c + lz * s, z: z - lx * s + lz * c }; }

  // a company's own battery, on a field of many sides: a short arc of gabions before where it stands, facing the middle
  // of the field, its guns behind the gaps — and the field kept clear where the company forms
  battery(c) {
    const C = this.C, fx = C.x - c.x, fz = C.z - c.z, fl = Math.hypot(fx, fz) || 1, f = { x: fx / fl, z: fz / fl }, rt = { x: f.z, z: -f.x };
    const P = (along, out) => ({ x: c.x + rt.x * along + f.x * out, z: c.z + rt.z * along + f.z * out });
    for (let k = -8; k <= 8; k += 4) { const q = P(k, 0); this.claim(q.x, q.z, 2.5); }
    const home = P(0, -3), ng = Math.min(2, c.guns | 0), gapAt = ng === 1 ? [0] : ng === 2 ? [-3.2, 3.2] : [];
    for (let k = -6; k <= 6.01; k += 1.6) {
      if (gapAt.some(g => Math.abs(k - g) < 1.0)) continue;
      const q = P(k, 4.5 - Math.abs(k) * 0.12); this.gabion(q.x, q.z, c.side, home); this.claim(q.x, q.z, 0.5);
    }
    for (const g of gapAt) {
      const q = P(g, 2.9); this.gun(c.side, q.x, q.z, 0, Math.atan2(-f.x, -f.z)); this.claim(q.x, q.z, 1.4);
      for (let k = 4; k <= 16; k += 4) { const o = P(g, 2.9 + k); this.claim(o.x, o.z, 1.2); }
    }
  }
  // a side's works: a battery of gabions in an arc with its guns behind, an earth bank on a flank, and obstacles out
  // before them — each set clear of the others, so there's a way through between them, and none of it in the line
  works(side) {
    const r = this.r, C = this.C, sx = side === 0 ? -1 : 1, lineX = C.x + sx * (this.dx - 4);
    // (where the line stands, and its guns: kept clear)
    for (let z = -12; z <= 12; z += 4) this.claim(C.x + sx * this.dx, C.z + z, 2.5);
    // the battery: gabions — wicker baskets as high as a man's chest, packed with earth — in a shallow arc, each solid
    // on its own, so the gaps the guns look out through are open
    const n = 9 + Math.floor(r() * 4), gaps = [Math.floor(n * 0.3), Math.floor(n * 0.7)];
    for (let i = 0; i < n; i++) {
      if (gaps.includes(i)) continue;
      const t = i / (n - 1) - 0.5, z = C.z + t * 18, x = lineX - sx * Math.cos(t * 1.4) * 1.5;
      this.gabion(x, z, side); this.claim(x, z, 0.5);
    }
    const ng0 = 1 + Math.floor(r() * 2.4), ng = this.gunsWant ? this.gunsWant[side] : ng0;
    // (the battery's gaps first; any more guns than it has gaps for out at its ends)
    for (let g = 0; g < Math.min(ng, gaps.length + 3); g++) {
      const t = g < gaps.length + 1 ? (g === 0 ? gaps[0] : g === 1 ? gaps[1] : Math.floor(n / 2)) / (n - 1) - 0.5 : (g === gaps.length + 1 ? -0.68 : 0.68), z = C.z + t * 18, x = lineX + sx * 1.6;
      this.gun(side, x, z, sx); this.claim(x, z, 1.4);
      // (the gun's line of fire out through its gap: nothing set down in it for a good way)
      for (let k = 4; k <= 16; k += 4) this.claim(x - sx * k, z, 1.2);
    }
    // an earth bank on one flank, swung back a little, as a shoulder to the battery
    const bs = r() < 0.5 ? -1 : 1, bl = 7 + r() * 4;
    const bp = this.find(() => ({ x: lineX - sx * (1 + r() * 3), z: C.z + bs * (13 + r() * 5) }), bl / 2);
    if (bp) this.bank(bp.x, bp.z, bl, Math.PI / 2 + bs * sx * (0.2 + r() * 0.3), side);
    // chevaux-de-frise out in front, staggered so their gaps don't line up; a palisade on the other flank
    for (let i = 0; i < 3; i++) {
      const p = this.find(() => ({ x: lineX - sx * (6.5 + r() * 4), z: C.z + (r() - 0.5) * 28 }), 1.8, 40, 1.0);
      if (p) this.cheval(p.x, p.z, Math.PI / 2 + (r() - 0.5) * 0.35, side);
    }
    const pl = 5 + r() * 4, pp = this.find(() => ({ x: lineX - sx * (3.5 + r() * 2.5), z: C.z - bs * (11 + r() * 5) }), pl / 2);
    if (pp) this.palisade(pp.x, pp.z, pl, Math.PI / 2 + (r() - 0.5) * 0.3, side);
    // the powder for the guns, back behind them under a tarpaulin
    const ap = this.find(() => ({ x: lineX + sx * (9 + r() * 3), z: C.z + (r() - 0.5) * 14 }), 1.2);
    if (ap) this.powder(ap.x, ap.z, r() * 3);
  }
  // an army's guns in the open: unlimbered out on the flanks of its line and a little ahead of it, where they can fire
  // across the front without the line in the way; the powder cart behind; nothing dug
  fieldGuns(side) {
    const r = this.r, C = this.C, sx = side === 0 ? -1 : 1, lineX = C.x + sx * this.dx;
    for (let z = -16; z <= 16; z += 4) this.claim(lineX, C.z + z, 2.5);
    // (as many as were bought, up to the muster's four: three on the flanks and the middle, a fourth further out)
    const ng = this.gunsWant ? this.gunsWant[side] : 1 + Math.floor(r() * 2.4), at = ng >= 4 ? [-1.5, -0.5, 0.5, 1.5].map(a => a * 0.95) : [-1, 1, 0];
    for (let g = 0; g < Math.min(ng, 4); g++) {
      const { x, z } = this.gunSpot(lineX - sx * (2 + r()), C.z + at[g] * (17 + r() * 3));
      this.gun(side, x, z, sx); this.claim(x, z, 1.4);
      for (let k = 4; k <= 16; k += 4) this.claim(x - sx * k, z, 1.2);
    }
    const ap = this.find(() => ({ x: lineX + sx * (12 + r() * 4), z: C.z + (r() - 0.5) * 20 }), 1.2);
    if (ap) this.powder(ap.x, ap.z, r() * 3);
  }
  // a walled town's guns: up on the walk behind the embrasures, looking out over the field (as many as were raised)
  wallGuns(side, S) {
    const sx = side === 0 ? -1 : 1, n = Math.min(S.guns.length, this.gunsWant ? this.gunsWant[side] : 2);
    for (let i = 0; i < n; i++) { const p = S.guns[i]; this.gun(side, p.x, p.z, sx); this.claim(p.x, p.z, 1.6); }
    for (let z = -12; z <= 12; z += 4) this.claim(S.anchor.x, S.anchor.z + z, 2.5);
  }
  // ---- works that shot can break: a gabion, a run of palisade, chevaux-de-frise. What each added to the field — its
  //  solid shape, its cover — kept with it, so when it goes all of that goes with it (an earth bank only soaks shot up) ----
  // the stretch of wall a side's guns are battering, if it's besieging: one length (or a run of palisade), the nearest
  //  to its guns, held to until it's down — a breach already open, and they fire on the men instead
  breachFor(side) {
    const def = this.siege ? this.siege.side : this.w.woods ?? null;
    if (def == null || side === def || !this.breaks || !this.breaks.length) return null;
    const B = (this.breachAim ||= {});
    if (B[side] && !B[side].down) return B[side];
    if (B[side] === false || this.breaks.some(b => b.down && !b.gate)) { B[side] = false; return null; }
    const mine = this.guns.filter(g => g.side === side && !g.dead); if (!mine.length) return null;
    const cx = mine.reduce((t, g) => t + g.x, 0) / mine.length, cz = mine.reduce((t, g) => t + g.z, 0) / mine.length;
    let best = null, bd = Infinity;
    for (const b of this.breaks) { if (b.down || b.gate || b.kind === "tower") continue; const d = Math.hypot(b.x - cx, b.z - cz); if (d < bd) { bd = d; best = b; } }
    return (B[side] = best || false) || null;
  }
  snap() { return { c: this.cols.length, p: this.pieces.length, s: this.spots.map(l => l.length) }; }
  mark(kind, obj, s0, x, z, ry, len, depth, high, hp) {
    if (this.inBetween || !obj) return;
    (this.hard ||= []).push({ kind, obj, x, z, ry, len, depth, high, hp, max: hp, key: `${kind}:${Math.round(x * 10)},${Math.round(z * 10)}`, cols: this.cols.slice(s0.c), pieces: this.pieces.slice(s0.p), spots: this.spots.map((l, i) => l.slice(s0.s[i])) });
  }
  // brought down because the host's game says so: that length of wall (by its place in the list, the same on both games
  //  — the town is built from the same seed), or that work (by where it stands)
  forceDown(i, dir = null) {
    const b = this.breaks[i]; if (!b || b.down) return;
    this.forcing = true;
    try { b.hp = 0; if (!b.half) { b.half = true; b.col.y1 -= 1.1; b.top -= 1.1; b.rub.visible = true; } b.down = true; b.col.disabled = true; for (const m of b.merl) this.topple(b, m, dir); b.merl = []; this.collapse(b, dir); this.onBreach && this.onBreach(b); }
    finally { this.forcing = false; }
  }
  forceWork(key) {
    const w = this.hard && this.hard.find(h => h.key === key); if (!w) return;
    this.forcing = true; try { w.hp = 0; this.hitWork(w, 1, null, new THREE.Vector3(w.x, this.y(w.x, w.z) + w.high * 0.6, w.z)); } finally { this.forcing = false; }
  }
  // the work a point in the air is in, if any (a little margin round it: the ball's own size)
  workAt(p) {
    for (const w of this.hard) {
      const dx = p.x - w.x, dz = p.z - w.z, c = Math.cos(w.ry), s = Math.sin(w.ry);
      const u = dx * c - dz * s, v = dx * s + dz * c;
      if (w.kind === "gabion" ? Math.hypot(dx, dz) < 0.62 : Math.abs(u) < w.len / 2 + 0.25 && Math.abs(v) < w.depth / 2 + 0.3)
        if (p.y < this.y(w.x, w.z) + w.high + 0.35) return w;
    }
    return null;
  }
  // struck: earth or splinters off it; and if that's the end of it, burst apart — the cover it gave gone
  hitWork(w, dmg, dir, at) {
    if (!this.hard.includes(w)) return false;
    w.hp -= dmg; if (w.hp <= 0 && this.follow && !this.forcing) w.hp = 0.5;
    const root = this.w.root, F = window.__foley, gy = this.y(w.x, w.z), up = new THREE.Vector3(0, 1, 0), earth = w.kind === "gabion";
    const fwd = dir && Math.hypot(dir.x, dir.z) > 0.01 ? new THREE.Vector3(dir.x, 0, dir.z).normalize() : new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5).normalize();
    if (w.hp > 0) {
      cloud(root, new THREE.Vector3(at.x, Math.max(at.y, gy + 0.5), at.z), fwd.clone().negate().add(up).normalize(), { n: 7, colour: earth ? 0x5a4a36 : 0x7a6448, life: 2.2, speed: 4, size: 0.9, opacity: 0.6 });
      if (earth) F && F.fall && F.fall("ballEarth", at, 0.8); else F && F.wallHit && F.wallHit(at, 0.6, true);
      // (it shows it: the basket sagged and leaning, the stakes knocked askew)
      if (!w.hurt) { w.hurt = true; w.obj.rotation.z += (Math.random() - 0.5) * 0.12; w.obj.rotation.x += (Math.random() - 0.5) * 0.1; if (earth) w.obj.scale.y *= 0.88; }
      return false;
    }
    // gone: out of the field, and everything it gave with it
    this.hard.splice(this.hard.indexOf(w), 1);
    w.obj.visible = false;
    for (const c of w.cols) { this.w.col.remove(c); const j = this.cols.indexOf(c); if (j >= 0) this.cols.splice(j, 1); }
    for (const p of w.pieces) { if (p.c) this.w.col.remove(p.c); const j = this.pieces.indexOf(p); if (j >= 0) this.pieces.splice(j, 1); }
    w.spots.forEach((l, i) => { for (const sp of l) { if (sp.taken && sp.taken.releaseCover) sp.taken.releaseCover(); else if (sp.taken && sp.taken.cover === sp) sp.taken.cover = null; sp.taken = null; sp.gone = true; const j = this.spots[i].indexOf(sp); if (j >= 0) this.spots[i].splice(j, 1); } });
    // (flung: clods and the basket's wicker, or the stakes in splinters — on the way the shot was going)
    const along = new THREE.Vector3(Math.cos(w.ry), 0, -Math.sin(w.ry)), span = earth ? 0.8 : w.len;
    const n = earth ? 26 : w.kind === "palisade" ? 22 : 16, wood = !earth;
    const deb = new THREE.InstancedMesh(wood ? SPLINTER : CHUNK, mat(0xffffff, { surface: wood ? "wood" : "ground" }), n); deb.castShadow = true; deb.frustumCulled = false; deb.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const col = new THREE.Color(), cA = new THREE.Color(earth ? 0x4c4030 : 0x6a4a2e), cB = new THREE.Color(earth ? 0x7a5c36 : 0xb89a6a);
    const bits = [];
    for (let i = 0; i < n; i++) {
      const a = (Math.random() - 0.5) * span, hy = Math.random(), sz = wood ? 0.35 + Math.random() * 0.9 : 0.08 + Math.random() * Math.random() * 0.28;
      const p = new THREE.Vector3(w.x + along.x * a, gy + 0.2 + hy * w.high, w.z + along.z * a);
      const v = fwd.clone().multiplyScalar(1 + Math.random() * 5).addScaledVector(along, (Math.random() - 0.5) * 3); v.y = 1.5 + Math.random() * 4.5;
      bits.push({ p, v, r: new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6), w: new THREE.Vector3((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12), s: sz, k: [0.8 + Math.random() * 0.5, 0.5 + Math.random() * 0.5, 0.8 + Math.random() * 0.5], d: Math.random() * 0.06, rest: false });
      deb.setColorAt(i, col.copy(Math.random() < 0.3 ? cB : cA).multiplyScalar(0.7 + Math.random() * 0.45));
      _o.position.copy(p); _o.scale.setScalar(0.0001); _o.updateMatrix(); deb.setMatrixAt(i, _o.matrix);
    }
    (this.fallRoot ||= (() => { const r = new THREE.Group(); root.add(r); return r; })()).add(deb);
    (this.collapses ||= []).push({ t: 0, deb, bits, sfx: [], small: true });
    cloud(root, new THREE.Vector3(w.x, gy + w.high * 0.6, w.z), fwd.clone().add(up).normalize(), { n: earth ? 16 : 10, colour: earth ? 0x5a4a36 : 0x7a6448, life: earth ? 4 : 3, speed: 5, size: earth ? 1.8 : 1.3, opacity: 0.7 });
    // (what's left lying: a spill of earth and the basket's wreck, or broken stakes in the grass)
    { const g = new THREE.Group();
      if (earth) for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(rockGeo(0.25 + Math.random() * 0.2), this.M.earth); c.position.set((Math.random() - 0.5) * 1.2 + fwd.x * 0.5, 0.06, (Math.random() - 0.5) * 1.2 + fwd.z * 0.5); c.scale.y = 0.4; g.add(c); }
      const k = earth ? 3 : w.kind === "palisade" ? 6 : 3;
      for (let i = 0; i < k; i++) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.5 + Math.random() * (earth ? 0.4 : 0.9), 6), earth ? this.M.wicker : this.M.post); st.position.set((Math.random() - 0.5) * span + fwd.x * Math.random(), 0.08, (Math.random() - 0.5) * 0.9 + fwd.z * Math.random()); st.rotation.set(Math.PI / 2 + (Math.random() - 0.5) * 0.5, Math.random() * 3, 0); g.add(st); }
      this.put(g, w.x, w.z, earth ? 0 : w.ry); }
    if (earth) { F && F.fall && F.fall("ballEarth", at, 1); F && F.fall && setTimeout(() => F.fall("logsDrop", at, 0.35), 120); }
    else { F && F.wallHit && F.wallHit(at, 0.9, true); F && F.fall && setTimeout(() => F.fall("timberFall", at, 0.55), 90); }
    const pl = G.player, d = pl && pl.pos ? Math.hypot(pl.pos.x - w.x, pl.pos.z - w.z) : 999; if (d < 30) shake(0.2 * (1 - d / 30) + 0.05);
    this.onWorkDown && this.onWorkDown(w);
    return true;
  }
  // which way is out from a length of wall: away from the town (a siege's wall line, a palisade's own outward side),
  //  or else back the way the shot came
  outOf(b, dir) {
    const W = this.siege && this.siege.wall;
    if (b.out) { const x = b.out.x - b.x, z = b.out.z - b.z, l = Math.hypot(x, z); if (l > 0.01) return new THREE.Vector3(x / l, 0, z / l); }
    if (W && W.ux) return new THREE.Vector3(-Math.sign(W.ux), 0, 0);
    if (dir && Math.hypot(dir.x, dir.z) > 0.01) return new THREE.Vector3(-dir.x, 0, -dir.z).normalize();
    const a = Math.random() * Math.PI * 2; return new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
  }
  // a merlon (or a coping stone) knocked off the top: over it goes, end over end, and lies where it lands
  topple(b, m, dir) {
    if (!m || !m.parent || m.userData.fell) return;
    const home = b.rub.parent || m.parent; m.userData.fell = true; home.attach(m); m.visible = true;
    const out = this.outOf(b, dir), v = out.clone().multiplyScalar(1.5 + Math.random() * 3.5); v.y = 1 + Math.random() * 2.5; v.x += (Math.random() - 0.5) * 1.5; v.z += (Math.random() - 0.5) * 1.5;
    const spin = new THREE.Vector3((Math.random() - 0.5) * 7, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 7);
    (this.falls ||= []).push({ m, v, spin, t: 0, rest: false, h: m.geometry.parameters ? (m.geometry.parameters.height || 0.8) / 2 : 0.4 });
  }
  // a whole length (a tower, the gate) brought down
  collapse(b, dir, { burnt = false } = {}) {
    const root = this.w.root, out = this.outOf(b, dir), S = stuffOf(b);
    const gy = this.y(b.x, b.z), top = Math.max(b.top, gy + 2), H = top - gy, tower = b.kind === "tower";
    // (along it: the long side of its footing)
    const along = b.hd >= b.hw ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0), span = Math.max(b.hd, b.hw) * 2 - 1;
    const F = { b, t: 0, out, H, gy, top, span, along, burnt, grpY: b.grp.position.y, grpX: b.grp.position.x, grpZ: b.grp.position.z, rubUp: !b.rub.visible, sfx: [] };
    if (F.rubUp) { b.rub.visible = true; b.rub.position.y = -H * 0.6; }
    // the stones (or timbers) flung out from the face as it goes: one drawn shape for them all
    const n = tower ? 70 : S.wood ? 34 : Math.round(30 + span * 2.5);
    // (each piece its own: the face's own colour, darker or lighter, and among them the grey of the mortar and the core —
    //  a breach is mostly what was inside the wall)
    const deb = new THREE.InstancedMesh(S.wood ? SPLINTER : CHUNK, mat(0xffffff, { surface: S.wood ? "wood" : "rock" }), n); deb.castShadow = true; deb.frustumCulled = false;
    { const face = S.m.color ? S.m.color.clone() : new THREE.Color(0x9a917f), core = new THREE.Color(S.wood ? 0x5a4630 : 0x8b8273), c = new THREE.Color();
      for (let i = 0; i < n; i++) { c.copy(Math.random() < (S.wood ? 0.3 : 0.45) ? core : face).multiplyScalar(0.55 + Math.random() * 0.4); deb.setColorAt(i, c); } }
    deb.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const bits = [];
    for (let i = 0; i < n; i++) {
      const a = (Math.random() - 0.5) * span, hy = Math.random(), sz = S.wood ? 0.6 + Math.random() * 1.6 : (tower ? 0.25 : 0.18) + Math.random() * Math.random() * (tower ? 0.75 : 0.55);
      const p = new THREE.Vector3(b.x + along.x * a + out.x * (b.hw * 0.3), gy + 0.4 + hy * H * 0.95, b.z + along.z * a + out.z * (b.hw * 0.3));
      // (the top goes furthest, thrown out as the face bursts; the foot just slumps out a little)
      const kick = 1 + hy * (tower ? 7 : 5) * (0.5 + Math.random());
      const v = out.clone().multiplyScalar(kick).addScaledVector(along, (Math.random() - 0.5) * 4); v.y = Math.random() * (2 + hy * 4);
      bits.push({ p, v, r: new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6), w: new THREE.Vector3((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9), s: sz, k: [0.7 + Math.random() * 0.6, 0.45 + Math.random() * 0.5, 0.7 + Math.random() * 0.6], d: (1 - hy) * 0.18 + Math.random() * 0.35 + (hy > 0.6 ? 0.15 : 0), rest: false });
      _o.position.copy(p); _o.scale.setScalar(0.0001); _o.updateMatrix(); deb.setMatrixAt(i, _o.matrix);
    }
    (this.fallRoot ||= (() => { const r = new THREE.Group(); root.add(r); return r; })()).add(deb);
    F.deb = deb; F.bits = bits;
    (this.collapses ||= []).push(F);
    // the dust: a burst off the top as it breaks, the column of it as it goes down
    const dust = burnt ? 0x3a332c : S.wood ? 0x7a6448 : 0xa39882, up = new THREE.Vector3(0, 1, 0);
    F.dust = dust;
    cloud(root, new THREE.Vector3(b.x, top - 0.5, b.z).addScaledVector(out, 0.8), out.clone().add(up).normalize(), { n: tower ? 34 : 24, colour: dust, life: 6, speed: 6, size: tower ? 3.4 : 2.6, opacity: 0.8 });
    // (heard: the crack of it giving, and then the long roar of it coming down, and the stones settling after)
    const Fo = window.__foley, at = new THREE.Vector3(b.x, top, b.z);
    if (S.wood && !b.gate) Fo && Fo.fall && Fo.fall("timberFall", at, 1); else Fo && Fo.wallFall && Fo.wallFall(at, 1, b.gate);
    F.sfx = [[0.45, () => Fo && Fo.fall && Fo.fall(S.wood ? "timberFall" : "rockBreak", at.clone().setY(gy + 1), 1)], [1.05, () => S.wood ? Fo && Fo.fall && Fo.fall("logsDrop", at.clone().setY(gy), 0.8) : Fo && Fo.wallFall && Fo.wallFall(at.clone().setY(gy), 0.7, false)], [1.9, () => Fo && Fo.fall && Fo.fall(S.wood ? "logsDrop" : "rockBreak", at.clone().setY(gy), 0.55)]];
    // (felt: the ground shaking under you, the nearer the more)
    const pl = G.player, d = pl && pl.pos ? Math.hypot(pl.pos.x - b.x, pl.pos.z - b.z) : 999;
    if (d < 160) shake(0.15 + 0.55 * Math.max(0, 1 - d / 160) * (tower ? 1.3 : 1));
    this.onCollapse && this.onCollapse({ x: b.x, z: b.z, gy, top, out, along, span, tower, gate: !!b.gate, wood: S.wood });
  }
  // (the flung pieces, each frame: out, down, a bounce, and lying there; after a while sunk into the ground)
  stepBits(F, dt, t) {
    let moving = 0;
    for (let i = 0; i < F.bits.length; i++) {
      const c = F.bits[i]; if (t < c.d) continue;
      if (!c.rest) {
        moving++;
        c.v.y -= 9.8 * dt; c.p.addScaledVector(c.v, dt); c.r.x += c.w.x * dt; c.r.y += c.w.y * dt; c.r.z += c.w.z * dt;
        const g = this.y(c.p.x, c.p.z) + c.s * 0.35;
        if (c.p.y <= g) { c.p.y = g; if (c.v.y < -2.5) { c.v.y *= -0.3; c.v.x *= 0.45; c.v.z *= 0.45; c.w.multiplyScalar(0.5); } else { c.rest = true; c.v.set(0, 0, 0); } }
      }
      // (they lie a while, then settle down into the ground — the heap that's left is the rubble's)
      const sink = t > 12 ? Math.min(1, (t - 12) / 3) : 0;
      _o.position.set(c.p.x, c.p.y - sink * c.s * 1.2, c.p.z); _o.rotation.copy(c.r);
      if (F.deb.geometry === SPLINTER) _o.scale.set(c.s * 0.5, c.s * 0.5, c.s); else _o.scale.set(c.s * c.k[0], c.s * c.k[1], c.s * c.k[2]);
      _o.updateMatrix(); F.deb.setMatrixAt(i, _o.matrix);
    }
    F.deb.instanceMatrix.needsUpdate = true;
  }
  // the falling, each frame: the length going down into its own foot, its rubble heaped up as it does, the pieces flying
  fallTick(dt) {
    for (const f of this.falls || []) {
      if (f.rest) continue;
      f.t += dt; const m = f.m; f.v.y -= 9.8 * dt; m.position.addScaledVector(f.v, dt);
      m.rotation.x += f.spin.x * dt; m.rotation.y += f.spin.y * dt; m.rotation.z += f.spin.z * dt;
      const g = this.y(m.position.x, m.position.z) + f.h * 0.6;
      if (m.position.y <= g) { m.position.y = g; if (f.v.y < -3) { f.v.y *= -0.25; f.v.x *= 0.5; f.v.z *= 0.5; f.spin.multiplyScalar(0.4); } else f.rest = true; }
      if (f.t > 6) f.rest = true;
    }
    if (!this.collapses || !this.collapses.length) return;
    const root = this.w.root;
    for (const F of this.collapses.slice()) {
      const t0 = F.t; F.t += dt; const t = F.t, b = F.b;
      if (F.small) { this.stepBits(F, dt, t); if (t > 15.2) { F.deb.parent && F.deb.parent.remove(F.deb); F.deb.dispose(); this.collapses.splice(this.collapses.indexOf(F), 1); } continue; }
      // (it shudders a moment, then drops — faster as it goes — sinking into the heap of itself, leaning out)
      const k = Math.max(0, t - 0.12), drop = Math.min(F.H * 1.05, 0.5 * 11 * k * k), jit = t < 0.5 ? (0.5 - t) * 0.12 : 0;
      // (a gate: its doors go over flat, inward, the way they were forced — pivoting on their foot — and lie there)
      if (b.gate) {
        const k = Math.max(0, t - 0.15), full = 1.5, th0 = Math.min(full, 0.5 * 7 * k * k), at = Math.sqrt(2 * full / 7) + 0.15;
        const th = th0 < full ? th0 : full - 0.08 * Math.abs(Math.sin((t - at) * 11)) * Math.exp(-(t - at) * 4);
        const axis = F.along, up = new THREE.Vector3(0, 1, 0), sg = new THREE.Vector3().crossVectors(axis, up).dot(F.out) > 0 ? -1 : 1;
        const q = new THREE.Quaternion().setFromAxisAngle(axis, sg * th), P0 = new THREE.Vector3(b.x, F.gy + 0.1, b.z);
        b.grp.quaternion.copy(q); b.grp.position.copy(P0).sub(P0.clone().applyQuaternion(q)).add(new THREE.Vector3(F.grpX, F.grpY, F.grpZ));
        if (!F.slam && th0 >= full) { F.slam = true; cloud(root, new THREE.Vector3(b.x, F.gy + 0.3, b.z).addScaledVector(F.out, -2.5), up, { n: 12, colour: 0x7a6448, life: 4, speed: 4, size: 1.8, opacity: 0.6 }); const Fo = window.__foley; Fo && Fo.fall && Fo.fall("timberFall", P0, 1); }
      }
      else if (b.grp.visible) {
        b.grp.position.set(F.grpX + F.out.x * drop * 0.18 + (Math.random() - 0.5) * jit, F.grpY - drop, F.grpZ + F.out.z * drop * 0.18 + (Math.random() - 0.5) * jit);
        if (drop >= F.H * 1.05) { b.grp.visible = false; b.grp.position.set(F.grpX, F.grpY, F.grpZ); }
      }
      if (F.rubUp) { const r = Math.min(1, Math.max(0, (t - 0.2) / 1.3)); b.rub.position.y = -F.H * 0.6 * (1 - (1 - (1 - r) * (1 - r))); }
      // (the dust thrown out along the ground as the mass lands: rolling out from the foot, and a pall hanging after)
      const at = s => new THREE.Vector3(b.x, F.gy + 0.8, b.z).addScaledVector(F.along, s * F.span * 0.5).addScaledVector(F.out, 1.2);
      if (t0 < 0.35 && t >= 0.35) for (let i = -2; i <= 2; i++) cloud(root, at(i / 2), F.out.clone().addScaledVector(F.along, i * 0.25).normalize(), { n: 9, colour: F.dust, life: 8, speed: 8, size: 3.2, opacity: 0.75 });
      if (t0 < 0.9 && t >= 0.9) for (let i = -2; i <= 2; i++) cloud(root, at(i / 2 + (Math.random() - 0.5) * 0.3), F.out.clone().addScaledVector(F.along, i * 0.45).normalize(), { n: 6, colour: F.dust, life: 9, speed: 5, size: 3.4, opacity: 0.55 });
      if (t0 < 1.7 && t >= 1.7) cloud(root, new THREE.Vector3(b.x, F.gy + 2.5, b.z).addScaledVector(F.out, 3), new THREE.Vector3(0, 1, 0), { n: 10, colour: F.dust, life: 14, speed: 1.2, size: 5, opacity: 0.32 });
      for (const [when, fn] of F.sfx) if (t0 < when && t >= when) fn();
      this.stepBits(F, dt, t);
      if (t > 15.2) { F.deb.parent && F.deb.parent.remove(F.deb); F.deb.dispose(); this.collapses.splice(this.collapses.indexOf(F), 1); if (b.grp.visible && !b.gate) b.grp.visible = false; b.rub.position.y = 0; }
    }
  }
  // ---- battering: a ball (or a bomb, or men at the gate) into the town's wall; a length of it, its tower, its gate,
  //  brought down a little at a time — the merlons first, then the whole of it into a slope of rubble, a breach ----
  // the walls as a siege left them: a year or more of the besiegers' guns before the assault — stretches of the parapet
  //  knocked down, the wall walk broken, and with enough of it whole lengths of wall in ruin: the breaches to storm
  //  (f: how much battering, 0 to 1 and more; the gate's left to the assault — the guns were laid on the walls)
  preBatter(f) {
    if (!(f > 0)) return 0;
    { let k = (Math.abs(Math.round((this.C.x * 7 + this.C.z * 13) * 10)) % 2147483646) + 1; this.rr = () => (k = k * 16807 % 2147483647) / 2147483647; }
    let down = 0;
    for (const b of this.breaks) {
      if (b.gate || b.down) continue;
      // (from the field's own seed, not chance: both games of a battle online open the same breaches)
      b.hp -= b.max * f * (b.kind === "tower" ? 0.5 : 1) * (0.35 + this.rr() * 1.1);
      if (b.hp < b.max * 0.75) for (const m of b.merl.splice(0, Math.ceil(b.merl.length * 0.6))) m.visible = false;
      if (!b.half && b.hp < b.max * 0.5) { b.half = true; b.col.y1 -= 1.1; b.top -= 1.1; for (const m of b.merl) m.visible = false; b.merl = []; b.rub.visible = true; }
      if (b.hp <= 0) { b.down = true; b.grp.visible = false; b.rub.visible = true; b.col.disabled = true; down++; }
    }
    return down;
  }
  // smoke off something burning: a few dark puffs, rising slow and spreading
  smoke(x, y, z, light = false) { cloud(this.w.root, new THREE.Vector3(x, y, z), new THREE.Vector3(0, 1, 0), light ? { n: 1, colour: 0x9a948a, life: 6, speed: 0.9, size: 1.3, opacity: 0.28 } : { n: 3, colour: 0x3a332c, life: 5, speed: 2.2, size: 2.4, opacity: 0.45 }); }
  batter(p, dmg, dir = null) {
    for (const b of this.breaks) {
      if (b.down || Math.abs(p.x - b.x) > b.hw || Math.abs(p.z - b.z) > b.hd || p.y > b.top + 1.5) continue;
      // (logs stood in the earth splinter under round shot as masonry doesn't: a palisade goes in half the balls)
      b.hp -= b.kind === "palisade" && dmg > 2 ? dmg * 1.9 : dmg;
      cloud(this.w.root, p.clone(), new THREE.Vector3(0, 1, 0), { n: 8, colour: b.gate ? 0x6a5236 : 0x9a917f, life: 2.6, speed: 3.5, size: 1.2, opacity: 0.65 });
      // (the merlons knocked off one by one as it's hit; the parapet low and broken once it's half gone)
      // (heard: the ball's crack on the stone, or the gate's oak splitting)
      if (dmg > 1 && b.hp > 0) { const F = window.__foley; F && F.wallHit && F.wallHit(p, 0.8, b.gate); }
      // (your own shot, from a gun you're laying yourself: how far that length has given)
      if (this.byHand && b.hp > 0 && this.onYourHit) this.onYourHit(b);
      // (a merlon knocked off: it goes over, tumbling down the face, and lies at the foot)
      if (b.merl.length && Math.random() < 0.6) this.topple(b, b.merl.splice(Math.floor(Math.random() * b.merl.length), 1)[0], dir);
      if (!b.half && b.hp < b.max * 0.5) { b.half = true; b.col.y1 -= 1.1; b.top -= 1.1; for (const m of b.merl) this.topple(b, m, dir); b.merl = []; b.rub.visible = true; }
      // (in a game with another player, the other's game — the host's — says when a wall's down: this one only follows)
      if (b.hp <= 0 && this.follow && !this.forcing) b.hp = 1;
      if (b.hp <= 0) {
        b.down = true; b.col.disabled = true;
        for (const m of b.merl) this.topple(b, m, dir); b.merl = [];
        this.collapse(b, dir);
        this.onBreach && this.onBreach(b);
        this.onDown && this.onDown(b);
      }
      return true;
    }
    return false;
  }
  // no friendly fire: a side's shot and its bombs harm only the other side's men (side: the side that fired it)
  foeTo(u, side) { return side == null || (u.al ?? u.team ?? 0) !== side; }
  // a gun struck: a ball's direct hit wrecks it — the carriage smashed, the barrel down in the dirt; no more firing
  hitGun(g) {
    if (g.dead) return; g.hp = (g.hp ?? 2) - 1;
    // (heard: the ball smashing into the carriage's oak — and, the second time, the gun going over)
    { const F = window.__foley, at = new THREE.Vector3(g.x, this.y(g.x, g.z), g.z); F && F.wallHit && F.wallHit(at, 0.8, true); if (g.hp <= 0 && F && F.fall) setTimeout(() => F.fall("timberFall", at, 0.6), 180); }
    if (g.hp > 0) return;
    g.dead = true; g.loaded = false; g.firing = false;
    const m = g.model; m.rotation.z = 0.35; m.position.y -= 0.25; if (m.userData.barrel) m.userData.barrel.rotation.x = -0.25;
    m.traverse(o => { if (o.isMesh && o.material && o.material.color) { o.material = o.material.clone(); o.material.color.multiplyScalar(0.45); } });
    cloud(this.w.root, new THREE.Vector3(g.x, this.y(g.x, g.z) + 0.8, g.z), new THREE.Vector3(0, 1, 0), { n: 16, colour: 0x5a4a38, life: 3, speed: 5, size: 1.4, opacity: 0.7 });
    this.onGunDown && this.onGunDown(g);
  }
  // a fort: a square redoubt of earth, its front a rampart as high as a man's chest with embrasures cut for the guns,
  // its flanks and rear an earth bank with a palisade along it; the gate in the rear, and a breach the last siege left
  // in one flank. The defenders stand behind the front, firing over it; the guns look out through the embrasures
  fort(side) {
    const r = this.r, C = this.C, sx = side === 0 ? -1 : 1, W = 12, D = 16;
    const fx = C.x + sx * (this.dx - 6), bx = fx + sx * D, mx = (fx + bx) / 2, inside = { x: mx, z: C.z };
    this.fortAt = { side, front: fx, back: bx, mx, z: C.z, W, D, sx, anchor: { x: fx + sx * 2.2, z: C.z } };
    // the front: rampart in three pieces, the two embrasures between them, a gun behind each
    const emb = [-4.5, 4.5], gapW = 1.6;
    const cuts = [-W, ...emb.flatMap(e => [e - gapW / 2, e + gapW / 2]), W];
    for (let i = 0; i < cuts.length; i += 2) { const z0 = C.z + cuts[i], z1 = C.z + cuts[i + 1]; this.rampart(fx, (z0 + z1) / 2, z1 - z0, Math.PI / 2, side, inside); }
    emb.forEach((e, i) => { this.gabion(fx - sx * 0.2, C.z + e - gapW / 2 - 0.45); this.gabion(fx - sx * 0.2, C.z + e + gapW / 2 + 0.45); if (!this.gunsWant || i < this.gunsWant[side]) this.gun(side, fx + sx * 1.3, C.z + e, sx); });
    // (a third and a fourth gun, if they were bought: in the front's corners, firing over the rampart)
    if (this.gunsWant) for (let i = 2; i < Math.min(4, this.gunsWant[side]); i++) this.gun(side, fx + sx * 1.6, C.z + (i === 2 ? -9.5 : 9.5), sx);
    // the flanks: bank and palisade, one with its breach
    const breach = r() < 0.5 ? -1 : 1;
    for (const zs of [-1, 1]) {
      const z = C.z + zs * W;
      if (zs === breach) { const L1 = D * 0.45, L2 = D * 0.35; this.flankWall(fx + sx * L1 / 2, z, L1, side, inside); this.flankWall(bx - sx * L2 / 2, z, L2, side, inside); this.rubble(fx + sx * (L1 + (D - L1 - L2) / 2), z); }
      else this.flankWall(mx, z, D, side, inside);
    }
    // the rear: bank and palisade either side of the gate, the gate's two leaves stood open
    const gw = 3.2;
    for (const zs of [-1, 1]) { const L = W - gw / 2; this.flankWall(bx, C.z + zs * (gw / 2 + L / 2), L, side, inside, Math.PI / 2); }
    for (const zs of [-1, 1]) {
      const leaf = new THREE.Group(); for (let i = 0; i < 6; i++) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.2, 0.1), this.M.log); st.position.set(i * 0.27 + 0.13, 1.1, 0); leaf.add(st); } const bar = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 0.06), this.M.wood); bar.position.set(0.8, 1.4, 0.07); leaf.add(bar);
      const lz = C.z + zs * gw / 2, lry = zs > 0 ? Math.PI / 2 + sx * 1.1 : -Math.PI / 2 - sx * 1.1; this.put(leaf, bx, lz, lry);
      const c = this.at(bx, lz, lry, 0.8, 0); this.cols.push(this.w.col.addOBox(c.x, c.z, 0.8, 0.07, lry, this.y(c.x, c.z) + 2.2));
    }
    // inside: a powder store of barrels, and the flag on its staff
    this.barrels(mx + sx * 3, C.z + (r() < 0.5 ? -7 : 7));
    this.fortStaff = this.put(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 6, 6), this.M.wood), mx, C.z, 0, 3);
    this.cols.push(this.w.col.addCircle(mx, C.z, 0.1, this.y(mx, C.z) + 6));
    // (the fort and the ground round it kept for it)
    this.claim(mx, C.z, Math.hypot(W, D / 2) + 1);
  }
  // the front rampart: earth piled up behind a revetment of logs, chest high to the men behind it
  rampart(x, z, len, ry, side, inward) {
    const sh = new THREE.Shape(); sh.moveTo(-1.6, 0); sh.lineTo(-0.5, 1.3); sh.lineTo(0.55, 1.32); sh.lineTo(0.85, 0.8); sh.lineTo(1.0, 0); sh.lineTo(-1.6, 0);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }); geo.translate(0, 0, -len / 2);
    const g = new THREE.Group(), m = new THREE.Mesh(geo, this.M.turf); m.rotation.y = Math.PI / 2;
    // (which face is outward: the long slope toward the enemy, the steep revetted face inside)
    const sx = side === 0 ? -1 : 1; m.scale.z = -sx; g.add(m);
    // (its steep inner face revetted: stakes driven every half-metre or so, willow wattle woven between them holding
    //  the earth, and a squared timber laid along their heads — not a row of bare posts standing like so many stumps)
    { const n = Math.max(2, Math.round(len / 0.55)), sp = len / n;
      for (let i = 0; i <= n; i++) { const lg = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 1.28, 6), this.M.post); lg.position.set(sx * 0.97, 0.62, -len / 2 + i * sp); lg.rotation.y = this.r() * 3; g.add(lg); }
      const wg = new THREE.PlaneGeometry(len, 1.12), uv = wg.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * len / 2.64, uv.getY(k) * 1.12 / 1.15);
      const wt = new THREE.Mesh(wg, wickerMat()); wt.rotation.y = Math.PI / 2; wt.position.set(sx * 0.93, 0.6, 0); g.add(wt);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, len + 0.2), this.M.wood); cap.position.set(sx * 0.95, 1.3, 0); g.add(cap); }
    const gg = new THREE.Group(); gg.add(g); g.rotation.y = -Math.PI / 2;
    this.put(gg, x, z, ry - Math.PI / 2, -0.05);
    this.solid(x, z, len, 2.4, ry, 1.3, side, inward);
  }
  // a flank of the fort: a low bank with a palisade standing on it
  flankWall(x, z, len, side, inward, ry = 0) {
    this.bank(x, z, len, ry, side, inward);
    const g = new THREE.Group(), n = Math.round(len / 0.18);
    { const back = new THREE.Mesh(new THREE.BoxGeometry(len, 1.15, 0.05), this.M.wood); back.position.set(0, 0.9 + 0.6, 0.1); g.add(back); }
    for (let i = 0; i < n; i++) { const h = 1.3 + this.r() * 0.3, st = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, h, 7), this.M.post); st.position.set(-len / 2 + (i + 0.5) * len / n, 0.9 + h / 2, 0); st.rotation.y = this.r() * 3; g.add(st); const tip = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.32, 5), this.M.hewn); tip.position.set(st.position.x, 0.9 + h + 0.16, 0); tip.rotation.y = this.r() * 3; g.add(tip); }
    this.put(g, x, z, ry);
    this.solid(x, z, len, 0.35, ry, 2.4, side, inward);
  }
  // a breach: the bank thrown down, its earth and broken stakes lying in the gap
  rubble(x, z) {
    const g = new THREE.Group();
    for (let i = 0; i < 9; i++) { const c = new THREE.Mesh(rockGeo(0.4 + this.r() * 0.35), this.M.earth); c.position.set((this.r() - 0.5) * 3, 0.1, (this.r() - 0.5) * 1.6); c.scale.y = 0.45; g.add(c); }
    for (let i = 0; i < 5; i++) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.4, 6), this.M.post); st.position.set((this.r() - 0.5) * 3, 0.25, (this.r() - 0.5) * 1.4); st.rotation.set(Math.PI / 2 + (this.r() - 0.5), this.r() * 3, 0); g.add(st); }
    this.put(g, x, z, this.r() * 3);
  }
  // (in a river or a pond: nothing's dug or set down there — a basket of earth stood in the water was a log's end afloat)
  wet(x, z, d = 0.35) { return !!(this.w.waterDepth && this.w.waterDepth(x, z) > d); }
  gabion(x, z, side = null, inward = null) {
    if (this.wet(x, z)) return;
    const g = new THREE.Group(), h = 1.15, R = 0.42;
    // (a basket woven of willow round its stakes, not a barrel in hoops: the weave in its texture, the stakes' ends
    //  standing up out of the earth at the top, its sides a little bellied with what is packed in it)
    const bg = new THREE.CylinderGeometry(R, R * 0.96, h, 18, 6, true), bp = bg.attributes.position;
    for (let i = 0; i < bp.count; i++) { const yy = bp.getY(i) / h + 0.5, k = 1 + Math.sin(yy * Math.PI) * 0.045; bp.setX(i, bp.getX(i) * k); bp.setZ(i, bp.getZ(i) * k); }
    bg.computeVertexNormals();
    const basket = new THREE.Mesh(bg, wickerMat()); basket.position.y = h / 2; g.add(basket);
    for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2, st = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.16, 4), this.M.stave); st.position.set(Math.cos(a) * R * 0.99, h + 0.05, Math.sin(a) * R * 0.99); g.add(st); }
    const top = new THREE.Mesh(new THREE.SphereGeometry(R * 0.98, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), this.M.earth); top.scale.y = 0.35; top.position.y = h - 0.02; g.add(top);
    const s0 = this.snap(), obj = this.put(g, x, z, this.r() * 6);
    // (solid round, as a basket is; a place to crouch behind it, for the side whose it is)
    this.cols.push(this.w.col.addCircle(x, z, 0.42, this.y(x, z) + 1.18));
    if (side != null) this.solid(x, z, 0.9, 0.9, inward ? Math.atan2(inward.x - x, inward.z - z) : Math.PI / 2, 1.15, side, inward, false);
    this.mark("gabion", obj, s0, x, z, 0, 0.9, 0.9, 1.18, 26);
  }
  bank(x, z, len, ry, side, inward = null) {
    // a long mound of earth, sloped both faces
    const sh = new THREE.Shape(); sh.moveTo(-1.3, 0); sh.lineTo(-0.35, 1.1); sh.lineTo(0.35, 1.15); sh.lineTo(1.3, 0); sh.lineTo(-1.3, 0);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }); geo.translate(0, 0, -len / 2);
    const m = new THREE.Mesh(geo, this.M.turf); const g = new THREE.Group(); m.rotation.y = Math.PI / 2; g.add(m);
    this.put(g, x, z, ry, -0.08);
    this.solid(x, z, len, 1.6, ry, 1.05, side, inward);
  }
  cheval(x, z, ry, side, inward = null) {
    // a log with sharpened stakes through it, crossed both ways: no one walks through that
    const g = new THREE.Group(), L = 3.2;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, L, 8).rotateZ(Math.PI / 2), this.M.log); beam.position.y = 0.6; g.add(beam);
    for (let i = 0; i < 7; i++) for (const a of [0.8, -0.8]) {
      const st = new THREE.Mesh(new THREE.ConeGeometry(0.045, 1.5, 6), this.M.stave); st.position.set(-L / 2 + 0.2 + i * (L - 0.4) / 6, 0.6, 0); st.rotation.x = a; g.add(st);
    }
    const s0 = this.snap(), obj = this.put(g, x, z, ry);
    this.solid(x, z, L, 1.0, ry, 1.0, side, inward);
    this.mark("cheval", obj, s0, x, z, ry, L, 1.0, 1.0, 20);
  }
  // stakes driven in shoulder to shoulder (overlapping, so no light shows between them), and planks nailed across the
  // back of them
  palisade(x, z, len, ry, side, inward = null) {
    const g = new THREE.Group(), n = Math.round(len / 0.18);
    const back = new THREE.Mesh(new THREE.BoxGeometry(len, 1.35, 0.05), this.M.wood); back.position.set(0, 0.7, 0.1); g.add(back);
    for (let i = 0; i < n; i++) {
      // (each a young trunk in its bark, its point hewn to a few pale axe facets — no hoops round it)
      const h = 1.5 + this.r() * 0.3, rr = 0.1 + this.r() * 0.025, st = new THREE.Mesh(new THREE.CylinderGeometry(rr, rr * 1.08, h, 7), this.M.post);
      st.position.set(-len / 2 + (i + 0.5) * len / n, h / 2, (this.r() - 0.5) * 0.04); st.rotation.y = this.r() * 3; g.add(st);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(rr, 0.32, 5), this.M.hewn); tip.position.set(st.position.x, h + 0.16, st.position.z); tip.rotation.y = this.r() * 3; g.add(tip);
    }
    const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, 0.06), this.M.wood); rail.position.set(0, 0.9, 0.12); g.add(rail);
    const s0 = this.snap(), obj = this.put(g, x, z, ry);
    this.solid(x, z, len, 0.3, ry, 1.9, side, inward);   // (to the stakes' points: nothing goes over the top of it below them)
    this.mark("palisade", obj, s0, x, z, ry, len, 0.3, 1.9, 30);
  }
  // ---- works thrown up before the battle (the deployment's), paid for from the company's purse ----
  // (kind: "gabions", a run of three; "cheval", chevaux-de-frise; "palisade"; "bank", an earth bank — each ry along its
  //  length, its cover on the side toward inward. Everything it adds to the field is kept, so it can be taken down again)
  static WORKS = {
    gabions: { name: "Gabions", sub: "three baskets of earth", cost: 30, len: 2.7, depth: 0.9, high: 1.18, rad: 1.6 },
    cheval: { name: "Chevaux-de-frise", sub: "stops horse and foot", cost: 30, len: 3.2, depth: 1.0, high: 1.0, rad: 1.8 },
    palisade: { name: "Palisade", sub: "stakes, head high", cost: 45, len: 4, depth: 0.3, high: 1.8, rad: 2.2 },
    bank: { name: "Earth bank", sub: "breast high, to fire over", cost: 50, len: 5, depth: 2.6, high: 1.1, rad: 2.8 },
  };
  build(kind, x, z, ry, side, inward) {
    const n0 = this.root.children.length, c0 = this.cols.length, p0 = this.pieces.length, s0 = this.spots.map(l => l.length);
    if (kind === "gabions") for (const o of [-0.9, 0, 0.9]) { const q = this.at(x, z, ry, o, 0); this.gabion(q.x, q.z, side, inward); }
    else if (kind === "cheval") this.cheval(x, z, ry, side, inward);
    else if (kind === "palisade") this.palisade(x, z, 4, ry, side, inward);
    else if (kind === "bank") this.bank(x, z, 5, ry, side, inward);
    const claim = { x, z, rad: Field.WORKS[kind].rad }; this.used.push(claim);
    return { meshes: this.root.children.slice(n0), cols: this.cols.slice(c0), pieces: this.pieces.slice(p0), spots: this.spots.map((l, i) => l.slice(s0[i])), claim };
  }
  unbuild(rec) {
    if (this.hard) this.hard = this.hard.filter(h => !rec.meshes.includes(h.obj));
    for (const m of rec.meshes) { this.root.remove(m); m.traverse(o => { if (o.geometry && !o.geometry._shared) o.geometry.dispose(); }); }
    for (const c of rec.cols) { this.w.col.remove(c); const j = this.cols.indexOf(c); if (j >= 0) this.cols.splice(j, 1); }
    for (const p of rec.pieces) { if (p.c) this.w.col.remove(p.c); const j = this.pieces.indexOf(p); if (j >= 0) this.pieces.splice(j, 1); }
    rec.spots.forEach((l, i) => { for (const s of l) { const j = this.spots[i].indexOf(s); if (j >= 0) this.spots[i].splice(j, 1); } });
    this.used = this.used.filter(u => u !== rec.claim);
  }
  // ---- between the lines: what the country left lying about ----
  // farms, field walls and hedges, a woodcutter's felling, rocks, a wagon broken down — set down by turns on
  // either half, so neither side has it all; walls and hedges mostly across the field, to get down behind
  between(n) {
    // (the very middle left open — the ground the two lines cross to meet; the cover on either side of it, and well out
    //  up and down the field)
    const r = this.r, C = this.C, ix = this.battle ? this.dx - 14 : this.dx - 7, iz = this.battle ? 44 : 22, mid = this.battle ? 9 : 3;
    const across = () => r() < 0.8 ? Math.PI / 2 + (r() - 0.5) * 0.7 : r() * Math.PI;
    // (in the woods of the New World: no farms, walls or wagons — the trees that were felled, and the rocks)
    const KINDS = this.w.woods != null ? [["felled", 3], ["rocks", 3]] : this.battle
      ? [["wall", 4], ["farm", 1], ["felled", 2], ["rocks", 3], ["wagon", 2], ["fence", 1], ["barrels", 2]]
      : [["wall", 3], ["felled", 2], ["rocks", 2], ["wagon", 1], ["fence", 1], ["barrels", 1]];
    const total = KINDS.reduce((s, k) => s + k[1], 0), had = {};
    const pick = () => { let v = r() * total; for (const [k, w] of KINDS) if ((v -= w) < 0) return k; return KINDS[0][0]; };
    for (let i = 0; i < n; i++) {
      let kind = pick();
      if (kind === "farm" && had.farm) kind = "wall";
      had[kind] = (had[kind] || 0) + 1;
      // (on the near half or the far one by turns; the very middle left open, mostly)
      const half = i % 2 ? 1 : -1, ry = across();
      const len = kind === "wall" ? 6 + r() * 7 : kind === "hedge" ? 8 + r() * 7 : kind === "fence" ? 9 + r() * 8 : 0;
      const rad = len ? len / 2 : { farm: 6.5, felled: 4.5, rocks: 2.6, wagon: 3, barrels: 1.2 }[kind];
      const p = this.find(() => ({ x: C.x + half * (mid + rad * 0.6 + r() * Math.max(1, ix - mid - rad)), z: C.z + (r() * 2 - 1) * (iz - rad * 0.5) }), rad);
      if (!p) continue;
      if (kind === "wall") {
        // (a long one, now and then, with a gap where a gate stood or the stones came down)
        if (len > 9 && r() < 0.6) { const g = 1.6 + r(), a = (len - g) * (0.3 + r() * 0.4), b = len - g - a; const A = this.at(p.x, p.z, ry, -len / 2 + a / 2, 0), B = this.at(p.x, p.z, ry, len / 2 - b / 2, 0); this.wall(A.x, A.z, a, ry); this.wall(B.x, B.z, b, ry); }
        else this.wall(p.x, p.z, len, ry);
      }
      else if (kind === "hedge") this.hedge(p.x, p.z, len, ry);
      else if (kind === "fence") this.fence(p.x, p.z, len, ry);
      else if (kind === "farm") this.farm(p.x, p.z, across());
      else if (kind === "felled") this.felled(p.x, p.z, r() * Math.PI);
      else if (kind === "rocks") this.rocks(p.x, p.z);
      else if (kind === "wagon") this.wagon(p.x, p.z, r() * Math.PI);
      else this.barrels(p.x, p.z);
    }
  }
  // a wall of stones laid dry, along its own x from x0 to x1 about (x, z) turned ry: two faces of flat stones in rough
  // courses, the wall drawn in as it rises; its heart of rubble behind them (dark: no daylight through the joints, as
  // in a real one); stones set on edge along its top. Each stone sits on the ground where it is, so the wall goes
  // over the land as it lies. (dressed: a house's — squarer stones, in truer courses; ragged(lx): how high it still
  // stands there, for one broken down.) False if the scanned rocks aren't to be had.
  stoneWall(g, x, z, ry, x0, x1, { H = 1.0, base = 0.74, top = 0.48, cope = true, dressed = false, ragged = null, fallen = 0 } = {}) {
    if (!rockKinds()) return false;
    const r = this.r, y0 = this.y(x, z), gr = (lx, lz) => { const p = this.at(x, z, ry, lx, lz); return this.y(p.x, p.z) - y0; };
    const half = y => (base + (top - base) * Math.min(1, Math.max(0, y / H))) / 2, stones = [];
    const copeH = cope ? 0.26 : 0, body = H - copeH;
    let y = -0.07, course = 0;
    while (y < body - 0.06) {
      const ch = Math.min(dressed ? 0.25 + r() * 0.06 : 0.16 + r() * 0.1, body - y + 0.02), ym = y + ch / 2;
      for (const side of [1, -1]) {
        let lx = x0 - (course % 2 ? 0.12 + r() * 0.15 : r() * 0.08);
        while (lx < x1 - 0.05) {
          let L = dressed ? 0.42 + r() * 0.24 : 0.3 + r() * 0.34; L = Math.min(L, x1 - lx + 0.06);
          const cx = lx + L / 2; lx += L;
          if (cx < x0 - 0.02) continue;
          if (ragged && ym + ch / 2 > ragged(cx) + 0.05) continue;
          // (each a little bigger than its place, so they meet and bed into one another as laid stones do — a scanned
          //  stone isn't a brick, and sized to its place exactly the joints between them gaped)
          const d = 0.26 + r() * 0.12, hw = half(ym), cz = side * (hw - d / 2 + 0.03 + r() * 0.02);
          stones.push({ x: cx, y: gr(cx, cz) + ym, z: cz, L: L * (1.1 + r() * 0.08), h: ch * (1.12 + r() * 0.1), d,
            rx: (r() - 0.5) * 0.08, ry: (r() - 0.5) * (dressed ? 0.05 : 0.12), rz: (r() - 0.5) * (dressed ? 0.04 : 0.1) });
        }
      }
      y += ch; course++;
    }
    // (the cope: flat stones stood on edge across the top, close together, leaning a little this way and that)
    if (cope) for (let lx = x0 + 0.08; lx < x1 - 0.05;) {
      const t = 0.15 + r() * 0.08, hh = 0.17 + r() * 0.07, cx = lx + t / 2; lx += t + 0.005;
      if (ragged && y > ragged(cx)) continue;
      stones.push({ x: cx, y: gr(cx, 0) + y + hh / 2 - 0.05, z: (r() - 0.5) * 0.04, L: t * 1.15, h: hh, d: top * (1.0 + r() * 0.2), k: 0, rz: (r() - 0.5) * 0.18, ry: (r() - 0.5) * 0.12 });
    }
    // (a few come down from the top over the years, lying at its foot half in the grass)
    for (let i = 0; i < fallen; i++) { const lx = x0 + r() * (x1 - x0), lz = (r() < 0.5 ? -1 : 1) * (base / 2 + 0.15 + r() * 0.5), h = 0.13 + r() * 0.08;
      stones.push({ x: lx, y: gr(lx, lz) + h * 0.3, z: lz, L: 0.3 + r() * 0.25, h, d: 0.24 + r() * 0.12, ry: r() * 3, rx: (r() - 0.5) * 0.3, rz: (r() - 0.5) * 0.3 }); }
    for (const m of laid(stones, r)) { m.userData.dressed = dressed; g.add(m); }
    // the heart: rubble packed between the faces, seen only in the joints — dark, earth and small stone
    { const n = Math.max(1, Math.ceil((x1 - x0) / 0.8)), core = new THREE.BoxGeometry(x1 - x0 - 0.1, 1, 1, n, 1, 1), p = core.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const lx = p.getX(i) + (x0 + x1) / 2, up = p.getY(i) > 0, hy = up ? Math.min(y - 0.04, ragged ? ragged(lx) - 0.06 : 9) : -0.1;
        p.setXYZ(i, lx, gr(lx, 0) + hy, p.getZ(i) * (half(Math.max(0, hy)) * 2 - 0.2));
      }
      core.computeVertexNormals();
      g.add(new THREE.Mesh(core, this.M.heart || (this.M.heart = mat(0x4a443a, { surface: "rock" })))); }
    return true;
  }
  wall(x, z, len, ry) {
    // a field wall of rough stones, dry-laid, waist high, a few fallen from its top and lying at its foot
    const g = new THREE.Group(), r = this.r;
    if (this.stoneWall(g, x, z, ry, -len / 2, len / 2, { H: 1.0 + r() * 0.15, fallen: Math.round(len / 2.5) })) { this.put(g, x, z, ry); this.solid(x, z, len, 0.75, ry, 0.95, null); return; }
    for (let i = 0; i < len / 0.4; i++) for (let row = 0; row < 3; row++) {
      if (row === 2 && r() < 0.3) continue;
      const st = new THREE.Mesh(rockGeo(0.22 + r() * 0.08), this.M.stone);
      st.position.set(-len / 2 + 0.2 + i * 0.4 + (row % 2) * 0.2 - 0.1, 0.2 + row * 0.3, (r() - 0.5) * 0.15); st.scale.set(1.1, 0.75, 0.9); st.rotation.set(r() * 3, r() * 3, r() * 3); g.add(st);
    }
    for (let i = 0; i < len / 2; i++) { const st = new THREE.Mesh(rockGeo(0.18 + r() * 0.08), this.M.stone); st.position.set((r() - 0.5) * len, 0.08, (r() < 0.5 ? -1 : 1) * (0.45 + r() * 0.4)); st.scale.y = 0.6; g.add(st); }
    this.put(g, x, z, ry);
    this.solid(x, z, len, 0.6, ry, 0.95, null);
  }
  // a hedge: hawthorn and blackthorn grown thick along a field's edge, higher than a man's head, its stems at the foot
  hedge(x, z, len, ry) {
    const g = new THREE.Group(), r = this.r;
    for (let i = 0; i < len / 0.6; i++) for (let k = 0; k < 3; k++) {
      const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5 + r() * 0.3, 1), r() < 0.5 ? this.M.leaf : this.M.leaf2);
      b.position.set(-len / 2 + 0.3 + i * 0.6 + (r() - 0.5) * 0.3, 0.55 + k * 0.55 + r() * 0.2, (r() - 0.5) * 0.45); b.scale.set(1.1, 0.85 + r() * 0.3, 0.9); b.rotation.set(r() * 3, r() * 3, 0); g.add(b);
    }
    for (let i = 0; i < len / 0.9; i++) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.7, 5), this.M.log); st.position.set(-len / 2 + 0.4 + i * 0.9, 0.3, (r() - 0.5) * 0.3); st.rotation.z = (r() - 0.5) * 0.5; g.add(st); }
    this.put(g, x, z, ry);
    this.solid(x, z, len, 1.2, ry, 1.9, null);
  }
  // a snake fence of split rails: lengths laid zig-zag, end on end, five high, no posts — it stops a man, not a ball
  fence(x, z, len, ry) {
    const g = new THREE.Group(), r = this.r, L = 3.2, n = Math.max(2, Math.round(len / (L * 0.9))), step = len / n;
    for (let i = 0; i < n; i++) {
      const a = (i % 2 ? 1 : -1) * 0.32, cx = -len / 2 + (i + 0.5) * step;
      for (let k = 0; k < 5; k++) { const rail = new THREE.Mesh(new THREE.BoxGeometry(L, 0.09, 0.12), this.M.rail); rail.position.set(cx, 0.1 + k * 0.2, 0); rail.rotation.set((r() - 0.5) * 0.1, a, (r() - 0.5) * 0.04); g.add(rail); }
    }
    this.put(g, x, z, ry);
    const c = this.w.col.addOBox(x, z, len / 2, 0.5, ry, this.y(x, z) + 0.95); c.noSight = true; this.cols.push(c);
  }
  // a farm burnt out and abandoned: the stone walls of the house standing roofless to different heights, a door gone
  // from its front and a window from a side, the chimney stack still up at one end, its roof-beams lying charred across
  // the floor; a log pile and barrels by it
  farm(x, z, ry) {
    const r = this.r, W = 6.5, D = 4.6, T = 0.5;
    // (each wall: along from a to b, in the house's own frame; its height, ragged; a gap in it)
    const walls = [
      { a: [-W / 2, -D / 2], b: [W / 2, -D / 2], h: 1.9, gap: null },
      { a: [-W / 2, D / 2], b: [W / 2, D / 2], h: 1.5, gap: [0.4, 1.1] },
      { a: [-W / 2, -D / 2], b: [-W / 2, D / 2], h: 2.2, gap: null },
      { a: [W / 2, -D / 2], b: [W / 2, D / 2], h: 1.2, gap: [-0.2, 1.0, 0.7] },
    ];
    for (const wl of walls) {
      const dx = wl.b[0] - wl.a[0], dz = wl.b[1] - wl.a[1], L = Math.hypot(dx, dz), wry = ry + Math.atan2(-dz, dx);
      // (the gap: [where along, how wide, and how high the sill below it — 0 for a door])
      const parts = wl.gap ? [[-L / 2, wl.gap[0] - wl.gap[1] / 2], [wl.gap[0] + wl.gap[1] / 2, L / 2]] : [[-L / 2, L / 2]];
      const mid = this.at(x, z, ry, (wl.a[0] + wl.b[0]) / 2, (wl.a[1] + wl.b[1]) / 2);
      const g = new THREE.Group();
      for (const [p0, p1] of parts) {
        const len = p1 - p0; if (len < 0.3) continue;
        const cols = Math.max(1, Math.round(len / 0.5)), cw = len / cols;
        let hmax = 0;
        // (laid of the scanned stones, as the field walls are, its top broken off where the fire and the years left it)
        const tops = Array.from({ length: cols }, (_, i) => wl.h * (0.55 + 0.45 * r()) + (i === 0 || i === cols - 1 ? -0.2 : 0));
        if (this.stoneWall(g, mid.x, mid.z, wry, p0, p1, { H: wl.h, base: T + 0.06, top: T - 0.04, cope: false, dressed: true, ragged: lx => tops[Math.max(0, Math.min(cols - 1, Math.floor((lx - p0) / cw)))] })) {
          const pm = (p0 + p1) / 2, pc = this.at(mid.x, mid.z, wry, pm, 0);
          this.solid(pc.x, pc.z, len, T + 0.1, wry, Math.min(Math.max(...tops), 1.9), null);
          continue;
        }
        for (let i = 0; i < cols; i++) {
          // (ragged at the top: lower toward the open end of a broken wall)
          const hh = wl.h * (0.55 + 0.45 * r()) + (i === 0 || i === cols - 1 ? -0.2 : 0), rows = Math.max(1, Math.round(hh / 0.3));
          hmax = Math.max(hmax, rows * 0.3);
          for (let k = 0; k < rows; k++) { const st = new THREE.Mesh(new THREE.BoxGeometry(cw * (0.9 + r() * 0.12), 0.27 + r() * 0.04, T * (0.9 + r() * 0.15)), this.M.stone); st.position.set(p0 + (i + 0.5) * cw + (k % 2 ? 0.08 : -0.08), 0.15 + k * 0.3, (r() - 0.5) * 0.05); st.rotation.y = (r() - 0.5) * 0.06; g.add(st); }
        }
        const pm = (p0 + p1) / 2, pc = this.at(mid.x, mid.z, wry, pm, 0);
        this.solid(pc.x, pc.z, len, T + 0.1, wry, Math.min(hmax, 1.9), null);
      }
      // (under a window: the sill and the wall below it)
      if (wl.gap && wl.gap[2] && this.stoneWall(g, mid.x, mid.z, wry, wl.gap[0] - wl.gap[1] / 2, wl.gap[0] + wl.gap[1] / 2, { H: wl.gap[2], base: T + 0.06, top: T, cope: false, dressed: true })) { const pc = this.at(mid.x, mid.z, wry, wl.gap[0], 0); this.solid(pc.x, pc.z, wl.gap[1], T + 0.1, wry, wl.gap[2], false); }
      else if (wl.gap && wl.gap[2]) { const rows = Math.round(wl.gap[2] / 0.3); for (let k = 0; k < rows; k++) { const st = new THREE.Mesh(new THREE.BoxGeometry(wl.gap[1], 0.28, T), this.M.stone); st.position.set(wl.gap[0], 0.15 + k * 0.3, 0); g.add(st); } const pc = this.at(mid.x, mid.z, wry, wl.gap[0], 0); this.solid(pc.x, pc.z, wl.gap[1], T + 0.1, wry, wl.gap[2], false); }
      this.put(g, mid.x, mid.z, wry);
    }
    // the chimney stack, at the west end, up above the rest: laid in courses like the walls, stepped in near the top, the
    //  last of it blackened by the fire
    { const c = this.at(x, z, ry, -W / 2 + 0.6, 0), g = new THREE.Group();
      // (of the same stones as the walls, faced all round; the soot-black cap on it)
      const g2 = new THREE.Group(); g2.rotation.y = Math.PI / 2; g.add(g2);
      // (its other two faces laid as a wall turned a quarter, in a frame turned with them)
      if (this.stoneWall(g, c.x, c.z, ry, -0.5, 0.5, { H: 3.56, base: 0.92, top: 0.8, cope: false, dressed: true }) && this.stoneWall(g2, c.x, c.z, ry + Math.PI / 2, -0.42, 0.42, { H: 3.56, base: 1.04, top: 0.94, cope: false, dressed: true })) {
        const cap = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 1.0), this.M.soot); cap.position.y = 3.62; g.add(cap);
        this.put(g, c.x, c.z, ry); const cc = this.w.col.addOBox(c.x, c.z, 0.5, 0.45, ry, this.y(c.x, c.z) + 3.6); this.cols.push(cc);
      } else { for (let k = 0; k < 12; k++) { const tw = k > 7 ? 0.82 : 1.0, st = new THREE.Mesh(new THREE.BoxGeometry(tw * (0.97 + r() * 0.06), 0.29, (tw - 0.1) * (0.97 + r() * 0.06)), k > 9 ? this.M.soot : this.M.stone); st.position.set((r() - 0.5) * 0.03, 0.15 + k * 0.3, (r() - 0.5) * 0.03); st.rotation.y = (r() - 0.5) * 0.04; g.add(st); } const cap = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 1.0), this.M.soot); cap.position.y = 3.62; g.add(cap); this.put(g, c.x, c.z, ry); const cc = this.w.col.addOBox(c.x, c.z, 0.5, 0.45, ry, this.y(c.x, c.z) + 3.6); this.cols.push(cc); } }
    // the roof-beams, fallen in and burnt black, one end up on the wall
    for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(D + 0.4, 0.2, 0.2), this.M.soot), c = this.at(x, z, ry, -1.6 + i * 1.6 + (r() - 0.5) * 0.6, 0), g = new THREE.Group(); b.rotation.set(0, Math.PI / 2 + (r() - 0.5) * 0.4, (r() - 0.5) * 0.5); b.position.y = 0.25 + r() * 0.3; g.add(b); this.put(g, c.x, c.z, ry); }
    // ash and char over the floor
    { const g = new THREE.Group(), f = new THREE.Mesh(new THREE.BoxGeometry(W - 0.8, 0.04, D - 0.8), this.M.ash); f.position.y = 0.02; g.add(f); this.put(g, x, z, ry); }
    // the log pile against the back wall, and barrels by the door
    { const c = this.at(x, z, ry, 0.5, -D / 2 - 0.9), lp = P.logPile(0, 0, 10, 0); lp.position.set(c.x, this.y(c.x, c.z), c.z); lp.rotation.y = ry + Math.PI / 2; this.root.add(lp); this.solid(c.x, c.z, 2.3, 1.4, ry, 0.9, null); }
    { const c = this.at(x, z, ry, -1.4, D / 2 + 1.3); this.barrels(c.x, c.z); }
  }
  // where a woodcutter was at work: two trunks lying limbed where they came down, and his
  // stack of cut logs
  felled(x, z, ry) {
    const r = this.r;
    for (let i = 0; i < 2; i++) {
      const L = 6 + r() * 3, R = 0.28 + r() * 0.1, c = this.at(x, z, ry, (r() - 0.5) * 1.5, (i ? 1 : -1) * (1.3 + r() * 0.8)), a = ry + (r() - 0.5) * 0.5;
      const m = makeLogs([{ x: 0, y: R, z: 0, len: L, r: R, dir: "x" }], (x * 7 + z * 3 + i) | 0); m.position.set(c.x, this.y(c.x, c.z), c.z); m.rotation.y = a; this.root.add(m);
      this.solid(c.x, c.z, L, R * 2 + 0.1, a, R * 2 + 0.05, null);
    }
    { const c = this.at(x, z, ry, 2.4, 0), lp = P.logPile(0, 0, 13, 0); lp.position.set(c.x, this.y(c.x, c.z), c.z); lp.rotation.y = ry; this.root.add(lp); this.solid(c.x, c.z, 1.5, 2.3, ry, 1.05, null); }
  }
  // boulders, lying where the ice left them: a big one to get behind, and smaller round it
  rocks(x, z) {
    const r = this.r, n = 3 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      const R = i ? 0.35 + r() * 0.35 : 0.9 + r() * 0.35, a = r() * Math.PI * 2, d = i ? 1.2 + r() * 1.2 : 0, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      const g = new THREE.Group();
      // (a scanned boulder, if it's to be had: half sunk, turned any way, the bigger one flat and broad)
      const K = rockKinds(); if (K) {
        const hy = 0.7 + r() * 0.2, k = i ? (r() < 0.5 ? 1 : 0) : 0;
        for (const m of laid([{ x: 0, y: R * hy * 0.45, z: 0, L: R * 2.2, h: R * hy * 1.4, d: R * 1.9, k, big: true, ry: r() * 6.28, rx: (r() - 0.5) * 0.3, rz: (r() - 0.5) * 0.3, t: STONE_TINTS[Math.floor(r() * 4)] }], r)) g.add(m);
        this.put(g, px, pz, 0);
        const top = R * hy * 1.5;
        if (i === 0) this.solid(px, pz, R * 1.7, R * 1.6, r() * 3, top, null);
        else this.cols.push(this.w.col.addCircle(px, pz, R * 0.95, this.y(px, pz) + top));
        continue;
      }
      const m = new THREE.Mesh(rockGeo(R), this.M.boulder);
      // (lumpy: its points pushed in and out a little)
      const p = m.geometry.attributes.position; for (let k = 0; k < p.count; k++) { const f = 0.85 + ((Math.sin(p.getX(k) * 7.1 + p.getY(k) * 3.3 + p.getZ(k) * 5.7 + i) + 1) / 2) * 0.3; p.setXYZ(k, p.getX(k) * f, p.getY(k) * f, p.getZ(k) * f); } m.geometry.computeVertexNormals();
      const hy = 0.7 + r() * 0.2; m.scale.set(1.1, hy, 0.95); m.position.y = R * hy * 0.55; m.rotation.y = r() * 3; g.add(m);
      this.put(g, px, pz, 0);
      const top = R * hy * 1.5;
      if (i === 0) this.solid(px, pz, R * 1.7, R * 1.6, r() * 3, top, null);
      else this.cols.push(this.w.col.addCircle(px, pz, R * 0.95, this.y(px, pz) + top));
    }
  }
  // a wagon broken down and left: the farm cart over on its side, its load spilled — barrels rolled off, sacks split
  wagon(x, z, ry) {
    this.cart(x, z, ry);
    const r = this.r;
    for (let i = 0; i < 2 + Math.floor(r() * 2); i++) {
      const c = this.at(x, z, ry, (r() - 0.5) * 2.6, 1.0 + r() * 1.2), g = new THREE.Group();
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.9, 12), this.M.stave); b.rotation.z = Math.PI / 2; b.position.y = 0.32; g.add(b);
      for (const h of [-0.3, 0.3]) { const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.015, 4, 14), this.M.iron); hoop.rotation.y = Math.PI / 2; hoop.position.set(h, 0.32, 0); g.add(hoop); }
      const a = r() * 3; this.put(g, c.x, c.z, a);
      this.cols.push(this.w.col.addOBox(c.x, c.z, 0.45, 0.33, a, this.y(c.x, c.z) + 0.64));
    }
    for (let i = 0; i < 3; i++) { const c = this.at(x, z, ry, (r() - 0.5) * 3, -0.9 - r() * 0.8), sk = makeSack(); sk.scale.setScalar(2.2); sk.rotation.set(Math.PI / 2 * (r() < 0.6 ? 1 : 0), r() * 3, 0); this.put(sk, c.x, c.z, r() * 3, 0.1); }
  }
  // by night: a watch-fire behind each side's line, and a lantern on a pole by every gun — the only light on the field
  // but the moon's and the muzzles'
  nightFires() {
    const C = this.C; this.flames = [];
    if (this.camps) for (const c of this.camps) { const d = Math.hypot(c.x - C.x, c.z - C.z) || 1, p = this.find(() => ({ x: c.x + (c.x - C.x) / d * (7 + this.r() * 3) + (this.r() - 0.5) * 6, z: c.z + (c.z - C.z) / d * (7 + this.r() * 3) + (this.r() - 0.5) * 6 }), 1.4, 40, 1.0); if (p) this.watchFire(p.x, p.z); }
    for (const side of this.camps ? [] : [0, 1]) {
      const sx = side === 0 ? -1 : 1, F = this.fortAt && this.fortAt.side === side ? this.fortAt : null;
      const p = F ? { x: F.mx + sx * 2, z: C.z + 5 } : this.find(() => ({ x: C.x + sx * (this.dx + 7 + this.r() * 4), z: C.z + (this.r() - 0.5) * 16 }), 1.4, 40, 1.0) || { x: C.x + sx * (this.dx + 9), z: C.z };
      this.watchFire(p.x, p.z);
    }
    for (const g of this.guns) { const c = this.at(g.x, g.z, g.ry, -1.7, 1.2); this.lantern(c.x, c.z); }
  }
  watchFire(x, z) {
    const g = new THREE.Group(), r = this.r;
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2, st = new THREE.Mesh(rockGeo(0.16 + r() * 0.06), this.M.stone); st.position.set(Math.cos(a) * 0.62, 0.08, Math.sin(a) * 0.62); st.scale.y = 0.7; g.add(st); }
    for (let i = 0; i < 5; i++) { const lg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.9, 6), this.M.soot); lg.position.y = 0.2; lg.rotation.set(0.9, i / 5 * Math.PI * 2, 0); lg.position.x = Math.cos(i / 5 * Math.PI * 2) * 0.15; g.add(lg); }
    this.put(g, x, z, r() * 3);
    const fl = makeFlame(2.4, new THREE.PointLight(0xff9a48, 14, 30, 1.5)); fl.position.set(x, this.y(x, z) + 0.15, z); this.root.add(fl); this.flames.push(fl);
    this.cols.push(this.w.col.addCircle(x, z, 0.75, this.y(x, z) + 0.6));
  }
  lantern(x, z) {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 2.0, 6), this.M.wood); pole.position.y = 1.0; g.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.4), this.M.wood); arm.position.set(0, 1.95, 0.18); g.add(arm);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.26, 0.18), this.M.iron); box.position.set(0, 1.72, 0.36); g.add(box);
    this.put(g, x, z, 0);
    const fl = makeFlame(0.5, new THREE.PointLight(0xffb060, 5, 13, 1.6)); fl.position.set(x, this.y(x, z) + 1.64, z + 0.36); this.root.add(fl); this.flames.push(fl);
    this.cols.push(this.w.col.addCircle(x, z, 0.08, this.y(x, z) + 2));
  }
  // a side's colours: its flag on a tall staff behind its line (or over its fort), the cloth worked in the wind
  // a staff of colours, its cloth hung out in the wind: planted (colours below) or carried by an ensign (carried)
  staff(key, design, h = 7) {
    const g = new THREE.Group(), cw = h > 5 ? 1.9 : 1.5, ch = h > 5 ? 1.3 : 1.05;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, h, 7), this.M.wood); pole.position.y = h / 2; g.add(pole);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.28, 6), mat(0xb8963e, { metalness: 0.6, roughness: 0.4 })); tip.position.y = h + 0.14; g.add(tip);
    // (a painted flag: drawn when its picture has loaded, and the cloth's texture told so)
    let tex = null; const cv = document.createElement("canvas"); cv.width = design && design.img ? 288 : 192; cv.height = design && design.img ? 192 : 128; drawColours(cv.getContext("2d"), key, design, () => { if (tex) tex.needsUpdate = true; });
    tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const sim = new FlagCloth({ w: cw, h: ch, metres: cw, material: new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.82 }), seed: this.r() * 100 });
    const cloth = sim.mesh; cloth.position.set(0.04, h - 0.75, 0); cloth.castShadow = true; g.add(cloth);
    sim.settle(3, flagWind(G.windV)); (this.flags ||= []).push(sim);
    return { g, sim };
  }
  // the colours carried by a regiment's ensign: on his shoulder, in his hands, where he goes (see pvp.js Arena.ensigns)
  carried(key, design) { const { g, sim } = this.staff(key, design, 4.4); return { g, sim }; }
  colours(side, key, at = null, design = null) {
    const sx = at ? (at.x < this.C.x ? -1 : 1) : side === 0 ? -1 : 1, F = !at && this.fortAt && this.fortAt.side === side ? this.fortAt : null;
    let x = at ? at.x : F ? F.mx : this.C.x + sx * (this.dx + 6), z = at ? at.z : F ? this.C.z : this.C.z + 2.5;
    if (F && this.fortStaff) { this.root.remove(this.fortStaff); this.fortStaff = null; }
    else { const p = this.find(i => ({ x: x + sx * (i % 5) * 0.8, z: z + (i % 3) * 1.5 }), 0.6, 15, 0.4); if (p) { x = p.x; z = p.z; } this.cols.push(this.w.col.addCircle(x, z, 0.1, this.y(x, z) + 7)); }
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 7, 7), this.M.wood); pole.position.y = 3.5; g.add(pole);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.28, 6), mat(0xb8963e, { metalness: 0.6, roughness: 0.4 })); tip.position.y = 7.14; g.add(tip);
    // (painted by its side, if they were: as the carried colours are — see staff)
    let tex = null; const cv = document.createElement("canvas"); cv.width = design && design.img ? 288 : 192; cv.height = design && design.img ? 192 : 128; drawColours(cv.getContext("2d"), key, design, () => { if (tex) tex.needsUpdate = true; });
    tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    // (the cloth itself in the wind: see flagcloth.js — hung out a few seconds before the field is seen)
    const sim = new FlagCloth({ w: 1.9, h: 1.3, metres: 1.9, material: new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.82 }), seed: this.r() * 100 });
    const cloth = sim.mesh; cloth.position.set(0.04, 6.25, 0); cloth.castShadow = true; g.add(cloth);
    this.put(g, x, z, sx < 0 ? 0.5 : Math.PI - 0.5, 0, false);
    sim.settle(4, flagWind(G.windV));
    (this.flags ||= []).push(sim);
  }
  // ---- grenades: iron balls full of powder, the fuse lit, thrown by hand ----
  // thrown from `from` to land at `to`: a lob, a second or so in the air; it bounds and rolls, and goes off when its fuse
  // burns down
  throwNade(from, to, side) {
    const dx = to.x - from.x, dz = to.z - from.z, d = Math.hypot(dx, dz), tf = clamp(d / 13, 0.8, 1.7);
    const dy = this.y(to.x, to.z) + 0.1 - from.y;
    const v = new THREE.Vector3(dx / tf, (dy + 0.5 * 9.8 * tf * tf) / tf, dz / tf), fuse = tf + 0.5 + this.r() * 0.7;
    this.nade(from, v, side, fuse);
    this.onNade && this.onNade(from, v, side, fuse);
  }
  nade(from, v, side, fuse) {
    const root = this.w.root, m = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), this.M.iron); m.position.copy(from); m.castShadow = true; root.add(m);
    const spark = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xffb050, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); spark.scale.setScalar(0.16); root.add(spark);
    (this.nades ||= []).push({ p: from.clone(), v: v.clone(), t: 0, fuse, side, mesh: m, spark, hiss: 0 });
  }
  nadesTick(dt, units, hit) {
    if (!this.nades || !this.nades.length) return;
    const root = this.w.root, F = window.__foley;
    for (const n of this.nades) {
      n.t += dt;
      // (flying, then down: it bounds — less each time — and rolls to a stop, or off whatever it struck)
      const steps = 3, h = dt / steps;
      for (let k = 0; k < steps; k++) {
        n.v.y -= 9.8 * h; const prev = n.p.clone(); n.p.addScaledVector(n.v, h);
        const gy = this.y(n.p.x, n.p.z) + 0.075;
        if (n.p.y < gy) { n.p.y = gy; if (n.v.y < -1.5) { n.v.y = -n.v.y * 0.28; F && F.fall && n.v.length() > 3 && F.fall("ballEarth", n.p, 0.18); } else n.v.y = 0; n.v.x *= 0.62; n.v.z *= 0.62; }
        else if (this.w.col.solidAt(n.p.x, n.p.y, n.p.z, 0)) { n.p.copy(prev); n.v.x *= -0.3; n.v.z *= -0.3; n.v.y *= 0.5; }
        if (n.p.y <= gy + 0.001) { n.v.x *= Math.exp(-h * 3); n.v.z *= Math.exp(-h * 3); }
      }
      n.mesh.position.copy(n.p); n.mesh.rotation.x += n.v.length() * dt * 4;
      n.spark.position.set(n.p.x, n.p.y + 0.09, n.p.z); n.spark.scale.setScalar(0.12 + Math.random() * 0.12); n.spark.material.opacity = 0.7 + Math.random() * 0.3;
      if ((n.hiss -= dt) <= 0) { n.hiss = 0.45; F && F.strike && F.strike("fuse", n.p, 0.35); }
      if (n.t >= n.fuse) this.burst(n, units, hit);
    }
    for (const n of this.nades.slice()) if (n.done) { root.remove(n.mesh, n.spark); n.spark.material.dispose(); this.nades.splice(this.nades.indexOf(n), 1); }
  }
  // it goes off: a flash, a bang, earth and iron flung out — whoever's within a few paces hurt, the nearer the worse,
  // unless something solid stands between
  burst(n, units, hit) {
    n.done = true;
    const root = this.w.root, at = n.p.clone(), up = new THREE.Vector3(0, 1, 0);
    // (a bomb at the gate or the foot of the wall: it takes some of the blow)
    if (this.breaks.length) for (const dz of [0, -1, 1]) if (this.batter(new THREE.Vector3(at.x, at.y + 0.5, at.z + dz * 0.8), 9)) break;
    // (and works close by: blown in)
    if (this.hard) for (const w of this.hard.slice()) { const d = Math.hypot(w.x - at.x, w.z - at.z) - Math.max(w.len, w.depth) / 2; if (d < 2.2) this.hitWork(w, 16 * (1 - Math.max(0, d) / 2.2) + 4, new THREE.Vector3(w.x - at.x, 0, w.z - at.z), at); }
    muzzleFlash(root, at.clone().setY(at.y + 0.2), up, 3.2);
    powderSmoke(root, at.clone().setY(at.y + 0.3), up, { scale: 2.2, life: 16, n: 28, speed: 7, haze: true, hazeN: 6, hazeA: 0.3 });
    cloud(root, at.clone(), up, { n: 14, colour: 0x6a5a44, life: 2.4, speed: 7, size: 1.1, opacity: 0.7 });
    AUDIO.blast ? AUDIO.blast(1, at) : AUDIO.cannon ? AUDIO.cannon(0.42, at) : AUDIO.gunshot && AUDIO.gunshot(1.3, at);
    const pl = G.player, dp = Math.hypot(at.x - pl.pos.x, at.z - pl.pos.z); if (dp < 22) shake(Math.max(0.1, 1 - dp / 22) * 0.6);
    const R = 5;
    for (const u of units) {
      if (!u.alive || !this.foeTo(u, n.side)) continue;
      const c = u.pos, dd = Math.hypot(c.x - at.x, c.z - at.z, (c.y + 0.9 - at.y) * 0.6); if (dd > R) continue;
      const shield = this.w.col.lineOfSight && !this.w.col.lineOfSight(new THREE.Vector3(at.x, at.y + 0.25, at.z), new THREE.Vector3(c.x, c.y + 0.9, c.z));
      const dmg = Math.round((dd < 1.2 ? 140 : 95 * Math.pow(1 - dd / R, 1.2) + 12) * (shield ? 0.25 : 1));
      if (dmg > 4) hit(u, at.clone(), new THREE.Vector3(c.x - at.x, 1.5, c.z - at.z), dmg);
    }
  }
  // a gun's powder, kept back from it: a few casks under a tarpaulin pegged down over a ridge-pole
  powder(x, z, ry) {
    // the gunners' powder: barrels stood together, a tarpaulin thrown over them against the wet and draped down their
    //  sides, a keg or two beside — not a ridge tent on poles, which from across the field read as a little hut
    const g = new THREE.Group(), r = this.r;
    for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.6, 10), this.M.stave); b.position.set((i % 2) * 0.55 - 0.27, 0.3, Math.floor(i / 2) * 0.55 - 0.27); g.add(b); }
    const tg = new THREE.PlaneGeometry(1.7, 1.6, 12, 12); tg.rotateX(-Math.PI / 2); const tp = tg.attributes.position;
    for (let i = 0; i < tp.count; i++) { const px = tp.getX(i), pz = tp.getZ(i), e = Math.max(Math.abs(px) / 0.85, Math.abs(pz) / 0.8), over = Math.max(0, e - 0.62) / 0.38;
      tp.setY(i, 0.63 - over * over * 0.5 + Math.sin(px * 7 + pz * 5) * 0.012 - (Math.abs(px) < 0.05 || Math.abs(pz) < 0.05 ? 0.025 : 0)); }
    tg.computeVertexNormals();
    const tarp = new THREE.Mesh(tg, this.M.tarp); tarp.material.side = THREE.DoubleSide; g.add(tarp);
    for (let k = 0; k < 2; k++) { const keg = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.32, 9), this.M.stave); keg.position.set(0.85 + k * 0.1, 0.16 + (k ? 0 : 0), -0.4 + k * 0.4); if (k) { keg.rotation.z = Math.PI / 2; keg.position.y = 0.15; } g.add(keg); }
    this.put(g, x, z, ry);
    this.solid(x, z, 1.8, 1.7, ry, 0.95, null);
  }
  cart(x, z, ry) {
    // a farm cart overturned on its side: a bed of planks, a wheel up in the air
    const g = new THREE.Group();
    const bed = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.9, 0.12), this.M.wood); bed.position.y = 0.6; g.add(bed);
    const side2 = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.7), this.M.wood); side2.position.set(0, 0.12, 0.36); g.add(side2);
    for (const sx of [-0.8, 0.8]) { const wh = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 6, 16), this.M.wood); wh.position.set(sx, 1.15, -0.1); wh.rotation.y = 0.2; g.add(wh); }
    this.put(g, x, z, ry);
    this.solid(x, z, 2.4, 0.8, ry, 1.1, null);
  }
  barrels(x, z) {
    const g = new THREE.Group(), n = 2 + Math.floor(this.r() * 3), ry = this.r() * 3, pos = [];
    for (let i = 0; i < n; i++) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.9, 12), this.M.stave); b.position.set((i % 2) * 0.66 - 0.33, 0.45, Math.floor(i / 2) * 0.66 - 0.33 * (n > 2 ? 1 : 0)); g.add(b); pos.push(b.position.clone());
      for (const h of [0.15, 0.75]) { const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.015, 4, 14), this.M.iron); hoop.rotation.x = Math.PI / 2; hoop.position.set(b.position.x, h, b.position.z); g.add(hoop); }
    }
    this.put(g, x, z, ry);
    // (each cask solid as it stands; and a place to crouch behind the lot)
    for (const p of pos) { const c = this.at(x, z, ry, p.x, p.z); this.cols.push(this.w.col.addCircle(c.x, c.z, 0.33, this.y(c.x, c.z) + 0.9)); }
    const c = this.at(x, z, ry, 0, n > 2 ? 0 : -0.33);
    this.solid(c.x, c.z, 1.3, n > 2 ? 1.3 : 0.66, ry, 0.9, null, null, false);
  }
  fallen(x, z, ry) {
    const g = new THREE.Group(), L = 5 + this.r() * 3;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, L, 9).rotateZ(Math.PI / 2), this.M.log); trunk.position.y = 0.35; g.add(trunk);
    this.put(g, x, z, ry);
    this.solid(x, z, L, 0.75, ry, 0.75, null);
  }

  // ---- the guns ----
  gun(side, x, z, sx, ry = sx < 0 ? -Math.PI / 2 : Math.PI / 2) {
    const m = makeCannon();   // (pointing at the other side: -z of the model, out east or west)
    this.put(m, x, z, ry, 0, false);
    // (solid from the muzzle to the trail's end: the carriage and wheels a box, the barrel out before them a narrower one)
    const g = { side, x, z, ry, yaw: 0, pitch: 0.06, model: m, loaded: true, reload: 0, reloadT: 1, recoil: 0, back: 0, base: m.position.clone(), target: null, firing: true, next: 10 + this.r() * 8, crew: [], tools: this.gunTools(), cols: [] };
    this.gunSolid(g); this.guns.push(g);
  }
  gunSolid(g) {
    const { x, z, ry } = g;
    for (const c of g.cols) { this.w.col.remove(c); const j = this.cols.indexOf(c); if (j >= 0) this.cols.splice(j, 1); }
    g.cols = [[0, -0.32, 0.6, 0.5, 1.05], [0, 0.95, 0.24, 0.75, 0.9], [0, -1.25, 0.22, 0.6, 1.1]].map(([lx, lz, hw, hd, h]) => { const c = this.at(x, z, ry, lx, lz); return this.w.col.addOBox(c.x, c.z, hw, hd, ry, this.y(x, z) + h); });
    this.cols.push(...g.cols);
  }
  // a gun run to another place before the battle (the deployment), turned to face where it's set
  moveGun(g, x, z, ry) {
    g.x = x; g.z = z; g.ry = ry; g.yaw = 0; g.back = 0;
    const m = g.model; m.position.set(x, this.y(x, z), z); m.rotation.y = ry; m.updateMatrixWorld(true); g.base = m.position.clone();
    this.gunSolid(g);
  }
  // where a gun's crew stand to work it: either side of the breech, clear of the wheels (i 0: the gunner, who lays and
  // fires it; 1: the loader, with the rammer and the sponge)
  station(g, i) { const w = this.crewWork(g, i); return { x: w.x, z: w.z }; }
  // ---- the drill: how a gun is served, step by step, as the loading goes ----
  // fired, it's thrown back on its wheels. The loader sponges the bore out (three strokes, the wet wool killing any
  // spark left), while the gunner stops the vent with his thumb; the gunner brings the cartridge and puts it in the
  // muzzle, and the loader turns his staff end for end and rams it home, a long push and two hard strokes; the gunner
  // pricks the cartridge through the vent and primes it from his horn, then crouches behind the trail and lays the gun;
  // both heave it back up to its place at the wheels; and the gunner stands by it with the burning linstock
  drill(g) {
    if (g.loaded) return { ph: "ready", k: 0 };
    const p = clamp(1 - g.reload / (g.reloadT || 1), 0, 1);
    for (const [ph, a, b] of DRILL) if (p < b) return { ph, k: (p - a) / (b - a), p };
    return { ph: "run", k: 1, p };
  }
  // where each of the crew is in it, which way he looks, and how he stands
  crewWork(g, i) {
    const { ph, k } = this.drill(g), ry = g.ry + g.yaw, back = g.back || 0;
    const L = (lx, lz) => { const c = Math.cos(ry), s = Math.sin(ry), z2 = lz + back; return { x: g.x + lx * c + z2 * s, z: g.z - lx * s + z2 * c }; };
    const muz = L(0, -1.7), vent = L(0, 0.3);
    let at, face, pose = "idle", crouch = false;
    if (i) {   // the loader: the sponge and the rammer
      if (ph === "sponge" || ph === "ram") { at = L(0.62, -2.5); face = muz; pose = "reach"; }
      else if (ph === "load") { at = L(0.7, -2.2); face = muz; pose = "hold"; }
      else if (ph === "run") { at = L(0.93, -0.3); face = L(0.93, -3); pose = "reach"; }
      else { at = L(0.95, 0.55); face = null; }
    } else {   // the gunner: the vent, the cartridge, the priming, the laying and the match
      if (ph === "back" || ph === "sponge" || ph === "ram") { at = L(-0.56, 0.3); face = vent; pose = "reach"; }
      else if (ph === "load") { at = k < 0.45 ? L(-0.95, 0.4) : L(-0.7, -2.1); face = k < 0.45 ? null : muz; pose = "hold"; }
      else if (ph === "prime") { at = L(-0.56, 0.3); face = vent; pose = "reach"; }
      else if (ph === "lay") { at = L(0, 2.1); face = muz; crouch = true; }
      else if (ph === "run") { at = L(-0.93, -0.3); face = L(-0.93, -3); pose = "reach"; }
      else { at = L(-1.0, 0.7); face = null; pose = "torch"; }
    }
    return { x: at.x, z: at.z, face, pose, crouch, ph, k };
  }
  // the gun's tools, out of their hooks: the staff (a sheepskin sponge one end, the rammer's head the other), the
  // cartridge (a flannel bag of powder with the ball strapped to it), and the linstock with its glowing match
  gunTools() {
    const staff = new THREE.Group();
    { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 2.2, 6).rotateX(Math.PI / 2), this.M.wood); staff.add(p);
      const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.24, 10).rotateX(Math.PI / 2), this.M.fleece); sp.position.z = -1.1; staff.add(sp);
      const rh = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.1, 10).rotateX(Math.PI / 2), this.M.wood); rh.position.z = 1.1; staff.add(rh); }
    const cart = new THREE.Group();
    { const bag = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.2, 10).rotateX(Math.PI / 2), this.M.flannel); bag.position.z = 0.1; cart.add(bag);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), this.M.iron); ball.position.z = -0.03; cart.add(ball); }
    const lin = new THREE.Group();
    { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 1.1, 6), this.M.wood); p.position.y = 0.55; lin.add(p);
      const fork = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.008, 4, 8, Math.PI), this.M.iron); fork.position.y = 1.12; lin.add(fork);
      const match = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 4), new THREE.MeshBasicMaterial({ color: 0xff7a2a })); match.position.set(0.04, 1.13, 0); lin.add(match); lin.userData.match = match; }
    for (const o of [staff, cart, lin]) { o.visible = false; o.traverse(c => { if (c.isMesh) c.castShadow = true; }); this.root.add(o); }
    return { staff, cart, lin };
  }
  // each frame: the gun thrown back and run up again, the tools where the men's hands are, and the drill heard
  drillTick(g, dt) {
    const m = g.model, T = g.tools, D = this.drill(g), n = g.crewN, crew = g.crew.filter(u => u.alive);
    const loader = g.crew[1] && g.crew[1].alive ? g.crew[1] : null, gunner = g.crew[0] && g.crew[0].alive ? g.crew[0] : null;
    // (back on its wheels a pace when it fires; brought up again in the drill's last step)
    if (D.ph === "run" && n) g.back = Math.min(g.back, 0.75 * (1 - D.k));
    else if (D.ph === "ready") g.back = Math.max(0, g.back - dt * 0.8);
    const ry = g.ry + g.yaw;
    m.position.set(g.base.x + Math.sin(ry) * g.back, g.base.y, g.base.z + Math.cos(ry) * g.back);
    m.updateMatrixWorld(true);
    const ud = m.userData, muzzle = ud.muzzle.getWorldPosition(_v1), q = ud.barrel.getWorldQuaternion(_q1), out = _v2.set(0, 0, -1).applyQuaternion(q);
    const busy = n && (D.ph === "sponge" || D.ph === "ram" || D.ph === "load");
    for (const o of ud.stowed || []) o.visible = !busy;
    // the staff: sponge end in the bore, three strokes; held upright while the cartridge goes in; turned end for end
    // and the rammer driven home, a long push and two short hard ones
    T.staff.visible = !!(busy && loader);
    if (T.staff.visible) {
      let depth = 0, ramEnd = false;
      if (D.ph === "sponge") depth = 0.15 + 0.75 * (0.5 - 0.5 * Math.cos(D.k * Math.PI * 6));
      else if (D.ph === "ram") { ramEnd = true; depth = D.k < 0.45 ? 0.1 + D.k / 0.45 * 0.85 : D.k < 0.85 ? 0.82 + 0.13 * Math.abs(Math.sin((D.k - 0.45) / 0.4 * Math.PI * 2)) : 0.95 * (1 - (D.k - 0.85) / 0.15); }
      if (D.ph === "load") {
        T.staff.position.set(loader.pos.x, loader.pos.y + 1.1, loader.pos.z); T.staff.quaternion.setFromUnitVectors(_z, _up);
      } else {
        T.staff.quaternion.setFromUnitVectors(_z, ramEnd ? _v3.copy(out).negate() : out);
        T.staff.position.copy(muzzle).addScaledVector(out, 1.1 - depth);
        T.staff.rotateZ(D.k * 9);
      }
      // (heard: the sponge each stroke in, the rammer each time it strikes the charge)
      const stroke = D.ph === "sponge" ? Math.floor(D.k * 3) : D.ph === "ram" ? (D.k < 0.45 ? 0 : D.k < 0.65 ? 1 : D.k < 0.85 ? 2 : 3) : -1;
      if (stroke !== g.stroke && stroke >= 0) { const F = window.__foley; if (F && F.load) F.load(D.ph === "sponge" ? "sponge" : "gunRam", muzzle, 0.75); }
      g.stroke = stroke;
    } else g.stroke = -1;
    // the cartridge: in the gunner's hands, and into the muzzle
    T.cart.visible = !!(D.ph === "load" && gunner && D.k < 0.92);
    if (T.cart.visible) {
      if (D.k < 0.7) { const f = gunner.yaw; T.cart.position.set(gunner.pos.x + Math.sin(f) * 0.35, gunner.pos.y + 1.0, gunner.pos.z + Math.cos(f) * 0.35); T.cart.rotation.set(0, f, 0); }
      else { T.cart.quaternion.setFromUnitVectors(_z, out); T.cart.position.copy(muzzle).addScaledVector(out, 0.15 - (D.k - 0.7) / 0.22 * 0.35); }
    }
    // (the priming heard; the wheels as it's run up)
    if (D.ph !== g.lastPh) {
      const F = window.__foley, vent = ud.barrel.localToWorld(_v3.set(0, 0.17, 0.6));
      if (F && F.load && n) { if (D.ph === "prime") F.load("prick", vent, 0.7); if (D.ph === "run") F.load("runOut", m.position, 0.9); }
      g.lastPh = D.ph;
    }
    // the linstock: in the gunner's hand while it's loaded, the match glowing
    T.lin.visible = !!(D.ph === "ready" && gunner);
    if (T.lin.visible) { const f = gunner.yaw + Math.PI / 2; T.lin.position.set(gunner.pos.x + Math.sin(f) * 0.28, gunner.pos.y + 0.1, gunner.pos.z + Math.cos(f) * 0.28); T.lin.rotation.set(0, gunner.yaw, 0.12); T.lin.userData.match.scale.setScalar(0.8 + Math.random() * 0.5); }
  }
  // how many of its crew are at it
  // (at the gun, or at his place in the drill — which on some guns is a pace further out than the rest: a man stood
  //  exactly where he was told was counted as gone, and the gun never fired again)
  manned(g) { return g.crew.filter((u, i) => { if (!u || !u.alive) return false; if (Math.hypot(u.pos.x - g.x, u.pos.z - g.z) < 2.6) return true; const w = this.station(g, u.crewIdx ?? i); return Math.hypot(u.pos.x - w.x, u.pos.z - w.z) < 1.2; }).length; }
  // the elevation to lay a gun at for a point (x, z, at height ty): the shot's own arc to it — lifted a hair, if a brow
  //  of the ground is just in the way. More than a hair it can't be: these guns shoot all but flat, and a shot lifted
  //  over a hill flies on a kilometre past the men behind it. Men in dead ground, behind the rise, the gun can't reach
  //  (see inView), and it doesn't try.
  sight(g, x, z, ty) {
    const gy = this.y(g.x, g.z), d = Math.max(4, Math.hypot(x - g.x, z - g.z));
    const base = 0.5 * Math.asin(clamp(d * 9.8 / (140 * 140), -1, 1)) + (ty - gy - 0.9) / d;
    const ux = (x - g.x) / d, uz = (z - g.z) / d, y0 = gy + 0.9, c0 = 140;
    // (the ground along the way; the last stretch before the target left out — that's where the shot's meant to come down)
    const clear = p => { const c = Math.cos(p) * c0, sn = Math.sin(p) * c0; for (let k = 3; k < d * 0.88; k += 2.5) { const t = k / c; if (y0 + sn * t - 4.9 * t * t < this.y(g.x + ux * k, g.z + uz * k) + 0.45) return false; } return true; };
    for (const up of [0, 0.012, 0.024]) if (clear(base + up)) return { p: base + up, clear: true };
    return { p: base, clear: false };
  }
  elevFor(g, x, z, ty) {
    const key = `${Math.round(g.x)},${Math.round(g.z)},${Math.round(x)},${Math.round(z)},${Math.round(ty * 2)}`;
    if (!g.clr || g.clr.key !== key) g.clr = { key, ...this.sight(g, x, z, ty) };
    return g.clr.p;
  }
  // a man the gun can lay on: the line to him not through the hill
  inView(g, u) { return this.sight(g, u.pos.x, u.pos.z, this.y(u.pos.x, u.pos.z)).clear; }
  // laid there, now, and fired (a gun you work yourself)
  layAndFire(g, at) {
    const dx = at.x - g.x, dz = at.z - g.z, want = Math.atan2(-dx, -dz), d = Math.hypot(dx, dz);
    g.yaw = clamp(Math.atan2(Math.sin(want - g.ry), Math.cos(want - g.ry)), -0.9, 0.9);
    g.pitch = this.elevFor(g, at.x, at.z, this.y(at.x, at.z)); void d;
    const m = g.model; m.rotation.y = g.ry + g.yaw; m.userData.barrel.rotation.x = g.pitch;
    this.fire(g);
  }
  // a gun's target, given (a point on the ground) or taken away
  // (taken away: they go back to laying on the thickest of the other side, as they see fit)
  order(side, at) { for (const g of this.guns) if (g.side === side) { g.target = at ? { x: at.x, z: at.z } : null; g.firing = true; } }
  fire(g) {
    const m = g.model.userData, root = this.w.root;
    g.model.updateMatrixWorld(true);
    const at = m.muzzle.getWorldPosition(new THREE.Vector3());
    const yaw = g.ry + g.yaw, dir = new THREE.Vector3(-Math.sin(yaw) * Math.cos(g.pitch), Math.sin(g.pitch), -Math.cos(yaw) * Math.cos(g.pitch));
    g.loaded = false; g.reload = g.reloadT = 9 + this.r() * 2.5; g.recoil = 1; g.back = 0.75;
    this.balls.push({ p: at.clone(), v: dir.clone().multiplyScalar(140), hits: new Set(), bounces: 0, t: 0, side: g.side, gun: g, mesh: (() => { const b = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), mat(0x1c1c1e, { metalness: 0.4, roughness: 0.5 })); b.position.copy(at); root.add(b); return b; })() });
    muzzleFlash(root, at.clone().addScaledVector(dir, 0.2), dir, 3);
    powderSmoke(root, at.clone().addScaledVector(dir, 0.3), dir, { scale: 3, life: 30, n: 80, speed: 15, haze: true, hazeN: 32, hazeA: 0.38 });
    { const b = m.barrel; b.updateMatrixWorld(true); panPuff(root, b.localToWorld(new THREE.Vector3(0, 0.2, 0.6)), 1.4); }
    AUDIO.cannon ? AUDIO.cannon(1, at) : AUDIO.gunshot && AUDIO.gunshot(1.4, at);
    const pl = G.player, d = Math.hypot(at.x - pl.pos.x, at.z - pl.pos.z);
    if (d < 45) shake(Math.max(0.12, 1 - d / 45) * 0.8);
    this.onFire && this.onFire(g);
  }
  // each frame: the guns laid and fired, the balls flying; hit(u, from, v) is called for anyone a ball goes through
  update(dt, units, hit) {
    for (const f of this.flames || []) flicker(f, dt);
    if (this.falls || this.collapses) this.fallTick(dt);
    if (this.flags) { const wind = flagWind(G.windV, this._wind || (this._wind = new THREE.Vector3())); for (const f of this.flags) f.step(dt, wind); }
    // (the guns open only once the field's had a moment: a crew isn't cut down before it's even seen the enemy)
    if (this.active !== false) this.opened = (this.opened || 0) + dt;
    for (const g of this.guns) {
      if (g.dead) continue;
      // (another player's field: the guns laid and loaded as their game says; only the drill and the shot are this one's)
      if (this.remote) {
        if (g.net) { const [yw, pt, ld, fr] = g.net; g.yaw = yw; g.pitch = pt; g.loaded = !!ld; g.reloadT = 1; g.reload = ld ? 0 : 1 - fr; }
        g.crewN = this.manned(g);
        const m = g.model; m.rotation.y = g.ry + g.yaw; m.userData.barrel.rotation.x = g.pitch;
        this.drillTick(g, dt); continue;
      }
      // (a gun is only as good as its crew: two load it at the drill's pace, one at half, none not at all — nor fire it)
      const crewN = (g.crew.length ? this.manned(g) : 2) + (g.manned ? 1 : 0); g.crewN = crewN;
      if (!g.loaded && crewN) { g.reload -= dt * (crewN >= 2 ? 1 : 0.5); if (g.reload <= 0) g.loaded = true; }
      // (their side: laid on the thickest part of yours, now and then; yours: on where you said)
      // (never at nothing: laid afresh the moment the men it was laid on are down or gone, and with no one there, not fired)
      if (!g.target) {
        const foes = units.filter(u => (u.al ?? u.team) !== g.side && u.alive);
        const stale = !g.aim || !foes.some(u => Math.hypot(u.pos.x - g.aim.x, u.pos.z - g.aim.z) < 6);
        // (a besieger's battery: laid on one stretch of the wall until it's down — a breach to storm — and only then on men)
        const bw = this.breachFor(g.side);
        if (bw) { if (!g.aim || g.aim.wall !== bw || (g.next -= dt) <= 0) { g.next = 6; const sp = Math.max(0, Math.max(bw.hd, bw.hw) - 0.8), a = (this.r() - 0.5) * 2 * sp * 0.7, gy0 = this.y(bw.x, bw.z), lz = bw.hd >= bw.hw; g.aim = { x: bw.x + (lz ? 0 : a), z: bw.z + (lz ? a : 0), y: gy0 + Math.max(1, (bw.top - gy0) * (0.4 + this.r() * 0.3)), wall: bw }; } }
        // (nobody in sight of it — all behind the rise: looked for again every second or so, not every frame)
        else if ((g.next -= dt) <= 0 || (stale && g.loaded && (g.blind = (g.blind || 0) - dt) <= 0) || (g.aim && g.aim.wall)) { g.next = 6; const t = this.thickest(foes.filter(u => this.inView(g, u))); g.blind = t ? 0 : 1.2; g.aim = t ? { x: t.x + (this.r() - 0.5) * 3.5, z: t.z + (this.r() - 0.5) * 3.5 } : null; }
      }
      else g.aim = g.target;
      if (g.aim && !g.manned) {
        const dx = g.aim.x - g.x, dz = g.aim.z - g.z, want = Math.atan2(-dx, -dz), d = Math.hypot(dx, dz);
        const dy = Math.atan2(Math.sin(want - g.ry), Math.cos(want - g.ry));
        g.yaw += (clamp(dy, -0.9, 0.9) - g.yaw) * Math.min(1, dt * 1.5);
        const need = this.elevFor(g, g.aim.x, g.aim.z, g.aim.y ?? this.y(g.aim.x, g.aim.z)); void d;
        g.pitch += (need - g.pitch) * Math.min(1, dt * 1.5);
        if (g.loaded && g.firing && crewN && !g.byHand && this.active !== false && this.opened > 7 + g.side * 2 && Math.abs(clamp(dy, -0.9, 0.9) - g.yaw) < 0.04) this.fire(g);
      }
      g.recoil = Math.max(0, g.recoil - dt * 1.4);
      const m = g.model; m.rotation.y = g.ry + g.yaw; m.userData.barrel.rotation.x = g.pitch;
      this.drillTick(g, dt);
    }
    this.nadesTick(dt, units, hit);
    // (men at a shut gate, hacking and heaving at it: it gives, in time)
    if (this.siege) for (const b of this.breaks) {
      if (!b.gate || b.down) continue;
      const n = units.filter(u => u.alive && (u.al ?? u.team) !== this.siege.side && Math.hypot(u.pos.x - b.x, u.pos.z - b.z) < 3.2).length;
      if (!n) continue;
      b.hp -= n * dt * 0.9; b.knock = (b.knock || 0) - dt;
      if (b.knock <= 0) { b.knock = 0.7 + Math.random() * 0.6; const F = window.__foley, at = new THREE.Vector3(b.x, b.top - 1.5, b.z);
        // (axes into the gate's oak, and the butts of muskets and shoulders against it)
        if (b.gate && F && F.chop && Math.random() < 0.6) F.chop(at, 0.6); else F && F.thunk && F.thunk(at, 0.5); }
      if (b.hp <= 0) this.batter(new THREE.Vector3(b.x, b.top - 1, b.z), 1);
    }
    const root = this.w.root;
    for (const b of this.balls) {
      if (b.done) { b.t += dt; continue; }
      const steps = 4, h = dt / steps;
      for (let s = 0; s < steps && !b.done; s++) {
        const from = b.p.clone();
        b.v.y -= 9.8 * h; b.p.addScaledVector(b.v, h); b.t += h;
        if (b.v.length() > 8) for (const u of units) {
          if (!u.alive || b.hits.has(u) || !this.foeTo(u, b.side)) continue;
          // (a round shot takes a man and goes on through the file behind him, losing little)
          const c = u.pos; if (segDist(from, b.p, new THREE.Vector3(c.x, c.y + 0.9, c.z)) < 1.25) { b.hits.add(u); hit(u, from, b.v.clone()); b.v.multiplyScalar(0.9); cloud(root, new THREE.Vector3(c.x, c.y + 1.1, c.z), b.v.clone().normalize(), { n: 4, colour: 0x7a1a12, life: 1.2, speed: 2, size: 0.5, opacity: 0.45 }); }
        }
        // (a gun in its way: struck)
        if (b.v.length() > 8 && b.t > 0.05) for (const g of this.guns) { if (g.dead || g === b.gun) continue; if (segDist(from, b.p, new THREE.Vector3(g.x, this.y(g.x, g.z) + 0.7, g.z)) < 1.0) { this.hitGun(g); b.v.multiplyScalar(0.5); } }
        const gy = this.y(b.p.x, b.p.z);
        const struck = b.v.length() > 8 && b.t > 0.035 && this.w.col.solidAt(b.p.x, b.p.y, b.p.z, 0);
        // (into a town's wall: it takes the blow, and the ball's spent)
        // (a breach is the work of many balls on one place: two guns laid on a length take a minute and more, not a few shots)
        if (struck && this.breaks.length && (this.byHand = !!(b.gun && b.gun.byHand), this.batter(b.p, 12 * Math.min(1.4, b.v.length() / 120), b.v))) { this.byHand = false; b.v.set(0, 0, 0); b.done = true; continue; }
        this.byHand = false;
        // (into the works: a basket of earth takes the ball and may burst; stakes and chevaux-de-frise are smashed, and a
        //  ball that smashes them goes on through, slower)
        if (struck && this.hard && this.hard.length) { const w = this.workAt(b.p); if (w && !(b.gun && Math.hypot(w.x - b.gun.x, w.z - b.gun.z) < 4)) { const gone = this.hitWork(w, 18 * Math.min(1.4, b.v.length() / 120), b.v, b.p); if (gone && w.kind !== "gabion") { b.v.multiplyScalar(0.6); continue; } b.v.set(0, 0, 0); b.done = true; continue; } }
        if (b.p.y <= gy + 0.07 || struck) {
          b.p.y = Math.max(b.p.y, gy + 0.07);
          const sp = b.v.length();
          if (sp > 8) {
            // (into a river or a pond: a spout of white water and a splash, not a clod of earth and a thud)
            const wet = this.wet(b.p.x, b.p.z, 0.2), F = window.__foley;
            cloud(root, b.p.clone(), new THREE.Vector3(0, 1, 0), { n: 10, colour: wet ? 0xdfe6e8 : 0x6a5a44, life: wet ? 1.4 : 2.4, speed: wet ? 6 : 4, size: 1.1, opacity: 0.6 });
            if (wet) F && F.splash && F.splash(b.p, 0.9); else F && F.fall && F.fall("ballEarth", b.p, 0.9);
            // (where it strikes: earth, stones and splinters flung about — the men close by cut down or knocked flat)
            // (the man it strikes is killed; the men about him hurt — stones and splinters, not the ball — and the further off,
            //  the less)
            for (const u of units) { if (!u.alive || b.hits.has(u) || !this.foeTo(u, b.side)) continue; const dd = Math.hypot(u.pos.x - b.p.x, u.pos.z - b.p.z), R = 1.6 * Math.min(1, sp / 60); if (dd < R) { b.hits.add(u); hit(u, b.p.clone(), b.v.clone(), dd < 0.45 ? 400 : Math.round(70 * (1 - dd / R) + 15)); } }
          }
          // (it grazes and bounds on, low, as round shot does — a ricochet as deadly as the first strike)
          if (sp > 12 && b.bounces < 5) { b.bounces++; b.v.y = Math.abs(b.v.y) * 0.25 + 1.5; b.v.x *= 0.72; b.v.z *= 0.72; }
          else { b.v.set(0, 0, 0); b.done = true; }
        }
      }
      b.mesh.position.copy(b.p);
    }
    for (const b of this.balls.slice()) if (b.done && b.t > 20) { root.remove(b.mesh); this.balls.splice(this.balls.indexOf(b), 1); }
  }
  // where a company stands thickest: the man with most of his fellows near him
  thickest(list) {
    let best = null, bn = -1;
    for (const u of list) { const n = list.filter(o => Math.hypot(o.pos.x - u.pos.x, o.pos.z - u.pos.z) < 6).length; if (n > bn) { bn = n; best = u.pos; } }
    return best;
  }
  // the best place near (x, z) to get down behind something from a man at (ex, ez): behind it from him, free, close
  coverNear(side, x, z, ex, ez, maxD = 12, who = null) {
    let best = null, bd = Infinity;
    for (const s of this.spots[side]) {
      if (s.taken && s.taken !== who && s.taken.alive) continue;
      const d = Math.hypot(s.x - x, s.z - z); if (d > maxD) continue;
      // (it has to be between you and him: the spot nearer you than the piece is, seen from him)
      const toE = Math.hypot(ex - s.x, ez - s.z); if (toE < 5) continue;
      const score = d + (this.w.col.lineOfSight && this.w.col.lineOfSight(new THREE.Vector3(s.x, this.y(s.x, s.z) + 0.9, s.z), new THREE.Vector3(ex, this.y(ex, ez) + 1.3, ez)) ? 8 : 0);
      if (score < bd) { bd = score; best = s; }
    }
    return best;
  }
  dispose() { for (const n of this.nades || []) this.w.root.remove(n.mesh, n.spark);
    // (the pieces of anything brought down, still lying or flying)
    if (this.fallRoot) { for (const d of this.fallRoot.children.slice()) { d.dispose && d.dispose(); } this.w.root.remove(this.fallRoot); this.fallRoot = null; } this.collapses = []; this.falls = []; for (const f of this.flames || []) FLAMES.delete(f); this.w.root.remove(this.root);
    // (the field's own shapes — every gabion, cart, bank and staff made for it — let go of on the graphics card too: taken
    //  out of the world, they'd otherwise stay there after every battle; a shape shared with the world's stays)
    this.root.traverse(o => { if (o.geometry && !o.geometry._shared) o.geometry.dispose(); for (const m of [].concat(o.material || [])) if (m && m.map && m.map.isTexture && !m.map.userData.shared && !m.map.userData.keep) m.map.dispose(); }); for (const b of this.balls) this.w.root.remove(b.mesh); for (const c of [...this.pieces.map(p => p.c), ...this.cols]) c && this.w.col.remove && this.w.col.remove(c); }
}

// ---------------------------------------------------------------------------
//  orders: where a company stands, how, and what it does
// ---------------------------------------------------------------------------
export const FORMATIONS = { line: "Line", column: "Column", square: "Square", loose: "Loose order" };
export class Orders {
  constructor(team) { this.team = team; this.mode = team === 0 ? "follow" : "hold"; this.at = null; this.form = team === 0 ? "line" : "line"; this.fire = true; this.charge = false; this.cover = false; this.target = null; this.volleyAt = 0; this.facing = 0; }
  // a man's place, i of n in the company, given the anchor and the way it faces
  slot(i, n, anchor, face) {
    const fx = Math.sin(face), fz = Math.cos(face), rx = Math.cos(face), rz = -Math.sin(face);
    let a = 0, b = 0;                                     // (across, and forward)
    // (a line as the foot of the 1680s stood it: shoulder to shoulder, a yard to a man; two ranks deep once there are
    //  thirteen of them, three only past thirty-six — a line wider than it is deep — each rank a pace and a half behind
    //  the one before, standing in its gaps so it can fire past them)
    if (this.form === "line") {
      // (a company may be told its own: horse knee to knee in one long rank, a horse's width and more to a man)
      const R = this.ranks || (n > 36 ? 3 : n > 12 ? 2 : 1), per = Math.ceil(n / R), rk = Math.floor(i / per), j = i % per, m = rk < R - 1 ? per : n - per * (R - 1), sp = this.spread || 1.05;
      a = (j - (m - 1) / 2) * sp + (rk % 2) * sp / 2; b = -rk * 1.5 * Math.max(1, sp / 1.05);
    }
    else if (this.form === "column") { a = (i % 2 - 0.5) * 1.2; b = -Math.floor(i / 2) * 1.5; }
    else if (this.form === "square") { const per = Math.max(1, Math.ceil(n / 4)), sideI = i % 4, k = Math.floor(i / 4), half = per * 0.8 + 0.8, t = (k - (per - 1) / 2) * 1.6; [a, b] = [[t, half], [half, -t], [-t, -half], [-half, t]][sideI]; }
    else { const h = Math.sin(i * 12.9898) * 43758.5453 % 1; a = (i - (n - 1) / 2) * 3.8; b = (h - 0.5) * 4; }
    return { x: anchor.x + rx * a + fx * b, z: anchor.z + rz * a + fz * b };
  }
}

// ---- the order book: a captain's page of orders, kept at the side of the field, not a menu of the computer's — each
// numbered, and given by its number (1 to 0) while you fight on; the formation's number turns to a page of them ----
export const ORDER_LIST = [
  { id: "follow", label: "Follow me", sub: "Fall in on me, and keep up" },
  { id: "hold", label: "Hold here", sub: "Stand where you are" },
  { id: "advance", label: "Advance — there", sub: "To where I'm looking" },
  { id: "cover", label: "Take cover", sub: "Get down behind something" },
  { id: "fire", label: "Fire at will", alt: "Hold your fire", sub: "Each man as he sees fit" },
  { id: "volley", label: "Present — fire!", sub: "Every loaded piece together, at my word" },
  { id: "target", label: "Bring him down", sub: "The man I'm looking at" },
  { id: "charge", label: "Charge!", alt: "Halt — fall back in", sub: "Steel, and at them" },
  { id: "form", label: "Formation", sub: "Line, column, square, loose", more: "form" },
  { id: "guns", label: "The guns", sub: "Fire there, at will — or abandon them", more: "guns", battle: true },
];
export class OrderBook {
  constructor(onGive) {
    this.onGive = onGive; this.open = false; this.page = "main"; this.lit = -1;
    let el = document.getElementById("orderBook");
    if (!el) { el = document.createElement("div"); el.id = "orderBook"; el.className = "hidden"; document.getElementById("hud").appendChild(el); }
    this.el = el;
  }
  items(state) {
    if (this.page === "form") return [...Object.entries(FORMATIONS).map(([id, label]) => ({ id: "form:" + id, label, on: state.form === id })), { id: "back", label: "‹ Back" }];
    // (the guns: laid on a place, or left to their gunners — or their crews called off them to fall in with the line,
    //  and sent back to them)
    if (this.page === "guns") return [
      { id: "guns:there", label: "Fire there", on: state.guns && !state.abandoned },
      { id: "guns:will", label: "Fire at will", on: !state.guns && !state.abandoned },
      { id: "guns:abandon", label: state.abandoned ? "Man the guns again" : "Abandon the guns", on: state.abandoned },
      { id: "back", label: "‹ Back" },
    ];
    return ORDER_LIST.filter(o => !o.battle || state.battle).map(o => ({ ...o, label: (o.id === "fire" && state.fire) || (o.id === "charge" && state.charge) ? o.alt : o.label, on: o.id === state.mode || (o.id === "cover" && state.cover) || (o.id === "guns" && state.abandoned) }));
  }
  show(state) {
    this.state = state; this.open = true; this.draw();
    if (this.el.classList.contains("hidden")) { this.el.classList.remove("hidden"); void this.el.offsetWidth; this.el.classList.add("in"); }
    this.wake();
  }
  // (out of the way while you fight: folded to its heading and the order in force a few seconds after you last gave one,
  //  and open again at a key)
  wake(secs = 6) { this.el.classList.remove("mini"); clearTimeout(this.miniT); this.miniT = setTimeout(() => { if (this.page === "main") this.el.classList.add("mini"); }, secs * 1000); }
  hide() { this.open = false; this.el.classList.add("hidden"); }
  update(state) { this.state = state; if (this.open) this.draw(); }
  draw() {
    const list = this.items(this.state), roman = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
    this.el.classList.toggle("form", this.page !== "main");
    this.el.innerHTML = `<div class="ob-head"><span class="ob-seal"></span><div><div class="ob-t">${this.page === "form" ? "Formation" : this.page === "guns" ? "The guns" : "Orders"}</div><div class="ob-s">${this.state.group ? `${this.state.group} · ${this.state.count}` : `${this.state.count} under your command`}</div></div></div>
      <ol class="ob-list">${list.map((o, i) => `<li class="${i === this.lit ? "lit" : ""}${o.on ? " on" : ""}"><span class="ob-k">${(i + 1) % 10}</span><span class="ob-l">${o.label}${o.more ? " ›" : ""}</span><span class="ob-n">${roman[i]}</span></li>`).join("")}</ol>
      ${this.page === "main" && this.state.groups && this.state.groups.length > 1 ? `<div class="ob-arms">${this.state.groups.map(g => { const way = wayOfUniform(this.state.uni), pl = plateOf(way, way === "tsar" && g.id === "blade" ? "axe" : way === "woods" && g.id === "blade" ? "axe" : g.plate || g.kinds[0]); return `<span class="${this.state.group === g.name ? "on" : ""}" title="${g.name}">${pl ? `<img src="${pl}" alt="">` : ""}<b>${g.key.slice(3)}</b>${g.name.split(" ")[0]}</span>`; }).join("")}</div>` : ""}
      <div class="ob-foot">${this.page === "form" ? "A number for the formation" : this.page === "guns" ? "A number for the guns" : this.state.groups && this.state.groups.length > 1 ? "A letter picks out one arm · a number gives the order" : "The number gives the order · the wheel, your weapons"}</div>`;
  }
  // a key: a number gives that order (or opens the formations); Esc puts the formations away. True if it was the book's
  key(e) {
    if (/^(Digit\d|Key[LOPUK])$/.test(e.code)) this.wake();
    const list = this.items(this.state);
    if (e.code === "Escape" && this.page !== "main") { this.page = "main"; this.draw(); return true; }
    const m = /^Digit(\d)$/.exec(e.code); if (!m) return false;
    const i = (+m[1] || 10) - 1; if (!list[i]) return true;
    this.pick(list[i], i);
    return true;
  }
  pick(o, i) {
    if (o.id === "back") { this.page = "main"; this.lit = -1; this.draw(); return; }
    if (o.more) { this.page = o.more; this.lit = -1; this.draw(); const F = window.__foley; F && F.packOut && F.packOut(0.15); return; }
    this.page = "main"; this.onGive(o.id);
    this.lit = this.items(this.state).findIndex(x => x.id === o.id || (o.id.startsWith("form:") && x.id === "form") || (o.id.startsWith("guns:") && x.id === "guns")); if (this.lit < 0) this.lit = i;
    this.draw(); clearTimeout(this.litT); this.litT = setTimeout(() => { this.lit = -1; if (this.open) this.draw(); }, 900);
  }
}
