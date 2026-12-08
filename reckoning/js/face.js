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
const NECK_RING = [1.53, 1.57], COLLAR = 1.468;
// (the neck's own width, measured up where nothing's been done to it: a woman's slighter than a man's)
function neckR(g, axis) {
  const p = g.attributes.position; let s = 0, k = 0;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > NECK_RING[0] && y < NECK_RING[1]) { s += Math.hypot(p.getX(i) - axis[0], p.getZ(i) - axis[1]); k++; } }
  return k ? s / k : 0.06;
}
// (never narrower at the bottom than above — it was pinched in there, and from behind looked set on the collar, not
//  grown out of the shoulders — and never wider than a neck flaring into them, so none of it shows through the coat)
function neckTrim(g, axis, rn) {
  const p = g.attributes.position, [cx, cz] = axis;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > 1.56) continue;
    const dx = p.getX(i) - cx, dz = p.getZ(i) - cz, r = Math.hypot(dx, dz); if (r < 1e-4) continue;
    const up = y >= COLLAR - 0.018, rmax = up ? rn * (1 + Math.min(1, Math.max(0, y - COLLAR) / 0.03) * 0.04) : Math.min(rn * 0.95, 0.045 + Math.max(0, y - 1.43) * 1.2), rmin = up ? rn * 0.97 : 0;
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
      p.setX(i, cx + (p.getX(i) - cx) * f); p.setZ(i, cz + (p.getZ(i) - cz) * f); p.setY(i, Math.min(y, 1.475)); }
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
  scene.traverse(o => { const m = o.isMesh && /_(skin|eyes|iris|hair|beard|tash)$/.exec(o.name); if (m && !/hand/i.test(o.name) && !keep.has(m[1])) o.visible = false; });
  const face = { meshes: [], keyed: [], eyes: null, t: Math.random() * 10, blink: 2 + Math.random() * 3, blinkT: -1, look: new THREE.Vector2(), lookTo: new THREE.Vector2(), lookT: 1, talk: 0, vis: 0 };
  H.scene.traverse(o => {
    if (!o.isMesh) return;
    const part = (o.name.match(/_head_(\w+)$/) || [, (o.material.name || "").split("_").pop()])[1];
    if (drop.has(part)) return;
    const g = o.geometry.clone(), pos = g.attributes.position, n = pos.count;
    // (the teeth and tongue drawn in a little: MakeHuman's are cut for its middling jaw, and through a slighter one — the
    //  brother's — the gums showed pink at the chin)
    if (part === "teeth" || part === "tongue") { g.computeBoundingBox(); const c = g.boundingBox.getCenter(new THREE.Vector3());
      for (let i = 0; i < n; i++) pos.setXYZ(i, c.x + (pos.getX(i) - c.x) * 0.9, c.y + (pos.getY(i) - c.y) * 0.92, c.z + (pos.getZ(i) - c.z) * 0.95 - 0.003); }
    if (part === "skin") { const ax = collarC || [0, 0], rn = neckR(g, ax); neckTrim(g, ax, rn);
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
