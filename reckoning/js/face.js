// ===========================================================================
//  FORESTER: RECKONING — Copyright (c) 2026 Roan Fraese / DeadlyDog Productions
// ===========================================================================
// ---- a real face: for a person who has one made (models/<name>_head.glb, from tools/blender/mpfb_head.py — MakeHuman's
// CC0 head, its skin, eyes, brows, lashes, teeth and hair), that head in place of the one modelled with the body. It
// rides the body's own neck and head bones, the neck bending with the neck and the rest with the head; and it lives:
// the lids blink, now and then twice; the eyes go from one thing to another; the brows and mouth move a little at rest,
// and when she talks the mouth makes the shapes of speech. ----
import { THREE } from "./core.js";
import { MODELS, FACE, ensureModel, mergeRig } from "./models.js";

const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// each one's own colouring, as tools/blender/people.py has them; and what of their old head they keep (the magistrate's
// full-bottomed wig: nothing like it among MakeHuman's hair)
const CAST = {
  sister: { hair: 0x6e4c30 }, brother: { hair: 0x654428 }, father: { hair: 0x5a4a3c, beard: 0x5e5248, lines: 0.4 },
  jakob: { lines: 0.55, hair: 0xa69c90, beard: 0xb0a89c, drop: ["hair"], skin: [0.8, 0.8, 0.88], brows: 0x8a8070 },
  magistrate: { lines: 0.5, hair: 0xb4aea2, beard: 0xa8a296, drop: ["beard"], skin: [0.84, 0.82, 0.84] },
  watchman: { hair: 0x3a2a1e, beard: 0x3a2a1e }, albers: { lines: 0.45, hair: 0x8a8078, hatTrim: true },
};
// ---- the hair. MakeHuman's was a cap of a few hundred wide flat strips: a wig from any distance, a helmet near. In its
// place our own, grown from the scalp a lock at a time (tools/blender/hair.py), each lock a strip of drawn strands: the
// ways it was worn in 1683 — a man's own hair to the shoulder, or the full curled periwig; a labourer's cut at the ears;
// a woman's combed back and pinned in a knot, or under a cap. One file of them all, and one picture ----
const HAIRDO = { sister: "pinned", brother: "short", father: "wavy", jakob: "thin", magistrate: "curls", watchman: "long", albers: "hood" };
const SKULL = { pinned: 0.0205, hood: 0.0205 };   // (how far forward the crown of the head it was grown on sat: the men's 0.0066)
const hairOf = style => { const H = style && MODELS["faces/hair"]; if (!H) return null; let g = null; H.scene.traverse(o => { if (!g && o.isMesh && (o.name === style || (o.parent && o.parent.name === style))) g = o.geometry; }); return g; };
// (a crowd's: by who they are, and by chance)
function styleOf(c) {
  const k = hash(c.seed, 23); if (c.model === "warrior_braids") return "braids"; if (c.model === "warrior") return "scalp"; if (c.native) return c.f ? "pinned" : "long";
  if (c.f) return c.bonnet ? "hood" : "pinned";
  if (/janissary/.test(c.model)) return "crop"; if (/raider/.test(c.model)) return k < 0.6 ? "short" : "wavy"; if (/strelets|haiduk/.test(c.model)) return k < 0.5 ? "crop" : "short";
  if (satOf(c.hair) < 0.14 && lumOf(c.hair) > 0.3) return k < 0.55 ? "thin" : "long";
  if (/musketeer|watchman/.test(c.model)) return k < 0.45 ? "long" : k < 0.8 ? "wavy" : "short";
  return k < 0.3 ? "long" : k < 0.55 ? "wavy" : k < 0.88 ? "short" : "crop";
}
let STRANDS = null; const strandsTex = () => STRANDS || (STRANDS = new THREE.TextureLoader().load(FDIR + "hair_strands.png", t => { t.anisotropy = 4; }), STRANDS.flipY = false, STRANDS.wrapS = THREE.RepeatWrapping, STRANDS);
function strandShade(hex) {
  // (white hair's never paper: held down, or in the sun it burned out to one flat white)
  { const c = new THREE.Color(hex), m = Math.max(c.r, c.g, c.b); if (m > 0.42) hex = c.multiplyScalar((0.42 + (m - 0.42) * 0.25) / m).getHex(); }
  const m = new THREE.MeshStandardMaterial({ map: strandsTex(), alphaTest: 0.3, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.5 });
  m.color.set(hex ?? 0x5a3d25);
  m.onBeforeCompile = sh => {
    // (each strand its own light and dark; darker at the root and down in the depth of it)
    sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>", `vec4 hT = texture2D(map, vMapUv);
      // (far off the strands thin away to nothing in the smaller pictures: held as thick as they were)
      { vec2 tx = dFdx(vMapUv * vec2(512.0, 1024.0)), ty = dFdy(vMapUv * vec2(512.0, 1024.0)); hT.a *= 1.0 + max(0.0, 0.5 * log2(max(dot(tx, tx), dot(ty, ty)))) * 0.28; } diffuseColor.a *= min(1.0, hT.a);
      float hL = hT.r; diffuseColor.rgb *= (0.45 + hL * 1.25) * mix(0.72, 1.08, smoothstep(0.0, 0.45, vMapUv.y)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.1, 1.02, 0.9), smoothstep(0.5, 1.0, vMapUv.y) * 0.25);`)
      // (lit by the way the lock lies on the head, whichever side of the strip is seen)
      .replace("#include <normal_fragment_begin>", "float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;")
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = roughness + (0.5 - hL) * 0.35;")
      // (and light through and round it: no lock in the shade is black)
      .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
        reflectedLight.directDiffuse += diffuseColor.rgb * 0.05 * dot(reflectedLight.directDiffuse, vec3(0.333)); reflectedLight.directSpecular *= mix(vec3(0.8), diffuseColor.rgb * 3.0, 0.6);`);
  };
  m.customProgramCacheKey = () => "hairStrands"; m.userData.part = "hair"; return m;
}
// the skin's relief — pores, the fine creases, the lines of the brow — one map for every face (Mindfront's, the one CC0
// MakeHuman skin with a normal map; every MakeHuman skin is laid out the same, so it fits any of them)
let NRM = null;
const skinNormal = () => NRM || (NRM = new THREE.TextureLoader().load(new URL("../models/face_skin_nrm.jpg", import.meta.url).href, t => { t.anisotropy = 8; }));

function skinOf(scene) { let s = null; scene.traverse(o => { if (!s && o.isSkinnedMesh && /_skin$/.test(o.name) && !/hand/i.test(o.name)) s = o; }); return s; }

// the materials, shaded for what each is (the glTF carries only the colour)
function shade(part, src, opts) {
  const map = src.map || null; if (map) { map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; }
  if (part === "skin") {
    // (a living face: soft, a little oily at the nose and brow — see weatheredSkin, which the body's skin has too)
    const m = new THREE.MeshPhysicalMaterial({ map, normalMap: skinNormal(), normalScale: new THREE.Vector2(opts.lines ?? 0.2, -(opts.lines ?? 0.2)), roughness: 0.6, sheen: 0.3, sheenRoughness: 0.55, sheenColor: new THREE.Color(0.85, 0.45, 0.35), specularIntensity: 0.5 });
    m.color.setRGB(...(opts.skin || [0.9, 0.85, 0.83]));   // (out of doors in 1683: weathered, warmer than the scan's pale indoor skin)
    // (light into skin and out again a little way off, reddened: the edge of a shadow on a face soft and warm, never the
    //  grey of a lit statue's — a wrap of the light past the terminator, tinted blood-red, and the shade itself not grey)
    m.onBeforeCompile = sh => {
      sh.fragmentShader = sh.fragmentShader.replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
        { float l = dot(reflectedLight.directDiffuse, vec3(0.333));
          reflectedLight.directDiffuse += vec3(0.07, 0.022, 0.012) * l;
          reflectedLight.indirectDiffuse *= vec3(1.04, 0.98, 0.96); }`);
    };
    m.customProgramCacheKey = () => "faceSkin";
    m.userData.part = "skin"; return m;
  }
  if (part === "eyes") return Object.assign(new THREE.MeshPhysicalMaterial({ map, color: new THREE.Color(0.8, 0.82, 0.86), alphaTest: 0.5, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.03 }), { userData: { part: "eyesHead" } });   // (the cornea's clear in the texture: the iris under it, wet)
  // (a beard or moustache: locks of the same drawn strands as the hair, grown on this very face — see sculpt/beard.py)
  if (part.startsWith("beard") || part === "tash") { const m = strandShade(opts.beard ?? opts.hair); m.userData.part = "beard"; return m; }
  if (part === "hair") {
    // (in their own colour — dark, grey, white — the texture giving each strand's light and dark, not its colour)
    const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.35, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.6 });
    m.color.set(opts.hair ?? 0x5a3d25);
    m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>", `vec4 hT = texture2D(map, vMapUv);
      diffuseColor.rgb *= clamp(0.6 + dot(hT.rgb, vec3(0.299, 0.587, 0.114)) * 2.6, 0.5, 2.0); diffuseColor.a *= hT.a;`); };
    m.customProgramCacheKey = () => "hairTint"; return m;
  }
  if (part === "brows" || part === "lashes") {
    const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.25, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.7, depthWrite: part === "brows" });
    // (drawn in her hair's own colour, the texture giving only their shape: painted black, they were two black bars)
    m.color.set((part === "brows" && opts.brows) || opts.hair || 0x5a3d25).multiplyScalar(part === "lashes" ? 0.45 : 0.85).multiply(new THREE.Color(1, 0.93, 0.84));   // (a grey brow turned blue under the sky without a little warmth)
    m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>", "diffuseColor.a *= texture2D(map, vMapUv).a;"); };
    m.customProgramCacheKey = () => "browShape"; return m;
  }
  // (teeth ivory, not the sky's blue: in the shade of the mouth, dimmer than the face)
  return new THREE.MeshStandardMaterial({ map, roughness: part === "teeth" ? 0.35 : 0.45, color: part === "teeth" ? new THREE.Color(0.82, 0.76, 0.66) : new THREE.Color(0.85, 0.7, 0.68) });
}

// the neck where it goes into the clothes: MakeHuman's runs on into the tops of its shoulders and back, and is fuller
// behind than the coats' openings, so it stood out through them — in stepped patches where it was cut, in strips down
// the back where it was drawn in and flared, in a notch where it was pinched in above the collar. So the whole of it,
// shoulders and all (the head is cut well below the collar), is laid onto one smooth taper into the opening
// (measured on the neck itself, between the collar and the jaw: up at 1.53-1.57 it took in the underside of the jaw, and
//  the neck was made as thick as the jaw all the way down, the jawline gone and a fold under the chin)
const NECK_RING = [1.485, 1.51], COLLAR = 1.468, JAW = 1.515;
// (and the head set lower on a slimmer neck: MakeHuman's runs a hand's width from the collar to the jaw, and as thick as
//  the jaw nearly, so every one of them looked long and bull-necked. The head and all on it — hat, wig — come down
//  NECK_DROP, the neck between taking it up, and the neck drawn in by NECK_SLIM below the jaw)
const NECK_DROP = 0.018, NECK_SLIM = 0.9;
// (the neck's own width, measured up where nothing's been done to it: a woman's slighter than a man's)
function neckR(g, axis) {
  const p = g.attributes.position; let s = 0, k = 0;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > NECK_RING[0] && y < NECK_RING[1]) { const r = Math.hypot(p.getX(i) - axis[0], p.getZ(i) - axis[1]); if (r < 0.085) { s += r; k++; } } }   // (the neck only: MakeHuman's runs on into the tops of the shoulders at this height, and they made every neck too thick)
  return k ? s / k : 0.06;
}
// (the neck's own middle, front to back: the middle of the coat's opening is not it for all of them — old Jakob's head
//  sits well back over his shoulders, his neck 8 cm behind his collar's middle, and shaped about that, it was spread
//  into a hollow ring round nothing)
function neckZ(g, cx, fallback) {
  const p = g.attributes.position; let z0 = 9, z1 = -9;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > NECK_RING[0] && y < NECK_RING[1] && Math.abs(p.getX(i) - cx) < 0.045) { z0 = Math.min(z0, p.getZ(i)); z1 = Math.max(z1, p.getZ(i)); } }
  return z1 > z0 ? (z0 + z1) / 2 : fallback;
}
// (never narrower at the bottom than above — it was pinched in there, and from behind looked set on the collar, not
//  grown out of the shoulders — and never wider than a neck flaring into them, so none of it shows through the coat)
// (shaped about the neck's own middle above the collar, and about the coat's opening below it, where it has to stay
//  inside the coat: about the neck's middle there, set back, it came out through the backs of the coats in patches)
function neckTrim(g, axis, rn, below = axis) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > JAW + 0.012) continue;
    const b = sstep(COLLAR - 0.03, COLLAR + 0.005, y), cx = below[0] + (axis[0] - below[0]) * b, cz = below[1] + (axis[1] - below[1]) * b;
    const dx = p.getX(i) - cx, dz = p.getZ(i) - cz, r = Math.hypot(dx, dz); if (r < 1e-4) continue;
    // (above the collar the neck's own shape, only kept from bulging; under the jaw let go of altogether, so the jaw keeps
    //  its line)
    const up = y >= COLLAR - 0.018, free = Math.max(0, Math.min(1, (y - JAW) / 0.012)),
      rmax = up ? rn * (1.06 + free * 2) : Math.min(rn * 0.95, 0.045 + Math.max(0, y - 1.43) * 1.2), rmin = up ? rn * 0.9 * (1 - free) : 0;
    const t = Math.min(rmax, Math.max(rmin, r)); if (t === r) continue;
    const f = t / r; p.setX(i, cx + dx * f); p.setZ(i, cz + dz * f); }
}

// (the shoulders and breast the head's own skin runs on into kept under the clothes that lie over them: any of it
// outside the nearest cloth, or a hair's breadth under it, moved in along the cloth's own facing)
// (a man bare to the waist: his own breast and arms, sculpted, in place of the head's cut shoulders)
const bareBody = o => { if (o.userData.bareBody === undefined) { const p = o.geometry.attributes.position; let lo = 9; for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < 0.1) lo = Math.min(lo, p.getY(i)); o.userData.bareBody = lo < 1.0; } return o.userData.bareBody; };
function underClothes(scene, pos) {
  let top = 1.515, body = false; const C = [], g = 0.0095; scene.traverse(o => { if (!o.isMesh || o.userData.made !== 2 || !o.visible || !(/_(coat|linen|vest)$/.test(o.name) || /_skin_c$/.test(o.name) && bareBody(o) && (top = 1.492, body = true))) return;
    const p = o.geometry.attributes.position, n = o.geometry.attributes.normal; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > 1.33 && y < 1.5 && Math.abs(p.getX(i)) < 0.2 && p.getX(i) * n.getX(i) + (y - 1.3) * n.getY(i) + p.getZ(i) * n.getZ(i) > 0.02) C.push(p.getX(i), y, p.getZ(i), n.getX(i), n.getY(i), n.getZ(i)); } });
  // (the cloth's points filed by 2.5 cm cells)
  const S = 0.025, M = new Map(), K = (x, y, z) => ((x + 64) * 256 + (y + 64)) * 256 + (z + 64); for (let k = 0; k < C.length; k += 6) { const c = K(Math.floor(C[k] / S), Math.floor(C[k + 1] / S), Math.floor(C[k + 2] / S)); const a = M.get(c); if (a) a.push(k); else M.set(c, [k]); }
  for (let i = 0; i < pos.count; i++) { if (pos.getY(i) > top) continue;
    for (let it = 0; it < 2; it++) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), a = Math.floor(x / S), b = Math.floor(y / S), c = Math.floor(z / S); let bd = 0.0012, bk = -1;
      for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (let w = -1; w <= 1; w++) { const L = M.get(K(a + u, b + v, c + w)); if (L) for (const k of L) { const d = (C[k] - x) ** 2 + (C[k + 1] - y) ** 2 + (C[k + 2] - z) ** 2; if (d < bd) { bd = d; bk = k; } } }
      if (bk < 0) break; const s = (x - C[bk]) * C[bk + 3] + (y - C[bk + 1]) * C[bk + 4] + (z - C[bk + 2]) * C[bk + 5]; if (s <= -g) break; const out = sstep(0.068, 0.084, Math.hypot(x, z)) * sstep(0, -0.02, z), m = (s + g) * (body ? sstep(0.05, 0.064, Math.hypot(x, z)) : Math.max(1 - sstep(1.445, 1.475, y), out * (1 - sstep(top - 0.008, top, y)))); pos.setXYZ(i, x - C[bk + 3] * m, y - C[bk + 4] * m, z - C[bk + 5] * m); } }
}
// (a bare body's own neck, met by the head's: the body's drawn onto it all the way round, and the head's ends just inside)
function joinNeck(o, pos, g, ax) {
  const NA = 48, Y0 = 1.46, NY = 7, R = new Float32Array(NA * NY), bin = (x, z) => ((Math.round(Math.atan2(x, z) / 6.2832 * NA) % NA) + NA) % NA, polar = (p, i) => [p.getX(i) - ax[0], p.getZ(i) - ax[1]];
  const C = new Float32Array(NA * NY);
  for (let i = 0; i < pos.count; i++) { const y = pos.getY(i), [x, z] = polar(pos, i), r = Math.hypot(x, z); if (r > 0.088 || r < 0.035) continue; const b = (y - Y0) / 0.01, a = bin(x, z); for (let k = Math.max(0, Math.ceil(b - 1)); k <= Math.min(NY - 1, b + 1); k++) for (let q = -2; q <= 2; q++) { const c = ((a + q + NA) % NA) * NY + k, w = (1.05 - Math.abs(k - b)) * (3 - Math.abs(q)); R[c] += r * w; C[c] += w; } }
  for (let i = 0; i < R.length; i++) if (C[i]) R[i] /= C[i];
  for (let k = 0; k < NY; k++) for (let a = 0; a < NA; a++) if (!R[a * NY + k]) { let m = 0; for (let q = 1; q < 8 && !m; q++) m = R[((a + q) % NA) * NY + k] || R[((a - q + NA) % NA) * NY + k]; R[a * NY + k] = m || 0.06; }
  // (evened round and up, so the joint runs smooth)
  for (let t = 0; t < 3; t++) { const S = R.slice(); for (let a = 0; a < NA; a++) for (let k = 0; k < NY; k++) R[a * NY + k] = (S[a * NY + k] * 2 + S[((a + 1) % NA) * NY + k] + S[((a - 1 + NA) % NA) * NY + k]) / 4; }
  const at = (x, z, y) => { const u = (Math.atan2(x, z) / 6.2832 + 1) * NA, a = Math.floor(u), f = u - a, v = Math.max(0, Math.min(NY - 1.001, (y - Y0) / 0.01)), k = Math.floor(v), h = v - k, q = (i, j) => R[(i % NA) * NY + j]; return (q(a, k) * (1 - f) + q(a + 1, k) * f) * (1 - h) + (q(a, k + 1) * (1 - f) + q(a + 1, k + 1) * f) * h; };
  const b = o.geometry.clone(), p = b.attributes.position, n0 = b.attributes.normal.clone();
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < 1.43) continue; const [x, z] = polar(p, i), r = Math.hypot(x, z); if (r < 1e-4 || r > 0.16) continue; const t = sstep(1.43, 1.478, y), k = 1 + (at(x, z, Math.max(y, 1.478)) * (0.996 - 0.03 * sstep(1.479, 1.49, y)) / r - 1) * t; p.setX(i, ax[0] + x * k); p.setZ(i, ax[1] + z * k); }
  b.computeVertexNormals(); for (let i = 0; i < p.count; i++) if (p.getY(i) < 1.42) b.attributes.normal.setXYZ(i, n0.getX(i), n0.getY(i), n0.getZ(i)); o.geometry = b;
  if (g.index) { const ix = g.index.array, kept = [], off = i => { const y = pos.getY(i), [x, z] = polar(pos, i); return y < 1.468 || y < 1.49 && Math.hypot(x, z) > 0.095; }; for (let t = 0; t < ix.length; t += 3) if (!off(ix[t]) && !off(ix[t + 1]) && !off(ix[t + 2])) kept.push(ix[t], ix[t + 1], ix[t + 2]); g.setIndex(kept); }
  for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); if (y > 1.535) continue; const [x, z] = polar(pos, i), r = Math.hypot(x, z), c = Math.min(r, at(x, z, y)), m = y > 1.489 ? c + (r - c) * sstep(1.505, 1.535, y) : c * (1 - 0.07 * sstep(1.489, 1.474, y)); if (r > 1e-4) { pos.setX(i, ax[0] + x * m / r); pos.setZ(i, ax[1] + z * m / r); } }
}
// the breast and arms an open collar or a short sleeve leaves bare: the face's own skin carried on over them, each point
// taking its colour from the nearest of the neck's, so there's no seam where the one leaves off
function bareSkin(o, head, under) {
  const g = o.geometry.clone(), p = g.attributes.position, q = head.geometry.attributes.position, u = head.geometry.attributes.uv; if (!u) return;
  const low = []; for (let i = 0; i < q.count; i++) { const y = q.getY(i); if (y > 1.385 && y < 1.46 && Math.abs(q.getX(i)) < 0.1) low.push(i); }
  if (!low.length) return; const uv = new Float32Array(p.count * 2);
  // (a bare forearm takes its colour from the wrist it runs on to)
  const W = { 1: [], "-1": [] }; if (under) under.traverse(h => { if (!h.isMesh || !/_handrest[LR]_skin$/.test(h.name) || !h.geometry.attributes.uv) return; const a = h.geometry.attributes.position, c = h.geometry.attributes.uv; let hi = -9; for (let i = 0; i < a.count; i++) hi = Math.max(hi, a.getY(i)); for (let i = 0; i < a.count; i++) if (a.getY(i) > hi - 0.03) W[Math.sign(a.getX(i))].push([a.getX(i), a.getY(i), a.getZ(i), c.getX(i), c.getY(i)]); });
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = Math.max(1.4, p.getY(i)), z = p.getZ(i), arm = Math.abs(x) > 0.14; let b = low[0], bd = 9;
    // (a bare back and breast: one stretch of skin from the neck down and out to the arms, no edge where one part's picture stops)
    if (bareBody(o)) { const X = Math.max(-0.07, Math.min(0.07, x * 0.5)), Y = 1.385 + 0.075 * sstep(1.2, 1.5, p.getY(i)); for (const k of low) { const d = (q.getX(k) - X) ** 2 + (q.getY(k) - Y) ** 2 + 0.15 * (q.getZ(k) - z) ** 2; if (d < bd) { bd = d; b = k; } } uv[i * 2] = u.getX(b); uv[i * 2 + 1] = u.getY(b); continue; }
    if (arm && p.getY(i) < 1.25 && !bareBody(o) && W[Math.sign(x)].length) { let h = null; for (const q of W[Math.sign(x)]) { const d = (q[0] - x) ** 2 + (q[2] - z) ** 2; if (d < bd) { bd = d; h = q; } } uv[i * 2] = h[3]; uv[i * 2 + 1] = h[4]; continue; }
    for (const k of low) { const d = arm ? Math.abs(q.getX(k) - Math.sign(x) * 0.05) + Math.abs(q.getY(k) - 1.41) + (q.getZ(k) < 0.03 ? 1 : 0) : (q.getX(k) - x) ** 2 + (q.getY(k) - y) ** 2 + (q.getZ(k) - z) ** 2; if (d < bd) { bd = d; b = k; } }
    uv[i * 2] = u.getX(b); uv[i * 2 + 1] = u.getY(b); }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); if (!bareBody(o)) g.deleteAttribute("color"); else { const c = g.attributes.color, mx = [0, 0, 0]; for (let i = 0; i < c.count; i++) for (let k = 0; k < 3; k++) mx[k] = Math.max(mx[k], c.getComponent(i, k));   // (only its light and dark: the colour's the picture's)
      const q = new Float32Array(c.count * 3); for (let i = 0; i < c.count; i++) for (let k = 0; k < 3; k++) q[i * 3 + k] = c.getComponent(i, k) / (mx[k] || 1); g.setAttribute("color", new THREE.BufferAttribute(q, 3)); } if (under && !bareBody(o)) underClothes(under, p); o.geometry = g;
}

// (the sculpted body's own shading — the hollows between the muscles — over the face's skin)
const BODIED = new Map();
function ofBody(o, m) { if (!/_skin_c$/.test(o.name) || !bareBody(o)) return m; let b = BODIED.get(m.uuid); if (!b) { b = m.clone(); b.onBeforeCompile = m.onBeforeCompile; b.customProgramCacheKey = () => m.customProgramCacheKey() + "B"; b.vertexColors = true; BODIED.set(m.uuid, b); } return b; }
const bareParts = scene => { const L = []; scene.traverse(o => { if (o.isMesh && (/_skin_c$/.test(o.name) || /_hand(rest|grip)[LR]_skin$/.test(o.name)) && o.geometry.attributes.uv) L.push(o); }); return L; };
// (made at once: the cast's; see fitSteps for a crowd face's, a stage a frame)
export function fitHead(P, key, opts = {}) { const g = fitSteps(P, key, opts); let r; while (!(r = g.next()).done); return r.value; }
function* fitSteps(P, key, opts = {}) {
  // (opts.headModel and opts.cfg: a crowd face — see crowdFace below — in place of the cast's own)
  const H = opts.headModel || MODELS[key + "_head"], scene = P.modelScene; if (!H || !scene) return false;
  const old = skinOf(scene); if (!old) return false;
  const bones = old.skeleton.bones, bi = n => bones.findIndex(b => b.name === n);
  const iHead = bi("head"), iNeck = bi("neck"), iChest = bi("chest"); if (iHead < 0 || iNeck < 0) return false;
  // (where the neck bone and the head bone stand, in the model's own frame: the neck bends below, the head turns above)
  scene.updateMatrixWorld(true);
  const toM = b => new THREE.Vector3().setFromMatrixPosition(old.skeleton.boneInverses[bones.indexOf(b)].clone().invert()).applyMatrix4(old.bindMatrix.clone().invert());   // (bindMatrixInverse is where the man stands in the world, not where he was bound: the necks of a crowd all turned in one piece with the head)
  const yNeck = toM(bones[iNeck]).y, yHead = toM(bones[iHead]).y;
  // (the top of the body under the clothes, which rose round the old, thicker neck, brought down inside the collar: it
  //  showed round the new one as a grey dome)
  scene.traverse(o => { if (o.isMesh && /_body(_\d+)?$/.test(o.name) && o.material && o.material.userData.part === "skin") { const g = o.geometry.clone(), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 1.44) p.setXYZ(i, p.getX(i) * 0.6, 1.44, p.getZ(i) * 0.6); g.computeVertexNormals(); o.geometry = g; } });
  // (and the linen at the throat and the coat's collar, cut for that thicker neck, drawn in round the new one: they stood
  //  off it like a grey stovepipe)
  let collarC = null; const rims = [];
  scene.traverse(o => { if (!o.isMesh || !o.material || /_head_/.test(o.name)) return; const part = o.material.userData.part;
    if (!/^(linen|coat|vest|shirt|collar)$/.test(part || "")) return;
    // (a feather in a hat is the same white stuff: let be, or it was drawn down to the throat and hung there in the air)
    o.geometry.computeBoundingBox(); if (o.geometry.boundingBox.min.y > 1.6) return;
    // (both faces drawn: past the new, slighter neck you looked into the opening and saw the sky through the coat)
    o.material.side = THREE.DoubleSide;
    const own = o.userData.made === 2;   // (cut for this neck already: left as it was made)
    const g = o.geometry.clone(), p = g.attributes.position; let cx = 0, cz = 0, k = 0;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 1.43) { cx += p.getX(i); cz += p.getZ(i); k++; }
    if (!k) return; cx /= k; cz /= k;
    if (!own) for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y <= 1.4) continue; const t = sstep(1.4, 1.5, y), f = 1 - 0.3 * t;
      p.setX(i, cx + (p.getX(i) - cx) * f); p.setZ(i, cz + (p.getZ(i) - cz) * f);
      // (and its edge stood up round the neck a little higher, as a collar sits: brought down to 1.475, the neck showed
      //  long above it — a hand's width of throat under a short head)
      const y2 = Math.min(y, 1.475), rr = Math.hypot(p.getX(i) - cx, p.getZ(i) - cz);
      p.setY(i, y2 + 0.02 * sstep(1.43, 1.475, y2) * (1 - sstep(0.1, 0.16, rr))); }
    // (the opening's middle: the middle of its rim's extent, not the mean of its points — a coat open down the front has
    //  them all behind, and the neck was centred too far back)
    if (part === "coat" || !collarC) { let x0 = 9, x1 = -9, z0 = 9, z1 = -9;
      for (let i = 0; i < p.count; i++) if (p.getY(i) > 1.465) { x0 = Math.min(x0, p.getX(i)); x1 = Math.max(x1, p.getX(i)); z0 = Math.min(z0, p.getZ(i)); z1 = Math.max(z1, p.getZ(i)); }
      if (x1 > x0) collarC = [(x0 + x1) / 2, (z0 + z1) / 2]; }
    if (!own) g.computeVertexNormals(); g.computeBoundingSphere(); o.geometry = g; rims.push([g, part, o.name, own]); });
  yield;
  // the old head away (its skin, eyes, irises and hair), the new one on its bones
  const C = opts.cfg || CAST[key] || {}; opts = { hair: C.hair, beard: C.beard, skin: C.skin, brows: C.brows, lines: C.lines, ...Object.fromEntries(Object.entries(opts).filter(([, v]) => v != null)) };
  const keep = new Set(C.keep || []);
  // (what of the new head is left off: hair a cap or a bonnet sits close over would come through it — Jakob's grey crop,
  //  Frau Albers' bun — and the magistrate's curled moustache read, beside his old wig, as a black hook at the nose)
  const drop = new Set(C.drop || []);
  // (hair a close cap or bonnet sits over kept only below its edge: whole, it came through — Jakob's crop, Frau Albers'
  //  bun — and left off altogether, the nape of the skin, painted for hair to lie over, showed bare in dark patches)
  let hatLine = null;
  if (opts.hat && C.hatTrim) scene.traverse(o => { if (o.isMesh && /_hat$/.test(o.name) && o.visible) { o.geometry.computeBoundingBox(); hatLine = Math.min(hatLine ?? 9, o.geometry.boundingBox.min.y + 0.03); } });
  // (a bonnet's back, cut to hang inside the old neck, came out through the fuller nape of the new one in dark spots:
  //  what of it hangs below the ears drawn in, out of sight)
  if (opts.hat === "bonnet") scene.traverse(o => { if (!o.isMesh || !/_hat$/.test(o.name) || o.userData.made === 2) return; const g = o.geometry.clone(), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i), z = p.getZ(i); if (y > 1.63) continue;
      // (and its ties, which ran through her throat under the chin)
      if (z > -0.01) { if (y < 1.56) { const f = 0.55; p.setX(i, p.getX(i) * f); p.setZ(i, z * f); } continue; }
      const f = 1 - 0.35 * sstep(1.63, 1.55, y); p.setX(i, p.getX(i) * f); p.setZ(i, z * f); }
    o.geometry = g; });
  // (what of a soldier's hat hung at the throat, cut for the old thick neck, lay half in the new one: a torn black band under the jaw)
  scene.traverse(o => { if (!o.isMesh || !/_hat$/.test(o.name) || o.userData.made === 2 || opts.hat === "bonnet" || !o.geometry.index) return; const p = o.geometry.attributes.position, ix = o.geometry.index.array, low = i => p.getY(i) < 1.57 && Math.hypot(p.getX(i), p.getZ(i)) < 0.13, k = []; for (let t = 0; t < ix.length; t += 3) if (!(low(ix[t]) || low(ix[t + 1]) || low(ix[t + 2]))) k.push(ix[t], ix[t + 1], ix[t + 2]); if (k.length < ix.length) { const g = o.geometry.clone(); g.setIndex(k); o.geometry = g; } });
  // (an old wig kept carries the old beard in the same mesh: its triangles over the face taken out, or the old beard showed
  //  through the new face in grey patches)
  scene.traverse(o => { if (!o.isMesh || !keep.has((/_(hair)$/.exec(o.name) || [])[1]) || !o.geometry.index) return;
    const g = o.geometry.clone(), p = g.attributes.position, ix = g.index.array, out = [];
    const face = i => Math.abs(p.getX(i)) < 0.085 && p.getZ(i) > 0.0 && p.getY(i) < 1.66;
    for (let t = 0; t < ix.length; t += 3) if (!face(ix[t]) && !face(ix[t + 1]) && !face(ix[t + 2])) out.push(ix[t], ix[t + 1], ix[t + 2]);
    g.setIndex(out); o.geometry = g; });
  // (a head set well back of its collar brought forward over it: old Jakob's sat 8 cm behind his, and his neck ran back
//  from his collar to it, the sky showing under his beard)
  let headDZ = 0;
  { let sk = null; H.scene.traverse(o => { if (o.isMesh && /_head_skin$/.test(o.name)) sk = o.geometry; });
    const c0 = collarC || [0, 0], off = sk ? c0[1] - neckZ(sk, c0[0], c0[1]) : 0;
    if (Math.abs(off) > 0.03) headDZ = off - Math.sign(off) * 0.02; }
  const moveAt = (p, i) => { const y = p.getY(i), k = sstep(COLLAR, JAW + 0.01, y); p.setY(i, y - NECK_DROP * k); };
  // (the whole of it, neck and all, as one: bent forward above the collar only, the nape trailed back behind in a fin)
  const shiftZ = g => { if (headDZ) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + headDZ); } };
  // (the hat, and any old wig kept, come down with the head)
  scene.traverse(o => { if (!o.isMesh || !(/_hat$/.test(o.name) || /^trim_/.test(o.name) || keep.has((/_(hair)$/.exec(o.name) || [])[1]))) return;
    const g = o.geometry.clone(), p = g.attributes.position; if (/_hat$/.test(o.name)) shiftZ(g); for (let i = 0; i < p.count; i++) moveAt(p, i);
    g.computeBoundingBox(); g.computeBoundingSphere(); o.geometry = g; });
  if (hatLine != null) hatLine -= NECK_DROP;
  if (!opts.hidden) scene.traverse(o => { const m = o.isMesh && /_(skin|eyes|iris|hair|beard|tash)$/.exec(o.name); if (m && !/hand/i.test(o.name) && !keep.has(m[1])) o.visible = false; });
  let neckAx = null, bare = null; scene.traverse(o => { if (o.isMesh && /_skin_c$/.test(o.name)) bare = o; });
  const face = { meshes: [], keyed: [], eyes: null, t: Math.random() * 10, blink: 2 + Math.random() * 3, blinkT: -1, look: new THREE.Vector2(), lookTo: new THREE.Vector2(), lookT: 1, talk: 0, vis: 0 };
  if (opts.track) opts.track.face = face;
  let parts = []; H.scene.traverse(o => { if (o.isMesh) parts.push(o); });
  const own = hairOf(C.hairdo || HAIRDO[key]);
  if (own) { let z = 0, k = 0; const sk = parts.find(o => /_head_skin$/.test(o.name)), q = sk && sk.geometry.attributes.position; if (q) for (let i = 0; i < q.count; i++) if (q.getY(i) > 1.72) { z += q.getZ(i); k++; }
    const g = own.clone(), p = g.attributes.position, dz = k ? z / k - (SKULL[C.hairdo || HAIRDO[key]] ?? 0.0066) : 0; if (dz) for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + dz);
    drop.delete("hair"); parts = parts.filter(o => !/_head_hair$/.test(o.name)); parts.push({ name: key + "_head_hair", geometry: g, material: { name: "hair_hair" }, made: true }); }
  // (a hat's lower edge on the head, all the way round: hair above it left off — not the brim's, out past the head)
  let hatted = false; scene.traverse(o => { if (o.isMesh && o.visible && /_hat$/.test(o.name)) hatted = true; });
  let under = null, underR = null, skullR = null, hz = 0; if (own && hatted && !/^(hood|braids|scalp)$/.test(C.hairdo || HAIRDO[key])) { const sk = parts.find(o => /_head_skin$/.test(o.name)).geometry.attributes.position; let cz = 0, k = 0; for (let i = 0; i < sk.count; i++) if (sk.getY(i) > 1.68) { cz += sk.getZ(i); k++; } hz = cz = cz / (k || 1) + headDZ;
    const NA = 24, e = new Float32Array(NA).fill(9), er = new Float32Array(NA);
    // (the head's own width, by angle and height: a hat's lining drawn inside it is no edge, and hair is never drawn in under the scalp)
    const SR = new Float32Array(NA * 40); for (let i = 0; i < sk.count; i++) { const x = sk.getX(i), z = sk.getZ(i) + headDZ - cz, b = Math.floor((sk.getY(i) - NECK_DROP - 1.4) / 0.01); if (b < 0 || b > 39) continue; const a = (Math.round(Math.atan2(x, z) / 6.2832 * NA) + NA) % NA; for (const aa of [a, (a + 1) % NA, (a + NA - 1) % NA]) for (const bb of [b - 1, b, b + 1]) if (bb >= 0 && bb < 40) SR[aa * 40 + bb] = Math.max(SR[aa * 40 + bb], Math.hypot(x, z)); }
    skullR = (x, y, z) => { const b = Math.floor((y - 1.4) / 0.01); return b < 0 || b > 39 ? 0 : SR[((Math.round(Math.atan2(x, z - cz) / 6.2832 * NA) + NA) % NA) * 40 + b]; }; scene.traverse(o => { if (!o.isMesh || !o.visible || !/_hat$/.test(o.name)) return; const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i) - cz, r = Math.hypot(x, z); if (r < 0.06 || r > 0.122 || r < skullR(x, p.getY(i), p.getZ(i)) - 0.014) continue; const a = (Math.round(Math.atan2(x, z) / 6.2832 * NA) + NA) % NA; if (p.getY(i) < e[a]) { e[a] = p.getY(i); er[a] = r; } } });
    const med = [...e].filter(v => v < 9).sort((a, b) => a - b)[Math.floor(NA * 0.3)] ?? 9; under = (x, z) => { const a = Math.atan2(x, z - cz) / 6.2832 * NA + NA, i = Math.floor(a), f = a - i, v = j => { const w = e[j % NA]; return w < 9 ? w : med; }; return v(i) * (1 - f) + v(i + 1) * f; };
    // (how wide the hat is there: the hair comes out from inside it, not from beside it)
    const mr = [...er].filter(v => v > 0).sort((a, b) => a - b)[Math.floor(NA * 0.5)] ?? 0.1; underR = (x, z) => { const a = Math.atan2(x, z - cz) / 6.2832 * NA + NA, i = Math.floor(a), f = a - i, v = j => er[j % NA] || mr; return v(i) * (1 - f) + v(i + 1) * f; }; }
  for (const o of parts) {
    yield;
    const part = (o.name.match(/_head_(\w+)$/) || [, (o.material.name || "").split("_").pop()])[1];
    if (drop.has(part)) continue;
    const g = o.geometry.clone(), pos = g.attributes.position, n = pos.count;
    shiftZ(g);
    // (the teeth and tongue drawn in a little: MakeHuman's are cut for its middling jaw, and through a slighter one — the
    //  brother's — the gums showed pink at the chin)
    if (part === "teeth" || part === "tongue") { g.computeBoundingBox(); const c = g.boundingBox.getCenter(new THREE.Vector3());
      for (let i = 0; i < n; i++) pos.setXYZ(i, c.x + (pos.getX(i) - c.x) * 0.9, c.y + (pos.getY(i) - c.y) * 0.92, c.z + (pos.getZ(i) - c.z) * 0.95 - 0.003); }
    if (part === "skin") { const c0 = collarC || [0, 0], ax = [c0[0], neckZ(g, c0[0], c0[1])], rn0 = neckR(g, ax);
      // (open at the throat: the whole neck and the top of the breast kept as MakeHuman has them, the rest of the breast
      //  below carried on in the same skin — see bareSkin)
      if (!bare) neckTrim(g, ax, rn0, c0); neckAx = ax;
      for (let i = 0; i < n; i++) { const y = pos.getY(i); if (y > JAW + 0.016) continue; const k = 1 - (1 - NECK_SLIM) * (1 - sstep(JAW - 0.004, JAW + 0.016, y)) * (bare ? sstep(1.42, 1.48, y) : 1);
        pos.setX(i, ax[0] + (pos.getX(i) - ax[0]) * k); pos.setZ(i, ax[1] + (pos.getZ(i) - ax[1]) * k); }
      const rn = rn0 * NECK_SLIM;
      // (and the coat's top edge, which curled in to where the old neck was, opened out to sit on the new one: it sank
      //  inside it, and from behind the neck stood up out of a hole)
      // (each layer its own few millimetres out, shirt under waistcoat under coat: at one radius they fought through each
      //  other, a flicker of dark scraps and skin round the back of the collar)
      const LAYER = { linen: 1.01, shirt: 1.01, collar: 1.03, vest: 1.05, coat: 1.08 };
      // (and under a coat of its own, the body's own coat-top tucked inside the neck, out of sight: its collar showed as a
      //  dark tooth through the coat's)
      const outer = rims.some(([, cp, cn]) => cp === "coat" && !/_body/.test(cn));
      for (const [cg, cpart, cname, own] of rims) { if (own) continue; const q = cg.attributes.position; let moved = false, tuck = outer && cpart === "coat" && /_body/.test(cname);
        const lk = (LAYER[cpart] || 1.06) + (cpart === "coat" && !/_body/.test(cname) ? 0.03 : 0);
        if (tuck) { for (let i = 0; i < q.count; i++) { const y = q.getY(i); if (y < 1.468) continue; const dx = q.getX(i) - ax[0], dz = q.getZ(i) - ax[1], r = Math.hypot(dx, dz), t = rn * 0.9;
          if (r > t) { q.setX(i, ax[0] + dx * t / r); q.setZ(i, ax[1] + dz * t / r); moved = true; } }
        }
        for (let i = 0; i < q.count; i++) { const y = q.getY(i); if (y < 1.45) continue;
          if (tuck && y >= 1.468) continue; const dx = q.getX(i) - ax[0], dz = q.getZ(i) - ax[1], r = Math.hypot(dx, dz), want = rn * (tuck ? 1.05 : lk);
          if (r < 1e-4 || r >= want) continue; q.setX(i, ax[0] + dx * want / r); q.setZ(i, ax[1] + dz * want / r); moved = true; }
        if (moved) { cg.computeVertexNormals(); cg.computeBoundingSphere(); } } }
    for (let i = 0; i < n; i++) moveAt(pos, i);
    if (part === "skin" && bare) { if (bareBody(bare)) joinNeck(bare, pos, g, neckAx); else underClothes(scene, pos); }
    // (and drawn in a little where the collar stands against it behind)
    if (part === "skin" && neckAx && !(bare && bareBody(bare))) for (let i = 0; i < n; i++) { const y = pos.getY(i), dz = pos.getZ(i) - neckAx[1]; if (y > 1.492 || dz > 0.01) continue; const k = 1 - 0.07 * sstep(1.492, 1.472, y) * sstep(0.01, -0.02, dz); pos.setX(i, neckAx[0] + (pos.getX(i) - neckAx[0]) * k); pos.setZ(i, neckAx[1] + dz * k); }
    // (the back of the neck ends inside the collar: what ran on below it, over a bowed back, came out through the coat in a sliver)
    if (part === "skin" && !bare && g.index && neckAx) { const ix = g.index.array, kept = [], off = i => pos.getY(i) < 1.445 && pos.getZ(i) < neckAx[1] - 0.01; for (let t = 0; t < ix.length; t += 3) if (!off(ix[t]) && !off(ix[t + 1]) && !off(ix[t + 2])) kept.push(ix[t], ix[t + 1], ix[t + 2]); g.setIndex(kept); }
    if (o.made && under) for (let i = 0; i < n; i++) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), d = under(x, z) + 0.012 - y; if (d < -0.004 || d > 0.075) continue;
      const r = Math.hypot(x, z - hz), lim = Math.max(underR(x, z) - 0.004, skullR(x, y, z) + 0.005); if (r <= lim) continue; const t = 1 - sstep(0.008, 0.075, d), k = 1 - (1 - lim / r) * t; pos.setX(i, x * k); pos.setZ(i, hz + (z - hz) * k); }
    if (o.made && under && g.index) { const ix = g.index.array, kept = [], low = i => pos.getY(i) < under(pos.getX(i), pos.getZ(i)) + 0.012 && !brow[i];
      // (and the locks that fell over the brow, put back under the hat: a lock at a time, wherever any of it hangs there)
      const brow = new Uint8Array(n), lk = new Int32Array(n).map((_, i) => i), fd = i => { while (lk[i] !== i) i = lk[i] = lk[lk[i]]; return i; };
      for (let t = 0; t < ix.length; t += 3) { const a = fd(ix[t]); lk[fd(ix[t + 1])] = a; lk[fd(ix[t + 2])] = a; }
      for (let i = 0; i < n; i++) if (Math.abs(pos.getX(i)) < 0.058 && pos.getZ(i) > hz + 0.05 && pos.getY(i) < 1.69) brow[fd(i)] = 1; for (let i = 0; i < n; i++) brow[i] = brow[fd(i)];
      // (and a lock all but its very end under the hat left off whole: the ends by themselves hung in the air behind the neck)
      const all = new Uint16Array(n), out = new Uint16Array(n), dn = new Float32Array(n); for (let i = 0; i < n; i++) { const k = fd(i); all[k]++; if (low(i)) { out[k]++; dn[k] = Math.max(dn[k], under(pos.getX(i), pos.getZ(i)) - pos.getY(i)); } }
      for (let t = 0; t < ix.length; t += 3) { const k = fd(ix[t]); if ((out[k] >= all[k] * 0.42 || dn[k] > 0.05) && low(ix[t]) && low(ix[t + 1]) && low(ix[t + 2])) kept.push(ix[t], ix[t + 1], ix[t + 2]); }
      g.setIndex(kept); }
    else if (part === "hair" && !o.made && hatLine != null && g.index) { const ix = g.index.array, kept = [], low = i => pos.getY(i) < hatLine;
      for (let t = 0; t < ix.length; t += 3) if (low(ix[t]) && low(ix[t + 1]) && low(ix[t + 2])) kept.push(ix[t], ix[t + 1], ix[t + 2]);
      g.setIndex(kept); }
    const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), jawC = part === "skin" && neckAx ? [neckAx[0], neckAx[1], 0.06] : null;
    for (let i = 0; i < n; i++) {
      const y = pos.getY(i); let w = sstep(yNeck + 0.02, yHead + 0.02, y);
      // (the head turns as one: what grows on it or lies in it — beard, moustache, teeth — goes wholly with it, and so does
      //  the jaw, which stands out past the neck; the skin twists in the neck itself. By height alone the lower half of a
      //  beard stayed behind with the neck when he looked aside, and swept across his chest off one side of his jaw. Long
      //  hair goes with the head too, only its ends lying where they fell on the shoulders)
      if (part === "hair") w = C.hairdo === "braids" ? sstep(1.47, 1.585, y) : Math.max(w, 0.45 + 0.55 * sstep(1.4, 1.5, y));   // (a plait lies on the breast and stays there)
      else if (part !== "skin") w = 1;
      else if (jawC) { const dx = pos.getX(i) - jawC[0], dz = pos.getZ(i) - jawC[1], r = Math.hypot(dx, dz) / jawC[2]; w = Math.max(w, sstep(JAW - NECK_DROP - 0.022, JAW - NECK_DROP + 0.008, y) * sstep(0.92, 1.18, r) * sstep(-0.35, 0.15, dz / jawC[2])); }
      si[i * 4] = iHead; si[i * 4 + 1] = iNeck; sw[i * 4] = w; sw[i * 4 + 1] = 1 - w;
      // (and what of it lies on the shoulders and breast goes with them, as the clothes over it do)
      if (iChest >= 0 && bare) { const c = (1 - w) * (1 - sstep(1.425, 1.475, pos.getY(i))); si[i * 4 + 2] = iChest; sw[i * 4 + 2] = c; sw[i * 4 + 1] -= c; }
    }
    g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(sw, 4));
    const m = new THREE.SkinnedMesh(g, o.made && !opts.shade ? strandShade(opts.hair) : (opts.shade || shade)(part, o.material, opts));
    m.name = `${key}_head_${part}`; m.userData.noMerge = true; m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true;
    if (o.morphTargetDictionary) { m.morphTargetDictionary = { ...o.morphTargetDictionary }; m.morphTargetInfluences = new Array(o.morphTargetInfluences.length).fill(0); face.keyed.push(m); }
    old.parent.add(m); m.bind(old.skeleton, old.bindMatrix); if (opts.hidden) m.visible = false;
    face.meshes.push(m);
    if (part === "skin" && bare) bareSkin(bare, m, scene);
    // (and the hands in it too: one skin, pores, veins, nails and all, from the picture the face is from)
    if (part === "skin") { const L = bareParts(scene); if (opts.track) opts.track.skin = [L, m.material]; else for (const o of L) { o.material = ofBody(o, m.material); o.userData.noMerge = true; } }
    if (part === "eyes") face.eyes = m;
  }
  // (a hat that comes down about the face — a fur hat's flaps — kept off it: cut for the old head, slighter, they hung
  //  in front of the new one's cheeks in black patches)
  //  (the crowd's only — the cast's hats are as they were made to sit — and never a bonnet, whose back is tucked in
  //  out of sight above)
  if (opts.cfg && opts.hat !== "bonnet") { const sk = face.meshes.find(m => /_head_skin$/.test(m.name));
    if (sk) { const sq = sk.geometry.attributes.position; let cx = 0, cz = 0, k = 0;
      for (let i = 0; i < sq.count; i++) { const y = sq.getY(i); if (y > 1.6 && y < 1.7) { cx += sq.getX(i); cz += sq.getZ(i); k++; } }
      if (k) { cx /= k; cz /= k; const NA = 48, HY0 = 1.44, NY = 28, rmax = new Float32Array(NA * NY), bin = (dx, dz) => ((Math.round(Math.atan2(dz, dx) / (Math.PI * 2) * NA) % NA) + NA) % NA;
        for (let i = 0; i < sq.count; i++) { const y = sq.getY(i); if (y < HY0 || y >= HY0 + NY * 0.01) continue; const dx = sq.getX(i) - cx, dz = sq.getZ(i) - cz, a = bin(dx, dz), yb = Math.floor((y - HY0) / 0.01); rmax[a * NY + yb] = Math.max(rmax[a * NY + yb], Math.hypot(dx, dz)); }
        scene.traverse(o => { if (!o.isMesh || !o.visible || !/_hat$/.test(o.name) || o.userData.made === 2) return; const q = o.geometry.attributes.position; let moved = false;
          for (let i = 0; i < q.count; i++) { const y = q.getY(i); if (y < HY0 || y >= HY0 + NY * 0.01 || y > 1.7) continue; const dx = q.getX(i) - cx, dz = q.getZ(i) - cz, r = Math.hypot(dx, dz); if (r < 1e-4) continue;
            const a = bin(dx, dz), yb = Math.floor((y - HY0) / 0.01); let lim = 0;
            for (const aa of [a, (a + 1) % NA, (a + NA - 1) % NA]) for (let d = -1; d <= 1; d++) { const b2 = yb + d; if (b2 >= 0 && b2 < NY) lim = Math.max(lim, rmax[aa * NY + b2]); }
            // (in front of the face below the brow, on it or a little off it: drawn into the head, out of sight)
            const front = dz > 0 && Math.abs(Math.atan2(dx, dz)) < 1.35;
            if (lim > 0 && front && y < 1.655 && r < lim + 0.012) { const f = Math.min(1, (lim * 0.55) / r); q.setX(i, cx + dx * f); q.setZ(i, cz + dz * f); moved = true; } }
          if (moved) { o.geometry.computeBoundingSphere(); } }); } } }
  yield;
  // (and below the collar's edge the head kept inside the clothes, all the way round: its neck, cut long for any
  //  collar, stood as far back as the coat's own collar and came through it behind in bare patches; and the hair of
  //  the nape, hanging on down inside the collar, came through a kerchief in dark stripes. The inside of the clothes
  //  measured round the neck at each angle and height, and skin and hair below their edge drawn in within it)
  if (neckAx && rims.length) {
    const NA = 48, Y0 = 1.34, NY = 22, rmin = new Float32Array(NA * NY).fill(9), top = new Float32Array(NA).fill(-9), [ax, az] = neckAx;
    const bin = (dx, dz) => ((Math.round(Math.atan2(dz, dx) / (Math.PI * 2) * NA) % NA) + NA) % NA;
    for (const [cg] of rims) { const q = cg.attributes.position;
      for (let i = 0; i < q.count; i++) { const y = q.getY(i), dx = q.getX(i) - ax, dz = q.getZ(i) - az, r = Math.hypot(dx, dz); if (r > 0.15 || y < Y0) continue;
        const a = bin(dx, dz), yb = Math.min(NY - 1, Math.floor((y - Y0) / 0.01)); rmin[a * NY + yb] = Math.min(rmin[a * NY + yb], r); top[a] = Math.max(top[a], y); } }
    // (a ragged edge evened: each angle's top the lowest of it and its neighbours', so nothing slips out between them)
    const topS = top.map((t, a) => Math.min(t, top[(a + 1) % NA], top[(a + NA - 1) % NA]));
    for (const m of face.meshes) { const part = m.name.split("_").pop(); if (part !== "skin" && (part !== "hair" || own)) continue;
      const q = m.geometry.attributes.position; let moved = false;
      for (let i = 0; i < q.count; i++) { const y = q.getY(i), dx = q.getX(i) - ax, dz = q.getZ(i) - az, r = Math.hypot(dx, dz); if (r < 1e-4 || y < Y0) continue;
        const a = bin(dx, dz); if (y > topS[a] - 0.003) continue;
        // (the inside there: at that height, or the nearest above it the clothes reach)
        let lim = 9; for (let yb = Math.min(NY - 1, Math.floor((y - Y0) / 0.01)); yb < NY && lim > 8; yb++) for (const aa of [a, (a + 1) % NA, (a + NA - 1) % NA]) lim = Math.min(lim, rmin[aa * NY + yb]);
        if (lim > 8) continue; const want = lim - 0.005;
        if (r > want && want > 0.01) { q.setX(i, ax + dx * want / r); q.setZ(i, az + dz * want / r); moved = true; } }
      if (moved) m.geometry.computeBoundingSphere(); }   // (its own normals kept: worked out again, the face's seams showed)
  }
  yield;
  // ---- a collar band. The clothes at the neck are layer on layer — shirt, kerchief, waistcoat, the body's own coat-top,
  // the coat's collar — each cut for the old, thicker neck and drawn in round the new one, and behind the neck they met
  // and fought in black streaks, slivers of shirt and bare patches. One clean band of the outermost cloth laid round the
  // back and sides over all of them, as a collar sits: standing from the shoulders up against the neck, its edge rolled
  // over with a thickness to it. On the same bones as the cloth under it, so it moves with him ----
  if (neckAx && rims.length && !rims.some(r => r[3])) try {
    const NA = 48, [ax, az] = neckAx, bin = (dx, dz) => ((Math.round(Math.atan2(dz, dx) / (Math.PI * 2) * NA) % NA) + NA) % NA;
    // (the outermost: whichever garment stands furthest out behind the neck)
    let outer = null, best = 0;
    for (const [cg, , cname] of rims) { const q = cg.attributes.position; let r0 = 0;
      for (let i = 0; i < q.count; i++) { const y = q.getY(i), dz = q.getZ(i) - az; if (y > 1.44 && y < 1.48 && dz < -0.03 && Math.abs(q.getX(i) - ax) < 0.03) r0 = Math.max(r0, Math.hypot(q.getX(i) - ax, dz)); }
      if (r0 > best) { best = r0; scene.traverse(o => { if (o.isMesh && o.name === cname && o.geometry === cg) outer = o; }); } }
    let skin = null; for (const m of face.meshes) if (/_head_skin$/.test(m.name)) skin = m;
    if (outer && outer.isSkinnedMesh && skin) {
      const og = outer.geometry, q = og.attributes.position, has = new Uint8Array(NA), rBase = new Float32Array(NA), rNeck = new Float32Array(NA);
      for (let i = 0; i < q.count; i++) { const y = q.getY(i), dx = q.getX(i) - ax, dz = q.getZ(i) - az, r = Math.hypot(dx, dz); if (r > 0.14) continue; const a = bin(dx, dz);
        if (y > 1.4) has[a] |= 2; if (y > 1.425 && y < 1.45) rBase[a] = Math.max(rBase[a], r); }
      // (round wherever any layer comes up to the neck, so long as the outer garment is there at all: not across the
      //  open front of a coat, over the cravat's knot)
      for (const [cg] of rims) { const w = cg.attributes.position; for (let i = 0; i < w.count; i++) { if (w.getY(i) <= 1.455) continue; const dx = w.getX(i) - ax, dz = w.getZ(i) - az; if (Math.hypot(dx, dz) < 0.14) has[bin(dx, dz)] |= 1; } }
      for (let a = 0; a < NA; a++) has[a] = has[a] === 3 ? 1 : 0;
      const sq = skin.geometry.attributes.position; let rnS = 0, rnK = 0;
      for (let i = 0; i < sq.count; i++) { const y = sq.getY(i); if (y < 1.47 || y > 1.505) continue; const dx = sq.getX(i) - ax, dz = sq.getZ(i) - az, r = Math.hypot(dx, dz); if (r > 0.1) continue;
        const a = bin(dx, dz); rNeck[a] = Math.max(rNeck[a], r); rnS += r; rnK++; }
      const rn = rnK ? rnS / rnK : 0.055;
      // (how far out the clothes stand, every layer of them, at each angle and height near the neck: the band goes over
      //  them all — under the outermost it was hidden, and its point was to hide them)
      const HY0 = 1.425, HN = 18, rOut = new Float32Array(NA * HN);
      for (const [cg] of rims) { const w = cg.attributes.position; for (let i = 0; i < w.count; i++) { const y = w.getY(i); if (y < HY0 || y >= HY0 + HN * 0.005) continue;
        const dx = w.getX(i) - ax, dz = w.getZ(i) - az, r = Math.hypot(dx, dz); if (r > 0.12) continue; const k = bin(dx, dz) * HN + Math.floor((y - HY0) / 0.005); rOut[k] = Math.max(rOut[k], r); } }
      const outAt = (a, y) => { const yb = Math.max(0, Math.min(HN - 1, Math.floor((y - HY0) / 0.005))); let r = 0;
        for (const aa of [a, (a + 1) % NA, (a + NA - 1) % NA]) for (let d = -1; d <= 1; d++) { const b = yb + d; if (b >= 0 && b < HN) r = Math.max(r, rOut[aa * HN + b]); } return r; };
      for (let a = 0; a < NA; a++) { if (!rNeck[a]) rNeck[a] = rn; rBase[a] = Math.min(Math.max(rBase[a] || 0, rNeck[a] + 0.012), rNeck[a] + 0.035); }
      // (the runs of angle it goes round: right round a kerchief closed at the throat; round the back and sides of an open
      //  coat, in one piece, stopping short of the front by the cravat — cut to where the cloth happened to reach, it
      //  stood up in flaps)
      const runs = [], cnt = has.reduce((n, h) => n + h, 0), F = Math.round(NA / 4);
      if (cnt >= NA - 4 && has[F]) runs.push(Array.from({ length: NA + 1 }, (_, k) => k % NA));
      else if (cnt >= 8) { const run = []; for (let a = F + 6; a <= F + NA - 6; a++) run.push(a % NA); runs.push(run); }
      // (round the run its cross-section: from the shoulders up to the neck, over the edge, and a little way down inside)
      const PROF = [[0, 0, 0.002], [0.25, 0.25, 0.003], [0.55, 0.65, 0.0035], [0.85, 0.95, 0.0035], [1, 1, 0.0025], [0.93, 1, 0.0002]];
      const Y0 = 1.437, Y1 = 1.498, V = [], N0 = [], T = [], SI = [], SW = [], OC = [];
      const src = []; for (let i = 0; i < q.count; i++) if (q.getY(i) > 1.38) src.push(i);
      const sI = og.attributes.skinIndex, sW = og.attributes.skinWeight, WMAX = sW.normalized && !(sW.array instanceof Float32Array) ? (sW.array instanceof Uint8Array ? 255 : 65535) : 1;
      for (const run of runs) { const closed = run.length === NA + 1, base = V.length / 3, L = run.length;
        for (let k = 0; k < L; k++) { const a = run[k], th = a / NA * Math.PI * 2, c = Math.cos(th), sn = Math.sin(th);
          // (its ends tapering down into the garment's front edges)
          const end = closed ? 1 : Math.min(1, Math.min(k, L - 1 - k) / 5), hk = 0.08 + 0.92 * sstep(0, 1, end);
          for (const [ty, tr, off] of PROF) { const y = Y0 + (Y1 - Y0) * ty * hk, r0 = rBase[a] + (rNeck[a] - rBase[a]) * sstep(0, 1, tr) + off, r = off < 0.001 ? r0 : Math.max(r0, Math.min(outAt(a, y) + 0.0025, rNeck[a] + 0.012 + 0.022 * sstep(0, 1, end)));   // (never out over the lapels: its ends spread into wings there)
            const x = ax + c * r, z = az + sn * r; V.push(x, y, z); OC.push(0.12 * (1 - ty) + (off < 0.001 ? 0.5 : 0));
            // (its bones those of the nearest point of the cloth under it)
            let bi = src[0], bd = 9; for (const i of src) { const d = (q.getX(i) - x) ** 2 + (q.getY(i) - y) ** 2 + (q.getZ(i) - z) ** 2; if (d < bd) { bd = d; bi = i; } }
            for (let j = 0; j < 4; j++) { SI.push(sI.getComponent(bi, j)); SW.push(sW.array[bi * 4 + j] / WMAX); } } }
        const NP = PROF.length;
        for (let k = 0; k < L - 1; k++) for (let j = 0; j < NP - 1; j++) { const a0 = base + k * NP + j, a1 = a0 + NP; T.push(a0, a0 + 1, a1, a0 + 1, a1 + 1, a1); } }
      if (T.length) {
        const g = new THREE.BufferGeometry(), n = V.length / 3; g.setAttribute("position", new THREE.Float32BufferAttribute(V, 3));
        g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(SI, 4)); g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(SW, 4));
        g.setAttribute("aOcc", new THREE.Float32BufferAttribute(OC, 1)); g.setAttribute("aFold", new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
        if (og.attributes.uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
        // (its colour the cloth's own at the neck, where the garment's colours are painted in its points)
        if (og.attributes.color) { const C = og.attributes.color; let cr = 0, cgr = 0, cb = 0, ck = 0; for (const i of src) if (q.getY(i) > 1.42) { cr += C.getX(i); cgr += C.getY(i); cb += C.getZ(i); ck++; }
          const col = new Float32Array(n * 3); for (let i = 0; i < n; i++) { col[i * 3] = cr / Math.max(1, ck); col[i * 3 + 1] = cgr / Math.max(1, ck); col[i * 3 + 2] = cb / Math.max(1, ck); } g.setAttribute("color", new THREE.BufferAttribute(col, 3)); }
        g.setIndex(T); g.computeVertexNormals(); g.computeBoundingSphere();
        const m = new THREE.SkinnedMesh(g, outer.material); m.name = key + "_collarband"; m.userData.noMerge = true; m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true;
        outer.parent.add(m); m.bind(outer.skeleton, outer.bindMatrix); face.band = m; face.bandOuter = outer; if (opts.hidden) m.visible = false;
      }
    }
  } catch (e) { console.warn("collar band", key, e); }
  yield;
  // (the eyes turn in their sockets: their own vertices turned about each eyeball's middle, by a small shader of their own)
  if (face.eyes) {
    const g = face.eyes.geometry, pos = g.attributes.position, c = [new THREE.Vector3(), new THREE.Vector3()], k = [0, 0];
    for (let i = 0; i < pos.count; i++) { const s = pos.getX(i) > 0 ? 1 : 0; c[s].x += pos.getX(i); c[s].y += pos.getY(i); c[s].z += pos.getZ(i); k[s]++; }
    c[0].divideScalar(Math.max(1, k[0])); c[1].divideScalar(Math.max(1, k[1]));
    // (the middle of each ball a little behind the middle of its front: the mesh is the front of the ball and its cornea)
    for (const v of c) v.z -= 0.004;
    turnEyes(face, face.eyes.material, c);
    face.eyeC = c;
  }
  P.face = face;
  if (opts.noWrap) return true;
  const up0 = P.update;
  P.update = function (dt, speed = 0) {
    const r = up0 ? up0.call(this, dt, speed) : undefined;
    liveFace(P, face, dt);
    return r;
  };
  return true;
}

// (the eyes' turning, in a small shader of their own: c, each eyeball's middle)
function turnEyes(face, em, c) {
  face.look3 = { value: new THREE.Vector2() };
  em.onBeforeCompile = sh => {
    sh.uniforms.uLook = face.look3; sh.uniforms.uEyeL = { value: c[1] }; sh.uniforms.uEyeR = { value: c[0] };
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform vec2 uLook; uniform vec3 uEyeL, uEyeR; varying vec2 vEyeQ;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        { vec3 ec = transformed.x > 0.0 ? uEyeL : uEyeR; vec3 q = transformed - ec; vEyeQ = q.xy;
          float cy = cos(uLook.x), sy = sin(uLook.x), cx = cos(uLook.y), sx = sin(uLook.y);
          q = vec3(cy * q.x + sy * q.z, q.y, -sy * q.x + cy * q.z);
          q = vec3(q.x, cx * q.y - sx * q.z, sx * q.y + cx * q.z);
          transformed = ec + q; }`);
    // (the white in the shadow of the lids and the socket toward its edges, darkest under the upper lid: the eyeball as
    //  a ball set into a face, not a white disc on it)
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vEyeQ;")
      .replace("#include <map_fragment>", `#include <map_fragment>
        // (the iris's colour quieter: MakeHuman's are painted, and read as glass beads at a step off)
        diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, 0.45);
        { float r = length(vEyeQ); diffuseColor.rgb *= mix(1.0, 0.5, smoothstep(0.0065, 0.0115, r)) * mix(1.0, 0.72, smoothstep(0.002, 0.009, vEyeQ.y)); }`);
  };
  em.customProgramCacheKey = () => "eyesTurn";
}

const set = (face, name, v) => { for (const m of face.keyed) { const i = m.morphTargetDictionary[name]; if (i !== undefined) m.morphTargetInfluences[i] = v; } };
const VIS = ["viseme_aa", "viseme_E", "viseme_I", "viseme_O", "viseme_U", "viseme_PP", "viseme_FF", "viseme_SS", "viseme_DD", "viseme_kk", "viseme_nn", "viseme_RR", "viseme_CH", "viseme_TH"];

function liveFace(P, face, dt) {
  if (!face.meshes.length || !face.meshes[0].visible) return;
  face.t += dt;
  // a blink: a fifth of a second shut and open, every two to six seconds, now and then two together
  face.blink -= dt;
  if (face.blink <= 0) { face.blinkT = 0; face.blink = Math.random() < 0.15 ? 0.32 : 2 + Math.random() * 4; }
  let b = 0;
  if (face.blinkT >= 0) { face.blinkT += dt; const t = face.blinkT / 0.2; b = t < 0.4 ? t / 0.4 : t < 1 ? 1 - (t - 0.4) / 0.6 : 0; if (t >= 1) face.blinkT = -1; }
  // (the lids at rest a little down over the iris, as a living face's are: wide open all round, it stared)
  const rest = 0.14 + 0.03 * Math.sin(face.t * 0.31);
  set(face, "eyeBlinkLeft", Math.max(rest, b)); set(face, "eyeBlinkRight", Math.max(rest, b));
  // the eyes: a quick turn to something new now and then, held; and a little drift between
  face.lookT -= dt;
  if (face.lookT <= 0) { face.lookTo.set((Math.random() - 0.5) * 0.36, (Math.random() - 0.5) * 0.16); if (Math.random() < 0.4) face.lookTo.set(0, 0); face.lookT = 0.8 + Math.random() * 2.6; }
  face.look.lerp(face.lookTo, Math.min(1, dt * 22));
  if (face.look3) face.look3.value.set(face.look.x + Math.sin(face.t * 1.7) * 0.01, face.look.y + Math.sin(face.t * 2.3) * 0.008);
  // (the lids follow the eyes down a little, as they do)
  set(face, "eyeSquintLeft", Math.max(0, face.look.y) * 0.8); set(face, "eyeSquintRight", Math.max(0, face.look.y) * 0.8);
  // at rest: the brows and the corners of the mouth never quite still
  set(face, "browInnerUp", 0.08 + 0.06 * Math.sin(face.t * 0.37));
  set(face, "mouthSmileLeft", 0.06 + 0.04 * Math.sin(face.t * 0.23)); set(face, "mouthSmileRight", 0.06 + 0.04 * Math.sin(face.t * 0.23 + 0.6));
  // talking: the mouth through the shapes of speech, syllable by syllable, with the jaw
  const talking = P.talking || (P.anim && /talk/i.test(P.anim)) || P.speaking;
  face.talk += ((talking ? 1 : 0) - face.talk) * Math.min(1, dt * 8);
  if (face.talk > 0.01) {
    face.vis -= dt;
    if (face.vis <= 0) { face.visName = VIS[(Math.random() * VIS.length) | 0]; face.visAmt = 0.45 + Math.random() * 0.5; face.vis = 0.07 + Math.random() * 0.1; }
    for (const v of VIS) set(face, v, v === face.visName ? face.visAmt * face.talk : 0);
  } else for (const v of VIS) set(face, v, 0);
  // (a crowd face's teeth and tongue drawn only while it talks: shut, they're out of sight, and they were a third of a
  //  face's facets)
  if (face.mouth) { const open = face.talk > 0.02; if (face.mouth[0].visible !== open) for (const m of face.mouth) m.visible = open; }
}

// ===========================================================================
// ---- the crowd's faces: everyone without a face of their own (the townsfolk and settlers, soldiers, raiders, the
// bots, the other players) gets one of the MakeHuman heads in models/faces/ (tools/blender/mpfb_head.py, the same
// pipeline as the cast's): picked from their seed for their sex, their age (grey hair is old) and their skin, the
// moustache and beard kept as their outfit has them, the hair in their colour and kept under their hat. Fitted as the
// cast's are (fitHead), but only for those near the eye — the nearest dozen or so within eleven yards (see crowdFaces);
// past that, and for everyone else, the old head modelled with the body. The fitting of each body and head and hat is
// worked out once and shared (FITS); the heads' shapes, textures and materials too, so a crowd's faces cost no new
// shaders and little memory ----
const FDIR = new URL("../models/faces/", import.meta.url).href;
let BOOK = null, bookT = 0;
// (fetched when first wanted, and again a little later if it didn't come)
function book() {
  if (BOOK || performance.now() < bookT) return BOOK; bookT = performance.now() + 5000;
  fetch(FDIR + "faces.json", { cache: "no-cache" }).then(r => r.ok ? r.json() : null).then(j => { if (j && j.heads) BOOK = j.heads; }).catch(() => {});
  return null;
}
// (the cast's own faces are only for the cast themselves: a woodsman of the builder's in the brother's coat has a face
//  of his own)
const OWN = { brother: ["Brother"], sister: ["Sister"], father: ["Father"], jakob: ["Jakob"], magistrate: ["The magistrate"], watchman: ["Watchman"], albers: ["Frau Albers"] };
// each outfit's own: a woman's or not, and the hair and skin it was made in (tools/blender/people.py)
const LOOK0 = {
  townsman: [0, 0x4a3a2a, 0xdcb08a], townswoman: [1, 0x6a4a30, 0xe2b894], musketeer: [0, 0x3a2a1e, 0xd4a07a], janissary: [0, 0x2a1c12, 0xc89870],
  strelets: [0, 0x6e4a2a, 0xe2b896], haiduk: [0, 0x4a3020, 0xe2b896], watchman: [0, 0x3a2a1e, 0xd4a07a], watchman_tricorn: [0, 0x3a2a1e, 0xd4a07a],
  watchwoman: [1, 0x6a4a30, 0xe2b894], watchwoman_tricorn: [1, 0x6a4a30, 0xe2b894], raider: [0, 0x4a3624, 0xc8946c], warrior: [0, 0x141010, 0xa8704a],
  warrior_braids: [0, 0x141010, 0xa8704a], brother: [0, 0x5a3d25, 0xe8c4a0], sister: [1, 0x5a3d25, 0xe8c4a0], father: [0, 0x5a4a3c, 0xd9ab84],
  jakob: [0, 0x9a9a9a, 0xd8a888], magistrate: [0, 0xd8d4cc, 0xe0b898], albers: [1, 0x8a8078, 0xe0b898],
};
const BONNET = new Set(["townswoman", "albers"]);
// (the paint across a warrior's eyes, as his outfit's old head has it)
const PAINT = { warrior: 0x9a1e14, warrior_braids: 0x1a1412 };
const hash = (n, k) => { let h = (n * 2654435761 + k * 40503) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13; return (h >>> 0) / 4294967296; };
const rgbOf = hex => [(hex >> 16 & 255) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255];
const lumOf = hex => { const [r, g, b] = rgbOf(hex); return 0.3 * r + 0.59 * g + 0.11 * b; };
const satOf = hex => { const c = rgbOf(hex), mx = Math.max(...c), mn = Math.min(...c); return mx > 0 ? (mx - mn) / mx : 0; };

// a person made: the cast their own face now; anyone else marked for a crowd face, made when they first come near
function person(P, o) {
  if (o.face !== "crowd" && MODELS[o.model + "_head"] && (OWN[o.model] || []).includes(o.name)) return fitHead(P, o.model, { hair: o.hairColor, hat: o.hat });
  if (!P.modelScene || o.face === "none") return false;
  const L = LOOK0[o.model] || [0, 0x4a3a2a, 0xdcb08a], hide = o.hide || [];
  // (the beard as the outfit wears it: a moustache, a beard, or neither)
  let beard = false, tash = false;
  P.modelScene.traverse(x => { if (!x.isMesh || !x.visible) return; if (/_beard$/.test(x.name)) beard = true; if (/_tash$/.test(x.name)) tash = true; });
  P.crowd = { model: o.model, f: !!(o.skirt || L[0]), seed: o.seed ?? Math.floor(Math.random() * 1e9), skin: o.skinColor ?? L[2], hair: o.hairColor ?? L[1], eyes: o.eyeColor,
    beard: beard ? "full" : tash ? "tash" : "clean", native: /^warrior/.test(o.model), paint: PAINT[o.model] ?? null,
    bonnet: o.hatStyle ? BONNET.has(o.hatStyle) : BONNET.has(o.model) && !hide.includes("hat"), head: null, on: false, st: null };
  return true;
}

// which head: by sex; by age (grey or white hair is an old face, and an old face never has dark hair); by skin (the
// dark-skinned faces for dark skin, the nations' faces for their men); then by the seed among those left
function pickHead(c) {
  const all = Object.entries(BOOK || {}); if (!all.length) return null;
  const lum = lumOf(c.skin), grey = satOf(c.hair) < 0.14 && lumOf(c.hair) > 0.3;
  let pool = all.filter(([, h]) => (h.sex === "f") === c.f);
  const by = f => { const p = pool.filter(f); if (p.length) pool = p; };
  if (c.native) by(([, h]) => h.native); else by(([, h]) => !h.native || (c.f && lum < 0.5));
  if (lum < 0.3) by(([, h]) => h.dark); else by(([, h]) => !h.dark);
  by(([, h]) => grey ? h.age === "old" : h.age !== "old");
  if (!pool.length) return null;
  pool.sort((a, b) => a[0] < b[0] ? -1 : 1);
  return pool[Math.floor(hash(c.seed, 7) * pool.length)][0];
}
// the eyes' colour nearest what they're given (the builder's swatches): brown, light brown, blue, light blue, green, grey
const IRIS = [[0x3a2a1a, "brown"], [0x5a3a20, "brownlight"], [0x3a5a7a, "blue"], [0x6a7a8a, "lightblue"], [0x4a6a4a, "green"], [0x2a2a2a, "brown"], [0x8a8a8a, "grey"]];
function eyesTex(c, h) {
  if (c.eyes == null) return h.tex.eyes;
  const [r, g, b] = rgbOf(c.eyes); let best = null, bd = 9;
  for (const [hx, n] of IRIS) { const [r2, g2, b2] = rgbOf(hx), d = (r - r2) ** 2 + (g - g2) ** 2 + (b - b2) ** 2; if (d < bd) { bd = d; best = n; } }
  const name = `eyes_${best}_eye.png`; return Object.values(BOOK).some(x => x.tex.eyes === name) ? name : h.tex.eyes;
}
// (a dark skin on a face whose own texture is a light one: a dark skin's texture in its place — MakeHuman's skins are
//  all laid out the same)
function skinTex(c, h) {
  if (lumOf(c.skin) >= 0.3 || h.dark) return h.tex.skin;
  const d = Object.values(BOOK).find(x => x.dark && x.sex === h.sex) || Object.values(BOOK).find(x => x.dark);
  return d ? d.tex.skin : h.tex.skin;
}

// the textures, loaded once each
const TEX = new Map();
function tex(name, colour) {
  let T = TEX.get(name);
  if (!T) { T = { ok: false, fn: [] }; TEX.set(name, T);
    T.t = new THREE.TextureLoader().load(FDIR + name, t => { T.ok = true; for (const f of T.fn) f(t); T.fn = null; }, undefined, () => { T.bad = true; });
    T.t.flipY = false; T.t.anisotropy = 4; if (colour) T.t.colorSpace = THREE.SRGBColorSpace; T.t.name = name; }
  return T;
}
// (the skin's own colour, under the face — the textures are of a whole body, most of it not the face — so a face can be
//  brought to the colour of the hands and the body)
const MEAN = new Map();
function skinMean(name, uv) {
  if (MEAN.has(name)) return MEAN.get(name);
  const T = tex(name, true); if (!T.ok) return null;
  const im = T.t.image, W = 256, cv = document.createElement("canvas"); cv.width = cv.height = W;
  const cx = cv.getContext("2d", { willReadFrequently: true }); cx.drawImage(im, 0, 0, W, W); const d = cx.getImageData(0, 0, W, W).data;
  const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  let r = 0, g = 0, b = 0, k = 0;
  for (let i = 0; i < uv.count; i += 5) { const x = Math.min(W - 1, Math.max(0, Math.floor(uv.getX(i) * W))), y = Math.min(W - 1, Math.max(0, Math.floor(uv.getY(i) * W))), j = (y * W + x) * 4;
    r += lin(d[j]); g += lin(d[j + 1]); b += lin(d[j + 2]); k++; }
  const m = k ? [r / k, g / k, b / k] : [0.5, 0.4, 0.35]; MEAN.set(name, m); return m;
}
// the materials, shared by every face of the same texture and colour (only the eyes each their own: they turn)
let HAIRLESS = false;   // (the hair's file not to be had: the heads' old hair)
const MATS = new Map(), SKIN_K = [0.64, 0.39, 0.4];
function crowdShade(c, h, uv) {
  return (part, src, opts) => {
    if (part === "beard" || part === "tash") part = "beard";
    const file = part === "skin" ? c.skinT : part === "eyes" ? c.eyesT : h.tex[part];
    const map = file ? tex(file, true).t : null;
    if (part === "eyes") return shade(part, { map }, opts);
    if (part === "hair" && c.hairdo) { const k = "strands|" + c.hair; if (!MATS.has(k)) MATS.set(k, strandShade(c.hair)); return MATS.get(k); }
    const col = part === "skin" ? c.skin : part === "teeth" || part === "tongue" ? 0 : c.hair, k = `${part}|${file}|${col}|${part === "skin" ? c.paint : ""}`;
    let m = MATS.get(k); if (m) return m;
    if (part === "skin") {
      // (the face's skin the colour of the person's own: the texture's colour under the face brought to theirs, as the
      //  cast's are to theirs — the sister's face, her skin 0xe8c4a0, is her texture's own colour times 0.9, 0.85, 0.83:
      //  SKIN_K is that, over her skin's colour and with her texture's under it)
      const want = new THREE.Color(c.skin), mean = skinMean(file, uv) || [0.58, 0.25, 0.17];
      m = shade(part, { map }, { ...opts, skin: [want.r, want.g, want.b].map((v, i) => Math.min(2, SKIN_K[i] * v / Math.max(0.02, mean[i]))) });
      if (c.paint != null) paintFace(m, c.paint);
    } else m = shade(part, { map }, opts);
    MATS.set(k, m); return m;
  };
}
// (a warrior's paint across the eyes, from temple to temple, as his old head had it painted: a band about the eyes'
//  height on the front of the face, its edges a little broken)
function paintFace(m, hex) {
  const pc = new THREE.Color(hex), pre = m.onBeforeCompile;
  m.onBeforeCompile = sh => { pre(sh);
    sh.uniforms.uPaint = { value: pc };
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vFaceP;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvFaceP = position;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vFaceP; uniform vec3 uPaint;").replace("#include <map_fragment>", `#include <map_fragment>
      { float e = sin(vFaceP.x * 310.0) * 0.003 + sin(vFaceP.x * 830.0 + 1.3) * 0.0015;
        float band = smoothstep(0.03, 0.0, abs(vFaceP.y - ${(1.645 - NECK_DROP + 0.002).toFixed(4)} + e) - 0.012) * smoothstep(-0.02, 0.03, vFaceP.z);
        diffuseColor.rgb = mix(diffuseColor.rgb, uPaint, 0.85 * band); }`);
  };
  m.customProgramCacheKey = () => "faceSkinPaint";
}

// a fitting worked out once for a body, a head, its beard and its hat, and kept: what the clothes, hat and neck become,
// and the head's pieces. Keyed by the very shapes it changes, so two men of one outfit and one hat share it
const FITS = new Map();
const TOUCHED = o => /_hat$|^trim_|_(skin|eyes|iris|hair|beard|tash)$|_body(_\d+)?$/.test(o.name) || /^(linen|coat|vest|shirt|collar)$/.test(o.material && o.material.userData && o.material.userData.part || "");
function sigOf(P, c) {
  const ids = []; P.modelScene.traverse(o => { if (o.isMesh && o.geometry && TOUCHED(o) && !/_head_/.test(o.name)) ids.push(o.name + ":" + o.geometry.uuid + (o.visible ? "" : "-")); });
  return `${c.head}|${c.hairdo || ""}|${c.beard}|${c.bonnet ? 1 : 0}|${ids.join(",")}`;
}
// (the outfit's own hair kept, where it's more than a crop: the nations' scalp locks and braids — so a man is the same
//  man near and far. Not a rover's: its long strands hang over where the new face is)
const OWN_HAIR = new Set();   // (the warriors' too are grown now: plaits, and the one long lock of a shaved head)
const cfgOf = c => ({ hatTrim: true, hairdo: c.hairdo, drop: [...(c.beard === "full" ? [] : c.beard === "tash" ? ["beard"] : ["beard", "tash"]), ...(OWN_HAIR.has(c.model) ? ["hair"] : [])], keep: OWN_HAIR.has(c.model) ? ["hair"] : [] });
const fitOpts = (c, h, uv, hat) => ({ headModel: MODELS["faces/" + c.head], cfg: cfgOf(c), noWrap: true, shade: crowdShade(c, h, uv), hair: c.hair, beard: c.hair,
  hat: c.bonnet ? "bonnet" : hat ? "hat" : undefined, skin: null });
const skinUV = H => { let uv = null; H.scene.traverse(o => { if (!uv && o.isMesh && /_head_skin$/.test(o.name)) uv = o.geometry.attributes.uv; }); return uv; };
const hasHat = P => { let y = false; P.modelScene.traverse(o => { if (o.isMesh && o.visible && /_hat$/.test(o.name)) y = true; }); return y; };
const share = g => { if (g) g._shared = true; return g; };

// (a crowd face's pieces left out of the drawing when they're out of the eye's view, as the rest of a man is (engine.js
//  cullActors): three can't bound a shape bent by its bones, so each is given a sphere about the whole man, from his
//  middle out past his reach. Unbounded, a face was drawn in full behind the eye — a man whose shadow falls into view
//  isn't culled — and in a battle's ranks that was most of them)
const _bc = new THREE.Vector3();
function boundFace(P, meshes) {
  const r = P.root; if (!r) return; r.updateWorldMatrix(true, false);
  for (const m of meshes) { const par = m.parent; if (!par) continue; par.updateWorldMatrix(true, false);
    _bc.set(0, 0.9, 0).applyMatrix4(r.matrixWorld); par.worldToLocal(_bc);
    m.boundingSphere = new THREE.Sphere(_bc.clone(), 1.9 / Math.max(1e-3, par.matrixWorld.getMaxScaleOnAxis())); m.frustumCulled = true; }
}
// the first of its kind: fitted on this person, a stage at a time (see crowdFaces: a few milliseconds a frame, not a
// hitch), and what it did kept
function startBuild(P, c, h, key) {
  const scene = P.modelScene, H = MODELS["faces/" + c.head], uv = skinUV(H);
  const before = new Map(), sides = new Map();
  scene.traverse(o => { if (o.isMesh) { before.set(o, o.geometry); if (o.material && !Array.isArray(o.material)) sides.set(o, o.material.side); } });
  const keep = new Set(cfgOf(c).keep), hid = [];
  scene.traverse(o => { const m = o.isMesh && o.visible && /_(skin|eyes|iris|hair|beard|tash)$/.exec(o.name); if (m && !/hand/i.test(o.name) && !keep.has(m[1])) hid.push(o); });
  const was = P.face;
  const track = {};
  return { P, c, h, key, before, sides, hid, was, track, gen: fitSteps(P, "crowd_" + c.head, { ...fitOpts(c, h, uv, hasHat(P)), hidden: true, track }) };
}
// a stage of it; true when it's done (well or not)
function stepBuild(J) {
  let r; try { r = J.gen.next(); } catch (e) { console.warn("face", e); r = { done: true, value: false }; }
  if (!r.done) return false;
  const { P, c } = J, face = P.face;
  if (!r.value || !face || face === J.was) { P.face = J.was; c.none = true; for (const [o, g] of J.before) o.geometry = g; return true; }
  const F = { swaps: new Map(), heads: [], band: null, eyeC: face.eyeC, double: new Set() };
  for (const [o, g] of J.before) if (o.geometry !== g) { F.swaps.set(g.uuid, share(o.geometry)); if (J.sides.get(o) !== o.material.side) F.double.add(g.uuid); }
  for (const m of face.meshes) F.heads.push({ part: m.name.split("_head_").pop(), geo: share(m.geometry), dict: m.morphTargetDictionary || null, n: m.morphTargetInfluences ? m.morphTargetInfluences.length : 0 });
  if (face.band && face.bandOuter) F.band = { geo: share(face.band.geometry), outer: J.before.get(face.bandOuter).uuid };
  FITS.set(J.key, F);
  // (this person's own state, as anyone's after them: the swaps undone again when the face is let go)
  const st = { mats: J.track.skin ? J.track.skin[0].map(o => [o, null, ofBody(o, J.track.skin[1])]) : [], sw: [], hid: J.hid, meshes: [...face.meshes, ...(face.band ? [face.band] : [])], face };
  boundFace(P, st.meshes);
  for (const [o, g] of J.before) if (o.geometry !== g) st.sw.push([o, g, o.geometry]);
  face.mouth = face.meshes.filter(m => /_(teeth|tongue)$/.test(m.name)); if (!face.mouth.length) face.mouth = null;
  for (const m of face.meshes) m.castShadow = /_(skin|hair|beard|tash)$/.test(m.name);
  // (left as it was until it's wanted: the face's own switch puts it on)
  for (const [o, g0] of st.sw) o.geometry = g0;
  P.face = J.was; c.st = st; c.on = false; wrapUpdate(P);
  return true;
}
// the same fitting given to another: their clothes' shapes swapped for the fitted ones, and the head's pieces put on
// their bones
function applyFit(P, c, h, F) {
  const scene = P.modelScene, old = skinOf(scene); if (!old) return null;
  const keep = new Set(cfgOf(c).keep), st = { sw: [], hid: [], meshes: [] };
  let outer = null;
  scene.traverse(o => { if (!o.isMesh) return;
    if (F.band && o.geometry.uuid === F.band.outer) outer = o;
    const g = F.swaps.get(o.geometry.uuid); if (g) { st.sw.push([o, o.geometry, g]); if (F.double.has(o.geometry.uuid) && o.material) o.material.side = THREE.DoubleSide; } });
  scene.traverse(o => { const m = o.isMesh && o.visible && /_(skin|eyes|iris|hair|beard|tash)$/.exec(o.name); if (m && !/hand/i.test(o.name) && !keep.has(m[1])) st.hid.push(o); });
  const H = MODELS["faces/" + c.head], sh = crowdShade(c, h, skinUV(H));
  const face = { meshes: [], keyed: [], eyes: null, t: Math.random() * 10, blink: 2 + Math.random() * 3, blinkT: -1, look: new THREE.Vector2(), lookTo: new THREE.Vector2(), lookT: 1, talk: 0, vis: 0 };
  const opts = { hair: c.hair, beard: c.hair };
  for (const hd of F.heads) {
    const m = new THREE.SkinnedMesh(hd.geo, sh(hd.part, null, opts));
    m.name = `crowd_${c.head}_head_${hd.part}`; m.userData.noMerge = true; m.frustumCulled = false; m.receiveShadow = true;
    m.castShadow = /^(skin|hair|beard|tash)$/.test(hd.part);
    if (hd.dict) { m.morphTargetDictionary = { ...hd.dict }; m.morphTargetInfluences = new Array(hd.n).fill(0); face.keyed.push(m); }
    old.parent.add(m); m.bind(old.skeleton, old.bindMatrix); face.meshes.push(m);
    if (hd.part === "eyes") { face.eyes = m; turnEyes(face, m.material, F.eyeC); }
  }
  { const sk = face.meshes.find(m => /_head_skin$/.test(m.name)); if (sk) st.mats = bareParts(scene).concat(st.sw.filter(([o]) => /_skin_c$/.test(o.name)).map(([o]) => o)).filter((o, i, L) => L.indexOf(o) === i).map(o => [o, null, ofBody(o, sk.material)]); }
  st.meshes = [...face.meshes];
  face.mouth = face.meshes.filter(m => /_(teeth|tongue)$/.test(m.name)); if (!face.mouth.length) face.mouth = null;
  if (F.band && outer) { const m = new THREE.SkinnedMesh(F.band.geo, outer.material); m.name = "crowd_collarband"; m.userData.noMerge = true; m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true;
    outer.parent.add(m); m.bind(outer.skeleton, outer.bindMatrix); st.meshes.push(m); }
  st.face = face; boundFace(P, st.meshes);
  return st;
}
function wrapUpdate(P) {
  if (P._faceWrapped) return; P._faceWrapped = true;
  const up0 = P.update;
  P.update = function (dt, speed = 0) { const r = up0 ? up0.call(this, dt, speed) : undefined; const c = P.crowd; if (c && c.on && c.st) liveFace(P, c.st.face, dt); return r; };
}
// on and off: the fitted shapes or the old, the new head or the old one
function setOn(P, on) {
  const c = P.crowd, st = c && c.st; if (!st || c.on === on) return;
  for (const [o, g0, g1] of st.sw) o.geometry = on ? g1 : g0;
  for (const q of st.mats || []) { if (on) { q[1] = q[0].material; q[0].material = q[2]; q[0].userData.noMerge = true; } else if (q[1]) { q[0].material = q[1]; q[0].userData.noMerge = false; } }
  for (const o of st.hid) o.visible = !on;
  for (const m of st.meshes) m.visible = on;
  c.on = on; P.crowdOn = on; P.face = on ? st.face : null;
}
// ready to be made: the head's shape and its textures all come
function ready(c) {
  if (!book()) return false;
  if (!c.head) { c.head = pickHead(c); if (!c.head) { c.none = true; return false; } }
  const h = BOOK[c.head]; if (!h) { c.none = true; return false; }
  if (!MODELS["faces/" + c.head]) { ensureModel("faces/" + h.file.replace(/\.glb$/, "")); return false; }
  if (!MODELS["faces/hair"] && !HAIRLESS) { ensureModel("faces/hair").then(ok => { if (!ok) HAIRLESS = true; }, () => { HAIRLESS = true; }); return false; }
  if (c.hairdo === undefined) c.hairdo = HAIRLESS ? null : styleOf(c);
  c.skinT = c.skinT || skinTex(c, h); c.eyesT = c.eyesT || eyesTex(c, h);
  let ok = true;
  for (const f of [c.skinT, c.eyesT, ...Object.entries(h.tex).filter(([p]) => p !== "skin" && p !== "eyes").map(([, f]) => f)]) { const T = tex(f, true); if (T.bad) { c.none = true; return false; } if (!T.ok) ok = false; }
  return ok;
}
// made, and on: false if it can't be yet (cheap: only from a fitting already worked out, this time; now: worked out
// at once, wherever it's wanted outside the game's own frames)
function make(P, cheap, now) {
  const c = P.crowd; if (!c || c.none) return false;
  if (c.st) { setOn(P, true); return true; }
  if (LOD.job && LOD.job.P === P) return false;
  if (!ready(c)) return false;
  const h = BOOK[c.head], key = sigOf(P, c), F = FITS.get(key);
  if (!F && (cheap || (LOD.job && !now))) return false;
  // (a man of a battle's company, made one mesh: his own pieces again while his face is on)
  if (P.unmerge && P.root.userData.merged) { P.unmerge(); P.unmerge = null; P._reMerge = true; }
  if (F) { c.st = applyFit(P, c, h, F); if (!c.st) { c.none = true; return false; } c.on = false; for (const m of c.st.meshes) m.visible = false; wrapUpdate(P); setOn(P, true); return true; }
  const J = startBuild(P, c, h, key);
  if (now) { while (!stepBuild(J)); if (c.st) setOn(P, true); return !!c.st; }
  LOD.job = J; return false;
}
function off(P) {
  setOn(P, false);
  // (and made one mesh again, if he was before and isn't hurt: blood goes on his own pieces)
  if (P._reMerge) { P._reMerge = false; if (!(P.woundN > 0) && !P._soaked && !P.ragdolled) try { P.unmerge = mergeRig(P.root); } catch (e) { P.unmerge = null; } }
}
// ---- which faces are on: each fifth of a second, the nearest within eleven yards (twelve and a half to let one go),
// ahead of the eye before behind it, as many as the graphics setting allows ----
const LOD = { t: 0, live: new Set(), job: null };
const _d = new THREE.Vector3(), _fr = new THREE.Frustum(), _fm = new THREE.Matrix4(), _bs = new THREE.Sphere(new THREE.Vector3(), 1.4);
export function crowdFaces(actors, player, camera, dt, q) {
  // (a face being worked out: on with it for a few milliseconds a frame)
  if (LOD.job) { const t0 = performance.now(); while (LOD.job && performance.now() - t0 < 4) if (stepBuild(LOD.job)) LOD.job = null; }
  // (by the clock, not the game's time: a battle's slowed moments don't hold the faces back)
  const now = performance.now(); if (now < LOD.t) return; LOD.t = now + 200; void dt;
  const MAX = FACE.max ?? (q === "performance" ? 4 : q === "balanced" ? 8 : q === "ultra" ? 18 : 12);   /* (FACE.max: a test's own cap) */
  const cp = camera.position; camera.getWorldDirection(_d);
  camera.updateMatrixWorld(); _fm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); _fr.setFromProjectionMatrix(_fm);
  const NEAR2 = (FACE.near ?? 3) ** 2;   /* (FACE.near: a test's own reach for faces out of sight) */
  const cand = [];
  const add = (P, root) => { const c = P && P.crowd; if (!c || c.none || !root || !root.parent || !root.visible) return;
    if (P._lod && P._lod.far) return;
    const p = root.position, dx = p.x - cp.x, dz = p.z - cp.z, d2 = dx * dx + dz * dz + (p.y + 1.5 - cp.y) ** 2, lim = c.on ? 156 : 121; if (d2 > lim) return;
    /* (out of sight — the head and a yard and more about it outside the view — a face made only for those right beside
        you, ready for a turn, and one already on kept until a face in sight wants its place: in a battle's ranks the faces
        went to the men behind and beside, never seen, and cost as much as any) */
    _bs.center.set(p.x, p.y + 1.6, p.z); const seen = _fr.intersectsSphere(_bs);
    if (!seen && !c.on && d2 > NEAR2) return;
    cand.push([P, d2 * (!seen || (dx * _d.x + dz * _d.z) < -1 ? 4 : 1)]); };
  for (const a of actors || []) if (a && a.person && !a.dead) add(a.person, a.root);
  if (player && player.model && !player.model._fpOn) add(player.model, player.model.root);
  cand.sort((a, b) => a[1] - b[1]);
  /* (a battle's man, made one mesh, counts twice: his face on, he's his own dozen pieces again, each drawn into the
      shadows too — in a battle the frame is the processor's, and a dozen of them were a millisecond and a half) */
  const want = new Set(); let room = MAX;
  for (const [P] of cand) { const k = P.unmerge || P._reMerge ? 2 : 1; if (k > room) { if (room <= 0) break; continue; } want.add(P); room -= k; }
  for (const P of LOD.live) if (!want.has(P) || !P.crowd) { off(P); LOD.live.delete(P); }
  let applies = 4;
  for (const P of want) { const c = P.crowd;
    if (c.on) { LOD.live.add(P); for (const o of c.st.hid) o.visible = false; continue; }
    if (!c.st && !applies) continue;
    const had = !!c.st;
    if (make(P, false, false)) { LOD.live.add(P); if (!had) applies--; } }
  // (one being worked out for someone no longer near: let go of, and him put back as he was)
  if (LOD.job && !want.has(LOD.job.P)) { const J = LOD.job, f = J.track.face; LOD.job = null; for (const [o, g] of J.before) o.geometry = g;
    if (f) for (const m of [...f.meshes, ...(f.band ? [f.band] : [])]) m.parent && m.parent.remove(m); J.P.face = J.was; }
}
// let go of before he's made one mesh far off (see models.js rigLod)
function faceOff(P) { if (P && P.crowd && P.crowd.on) { off(P); LOD.live.delete(P); } }
// a face shown at once, wherever it is: the character builder's, a troop's card
export function showFace(P) {
  if (!P || !P.crowd) return;
  const tryIt = () => { if (P.crowd.none) return; if (!make(P, false, true)) setTimeout(tryIt, 150); };
  tryIt();
}

FACE.person = person;
FACE.off = faceOff;
FACE.show = showFace;

FACE.fit = fitHead;
