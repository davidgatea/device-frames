/** Floors, walls and backdrops: stone, paper, plaster, concrete, wood and gloss, with light that is brightest around the devices. */
import * as THREE from "./vendor/three.module.js";

/** Value noise on whole-number hashes, so it stays clean metres away from the middle. */
export const NOISE = /* glsl */ `
  float hash21(vec2 p) { uvec2 q = uvec2(ivec2(floor(p))) * uvec2(1597334673u, 3812015801u); uint n = (q.x ^ q.y) * 1597334673u; n ^= n >> 15; n *= 2246822519u; n ^= n >> 13; return float(n >> 8) / 16777215.0; }
  float noise2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * noise2(p); p = mat2(1.62, 1.18, -1.18, 1.62) * p + 17.1; a *= 0.5; } return s / 0.96875; }`;

/**
 * Patterns, as GLSL that changes `vec3 paint` (linear colour), `float rough` and `float relief` (height in cm).
 * `p` is the position on the surface in cm, `grid` how many cm a pixel covers there, `second` the other colour.
 * see(f) is 1 while a detail with f waves per cm can be shown and 0 when it would only flicker.
 */
export const GRAINS = {
  none: "",
  paper: /* glsl */ `paint *= 1.0 + 0.018 * (fbm(p * 1.7) - 0.5) + 0.03 * (noise2(p * 22.0) - 0.5) * see(22.0);`,
  stone: /* glsl */ `{
    float cloud = (fbm(p * 0.045 + 3.0) - 0.5) * see(0.3), soft = (fbm(p * 0.3) - 0.5) * see(1.8), grit = noise2(p * 14.0) - 0.5, fine = noise2(p * 37.0) - 0.5;
    float fleck = smoothstep(0.86, 0.97, noise2(p * 5.3 + 40.0)) * see(5.3);
    paint *= 1.0 + 0.05 * cloud + 0.05 * soft + 0.06 * grit * see(14.0) + 0.08 * fine * see(37.0) - 0.07 * fleck;
    rough += 0.10 * soft + 0.05 * grit * see(14.0); }`,
  plaster: /* glsl */ `{
    vec2 q = p + 14.0 * (vec2(fbm(p * 0.03), fbm(p * 0.03 + 9.0)) - 0.5);
    float cloud = fbm(q * 0.02) - 0.5, stroke = fbm(q * vec2(0.11, 0.23)) - 0.5, grit = noise2(p * 7.0) - 0.5;
    paint *= 1.0 + 0.10 * cloud + 0.05 * stroke + 0.03 * grit * see(7.0);
    relief += 0.07 * stroke * see(1.2) + 0.006 * grit * see(7.0); }`,
  concrete: /* glsl */ `{
    float cloud = fbm(p * 0.014 + 5.0) - 0.5, stain = fbm(p * vec2(0.09, 0.05) + 31.0) - 0.5, soft = fbm(p * 0.42) - 0.5, grit = noise2(p * 9.0) - 0.5, fine = noise2(p * 26.0) - 0.5;
    paint *= 1.0 + 0.30 * cloud + 0.20 * stain + 0.12 * soft + 0.09 * grit * see(9.0) + 0.10 * fine * see(26.0) + 0.10 * (smoothstep(0.80, 0.95, noise2(p * 11.0 + 5.0)) - 1.3 * smoothstep(0.82, 0.96, noise2(p * 8.0 + 60.0))) * see(11.0);
    float hole = 0.0;
    for (int k = 0; k < 2; k++) {
      float cell = k == 0 ? 2.6 : 0.9; vec2 c = floor(p / cell), f = fract(p / cell) - 0.5;
      float r = hash21(c + 7.0 + float(k) * 50.0), big = (0.02 + 0.07 * r * r * r) * (k == 0 ? 1.0 : 0.9);
      vec2 away = (vec2(hash21(c + 91.0), hash21(c + 133.0)) - 0.5) * 0.6; vec2 d = f - away; d.x *= 0.75 + 0.5 * hash21(c + 5.0);
      float on = step(k == 0 ? 0.88 : 0.9, hash21(c + 211.0)), edge = max(0.02, grid / cell);
      hole = max(hole, on * (1.0 - smoothstep(big - edge, big + edge, length(d))) * see(0.35 / cell));
    }
    paint *= 1.0 - 0.42 * hole; relief += 0.03 * soft + 0.004 * grit * see(9.0) - 0.05 * hole; rough += 0.1 * soft; }`,
  wood: /* glsl */ `{
    float wide = 13.5, row = floor(p.y / wide), id = hash21(vec2(row, 3.0)), id2 = hash21(vec2(row, 11.0));
    float x = p.x + id * 900.0, z = fract(p.y / wide) * wide, edge = min(z, wide - z);
    // The board is a cut through a trunk: rings around a wandering core give lines at the sides and arches in the middle.
    float core = wide * (0.2 + 0.6 * id2) + 2.2 * (noise2(vec2(x * 0.012, row)) - 0.5) * 2.0;
    float deep = 1.6 + 5.0 * noise2(vec2(x * 0.0085, row + 40.0)) + 0.35 * noise2(vec2(x * 0.06, row + 9.0));
    float r = length(vec2((z - core) * 0.62, deep)) + 0.10 * (fbm(vec2(x * 0.10, z * 0.9)) - 0.5) * 2.0;
    float ring = r * (3.1 + 1.2 * id), s = fract(ring), year = hash21(vec2(floor(ring), row));
    float early = smoothstep(0.0, 0.07, s) * (1.0 - smoothstep(0.10, 0.62, s)), clear = see(3.6);
    float tone = mix(0.42, early * (0.55 + 0.45 * year), clear);
    float fibre = (noise2(vec2(x * 0.55, z * 26.0)) - 0.5) * see(26.0) + 0.7 * (noise2(vec2(x * 0.16, z * 8.0)) - 0.5) * see(8.0);
    float drift = fbm(vec2(x * 0.013, z * 0.16) + id * 20.0) - 0.5;
    // Pores: short dark dashes along the grain, most of them where a year begins.
    float pore = 0.0;
    for (int k = 0; k < 2; k++) {
      vec2 size = k == 0 ? vec2(0.62, 0.05) : vec2(0.30, 0.032); vec2 q = vec2(x + hash21(vec2(floor(z / size.y), 2.0 + float(k))) * 7.0, z) / size;
      vec2 c = floor(q), f = fract(q) - 0.5; float dice = hash21(c + float(k) * 77.0);
      float on = step(1.0 - (0.10 + 0.55 * early), dice), long_ = 0.18 + 0.3 * hash21(c + 19.0);
      pore = max(pore, on * (1.0 - smoothstep(long_ - 0.08, long_, abs(f.x))) * (1.0 - smoothstep(0.12, 0.42, abs(f.y))) * see(0.55 / size.y));
    }
    float mixed = clamp(0.62 * tone + 0.42 * fibre + 0.55 * drift + 0.10, 0.0, 1.0);
    paint = mix(paint, second, mixed) * (0.90 + 0.20 * id) * (1.0 - 0.42 * pore);
    float seam = 1.0 - smoothstep(0.02, 0.05 + grid, edge); paint *= 1.0 - 0.55 * seam * see(1.2);
    rough += 0.10 * tone + 0.22 * pore + 0.08 * fibre; relief += -0.02 * seam; }`,
};

// Concrete cast against boards: thin joints and the holes of the ties, four to a panel.
GRAINS.formwork = `${GRAINS.concrete} {
    vec2 size = vec2(96.0, 62.0) * uScale, q = p + vec2(31.0, 12.0) * uScale, cell = floor(q / size), f = (fract(q / size) - 0.5) * size;
    paint *= 0.93 + 0.14 * hash21(cell + 70.0);
    float joint = min(size.x * 0.5 - abs(f.x), size.y * 0.5 - abs(f.y)), line = 1.0 - smoothstep(0.10, 0.28 + grid, joint);
    float tie = length(abs(f) - size * vec2(0.36, 0.3)), hole = 1.0 - smoothstep(1.0 * uScale - grid, 1.0 * uScale + grid + 0.05, tie), ring = 1.0 - smoothstep(0.0, 1.6 * uScale, abs(tie - 1.3 * uScale));
    paint *= (1.0 - 0.42 * line) * (1.0 - 0.62 * hole) * (1.0 - 0.08 * ring); relief += -0.12 * line - 0.4 * hole; }`;

// Hemisphere lights (bounce and fill) only light matte things: as a shine they would lie on the screens like a veil.
const SHINE = "float alpha = pow2( roughness );", HEMISPHERE = "vec3 getHemisphereLightRadiance(";
{
  const chunk = THREE.ShaderChunk.lights_pars_begin, at = chunk.indexOf(HEMISPHERE), cut = chunk.indexOf(SHINE, at);
  if (at < 0 || cut < 0) throw new Error("engine/vendor/three has changed: the hemisphere patch in surfaces.js no longer fits");
  THREE.ShaderChunk.lights_pars_begin = `${chunk.slice(0, cut)}if (roughness > -1.0) return vec3(0.0);\n${chunk.slice(cut)}`;
}

// How floors and walls take light. Rim lights have no shadows, so they are only for the devices. Neither has the light of the screens nor the
// reflected room: both are held back where the dome light (the last lamp with a shadow) does not get to, which keeps the line under a device dark.
const LIGHTS = [
  ["i < NUM_DIR_LIGHTS;", "i < NUM_DIR_LIGHT_SHADOWS;"],
  ["directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]", "open = ! receiveShadow ? 1.0 : getShadow( directionalShadowMap[ i ]"],
  ["directionalLightShadow.shadowRadius,", "directionalLightShadow.shadowRadius * wide,"],
  ["vDirectionalShadowCoord[ i ] ) : 1.0;", `vDirectionalShadowCoord[ i ] ); directLight.color *= open;
			#if UNROLLED_LOOP_INDEX == 0
			if (uDusk > 0.5) { vec2 off = abs(vDirectionalShadowCoord[ i ].xy - 0.5); if (max(off.x, off.y) > 0.5) directLight.color *= 0.0; }
			#endif`],
  ["#if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )", "#if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )\n\tvec3 before = reflectedLight.directDiffuse, beforeShine = reflectedLight.directSpecular;"],
  ["#if defined( RE_IndirectDiffuse )", "#if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )\n\treflectedLight.directDiffuse = mix( before, reflectedLight.directDiffuse, open ); reflectedLight.directSpecular = mix( beforeShine, reflectedLight.directSpecular, open );\n#endif\n#if defined( RE_IndirectDiffuse )"],
  ["#if ( NUM_HEMI_LIGHTS > 0 )", "#if 0 // the fill is for the devices"],
].reduce((chunk, [from, to]) => {
  if (!chunk.includes(from)) throw new Error("engine/vendor/three has changed: the light patch in surfaces.js no longer fits");
  return chunk.replace(from, to);
}, `float open = 1.0, wide = uDusk > 0.5 ? 1.5 : 1.0 + 15.0 * smoothstep(0.55, 1.7, length(vAt - uCentre) / uRadius);\n${THREE.ShaderChunk.lights_fragment_begin}`);

/**
 * second  the other colour of a pattern (wood)
 * pool    { radius, edge }: the floor falls from full light at the devices to `edge` at `radius` centimetres
 * halo    { size, edge }: the wall is brightest behind the devices whatever the angle, and falls to `edge`; size counts in device radii
 * lit     [near, far, from, to]: part of the light the surface gives by itself at `from` and beyond `to` centimetres. Walls at 1 keep their colour
 *         whatever the lamps do, floors at 0 take the lamps' light and the shadows
 * level   brightness of what `lit` gives
 * glows   [{ dir, size, color, strength }] up to 3 soft clouds of coloured light on the wall, on the side `dir` points to
 * mirror  true on glossy floors: the stage feeds it the mirrored picture
 * shaded  true if it lies in the shade where the key's shadows end (sets with a window between the lamp and the room)
 * contact how dark the thin line under standing things is, 0 to 1
 * scale   size of large details (concrete panels)
 */
export function surface(tint, { second = tint, roughness = 0.9, metalness = 0, center, radius = 20, pool, halo, lit = [0, 0, 1, 2], level = 1, glows = [], grain = "none", bump = 1, mirror = false, shaded = false, scale = 1, contact = 0.9, reflect = 0.35, shine = 1, side = THREE.FrontSide } = {}) {
  const material = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(tint), roughness, metalness, side, specularIntensity: shine }); // shine: lamps on a matte thing, which turns dark colours grey
  material.defines = { ...material.defines, EXACT: "" }; // a white set stays white
  if (typeof lit === "number") lit = [lit, lit, 1, 2];
  const glow = Array.from({ length: 3 }, (_, i) => glows[i] ?? { dir: [0, 0, 1], size: 1, color: "#000000", strength: 0 });
  const uniforms = {
    uCentre: { value: center ? center.clone() : new THREE.Vector3(0, radius * 0.6, 0) }, uRadius: { value: radius },
    uSecond: { value: new THREE.Color(second) }, uPool: { value: new THREE.Vector2(pool?.radius ?? 1e6, pool?.edge ?? 1) },
    uHalo: { value: new THREE.Vector2(halo?.size ?? 1e6, halo?.edge ?? 1) }, uLit: { value: new THREE.Vector4(...lit) }, uLevel: { value: level }, uReflect: { value: reflect }, uBump: { value: bump }, uDusk: { value: shaded ? 1 : 0 }, uScale: { value: scale },
    uGlowDir: { value: glow.map((g) => new THREE.Vector4(...new THREE.Vector3(...g.dir), g.size)) }, uGlow: { value: glow.map((g) => { const c = new THREE.Color(g.color).multiplyScalar(g.strength); return new THREE.Vector3(c.r, c.g, c.b); }) },
    uMirror: { value: null }, uMirrorMatrix: { value: new THREE.Matrix4() }, uMirrorDepth: { value: null }, uMirrorStrength: { value: new THREE.Vector2() },
    uHeights: { value: null }, uHeightsMatrix: { value: new THREE.Matrix4() }, uTurn: { value: 0 }, uContact: { value: contact },
  };
  material.userData.surface = uniforms;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vAt, vFace;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvAt = (modelMatrix * vec4(position, 1.0)).xyz; vFace = mat3(modelMatrix) * normal;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 vAt, vFace; uniform vec3 uCentre, uSecond, uGlow[3]; uniform vec4 uLit, uGlowDir[3]; uniform vec2 uPool, uHalo;
        uniform float uRadius, uLevel, uReflect, uBump, uDusk, uScale, uTurn, uContact; uniform vec2 uMirrorStrength; uniform sampler2D uMirror, uMirrorDepth, uHeights; uniform mat4 uMirrorMatrix, uHeightsMatrix;
        ${NOISE}`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        float relief = 0.0;
        { vec3 face = abs(normalize(vFace)); vec2 p = face.y > 0.6 ? vAt.xz : face.x > 0.7 ? vAt.zy : vAt.xy;
          float grid = length(vec2(length(dFdx(p)), length(dFdy(p)))) * 0.7;
          #define see(f) (1.0 - smoothstep(0.35, 1.0, grid * (f)))
          vec3 paint = diffuseColor.rgb, second = uSecond; float rough = roughnessFactor;
          ${GRAINS[grain] ?? ""}
          // Light: a pool on the floor near the devices, further away a halo that always sits behind them.
          vec3 away = vAt - uCentre; float flat_ = length(away.xz), far = smoothstep(uLit.z, uLit.w, length(vec3(away.x, max(away.y, 0.0), away.z)));
          vec3 ray = normalize(vAt - cameraPosition), miss = (cameraPosition - uCentre) - ray * dot(cameraPosition - uCentre, ray); miss /= uRadius;
          float near = mix(uPool.y, 1.0, exp(-2.2 * flat_ * flat_ / (uPool.x * uPool.x))), round_ = mix(uHalo.y, 1.0, exp(-dot(miss, miss) / (uHalo.x * uHalo.x)));
          paint *= mix(near, round_, far);
          float own = mix(uLit.x, uLit.y, far);
          totalEmissiveRadiance += paint * own * uLevel;
          vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          vec2 seen = vec2(dot(miss, right), dot(miss, up));
          for (int i = 0; i < 3; i++) { vec2 d = (seen - vec2(dot(uGlowDir[i].xyz, right), dot(uGlowDir[i].xyz, up))) / uGlowDir[i].w; totalEmissiveRadiance += uGlow[i] * exp(-dot(d, d)) * far; }
          diffuseColor.rgb = paint * (1.0 - own); roughnessFactor = clamp(rough, 0.04, 1.0); }`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        ${/relief \+=/.test(GRAINS[grain]) ? /* glsl */ `{ vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
          float h = relief * uBump; normal = normalize(abs(det) * normal - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2)); }` : ""}`)
      .replace("#include <lights_fragment_begin>", LIGHTS)
      .replace("#include <lights_fragment_maps>", "#include <lights_fragment_maps>\n radiance *= uReflect * open;")
      .replace("#include <opaque_fragment>", `
        float turn = 6.28318 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) + uTurn;
        if (uContact > 0.0 && abs(vAt.y) < 0.05) {
          vec2 at = (uHeightsMatrix * vec4(vAt, 1.0)).xy; float size = 0.5 + 0.06 * uRadius, scale = length(vec3(uHeightsMatrix[0][0], uHeightsMatrix[1][0], uHeightsMatrix[2][0])), sum = 0.0;
          if (max(abs(at.x), abs(at.y)) < 1.0) for (int i = 0; i < 8; i++) {
            float a = turn + float(i) * 2.39996, r = (float(i) + 0.5) / 8.0; float near = texture(uHeights, (at + vec2(cos(a), sin(a)) * size * r * scale) * 0.5 + 0.5).r;
            sum += smoothstep(0.35, 0.95, near);
          }
          outgoingLight *= 1.0 - uContact * sum / 8.0;
        }
        ${mirror ? /* glsl */ `{
          vec4 m = uMirrorMatrix * vec4(vAt, 1.0); vec2 muv = m.xy / m.w * 0.5 + 0.5;
          float facing = saturate(dot(normalize(cameraPosition - vAt), normalize(vFace))), fresnel = 0.05 + 0.95 * pow(1.0 - facing, 4.0);
          // A few looks around the point, wider the further away the mirrored thing is: fills the gaps between the passes.
          vec4 hit = inverse(uMirrorMatrix) * vec4(vec3(muv, texture(uMirrorDepth, muv).r) * 2.0 - 1.0, 1.0); hit.xyz /= hit.w;
          float far = min(length(hit.xyz - vAt), uRadius * 4.0) * uMirrorStrength.y * 0.5; vec3 seen = vec3(0.0);
          vec3 one = normalize(cross(hit.xyz - vAt, vec3(0.0, 1.0, 0.001))), two = normalize(cross(one, hit.xyz - vAt));
          for (int i = 0; i < 4; i++) { float a = turn + float(i) * 1.5708, r = far * (i < 2 ? 0.45 : 1.0); vec4 q = uMirrorMatrix * vec4(hit.xyz + (one * cos(a) + two * sin(a)) * r, 1.0); seen += min(texture(uMirror, q.xy / q.w * 0.5 + 0.5).rgb, vec3(4.0)); }
          outgoingLight = mix(outgoingLight, seen * 0.25, clamp(fresnel * uMirrorStrength.x, 0.0, 1.0) * smoothstep(-0.6, -0.1, hit.y));
        }` : ""}\n#include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => `surface-${grain}-${mirror}`;
  return material;
}

/** Colours in a space where mixing two of them does not turn grey or muddy. */
export function perceptual(hex) {
  const c = new THREE.Color(hex), l = Math.cbrt(0.4122214708 * c.r + 0.5363325363 * c.g + 0.0514459929 * c.b), m = Math.cbrt(0.2119034982 * c.r + 0.6806995451 * c.g + 0.1073969566 * c.b), s = Math.cbrt(0.0883024619 * c.r + 0.2817188376 * c.g + 0.6299787005 * c.b);
  return new THREE.Vector3(0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s);
}
export const FROM_PERCEPTUAL = /* glsl */ `
  vec3 fromPerceptual(vec3 c) {
    float l = c.x + 0.3963377774 * c.y + 0.2158037573 * c.z, m = c.x - 0.1055613458 * c.y - 0.0638541728 * c.z, s = c.x - 0.0894841775 * c.y - 1.2914855480 * c.z;
    l = l * l * l; m = m * m * m; s = s * s * s;
    return max(vec3(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s), 0.0);
  }`;
