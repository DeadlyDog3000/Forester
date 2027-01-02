// ===========================================================================
//  FORESTER: RECKONING
//  Copyright (c) 2026 Roan Fraese, trading as DeadlyDog Productions.
//  All rights reserved. See reckoning/LICENSE.
// ===========================================================================

// The pieces every other file leans on: the renderer, the materials, a way of
// building a whole street as one mesh instead of four hundred, and the
// collision the player and the watchmen walk into.

import * as THREE from "three";
import { mergeVertices } from "../lib/utils/BufferGeometryUtils.js";
export { THREE };

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = t => t * t * (3 - 2 * t);
export const TAU = Math.PI * 2;

// Seeded, so a street is the same street every time the game is opened.
export function rng(seed) {
  let s = seed >>> 0;
  const r = () => {
    s |= 0; s = s + 0x6D2B79F5 | 0;
    let t = Math.imul(s ^ s >>> 15, 1 | s);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  r.range = (a, b) => a + r() * (b - a);
  r.pick = arr => arr[Math.floor(r() * arr.length)];
  return r;
}

// Shortest signed difference between two angles.
export function angDiff(a, b) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

// ---------------------------------------------------------------------------
//  renderer
// ---------------------------------------------------------------------------
export const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;

export const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 900);
camera.rotation.order = "YXZ";

addEventListener("resize", () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
});

// ---------------------------------------------------------------------------
//  surface detail: every material gets grain, mottling and wear from a noise
//  in world space, so a painted box reads as timber, plaster or stone rather
//  than as flat colour.
// ---------------------------------------------------------------------------
const DETAIL_GLSL = `
  float dHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float dNoise(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(dHash(i), dHash(i + vec3(1,0,0)), f.x), mix(dHash(i + vec3(0,1,0)), dHash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(dHash(i + vec3(0,0,1)), dHash(i + vec3(1,0,1)), f.x), mix(dHash(i + vec3(0,1,1)), dHash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float dFbm(vec3 p) { return dNoise(p) * 0.5 + dNoise(p * 2.03) * 0.28 + dNoise(p * 4.1) * 0.14 + dNoise(p * 8.3) * 0.08; }
`;
// Real surfaces: photographs of wood, plaster, stone, brick, bark, cloth,
// needles and roof tiles, reduced to their grain (tools/make_textures.py) and
// packed three to an image. Each surface picks one — named, or, for the
// vertex-coloured town, judged from its colour and slope — and it is laid
// on in world space from three sides, so nothing needs texture coordinates.
const texLoader = new THREE.TextureLoader();
const detailTex = ["a", "b", "c"].map(k => {
  const t = texLoader.load(`art/tex/detail_${k}.png`);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4;
  return t;
});
// and each surface's own colour (art/tex/colour.jpg, twelve squares side by side: the eight stuffs, then meadow, forest floor, dirt and cobbles): how each brick, stone, board and
// tile differs from the wall's own colour, so a wall shows its courses and its mortar, not only a grain on a flat
// paint. Cut into the layers of one texture (one sampler for all twelve); a flat grey layer until it has loaded.
const COLOUR_N = 12;
const colourTex = new THREE.DataArrayTexture(new Uint8Array(4 * 4 * COLOUR_N).fill(128), 2, 2, COLOUR_N);
colourTex.wrapS = colourTex.wrapT = THREE.RepeatWrapping; colourTex.colorSpace = THREE.NoColorSpace;
colourTex.magFilter = THREE.LinearFilter; colourTex.minFilter = THREE.LinearMipmapLinearFilter; colourTex.generateMipmaps = true; colourTex.anisotropy = 8;
colourTex.needsUpdate = true;
{
  const img = new Image();
  img.onload = () => {
    // (a square at a time, through one canvas the size of a square: the whole strip at once in one wide canvas came back
    //  mostly empty at 1024 a square)
    // (and at half the size where there isn't the memory for the whole — 48 MB at once — rather than no colour at all)
    let S = img.height, data = null;
    for (; S >= Math.min(256, img.height) && !data; S >>= 1) try { data = new Uint8Array(S * S * 4 * COLOUR_N); } catch (e) { data = null; }
    if (!data) return; S <<= 1;
    const c = document.createElement("canvas"); c.width = c.height = S;
    const g = c.getContext("2d", { willReadFrequently: true });
    for (let k = 0; k < COLOUR_N; k++) { g.clearRect(0, 0, S, S); g.drawImage(img, k * img.height, 0, img.height, img.height, 0, 0, S, S); data.set(g.getImageData(0, 0, S, S).data, k * S * S * 4); }
    // (the grey placeholder's storage let go first, so the texture is made again at its full size)
    colourTex.dispose();
    colourTex.image = { data, width: S, height: S, depth: COLOUR_N };
    colourTex.needsUpdate = true;
  };
  img.src = "art/tex/colour.jpg";
}
// the ground itself (art/tex/ground.jpg and its heights, tools/make_ground.py): six squares — needle litter, moss, sward,
// trodden track, mud, stones — in one layered texture, each evened about its own middle colour so the land's own colour
// stays the land's, with its height kept beside it; and, worked out from the heights, which way each grain of it faces
const GROUND_N = 6;
// (two pictures, N squares in a row — the colour, and how high each part stands — read into a stack of N sheets: the
//  colour about an even mid-grey, so the thing's own colour stays its own, the height beside it, and which way it faces)
function stack(pic, hgt, N, mid) {
  const tex = new THREE.DataArrayTexture(new Uint8Array(4 * 4 * N).fill(mid), 2, 2, N), nrm = new THREE.DataArrayTexture(new Uint8Array(4 * 2 * N).fill(128), 2, 2, N);
  nrm.format = THREE.RGFormat;
  for (const t of [tex, nrm]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.unpackAlignment = 1; t.needsUpdate = true; }
  const get = f => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = "art/tex/" + f + ".jpg"; });
  Promise.all([get(pic), get(hgt)]).then(async ([a, b]) => {
    const S = a.height, px = S * S, d = new Uint8Array(px * 4 * N), n = new Uint8Array(px * 2 * N), c = document.createElement("canvas"); c.width = c.height = S; const g = c.getContext("2d", { willReadFrequently: true });
    const sq = (im, k) => { g.drawImage(im, k * S, 0, S, S, 0, 0, S, S); return g.getImageData(0, 0, S, S).data; }, put = v => v < 0 ? 0 : v > 255 ? 255 : v;
    for (let k = 0; k < N; k++) {
      const A = sq(a, k), m = [0, 0, 0]; for (let i = 0; i < px; i += 7) for (let q = 0; q < 3; q++) m[q] += A[i * 4 + q]; const w = Math.ceil(px / 7), f = m.map(v => mid / (v / w)), o = k * px * 4;
      for (let i = 0; i < px * 4; i += 4) { d[o + i] = put(A[i] * f[0]); d[o + i + 1] = put(A[i + 1] * f[1]); d[o + i + 2] = put(A[i + 2] * f[2]); }
      const H = sq(b, k), e = k * px * 2;
      for (let i = 0; i < px; i++) d[o + i * 4 + 3] = H[i * 4];
      for (let y = 0; y < S; y++) { const u = ((y + S - 1) % S) * S, v = ((y + 1) % S) * S, y0 = y * S; for (let x = 0; x < S; x++) { const l = (x + S - 1) % S, t = (x + 1) % S, j = e + (y0 + x) * 2; n[j] = put(128 + (H[(y0 + l) * 4] - H[(y0 + t) * 4]) * 1.1); n[j + 1] = put(128 + (H[(u + x) * 4] - H[(v + x) * 4]) * 1.1); } }
      await 0;
    }
    tex.dispose(); tex.image = { data: d, width: S, height: S, depth: N }; tex.needsUpdate = true;
    nrm.dispose(); nrm.image = { data: n, width: S, height: S, depth: N }; nrm.needsUpdate = true;
  }).catch(e => console.warn("Reckoning: " + pic + " couldn't be read", e));
  return [tex, nrm];
}
const [groundTex, groundNrm] = stack("ground", "ground_h", GROUND_N, 128);
// (and what the towns are built of: brick, pantiles, limewash, coursed stone, boards, cobbles, slates — tools/make_walls.py)
export const [wallTex, wallNrm] = stack("walls", "walls_h", 7, 100);
export const SURFACE = { auto: -1, none: -2, wood: 0, plaster: 1, stone: 2, brick: 3, bark: 4, cloth: 5, needles: 6, tiles: 7, rock: 8, ground: 9, log: 10 };
export function groundTexture(name, repeat) {
  const t = texLoader.load(`art/tex/${name}.jpg`);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  t.repeat.set(repeat, repeat);
  return t;
}
const SURF_GLSL = `
  uniform sampler2D dTexA, dTexB, dTexC;
  uniform highp sampler2DArray dTexCol;
  // (a log lies on its side: its grain runs along it, so on the walls the photograph is laid on turned a quarter)
  bool dRot = false;
  vec3 dTriCol(int s, vec3 p, vec3 w) {
    float L = float(s);
    return texture(dTexCol, vec3(dRot ? p.yz : p.zy, L)).rgb * w.x + texture(dTexCol, vec3(p.xz, L)).rgb * w.y + texture(dTexCol, vec3(dRot ? p.yx : p.xy, L)).rgb * w.z;
  }
  // the ground: grass, leaf litter, bare earth or stones, judged by the ground's own colour, at two scales so the
  // photographs' squares don't show across a field; and only up close, where it can be seen, not as a shimmer far off
  // which ground photograph (a layer of the colour texture), or -1: bare rock, which is a boulder's own grain
  // (where one ground gives way to the next, the line wanders, ragged, as grass thins onto a track — the colours it
  //  goes by are the terrain's, laid on its corners, and a hard line across them ran ruler-straight along the triangles)
  int dGroundL(vec3 lin, vec3 n, vec3 p, out float k) {
    vec3 c = pow(max(lin, vec3(0.0)), vec3(1.0 / 2.2));
    float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
    float sat = (mx - mn) / max(mx, 1e-3), lum = dot(c, vec3(0.3, 0.59, 0.11));
    float j = texture2D(dTexA, p.xz * 0.045).r * 0.65 + texture2D(dTexB, p.xz * 0.17 + 0.31).g * 0.35 - 0.5;
    k = 0.8;
    if (n.y < 0.6 || (sat < 0.12 + j * 0.05 && lum < 0.7)) return -1;                          // steep or grey: rock
    if (c.g >= c.r * (0.92 + j * 0.12) && sat > 0.12 + j * 0.06) { k = 0.85; return 8; }        // green: grass
    if (lum > 0.5 + j * 0.12) { k = 0.7; return 10; }                                          // pale: sand, dry earth
    if (lum < 0.3 + j * 0.12) return 9;                                                        // dark brown: the forest floor
    k = 0.75; return 10;                                                                       // brown: bare earth
  }
  vec3 dGroundCol(int L, float k, vec3 p, vec3 n, float far) {
    vec3 w = pow(abs(n), vec3(4.0)); w /= (w.x + w.y + w.z);
    vec3 a = dTriCol(L, p * 0.42, w) * 2.0, b = dTriCol(L, p * 0.11 + vec3(0.3, 0.0, 0.7), w) * 2.0;
    vec3 pc = 1.0 + (mix(a, b, 0.4) - 1.0) * 1.5;
    // (the meadow's flowers and the like kept only as light and dark: the ground's own colour is the ground's)
    pc = mix(vec3(dot(pc, vec3(0.3, 0.59, 0.11))), pc, 0.35);
    return mix(vec3(1.0), max(pc, vec3(0.3)), k * (1.0 - smoothstep(30.0, 90.0, far)));
  }
  // the surface's own colour pattern at p, laid on at the scale its grain is (so the two agree): 1 is the wall's colour
  vec3 dSurfCol(int s, vec3 p, vec3 w) {
    float sc = s == 0 ? 0.9 : s == 1 ? 0.21 : s == 2 ? 0.7 : s == 3 ? 0.52 : s == 4 ? 1.1 : s == 5 ? 3.0 : s == 6 ? 0.8 : 0.6;
    return dTriCol(s, p * sc, w) * 2.0;
  }
  // the grain of surface s at world point p, seen from the three axes and blended by the normal
  float dTri(sampler2D t, int ch, vec3 p, vec3 w) {
    vec4 a = texture2D(t, dRot ? p.yz : p.zy), b = texture2D(t, p.xz), c = texture2D(t, dRot ? p.yx : p.xy);
    return dot(vec3(a[ch], b[ch], c[ch]), w);
  }
  float dSurf(int s, vec3 p, vec3 w) {
    if (s == 0) return dTri(dTexA, 0, p * 0.9, w);
    if (s == 1) return dTri(dTexA, 1, p * 0.55, w) * 0.55 + dTri(dTexA, 1, p * 0.21 + vec3(0.37, 0.61, 0.13), w) * 0.45;   // (two scales, so the trowel marks don't repeat)
    if (s == 2) return dTri(dTexA, 2, p * 0.7, w);
    // (brick laid at its size: Hamburg's big Klosterformat bricks, a course about 9.5 cm with its mortar — at 0.9 a course
    //  came out under 6 cm, like a doll's house)
    if (s == 3) return dTri(dTexB, 0, p * 0.52, w);
    if (s == 4) return dTri(dTexB, 1, p * 1.1, w);
    if (s == 5) return dTri(dTexB, 2, p * 3.0, w);
    if (s == 6) return dTri(dTexC, 0, p * 0.8, w);
    if (s == 8) {
      // a boulder's own rock, not a mason's wall: a coarse grain, specks of other stone in it, and a few hairline cracks
      float n = dFbm(p * 2.4), sp = dNoise(p * 17.0), cr = (1.0 - smoothstep(0.0, 0.018, abs(dNoise(p * 0.8 + 4.3) - 0.5))) * smoothstep(0.55, 0.7, dNoise(p * 0.37 + 9.1));   // (cracks only here and there: everywhere, they ran round the stone like the lines on a map)
      return clamp(0.5 + (n - 0.5) * 1.0 + (sp - 0.5) * 0.4 - cr * 0.35, 0.0, 1.0);
    }
    return dTri(dTexC, 1, p * 0.6, w);
  }
  // for the town, painted in vertex colours: what is it made of, judged by its colour and its slope
  int dClassify(vec3 lin, vec3 n) {
    vec3 c = pow(max(lin, vec3(0.0)), vec3(1.0 / 2.2));                          // judge colour as the eye sees it
    float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
    float sat = (mx - mn) / max(mx, 1e-3), lum = dot(c, vec3(0.3, 0.59, 0.11));
    bool slope = abs(n.y) > 0.3 && abs(n.y) < 0.97;
    if (c.g > c.r * 1.03 && c.g > c.b * 1.04 && sat > 0.12) return 6;            // green: foliage
    if (lum > 0.5 && sat < 0.5) return 1;                                         // pale, warm or cool: plaster
    if (slope && lum < 0.5) return 7;                                             // a dark slope: a roof of tiles or slate
    if (c.r > c.g * 1.65 && sat > 0.45 && n.y > 0.97) return 5;                   // red and lying flat: a blanket, a cloth, not brick
    if (c.r > c.g * 1.65 && sat > 0.45) return 3;                                   // red, upright: brick
    if (sat < 0.15) return 2;                                                     // grey: stone
    return 0;                                                                     // browns and the rest: timber
  }
  // everywhere but the city's houses, only what can be told for certain by colour: grey is stone,
  // a warm brown is wood; the rest (cloth, paint, food, foliage) is left its own plain colour
  int dClassifySimple(vec3 lin) {
    vec3 c = pow(max(lin, vec3(0.0)), vec3(1.0 / 2.2));
    float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
    float sat = (mx - mn) / max(mx, 1e-3), lum = dot(c, vec3(0.3, 0.59, 0.11));
    if (sat < 0.14 && lum > 0.2 && lum < 0.75) return 8;                        // (out here, grey is rock, not a wall)
    if (c.r >= c.g && c.g >= c.b * 0.95 && sat > 0.2 && sat < 0.75 && lum < 0.6 && lum > 0.08) return 0;
    return -2;
  }
`;
// THE GROUND: what it is at a point — litter, moss, sward, track, mud or stones — judged from the land's own colour there,
// each giving way to the next raggedly, the higher bits of one standing through the other (grass through litter, stones
// through mud). Each is laid on twice, one turned, and the two traded in patches, so its square never shows.
// (where feet have worn it bare: round the fire, and from door to door — up to sixteen short ways, each from one place to
// another and so wide; laid by cover.js, which keeps the grass off them too)
export const WORN = { a: { value: Array.from({ length: 16 }, () => new THREE.Vector4()) }, r: { value: new Array(16).fill(0) }, n: { value: 0 } };
const GROUND_GLSL = `
  uniform vec4 dWornA[16]; uniform float dWornR[16]; uniform int dWornN;
  float dWorn(vec2 p, float j) {
    float k = 0.0;
    for (int i = 0; i < 16; i++) { if (i >= dWornN) break; vec4 a = dWornA[i]; vec2 d = a.zw - a.xy; float t = clamp(dot(p - a.xy, d) / max(dot(d, d), 1e-4), 0.0, 1.0), R = dWornR[i];
      vec2 m = a.xy + d * t + vec2(-d.y, d.x) * sin(t * 6.2832 + float(i) * 1.7) * 0.045; k = max(k, 1.0 - smoothstep(0.45, 1.25, distance(p, m) / R + j)); }
    return k;
  }
  uniform highp sampler2DArray dTexG, dTexGN;
  vec2 dGN = vec2(0.0); float dGNk = 0.0;
  const mat2 dGR = mat2(0.788, 0.616, -0.616, 0.788);
  vec4 dGLay(int L, vec2 p, float n, vec2 gx, vec2 gy, out float k) {
    float l = float(L);
    vec4 A = textureGrad(dTexG, vec3(p * 0.56, l), gx * 0.56, gy * 0.56), B = textureGrad(dTexG, vec3(dGR * p * 0.41 + 0.37, l), dGR * gx * 0.41, dGR * gy * 0.41);
    k = smoothstep(0.42, 0.58, n + (B.a - A.a) * 0.22); return mix(A, B, k);
  }
  vec2 dGNrm(int L, vec2 p, float k, vec2 gx, vec2 gy) {
    float l = float(L);
    vec2 A = textureGrad(dTexGN, vec3(p * 0.56, l), gx * 0.56, gy * 0.56).rg * 2.0 - 1.0, B = textureGrad(dTexGN, vec3(dGR * p * 0.41 + 0.37, l), dGR * gx * 0.41, dGR * gy * 0.41).rg * 2.0 - 1.0;
    return mix(A, B * dGR, k);
  }
  vec3 dGroundNew(vec3 lin, vec3 nrm, vec3 p, float far, float relief, out float hgt) {
    vec3 c = pow(max(lin, vec3(0.0)), vec3(1.0 / 2.2));
    float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)), sat = (mx - mn) / max(mx, 1e-3), lum = dot(c, vec3(0.3, 0.59, 0.11));
    vec2 gx = dFdx(p.xz), gy = dFdy(p.xz);
    float n1 = textureGrad(dTexA, p.xz * 0.037, gx * 0.037, gy * 0.037).g, n2 = textureGrad(dTexB, p.xz * 0.19 + 0.41, gx * 0.19, gy * 0.19).g, n3 = textureGrad(dTexA, p.zx * 0.0083 + 0.17, gx * 0.0083, gy * 0.0083).g;
    float j = (n1 - 0.5) * 1.1 + (n2 - 0.5) * 0.5;
    float grn = smoothstep(-0.05, 0.05, c.g - c.r * 0.98 + j * 0.07), gry = smoothstep(0.24, 0.13, sat + j * 0.05) * smoothstep(0.8, 0.7, lum);
    float lit = smoothstep(0.33, 0.42, lum + j * 0.1), pale = smoothstep(0.31, 0.42, lum + j * 0.08) * smoothstep(0.62, 0.5, sat), dark = smoothstep(0.23, 0.16, lum + j * 0.05);
    float w[6];
    w[5] = gry; w[2] = (1.0 - gry) * grn * lit; w[1] = (1.0 - gry) * grn * (1.0 - lit);
    w[3] = (1.0 - gry) * (1.0 - grn) * pale; w[4] = (1.0 - gry) * (1.0 - grn) * (1.0 - pale) * dark; w[0] = (1.0 - gry) * (1.0 - grn) * (1.0 - pale) * (1.0 - dark);
    int a = 0, b = 1; float wa = -1.0, wb = -1.0;
    for (int i = 0; i < 6; i++) { if (w[i] > wa) { b = a; wb = wa; a = i; wa = w[i]; } else if (w[i] > wb) { b = i; wb = w[i]; } }
    float pk = clamp(n2 * 0.65 + n1 * 0.35 + 0.0, 0.0, 1.0), ka, kb = 0.0; pk = clamp((pk - 0.5) * 2.2 + 0.5, 0.0, 1.0);
    vec4 A = dGLay(a, p.xz, pk, gx, gy, ka), B = A; float m = 0.0;
    if (wb > 0.03) { B = dGLay(b, p.xz, 1.0 - pk, gx, gy, kb); m = smoothstep(-0.12, 0.12, (wb - wa) * 0.9 + (B.a - A.a) * 0.55 + 0.22 * wb); }
    vec4 q = mix(A, B, m); hgt = q.a;
    float fade = 1.0 - smoothstep(60.0, 170.0, far) * 0.8;
    if (relief > 0.0 && far < 40.0) { dGN = mix(dGNrm(a, p.xz, ka, gx, gy), m > 0.0 ? dGNrm(b, p.xz, kb, gx, gy) : vec2(0.0), m); dGNk = 1.0 - smoothstep(16.0, 40.0, far); }
    vec3 rel = pow(max(q.rgb * 2.0, vec3(0.02)), vec3(1.45));
    // (and broad drifts of lighter and darker, warmer and cooler, so no field is one colour)
    float big = (n3 - 0.5) * 2.2 + (n1 - 0.5) * 0.9;
    return mix(vec3(1.0), rel, fade) * (1.0 + big * 0.22) * mix(vec3(1.0), vec3(1.05, 1.0, 0.9), clamp(big, -1.0, 1.0));
  }
`;
// WALLS AND ROOFS: laid on square to the face they're on — along the wall, and up it; along the eaves, and up the slope.
// Lime plaster has come off in places, low down and under the eaves most, and the brick shows; every wall's stains are its own.
export const WALL_GLSL = `
  uniform highp sampler2DArray dTexW, dTexWN;
  vec3 dWN = vec3(0.0); float dWNk = 0.0;
  vec4 dWLay(float l, vec2 q, vec2 gx, vec2 gy, float k) { return textureGrad(dTexW, vec3(q * k, l), gx * k, gy * k); }
  vec2 dWNr(float l, vec2 q, vec2 gx, vec2 gy, float k) { return textureGrad(dTexWN, vec3(q * k, l), gx * k, gy * k).rg * 2.0 - 1.0; }
  vec3 dRel(vec3 t, float pw) { return pow(t * 2.55, vec3(pw)); }
`;
const WALL_MAIN = `
  // along the face and up it
  vec3 fn = normalize(vDNormal), fT = normalize(cross(vec3(0.0, 1.0, 0.0), fn)), fB = cross(fn, fT);
  vec2 q = abs(fn.y) > 0.985 ? vDWorld.xz : vec2(dot(vDWorld, fT), dot(vDWorld, fB)); if (abs(fn.y) > 0.985) { fT = vec3(1.0, 0.0, 0.0); fB = vec3(0.0, 0.0, 1.0); }
  vec2 gx = dFdx(q), gy = dFdy(q); float wd = distance(vDReal, cameraPosition), outK = 1.0 - dIndoor; vec2 nr; vec4 L;
  vec3 c0 = diffuseColor.rgb; float lm = dot(c0, vec3(0.3, 0.59, 0.11)), nk = 1.0;
  float big = dFbm(vDWorld * 0.23 + 3.0), mid = dFbm(vDWorld * 1.1 + 5.0);
  if (s == 3) {
    L = dWLay(0.0, q, gx, gy, 0.455); nr = dWNr(0.0, q, gx, gy, 0.455);
    c0 = mix(c0, vec3(lm) * vec3(1.55, 0.86, 0.66), 0.55) * 1.25;                    // (burnt clay, not paint)
    diffuseColor.rgb = c0 * dRel(L.rgb, 1.9) * (0.8 + big * 0.45);
  } else if (s == 7) {
    float red = smoothstep(1.25, 1.7, c0.r / max(c0.g, 1e-3)), l = red > 0.5 ? 1.0 : 6.0, k = red > 0.5 ? 0.345 : 0.5;
    L = dWLay(l, q, gx, gy, k); nr = dWNr(l, q, gx, gy, k) * 1.15;
    if (red > 0.5) c0 = mix(c0, vec3(lm) * vec3(1.72, 0.88, 0.58), 0.7) * 1.7; else c0 *= 1.15;
    diffuseColor.rgb = c0 * dRel(L.rgb, 1.35) * (0.72 + big * 0.5); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.09, 0.04), smoothstep(0.52, 0.75, dFbm(vec3(q * vec2(1.6, 0.35), 3.3))) * 0.45 * outK);
  } else if (s == 2) {
    L = dWLay(3.0, q, gx, gy, 0.36); nr = dWNr(3.0, q, gx, gy, 0.36);
    diffuseColor.rgb = c0 * dRel(L.rgb, 1.35) * (0.86 + big * 0.3);
  } else {
    L = dWLay(2.0, q, gx, gy, 0.33); nr = dWNr(2.0, q, gx, gy, 0.33) * 0.8;
    vec3 pl = c0 * dRel(L.rgb, 1.7) * (0.82 + big * 0.32);
    if (dWeather > 0.5 && outK > 0.3) {
      // the rain's long streaks, the splash at the foot, and where it has come away down to the brick
      float hy = vDWorld.y - dGround, run = dFbm(vec3(q.x * 2.2, q.y * 0.16, 1.7)), st = smoothstep(0.5, 0.78, run) * 0.3 + smoothstep(0.52, 0.75, mid) * 0.14;
      pl *= 1.0 - st * vec3(0.8, 0.92, 1.1) * outK;
      float worst = smoothstep(0.45, 0.68, dFbm(vec3(q * 0.1, 7.7))), low = exp(-max(hy, 0.0) * 0.55);
      float gone = dFbm(vec3(q * 0.62, 4.4)) * 0.72 + dFbm(vec3(q * 2.7, 9.1)) * 0.28 + low * 0.13 + worst * 0.07 - (1.0 - L.a) * 0.06;
      float e = smoothstep(0.73, 0.744, gone) * outK;
      if (e > 0.0) {
        vec4 Bk = dWLay(0.0, q, gx, gy, 0.455); vec3 bc = vec3(0.235, 0.12, 0.085) * dRel(Bk.rgb, 1.8) * (0.8 + big * 0.4);
        bc = mix(bc, pl * 0.8, smoothstep(0.55, 0.2, Bk.a) * 0.4);
        pl = mix(pl, bc, e) * (1.0 - 0.45 * smoothstep(0.73, 0.744, gone) * (1.0 - smoothstep(0.744, 0.76, gone)) * outK); nr = mix(nr, dWNr(0.0, q, gx, gy, 0.455), e);
      } else pl *= 1.0 + 0.07 * smoothstep(0.63, 0.655, gone) * outK;
    }
    diffuseColor.rgb = pl;
  }
  diffuseColor.rgb *= 0.7 + 0.42 * L.a;
  dWNk = dRelief > 0.0 ? 1.0 - smoothstep(22.0, 60.0, wd) : 0.0; dWN = (fT * nr.x + fB * nr.y) * nk;
  if (dWeather > 0.5) {
    float up = max(vDNormal.y, 0.0), moss = smoothstep(0.56, 0.74, dFbm(vDWorld * 1.3 + 7.0) + (1.0 - smoothstep(0.0, 0.8, vDWorld.y - dGround)) * 0.2 + up * 0.12) * (1.0 - dSnow) * outK * (s == 1 ? 0.15 : 0.34);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.6, 0.72, 0.38) + vec3(0.008, 0.014, 0.0), moss);
  }
  dHk = 0.0; s = -3;
`;
const SURF_STRENGTH = "float dStrength[9] = float[9](0.75, 0.3, 0.85, 0.8, 0.95, 0.55, 0.8, 0.85, 0.7);";
// how deep each surface's grain stands out, in metres: the grain lit as relief, not only painted on — wood's
// grain and checks, plaster's trowel marks, stone's pits, brick's mortar, bark's furrows, cloth's weave
const SURF_RELIEF = "float dDepth[9] = float[9](0.012, 0.009, 0.018, 0.02, 0.009, 0.005, 0.01, 0.016, 0.02);";   // (bark kept shallow: deeper, its fine furrows lit up as a glitter of white specks on every bough)
// the light bent by a height that changes across the surface (as three's bump map, from the screen-space slope of it)
const RELIEF_GLSL = `
  vec3 dPerturb(vec3 sp, vec3 sn, vec2 dh, float fd) {
    vec3 sx = dFdx(sp), sy = dFdy(sp), r1 = cross(sy, sn), r2 = cross(sn, sx);
    float det = dot(sx, r1) * fd;
    vec3 grad = sign(det) * (dh.x * r1 + dh.y * r2);
    return normalize(abs(det) * sn - grad);
  }
`;

// A COBBLED STREET, on any material lying flat: field stones set close, each its own colour and height, worn round on top,
// dirt and a little moss in the joints, a damp shine on them, puddles in the low places. `k`: how wet and how muddy.
export function cobbled(m, { wet = 0.5, mud = 0.6, quay = false, scale = 0.32 } = {}) {
  m.map = null;
  return addHook(m, sh => {
    sh.uniforms.dTexW = { value: wallTex }; sh.uniforms.dTexWN = { value: wallNrm }; sh.uniforms.cWet = WET; sh.uniforms.cSnow = SNOW; sh.uniforms.cRel = RELIEF;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vStW;").replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvStW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vStW; uniform highp sampler2DArray dTexW, dTexWN; uniform float cWet, cRel, cSnow;
      float stH(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float stN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(stH(i), stH(i + vec2(1, 0)), f.x), mix(stH(i + vec2(0, 1)), stH(i + vec2(1, 1)), f.x), f.y); }
      float stF(vec2 p) { return stN(p) * 0.5 + stN(p * 2.1 + 3.0) * 0.3 + stN(p * 4.3 + 7.0) * 0.2; }
      vec4 stL; vec2 stNr; float stPud, stMud, stK;`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        // (laid in gangs, each a few yards of street at its own lie, so the stones never come round again in rows)
        { vec2 p = vStW.xz * ${scale.toFixed(3)}, gx = dFdx(p), gy = dFdy(p); mat2 R = mat2(0.643, 0.766, -0.766, 0.643);
          vec4 A = textureGrad(dTexW, vec3(p, 5.0), gx, gy), B = textureGrad(dTexW, vec3(R * p + 0.37, 5.0), R * gx, R * gy);
          stK = smoothstep(0.47, 0.53, stF(vStW.xz * 0.085 + 31.0) + (B.a - A.a) * 0.1); stL = mix(A, B, stK);
          vec2 na = textureGrad(dTexWN, vec3(p, 5.0), gx, gy).rg * 2.0 - 1.0, nb = (textureGrad(dTexWN, vec3(R * p + 0.37, 5.0), R * gx, R * gy).rg * 2.0 - 1.0) * R; stNr = mix(na, nb, stK); }
        float big = stF(vStW.xz * 0.05 + 3.0), lowP = stF(vStW.xz * 0.11 + 13.0) * 0.8 + stF(vStW.xz * 0.5) * 0.2;
        stMud = smoothstep(0.42, 0.68, stF(vStW.xz * 0.18)) * ${mud.toFixed(2)};
        stPud = smoothstep(0.66 - cWet * 0.14, 0.72 - cWet * 0.14, lowP - stL.a * 0.075 * (1.0 - cWet * 0.5));
        float quayWet = ${quay ? "smoothstep(-39.0, -45.5, vStW.z)" : "0.0"};
        diffuseColor.rgb *= pow(stL.rgb * 2.55, vec3(1.45)) * (0.66 + 0.42 * stL.a) * (0.72 + big * 0.5);
        // mud trodden into the joints and over the lower stones
        float stM2 = smoothstep(0.55, 0.15, stL.a - (stMud - 0.35) * 0.9);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.062, 0.046, 0.031) * (0.8 + big * 0.6), clamp(stM2, 0.0, 1.0) * (0.45 + 0.5 * stMud));
        float stStraw = smoothstep(0.83, 0.9, stN(vStW.xz * vec2(3.1, 9.0))) * smoothstep(0.5, 0.75, stF(vStW.xz * 0.25 + 5.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.24, 0.12), stStraw * 0.55 * (1.0 - stPud));
        diffuseColor.rgb *= 1.0 - stPud * 0.45 - quayWet * 0.18 - cWet * 0.2;
        // (in winter the snow trodden off the stones and lying in the joints and the quiet corners)
        if (cSnow > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.83, 0.88), cSnow * smoothstep(0.35, 0.75, big * 0.9 + (1.0 - stL.a) * 0.45));`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        normal = normalize(normal + mat3(viewMatrix) * vec3(stNr.x, 0.0, stNr.y) * 1.0 * (1.0 - stPud * 0.97) * (1.0 - smoothstep(20.0, 60.0, length(vViewPosition))) * step(0.001, cRel));`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        roughnessFactor = mix(mix(0.92, 0.6, smoothstep(0.35, 0.75, stL.a) * (${wet.toFixed(2)} + 0.5 * cWet) * (0.6 + 0.8 * big)), 0.08, clamp(stPud * 0.95 + quayWet * 0.3, 0.0, 0.95));`);
  }, "cob" + wet + mud + quay + scale);
}

export const SNOW = { value: 0 };
// (rain: how wet the world out under the sky is, 0 to 1 — eased toward the rain in the engine's frame)
export const WET = { value: 0 };
// (indoors: 0 under the open sky, 1 inside a house or cave — keeps outdoor rain streaks and wet grime off interior walls)
export const INDOOR_K = { value: 0 };
export const TIME_UNI = { value: 0 };
// the axe's notches in standing trunks (up to four at once): for each, the world taken into the notch's own frame —
// x out toward the side it was cut from, y up from the floor of the cut, z across — and (trunk radius, depth, height
// of the sloped face, on). Bark inside the wedge is not drawn: the notch's own faces (engine.js) show through it.
export const NOTCH_M = { value: [0, 1, 2, 3].map(() => new THREE.Matrix4()) }, NOTCH_P = { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) };
// the colour-guessed grain in full (plaster, brick, tiles) only among the city's houses
export const AUTO_FULL = { value: 1 };
// a roofed room where no snow lies: (centre x, centre z, turn, on) and (half across, half deep, eaves height)
export const ROOFED = { value: new THREE.Vector4(0, 0, 0, 0) }, ROOFSIZE = { value: new THREE.Vector3(2.8, 3.3, 0) };
export const RELIEF = { value: 1 };
// the sky's light caught along the edges of things turned away from you — a man's shoulder, a roof's ridge against the
// field — so they stand out from what's behind them (set from the sky's colour and strength, applyAtmo)
export const RIM = { value: new THREE.Color(0, 0, 0) };   // (the graphics setting: 0 turns the relief off)
// (local: the grain laid on in the thing's own space, not the world's — for what's carried in your hands, which
//  would otherwise slide through the world's grain as you turn)
// (limbs: a tree's own branches — whatever of its bark stands further than this from its axis, in its own space — thin
//  away right up against the eye, as its needles do: stood at the trunk with an axe, you'd otherwise be looking out
//  through a cage of bare poles)
// ---- more for a material's shader than its grain: a hook added to it is run after the grain's own, every time the
// material is made — and goes with it when it's copied (for snow, for its own grain, for limbs thinning: noSnow,
// ownGrain, fadeLimbs), which once made a fresh copy with the grain alone and lost the rest without a word ----
const HOOKS = new WeakMap(), HOOKED = new WeakSet();
function runHooks(m, sh, r) { const L = HOOKS.get(m); if (L) for (const [f] of L) f(sh, r); }
function hookKey(m) { const L = HOOKS.get(m); return L ? L.map(h => h[1]).join("") : ""; }
export function addHook(m, fn, key) {
  if (!m) return m;
  let L = HOOKS.get(m); if (!L) HOOKS.set(m, (L = []));
  if (key && L.some(h => h[1] === key)) return m;
  L.push([fn, key || ""]);
  // (a material with no grain of its own: the hooks put on it directly, once)
  if (!m.userData.detail && !HOOKED.has(m)) {
    HOOKED.add(m);
    const prev = m.onBeforeCompile, pk = m.customProgramCacheKey;
    m.onBeforeCompile = (sh, r) => { if (prev) prev.call(m, sh, r); runHooks(m, sh, r); };
    m.customProgramCacheKey = () => (pk ? pk.call(m) : "") + hookKey(m);
  }
  m.needsUpdate = true;
  return m;
}
export function inheritHooks(from, to) {
  const L = HOOKS.get(from); if (!L || from === to) return to;
  for (const [f, k] of L) addHook(to, f, k);
  return to;
}
export function addDetail(material, { scale = 1, amount = 0.22, grain = 0.5, ground = 0, surface = "auto", seeThrough = 0, snow = true, weather = true, local = false, limbs = 0, rim = true, cards = false } = {}) {
  const surf = SURFACE[surface] ?? -1;
  material.userData.detail = { scale, amount, grain, ground, surface, seeThrough, snow, weather, local, limbs, rim, cards };   // (all of it, so a copy — ownGrain, fadeLimbs — is drawn the same: without rim and cards, a copied spruce went frosted)
  const lit = material.isMeshStandardMaterial || material.isMeshLambertMaterial || material.isMeshPhongMaterial;
  material.onBeforeCompile = sh => {
    detailCompile(sh);
    // (leaves and needles on cards, seen from either side: lit the same from both, not turned to face the ground from behind)
    // (a card turned edge-on to you is a hard bright line across the crown, and not a bough: gone, as it turns)
    if (cards) sh.fragmentShader = sh.fragmentShader.replace("#include <alphatest_fragment>", `{ vec3 fnr = cross(dFdx(vViewPosition), dFdy(vViewPosition)); float ev = abs(dot(fnr, vViewPosition)) / max(length(fnr) * length(vViewPosition), 1e-9); diffuseColor.a *= smoothstep(0.07, 0.26, ev); }
      #include <alphatest_fragment>`);
    if (cards) sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", THREE.ShaderChunk.normal_fragment_begin.replace("normal *= faceDirection;", ""))
      // (and no shine on them: seen from under a spruce against the low sun, every card edge-on glared a pale tan, and
      //  the boughs overhead looked dead)
      // (but the light comes through them, as through any leaf held up to it: a little of the sun's on every card,
      //  facing it or not, and more, green, where it stands behind them)
      .replace("#include <aomap_fragment>", `reflectedLight.directSpecular *= 0.12; reflectedLight.indirectSpecular *= 0.12; reflectedLight.indirectDiffuse *= 1.4;
        #if NUM_DIR_LIGHTS > 0
        { float tr = max(dot(-normalize(vViewPosition), directionalLights[0].direction), 0.0);
          reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * (0.24 + 0.55 * tr * tr * tr) * vec3(0.9, 1.05, 0.7); }
        #elif NUM_SUN_LIGHTS > 0
        { float tr = max(dot(-normalize(vViewPosition), sunLights[0].direction), 0.0);
          reflectedLight.directDiffuse += diffuseColor.rgb * sunLights[0].color * (0.24 + 0.55 * tr * tr * tr) * vec3(0.9, 1.05, 0.7); }
        #endif
        #include <aomap_fragment>`);
    // (the rim: lit stuff only — a flat-coloured thing has no light to catch)
    // (and not on leaves and needles: cut out on cards facing every way, their edges caught it all and the woods went
    //  frosted blue-white at noon)
    // (nor on the ground: seen along it, as you always see it, it caught it all and paled to a dusty pink)
    if (lit && rim && surface !== "ground") sh.fragmentShader = sh.fragmentShader.replace("#include <opaque_fragment>", `{
        vec3 rv = normalize(vViewPosition), rf = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
        // (an edge is where the thing itself turns away, not only its shading: cloth bent hard at an elbow or over a
        //  saddle has normals that point anywhere, and the whole bend lit up white)
        float rk = 1.0 - clamp(max(dot(normal, rv), abs(dot(rf, rv)) - 0.2), 0.0, 1.0);
        outgoingLight += dRim * mix(diffuseColor.rgb, vec3(0.6), 0.35) * rk * rk * rk;
      }
      #include <opaque_fragment>`);
  };
  const detailCompile = sh => {
    sh.uniforms.dScale = { value: scale }; sh.uniforms.dAmount = { value: amount }; sh.uniforms.dNear = { value: seeThrough };
    sh.uniforms.dGrain = { value: grain }; sh.uniforms.dGround = { value: ground };
    sh.uniforms.dWet = WET; sh.uniforms.dSnow = snow ? SNOW : { value: 0 }; sh.uniforms.dSnowK = { value: typeof snow === "number" ? snow : 1 }; sh.uniforms.dAutoFull = AUTO_FULL; sh.uniforms.dRoof = ROOFED; sh.uniforms.dRoofSize = ROOFSIZE; sh.uniforms.dRelief = RELIEF; sh.uniforms.dWeather = { value: weather ? 1 : 0 };
    sh.uniforms.dRim = RIM; sh.uniforms.dIndoor = INDOOR_K;
    sh.uniforms.dCanopy = CANOPY.tex; sh.uniforms.dCanopyBox = CANOPY.box; sh.uniforms.dCanopyOn = CANOPY.on; sh.uniforms.dCanopyK = CANOPY.k; sh.uniforms.dCanopyFar = CANOPY.far;
    sh.fragmentShader = sh.fragmentShader.replace("#include <lights_fragment_end>", `
      float dUnder = 0.0, dDens = 0.0;
      if (dCanopyOn > 0.5) {
        vec2 cuv = (vDReal.xz - dCanopyBox.xy) / dCanopyBox.zw;
        if (cuv.x > 0.0 && cuv.y > 0.0 && cuv.x < 1.0 && cuv.y < 1.0) {
          vec2 cs = texture2D(dCanopy, cuv).rg;
          // (in full under the crowns, from the ground up to where the boughs thin; the tops in the sun keep the sky)
          dDens = cs.r * smoothstep(14.0, 5.0, vDReal.y - cs.g);
          dUnder = dDens * dCanopyK;
        }
      }
      #if defined( RE_IndirectDiffuse )
      { vec3 shade = mix(vec3(1.0), vec3(0.4, 0.48, 0.34), dUnder);
        irradiance *= shade;
        #ifdef STANDARD
          iblIrradiance *= shade; radiance *= mix(vec3(1.0), vec3(0.55), dUnder);
        #endif
      }
      #endif
      #include <lights_fragment_end>
      // (and the sun, out past where the shadow map reaches: there the crowns' own shadows aren't drawn, and the floor of
      //  the wood lay in full sun, pale as a field — so it's dimmed by how thick the wood stands, as the shadows would)
      reflectedLight.directDiffuse *= 1.0 - 0.75 * dDens * smoothstep(dCanopyFar.x, dCanopyFar.y, distance(vDReal, cameraPosition));
      reflectedLight.directSpecular *= 1.0 - 0.75 * dDens * smoothstep(dCanopyFar.x, dCanopyFar.y, distance(vDReal, cameraPosition));`);
    if (surface === "ground") { sh.uniforms.dWornA = WORN.a; sh.uniforms.dWornR = WORN.r; sh.uniforms.dWornN = WORN.n; sh.uniforms.dTexG = { value: groundTex }; sh.uniforms.dTexGN = { value: groundNrm }; }
    sh.uniforms.dTexW = { value: wallTex }; sh.uniforms.dTexWN = { value: wallNrm };
    if (surface === "bark") { sh.uniforms.dNotchM = NOTCH_M; sh.uniforms.dNotchP = NOTCH_P; }
    sh.uniforms.dTexA = { value: detailTex[0] }; sh.uniforms.dTexB = { value: detailTex[1] }; sh.uniforms.dTexC = { value: detailTex[2] }; sh.uniforms.dTexCol = { value: colourTex };
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vDWorld; varying vec3 vDNormal; varying vec3 vDReal; varying vec3 vDTrunk;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vec4 dwp = vec4(transformed, 1.0);
        vec3 dn = objectNormal;
        // (the tree's own foot, and how big it's grown: for its lowest boughs, thinned when you stand in under them)
        vec4 dTr = vec4(0.0, 0.0, 0.0, 1.0); float dTs = length(modelMatrix[0].xyz);
        #ifdef USE_INSTANCING
          dwp = instanceMatrix * dwp; dn = mat3(instanceMatrix) * dn; dTr = instanceMatrix * dTr; dTs *= length(instanceMatrix[0].xyz);
        #endif
        // (a whole wood merged into one mesh sits at the world's origin, with no one tree's foot to go by: left out)
        bool dOne = length(modelMatrix[3].xz) > 0.01;
        #ifdef USE_INSTANCING
          dOne = true;
        #endif
        vDTrunk = vec3((modelMatrix * dTr).xz, dOne ? dTs${cards && !limbs && surface === "none" ? " * 0.13" : ""} : 0.0);
        vDReal = (modelMatrix * dwp).xyz;
        ${local ? "vDWorld = dwp.xyz * 2.0; vDNormal = normalize(dn);" : "vDWorld = vDReal; vDNormal = normalize(mat3(modelMatrix) * dn);"}`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vDWorld; varying vec3 vDNormal; varying vec3 vDReal; varying vec3 vDTrunk; uniform vec3 dRim; uniform sampler2D dCanopy; uniform vec4 dCanopyBox; uniform float dCanopyOn, dCanopyK; uniform vec2 dCanopyFar; uniform float dScale, dAmount, dGrain, dGround, dSnow, dAutoFull, dNear, dWet, dIndoor; uniform vec4 dRoof; uniform vec3 dRoofSize; uniform float dRelief, dWeather, dSnowK;" + (surface === "bark" ? "uniform mat4 dNotchM[4]; uniform vec4 dNotchP[4];" : "") + DETAIL_GLSL + SURF_GLSL + RELIEF_GLSL + (surface === "ground" ? GROUND_GLSL : "") + WALL_GLSL)
      .replace("#include <color_fragment>", `#include <color_fragment>
        float dHgt = 0.0, dHk = 0.0, dWetK = 0.0;
        ${surface === "bark" ? `for (int i = 0; i < 4; i++) if (dNotchP[i].w > 0.5) {
          vec3 q = (dNotchM[i] * vec4(vDReal, 1.0)).xyz; vec4 np = dNotchP[i];
          if (q.y > -0.004 && length(q.xz) < np.x * 1.6 && q.x - (np.x - np.y) >= q.y * np.y / np.z) discard;
        }` : ""}
        // leaves and needles right up against the eye (standing inside a tree) are gone, so you see out through them;
        // only a narrow edge a little further off thins away in a fine dither — a wide band of it, never quite clear,
        // laid a screen of dots over the whole view in among the trees
        ${limbs > 0 && local ? `if (length(vDWorld.xz) * 0.5 > ${limbs.toFixed(3)}) {
          float dd = distance(vDReal, cameraPosition), kNear = 1.0 - smoothstep(1.5, 2.25, dd);   // (just as far as the needles thin, or they go first and leave the poles)
          // (standing in under a tree — at its trunk with the axe — its lower boughs all round you go, the crown over your
          //  head kept: a screen of dots and dark needles filled the whole view while you felled a spruce)
          if (vDTrunk.z > 0.0) { float tIn = 1.0 - smoothstep(1.7, 2.6, distance(cameraPosition.xz, vDTrunk.xy) / vDTrunk.z); if (vDReal.y < cameraPosition.y + 1.6) kNear = max(kNear, tIn); }
          if (kNear >= 1.0) discard;
          if (kNear > 0.0) { ivec2 bq = ivec2(mod(gl_FragCoord.xy, 4.0)); float bm[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.); if ((bm[bq.x + bq.y * 4] + 0.5) / 16.0 < kNear) discard; }
        }` : ""}
        if (dNear > 0.0) {
          // (over your head, only what's all but touching you: from the trunk with the axe, the crown thinned away to the
          //  bare limbs over you, a frame of grey poles like an umbrella's)
          float dNr = vDReal.y > cameraPosition.y + 0.5 ? 0.4 : 1.0;
          float dd = distance(vDReal, cameraPosition), kNear = 1.0 - smoothstep(dNear * 0.42 * dNr, dNear * 0.6 * dNr, dd);
          if (vDTrunk.z > 0.0) { float tIn = 1.0 - smoothstep(1.7, 2.6, distance(cameraPosition.xz, vDTrunk.xy) / vDTrunk.z); if (vDReal.y < cameraPosition.y + 1.6) kNear = max(kNear, tIn); }
          if (kNear >= 1.0) discard;
          if (kNear > 0.0) { ivec2 bq = ivec2(mod(gl_FragCoord.xy, 4.0)); float bm[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.); if ((bm[bq.x + bq.y * 4] + 0.5) / 16.0 < kNear) discard; }
        }
        {
          vec3 p = vDWorld * dScale;
          vec3 an = abs(vDNormal);
          // the real surface first
          int s = ${surf};
          if (s == -1) s = dAutoFull > 0.5 ? dClassify(diffuseColor.rgb, vDNormal) : dClassifySimple(diffuseColor.rgb);
          bool wasTile = s == 7;
          if (s == 10) { dRot = true; s = 0; }
          if (s == 9) {
            if (vDNormal.y < 0.6) s = 8;
            ${surface === "ground" ? `else if (true) {
              float gd = distance(vDReal, cameraPosition), gh;
              if (dWornN > 0) { float wn = dWorn(vDReal.xz, (dFbm(vec3(vDReal.xz * 0.9, 2.0)) - 0.5) * 1.5); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.096, 0.063), wn * 0.9); }
              diffuseColor.rgb *= dGroundNew(diffuseColor.rgb, vDNormal, vDReal, gd, dRelief, gh);
              dHgt = gh; dHk = 0.0; s = -2;
            }` : ""}
            else {
              float gk; int L = max(dGroundL(diffuseColor.rgb, vDNormal, vDReal, gk), 8);
              vec3 gc = dGroundCol(L, gk, vDWorld, vDNormal, distance(vDReal, cameraPosition));
              diffuseColor.rgb *= gc;
              // (subtle relief on turf and leaf litter so low morning/evening sun catches the ground)
              float gg = dot(gc, vec3(0.3, 0.59, 0.11));
              dHgt = gg * 0.5 + dFbm(vDWorld * 2.2) * 0.5;
              dHk = 0.011 * dRelief * (1.0 - smoothstep(14.0, 38.0, distance(vDReal, cameraPosition)));
              s = -2;
            }
          }
          ${local ? "" : `if (s == 1 || s == 2 || s == 3 || s == 7) { ${WALL_MAIN} }`}
          ${local ? "" : `if (s == 0 && dRot) {
            // (a log: its bark off, its grain and its checks running along it)
            vec3 fn = normalize(vDNormal + vec3(0.0, 0.0, 1e-4)), fT = normalize(cross(vec3(0.0, 1.0, 0.0), fn) + vec3(1e-4, 0.0, 0.0)), fB = cross(fn, fT);
            vec2 q = vec2(vDWorld.y * 1.25, dot(vDWorld, fT) * 0.8), gx = dFdx(q), gy = dFdy(q); q.y += floor(vDWorld.y * 3.4) * 0.37;
            vec4 L = dWLay(4.0, q, gx, gy, 0.8); vec2 nr = dWNr(4.0, q, gx, gy, 0.8);
            float tone = dNoise(vec3(floor(vDWorld.y * 3.4), 3.1, 7.7));
            diffuseColor.rgb *= mix(vec3(1.0), dRel(L.rgb, 1.15), 0.7) * (0.72 + 0.42 * L.a) * mix(vec3(1.06, 1.0, 0.92), vec3(0.84, 0.86, 0.9), tone);
            dWNk = dRelief > 0.0 ? 1.0 - smoothstep(12.0, 34.0, distance(vDReal, cameraPosition)) : 0.0; dWN = (fT * nr.y + fB * nr.x) * 0.8; s = -3;
          } else if (s == 8 && abs(vDNormal.y) < 0.98) {
            vec3 fn = normalize(vDNormal), fT = normalize(cross(vec3(0.0, 1.0, 0.0), fn)), fB = cross(fn, fT);
            vec2 q = vec2(dot(vDWorld, fT), dot(vDWorld, fB)) + vDWorld.zx * 0.13, gx = dFdx(q), gy = dFdy(q);
            vec4 L = dWLay(2.0, q, gx, gy, 0.62), L2 = dWLay(3.0, q, gx, gy, 0.11); float n = dFbm(vDWorld * 2.4), n2 = dFbm(vDWorld * 0.7 + 5.0);
            diffuseColor.rgb *= pow(L.rgb * 2.55, vec3(2.6)) * (0.55 + n * 0.55 + n2 * 0.45) * mix(vec3(1.07, 1.0, 0.9), vec3(0.94, 0.98, 1.05), n2);
            dWNk = dRelief > 0.0 ? 1.0 - smoothstep(14.0, 40.0, distance(vDReal, cameraPosition)) : 0.0; vec2 nr = dWNr(2.0, q, gx, gy, 0.62) * 2.2 + dWNr(3.0, q, gx, gy, 1.3) * 0.5; dWN = fT * nr.x + fB * nr.y;
            float moss = smoothstep(0.52, 0.72, n2 + max(vDNormal.y, 0.0) * 0.25) * (1.0 - dSnow) * (1.0 - dIndoor) * (dWeather > 0.5 ? 0.55 : 0.0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.075, 0.022) * (0.5 + n), moss); s = -3;
          } else if (s == 0 && dWeather > 0.5) {
            // (sawn and hewn timber: split along its grain, boards side by side, gone grey where the weather's at it)
            vec3 fn = normalize(vDNormal), fT = normalize(cross(vec3(0.0, 1.0, 0.0), fn) + vec3(1e-4, 0.0, 0.0)), fB = cross(fn, fT);
            // (your cabin stands a little turned: its floor and its boards lie along it, not along the map)
            vec2 cy = dRoof.w > 0.5 && distance(vDReal.xz, dRoof.xy) < 4.6 ? vec2(sin(dRoof.z), cos(dRoof.z)) : vec2(0.0, 1.0); vec3 ya = vec3(cy.x, 0.0, cy.y), xa = vec3(cy.y, 0.0, -cy.x);
            vec2 q = abs(fn.y) > 0.9 ? vec2(dot(vDWorld, ya), dot(vDWorld, xa)) : vec2(dot(vDWorld, fT), dot(vDWorld, fB)), gx = dFdx(q), gy = dFdy(q); if (abs(fn.y) > 0.9) { fT = ya; fB = xa; }
            vec4 L = dWLay(4.0, q, gx, gy, 0.72); vec2 nr = dWNr(4.0, q, gx, gy, 0.72);
            float outK = 1.0 - dIndoor, lm = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)), age = smoothstep(0.35, 0.7, dFbm(vDWorld * 0.6 + 2.0));
            vec3 c = mix(diffuseColor.rgb, vec3(lm) * vec3(1.12, 1.0, 0.86) + vec3(0.02, 0.017, 0.013), outK * (0.32 + 0.3 * age)); c = max(c, vec3(0.05, 0.042, 0.034) * outK * step(0.012, lm));
            diffuseColor.rgb = c * mix(vec3(1.0), dRel(L.rgb, 1.8), 0.9) * (0.66 + 0.5 * L.a);
            dWNk = dRelief > 0.0 ? 1.0 - smoothstep(14.0, 40.0, distance(vDReal, cameraPosition)) : 0.0; dWN = (fT * nr.x + fB * nr.y) * 0.9; s = -3;
          }`}
          if (s >= 0) {
            ${SURF_STRENGTH}
            vec3 w = pow(an, vec3(4.0)); w /= (w.x + w.y + w.z);
            float g = dSurf(s, vDWorld, w);
            // the surface's real colour pattern (courses, mortar, boards, stones), and the grain over it, gentler
            ${"float dColK[8] = float[8](0.9, 1.0, 1.0, 1.0, 0.9, 0.6, 0.8, 1.0);"}
            if (s < 8) {
              vec3 pc = dSurfCol(s, vDWorld, w);
              diffuseColor.rgb *= mix(vec3(1.0), pc, dColK[s] * (dRot ? 0.75 : 1.0));
              diffuseColor.rgb *= 1.0 + (g - 0.5) * 0.7 * dStrength[s];
            } else diffuseColor.rgb *= 1.0 + (g - 0.5) * 1.6 * dStrength[s];
            // (the same grain as relief, fading out with distance, where it would only shimmer)
            ${SURF_RELIEF}
            dHk = dDepth[s] * dRelief * (1.0 - smoothstep(18.0, 45.0, distance(vDReal, cameraPosition)));
            dHgt = g;
            // (and the hollows of it a little darker, as dirt and shadow gather in them)
            diffuseColor.rgb *= 1.0 - (1.0 - g) * 0.14 * step(0.001, dHk);
            // weather: what years outdoors do to each stuff
            float up = vDNormal.y, side = 1.0 - an.y, outK = 1.0 - dIndoor * 0.9;
            if (dWeather < 0.5) {}
            else if (s == 0 || s == 4) {
              // timber: every log and board its own shade, warmer or greyer, the grey where the rain gets at it
              float tone = dNoise(vec3(floor(vDWorld.y * 3.2), floor(vDWorld.x * 0.7), floor(vDWorld.z * 0.7)) + 0.37);
              diffuseColor.rgb *= mix(vec3(1.08, 1.02, 0.94), vec3(0.9, 0.9, 0.92), tone) * (0.92 + tone * 0.14);
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.33))), max(up, 0.0) * 0.25 * outK);
            } else if (s == 1) {
              // limewash plaster: broad soft patina and subtle mended patches; outdoor rain-damp only outside
              float cl = dFbm(vDWorld * vec3(0.42, 0.75, 0.42) + 11.0);
              diffuseColor.rgb *= mix(vec3(1.05, 1.03, 0.98), vec3(0.88, 0.85, 0.80), smoothstep(0.35, 0.72, cl));
              float pa = step(0.80, dNoise(floor(vDWorld * vec3(1.5, 2.0, 1.5)) + 5.0));
              diffuseColor.rgb *= 1.0 + pa * 0.04;
              float st = dFbm(vec3(vDWorld.x * 1.4, vDWorld.y * 0.28, vDWorld.z * 1.4) + 3.1) * dNoise(vDWorld * 0.55 + 7.3);
              diffuseColor.rgb *= 1.0 - smoothstep(0.28, 0.62, st) * 0.18 * side * outK;
            }
            if (dWeather > 0.5 && (s == 2 || s == 3 || s == 7 || s == 8)) {
              // stone, brick and tile: moss and lichen on what faces the sky and the wet low courses
              float mn = dFbm(vDWorld * 1.3 + 7.0), wet = max(up, 0.0) * 0.8 + (1.0 - smoothstep(0.0, 0.9, vDWorld.y - dGround)) * 0.6;
              float moss = smoothstep(0.55, 0.75, mn + wet * 0.35) * (1.0 - dSnow) * outK;
              // (a roof's tiles only flecked with lichen: a whole roof gone green read as a different colour of roof)
              diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.78, 0.45) + vec3(0.02, 0.035, 0.0), moss * (s == 7 ? 0.22 : 0.5));
            }
            if (s == 5) {
              // wool and linen: soft grazing velvet lift so coats and skirts read as woven fabric
              float fz = 1.0 - clamp(abs(dot(normalize(vDNormal), normalize(cameraPosition - vDReal))), 0.0, 1.0);
              diffuseColor.rgb += diffuseColor.rgb * (fz * fz) * 0.22;
            }
          }
          // then broad mottling, so no two walls are quite the same
          float broad = dFbm(p * 0.35);
          diffuseColor.rgb *= 1.0 + (broad - 0.5) * 1.1 * dAmount;
          // grime gathers low on walls and in the undersides
          float low = 1.0 - smoothstep(0.0, 1.4, vDWorld.y - dGround);
          diffuseColor.rgb *= 1.0 - low * 0.12 * (1.0 - an.y) - max(-vDNormal.y, 0.0) * 0.12;
          // (and on a wall's foot the street's own dirt: splashed mud and the damp rising, only outdoors)
          if (dWeather > 0.5 && dIndoor < 0.8) {
            float edge = 0.55 + (dFbm(vDWorld * vec3(1.7, 0.4, 1.7) + 2.0) - 0.5) * 0.7;
            float foot = (1.0 - smoothstep(0.0, edge, vDWorld.y - dGround)) * (1.0 - an.y) * (1.0 - dSnow * 0.7) * (1.0 - dIndoor);
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.55, 0.5, 0.42), foot * 0.65);
          }
          // rain: whatever is out under the sky darker for being wet, and what faces up sheened with it (not under the
          //  cabin's roof)
          if (dWet > 0.0 && dWeather > 0.5) {
            float roofed = 0.0;
            if (dRoof.w > 0.5 && vDWorld.y < dRoofSize.z + 2.2) { vec2 wd = vDWorld.xz - dRoof.xy; float wc = cos(dRoof.z), ws = sin(dRoof.z); vec2 wl = vec2(wd.x * wc - wd.y * ws, wd.x * ws + wd.y * wc); if (abs(wl.x) < dRoofSize.x && abs(wl.y) < dRoofSize.y && vDWorld.y < dRoofSize.z + (dRoof.w < 1.5 ? 2.19 - 0.843 * abs(wl.x) : 0.0)) roofed = 1.0; }
            float wk = dWet * (1.0 - roofed);
            diffuseColor.rgb *= 1.0 - 0.24 * wk;
            dWetK = wk * smoothstep(0.35, 0.9, vDNormal.y) * (0.55 + 0.45 * dNoise(vDWorld * 0.7));
          }
          // snow lies on whatever faces the sky, thinner where the noise says so
          if (dSnow > 0.0) {
            // (dSnowK: how much of it lies here — a trodden path keeps only a thin, broken cover)
            // (lying evenly on a pitched roof, with only a little drift in it: thinned by the noise to half-metre blotches,
            //  the tiles showed through in red patches like rust)
            float lie = smoothstep(0.18, 0.6, vDNormal.y + (dNoise(vDWorld * 1.7) - 0.5) * 0.24 + (dNoise(vDWorld * 6.0) - 0.5) * 0.1) * dSnow * dSnowK;
            ${cards ? `// (on leaves and needles — cards whose light is bent up and out, every one of them \"facing the sky\" — only
            //  in clumps along the boughs' tops, the green showing under and between, not a tree turned to sugar)
            lie = smoothstep(0.5, 0.75, dNoise(vDWorld * 2.3 + 4.0) + vDNormal.y * 0.35 - 0.12) * 0.82 * dSnow * dSnowK;` : ""}
            if (wasTile) lie = smoothstep(0.1, 0.34, vDNormal.y + (dNoise(vDWorld * 0.9) - 0.5) * 0.16) * dSnow * dSnowK * 0.96;
            if (dRoof.w > 0.5 && vDWorld.y < dRoofSize.z + 2.2) {   // (up under the log cabin's rafters, too)
              vec2 dd = vDWorld.xz - dRoof.xy; float rc = cos(dRoof.z), rs = sin(dRoof.z);
              vec2 lp = vec2(dd.x * rc - dd.y * rs, dd.x * rs + dd.y * rc);
              if (abs(lp.x) < dRoofSize.x && abs(lp.y) < dRoofSize.y && vDWorld.y < dRoofSize.z + (dRoof.w < 1.5 ? 2.19 - 0.843 * abs(lp.x) : 0.0)) lie = 0.0;
            }
            ${surface === "ground" ? `// (drifted by the wind, its crust a little broken, never a flat white)
            { vec2 q = vDReal.xz, gx = dFdx(q), gy = dFdy(q); vec2 sn = dWNr(2.0, q, gx, gy, 0.21) * 0.9 + dWNr(2.0, q.yx + 3.7, gx.yx, gy.yx, 0.057) * 1.1; float dr = dFbm(vec3(q * 0.35, 1.0)), dr2 = dFbm(vec3(q * vec2(0.9, 0.3), 5.0));
              dGN = mix(dGN, sn * 0.75, lie); dGNk = mix(dGNk, 1.0 - smoothstep(60.0, 140.0, distance(vDReal, cameraPosition)), lie);
              diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.66, 0.72, 0.82), vec3(0.88, 0.9, 0.93), smoothstep(0.3, 0.68, dr * 0.6 + dr2 * 0.4)), lie); }` : "diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.84, 0.87, 0.92), lie);"}
          }
        }`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        // (where the grain is finer than the pixels that show it — bark on a bough seen edge-on, say — its slope from one
        //  pixel to the next is noise, not relief, and lit it is a glitter of white specks: there it fades out)
        { vec2 dhh = vec2(dFdx(dHgt), dFdy(dHgt)); float fw = abs(dhh.x) + abs(dhh.y);
          if (dHk > 0.0) normal = dPerturb(-vViewPosition, normal, dhh * dHk * (1.0 - smoothstep(0.04, 0.16, fw)), faceDirection); }
        if (dWNk > 0.0) normal = normalize(normal + mat3(viewMatrix) * dWN * dWNk * 1.25);
        ${surface === "ground" ? "if (dGNk > 0.0) normal = normalize(normal + mat3(viewMatrix) * vec3(dGN.x, 0.0, dGN.y) * dGNk * 1.15);" : ""}`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + (dNoise(vDWorld * dScale * 2.0) - 0.5) * 0.25, 0.04, 1.0);
        roughnessFactor = mix(roughnessFactor, 0.32, dWetK);`);
  };
  // (and whatever else has been laid on this material — cloth, wear, weathered skin, bark: see addHook)
  { const dc = material.onBeforeCompile; material.onBeforeCompile = (sh, r) => { dc(sh, r); runHooks(material, sh, r); }; }
  material.customProgramCacheKey = () => "detail" + surf + (weather ? "" : "w") + (local ? "l" : "") + (rim ? "" : "r") + (cards ? "c" : "") + (limbs > 0 && local ? "L" + limbs : "") + hookKey(material);   // (limbs too: without it the copy whose limbs thin away close to was handed the plain copy's program, and they never did)
  material.needsUpdate = true;
  return material;
}

// a thing that moves through the world — what's in your hands, a tree as it falls — wears its grain in its own space,
// not the world's, or the grain would slide over it as it moves. (The same stuff, a copy of its material once.)
const OWN_GRAIN = new Map();
export function ownGrain(m) {
  // (leaves and needles on cards keep the shared one: their grain is too fine to swim as a tree falls, and a copy, with no
  //  snow on it, left the clearing's spruces green all winter while the wood behind them was white)
  if (!m || !m.userData || !m.userData.detail || m.userData.detail.local || m.userData.detail.cards) return m;
  let c = OWN_GRAIN.get(m);
  if (!c) { c = m.clone(); c.color = m.color; if (m.emissive) c.emissive = m.emissive; addDetail(c, { ...m.userData.detail, local: true, snow: false }); inheritHooks(m, c); OWN_GRAIN.set(m, c); }
  return c;
}
// a tree's branches let go of close up (its bark, own-grained, copied once more with its limbs to thin away)
const LIMBS = new Map();
export function fadeLimbs(obj, r = 0.27) {
  obj.traverse(o => {
    const m = o.isMesh && o.material, d = m && m.userData && m.userData.detail;
    if (!d || d.surface !== "bark" || !d.local || d.limbs) return;
    let c = LIMBS.get(m);
    if (!c) { c = m.clone(); c.color = m.color; addDetail(c, { ...d, limbs: r }); inheritHooks(m, c); LIMBS.set(m, c); }
    o.material = c;
  });
}
export function ownGrainAll(obj) { obj.traverse(o => { if (o.isMesh && o.material) o.material = Array.isArray(o.material) ? o.material.map(ownGrain) : ownGrain(o.material); }); }

// ---------------------------------------------------------------------------
//  materials — vertex coloured, so one material paints a whole town
// ---------------------------------------------------------------------------
export const MAT = {
  solid: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }),
  rough: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, flatShading: true }),
  // windows with a candle behind them; their glow is turned up at night
  lit: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, emissive: 0xffa94d, emissiveIntensity: 0 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x1b2330, roughness: 0.25, metalness: 0.3 }),
  flame: new THREE.MeshBasicMaterial({ color: 0xffb347 }),
  ember: new THREE.MeshBasicMaterial({ color: 0xff6a1a }),
};
addDetail(MAT.solid, { scale: 1.4, amount: 0.26 });
addDetail(MAT.rough, { scale: 1.1, amount: 0.3, grain: 0.7 });
// (lit windows: candlelight behind leaded glass — never plaster-textured; warm hearth depth & gentle flicker)
addHook(MAT.lit, sh => {
  sh.uniforms.uLitT = TIME_UNI;
  sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vLitW;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvLitW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
  sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vLitW; uniform float uLitT;")
    .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      float wSeed = fract(sin(dot(floor(vLitW.xz * 0.5), vec2(12.9898, 78.233))) * 43758.5453);
      float wFlick = 0.88 + 0.12 * sin(uLitT * (3.2 + wSeed * 2.4) + wSeed * 31.0);
      float wGrad = mix(0.62, 1.25, smoothstep(0.0, 1.0, vMapUv.y) * (1.0 - abs(vMapUv.x - 0.5) * 0.7));
      totalEmissiveRadiance *= wFlick * wGrad * vec3(1.15, 0.92, 0.68);`);
}, "winlit");
// leaded glass, as every window in 1683 had: little diamond panes held in strips of lead, each pane a touch different
// (greenish, uneven, a bubble here and there). On the lit windows the candlelight shows through the panes and not the lead
export const LEADED = (() => {
  if (typeof document === "undefined") return null;
  const S = 256, cv = document.createElement("canvas"); cv.width = cv.height = S; const c = cv.getContext("2d"), R = rng(41);
  const nx = 5, ny = 7, w = S / nx, h = S / ny;
  for (let j = -1; j <= ny; j++) for (let i = -1; i <= nx; i++) for (const o of [0, 0.5]) {
    const x = (i + o) * w, y = (j + o) * h, v = 195 + Math.floor(R() * 60);
    c.fillStyle = `rgb(${v},${Math.min(255, v + 3)},${Math.min(255, v + 8)})`;
    c.beginPath(); c.moveTo(x, y - h / 2); c.lineTo(x + w / 2, y); c.lineTo(x, y + h / 2); c.lineTo(x - w / 2, y); c.closePath(); c.fill();
    if (R() < 0.55) { c.fillStyle = "rgba(255,255,255,0.28)"; c.beginPath(); c.arc(x - w * 0.12, y - h * 0.12, 3 + R() * 5, 0, TAU); c.fill(); }
  }
  c.strokeStyle = "rgb(32,30,28)"; c.lineWidth = 5;
  for (let k = -nx - ny; k <= nx + ny; k++) {
    c.beginPath(); c.moveTo(k * w, 0); c.lineTo(k * w + S * w / h, S); c.stroke();
    c.beginPath(); c.moveTo(k * w, 0); c.lineTo(k * w - S * w / h, S); c.stroke();
  }
  c.lineWidth = 10; c.strokeRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
})();
if (LEADED) { MAT.lit.map = LEADED; MAT.lit.emissiveMap = LEADED; MAT.glass.map = LEADED; }
// (the dark windows of a street, built into one mesh with their own colours: leaded crown glass catching the sky)
MAT.pane = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.13, metalness: 0.52, map: LEADED });

const _mc = {};
// people, and what they carry, never have snow lying on them: their materials (which may be shared with a roof or a
// fence) are swapped for copies of their own that take none — one copy of each, used by everyone
const _noSnow = new WeakMap();
export function noSnow(obj) {
  if (!obj) return obj;
  obj.traverse(o => {
    if (!o.isMesh) return;
    const one = m => {
      if (!m || !m.userData || !m.userData.detail || m.userData.detail.snow === false) return m;
      let c = _noSnow.get(m);
      if (!c) { c = m.clone(); addDetail(c, { ...m.userData.detail, snow: false }); inheritHooks(m, c); _noSnow.set(m, c); }
      return c;
    };
    o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
  });
  return obj;
}
// ---- what bright metal shows: the sky over it and the ground under it ----
// (with nothing to reflect, a metal draws black — an axe's head, a gun's lock, a pan were dark blocks even at noon.
//  One small sky, light above, the horizon paler, the earth dark below, tinted and dimmed by the hour (ENVK, set
//  in applyAtmo) so a blade at night isn't lit by a noon sky)
export const ENVK = { value: new THREE.Color(0.4, 0.42, 0.46) };
// (and once the game is running, the real sky instead: the one overhead, its sun and clouds and hour, rendered into a
//  blurred environment every second or so — SKYENV.tex — so a blade or a pan shows the sky that's actually there, sharp
//  on polished metal and soft on dull; every metal given the painted sky above moves over to it)
export const SKYENV = { tex: null };
// ---- the shade under the trees: how thick the wood stands overhead at every spot (a map the woods bake when they're
//  made: R how close the crowns stand, G the ground's height there), so the forest floor and the trunks and the
//  undergrowth in under them get the dim green light that comes down through the needles, not the open sky's — wherever
//  you stand. (dCanopyK eases it off as you go in under the trees yourself, where the whole sky light is already
//  greened and dimmed for you — see canopyTint in engine.js)
export const CANOPY = { tex: { value: new THREE.DataTexture(new Uint16Array(2), 1, 1, THREE.RGFormat, THREE.HalfFloatType) }, box: { value: new THREE.Vector4(0, 0, 1, 1) }, on: { value: 0 }, k: { value: 1 }, far: { value: new THREE.Vector2(35, 45) } };
CANOPY.tex.value.needsUpdate = true;
const _shined = new Set();
export function setSkyEnv(tex) {
  SKYENV.tex = tex;
  for (const m of _shined) { m.envMap = tex; m.needsUpdate = true; }
  _shined.clear();
}
let _skyCube = null;
function skyCube() {
  if (_skyCube) return _skyCube;
  const face = (top, mid, bot) => {
    const c = document.createElement("canvas"); c.width = c.height = 32; const x = c.getContext("2d"), g = x.createLinearGradient(0, 0, 0, 32);
    g.addColorStop(0, top); g.addColorStop(0.48, mid); g.addColorStop(0.56, "#5a5248"); g.addColorStop(1, bot); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return c;
  };
  const side = () => face("#d8dee6", "#f2f2ee", "#2e2a24"), up = face("#e4e8ee", "#e4e8ee", "#e4e8ee"), dn = face("#262420", "#262420", "#262420");
  _skyCube = new THREE.CubeTexture([side(), side(), up, dn, side(), side()]);
  _skyCube.colorSpace = THREE.SRGBColorSpace; _skyCube.needsUpdate = true;
  return _skyCube;
}
// (how much of a metalness map is metal: a scanned bed or chest carries one that's black but for its nails — only
//  what is mostly metal, an axe's head, a pan, gets the sky; glTF keeps metalness in the blue)
const _metalShare = new WeakMap();
function metalShare(tex) {
  const img = tex && tex.image; if (!img || !img.width || typeof document === "undefined") return 1;
  if (_metalShare.has(img)) return _metalShare.get(img);
  let k = 1;
  try { const c = document.createElement("canvas"); c.width = c.height = 32; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0, 32, 32);
    const d = x.getImageData(0, 0, 32, 32).data; let n = 0; for (let i = 2; i < d.length; i += 4) if (d[i] > 120) n++; k = n / 1024; } catch (e) {}
  _metalShare.set(img, k); return k;
}
export function shine(m) {
  if (!m || !m.isMeshStandardMaterial || m.envMap || (m.metalness || 0) < 0.15) return m;
  if (m.metalnessMap && metalShare(m.metalnessMap) < 0.06) return m;
  m.envMap = SKYENV.tex || skyCube(); m.envMapIntensity = 1;
  if (!SKYENV.tex) _shined.add(m);
  return addHook(m, sh => {
    sh.uniforms.uEnvK = ENVK;
    // (once: a copy can run its source's hooks as well as its own)
    if (sh.fragmentShader.includes("uniform vec3 uEnvK;")) return;
    const tint = c => c.replace(/envMapColor\.rgb \* envMapIntensity/g, "envMapColor.rgb * envMapIntensity * uEnvK");
    sh.fragmentShader = "uniform vec3 uEnvK;\n" + (sh.fragmentShader.includes("#include <envmap_physical_pars_fragment>")
      ? sh.fragmentShader.replace("#include <envmap_physical_pars_fragment>", tint(THREE.ShaderChunk.envmap_physical_pars_fragment))
      : tint(sh.fragmentShader));
  }, "env");
}
shine(MAT.pane);
export function mat(hex, opts = {}) {
  const key = hex + JSON.stringify(opts);
  if (!_mc[key]) {
    // (weather: false — no moss and weathering, for what's under the ground or indoors)
    const { surface, weather, ...o } = opts;
    _mc[key] = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.9, ...o });
    if (!o.metalness) addDetail(_mc[key], { scale: 3, amount: 0.16, grain: 0.4, surface: surface || "auto", weather: weather !== false });
    else shine(_mc[key]);
  }
  return _mc[key];
}

// ---------------------------------------------------------------------------
//  Builder: many coloured shapes, one draw call
// ---------------------------------------------------------------------------
const _col = new THREE.Color();
const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();

// ---- a stone: weathered and rounded, lumpy, flat where it has settled into the ground; never a die with twelve faces ----
// (a handful of shapes made once, each a unit across, and handed out scaled: radius r, and the shape picked by seed. Each
//  carries "shade", the stone's own light and dark — cracks and hollows darker, the tops paler — which the Builder
//  multiplies into whatever colour it is given, and a material with vertexColors reads directly as its "color")
const ROCKS = [];
function rockShape(seed) {
  const R = rng(1000 + seed * 77);
  let g = new THREE.IcosahedronGeometry(1, 3); g.deleteAttribute("normal"); g.deleteAttribute("uv"); g = mergeVertices(g);
  const p = g.attributes.position, n = p.count, sh = new Float32Array(n), col = new Float32Array(n * 3);
  // (a few broad lumps and flats, then finer knobs: sums of waves in random directions, which is enough for a stone)
  const waves = []; for (let i = 0; i < 13; i++) { const d = new THREE.Vector3(R() - 0.5, R() - 0.5, R() - 0.5).normalize(); waves.push([d, i < 3 ? 1.3 + R() : i < 6 ? 3 + R() * 2 : i < 9 ? 7 + R() * 4 : 13 + R() * 6, R() * TAU, i < 3 ? 0.16 : i < 6 ? 0.07 : i < 9 ? 0.026 : 0.012]); }
  const cuts = []; for (let i = 0, nc = 2 + Math.floor(R() * 3); i < nc; i++) cuts.push([new THREE.Vector3(R() - 0.5, (R() - 0.3) * 0.8, R() - 0.5).normalize(), 0.7 + R() * 0.2]);
  const sx = 0.85 + R() * 0.35, sz = 0.85 + R() * 0.35, sy = 0.62 + R() * 0.2, v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(p, i);
    let k = 1, crev = 0;
    for (const [d, f, ph, a] of waves) { const w = Math.sin(v.dot(d) * f + ph); k += w * a; if (a < 0.06) crev += (a < 0.02 ? Math.abs(w) - 0.6 : w) * a; }
    // (one or two flat faces, where it split; and sat flat on the ground below)
    k = Math.min(k, 1.02 + 0.05 * Math.sin(v.x * 2 + seed));
    // (and faces where it split: cut flat across, so it has edges and a shape to it, not an egg's)
    for (const [d, o] of cuts) { const t = v.dot(d) * k; if (t > o) k -= (t - o) / Math.max(0.2, v.dot(d)); }
    let y = v.y * k * sy; if (y < -0.3 * sy) y = -0.3 * sy + (y + 0.3 * sy) * 0.15;
    p.setXYZ(i, v.x * k * sx, y, v.z * k * sz);
    const t = 1.0 + crev * 5 + (v.y > 0 ? v.y * 0.12 : v.y * 0.2) + (R() - 0.5) * 0.06;
    sh[i] = t; col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = t;
  }
  g.setAttribute("shade", new THREE.BufferAttribute(sh, 1)); g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  // (a little uv from where it faces, so a detailed material's grain lies on it rather than smearing)
  const uv = new Float32Array(n * 2); for (let i = 0; i < n; i++) { uv[i * 2] = p.getX(i) + p.getZ(i) * 0.5; uv[i * 2 + 1] = p.getY(i) + p.getZ(i) * 0.5; }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}
export function rockGeo(r = 1, seed) {
  if (!ROCKS.length) for (let i = 0; i < 6; i++) ROCKS.push(rockShape(i));
  const i = seed == null ? Math.floor(Math.random() * ROCKS.length) : ((Math.floor(seed) % ROCKS.length) + ROCKS.length) % ROCKS.length;
  return ROCKS[i].clone().scale(r, r, r);
}

// the same scanned prop many times over — a quay stacked with crates, a cellar of barrels — drawn as one: every copy of a
// piece of it gathered into an InstancedMesh, rather than a draw of its own each (and another for its shadow). Only
// props marked as standing still (userData.prop) are gathered; anything a story moves or opens stays as it was
function instanceProps(m, shadow, receive) {
  const byKey = new Map();
  for (const o of m.children) {
    if (!o.userData.prop) continue;
    o.updateMatrix(); o.updateMatrixWorld(true);   // (m has no parent yet: o's world is m's own space)
    o.traverse(c => { if (c.isMesh && !c.isSkinnedMesh && !c.isInstancedMesh && !Array.isArray(c.material) && c.visible) { const k = c.geometry.uuid + "|" + c.material.uuid; (byKey.get(k) || byKey.set(k, []).get(k)).push(c); } });
  }
  const _m = new THREE.Matrix4(), inv = new THREE.Matrix4().copy(m.matrixWorld).invert();
  for (const list of byKey.values()) {
    if (list.length < 3) continue;
    const im = new THREE.InstancedMesh(list[0].geometry, list[0].material, list.length);
    list.forEach((c, i) => { im.setMatrixAt(i, _m.multiplyMatrices(inv, c.matrixWorld)); c.parent.remove(c); });
    im.castShadow = shadow; im.receiveShadow = receive; im.name = list[0].name; im.computeBoundingSphere(); m.add(im);
  }
  // (a prop left with nothing of its own to draw goes too)
  for (const o of m.children.slice()) if (o.userData.prop) { let any = false; o.traverse(c => { if (c.isMesh) any = true; }); if (!any) m.remove(o); }
}

export class Builder {
  constructor() { this.parts = []; this.objects = []; }
  // (a whole model alongside the merged pieces — a real barrel, a real table — set at its place, and carried by the
  //  mesh this builds)
  object(o, x = 0, y = 0, z = 0, ry = 0, s = 1) { o.position.set(x, y, z); o.rotation.y = ry; o.scale.setScalar(s); this.objects.push(o); return this; }
  // add a geometry, painted one colour, placed by position/rotation/scale
  add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, jitter = 0) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    _e.set(rx, ry, rz, "YXZ");
    _q.setFromEuler(_e);
    _m4.compose(_v.set(x, y, z), _q, _s.set(sx, sy, sz));
    g.applyMatrix4(_m4);
    const n = g.attributes.position.count;
    const c = new Float32Array(n * 3);
    _col.set(color);
    if (jitter) _col.offsetHSL(0, 0, (Math.random() - 0.5) * jitter);
    const shade = g.attributes.shade, own = geo.userData.ownColor && geo.attributes.color ? g.attributes.color : null;   // (a thing of more than one colour brings its own)
    for (let i = 0; i < n; i++) { const k = shade ? shade.getX(i) : 1; c[i * 3] = _col.r * k; c[i * 3 + 1] = _col.g * k; c[i * 3 + 2] = _col.b * k; }
    if (own) for (let i = 0; i < n; i++) { c[i * 3] *= own.getX(i); c[i * 3 + 1] *= own.getY(i); c[i * 3 + 2] *= own.getZ(i); }
    g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    this.parts.push(g);
    return this;
  }
  box(w, h, d, x, y, z, color, ry = 0, jitter = 0) {
    return this.add(BOX, color, x, y, z, 0, ry, 0, w, h, d, jitter);
  }
  build(material = MAT.solid, { shadow = true, receive = true } = {}) {
    const geo = mergeGeos(this.parts);
    this.parts.forEach(p => p.dispose());
    this.parts = [];
    const m = new THREE.Mesh(geo, material);
    m.castShadow = shadow; m.receiveShadow = receive;
    for (const o of this.objects) { o.traverse(c => { if (c.isMesh) { c.castShadow = shadow; c.receiveShadow = receive; } }); m.add(o); }
    this.objects = [];
    instanceProps(m, shadow, receive);
    return m;
  }
  get empty() { return this.parts.length === 0 && this.objects.length === 0; }
}

const BOX = new THREE.BoxGeometry(1, 1, 1);

export function mergeGeos(list) {
  let n = 0;
  for (const g of list) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  let o = 0;
  for (const g of list) {
    const c = g.attributes.position.count;
    pos.set(g.attributes.position.array, o * 3);
    if (!g.attributes.normal) g.computeVertexNormals();
    nor.set(g.attributes.normal.array, o * 3);
    col.set(g.attributes.color.array, o * 3);
    uv.set(g.attributes.uv.array.subarray(0, c * 2), o * 2);
    o += c;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geo.computeBoundingSphere();
  return geo;
}

// A gable roof: a triangular prism, ridge along Z, gables facing ±Z.
export function prismGeo(w, h, d, overhang = 0.35) {
  const W = w / 2 + overhang, D = d / 2 + overhang * 0.6;
  const v = [
    // left slope
    -W, 0, -D, 0, h, -D, 0, h, D,  -W, 0, -D, 0, h, D, -W, 0, D,
    // right slope
    W, 0, -D, W, 0, D, 0, h, D,  W, 0, -D, 0, h, D, 0, h, -D,
    // front gable (+Z)
    -W, 0, D, 0, h, D, W, 0, D,
    // back gable (-Z)
    W, 0, -D, 0, h, -D, -W, 0, -D,
    // underside
    -W, 0, -D, -W, 0, D, W, 0, D,  -W, 0, -D, W, 0, D, W, 0, -D,
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(v), 3));
  g.computeVertexNormals();
  return g;
}

// the wall under a gable: a pentagon face, extruded
export function gableGeo(w, h, t) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false });
  g.translate(0, 0, -t / 2);
  return g;
}

// a model's footing: the extent, in `frame`'s own space, of every face of it that stands across a person's waist
// height (y = h) — walls and posts, not the roof over them nor the steps before them; big low-poly walls have their
// corners only at the floor and the eaves, so their corners alone (in a band) would miss them
export function footingOf(root, frame, h = 1.0) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(frame.matrixWorld).invert(), M = new THREE.Matrix4(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  const take = v => { x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z); };
  root.traverse(o => {
    const g = o.isMesh && !o.isInstancedMesh && o.visible && o.geometry, p = g && g.attributes.position; if (!p) return;
    M.multiplyMatrices(inv, o.matrixWorld);
    const ix = g.index, n = ix ? ix.count : p.count;
    for (let i = 0; i + 2 < n; i += 3) {
      a.fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(M); b.fromBufferAttribute(p, ix ? ix.getX(i + 1) : i + 1).applyMatrix4(M); c.fromBufferAttribute(p, ix ? ix.getX(i + 2) : i + 2).applyMatrix4(M);
      const lo = Math.min(a.y, b.y, c.y), hi = Math.max(a.y, b.y, c.y);
      if (lo > h || hi < h) continue;
      take(a); take(b); take(c);
    }
  });
  return x1 > x0 && z1 > z0 ? { x0, x1, z0, z1 } : null;
}
// ---------------------------------------------------------------------------
//  collision
// ---------------------------------------------------------------------------
// Boxes are axis-aligned, with a top: a crate you can crouch behind is a box
// 1.1 high, a house is a box 12 high. Circles are tree trunks and posts. Both
// sit in a coarse grid so a forest of two thousand trunks costs nine cells.
export class Collision {
  constructor(cell = 8) { this.cell = cell; this.grid = new Map(); this.all = []; }
  key(cx, cz) { return cx * 73856093 ^ cz * 19349663; }
  insert(o) {
    this.all.push(o);
    const c = this.cell;
    const ext = o.type === "box" ? o : o.type === "obox" ? o.bb : { x0: o.x - o.r, x1: o.x + o.r, z0: o.z - o.r, z1: o.z + o.r };
    const x0 = Math.floor(ext.x0 / c), x1 = Math.floor(ext.x1 / c), z0 = Math.floor(ext.z0 / c), z1 = Math.floor(ext.z1 / c);
    o._cells = [];
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
      const k = this.key(i, j);
      if (!this.grid.has(k)) this.grid.set(k, []);
      this.grid.get(k).push(o);
      o._cells.push(k);
    }
    return o;
  }
  remove(o) {
    if (!o) return;
    o.disabled = true;                 // (anything still holding it finds it gone)
    const i = this.all.indexOf(o); if (i >= 0) this.all.splice(i, 1);
    for (const k of o._cells || []) { const a = this.grid.get(k); const j = a ? a.indexOf(o) : -1; if (j >= 0) a.splice(j, 1); }
    o._cells = [];
  }
  // (how far down a thing is solid: to well under the ground it stands on — however low that ground is — but not so far
  //  that it reaches a cave beneath it)
  addBox(x0, z0, x1, z1, y1 = 10, y0 = Math.min(-5, y1 - 40), tag) {
    return this.insert({ type: "box", x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), y0, y1, tag });
  }
  // a box given by centre and size
  addRect(cx, cz, w, d, y1 = 10, y0 = Math.min(-5, y1 - 40), tag) { return this.addBox(cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2, y1, y0, tag); }
  // the extent of everything solid, for fitting a map to it
  bounds() {
    if (!this.all.length) return null;
    const b = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
    for (const o of this.all) {
      if (o.type !== "box" || o.x1 - o.x0 > 400 || o.z1 - o.z0 > 400) continue;
      b.x0 = Math.min(b.x0, o.x0); b.x1 = Math.max(b.x1, o.x1); b.z0 = Math.min(b.z0, o.z0); b.z1 = Math.max(b.z1, o.z1);
    }
    return isFinite(b.x0) ? b : null;
  }
  // a box turned to any angle (a building set down square to the way you faced): centre, half its width and depth,
  // and its turn about the upright
  addOBox(x, z, hw, hd, ry = 0, y1 = 10, y0 = Math.min(-5, y1 - 40), tag) {
    const c = Math.cos(ry), s = Math.sin(ry), ex = Math.abs(c) * hw + Math.abs(s) * hd, ez = Math.abs(s) * hw + Math.abs(c) * hd;
    return this.insert({ type: "obox", x, z, c, s, hw, hd, y0, y1, tag, bb: { x0: x - ex, x1: x + ex, z0: z - ez, z1: z + ez } });
  }
  addCircle(x, z, r, y1 = 10, tag) { return this.insert({ type: "circle", x, z, r, y0: Math.min(-5, y1 - 40), y1, tag }); }
  near(x, z, rad = 2) {
    const c = this.cell, out = new Set();
    for (let i = Math.floor((x - rad) / c); i <= Math.floor((x + rad) / c); i++)
      for (let j = Math.floor((z - rad) / c); j <= Math.floor((z + rad) / c); j++) {
        const a = this.grid.get(this.key(i, j));
        if (a) for (const o of a) out.add(o);
      }
    return out;
  }
  // push a circle of radius r at height band [y, y+h] out of everything
  // (npc: people other than you keep the margin a building asks of them — its walls are a little inside its looks,
  // so that you slip round a corner, but they don't clip through one)
  resolve(p, r, y = 0, h = 1.7, npc = false) {
    for (let pass = 0; pass < 2; pass++) for (const o of this.near(p.x, p.z, r + (npc ? 1.8 : 1))) {
      if (o.disabled || y > o.y1 - 0.05 || y + h < o.y0) continue;
      if (o.type === "box") {
        const cx = clamp(p.x, o.x0, o.x1), cz = clamp(p.z, o.z0, o.z1);
        let dx = p.x - cx, dz = p.z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 < r * r) {
          if (d2 > 1e-8) {
            const d = Math.sqrt(d2);
            p.x = cx + dx / d * r; p.z = cz + dz / d * r;
          } else {
            // centre inside the box: leave by the nearest face
            const l = p.x - o.x0, rr = o.x1 - p.x, f = p.z - o.z0, b = o.z1 - p.z;
            const m = Math.min(l, rr, f, b);
            if (m === l) p.x = o.x0 - r; else if (m === rr) p.x = o.x1 + r;
            else if (m === f) p.z = o.z0 - r; else p.z = o.z1 + r;
          }
        }
      } else if (o.type === "obox") {
        // (into the box's own frame — x along its width, z along its depth — pushed out there, and back)
        const wx = p.x - o.x, wz = p.z - o.z, lx = wx * o.c - wz * o.s, lz = wx * o.s + wz * o.c, pad = npc && o.npcPad || 0;
        const cx = clamp(lx, -o.hw - pad, o.hw + pad), cz = clamp(lz, -o.hd - pad, o.hd + pad);
        let dx = lx - cx, dz = lz - cz, nx = lx, nz = lz;
        const d2 = dx * dx + dz * dz;
        if (d2 < r * r) {
          if (d2 > 1e-8) { const d = Math.sqrt(d2); nx = cx + dx / d * r; nz = cz + dz / d * r; }
          else { const ox = o.hw + pad - Math.abs(lx), oz = o.hd + pad - Math.abs(lz); if (ox < oz) nx = Math.sign(lx || 1) * (o.hw + pad + r); else nz = Math.sign(lz || 1) * (o.hd + pad + r); }
          p.x = o.x + nx * o.c + nz * o.s; p.z = o.z - nx * o.s + nz * o.c;
        }
      } else {
        const dx = p.x - o.x, dz = p.z - o.z, rr = r + o.r + (npc && o.npcPad || 0), d2 = dx * dx + dz * dz;
        if (d2 < rr * rr && d2 > 1e-8) { const d = Math.sqrt(d2); p.x = o.x + dx / d * rr; p.z = o.z + dz / d * rr; }
      }
    }
  }
  // is a point inside anything solid? (used to keep the chase camera out of walls)
  solidAt(x, y, z, pad = 0.15) {
    for (const o of this.near(x, z, 1)) {
      if (o.disabled || y > o.y1 || y < o.y0) continue;
      if (o.type === "box") { if (x > o.x0 - pad && x < o.x1 + pad && z > o.z0 - pad && z < o.z1 + pad) return true; }
      else if (o.type === "obox") { const wx = x - o.x, wz = z - o.z; if (Math.abs(wx * o.c - wz * o.s) < o.hw + pad && Math.abs(wx * o.s + wz * o.c) < o.hd + pad) return true; }
      else if ((x - o.x) ** 2 + (z - o.z) ** 2 < (o.r + pad) ** 2) return true;
    }
    return false;
  }
  // can a watchman at a see b? Boxes only — a trunk is too thin to hide behind.
  lineOfSight(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    const cand = this.near((a.x + b.x) / 2, (a.z + b.z) / 2, len / 2 + 1);
    for (const o of cand) {
      if (o.disabled || o.noSight) continue;
      // a tree trunk, or anything round: closest approach of the sight line to its centre
      if (o.type === "circle") {
        const L2 = dx * dx + dz * dz || 1e-9;
        const t = Math.max(0, Math.min(1, ((o.x - a.x) * dx + (o.z - a.z) * dz) / L2));
        const cx = a.x + dx * t, cz = a.z + dz * t, cy = a.y + dy * t;
        if (t > 0.02 && t < 0.98 && (cx - o.x) ** 2 + (cz - o.z) ** 2 < o.r * o.r && cy > o.y0 && cy < o.y1) return false;
        continue;
      }
      if (o.type !== "box" && o.type !== "obox") continue;
      // slab test on the segment (a turned box: in its own frame)
      let t0 = 0, t1 = 1;
      const slab = (p, d, lo, hi) => {
        if (Math.abs(d) < 1e-9) return p >= lo && p <= hi;
        let u = (lo - p) / d, v = (hi - p) / d;
        if (u > v) [u, v] = [v, u];
        t0 = Math.max(t0, u); t1 = Math.min(t1, v);
        return t0 <= t1;
      };
      if (o.type === "obox") {
        const ax = a.x - o.x, az = a.z - o.z, lx = ax * o.c - az * o.s, lz = ax * o.s + az * o.c, ldx = dx * o.c - dz * o.s, ldz = dx * o.s + dz * o.c;
        if (slab(lx, ldx, -o.hw, o.hw) && slab(a.y, dy, o.y0, o.y1) && slab(lz, ldz, -o.hd, o.hd) && t1 > 0.001 && t0 < 0.999) return false;
        continue;
      }
      if (slab(a.x, dx, o.x0, o.x1) && slab(a.y, dy, o.y0, o.y1) && slab(a.z, dz, o.z0, o.z1) && t1 > 0.001 && t0 < 0.999) return false;
    }
    return true;
  }
}

// (the sky: see skyair.js)
export { makeSky } from "./skyair.js";

// A flickering flame: tongues of fire, white-hot at the root and dark orange where they thin away to nothing (drawn
// additively, so a darker colour is a fainter one), a soft glow round them, sparks going up — and an optional real light.
const FLAME = {};
// FIRE: flames drawn as they move, not solid cones — a little film of a flame, sixteen frames that loop, made once
// here from noise (the tongues licking up and breaking off, white-gold at the heart and red at the edges), shown on a
// few faces that always turn to you; a glow about it; embers that float up and wink out; and over a big fire, smoke.
function noise3(x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), fx = x - X, fy = y - Y, fz = z - Z;
  const h = (i, j, k) => { let n = (i * 374761393 + j * 668265263 + k * 1274126177) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const s = t => t * t * (3 - 2 * t), u = s(fx), v = s(fy), w = s(fz), L = (a, b, t) => a + (b - a) * t;
  return L(L(L(h(X, Y, Z), h(X + 1, Y, Z), u), L(h(X, Y + 1, Z), h(X + 1, Y + 1, Z), u), v), L(L(h(X, Y, Z + 1), h(X + 1, Y, Z + 1), u), L(h(X, Y + 1, Z + 1), h(X + 1, Y + 1, Z + 1), u), v), w);
}
const FRAMES = 16, FW = 64, FH = 128;
function flameParts() {
  if (FLAME.film) return FLAME;
  // the film: four rows of four frames; time goes round a circle through the noise, so the last frame meets the first
  const cv = document.createElement("canvas"); cv.width = FW * 4; cv.height = FH * 4;
  const x = cv.getContext("2d"), img = x.createImageData(cv.width, cv.height), d = img.data;
  for (let f = 0; f < FRAMES; f++) {
    const ang = f / FRAMES * Math.PI * 2, cz = Math.cos(ang) * 1.3, sz = Math.sin(ang) * 1.3, ox = (f % 4) * FW, oy = Math.floor(f / 4) * FH;
    for (let j = 0; j < FH; j++) for (let i = 0; i < FW; i++) {
      const u = (i + 0.5) / FW * 2 - 1, v = 1 - (j + 0.5) / FH;     // (v: 0 at the foot, 1 at the top)
      // the rising turbulence: noise drifting up through the flame, two scales of it
      const n1 = noise3(u * 2.2 + cz, v * 3.2 - ang * 0.9, sz), n2 = noise3(u * 5 + 7 + cz * 1.7, v * 7 - ang * 1.8, sz * 1.7 + 3);
      const turb = n1 * 0.65 + n2 * 0.35;
      // the shape: not one cone but three tongues from a common root, each its own height and sway, licking up, thinning
      //  and tearing off into loose wisps near the top, bent by the turbulence
      const du = u + (turb - 0.5) * 0.6 * v;
      let k = 0;
      for (let t = 0; t < 3; t++) {
        const c = (t - 1) * 0.32 * (0.35 + v) + Math.sin(ang + t * 2.1) * 0.08 * v, ht = t === 1 ? 1 : 0.62 + 0.22 * Math.sin(ang * (t + 1) + t);
        if (v > ht) continue;
        const vt = v / ht, wv = (t === 1 ? 0.5 : 0.34) * Math.pow(1 - vt, 0.6) + 0.03;
        k = Math.max(k, Math.exp(-Math.pow((du - c) / wv, 2) * 1.7) * Math.pow(1 - vt, 0.3));
      }
      k *= 0.42 + turb * 1.15 - v * 0.6;
      // (the torn-off wisps: above the body of the flame, only where the finer noise runs strong)
      k += Math.max(0, n2 - 0.62) * 2.2 * Math.max(0, v - 0.45) * Math.exp(-Math.pow(du / 0.45, 2));
      k = Math.max(0, Math.min(1.2, k * 1.55 - 0.12));
      // (nothing at a frame's very edges, so no frame bleeds into the next)
      k *= Math.min(1, v / 0.05) * Math.min(1, (1 - v) / 0.08) * Math.min(1, (1 - Math.abs(u)) / 0.08);
      const o = ((oy + j) * cv.width + ox + i) * 4;
      // white-gold at the heart, orange, then deep red as it thins
      d[o] = Math.min(255, 255 * Math.min(1, k * 2.2));
      d[o + 1] = Math.min(255, 255 * Math.max(0, Math.min(1, k * 1.5 - 0.25)));
      // (and at the very root, where the wood gives off its gas, a thin blue)
      const root = Math.max(0, 0.16 - v) / 0.16 * Math.exp(-u * u * 3) * Math.min(1, k * 3);
      d[o + 2] = Math.min(255, 255 * (Math.max(0, k - 0.75) * 2.4 + root * 0.55));
      d[o + 3] = Math.min(255, 255 * Math.min(1, k * 1.8));
    }
  }
  x.putImageData(img, 0, 0);
  FLAME.film = new THREE.CanvasTexture(cv); FLAME.film.colorSpace = THREE.SRGBColorSpace;
  FLAME.film.generateMipmaps = false; FLAME.film.minFilter = THREE.LinearFilter;
  FLAME.film.repeat.set(0.25, 0.25);
  const blob = (inner, outer, a0, size = 64) => {
    const c = document.createElement("canvas"); c.width = c.height = size; const g = c.getContext("2d");
    const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2); gr.addColorStop(0, inner); gr.addColorStop(a0, outer); gr.addColorStop(0.75, "rgba(255,95,20,0.06)"); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fillRect(0, 0, size, size); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  FLAME.glow = new THREE.SpriteMaterial({ map: blob("rgba(255,190,95,0.68)", "rgba(255,120,35,0.24)", 0.36, 96), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
  FLAME.ember = new THREE.SpriteMaterial({ map: blob("rgba(255,240,200,1)", "rgba(255,140,40,0.6)", 0.35, 32), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: true });
  // smoke: a soft, uneven puff
  { const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d");
    for (let i = 0; i < 9; i++) { const px = 22 + Math.random() * 20, py = 22 + Math.random() * 20, r = Math.min(10 + Math.random() * 14, px - 1, 63 - px, py - 1, 63 - py), gr = g.createRadialGradient(px, py, 0, px, py, r); gr.addColorStop(0, "rgba(255,255,255,0.32)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }
    FLAME.smokeTex = new THREE.CanvasTexture(c); }
  return FLAME;
}
// (every fire made, so the cold can ask which are near: see temperature.js)
export const FLAMES = new Set();
export function makeFlame(size = 1, light = null) {
  const F = flameParts(), g = new THREE.Group();
  g.userData.heat = size; FLAMES.add(g);
  // the faces of the flame: a tall one in the middle, and smaller ones about it, each at its own place in the film
  const faces = [];
  const n = size >= 4 ? 9 : size >= 2 ? 6 : size >= 0.8 ? 3 : 2;
  for (let i = 0; i < n; i++) {
    const map = F.film.clone(); map.repeat.set(0.25, 0.25);
    // (many flames over a big fire add up where they overlap: each fainter, or their roots burn out to a white blot)
    const m = new THREE.SpriteMaterial({ map, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: true, opacity: n > 4 ? 0.55 : n > 3 ? 0.8 : 1 });
    // (each face of it let in softly at its foot and its sides: cut off square at the picture's edge, a flame stood up off its
    //  logs as a hard-edged block)
    addHook(m, sh => { sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\n{ vec2 fq = fract(vMapUv * 4.0); diffuseColor.a *= smoothstep(0.015, 0.34, fq.y) * smoothstep(0.0, 0.14, fq.x) * smoothstep(1.0, 0.86, fq.x); diffuseColor.rgb *= mix(vec3(0.85, 0.36, 0.09), vec3(1.0, 0.94, 0.8), smoothstep(0.1, 0.6, fq.y)); }"); }, "flamesoft");
    const sp = new THREE.Sprite(m); sp.center.set(0.5, 0.13); sp.renderOrder = 2;
    const main = i === 0, a = i / n * Math.PI * 2 + Math.random();
    const w = (main ? 0.24 : 0.12 + Math.random() * 0.08) * size, h = (main ? 0.5 : 0.24 + Math.random() * 0.2) * size;
    // (a big fire burns along its wood, not from one point: its flames spread over the bed, lower toward the edge)
    const rr = main ? 0 : (n > 4 ? 0.035 + Math.random() * 0.06 : 0.05) * size;
    sp.position.set(Math.cos(a) * rr, 0, Math.sin(a) * rr);
    sp.scale.set(w, h, 1);
    sp.userData = { w, h, ph: Math.random() * FRAMES, fps: 15 + Math.random() * 6, flip: Math.random() < 0.5 };
    if (sp.userData.flip) { map.repeat.x = -0.25; }
    g.add(sp); faces.push(sp);
  }
  const glow = new THREE.Sprite(F.glow); glow.scale.setScalar(0.75 * size); glow.position.y = 0.12 * size; glow.renderOrder = 1; g.add(glow);
  // embers, from a fire big enough to throw them
  const sparks = [];
  if (size >= 1.5) for (let i = 0; i < Math.min(14, Math.round(size * 2.5)); i++) {
    const sp = new THREE.Sprite(F.ember.clone()); sp.scale.setScalar(0.035 * Math.min(2, size / 2)); sp.userData = { t: Math.random(), sp: 0.35 + Math.random() * 0.35, dx: 0, dz: 0, sw: Math.random() * 10 }; sp.renderOrder = 3; g.add(sp); sparks.push(sp);
  }
  // the bed of coals under a proper fire: glowing through the ash, hot spots shifting and pulsing, darker at the rim
  let coals = null;
  if (size >= 2) {
    const cm = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uK: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `varying vec2 vUv; uniform float uT, uK;
        float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          vec2 p = vUv * 9.0;
          float a = n(p + vec2(uT * 0.11, -uT * 0.07)) * 0.6 + n(p * 2.3 - vec2(uT * 0.17, uT * 0.05)) * 0.4;
          float hot = smoothstep(0.42, 0.85, a), edge = smoothstep(0.5, 0.18, length(vUv - 0.5));
          float ash = smoothstep(0.55, 0.75, n(p * 4.1 + 11.0));
          float pulse = 0.72 + 0.28 * sin(uT * 2.3 + a * 9.0);
          vec3 col = mix(vec3(0.5, 0.05, 0.0), vec3(1.0, 0.5, 0.12), hot) * hot * edge * pulse * (1.0 - ash * 0.7) * uK;
          gl_FragColor = vec4(col, 1.0);
        }` });
    coals = new THREE.Mesh(new THREE.CircleGeometry(0.095 * size, 24), cm); coals.rotation.x = -Math.PI / 2; coals.position.y = 0.015; coals.renderOrder = 1; g.add(coals);
  }
  // smoke, over a proper fire
  const smoke = [];
  // (and a thinner, darker trail off a torch's pitch or a small fire)
  if (size >= 1.2) for (let i = 0, ns = size >= 2 ? 7 : 4; i < ns; i++) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: F.smokeTex, color: size >= 2 ? 0x9a948a : 0x5a5650, transparent: true, depthWrite: false, opacity: 0, fog: true }));
    m.userData = { t: i / ns, rot: (Math.random() - 0.5) * 0.6, col: m.material.color.clone() }; m.renderOrder = 1; g.add(m); smoke.push(m);
  }
  g.userData.flame = { faces, glow, sparks, smoke, coals, size, t: Math.random() * 10, light, base: light ? light.intensity : 0 };
  if (light) { light.position.y = 0.25 * size; g.add(light); }
  return g;
}
// (a fire under the open sky by day: the sun drowns its light, and the grass round it isn't washed yellow — set from the
//  sun's strength in applyAtmo; a flame marked dayDim takes it, a hearth indoors doesn't)
export const FIREDAY = { k: 1, sky: 1 };
// smoke, steam and dust drawn as sprites take no light of their own: seen by the daylight there is (SKYLIT, set with the
// hour in applyAtmo), so a battle's powder smoke at night is a dark drift, not a glowing white cloud
export const SKYLIT = { value: 1 };
export function skyLit(m) {
  return addHook(m, sh => { sh.uniforms.uSkyLit = SKYLIT; sh.fragmentShader = "uniform float uSkyLit;\n" + sh.fragmentShader.replace("outgoingLight = diffuseColor.rgb;", "outgoingLight = diffuseColor.rgb * uSkyLit;"); }, "skylit");
}   // (sky: how much daylight there is to see smoke by)
const _flameAt = new THREE.Vector3();
export function flicker(g, dt) {
  const f = g.userData.flame; if (!f) return;
  f.t += dt;
  const k = 0.85 + Math.sin(f.t * 13.1) * 0.08 + Math.sin(f.t * 23.7) * 0.06 + Math.sin(f.t * 5.3) * 0.05;
  const s = f.size || 1;
  // (out: a fire with no light left in it shows no flame either)
  const lit = !f.light || f.base > 0.01;
  // (far off, a fire is drawn plainer: past thirty-odd yards a torch keeps its main flame and its glow, the smaller
  //  flames, the sparks and then the smoke let go — sprites a few pixels high, each a draw of its own; a bigger fire
  //  keeps them further)
  //  (where it is as last drawn: asking afresh worked out every parent's place again, for every flame, every frame)
  _flameAt.setFromMatrixPosition(g.matrixWorld); const d = _flameAt.distanceTo(camera.position) / Math.max(1, s), near = d < 32, mid = d < 64;
  let fi = 0;
  for (const sp of f.faces || []) {
    const u = sp.userData; sp.visible = lit && (near || fi++ === 0); if (!sp.visible) continue;
    const fr = Math.floor(u.ph + f.t * u.fps) % FRAMES, map = sp.material.map;
    map.offset.set((fr % 4) * 0.25 + (u.flip ? 0.25 : 0), 0.75 - Math.floor(fr / 4) * 0.25);
    const breathe = 0.9 + (k - 0.85) * 1.2 + 0.06 * Math.sin(f.t * 3.1 + u.ph);
    sp.scale.set(u.w * (1.02 - (k - 0.85) * 0.4), u.h * breathe, 1);
    sp.material.rotation = Math.sin(f.t * 1.7 + u.ph) * 0.05;
  }
  if (f.coals) { f.coals.visible = !!f.light ? f.base > 0.001 : true; f.coals.material.uniforms.uT.value = f.t; f.coals.material.uniforms.uK.value = lit ? 1 : 0.35; }
  if (f.glow) { f.glow.visible = lit; f.glow.scale.setScalar(0.75 * s * (0.9 + (k - 0.85) * 1.5)); }
  for (const sp of f.sparks || []) {
    const u = sp.userData;
    u.t += dt * u.sp;
    if (u.t > 1) { u.t = 0; u.dx = (Math.random() - 0.5) * 0.5 * s; u.dz = (Math.random() - 0.5) * 0.5 * s; u.sp = 0.3 + Math.random() * 0.4; }
    const t = u.t;
    sp.position.set(u.dx * t + Math.sin(t * 7 + u.sw) * 0.06 * s, 0.12 * s + t * (0.8 + u.sp) * s, u.dz * t + Math.cos(t * 6 + u.sw) * 0.05 * s);
    sp.visible = lit && near && t < 0.92;
    sp.material.opacity = (1 - t) * (0.6 + 0.4 * Math.sin(f.t * 20 + u.sw));
  }
  for (const m of f.smoke || []) {
    const u = m.userData; u.t += dt * 0.16; if (u.t > 1) u.t -= 1;
    const t = u.t;
    m.visible = lit && mid;
    m.position.set(Math.sin(t * 3 + u.rot * 9) * 0.15 * s, 0.35 * s + t * 1.6 * s, Math.cos(t * 2.4 + u.rot * 7) * 0.12 * s);
    m.scale.setScalar((0.25 + t * 0.9) * s);
    m.material.opacity = Math.sin(Math.min(1, t * 1.3) * Math.PI) * 0.22;
    m.material.rotation = u.rot * t * 3;
    // (smoke is seen by the light there is: grey by day, near black by night but where the fire under it lights it)
    if (u.col) m.material.color.copy(u.col).multiplyScalar(Math.max(FIREDAY.sky, (1 - t) * (lit ? 0.5 : 0)));
  }
  if (f.light) f.light.intensity = f.base * (0.8 + (k - 0.85) * 2.5) * (f.dayDim ? FIREDAY.k : 1);
}
