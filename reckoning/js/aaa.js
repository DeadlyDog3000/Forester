// ===========================================================================
//  FORESTER: RECKONING — Copyright (c) 2026 Roan Fraese / DeadlyDog Productions
// ===========================================================================

// The finer light, kept in one place: what three.js does out of the box made over where it fell short.
//  - shadows: ten looks into the shadow map round each point, turned a different way at every pixel, in place of
//    five, so the edge of a roof's or a man's shadow is a soft clean fall-off and not a grainy, stepped line
//  - light through leaves, needles and grass: the sun behind a bough or a meadow shines through it, yellow-green, as it
//    does in a real wood toward evening — and only where the sun reaches it (its shadow kept), so the floor of a wood in
//    shade doesn't glow

import * as THREE from "three";
import { addHook } from "./core.js";

const CH = THREE.ShaderChunk;

// ---- soft shadows ----
{
  const was = CH.shadowmap_pars_fragment;
  CH.shadowmap_pars_fragment = was.replace(/shadow = \(\s*texture\( shadowMap, vec3\( shadowCoord\.xy \+ vogelDiskSample\( 0, 5, phi \)[\s\S]*?\) \* 0\.2;/,
    `shadow = 0.0;
				for ( int k = 0; k < 10; k ++ ) shadow += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( k, 10, phi ) * radius, shadowCoord.z ) );
				shadow *= 0.1;`);
  if (CH.shadowmap_pars_fragment === was) console.warn("aaa: soft shadow filter not applied (three's shadow code changed)");
}
// (how wide, in shadow-map texels, the soft edge is: the sun is half a degree across, so a shadow's edge blurs a little)
export const SHADOW_SOFT = { sun: 2.4, cascade: 2.8 };

// ---- light through leaves and grass ----
// k: how much comes through (1 ≈ as bright as the lit face, looking straight into the sun); tint: what the leaf leaves of it
const TRANS = (k, tint) => CH.lights_fragment_begin.replaceAll("RE_Direct( directLight, geometryPosition",
  `{ float tmu = max( dot( -geometryViewDir, directLight.direction ), 0.0 );
		reflectedLight.directDiffuse += min( diffuseColor.rgb * vec3( ${tint.map(v => v.toFixed(3)).join(", ")} ), vec3( 0.9 ) ) * directLight.color * RECIPROCAL_PI * ${k.toFixed(3)} * uTransOn * ( tmu * tmu * tmu * 0.85 + 0.15 * tmu ); }
		RE_Direct( directLight, geometryPosition`);
// (one switch for all of it: 0 turns the light through leaves off everywhere, for comparing)
export const TRANS_ON = { value: 1 };
export function translucent(m, k = 1, tint = [1.15, 1.3, 0.55]) {
  if (!m) return m;
  return addHook(m, sh => {
    sh.uniforms.uTransOn = TRANS_ON;
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uTransOn;");
    if (sh.fragmentShader.includes("#include <lights_fragment_begin>")) sh.fragmentShader = sh.fragmentShader.replace("#include <lights_fragment_begin>", TRANS(k, tint));
  }, "transl" + k);
}

// ---- grass that gives way: round your feet, and the feet of whoever walks near you, the blades lean out and down,
// and stand again behind you. Up to four at once: x, z, how wide, how much (0: nobody) ----
export const PUSH = { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0)) };
export function parting(m) {
  if (!m) return m;
  return addHook(m, sh => {
    sh.uniforms.uPush = PUSH;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform vec4 uPush[4];")
      .replace("vec4 mvPosition = viewMatrix * swW;", `{ float ph = max(swW.y - aSway.x, 0.0);
          for (int i = 0; i < 4; i++) { vec4 q = uPush[i]; if (q.w <= 0.0) continue;
            vec2 d = swW.xz - q.xy; float L = length(d), k = (1.0 - smoothstep(q.z * 0.3, q.z, L)) * q.w * clamp(ph / 0.35, 0.0, 1.0);
            swW.xz += d / max(L, 1e-3) * k * min(ph, 0.5) * 0.9; swW.y -= k * ph * 0.45; } }
        vec4 mvPosition = viewMatrix * swW;`);
  }, "parting");
}
