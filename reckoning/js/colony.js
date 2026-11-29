// ===========================================================================
//  FORESTER: RECKONING — Copyright (c) 2026 Roan Fraese / DeadlyDog Productions
// ===========================================================================
// A NEW SETTLEMENT: after forty minutes of play, you are asked whether to found another. Say yes, and a road
// is cut out through the forest to a new clearing, with a fire ring and a signpost with its name. You build
// there as you do at home; it keeps its own stores, and its own people, who you send for.
import { THREE, mat, Builder, MAT, addDetail } from "./core.js";
import { G } from "./engine.js";
import { UI } from "./ui.js";
import { CLEARING, HUNT, POND } from "./woods.js";

export const COLONY_AFTER = 40 * 60, COLONY_R = 20;

// once, when the time has come and nothing else is happening: shall we?
export function colonyCheck(town) {
  const S = town.S;
  if (S.colonyAsked || (S.playSecs || 0) < COLONY_AFTER) return;
  if (G.mode !== "play" || UI.dialogOpen || G.cine || G.lockMove || (town.raids && town.raids.active) || (S.revolt && S.revolt.active)) return;
  if (!G.openTrade) return;
  S.colonyAsked = true; town.persist();
  const sib = G.who === "sister" ? "Brother" : "Sister";
  UI.bark(sib, "There's room out there for another settlement, you know. A day's clearing, and a road to it.", 6);
  G.openTrade("A new settlement?", "a second clearing, with a road to it", [
    { icon: "cabin", label: "Yes — found a new settlement", note: "A road is cut through the forest to a new clearing. It keeps its own stores and its own people: you build there, and send for people to live in it.", get: "", can: () => true, do: () => { G.closeTrade && G.closeTrade(); found(town); } },
    { icon: "cabin", label: "Not now", note: "You can't be asked again — this is the one chance.", get: "", can: () => true, do: () => { G.closeTrade && G.closeTrade(); } },
  ], null);
}

async function found(town) {
  const S = town.S, w = town.w;
  const name = (G.ask ? await G.ask("What will you call the new settlement?", "Neuhof") : "Neuhof") || "Neuhof";
  const spot = pick(town);
  if (!spot) { UI.hint("There's no good ground for it out there.", 4); return; }
  await UI.fade(1, 0.6);
  // (its own stores, from nothing but a cart's worth: a few logs and some rye to start; and nobody lives there till you send for them)
  const c = { name: name.slice(0, 28), x: spot.x, z: spot.z, r: COLONY_R, road: spot.road, day: town.day, store: 8, rye: 40, seed: 1 };
  (S.colonies ??= []).push(c);
  lay(town, c);
  town.persist();
  await new Promise(r => setTimeout(r, 900));
  UI.fade(0, 1.2);
  UI.news && UI.news({ title: `${c.name} is founded`, sub: "A road runs out through the forest to it, and the ground is cleared. It has its own stores — a cart's worth of logs and rye to start — and nobody lives there yet: raise cabins, then send for people to settle it (G, then People).", img: "event_war" });
  UI.hint(`A new road leads to ${c.name}. It's on the map (J).`, 6);
  G.guide && G.guide("colony");
}

// good ground a long way out: off the roads, clear of the deer ride and the cave, as far as you may go
function pick(town) {
  const w = town.w;
  let best = null;
  for (let i = 0; i < 72; i++) {
    const a = i / 72 * Math.PI * 2, d = 92, x = CLEARING.x + Math.cos(a) * d, z = CLEARING.z + Math.sin(a) * d;
    if (w.anyRoadDist(x, z).d < COLONY_R + 8) continue;
    if (Math.hypot(x - HUNT.x, z - HUNT.z) < HUNT.r + COLONY_R) continue;
    if (w.cave && w.cave.mouthAt && Math.hypot(x - w.cave.mouthAt.x, z - w.cave.mouthAt.z) < COLONY_R + 12) continue;
    if (Math.hypot(x - POND.x, z - POND.z) < COLONY_R + POND.r * 1.3 + 6) continue;
    { const bq = w.brookAt && w.brookAt(x, z); if (bq && bq.d < COLONY_R + 4) continue; }
    if ((town.S.lobes || []).some(l => l.poly.some(p => Math.hypot(p[0] - x, p[1] - z) < COLONY_R))) continue;
    // (flattest is best)
    let rough = 0; for (let k = 0; k < 8; k++) { const b = k / 8 * Math.PI * 2; rough += Math.abs(w.heightAt(x + Math.cos(b) * 12, z + Math.sin(b) * 12) - w.heightAt(x, z)); }
    if (!best || rough < best.rough) best = { x, z, rough, a };
  }
  if (!best) return null;
  // the road: from the clearing's edge out to the new one, with a bend or two in it
  const road = [];
  const ex = CLEARING.x + Math.cos(best.a) * (CLEARING.r + 6), ez = CLEARING.z + Math.sin(best.a) * (CLEARING.r + 6);
  const n = 12;
  for (let k = 0; k <= n; k++) {
    const t = k / n, bend = Math.sin(t * Math.PI) * 9 * Math.sin(best.a * 3);
    const x = ex + (best.x - ex) * t - Math.sin(best.a) * bend, z = ez + (best.z - ez) * t + Math.cos(best.a) * bend;
    road.push([Math.round(x * 10) / 10, Math.round(z * 10) / 10]);
  }
  return { x: best.x, z: best.z, road };
}

const segDist = (x, z, [ax, az], [bx, bz]) => { const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
export const onRoad = (c, x, z, w = 3.2) => c.road.some((p, i) => i < c.road.length - 1 && segDist(x, z, p, c.road[i + 1]) < w);

// (one material for every colony's road: the old woods road's, the ground's own photographs faintly in it)
let _roadMat = null;
const ROAD_MAT = () => _roadMat ??= addDetail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), { scale: 2, amount: 0.12, grain: 0.4, surface: "ground" });
// the clearing and the road, made in the world (again, on every load)
export function lay(town, c) {
  const w = town.w;
  w.clearScenery && w.clearScenery(c.x, c.z, c.r + 4, (x, z) => onRoad(c, x, z));
  const g = new THREE.Group();
  // the road: one strip of trodden earth along the whole way, bent smoothly round its corners and laid over the ground
  // as it lies: worn ruts, a grassy hump up the middle, and edges that fade into whatever the ground is there — the way
  // the old road through the woods is made (woods.js), so the new one doesn't look painted on
  const C = h => new THREE.Color(h);
  const EDGE = C(0x8a7a5a), DIRT = C(0x7a6848), RUT = C(0x4e4232), MID = C(0x6c7448), gc = new THREE.Color(), tc = new THREE.Color();
  const XS = [[-1.85, EDGE, 0.006, 1], [-1.4, EDGE, 0.016, 0.7], [-1.0, EDGE, 0.03, 0.35], [-0.66, RUT, 0.0, 0.12], [-0.4, DIRT, 0.03, 0.15], [0, MID, 0.05, 0.6],
    [0.4, DIRT, 0.03, 0.15], [0.66, RUT, 0.0, 0.12], [1.0, EDGE, 0.03, 0.35], [1.4, EDGE, 0.016, 0.7], [1.85, EDGE, 0.006, 1]];
  let sd = (Math.abs(Math.floor(c.x * 31 + c.z * 17)) % 2147483646) + 1; const r = () => (sd = sd * 16807 % 2147483647) / 2147483647;
  // (through the road's points on a smooth curve, a step every metre or so)
  const R = c.road.map(([x, z]) => new THREE.Vector3(x, 0, z)), curve = new THREE.CatmullRomCurve3(R, false, "centripetal");
  const pts = curve.getSpacedPoints(Math.max(8, Math.ceil(curve.getLength() / 1.1)));
  const rPos = [], rCol = [], rIdx = [], nX = XS.length;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
    const W = 1.35 * (1 + 0.18 * Math.sin(i * 0.31 + c.x) + 0.08 * Math.sin(i * 1.7 + c.z));
    for (let j = 0; j < nX; j++) {
      const [o, col, h, mix] = XS[j], edge = Math.abs(o) >= 1, jit = edge ? (r() - 0.5) * 0.3 : (r() - 0.5) * 0.06;
      const x = pts[i].x + nx * (o * W + jit), z = pts[i].z + nz * (o * W + jit);
      rPos.push(x, w.heightAt(x, z) + 0.04 + h + (mix >= 1 ? 0 : (r() - 0.5) * 0.02), z);
      if (w.groundColour) w.groundColour(x, z, gc); else gc.copy(DIRT);
      tc.copy(col).offsetHSL(0, 0, (r() - 0.5) * 0.06).lerp(gc, mix);
      rCol.push(tc.r, tc.g, tc.b);
    }
    if (i > 0) for (let j = 0; j < nX - 1; j++) { const p0 = (i - 1) * nX + j, p1 = p0 + 1, q0 = i * nX + j, q1 = q0 + 1; rIdx.push(p0, q0, p1, p1, q0, q1); }
  }
  const rg = new THREE.BufferGeometry();
  rg.setAttribute("position", new THREE.Float32BufferAttribute(rPos, 3)); rg.setAttribute("color", new THREE.Float32BufferAttribute(rCol, 3)); rg.setIndex(rIdx);
  rg.computeVertexNormals();
  if (rg.attributes.normal.getY(0) < 0) { const ix = rg.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } rg.computeVertexNormals(); }
  const roadM = new THREE.Mesh(rg, ROAD_MAT());
  roadM.receiveShadow = true; g.add(roadM);
  // a ring of stones for a fire, and a signpost with the name on it
  const y = w.heightAt(c.x, c.z), b = new Builder();
  for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2; b.box(0.35, 0.22, 0.3, c.x + Math.cos(a) * 0.9, y + 0.1, c.z + Math.sin(a) * 0.9, 0x6a665e, a); }
  const sx = c.road[c.road.length - 1][0], sz = c.road[c.road.length - 1][1];
  b.box(0.14, 2.4, 0.14, sx + 2.2, w.heightAt(sx + 2.2, sz) + 1.2, sz, 0x5a4230);
  g.add(b.build(MAT.rough));
  const cv = document.createElement("canvas"); cv.width = 256; cv.height = 64;
  const x2 = cv.getContext("2d"); x2.fillStyle = "#c8a878"; x2.fillRect(0, 0, 256, 64); x2.strokeStyle = "#3b2612"; x2.lineWidth = 4; x2.strokeRect(2, 2, 252, 60);
  x2.fillStyle = "#2a1a0c"; x2.font = "italic 30px Georgia, serif"; x2.textAlign = "center"; x2.textBaseline = "middle"; x2.fillText(c.name, 128, 34, 236);   // (a long name drawn narrower, not cut off at the sign's ends)
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.38, 0.05), [mat(0x7a5634), mat(0x7a5634), mat(0x7a5634), mat(0x7a5634), new THREE.MeshStandardMaterial({ map: tex }), new THREE.MeshStandardMaterial({ map: tex })]);
  sign.position.set(sx + 2.2, w.heightAt(sx + 2.2, sz) + 2.1, sz); sign.rotation.y = Math.atan2(c.x - sx, c.z - sz) + Math.PI / 2; g.add(sign);
  w.root.add(g);
  (town.colonyVis ??= []).push(g);
  town.colonyYard && town.colonyYard(c);
  w.colonies = town.S.colonies;
}
