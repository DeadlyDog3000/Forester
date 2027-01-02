// ===========================================================================
//  FORESTER: RECKONING — Copyright (c) 2026 Roan Fraese / DeadlyDog Productions
// ===========================================================================
// THE LOOK OF IT: the world is drawn first into a picture of its own, in full light, and then finished as a painter
// would: the brightest things (a fire, a lit window, the sun on snow) given a soft glow round them; the light brought
// down into the screen's range the filmic way; the darkest shadows lifted a little and cooled, so a shadow is shade and
// not a hole; the highlights warmed; the corners darkened a touch; and a faint grain over all of it. (Cinematic shading,
// in the settings; the Performance preset goes without.)
import { THREE, renderer } from "./core.js";
const _v = new THREE.Vector3(), _f = new THREE.Vector3();

export const post = { on: true, failed: false, ao: true, dof: 0, focus: 10, mistK: 0, mistFloor: -1.0, mistScale: 0.22, mistCol: new THREE.Color(0xc9d6e0) };

const VERT = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
quad.frustumCulled = false;
const scene2 = new THREE.Scene(); scene2.add(quad);
const cam2 = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

// the bright parts, at a quarter of the size: soft-knee threshold so flames, lit windows, and sunsets bloom warmly
const brightM = new THREE.ShaderMaterial({
  uniforms: { tSrc: { value: null }, texel: { value: new THREE.Vector2() }, threshold: { value: 1.35 } },
  vertexShader: VERT, depthTest: false, depthWrite: false,
  fragmentShader: `varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 texel; uniform float threshold;
    void main() {
      vec3 c = vec3(0.0);
      for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) c += texture2D(tSrc, vUv + vec2(i, j) * texel).rgb;
      c /= 9.0;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      float knee = threshold * 0.5;
      float soft = clamp(l - threshold + knee, 0.0, 2.0 * knee);
      soft = (soft * soft) / (4.0 * knee + 1e-4);
      float w = max(soft, l - threshold) / max(l, 1e-4);
      gl_FragColor = vec4(c * clamp(w, 0.0, 2.5), 1.0);
    }`,
});
// a soft blur, one way at a time
const blurM = new THREE.ShaderMaterial({
  uniforms: { tSrc: { value: null }, dir: { value: new THREE.Vector2() } },
  vertexShader: VERT, depthTest: false, depthWrite: false,
  fragmentShader: `varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 dir;
    void main() {
      vec3 c = texture2D(tSrc, vUv).rgb * 0.2270270270;
      c += (texture2D(tSrc, vUv + dir * 1.3846153846).rgb + texture2D(tSrc, vUv - dir * 1.3846153846).rgb) * 0.3162162162;
      c += (texture2D(tSrc, vUv + dir * 3.2307692308).rgb + texture2D(tSrc, vUv - dir * 3.2307692308).rgb) * 0.0702702703;
      gl_FragColor = vec4(c, 1.0);
    }`,
});
// the sun's shafts: the bright sky about the sun kept (what stands in front of it is dark, and so cuts it), then drawn
// out toward the sun in a long radial smear — the light through the trees, the smoke and the ranks
const rayMaskM = new THREE.ShaderMaterial({
  uniforms: { tSrc: { value: null }, sun: { value: new THREE.Vector2(0.5, 0.5) }, aspect: { value: 1 }, threshold: { value: 0.85 } },
  vertexShader: VERT, depthTest: false, depthWrite: false,
  fragmentShader: `varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 sun; uniform float aspect, threshold;
    void main() {
      vec3 c = texture2D(tSrc, vUv).rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      float d = length((vUv - sun) * vec2(aspect, 1.0));
      gl_FragColor = vec4(c * smoothstep(threshold, threshold * 1.75, l) * (1.0 - smoothstep(0.05, 0.8, d)), 1.0);
    }`,
});
const rayBlurM = new THREE.ShaderMaterial({
  uniforms: { tSrc: { value: null }, sun: { value: new THREE.Vector2(0.5, 0.5) }, len: { value: 0.5 } },
  vertexShader: VERT, depthTest: false, depthWrite: false,
  fragmentShader: `varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 sun; uniform float len;
    float rHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 d = (sun - vUv) * len / 28.0; vec2 p = vUv + d * rHash(vUv * 513.0); vec3 c = vec3(0.0); float w = 1.0, ws = 0.0;
      for (int i = 0; i < 28; i++) { c += texture2D(tSrc, p).rgb * w; ws += w; w *= 0.955; p += d; }
      gl_FragColor = vec4(c / ws, 1.0);
    }`,
});
// ---- the shade where things meet: under a man's feet, in a wall's corner, between the gabions — ambient occlusion,
// worked out from the depth of the picture at half its size: sixteen golden-spiral points round each, and how much of
// the open sky above it the surfaces near it take away. Fading out with distance, as the haze takes the detail. ----
const DEPTH = `uniform sampler2D tDepth; uniform float cNear, cFar; uniform vec2 tanF;
  float lin(float d) { return cNear * cFar / (cFar - d * (cFar - cNear)); }
  float zAt(vec2 uv) { return lin(texture2D(tDepth, uv).x); }
  vec3 vpos(vec2 uv, float z) { return vec3((uv * 2.0 - 1.0) * tanF * z, -z); }`;
const aoM = new THREE.ShaderMaterial({
  uniforms: { tDepth: { value: null }, cNear: { value: 0.05 }, cFar: { value: 900 }, tanF: { value: new THREE.Vector2(1, 1) }, texel: { value: new THREE.Vector2() }, radius: { value: 1.05 }, power: { value: 1.75 }, seed: { value: 0 } },
  vertexShader: VERT, depthTest: false, depthWrite: false,
  fragmentShader: `varying vec2 vUv; uniform vec2 texel; uniform float radius, power, seed; ${DEPTH}
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      float d0 = texture2D(tDepth, vUv).x;
      if (d0 >= 0.99999) { gl_FragColor = vec4(1.0); return; }
      float z = lin(d0); vec3 P = vpos(vUv, z);
      if (z > 95.0) { gl_FragColor = vec4(1.0); return; }
      // (the surface's facing, from its neighbours — the nearer of each pair, so an edge doesn't bend it)
      vec3 pl = vpos(vUv - vec2(texel.x, 0.0), zAt(vUv - vec2(texel.x, 0.0))), pr = vpos(vUv + vec2(texel.x, 0.0), zAt(vUv + vec2(texel.x, 0.0)));
      vec3 pd = vpos(vUv - vec2(0.0, texel.y), zAt(vUv - vec2(0.0, texel.y))), pu = vpos(vUv + vec2(0.0, texel.y), zAt(vUv + vec2(0.0, texel.y)));
      vec3 dx = abs(pr.z - P.z) < abs(P.z - pl.z) ? pr - P : P - pl, dy = abs(pu.z - P.z) < abs(P.z - pd.z) ? pu - P : P - pd;
      vec3 N = normalize(cross(dx, dy));
      float rad = radius * (0.8 + 0.4 * smoothstep(2.0, 20.0, z));
      float rpx = rad / (z * tanF.y), a0 = hash(vUv * 731.0 + seed) * 6.2831, occ = 0.0;
      for (int i = 0; i < 16; i++) {
        float f = (float(i) + 0.5) / 16.0, ang = a0 + float(i) * 2.39996;
        vec2 suv = vUv + vec2(cos(ang), sin(ang)) * rpx * sqrt(f) * 0.55;
        vec3 Q = vpos(suv, zAt(suv)), v = Q - P; float vv = dot(v, v), vl = sqrt(vv);
        if (vl < 0.004 * z) continue;
        occ += max(0.0, dot(v / vl, N) - 0.10) * (1.0 - smoothstep(rad * 0.65, rad * 1.45, vl));
      }
      float ao = clamp(1.0 - occ / 16.0 * 2.8, 0.0, 1.0);
      ao = pow(ao, power);
      // (gone into the distance)
      ao = mix(ao, 1.0, smoothstep(42.0, 95.0, z));
      gl_FragColor = vec4(ao, z, 0.0, 1.0);
    }`,
});
// its blur: across and then down, never across an edge in depth (a man's shade doesn't bleed onto the field behind him)
const aoBlurM = new THREE.ShaderMaterial({
  uniforms: { tSrc: { value: null }, dir: { value: new THREE.Vector2() } },
  vertexShader: VERT, depthTest: false, depthWrite: false,
  fragmentShader: `varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 dir;
    void main() {
      vec2 c0 = texture2D(tSrc, vUv).xy; float s = c0.x, w = 1.0;
      for (int i = -3; i <= 3; i++) { if (i == 0) continue;
        vec2 c = texture2D(tSrc, vUv + dir * float(i)).xy; float k = exp(-float(i * i) / 6.0) * (1.0 - smoothstep(0.02, 0.08, abs(c.y - c0.y) / max(c0.y, 0.1)));
        s += c.x * k; w += k; }
      gl_FragColor = vec4(s / w, c0.y, 0.0, 1.0);
    }`,
});
// a softened copy of the picture, at half its size: what's out of focus, in the films (the opening, the replays)
const downM = new THREE.ShaderMaterial({
  uniforms: { tSrc: { value: null }, texel: { value: new THREE.Vector2() } },
  vertexShader: VERT, depthTest: false, depthWrite: false,
  fragmentShader: `varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 texel;
    void main() { vec3 c = texture2D(tSrc, vUv + texel * vec2(-1.0, -1.0)).rgb + texture2D(tSrc, vUv + texel * vec2(1.0, -1.0)).rgb + texture2D(tSrc, vUv + texel * vec2(-1.0, 1.0)).rgb + texture2D(tSrc, vUv + texel * vec2(1.0, 1.0)).rgb; gl_FragColor = vec4(c * 0.25, 1.0); }`,
});
// ---- light in the air: the sun's beams through the trees, a window, the smoke — seen from any side, not only looking
// into the sun. Down each ray of the picture, out to 64 m, how much of the air the sun reaches (its own shadow map asked
// at two dozen points, set a different way at each pixel, then blurred) — what's shaded by a crown or a roof is dark
// air, what the sun comes through a gap into is lit, and the lit air glows: a shaft. At a quarter of the size. ----
const shaftM = new THREE.ShaderMaterial({
  uniforms: { tDepth: { value: null }, cNear: { value: 0.05 }, cFar: { value: 900 }, tanF: { value: new THREE.Vector2(1, 1) }, tShadow: { value: null },
    shM0: { value: new THREE.Matrix4() }, shM1: { value: new THREE.Matrix4() }, split0: { value: 1e9 }, invView: { value: new THREE.Matrix4() }, maxD: { value: 64 }, jit: { value: 0 }, bias: { value: -0.0004 } },
  vertexShader: VERT, depthTest: false, depthWrite: false,
  fragmentShader: `precision highp sampler2DShadow;
    varying vec2 vUv; uniform sampler2DShadow tShadow; uniform mat4 shM0, shM1, invView; uniform float split0, maxD, jit, bias; ${DEPTH}
    void main() {
      float zd = texture2D(tDepth, vUv).x, z = zd >= 0.99999 ? maxD : min(lin(zd), maxD);
      vec3 ro = (invView * vec4(0.0, 0.0, 0.0, 1.0)).xyz, rd = (invView * vec4((vUv * 2.0 - 1.0) * tanF, -1.0, 0.0)).xyz;
      float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy + jit, vec2(0.06711056, 0.00583715))));
      float lit = 0.0;
      for (int i = 0; i < 24; i++) {
        float t = (float(i) + n) / 24.0 * z;
        vec4 sc = (t < split0 ? shM0 : shM1) * vec4(ro + rd * t, 1.0); sc.xyz /= sc.w;
        bool inMap = sc.x > 0.0 && sc.x < 1.0 && sc.y > 0.0 && sc.y < 1.0 && sc.z < 1.0;
        lit += inMap ? texture(tShadow, vec3(sc.xy, sc.z + bias)) : 1.0;
      }
      // (in metres of lit air, as a share of the whole 64)
      gl_FragColor = vec4(vec3(lit / 24.0 * z / maxD), 1.0);
    }`,
});
// ---- the eye's own adjustment: out of the sun into a dim room the room comes up as you stand in it; back out, the day
// is dazzling for a moment and settles. The picture's mean brightness (as its logarithm, from 256 points over it, the
// middle counting most) eased toward over time — quicker to a brighter view than a darker, as eyes are — and the
// exposure moved part of the way to meet it, within bounds: night stays night, and a candlelit room stays dim. ----
const lumM = new THREE.ShaderMaterial({
  uniforms: { tSrc: { value: null }, exposure: { value: 1 } },
  vertexShader: VERT, depthTest: false, depthWrite: false,
  fragmentShader: `varying vec2 vUv; uniform sampler2D tSrc; uniform float exposure;
    void main() {
      float s = 0.0, ws = 0.0;
      for (int j = 0; j < 16; j++) for (int i = 0; i < 16; i++) {
        vec2 uv = (vec2(float(i), float(j)) + 0.5) / 16.0;
        float l = dot(texture2D(tSrc, uv).rgb, vec3(0.2126, 0.7152, 0.0722)) * exposure, w = 1.0 - 0.75 * min(1.0, length(uv - 0.5) * 1.6);
        s += log(max(l, 1e-4)) * w; ws += w;
      }
      gl_FragColor = vec4(s / ws, 0.0, 0.0, 1.0);
    }`,
});
const adaptM = new THREE.ShaderMaterial({
  uniforms: { tPrev: { value: null }, tCur: { value: null }, kUp: { value: 1 }, kDown: { value: 1 } },
  vertexShader: VERT, depthTest: false, depthWrite: false,
  fragmentShader: `varying vec2 vUv; uniform sampler2D tPrev, tCur; uniform float kUp, kDown;
    void main() { float p = texture2D(tPrev, vec2(0.5)).r, c = texture2D(tCur, vec2(0.5)).r; gl_FragColor = vec4(mix(p, c, c > p ? kUp : kDown), 0.0, 0.0, 1.0); }`,
});
// and the finish
const finalM = new THREE.ShaderMaterial({
  uniforms: { tScene: { value: null }, tBloom: { value: null }, tBloomFar: { value: null }, tRays: { value: null }, exposure: { value: 1 }, time: { value: 0 }, res: { value: new THREE.Vector2(1, 1) },
    tAO: { value: null }, aoK: { value: 0 }, tSoft: { value: null }, dofK: { value: 0 }, focus: { value: 10 }, tDepth: { value: null }, cNear: { value: 0.05 }, cFar: { value: 900 }, tanF: { value: new THREE.Vector2(1, 1) }, fogCol: { value: new THREE.Color() },
    camWorld: { value: new THREE.Matrix4() }, mistK: { value: 0 }, mistFloor: { value: -1.0 }, mistScale: { value: 0.22 }, mistCol: { value: new THREE.Color(0xc9d6e0) },
    bloom: { value: 0.4 }, tWide: { value: null }, wide: { value: 0.22 }, sunV: { value: new THREE.Vector3(0, 0, -1) }, scatCol: { value: new THREE.Color() }, scatK: { value: 0 }, tShaft: { value: null }, shaftK: { value: 0 }, tAdapt: { value: null }, adaptK: { value: 0 }, adaptRef: { value: -1.45 }, adaptHi: { value: 1.35 }, fogN: { value: 30 }, fogF: { value: 260 }, grade: { value: 1 }, lift: { value: 1 }, grain: { value: 0.016 }, vignette: { value: 0.16 }, rays: { value: 0 }, rayCol: { value: new THREE.Color(1, 0.85, 0.6) }, sharp: { value: 0.35 }, fringe: { value: 0.0012 } },
  vertexShader: VERT, depthTest: false, depthWrite: false,
  fragmentShader: `varying vec2 vUv; uniform sampler2D tScene, tBloom, tRays, tAO, tSoft, tWide; uniform sampler2D tShaft, tAdapt; uniform vec3 sunV, scatCol; uniform float adaptK, adaptRef, adaptHi, shaftK, scatK, fogN, fogF, wide, grade; uniform float exposure, time, bloom, lift, grain, vignette, rays, sharp, fringe, aoK, dofK, focus, mistK, mistFloor, mistScale; uniform vec3 rayCol, fogCol, mistCol; uniform vec2 res; uniform mat4 camWorld; ${DEPTH}
    vec3 postRRTFit(vec3 v) { vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
    vec3 postAces(vec3 color) {
      const mat3 pIn = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
      const mat3 pOut = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
      color *= exposure / 0.6; color = pIn * color; color = postRRTFit(color); color = pOut * color;
      return clamp(color, 0.0, 1.0);
    }
    vec3 toSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float mNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
    void main() {
      vec2 px = 1.0 / res;
      vec3 n4 = texture2D(tScene, vUv + vec2(px.x, 0.0)).rgb + texture2D(tScene, vUv - vec2(px.x, 0.0)).rgb + texture2D(tScene, vUv + vec2(0.0, px.y)).rgb + texture2D(tScene, vUv - vec2(0.0, px.y)).rgb;
      vec3 c = texture2D(tScene, vUv).rgb;
      // (sharpened as much as the anti-aliasing softened it, less where the edge is already hard — no halos)
      vec3 edge = c - n4 * 0.25;
      c = max(c + edge * sharp / (1.0 + abs(edge) * 6.0), 0.0);
      float d0 = texture2D(tDepth, vUv).x;
      float z = lin(d0);
      // the shade where things meet (darkening toward rich warm-cool shade, not flat black)
      if (aoK > 0.0) {
        float ao = texture2D(tAO, vUv).x;
        vec3 aoTint = mix(vec3(0.45, 0.40, 0.36), vec3(1.0), ao);
        c *= mix(vec3(1.0), aoTint, aoK);
      }
      // low-lying painterly ground mist: drifts through hollows, along the water and down the streets
      if (mistK > 0.005 && d0 < 0.99998) {
        vec3 wp = (camWorld * vec4(vpos(vUv, z), 1.0)).xyz;
        float h = max(0.0, wp.y - mistFloor);
        float wisp = 0.72 + 0.28 * (mNoise(wp.xz * 0.055 + vec2(time * 0.04, -time * 0.03)) * 0.65 + mNoise(wp.xz * 0.14 - vec2(time * 0.07, time * 0.05)) * 0.35);
        float hf = exp(-h * mistScale) * wisp;
        float df = smoothstep(5.0, 32.0, z) * (1.0 - smoothstep(130.0, 250.0, z));
        float ma = clamp(mistK * hf * df, 0.0, 0.68);
        c = mix(c, mistCol, ma);
      }
      // out of focus, in a film: nearer or further than what the eye is on, softened by how far it is from it
      if (dofK > 0.0) {
        float coc = clamp(abs(z - focus) / max(focus * 2.2, 6.0), 0.0, 1.0);
        c = mix(c, texture2D(tSoft, vUv).rgb, smoothstep(0.3, 1.0, coc) * dofK * 0.75);
      }
      // the air between you and the far things lit by the sun: the haze toward the sun glows warm with it, and away from
      // it stays the day's own cool — as the light really scatters in air (the further, the more of it)
      if (scatK > 0.0) {
        float zd = texture2D(tDepth, vUv).x, zz = zd >= 0.99999 ? fogF * 1.5 : lin(zd);
        vec3 vd = normalize(vec3((vUv * 2.0 - 1.0) * tanF, -1.0));
        float mu = max(dot(vd, sunV), 0.0);
        float ph = pow(mu, 5.0) * 0.55 + pow(mu, 32.0) * 0.9 + 0.06;
        // (the sky has its own glow already, so it takes less; but down at its edge it is the same thick air that hides the
        //  hills, and takes as much as they do, or their tops show as a cut line through smoke and haze)
        float edge2 = zd >= 0.99999 ? exp(-max(normalize((camWorld * vec4(vd, 0.0)).xyz).y, 0.0) * 9.0) : 1.0;
        float fk = smoothstep(fogN * 0.6, fogF * 1.1, zz) * mix(0.45, 1.0, edge2);
        c += scatCol * ph * fk * scatK;
        // (and the air lit through the gaps: beams, brighter the nearer you look toward the sun)
        // (never more lit air than there is air between you and the thing: the blur at a quarter size would otherwise
        //  spill the bright air round a trunk over the trunk itself, a near tree haloed in glow)
        if (shaftK > 0.0) c += scatCol * min(texture2D(tShaft, vUv).r, (zd >= 0.99999 ? 64.0 : lin(zd)) / 64.0) * (0.07 + pow(mu, 4.0) * 0.8 + pow(mu, 24.0) * 0.7) * shaftK * mix(0.25, 1.0, edge2);
      }
      c += texture2D(tBloom, vUv).rgb * bloom + texture2D(tWide, vUv).rgb * wide + texture2D(tRays, vUv).rgb * rayCol * rays;
      // (the eye's adjustment, before the film takes it: a dim view brought up, a bright one down, part of the way)
      if (adaptK > 0.0) c *= clamp(exp((adaptRef - texture2D(tAdapt, vec2(0.5)).r) * adaptK), 0.9, adaptHi);
      c = postAces(c);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      // the light warmed, a touch
      c *= mix(vec3(1.0), vec3(1.03, 1.0, 0.96), smoothstep(0.45, 1.0, l));
      // a little more colour where there is colour
      c = mix(vec3(l), c, 0.98);
      // the film's grade: a gentle S through the middle tones (deeper shade, fuller light, the middle kept where it was),
      // the shade leaning a hair cool and the light a hair warm — the look of a graded picture, not a raw one
      if (grade > 0.0) {
        vec3 sc = c * c * (3.0 - 2.0 * c);
        c = mix(c, sc, 0.28 * grade);
        float lg = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c *= mix(vec3(1.0), mix(vec3(0.985, 1.0, 1.018), vec3(1.03, 1.0, 0.96), smoothstep(0.15, 0.75, lg)), grade);
      }
      c = toSRGB(clamp(c, 0.0, 1.0));
      // the deepest shade lifted a little and cooled, as it looks on screen: shade, not a hole in the picture
      float ls = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c += vec3(0.015, 0.017, 0.023) * lift * (1.0 - smoothstep(0.0, 0.28, ls));
      // the corners in shadow, and a fine grain over all of it
      float d = length((vUv - 0.5) * vec2(res.x / res.y, 1.0));
      c *= 1.0 - vignette * smoothstep(0.32, 1.02, d);
      c += (hash(vUv * res + time) - 0.5) * grain;
      gl_FragColor = vec4(c, 1.0);
    }`,
});

post.u = finalM.uniforms;
let lumT = null, adA = null, adB = null, adFresh = true, adT = 0, vA = null, vB = null, wA = null, wB = null, rt = null, bA = null, bB = null, rA = null, rB = null, aA = null, aB = null, sA = null, sB = null;
const size = new THREE.Vector2();
function ensure() {
  renderer.getDrawingBufferSize(size);
  if (rt && rt.width === size.x && rt.height === size.y) return;
  for (const t of [rt, bA, bB, rA, rB, aA, aB, sA, sB, wA, wB, vA, vB]) if (t) t.dispose();
  if (!lumT) { const o1 = { type: THREE.FloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }; lumT = new THREE.WebGLRenderTarget(1, 1, o1); adA = new THREE.WebGLRenderTarget(1, 1, o1); adB = new THREE.WebGLRenderTarget(1, 1, o1); }
  const o = { type: THREE.HalfFloatType, depthBuffer: false };
  rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
  // (its depth kept, to read: for the shade where things meet, for ground mist, and for focus)
  rt.depthTexture = new THREE.DepthTexture(size.x, size.y); rt.depthTexture.type = THREE.UnsignedIntType;
  const hw = Math.max(1, size.x >> 1), hh = Math.max(1, size.y >> 1);
  aA = new THREE.WebGLRenderTarget(hw, hh, o); aB = new THREE.WebGLRenderTarget(hw, hh, o);
  sA = new THREE.WebGLRenderTarget(hw, hh, o); sB = new THREE.WebGLRenderTarget(hw, hh, o);
  const bw = Math.max(1, size.x >> 2), bh = Math.max(1, size.y >> 2);
  bA = new THREE.WebGLRenderTarget(bw, bh, o); bB = new THREE.WebGLRenderTarget(bw, bh, o);
  rA = new THREE.WebGLRenderTarget(bw, bh, o); rB = new THREE.WebGLRenderTarget(bw, bh, o);
  vA = new THREE.WebGLRenderTarget(bw, bh, o); vB = new THREE.WebGLRenderTarget(bw, bh, o);
  // (and an eighth: the wide, soft glow round the bright things — the bloom's long skirt, as a lens really spreads it)
  const ww = Math.max(1, size.x >> 3), wh = Math.max(1, size.y >> 3);
  wA = new THREE.WebGLRenderTarget(ww, wh, o); wB = new THREE.WebGLRenderTarget(ww, wh, o);
}
function pass(mat, target) { quad.material = mat; renderer.setRenderTarget(target); renderer.render(scene2, cam2); }

// draw the frame: through the finish if it is on (and works here), straight to the screen if not
export function renderFrame(scene, camera) {
  if (!post.on || post.failed) { renderer.render(scene, camera); return; }
  try {
    ensure();
    renderer.setRenderTarget(rt); renderer.render(scene, camera);
    brightM.uniforms.tSrc.value = rt.texture; brightM.uniforms.texel.value.set(1 / size.x * 2, 1 / size.y * 2); pass(brightM, bA);
    blurM.uniforms.tSrc.value = bA.texture; blurM.uniforms.dir.value.set(1 / bA.width, 0); pass(blurM, bB);
    blurM.uniforms.tSrc.value = bB.texture; blurM.uniforms.dir.value.set(0, 1 / bA.height); pass(blurM, bA);
    // (the wide glow: the quarter's glow taken down to an eighth and spread twice as far, twice over)
    blurM.uniforms.tSrc.value = bA.texture; blurM.uniforms.dir.value.set(2 / wA.width, 0); pass(blurM, wB);
    blurM.uniforms.tSrc.value = wB.texture; blurM.uniforms.dir.value.set(0, 2 / wA.height); pass(blurM, wA);
    blurM.uniforms.tSrc.value = wA.texture; blurM.uniforms.dir.value.set(3.5 / wA.width, 0); pass(blurM, wB);
    blurM.uniforms.tSrc.value = wB.texture; blurM.uniforms.dir.value.set(0, 3.5 / wA.height); pass(blurM, wA);
    finalM.uniforms.tWide.value = wA.texture;
    // (the air's glow toward the sun, in the camera's own frame)
    { const U = finalM.uniforms, f = scene.fog;
      if (post.sunDir && f && post.sunI > 0.15 && post.grade !== false) {
        U.sunV.value.copy(post.sunDir).transformDirection(camera.matrixWorldInverse);
        U.scatCol.value.copy(post.sunC || U.rayCol.value).multiplyScalar(Math.min(1.6, post.sunI) * 0.32);
        U.scatK.value = Math.min(1, (post.sunI - 0.15) / 0.8); U.fogN.value = f.near; U.fogF.value = f.far;
      } else U.scatK.value = 0;
      U.grade.value = post.grade === false ? 0 : 1; }
    // (the beams: from whichever sun is casting — the cascaded one on Ultra, the single one on High)
    { const U = finalM.uniforms, L = post.lights, sc = L && L.sunC && L.sunC.visible ? L.sunC : L && L.sun && L.sun.visible ? L.sun : null, map = sc && sc.castShadow && sc.shadow.map;
      U.shaftK.value = 0;
      if (map && map.depthTexture && U.scatK.value > 0 && post.shafts !== false && renderer.shadowMap.enabled) {
        const S = shaftM.uniforms, tf = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
        S.tDepth.value = rt.depthTexture; S.cNear.value = camera.near; S.cFar.value = camera.far; S.tanF.value.set(tf * camera.aspect, tf);
        S.tShadow.value = map.depthTexture; S.invView.value.copy(camera.matrixWorld); S.jit.value = (S.jit.value + 7.31) % 64;
        if (sc.isSunLight) { S.shM0.value.copy(sc.shadow.getMatrix(0)); S.shM1.value.copy(sc.shadow.getMatrix(1)); S.split0.value = sc.shadow._cascadeData[0].y; }
        else { S.shM0.value.copy(sc.shadow.matrix); S.shM1.value.copy(sc.shadow.matrix); S.split0.value = 1e9; }
        pass(shaftM, vA);
        blurM.uniforms.tSrc.value = vA.texture; blurM.uniforms.dir.value.set(1.5 / vA.width, 0); pass(blurM, vB);
        blurM.uniforms.tSrc.value = vB.texture; blurM.uniforms.dir.value.set(0, 1.5 / vA.height); pass(blurM, vA);
        U.tShaft.value = vA.texture; U.shaftK.value = U.scatK.value * (post.shaftK ?? 0.35);
      } }
    // the sun's shafts, when it's in front of you and not too high (they show best low: morning, evening)
    const u = finalM.uniforms, sd = post.sunDir;
    let rk = 0;
    if (sd && post.sunI > 0.2) {
      _v.copy(camera.position).addScaledVector(sd, 500).project(camera);
      const fwd = camera.getWorldDirection(_f).dot(sd), sx = (_v.x + 1) / 2, sy = (_v.y + 1) / 2;
      const onScr = 1 - Math.min(1, Math.max(0, Math.max(Math.abs(_v.x), Math.abs(_v.y)) - 1) * 1.5);
      rk = Math.max(0, fwd) ** 2 * onScr * Math.min(1, post.sunI / 1.5) * (0.55 + 0.45 * (1 - Math.min(1, Math.max(0, sd.y) / 0.6)));
      if (rk > 0.01) {
        rayMaskM.uniforms.tSrc.value = rt.texture; rayMaskM.uniforms.sun.value.set(sx, sy); rayMaskM.uniforms.aspect.value = size.x / size.y; rayMaskM.uniforms.threshold.value = 0.85 * Math.max(0.5, renderer.toneMappingExposure); pass(rayMaskM, rA);
        rayBlurM.uniforms.sun.value.set(sx, sy);
        rayBlurM.uniforms.tSrc.value = rA.texture; rayBlurM.uniforms.len.value = 0.92; pass(rayBlurM, rB);
        rayBlurM.uniforms.tSrc.value = rB.texture; rayBlurM.uniforms.len.value = 0.36; pass(rayBlurM, rA);
      }
    }
    u.rays.value = rk * 0.62; u.tRays.value = rA.texture; if (post.sunC) u.rayCol.value.copy(post.sunC);
    // the depth, and what's worked out from it
    const tf = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    for (const m of [aoM, finalM]) { m.uniforms.tDepth.value = rt.depthTexture; m.uniforms.cNear.value = camera.near; m.uniforms.cFar.value = camera.far; m.uniforms.tanF.value.set(tf * camera.aspect, tf); }
    if (post.ao) {
      aoM.uniforms.texel.value.set(1 / aA.width, 1 / aA.height); aoM.uniforms.seed.value = 0; pass(aoM, aA);
      aoBlurM.uniforms.tSrc.value = aA.texture; aoBlurM.uniforms.dir.value.set(1 / aA.width, 0); pass(aoBlurM, aB);
      aoBlurM.uniforms.tSrc.value = aB.texture; aoBlurM.uniforms.dir.value.set(0, 1 / aA.height); pass(aoBlurM, aA);
    }
    u.aoK.value = post.ao ? 1 : 0; u.tAO.value = aA.texture;
    u.camWorld.value.copy(camera.matrixWorld);
    u.mistK.value = post.mistK || 0; u.mistFloor.value = post.mistFloor ?? -1; u.mistScale.value = post.mistScale ?? 0.22;
    if (post.mistCol) u.mistCol.value.copy(post.mistCol);
    // (focus eased toward where it's told, so a cut doesn't snap the blur about)
    post.dofNow = (post.dofNow || 0) + ((post.dof || 0) - (post.dofNow || 0)) * 0.08;
    if (post.dofNow > 0.01) {
      downM.uniforms.tSrc.value = rt.texture; downM.uniforms.texel.value.set(1 / size.x, 1 / size.y); pass(downM, sA);
      blurM.uniforms.tSrc.value = sA.texture; blurM.uniforms.dir.value.set(1.6 / sA.width, 0); pass(blurM, sB);
      blurM.uniforms.tSrc.value = sB.texture; blurM.uniforms.dir.value.set(0, 1.6 / sA.height); pass(blurM, sA);
      u.focus.value += ((post.focus || 10) - u.focus.value) * 0.15;
    }
    u.dofK.value = post.dofNow > 0.01 ? post.dofNow : 0; u.tSoft.value = sA.texture;
    u.tScene.value = rt.texture; u.tBloom.value = bA.texture; u.exposure.value = renderer.toneMappingExposure;
    // (the eye: measured, then eased — see lumM)
    if (post.adapt !== false) {
      const now = performance.now(), dt = adFresh ? 1 : Math.min(0.25, Math.max(0, (now - adT) / 1000)); adT = now;
      lumM.uniforms.tSrc.value = rt.texture; lumM.uniforms.exposure.value = renderer.toneMappingExposure; pass(lumM, lumT);
      adaptM.uniforms.tPrev.value = adA.texture; adaptM.uniforms.tCur.value = lumT.texture;
      const sp = post.adaptSpeed ?? 1; adaptM.uniforms.kUp.value = adFresh ? 1 : 1 - Math.exp(-dt * 1.8 * sp); adaptM.uniforms.kDown.value = adFresh ? 1 : 1 - Math.exp(-dt * 0.7 * sp);
      pass(adaptM, adB); const t = adA; adA = adB; adB = t; adFresh = false;
      u.tAdapt.value = adA.texture; u.adaptK.value = post.adaptK ?? 0.3;
      // (by day a dark room or wood brought up by as much as a third; at night less — night is meant to be dark)
      u.adaptHi.value = 1.12 + 0.23 * Math.min(1, Math.max(0, (post.sunI ?? 1.5) / 1.5));
    } else { u.adaptK.value = 0; adFresh = true; }
    u.time.value = (performance.now() % 100000) / 1000; u.res.value.set(size.x, size.y);
    pass(finalM, null);
  } catch (e) {
    // a machine that can't: back to the plain way, for good
    console.warn("Reckoning: cinematic shading isn't available here", e);
    post.failed = true; renderer.setRenderTarget(null); renderer.render(scene, camera);
  }
}
// a new world looked at once all round, out of sight (into the finish's own target, never the screen): every material
// in it is made ready as it will really be drawn, so turning round in a new place for the first time doesn't stutter
// while the graphics card learns each one
const _q0 = new THREE.Quaternion(), _qy = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0);
export function warmViews(scene, camera) {
  if (!post.on || post.failed) return;
  try {
    ensure();
    const prev = renderer.getRenderTarget(); _q0.copy(camera.quaternion);
    for (let k = 1; k < 4; k++) { camera.quaternion.copy(_q0).premultiply(_qy.setFromAxisAngle(_up, k * Math.PI / 2)); camera.updateMatrixWorld(); renderer.setRenderTarget(rt); renderer.render(scene, camera); }
    camera.quaternion.copy(_q0); camera.updateMatrixWorld(); renderer.setRenderTarget(prev);
  } catch (e) {}
}
// (and the scene drawn once as the camera has it, out of sight: see warmFirstPerson in engine.js)
export function warmOnce(scene, camera) {
  if (!post.on || post.failed) return;
  try { ensure(); const prev = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.render(scene, camera); renderer.setRenderTarget(prev); } catch (e) {}
}
// (for the tests: what each stage holds at the middle of the picture)
export function postProbe() {
  const px = (t, w, h) => { const b = new Uint16Array(4); try { renderer.readRenderTargetPixels(t, w >> 1, h >> 1, 1, 1, b); } catch (e) { return String(e.message); } return Array.from(b).map(v => +THREE.DataUtils.fromHalfFloat(v).toFixed(3)); };
  const ad = () => { if (!adA) return null; const b = new Float32Array(4); try { renderer.readRenderTargetPixels(adA, 0, 0, 1, 1, b); } catch (e) { return String(e.message); } return +b[0].toFixed(3); };
  return { size: [size.x, size.y], adapt: ad(), rt: rt && px(rt, rt.width, rt.height), bloom: bA && px(bA, bA.width, bA.height), gl: renderer.getContext().getError() };
}
