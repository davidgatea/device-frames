/**
 * What devices are made of. Every builder takes its materials from here, so all of them react to light the same way.
 * Shared switches (light sweep over the glass, clay mode) live in `shared`.
 */
import * as THREE from "./vendor/three.module.js";

/** One set of uniforms for all glass in a scene. sweep = [position 0…1 across, strength]. */
export const glassUniforms = () => ({ uSweep: { value: new THREE.Vector2(-1, 0) } });

const color = (value) => new THREE.Color(value);

/** Anodised or polished metal. roughness .25 polished, .38 satin, .5 bead-blasted. */
export const metal = (tint, roughness = 0.4, extra = {}) =>
  new THREE.MeshPhysicalMaterial({ color: color(tint), metalness: 1, roughness, ...extra });

/** Matte or satin plastic, painted metal, ceramic. `coat` adds a clear varnish. */
export const plastic = (tint, roughness = 0.5, { coat = 0, ...extra } = {}) =>
  new THREE.MeshPhysicalMaterial({ color: color(tint), metalness: 0, roughness, clearcoat: coat, clearcoatRoughness: 0.08, ...extra });

/** Soft unpainted model-maker's clay: takes light, reflects nothing. */
export const clay = (tint) => new THREE.MeshPhysicalMaterial({ color: color(tint), metalness: 0, roughness: 0.92, specularIntensity: 0.35 });

export const rubber = (tint = "#0b0b0c") => new THREE.MeshPhysicalMaterial({ color: color(tint), metalness: 0, roughness: 0.85, specularIntensity: 0.4 });

/** Something that shines by itself: LEDs, key backlight. */
export const glow = (tint, strength = 1) => new THREE.MeshBasicMaterial({ color: color(tint).multiplyScalar(strength) });

const SWEEP_VERTEX = ["#include <common>", "#include <common>\nvarying vec3 vGlassPosition;"];
const SWEEP_BODY = ["#include <begin_vertex>", "#include <begin_vertex>\nvGlassPosition = position;"];
const SWEEP_GLSL = /* glsl */ `
  uniform vec2 uSweep; uniform vec2 uGlassSize; varying vec3 vGlassPosition;
  vec3 glassSweep() {
    float along = (vGlassPosition.x + vGlassPosition.y * 0.55) / (uGlassSize.x + uGlassSize.y * 0.55) + 0.5;
    float d = along - uSweep.x;
    float wide = exp(-d * d * 220.0) * 0.55, thin = exp(-pow(d - 0.12, 2.0) * 2600.0) * 0.4;
    return vec3(wide + thin) * uSweep.y;
  }`;

/** The black glass around a screen (or a coloured one on a back). `size` [w, h] places the light sweep. */
export function glass(tint, uniforms, size, { roughness = 0.06, ...extra } = {}) {
  const material = new THREE.MeshPhysicalMaterial({ color: color(tint), metalness: 0, roughness, ior: 1.5, ...extra });
  if (uniforms) {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms, { uGlassSize: { value: new THREE.Vector2(...size) } });
      shader.vertexShader = shader.vertexShader.replace(...SWEEP_VERTEX).replace(...SWEEP_BODY);
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\n${SWEEP_GLSL}`)
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += glassSweep();");
    };
    material.customProgramCacheKey = () => "glass";
  }
  return material;
}

/**
 * The display: a black mirror-like surface that shines with the picture.
 * mesh.userData.screen holds the uniforms the stage drives (picture, fit, brightness…).
 */
export function screen(uniforms, size, { roughness = 0.07, matte = false } = {}) {
  const mine = {
    uPicture: { value: null },
    uFit: { value: new THREE.Vector4(1, 1, 0, 0) },
    uPad: { value: new THREE.Color(0) },
    uTurned: { value: 0 },
    uBright: { value: 1 },
    uBlur: { value: new THREE.Vector2(0, 1) }, // x: gap between two lens samples in pixels per unit of blur, y: 1 / focus distance
    uOver: { value: null }, // only its alpha counts, the colour is uInk
    uInk: { value: new THREE.Color(1, 1, 1) },
    uOverOn: { value: 0 },
    uStrip: { value: 0 },
    uTube: { value: 0 },
    ...uniforms,
    uGlassSize: { value: new THREE.Vector2(...size) },
  };
  const material = new THREE.MeshPhysicalMaterial({ color: 0x020203, metalness: 0, roughness: matte ? 0.42 : roughness, ior: matte ? 1.38 : 1.5 });
  material.defines = { ...material.defines, USE_UV: "", EXACT: "" };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, mine);
    shader.vertexShader = shader.vertexShader.replace(...SWEEP_VERTEX).replace(...SWEEP_BODY);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${SWEEP_GLSL}
        uniform sampler2D uPicture, uOver; uniform vec4 uFit; uniform vec3 uPad, uInk; uniform float uTurned, uBright, uOverOn, uStrip, uTube; uniform vec2 uBlur;
        vec3 picture(vec2 uv) {
          // Out of focus, the lens is a handful of samples. Softening the picture by the gap between them keeps letters from showing up many times.
          float bias = log2(max(0.5, 1.5 * uBlur.x * abs(uBlur.y - 1.0 / max(1.0, vViewPosition.z))));
          uv.y = 1.0 - uv.y;
          if (uTurned > 0.5) uv = vec2(uv.y, 1.0 - uv.x);
          vec2 whole = uv;
          vec3 c;
          if (uStrip > 0.0 && uv.y < uStrip) {
            c = texture(uPicture, vec2(0.03, 0.004)).rgb;
          } else {
            uv.y = (uv.y - uStrip) / (1.0 - uStrip);
            vec2 q = (uv - 0.5) * uFit.xy + 0.5 + uFit.zw;
            vec2 w = max(fwidth(q), vec2(1e-5));
            vec2 inside = clamp((0.5 - abs(q - 0.5)) / w + 0.5, 0.0, 1.0);
            c = mix(uPad, texture(uPicture, clamp(q, 0.0, 1.0), bias).rgb, inside.x * inside.y);
          }
          if (uTube > 0.5) {
            vec2 e = whole * (1.0 - whole);
            c *= 0.62 + 0.38 * smoothstep(0.0, 0.055, e.x * e.y * 2.2);
            c = c * (0.93 + 0.07 * cos(whole.y * 6.28318 * 384.0)) * 1.06 + vec3(0.010, 0.012, 0.014);
          }
          if (uOverOn > 0.0) c = mix(c, uInk, texture(uOver, whole, bias).a * uOverOn);
          return c;
        }`)
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance = picture(vUv) * uBright + glassSweep();");
  };
  material.customProgramCacheKey = () => "screen";
  material.userData.screen = mine;
  return material;
}

/** A canvas as a texture. `draw(context, width, height)`. */
export function drawn(width, height, draw, { srgb = true, repeat = false } = {}) {
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  draw(canvas.getContext("2d"), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.anisotropy = 16;
  if (repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}
