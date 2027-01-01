// ===========================================================================
//  FORESTER: RECKONING — Copyright (c) 2026 Roan Fraese / DeadlyDog Productions
// ===========================================================================

// The sky: real clouds with depth to them. They fill a layer of air from about 1.2 to 3.4 km up, built of the noise in
// art/tex/cloud.png, and the light is carried through them: bright where the sun reaches, grey in their bellies, a
// silver edge toward the sun. Working that out for every point of the picture, every frame, would be far too much. So
// the whole sky over you is drawn into one square picture (the "map"), a sixty-fourth of it a frame; the dome only
// looks it up, and colours it by the hour. A finished map fades into the next, so the clouds drift and change shape
// without a step. All of it costs the picture itself less than the two flat layers it takes the place of.

import * as THREE from "three";

const V3 = THREE.Vector3;
// the cube of noise, cut out of its sheet of slices; an even grey till it has loaded (a clear sky)
const N = 64;
const noise = new THREE.Data3DTexture(new Uint8Array(4).fill(0), 1, 1, 1);
noise.wrapS = noise.wrapT = noise.wrapR = THREE.RepeatWrapping; noise.minFilter = noise.magFilter = THREE.LinearFilter;
noise.colorSpace = THREE.NoColorSpace; noise.unpackAlignment = 1; noise.needsUpdate = true;
let loaded = 0;
if (typeof document !== "undefined") {
  const img = new Image();
  img.onload = () => {
    const c = document.createElement("canvas"); c.width = c.height = N * 8;
    const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(img, 0, 0);
    const px = g.getImageData(0, 0, N * 8, N * 8).data, d = new Uint8Array(N * N * N * 4);
    for (let k = 0, o = 0; k < N; k++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, o += 4) {
      const i = (((k >> 3) * N + y) * N * 8 + (k & 7) * N + x) * 4;
      d[o] = px[i]; d[o + 1] = px[i + 1]; d[o + 2] = px[i + 2]; d[o + 3] = 255;
    }
    noise.dispose(); noise.image = { data: d, width: N, height: N, depth: N }; noise.needsUpdate = true; loaded = 1;
  };
  img.src = "art/tex/cloud.png";
}

// a direction above the horizon to a place on the map and back (an octahedron's upper half, turned to fill the square)
const OCT = `
  vec2 skyUv(vec3 d) { d.y = max(d.y, 0.0); vec2 p = d.xz / (abs(d.x) + abs(d.z) + d.y); return vec2(p.x + p.y, p.x - p.y) * 0.5 + 0.5; }
  vec3 skyDir(vec2 uv) { vec2 q = uv * 2.0 - 1.0; vec2 p = vec2(q.x + q.y, q.x - q.y) * 0.5; return normalize(vec3(p.x, 1.0 - abs(p.x) - abs(p.y), p.y)); }`;

const mapM = new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false,
  uniforms: { tN: { value: noise }, sun: { value: new V3(0, 1, 0) }, cover: { value: 0.3 }, t: { value: 0 }, steps: { value: 76 } },
  vertexShader: `out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: `precision highp float; precision highp sampler3D;
    in vec2 vUv; out vec4 o; uniform sampler3D tN; uniform vec3 sun; uniform float cover, t; uniform int steps; ${OCT}
    const float LO = 1200.0, HI = 3400.0, R = 6360000.0;
    // (how thick the cloud is at p; h: how far up the layer)
    float dens(vec3 p, bool fine, out float h) {
      h = (length(p + vec3(0.0, R, 0.0)) - R - LO) / (HI - LO);
      if (h < 0.0 || h > 1.0) return 0.0;
      vec3 w = p + vec3(t * 11.0 + h * 420.0, 0.0, t * 4.5);
      // (where there's cloud at all: broad fields of it, and clear blue between)
      float f = texture(tN, vec3(w.xz / 31000.0, 0.37)).r * 0.55 + texture(tN, vec3(w.zx / 11500.0, 0.81)).g * 0.45;
      float k = smoothstep(0.66 - cover * 0.62, 1.02 - cover * 0.60, f);
      if (k <= 0.001) return 0.0;
      // (flat below, heaped above: the tall ones only where the field is thick)
      float top = mix(0.28, 0.98, k), sh = smoothstep(0.0, 0.07, h) * (1.0 - smoothstep(top * 0.45, top, h));
      vec4 n = texture(tN, w / 4300.0);
      float b = n.r * 0.62 + n.g * 0.38;
      float d = b * sh - (1.0 - k * 0.72);
      d = clamp(d / max(k * 0.72, 0.08), 0.0, 1.0);
      if (fine && d > 0.0) {
        float e = texture(tN, w / 1180.0 + vec3(0.0, t * 0.0011, 0.0)).b * 0.68 + texture(tN, w / 390.0).b * 0.32;
        e = mix(e, 1.0 - e, clamp(h * 2.5, 0.0, 1.0)) * 0.46;
        d = clamp((d - e * (1.0 - d * 0.6)) / (1.0 - e), 0.0, 1.0);
      }
      return d * (0.55 + 0.75 * h);
    }
    float cut(vec3 rd, float r) { float b = R * rd.y; return -b + sqrt(b * b + (R + r) * (R + r) - R * R); }
    void main() {
      vec3 rd = skyDir(vUv); rd.y = max(rd.y, 0.012); rd = normalize(rd);
      float a = cut(rd, LO), b = min(cut(rd, HI), a + 26000.0);
      float n = float(steps), dt = (b - a) / n, j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
      float T = 1.0, lit = 0.0, amb = 0.0, hh, h;
      for (int i = 0; i < steps; i++) {
        vec3 p = rd * (a + (float(i) + j) * dt);
        float d = dens(p, true, h);
        if (d > 0.002) {
          // (how much of the sun comes down to here: six looks toward it, each further than the last)
          float od = 0.0, l = 70.0; vec3 q = p;
          for (int k = 0; k < 6; k++) { q += sun * l; od += dens(q, k < 2, hh) * l; l *= 1.75; }
          // (light turned many times inside the cloud still gets through: a second, gentler falling-off under the first)
          float s = max(exp(-od * 0.0125), exp(-od * 0.0026) * 0.34) * (1.0 - 0.5 * exp(-d * 9.0));
          float ex = exp(-d * min(dt, 420.0) * 0.011), w = T * (1.0 - ex);
          lit += s * w; amb += (0.35 + 0.65 * h) * w; T *= ex;
          if (T < 0.015) break;
        }
      }
      // the high thin ice cloud, drawn out along the wind
      vec3 c = rd * (9000.0 / max(rd.y, 0.05)); vec2 cw = c.xz + vec2(t * 16.0, t * 5.0);
      vec2 cf = cw; cw += (texture(tN, vec3(cw / 70000.0, 0.2)).rg - 0.5) * 2600.0;
      float ci = texture(tN, vec3(cw.x / 46000.0, cw.y / 15000.0, 0.5)).r * 0.55 + texture(tN, vec3(cw.x / 17000.0, cw.y / 4200.0, 0.13)).b * 0.25 + texture(tN, vec3(cw.x / 7000.0, cw.y / 1900.0, 0.43)).b * 0.14;
      ci *= smoothstep(0.35, 0.8, texture(tN, vec3(cf / 90000.0, 0.66)).r); ci = smoothstep(0.34, 0.86, ci);
      float al = 1.0 - T; al = smoothstep(0.0, 1.0, al * 1.02);
      o = vec4(sqrt(clamp(lit / max(1.0 - T, 1e-3), 0.0, 1.0)), clamp(amb / max(1.0 - T, 1e-3), 0.0, 1.0), al, ci);
      o += (j - 0.5) / 255.0;
    }`,
});
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mapM); quad.frustumCulled = false;
const qs = new THREE.Scene(); qs.add(quad); const qc = new THREE.Camera();
qs.matrixWorldAutoUpdate = false;

const TILES = 8;
// the three maps: the one fading out, the one fading in, and the one being drawn
export const SKYMAP = { value: null }, SKYMAP2 = { value: null }, SKYMIX = { value: 1 };
let maps = null, size = 0, tile = 0, drawn = null, ready = false;
const now = { sun: new V3(), k: -1, noise: -1 };
function target(S) { const r = new THREE.WebGLRenderTarget(S, S, { type: THREE.UnsignedByteType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }); r.texture.colorSpace = THREE.NoColorSpace; return r; }
function draw(renderer, rt, x, y, n) {
  const prev = renderer.getRenderTarget(), ac = renderer.autoClear, sh = renderer.shadowMap.autoUpdate, need = renderer.shadowMap.needsUpdate;
  renderer.autoClear = false; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = false;
  const s = size / TILES; rt.scissorTest = true; rt.scissor.set(x * s, y * s, n * s, n * s);
  renderer.setRenderTarget(rt); renderer.render(qs, qc); renderer.setRenderTarget(prev);
  renderer.autoClear = ac; renderer.shadowMap.autoUpdate = sh; renderer.shadowMap.needsUpdate = need;
}
// called once a frame, before the picture: a little more of the next map (or, where the hour or the weather has jumped,
// all of it at once)
// (the sun for the clouds never quite sets: a low one still lights them from the side)
const _s = new V3();
export function tickSky(renderer, { sun, cover, t, fine = true }) {
  const S = fine ? 1536 : 768, U = mapM.uniforms;
  if (!maps || size !== S) { if (maps) for (const m of maps) m.dispose(); size = S; maps = [target(S), target(S), target(S)]; ready = false; }
  _s.copy(sun); _s.y = Math.max(_s.y, 0.09); _s.normalize();
  U.steps.value = fine ? 76 : 36;
  const jump = !ready || now.noise !== loaded || _s.angleTo(now.sun) > 0.12 || Math.abs(cover - now.k) > 0.09;
  if (jump) {
    U.sun.value.copy(_s); U.cover.value = cover; U.t.value = t;
    draw(renderer, maps[0], 0, 0, TILES); SKYMAP.value = SKYMAP2.value = maps[0].texture; SKYMIX.value = 1;
    now.sun.copy(_s); now.k = cover; now.noise = loaded; ready = true; tile = 0; drawn = null; return true;
  }
  // (what the next map shows is fixed as it's begun, so its tiles agree)
  if (tile === 0) { drawn = { sun: _s.clone(), k: cover, t }; }
  U.sun.value.copy(drawn.sun); U.cover.value = drawn.k; U.t.value = drawn.t;
  const o = (tile * 37) % (TILES * TILES);
  draw(renderer, maps[2], o % TILES, Math.floor(o / TILES), 1);
  SKYMIX.value = Math.min(1, (tile + 1) / (TILES * TILES));
  if (++tile >= TILES * TILES) {
    tile = 0; const [a, b, c] = maps; maps = [b, c, a];
    // (b — till now the newer — fades out; c, just finished, in. The first time round both are the same)
    if (SKYMAP2.value === a.texture) maps = [a, c, b];
    SKYMAP.value = maps[0].texture; SKYMAP2.value = maps[1].texture; SKYMIX.value = 0;
    now.sun.copy(drawn.sun); now.k = drawn.k;
  }
  return false;
}

// ---- the dome ----
export function makeSky() {
  const geo = new THREE.SphereGeometry(800, 32, 16);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color(0x4a78b5) }, mid: { value: new THREE.Color(0xc9d6e0) },
      bottom: { value: new THREE.Color(0x9aa9b0) }, sunDir: { value: new V3(0, 1, 0) },
      sunCol: { value: new THREE.Color(0xfff0c0) }, sunSize: { value: 0.99994 }, haze: { value: new THREE.Color(0xc9d6e0) },
      moonK: { value: 0 }, moonPhase: { value: 0.5 }, starK: { value: 0 },
      cloudT: { value: 0 }, cloudK: { value: 0.3 }, cloudLit: { value: 1 }, bowK: { value: 0 },
      tA: SKYMAP, tB: SKYMAP2, mixK: SKYMIX, tN: { value: noise },
    },
    vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `precision highp sampler3D;
      uniform vec3 top, mid, bottom, sunCol, sunDir, haze; uniform float sunSize, moonK, moonPhase, cloudT, cloudK, cloudLit, bowK, mixK, starK; uniform sampler2D tA, tB; uniform sampler3D tN; varying vec3 vP; ${OCT}
      float hg(float c, float g) { float g2 = g * g; return (1.0 - g2) / pow(max(1.0 + g2 - 2.0 * g * c, 1e-3), 1.5); }
      void main(){
        vec3 d = normalize(vP), sd = normalize(sunDir); float h = d.y, s = dot(d, sd), low = 1.0 - smoothstep(0.05, 0.5, sd.y);
        // the air: deep overhead, paling fast into the thick air along the horizon
        float air = 1.0 / (max(h, 0.0) * 9.0 + 1.0);
        vec3 c = h > 0.0 ? mix(top * mix(1.0, 0.72, smoothstep(0.25, 1.0, h)), mid, pow(air, 0.85)) : mix(mid, bottom, clamp(-h * 4.0, 0.0, 1.0));
        float day = 1.0 - moonK;
        // the sun's own glow in it: a wide warm one low along the horizon as it sets, a tight white one round the disc
        // (and opposite a low sun the sky goes dusky and a little violet)
        c *= mix(1.0, 0.72 + 0.28 * (s * 0.5 + 0.5), low * day * 0.9);
        float gl = pow(max(s * 0.5 + 0.5, 0.0), 6.0) * exp(-abs(h) * mix(3.5, 5.5, low));
        c += sunCol * (gl * mix(0.10, 0.42, low) + pow(max(s, 0.0), 28.0) * 0.22 + pow(max(s, 0.0), 420.0) * 0.9) * day;
        float sunD = smoothstep(sunSize, mix(1.0, sunSize, 0.55), s) * day;
        float cov = 0.0;
        // the night's own lights: the Milky Way's long pale band, broken by dust
        if (starK > 0.01 && h > -0.05) {
          vec3 pole = normalize(vec3(0.46, 0.42, -0.78)); float b = dot(d, pole); vec3 q = d * 1.7;
          float n1 = texture(tN, q * 0.31 + 0.2).r, n2 = texture(tN, q * 0.9 + 0.5).r, n3 = texture(tN, q * 2.3).b;
          float band = exp(-pow(b + (n1 - 0.5) * 0.16, 2.0) * 26.0), dust = smoothstep(0.35, 0.75, n2 * 0.7 + n3 * 0.3) * exp(-b * b * 90.0);
          c += vec3(0.62, 0.68, 0.86) * band * (0.35 + 0.9 * n2 * n2) * (1.0 - 0.85 * dust) * 0.045 * starK * smoothstep(-0.02, 0.3, h) * (1.0 - 0.6 * moonK * pow(max(s, 0.0), 2.0));
        }
        if (moonK > 0.0) {
          vec3 ax = normalize(cross(sd, vec3(0.0, 1.0, 0.0))), ay = cross(ax, sd);
          vec2 q = vec2(dot(d, ax), dot(d, ay)) / 0.026; float r2 = dot(q, q), full = 0.4 + 0.6 * abs(cos(moonPhase * 3.1416));
          if (r2 < 1.0 && s > 0.0) {
            vec3 n = vec3(q, sqrt(1.0 - r2));
            float ph = moonPhase * 6.2832, lit = smoothstep(-0.03, 0.22, dot(n, vec3(sin(ph), 0.0, -cos(ph))));
            float sea = smoothstep(0.42, 0.66, texture(tN, n * 0.21 + 0.13).r), pit = texture(tN, n * 0.8).b;
            c = mix(c, vec3(1.0, 0.97, 0.9) * (1.15 - 0.55 * sea) * (0.86 + 0.28 * pit) * (0.03 + 2.1 * lit), moonK * smoothstep(1.0, 0.93, r2));
          }
          c += vec3(0.55, 0.62, 0.78) * (pow(max(s, 0.0), 1400.0) * 0.5 + pow(max(s, 0.0), 60.0) * 0.07) * moonK * full;
        }
        if (h > 0.0) {
          vec2 uv = skyUv(d); vec4 k = mix(texture(tA, uv), texture(tB, uv), mixK);
          float far = exp(-0.055 / max(h, 0.002)), fade = smoothstep(0.004, 0.05, h);
          // (by night, what light there is on them is the moon's: a shade of blue over the dark)
          vec3 sunL = (sunCol * 1.35 + vec3(0.16, 0.14, 0.11) * (1.0 - low)) * cloudLit, ambL = (mix(mid, top, 0.42) * 0.72 + vec3(0.05)) * (0.28 + 0.72 * min(cloudLit, 1.0));
          // the high ice cloud, behind the rest
          float ci = k.a * (1.0 - cloudK * 0.5) * 0.5 * fade;
          c = mix(c, sunL * (0.62 + 0.5 * hg(s, 0.6) * 0.5) + ambL * 0.35, ci * mix(0.5, 1.0, far));
          // the clouds: the sun's light as it came through them, thrown forward toward you where you look into it (the
          // silver edge), and the sky's own light filling their shade
          float lit = k.r * k.r, ph = 0.62 + 0.20 * hg(s, 0.55) + 0.10 * hg(s, 0.84) * (1.0 - k.b * 0.6);
          vec3 cc = sunL * lit * ph * 1.6 + ambL * (0.22 + 0.72 * k.g) * mix(1.0, 0.72, cloudK);
          // (and far off, lost in the same air as the hills)
          cc = mix(mix(mid, haze, 0.4) * (0.9 + 0.25 * lit * day) + sunCol * gl * 0.35 * day, cc, mix(0.25, 1.0, far));
          cov = k.b * fade;
          c = mix(c, cc, cov);
          sunD *= 1.0 - cov; sunD *= 1.0 - ci * 0.5;
        }
        c += (sunCol * 9.0 + 2.0) * sunD;
        // (the last of it, at the very edge, is the same haze that takes the hills, so there's no line between them)
        c = mix(c, haze, 0.85 * exp(-max(h, 0.0) * 17.0));
        // a rainbow, as a shower clears: the bow forty-two degrees round the point opposite the sun, red outside
        // and violet within, fainter toward the ground and the ends
        if (bowK > 0.0 && h > -0.02) {
          float ang = acos(clamp(dot(d, -sd), -1.0, 1.0)), x = (ang - 0.705) / 0.045;
          if (abs(x) < 1.0) {
            vec3 bow = clamp(vec3(1.5 - abs(x - 0.7) * 2.6, 1.5 - abs(x) * 2.6, 1.5 - abs(x + 0.7) * 2.6), 0.0, 1.0);
            c += bow * bowK * 0.32 * smoothstep(-0.02, 0.15, h) * (1.0 - x * x);
          }
        }
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(geo, m);
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  // the stars: a few bright, a great many faint, each its own colour, going out behind the clouds and low in the haze
  let sd = 7; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const n = 3200, p = new Float32Array(n * 3), sc = new Float32Array(n * 3), sz = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const u = r() * Math.PI * 2, y = -0.05 + r() * 1.05, q = Math.sqrt(Math.max(0, 1 - y * y));
    p[i * 3] = q * Math.cos(u) * 700; p[i * 3 + 1] = y * 700; p[i * 3 + 2] = q * Math.sin(u) * 700;
    const mag = Math.pow(r(), 5), b = 0.16 + mag * 1.5, w = r();
    sz[i] = 1.15 + mag * 2.1;
    const t = w < 0.2 ? [1, 0.82, 0.62] : w < 0.55 ? [0.8, 0.89, 1] : [1, 0.97, 0.92];
    sc[i * 3] = b * t[0]; sc[i * 3 + 1] = b * t[1]; sc[i * 3 + 2] = b * t[2];
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(p, 3)); sg.setAttribute("color", new THREE.BufferAttribute(sc, 3)); sg.setAttribute("sz", new THREE.BufferAttribute(sz, 1));
  const sm = new THREE.ShaderMaterial({
    uniforms: { k: m.uniforms.starK, t: m.uniforms.cloudT, px: { value: 1 }, tA: SKYMAP }, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 color; attribute float sz; uniform float k, t, px; uniform sampler2D tA; varying vec3 vC; ${OCT}
      void main() { vec3 d = normalize(position); float cl = texture2D(tA, skyUv(d)).b;
        float tw = 0.82 + 0.18 * sin(t * (3.0 + fract(sz * 91.7) * 5.0) + sz * 400.0) * (1.0 - d.y * 0.7);
        vC = color * k * tw * (1.0 - cl) * smoothstep(0.0, 0.28, d.y); gl_PointSize = sz * px; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 vC; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float a = exp(-dot(q, q) * 2.2); gl_FragColor = vec4(vC * a, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const stars = new THREE.Points(sg, sm);
  stars.frustumCulled = false;
  stars.onBeforeRender = renderer => { sm.uniforms.px.value = Math.max(1, renderer.getDrawingBufferSize(_sz).y / 900); };
  sky.add(stars);
  sky.userData.stars = stars;
  return sky;
}
const _sz = new THREE.Vector2();
