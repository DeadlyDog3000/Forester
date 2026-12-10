// ===========================================================================
//  FORESTER: RECKONING — Copyright (c) 2026 Roan Fraese / DeadlyDog Productions
// ===========================================================================
// ---- a real face: for a person who has one made (models/<name>_head.glb, from tools/blender/mpfb_head.py — MakeHuman's
// CC0 head, its skin, eyes, brows, lashes, teeth and hair), that head in place of the one modelled with the body. It
// rides the body's own neck and head bones, the neck bending with the neck and the rest with the head; and it lives:
// the lids blink, now and then twice; the eyes go from one thing to another; the brows and mouth move a little at rest,
// and when she talks the mouth makes the shapes of speech. ----
import { THREE } from "./core.js";
import { MODELS, FACE } from "./models.js";

const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// each one's own colouring, as tools/blender/people.py has them; and what of their old head they keep (the magistrate's
// full-bottomed wig: nothing like it among MakeHuman's hair)
const CAST = {
  sister: { hair: 0x6e4c30 }, brother: { hair: 0x654428 }, father: { hair: 0x5a4a3c, beard: 0x5e5248 },
  jakob: { hair: 0x9a9a9a, beard: 0xa8a8a8, drop: ["hair"], skin: [0.8, 0.8, 0.88], brows: 0x8a8070 },
  magistrate: { hair: 0xd8d4cc, beard: 0xb8b4ac, keep: ["hair"], drop: ["beard"], skin: [0.84, 0.82, 0.84] },
  watchman: { hair: 0x3a2a1e, beard: 0x3a2a1e }, albers: { hair: 0x8a8078, hatTrim: true },
};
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
    const m = new THREE.MeshPhysicalMaterial({ map, normalMap: skinNormal(), normalScale: new THREE.Vector2(0.55, -0.55), roughness: 0.6, sheen: 0.3, sheenRoughness: 0.55, sheenColor: new THREE.Color(0.85, 0.45, 0.35), specularIntensity: 0.5 });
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
  if (part === "hair" || part.startsWith("beard")) {
    // (in their own colour — dark, grey, white — the texture giving each strand's light and dark, not its colour)
    const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.35, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.6 });
    m.color.set((part === "hair" ? opts.hair : opts.beard ?? opts.hair) ?? 0x5a3d25);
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

export function fitHead(P, key, opts = {}) {
  const H = MODELS[key + "_head"], scene = P.modelScene; if (!H || !scene) return false;
  const old = skinOf(scene); if (!old) return false;
  const bones = old.skeleton.bones, bi = n => bones.findIndex(b => b.name === n);
  const iHead = bi("head"), iNeck = bi("neck"); if (iHead < 0 || iNeck < 0) return false;
  // (where the neck bone and the head bone stand, in the model's own frame: the neck bends below, the head turns above)
  scene.updateMatrixWorld(true);
  const toM = b => new THREE.Vector3().setFromMatrixPosition(old.skeleton.boneInverses[bones.indexOf(b)].clone().invert()).applyMatrix4(old.bindMatrixInverse);
  const yNeck = toM(bones[iNeck]).y, yHead = toM(bones[iHead]).y;
  // (the top of the body under the clothes, which rose round the old, thicker neck, brought down inside the collar: it
  //  showed round the new one as a grey dome)
  scene.traverse(o => { if (o.isMesh && /_body(_\d+)?$/.test(o.name) && o.material && o.material.userData.part === "skin") { const g = o.geometry.clone(), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 1.44) p.setY(i, 1.44); g.computeVertexNormals(); o.geometry = g; } });
  // (and the linen at the throat and the coat's collar, cut for that thicker neck, drawn in round the new one: they stood
  //  off it like a grey stovepipe)
  let collarC = null; const rims = [];
  scene.traverse(o => { if (!o.isMesh || !o.material || /_head_/.test(o.name)) return; const part = o.material.userData.part;
    if (!/^(linen|coat|vest|shirt|collar)$/.test(part || "")) return;
    // (both faces drawn: past the new, slighter neck you looked into the opening and saw the sky through the coat)
    o.material.side = THREE.DoubleSide;
    const g = o.geometry.clone(), p = g.attributes.position; let cx = 0, cz = 0, k = 0;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 1.43) { cx += p.getX(i); cz += p.getZ(i); k++; }
    if (!k) return; cx /= k; cz /= k;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y <= 1.4) continue; const t = sstep(1.4, 1.5, y), f = 1 - 0.3 * t;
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
    g.computeVertexNormals(); g.computeBoundingSphere(); o.geometry = g; rims.push([g, part, o.name]); });
  // the old head away (its skin, eyes, irises and hair), the new one on its bones
  const C = CAST[key] || {}; opts = { hair: C.hair, beard: C.beard, skin: C.skin, brows: C.brows, ...Object.fromEntries(Object.entries(opts).filter(([, v]) => v != null)) };
  const keep = new Set(C.keep || []);
  // (what of the new head is left off: hair a cap or a bonnet sits close over would come through it — Jakob's grey crop,
  //  Frau Albers' bun — and the magistrate's curled moustache read, beside his old wig, as a black hook at the nose)
  const drop = new Set(C.drop || []);
  // (hair a close cap or bonnet sits over kept only below its edge: whole, it came through — Jakob's crop, Frau Albers'
  //  bun — and left off altogether, the nape of the skin, painted for hair to lie over, showed bare in dark patches)
  let hatLine = null;
  if (opts.hat && C.hatTrim) scene.traverse(o => { if (o.isMesh && /_hat$/.test(o.name)) { o.geometry.computeBoundingBox(); hatLine = Math.min(hatLine ?? 9, o.geometry.boundingBox.min.y + 0.03); } });
  // (a bonnet's back, cut to hang inside the old neck, came out through the fuller nape of the new one in dark spots:
  //  what of it hangs below the ears drawn in, out of sight)
  if (opts.hat === "bonnet") scene.traverse(o => { if (!o.isMesh || !/_hat$/.test(o.name)) return; const g = o.geometry.clone(), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i), z = p.getZ(i); if (y > 1.63) continue;
      // (and its ties, which ran through her throat under the chin)
      if (z > -0.01) { if (y < 1.56) { const f = 0.55; p.setX(i, p.getX(i) * f); p.setZ(i, z * f); } continue; }
      const f = 1 - 0.35 * sstep(1.63, 1.55, y); p.setX(i, p.getX(i) * f); p.setZ(i, z * f); }
    o.geometry = g; });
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
  scene.traverse(o => { if (!o.isMesh || !(/_hat$/.test(o.name) || keep.has((/_(hair)$/.exec(o.name) || [])[1]))) return;
    const g = o.geometry.clone(), p = g.attributes.position; if (/_hat$/.test(o.name)) shiftZ(g); for (let i = 0; i < p.count; i++) moveAt(p, i);
    g.computeBoundingBox(); g.computeBoundingSphere(); o.geometry = g; });
  if (hatLine != null) hatLine -= NECK_DROP;
  scene.traverse(o => { const m = o.isMesh && /_(skin|eyes|iris|hair|beard|tash)$/.exec(o.name); if (m && !/hand/i.test(o.name) && !keep.has(m[1])) o.visible = false; });
  let neckAx = null;
  const face = { meshes: [], keyed: [], eyes: null, t: Math.random() * 10, blink: 2 + Math.random() * 3, blinkT: -1, look: new THREE.Vector2(), lookTo: new THREE.Vector2(), lookT: 1, talk: 0, vis: 0 };
  H.scene.traverse(o => {
    if (!o.isMesh) return;
    const part = (o.name.match(/_head_(\w+)$/) || [, (o.material.name || "").split("_").pop()])[1];
    if (drop.has(part)) return;
    const g = o.geometry.clone(), pos = g.attributes.position, n = pos.count;
    shiftZ(g);
    // (the teeth and tongue drawn in a little: MakeHuman's are cut for its middling jaw, and through a slighter one — the
    //  brother's — the gums showed pink at the chin)
    if (part === "teeth" || part === "tongue") { g.computeBoundingBox(); const c = g.boundingBox.getCenter(new THREE.Vector3());
      for (let i = 0; i < n; i++) pos.setXYZ(i, c.x + (pos.getX(i) - c.x) * 0.9, c.y + (pos.getY(i) - c.y) * 0.92, c.z + (pos.getZ(i) - c.z) * 0.95 - 0.003); }
    if (part === "skin") { const c0 = collarC || [0, 0], ax = [c0[0], neckZ(g, c0[0], c0[1])], rn0 = neckR(g, ax); neckTrim(g, ax, rn0, c0); neckAx = ax;
      for (let i = 0; i < n; i++) { const y = pos.getY(i); if (y > JAW + 0.016) continue; const k = 1 - (1 - NECK_SLIM) * (1 - sstep(JAW - 0.004, JAW + 0.016, y));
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
      for (const [cg, cpart, cname] of rims) { const q = cg.attributes.position; let moved = false, tuck = outer && cpart === "coat" && /_body/.test(cname);
        const lk = (LAYER[cpart] || 1.06) + (cpart === "coat" && !/_body/.test(cname) ? 0.03 : 0);
        if (tuck) { for (let i = 0; i < q.count; i++) { const y = q.getY(i); if (y < 1.468) continue; const dx = q.getX(i) - ax[0], dz = q.getZ(i) - ax[1], r = Math.hypot(dx, dz), t = rn * 0.9;
          if (r > t) { q.setX(i, ax[0] + dx * t / r); q.setZ(i, ax[1] + dz * t / r); moved = true; } }
        }
        for (let i = 0; i < q.count; i++) { const y = q.getY(i); if (y < 1.45) continue;
          if (tuck && y >= 1.468) continue; const dx = q.getX(i) - ax[0], dz = q.getZ(i) - ax[1], r = Math.hypot(dx, dz), want = rn * (tuck ? 1.05 : lk);
          if (r < 1e-4 || r >= want) continue; q.setX(i, ax[0] + dx * want / r); q.setZ(i, ax[1] + dz * want / r); moved = true; }
        if (moved) { cg.computeVertexNormals(); cg.computeBoundingSphere(); } } }
    for (let i = 0; i < n; i++) moveAt(pos, i);
    if (part === "hair" && hatLine != null && g.index) { const ix = g.index.array, kept = [], low = i => pos.getY(i) < hatLine;
      for (let t = 0; t < ix.length; t += 3) if (low(ix[t]) && low(ix[t + 1]) && low(ix[t + 2])) kept.push(ix[t], ix[t + 1], ix[t + 2]);
      g.setIndex(kept); }
    const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const w = sstep(yNeck + 0.02, yHead + 0.02, pos.getY(i));
      si[i * 4] = iHead; si[i * 4 + 1] = iNeck; sw[i * 4] = w; sw[i * 4 + 1] = 1 - w;
    }
    g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(sw, 4));
    const m = new THREE.SkinnedMesh(g, shade(part, o.material, opts));
    m.name = `${key}_head_${part}`; m.userData.noMerge = true; m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true;
    if (o.morphTargetDictionary) { m.morphTargetDictionary = { ...o.morphTargetDictionary }; m.morphTargetInfluences = new Array(o.morphTargetInfluences.length).fill(0); face.keyed.push(m); }
    old.parent.add(m); m.bind(old.skeleton, old.bindMatrix);
    face.meshes.push(m);
    if (part === "eyes") face.eyes = m;
  });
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
    for (const m of face.meshes) { const part = m.name.split("_").pop(); if (part !== "skin" && part !== "hair") continue;
      const q = m.geometry.attributes.position; let moved = false;
      for (let i = 0; i < q.count; i++) { const y = q.getY(i), dx = q.getX(i) - ax, dz = q.getZ(i) - az, r = Math.hypot(dx, dz); if (r < 1e-4 || y < Y0) continue;
        const a = bin(dx, dz); if (y > topS[a] - 0.003) continue;
        // (the inside there: at that height, or the nearest above it the clothes reach)
        let lim = 9; for (let yb = Math.min(NY - 1, Math.floor((y - Y0) / 0.01)); yb < NY && lim > 8; yb++) for (const aa of [a, (a + 1) % NA, (a + NA - 1) % NA]) lim = Math.min(lim, rmin[aa * NY + yb]);
        if (lim > 8) continue; const want = lim - 0.005;
        if (r > want && want > 0.01) { q.setX(i, ax + dx * want / r); q.setZ(i, az + dz * want / r); moved = true; } }
      if (moved) m.geometry.computeBoundingSphere(); }   // (its own normals kept: worked out again, the face's seams showed)
  }
  // ---- a collar band. The clothes at the neck are layer on layer — shirt, kerchief, waistcoat, the body's own coat-top,
  // the coat's collar — each cut for the old, thicker neck and drawn in round the new one, and behind the neck they met
  // and fought in black streaks, slivers of shirt and bare patches. One clean band of the outermost cloth laid round the
  // back and sides over all of them, as a collar sits: standing from the shoulders up against the neck, its edge rolled
  // over with a thickness to it. On the same bones as the cloth under it, so it moves with him ----
  if (neckAx && rims.length) try {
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
        outer.parent.add(m); m.bind(outer.skeleton, outer.bindMatrix); face.band = m;
      }
    }
  } catch (e) { console.warn("collar band", key, e); }
  // (the eyes turn in their sockets: their own vertices turned about each eyeball's middle, by a small shader of their own)
  if (face.eyes) {
    const g = face.eyes.geometry, pos = g.attributes.position, c = [new THREE.Vector3(), new THREE.Vector3()], k = [0, 0];
    for (let i = 0; i < pos.count; i++) { const s = pos.getX(i) > 0 ? 1 : 0; c[s].x += pos.getX(i); c[s].y += pos.getY(i); c[s].z += pos.getZ(i); k[s]++; }
    c[0].divideScalar(Math.max(1, k[0])); c[1].divideScalar(Math.max(1, k[1]));
    // (the middle of each ball a little behind the middle of its front: the mesh is the front of the ball and its cornea)
    for (const v of c) v.z -= 0.004;
    face.look3 = { value: new THREE.Vector2() };
    const em = face.eyes.material;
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
  P.face = face;
  const up0 = P.update;
  P.update = function (dt, speed = 0) {
    const r = up0 ? up0.call(this, dt, speed) : undefined;
    liveFace(P, face, dt);
    return r;
  };
  return true;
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
}

FACE.fit = fitHead;
