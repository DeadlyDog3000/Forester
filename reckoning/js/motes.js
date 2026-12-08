// ---- motes in the light: the dust, the pollen, the bits of bark and seed-down that hang in the air of a wood, seen only
// where the sun comes through to them — a fleck winking in a beam, gone in the shade a step away. A few thousand of them
// in a ball about the eye (as you walk the far side of the ball is filled from the near), each drifting on its own slow
// way and down the wind, each lit as the sun's own shadow map says the air there is lit, and brightest looking toward
// the sun (as dust in a beam is). Drawn added on, before the picture is finished. ----
import { THREE } from "./core.js";

const N = 4000, R = 9;

const VS = `precision highp sampler2DShadow;
  attribute vec4 seed;
  uniform sampler2DShadow tShadow; uniform mat4 shM0, shM1; uniform float split0, t, k, pxH, bias;
  uniform vec3 cam, sunV, wind;
  varying float vB; varying float vA;
  void main() {
    // (where it drifts: its own slow loops, a little fall, and down the wind; kept in the ball about the eye)
    vec3 p = seed.xyz * ${(2 * R).toFixed(1)};
    float s = seed.w * 6.2832;
    p += vec3(sin(t * 0.21 + s), sin(t * 0.17 + s * 1.7) * 0.6 - t * 0.02, cos(t * 0.19 + s * 2.3)) * 0.45 + wind * t;
    p = cam + mod(p - cam + ${R.toFixed(1)}, ${(2 * R).toFixed(1)}) - ${R.toFixed(1)};
    vec4 mv = viewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float d = -mv.z, r = length(p - cam);
    // (lit or in the shade, as the sun's shadow map has it)
    float lit = 0.0;
    if (k > 0.0 && d > 0.15) {
      vec4 sc = (d < split0 ? shM0 : shM1) * vec4(p, 1.0); sc.xyz /= sc.w;
      lit = (sc.x > 0.0 && sc.x < 1.0 && sc.y > 0.0 && sc.y < 1.0 && sc.z < 1.0) ? texture(tShadow, vec3(sc.xy, sc.z + bias)) : 1.0;
    }
    // (brightest toward the sun; each turns as it falls, and catches the light only now and then)
    vec3 vd = normalize(p - cam);
    float mu = max(dot(vd, sunV), 0.0), ph = 0.45 + 1.8 * pow(mu, 6.0) + 3.0 * pow(mu, 30.0);
    float glint = 0.35 + 0.65 * pow(abs(sin(t * (0.6 + seed.w * 1.9) + s * 3.0)), 3.0);
    float fade = (1.0 - smoothstep(${(R * 0.55).toFixed(2)}, ${(R * 0.95).toFixed(2)}, r)) * smoothstep(0.25, 0.8, d);
    // (each a few thousandths of a metre: under a pixel off at a distance, so it dims instead of shrinking away)
    float px = (0.0035 + seed.w * 0.004) * pxH / max(d, 0.01);
    gl_PointSize = clamp(px, 2.0, 5.0);
    vA = min(1.0, px / 2.0) * min(1.0, 2.2 / px);   // (and one close by is out of focus: wider and fainter, not a lamp)
    vB = lit * ph * glint * fade * k;
    if (vB < 0.002) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  }`;
const FS = `uniform vec3 col; varying float vB; varying float vA;
  void main() {
    vec2 q = gl_PointCoord * 2.0 - 1.0; float r2 = dot(q, q);
    if (r2 > 1.0) discard;
    gl_FragColor = vec4(col * vB * vA * (1.0 - r2), 1.0);
  }`;

export class Motes {
  constructor(scene) {
    const g = new THREE.BufferGeometry(), pos = new Float32Array(N * 3), sd = new Float32Array(N * 4);
    for (let i = 0; i < N * 4; i++) sd[i] = Math.random();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("seed", new THREE.BufferAttribute(sd, 4));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { tShadow: { value: null }, shM0: { value: new THREE.Matrix4() }, shM1: { value: new THREE.Matrix4() }, split0: { value: 1e9 },
        t: { value: 0 }, k: { value: 0 }, pxH: { value: 800 }, bias: { value: -0.0004 }, cam: { value: new THREE.Vector3() },
        sunV: { value: new THREE.Vector3(0, 1, 0) }, wind: { value: new THREE.Vector3(0.09, 0, 0.04) }, col: { value: new THREE.Color() } },
      vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    });
    this.pts = new THREE.Points(g, this.mat);
    this.pts.frustumCulled = false; this.pts.renderOrder = 5; this.pts.visible = false;
    scene.add(this.pts);
  }
  // o: { camera, lights: {sun, sunC}, sunDir, sunC (colour), sunI, k (how much: the wood about you, the day), wind }
  update(dt, o) {
    const U = this.mat.uniforms, L = o.lights, sc = L && L.sunC && L.sunC.visible ? L.sunC : L && L.sun && L.sun.visible ? L.sun : null;
    const map = sc && sc.castShadow && sc.shadow.map;
    const k = map && map.depthTexture && o.sunDir && o.sunI > 0.15 ? o.k : 0;
    this.pts.visible = k > 0.01;
    if (!this.pts.visible) return;
    const cam = o.camera;
    U.t.value += dt; U.k.value = k;
    U.cam.value.setFromMatrixPosition(cam.matrixWorld);
    U.pxH.value = o.height / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2));
    U.sunV.value.copy(o.sunDir).normalize();
    U.col.value.copy(o.sunC || U.col.value.set(1, 0.9, 0.7)).multiplyScalar(Math.min(1.6, o.sunI) * 12.0);
    if (o.wind) U.wind.value.set(o.wind.x * 0.1, 0, o.wind.y * 0.1);
    U.tShadow.value = map.depthTexture;
    if (sc.isSunLight) { U.shM0.value.copy(sc.shadow.getMatrix(0)); U.shM1.value.copy(sc.shadow.getMatrix(1)); U.split0.value = sc.shadow._cascadeData[0].y; }
    else { U.shM0.value.copy(sc.shadow.matrix); U.shM1.value.copy(sc.shadow.matrix); U.split0.value = 1e9; }
  }
}
