/**
 * Renders a film picture by picture. Every picture is the average of many slightly different ones: the pixel grid, the point on
 * the lens, the point on the lamp and the moment all move a little each time. That is what gives soft shadows, real depth of field,
 * motion blur and clean edges, and it never flickers because every picture uses the same pattern.
 */
import * as THREE from "./vendor/three.module.js";
import { RectAreaLightUniformsLib } from "./vendor/RectAreaLightUniformsLib.js";
import { alive, between, place, resolve } from "./camera.js";
import { DEVICES } from "./catalog.js";
import { BUILDERS } from "./builders.js";
import { onIndex } from "./film.js";
import { drawn, glassUniforms } from "./materials.js";
import { EASES } from "./presets.js";
import { BUILD } from "./sets.js";
import { strip } from "./statusbar.js";

export const QUALITY = { draft: { samples: 8, msaa: 4, shadow: 1024 }, good: { samples: 32, msaa: 0, shadow: 2048 }, best: { samples: 96, msaa: 0, shadow: 2048 } };

// The even part of the reflected room would light the underside of things as brightly as the top. Contact shadows come from the dome lights instead.
const EVEN = "irradiance += getIBLIrradiance( geometryNormal );";
if (!THREE.ShaderChunk.lights_fragment_maps.includes(EVEN)) throw new Error("engine/vendor/three has changed: the light patch in stage.js no longer fits");
THREE.ShaderChunk.lights_fragment_maps = THREE.ShaderChunk.lights_fragment_maps.replace(EVEN, `irradiance += 0.1 * getIBLIrradiance( geometryNormal );`);

// Lamps are points here; on glass and polish they would show as dots. There the softboxes of the reflected room do the shining.
const SPARK = "reflectedLight.directSpecular += irradiance * specularBRDF";
if (!THREE.ShaderChunk.lights_physical_pars_fragment.includes(SPARK)) throw new Error("engine/vendor/three has changed: the lamp patch in stage.js no longer fits");
THREE.ShaderChunk.lights_physical_pars_fragment = THREE.ShaderChunk.lights_physical_pars_fragment.replace(SPARK, "reflectedLight.directSpecular += irradiance * specularBRDF * smoothstep( 0.16, 0.36, material.roughness )")
  .replace("clearcoatSpecularDirect += ccIrradiance", "clearcoatSpecularDirect += 0.0 * ccIrradiance");

// Bright bodies in bright light keep their edges and keys: highlights are pressed together instead of cut off. Not for screens and sets, whose colours stay exact.
const OUT = "gl_FragColor = vec4( outgoingLight, diffuseColor.a );";
if (!THREE.ShaderChunk.opaque_fragment.includes(OUT)) throw new Error("engine/vendor/three has changed: the highlight patch in stage.js no longer fits");
THREE.ShaderChunk.opaque_fragment = THREE.ShaderChunk.opaque_fragment.replace(OUT, `#if defined( STANDARD ) && ! defined( EXACT )
  float peak = max( max( outgoingLight.r, outgoingLight.g ), outgoingLight.b );
  if ( peak > 0.45 ) outgoingLight *= ( 0.45 + 0.5 * ( 1.0 - exp( ( 0.45 - peak ) / 0.5 ) ) ) / peak;
#endif
${OUT}`);

const RAD = Math.PI / 180, GOLDEN = Math.PI * (3 - Math.sqrt(5));
function shuffled(n, seed) {
  const list = Array.from({ length: n }, (_, i) => i);
  let s = seed;
  for (let i = n - 1; i > 0; i--) { s = (s * 1664525 + 1013904223) >>> 0; const j = s % (i + 1); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}
const halton = (i, b) => { let f = 1, r = 0; for (i++; i > 0; i = Math.floor(i / b)) { f /= b; r += f * (i % b); } return r; };

/** One pattern of n samples; the same for every picture. */
function pattern(n) {
  const lens = shuffled(n, 11), lamp = shuffled(n, 29), dome = shuffled(n, 47), time = shuffled(n, 83), tilt = shuffled(n, 101);
  const disc = (i) => [Math.sqrt((i + 0.5) / n) * Math.cos(i * GOLDEN), Math.sqrt((i + 0.5) / n) * Math.sin(i * GOLDEN)];
  return Array.from({ length: n }, (_, i) => {
    const up = 0.04 + 0.96 * ((dome[i] + 0.5) / n), flat = Math.sqrt(1 - up * up), around = dome[i] * GOLDEN + 0.4;
    return { pixel: [halton(i, 2) - 0.5, halton(i, 3) - 0.5], lens: disc(lens[i]), lamp: disc(lamp[i]), dome: [flat * Math.cos(around), up, flat * Math.sin(around)], time: (time[i] + 0.5) / n - 0.5, tilt: disc(tilt[i]) };
  });
}

const FULL_VERTEX = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
const pass = (uniforms, fragmentShader, extra) => new THREE.ShaderMaterial({ uniforms, vertexShader: FULL_VERTEX, fragmentShader, depthTest: false, depthWrite: false, ...extra });

export class Stage {
  constructor(film, streams, quality, notes = () => {}) {
    this.film = film; this.streams = streams; this.quality = { ...QUALITY[quality] ?? QUALITY.good }; this.notes = notes;
    [this.width, this.height] = film.size;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const gl = this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    gl.toneMapping = THREE.NoToneMapping;
    gl.outputColorSpace = THREE.LinearSRGBColorSpace;
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = THREE.PCFShadowMap;
    gl.shadowMap.autoUpdate = false;
    gl.autoClear = true;
    RectAreaLightUniformsLib.init();
    const { width, height } = this;
    const half = (w, h, extra) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace, ...extra });
    this.one = half(width, height, { samples: this.quality.msaa });
    this.mirror = half(Math.ceil(width / 2), Math.ceil(height / 2), { samples: 2 });
    this.sum = new THREE.WebGLRenderTarget(width, height, { type: gl.extensions.has("EXT_float_blend") ? THREE.FloatType : THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
    this.out = new THREE.WebGLRenderTarget(width, height, { depthBuffer: false });
    this.glowA = [2, 3, 4, 5].map((k) => half(Math.max(2, width >> k), Math.max(2, height >> k), { depthBuffer: false }));
    this.glowB = this.glowA.map((t) => t.clone());
    this.flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.quadScene = new THREE.Scene().add(this.quad);
    this.add = pass({ uFrom: { value: null }, uWeight: { value: 1 } }, "varying vec2 vUv; uniform sampler2D uFrom; uniform float uWeight; void main() { gl_FragColor = vec4(min(texture2D(uFrom, vUv).rgb, vec3(24.0)) * uWeight, uWeight); }", { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, transparent: true });
    this.bright = pass({ uFrom: { value: this.sum.texture } }, "varying vec2 vUv; uniform sampler2D uFrom; void main() { vec3 c = texture2D(uFrom, vUv).rgb; float p = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(0.8, 1.6, p), 1.0); }");
    this.blur = pass({ uFrom: { value: null }, uStep: { value: new THREE.Vector2() } }, `varying vec2 vUv; uniform sampler2D uFrom; uniform vec2 uStep; void main() { vec3 c = vec3(0.0); float s = 0.0;
      for (int i = -7; i <= 7; i++) { float w = exp(-float(i * i) / 18.0); c += w * texture2D(uFrom, vUv + uStep * float(i)).rgb; s += w; } gl_FragColor = vec4(c / s, 1.0); }`);
    this.finish = pass({ uFrom: { value: this.sum.texture }, uGlow0: { value: this.glowA[0].texture }, uGlow1: { value: this.glowA[1].texture }, uGlow2: { value: this.glowA[2].texture }, uGlow3: { value: this.glowA[3].texture },
      uBloom: { value: 0 }, uExposure: { value: 1 }, uVignette: { value: 0 }, uGrain: { value: 0 }, uSeed: { value: 0 }, uSize: { value: new THREE.Vector2(width, height) }, uFade: { value: new THREE.Vector4() } }, /* glsl */ `
      varying vec2 vUv; uniform sampler2D uFrom, uGlow0, uGlow1, uGlow2, uGlow3; uniform float uBloom, uExposure, uVignette, uGrain, uSeed; uniform vec2 uSize; uniform vec4 uFade;
      float hash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      vec3 encode(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-6)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
      void main() {
        vec2 uv = vec2(vUv.x, 1.0 - vUv.y); // the first row that is read back is the top one
        vec4 a = texture2D(uFrom, uv); vec3 c = a.rgb;
        c += uBloom * (texture2D(uGlow0, uv).rgb * 0.30 + texture2D(uGlow1, uv).rgb * 0.30 + texture2D(uGlow2, uv).rgb * 0.25 + texture2D(uGlow3, uv).rgb * 0.25);
        vec2 e = (uv - 0.5) * vec2(min(uSize.x / uSize.y, 1.4), min(uSize.y / uSize.x, 1.4)) * 1.1;
        c *= uExposure * (1.0 - uVignette * smoothstep(0.12, 0.95, dot(e, e) * 1.6));
        // Colours stay exactly as they are up to 0.8; only what is brighter is rolled off, so a white page stays white and a lamp does not clip.
        float p = max(c.r, max(c.g, c.b));
        if (p > 0.8) { float q = 0.8 + 0.2 * (1.0 - exp(-(p - 0.8) / 0.12)); vec3 r = c * (q / p); c = mix(r, vec3(q), 1.0 - 1.0 / (0.12 * (p - q) + 1.0)); }
        c = mix(encode(clamp(c, 0.0, 1.0)), uFade.rgb, uFade.a);
        vec2 px = floor(vUv * uSize);
        float n = hash(vec3(px, uSeed)) + hash(vec3(px + 71.0, uSeed + 3.0)) - 1.0;
        float light = dot(c, vec3(0.3, 0.6, 0.1));
        c += n * (1.0 / 255.0 + uGrain * 0.045 * (0.35 + 0.65 * (1.0 - light)));
        gl_FragColor = vec4(c, 1.0);
      }`);
    this.pattern = pattern(this.quality.samples);
    this.shots = new Map();
  }

  /** Everything that is needed for a shot is built the first time it is seen. */
  shot(index) {
    if (!this.shots.has(index)) {
      const plan = this.film.shots[index], key = JSON.stringify([plan.devices, plan.set]);
      const same = [...this.shots.values()].find((s) => s.key === key);
      const built = same ? { ...same } : new Room(this, plan, key);
      const shot = same ? Object.assign(Object.create(Room.prototype), same, { plan }) : built;
      shot.solve();
      this.shots.set(index, shot);
    }
    return this.shots.get(index);
  }

  active(time) {
    const { shots } = this.film, last = shots.length - 1;
    const on = [];
    shots.forEach((s, i) => { if ((time >= s.start - 1e-6 || i === 0) && (time < s.start + s.length - 1e-6 || i === last)) on.push(i); });
    if (on.length < 2) return on.map((i) => [i, 1]);
    const [a, b] = on.slice(-2), s = shots[b], u = Math.min(1, Math.max(0, (time - s.start) / s.overlap));
    return [[a, 1 - EASES.soft(u)], [b, EASES.soft(u)]];
  }

  /** The source pictures a moment needs: [[stream, number], …]. */
  needs(time) {
    const out = new Map();
    for (const [i] of this.active(time)) for (const d of this.film.shots[i].devices) if (d.stream) out.set(d.stream, this.streams[d.stream].frameAt(time - d.at));
    return [...out];
  }

  render(scene, camera, target) { this.gl.setRenderTarget(target); this.gl.render(scene, camera); }
  full(material, target) { this.quad.material = material; this.render(this.quadScene, this.flat, target); }

  async frame(number) {
    const { gl, film } = this, time = number / film.fps;
    gl.setRenderTarget(this.sum); gl.setClearColor(0, 0); gl.clear();
    let effects;
    for (const [index, weight] of this.active(time)) {
      if (weight <= 0) continue;
      const shot = this.shot(index), n = this.pattern.length;
      // Bright sets ask for lighter corners.
      const own = { ...shot.plan.effects, vignette: shot.plan.effects.vignette * (shot.set.vignette ?? 1) };
      effects = effects ? Object.fromEntries(Object.keys(effects).map((k) => [k, typeof effects[k] === "number" ? effects[k] + (own[k] - effects[k]) * weight : effects[k]])) : own;
      for (let i = 0; i < n; i++) {
        const s = this.pattern[i];
        shot.draw(time + (s.time * shot.plan.effects.motionBlur) / film.fps, s, n);
        gl.autoClear = false;
        this.add.uniforms.uFrom.value = this.one.texture; this.add.uniforms.uWeight.value = weight / n;
        this.full(this.add, this.sum);
        gl.autoClear = true;
        // Short pauses let the rest of the computer use the graphics card too.
        if (i % 16 === 15) await this.breathe();
      }
    }
    const u = this.finish.uniforms;
    if (effects.bloom > 0) {
      this.glowA.forEach((target, k) => {
        if (k === 0) this.full(this.bright, target);
        const from = k === 0 ? target : this.glowA[k - 1];
        this.blur.uniforms.uFrom.value = from.texture; this.blur.uniforms.uStep.value.set(1 / from.width, 0); this.full(this.blur, this.glowB[k]);
        this.blur.uniforms.uFrom.value = this.glowB[k].texture; this.blur.uniforms.uStep.value.set(0, 1 / target.height); this.full(this.blur, target);
      });
    }
    const left = film.duration - time, dark = Math.max(film.fadeIn ? 1 - time / film.fadeIn : 0, film.fadeOut ? 1 - left / film.fadeOut : 0);
    const fade = new THREE.Color(film.fadeColor).convertLinearToSRGB();
    u.uFade.value.set(fade.r, fade.g, fade.b, EASES.soft(dark));
    u.uBloom.value = effects.bloom; u.uExposure.value = effects.exposure; u.uVignette.value = effects.vignette; u.uGrain.value = effects.grain; u.uSeed.value = number % 997;
    this.full(this.finish, this.out);
  }

  breathe() {
    const gl = this.gl.getContext(), sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    return new Promise((done) => {
      const channel = new MessageChannel();
      channel.port1.onmessage = () => {
        const state = gl.clientWaitSync(sync, 0, 0);
        if (state === gl.TIMEOUT_EXPIRED) channel.port2.postMessage(0);
        else { gl.deleteSync(sync); channel.port1.close(); done(); }
      };
      channel.port2.postMessage(0);
    });
  }

  read(into) { return this.gl.readRenderTargetPixelsAsync(this.out, 0, 0, this.width, this.height, into); }
}

/** One shot: its set, lights and devices. */
class Room {
  constructor(stage, plan, key) {
    this.stage = stage; this.plan = plan; this.key = key;
    const scene = this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera();
    this.glass = glassUniforms();
    this.devices = plan.devices.map((d) => this.device(d));
    const sphere = this.sphere = new THREE.Box3().setFromPoints(this.devices.flatMap((_, i) => this.points(i))).getBoundingSphere(new THREE.Sphere());
    const group = new THREE.Group();
    scene.add(group);
    const devices = this.devices.map((d, i) => ({ x: d.plan.x, z: d.plan.z, turn: d.plan.turn, box: new THREE.Box3().setFromPoints(this.points(i)) }));
    const set = this.set = BUILD[plan.set.name]({ group, options: plan.set, radius: sphere.radius, sphere, devices });
    scene.background = new THREE.Color(set.backdrop ?? "#000000");
    scene.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = o.userData.castShadow ?? !o.userData.noShadow; o.receiveShadow = !o.userData.noShadow; o.frustumCulled = false;
      if (o.material.isMeshBasicMaterial) o.receiveShadow = false;
    });
    for (const child of group.children) child.traverse((o) => { if (o.isMesh && o.userData.castShadow === undefined) o.castShadow = false; });
    this.mirrors = [];
    group.traverse((o) => { if (o.isMesh && o.material.userData.surface && o.userData.mirror) this.mirrors.push(o); });
    this.lights(set);
    scene.environment = this.environment(set);
    scene.environmentIntensity = plan.effects.reflections;
  }

  device(plan) {
    const model = DEVICES[plan.model], finish = { ...model.finishes[plan.finish] };
    if (plan.color) finish.body = plan.color;
    const turned = plan.orientation !== model.orientation, stream = plan.stream ? this.stage.streams[plan.stream] : null;
    const native = plan.screenAspect ? (turned ? 1 / plan.screenAspect : plan.screenAspect) : model.screen[0] / model.screen[1];
    let aspect = native, fit = plan.fit;
    const picture = stream ? stream.width / stream.height : null;
    // A video as tall as the whole screen lies under the clock and the battery; a shorter one starts below them.
    const bar = plan.statusBar ? strip(model, turned) : null, shown = turned ? 1 / native : native;
    const top = bar && picture && Math.abs(Math.log((picture * (1 - bar.top)) / shown)) < Math.abs(Math.log(picture / shown)) ? bar.top : 0;
    // The shape of the screen follows the video where a real product could have that shape.
    if (picture && fit === "auto") {
      const wanted = picture * (1 - top), asBuilt = turned ? 1 / wanted : wanted, off = asBuilt / native;
      if (model.adapts !== false && off > 0.84 && off < 1.19) { aspect = asBuilt; fit = "stretch"; }
      else if (Math.abs(off - 1) < 0.03) fit = "cover";
      else { fit = "contain"; this.stage.notes(`The video (${stream.width}x${stream.height}) does not have the shape of the ${plan.model} screen, so there are bars. Use "fit": "cover" to fill it, another orientation, or another device.`); }
    }
    const made = BUILDERS[model.builder ?? model.family]({ ...model.spec, matteScreen: plan.matte ?? model.spec.matteScreen }, finish, { glass: this.glass }, { aspect, plan, model });
    const root = new THREE.Group(), body = new THREE.Group();
    root.add(body); body.add(made.group);
    this.scene.add(root);
    const screen = made.display.material.userData.screen;
    made.display.material.envMapIntensity = 1;
    screen.uTurned.value = turned ? 1 : 0; screen.uStrip.value = top; screen.uPad.value.set(plan.pad);
    if (plan.statusBar) { screen.uOver.value = bar.draw(plan, made.size, turned); screen.uOverOn.value = 1; screen.uInk.value.setScalar(plan.statusBar === "light" ? 1 : 0); }
    if (stream) {
      screen.uPicture.value = stream.texture;
      const shape = (turned ? made.size[1] / made.size[0] : made.size[0] / made.size[1]) / (1 - top), wide = picture / shape;
      if (fit === "contain") wide > 1 ? screen.uFit.value.set(1, wide, 0, 0) : screen.uFit.value.set(1 / wide, 1, 0, 0);
      if (fit === "cover") wide > 1 ? screen.uFit.value.set(1 / wide, 1, 0, 0) : screen.uFit.value.set(1, wide, 0, 0);
    } else screen.uPicture.value = drawn(4, 4, (g) => { g.fillStyle = "#0a0a0b"; g.fillRect(0, 0, 4, 4); });
    const shine = new THREE.RectAreaLight(0xffffff, 0, ...made.size);
    shine.rotation.y = Math.PI; shine.position.z = 0.05;
    made.display.add(shine);
    const one = { plan, model, made, root, body, screen, shine, stream, turned };
    this.pose(one, this.rest(plan));
    return one;
  }

  rest(plan) { return { x: plan.x, z: plan.z, lift: plan.lift, turn: plan.turn, tilt: plan.tilt, roll: plan.roll, lid: plan.lid, scale: plan.scale, screen: 1 }; }

  /** Where a device is at a moment: its resting place, changed by its motion. */
  state(plan, time, start, length) {
    const rest = this.rest(plan), { keys, idle } = plan.motion;
    const fields = ["x", "z", "lift", "turn", "tilt", "roll", "lid", "scale", "screen"];
    if (keys.length) {
      const full = [];
      for (const key of keys) {
        const before = full.at(-1) ?? { ...rest }, now = { at: key.at, ease: key.ease };
        for (const f of fields) {
          if (key[f] === undefined) now[f] = before[f];
          else now[f] = key.relative && f !== "screen" ? rest[f] + key[f] : key[f];
        }
        if (key.lidFrom !== undefined && plan.family === "laptop") now.lid = key.lidFrom === null ? rest.lid : key.lidFrom;
        full.push(now);
      }
      const t = time - start;
      let i = 0;
      while (i < full.length - 1 && full[i + 1].at <= t) i++;
      const a = full[i], b = full[i + 1];
      const u = b && t > a.at ? EASES[b.ease ?? "smooth"]((t - a.at) / (b.at - a.at)) : 0;
      for (const f of fields) rest[f] = b ? a[f] + (b[f] - a[f]) * u : a[f];
    }
    if (idle?.name === "float") { const a = idle.amount; rest.lift += (0.9 + Math.sin(time * 1.35) * 0.9) * a; rest.tilt += Math.sin(time * 1.1 + 1) * 1.1 * a; rest.roll += Math.sin(time * 0.9 + 2) * 0.7 * a; rest.turn += Math.sin(time * 0.75) * 2.2 * a; }
    if (idle?.name === "sway") rest.turn += Math.sin(((time - start) / length - 0.5) * Math.PI) * 11 * idle.amount;
    return rest;
  }

  pose({ plan, model, made, root, body, turned }, s) {
    const m = new THREE.Matrix4(), out = new THREE.Matrix4();
    const move = (x, y, z) => out.multiply(m.makeTranslation(x, y, z));
    const [w, h] = turned ? [model.size[1], model.size[0]] : model.size;
    const middle = plan.pose === "flat" ? 1 : h / 2;
    move(s.x, s.lift + (plan.pose === "float" ? 5 : 0), s.z);
    out.multiply(m.makeRotationY(s.turn * RAD));
    move(0, middle, 0); out.multiply(m.makeRotationX(-s.tilt * RAD)); out.multiply(m.makeRotationZ(-s.roll * RAD)); move(0, -middle, 0);
    out.multiply(m.makeScale(s.scale, s.scale, s.scale));
    if (plan.pose === "flat") { move(0, made.rise ?? 0, 0); out.multiply(m.makeRotationX(-Math.PI / 2 + (made.flatTilt ?? 0))); move(0, -h / 2, 0); }
    if (plan.pose === "lean") { const lean = made.lean ?? 17; out.multiply(m.makeRotationX(-lean * RAD)); }
    if (turned) { move(0, model.size[0] / 2, 0); out.multiply(m.makeRotationZ(Math.PI / 2)); move(0, -model.size[1] / 2, 0); }
    body.matrixAutoUpdate = false;
    body.matrix.copy(out);
    made.setLid?.(s.lid);
    body.matrixWorldNeedsUpdate = true;
    root.updateMatrixWorld(true);
  }

  points(i) {
    const { made, body, plan } = this.devices ? this.devices[i] : this.building;
    return made.points(plan.lid).map((p) => new THREE.Vector3(...p).applyMatrix4(body.matrix));
  }

  spot(i, u, v) {
    const { made, turned } = this.devices[i], [w, h] = made.size;
    const [a, b] = turned ? [1 - v, 1 - u] : [u, 1 - v];
    return made.display.localToWorld(new THREE.Vector3((a - 0.5) * w, (b - 0.5) * h, 0));
  }

  solve() {
    const { plan, stage } = this;
    for (const d of this.devices) this.pose(d, this.rest(d.plan));
    const view = { devices: this.devices, points: (i) => this.points(i), spot: (i, u, v) => this.spot(i, u, v), dof: plan.effects.dof };
    this.keys = plan.camera.keys.map((k) => ({ at: k.at, ease: k.ease, state: resolve({ ...k, on: k.on === undefined ? undefined : onIndex(plan.devices, k.on) }, view, stage.width / stage.height) }));
  }

  lights(set) {
    const { scene, sphere } = this, size = this.stage.quality.shadow;
    // Devices that move keep their shadow all the way.
    const path = this.devices.flatMap(({ plan: d }) => d.motion.keys.map((k) => Math.hypot(...["x", "z", "lift"].map((f) => (k[f] === undefined ? 0 : k.relative ? k[f] : k[f] - d[f])))));
    const near = Math.max(16, sphere.radius * 1.35) + Math.max(0, ...path);
    this.reach = Math.max(400, near * 4, (set.spread ?? 0) * 3);
    // Seen from the lamp: `spread` to the sides, and from things that stand well before the devices to where a long shadow ends.
    const lamp = (color, spread, px, radius) => {
      const light = new THREE.DirectionalLight(color, 0), cam = light.shadow.camera, texel = (2 * spread) / px;
      light.castShadow = true; light.shadow.mapSize.set(px, px); light.shadow.radius = radius;
      cam.left = cam.bottom = -spread; cam.right = cam.top = spread; cam.near = this.reach * 0.02; cam.far = this.reach * 3;
      light.shadow.normalBias = Math.max(0.02, texel * 0.6); light.shadow.bias = -Math.max(0.05, texel) / (cam.far - cam.near);
      light.target.position.copy(sphere.center);
      scene.add(light, light.target);
      return light;
    };
    this.keyLight = lamp(set.key.color, set.spread ?? near, size * (set.sharp ?? 1), 2);
    if (set.second) this.secondLight = lamp(set.second.color, set.spread ?? near, size, 2);
    this.domeLight = lamp("#ffffff", set.around ?? near, size / 2, 3);
    for (const rim of set.rims ?? []) {
      const light = new THREE.DirectionalLight(rim.color ?? "#ffffff", rim.strength);
      light.position.copy(sphere.center).add(new THREE.Vector3(...rim.dir).multiplyScalar(200)); light.target.position.copy(sphere.center);
      scene.add(light, light.target);
    }
    scene.add(new THREE.HemisphereLight(0x000000, new THREE.Color(set.room.floor), (set.bounce ?? 0.35)));
    if (set.fill) {
      const tint = new THREE.Color(set.fill.color ?? "#ffffff"), light = new THREE.HemisphereLight(tint, tint.clone().multiplyScalar(-0.2), set.fill.strength);
      light.position.set(...set.fill.dir).normalize(); scene.add(light);
    }

    // The dark line under things: a look from below measures how close they are to the floor. (The set is what was added to the scene last.)
    this.place = scene.children.find((o) => o.isGroup && !this.devices.some((d) => d.root === o));
    this.surfaces = [];
    this.place.traverse((o) => { if (o.material?.userData?.surface) this.surfaces.push(o.material.userData.surface); });
    this.under = new THREE.OrthographicCamera(-near, near, near, -near, 1, 500);
    this.under.up.set(0, 0, 1); this.under.position.set(sphere.center.x, -100, sphere.center.z); this.under.lookAt(sphere.center.x, 0, sphere.center.z); this.under.updateMatrixWorld();
    this.heights = new THREE.WebGLRenderTarget(1024, 1024, { type: THREE.HalfFloatType });
    this.measure = new THREE.ShaderMaterial({ vertexShader: "varying float y; void main() { vec4 p = modelMatrix * vec4(position, 1.0); y = p.y; gl_Position = projectionMatrix * viewMatrix * p; }", fragmentShader: "varying float y; void main() { gl_FragColor = vec4(1.0 / (1.0 + max(y, 0.0)), 0.0, 0.0, 1.0); }" });
    for (const u of this.surfaces) { u.uHeights.value = this.heights.texture; u.uHeightsMatrix.value.multiplyMatrices(this.under.projectionMatrix, this.under.matrixWorldInverse); }
  }

  /** Keeps 1 / (1 + height) of the undersides, 0 where nothing stands. */
  touch() {
    const { scene, stage, place } = this, { gl } = stage, { background } = scene;
    place.visible = false; scene.background = null; scene.overrideMaterial = this.measure;
    gl.setClearColor(0, 1); stage.render(scene, this.under, this.heights); gl.setClearColor(0, 0);
    place.visible = true; scene.background = background; scene.overrideMaterial = null;
  }

  /** What metal and glass see around them. */
  environment(set) {
    const room = new THREE.Scene(), { room: r } = set;
    const c = (v) => { const k = new THREE.Color(v); return new THREE.Vector3(k.r, k.g, k.b); };
    room.add(new THREE.Mesh(new THREE.SphereGeometry(100, 48, 32), new THREE.ShaderMaterial({
      side: THREE.BackSide, uniforms: { a: { value: c(r.top) }, b: { value: c(r.side) }, d: { value: c(r.floor) }, k: { value: new THREE.Vector3(set.key.dir[0], 0, set.key.dir[2]).normalize() }, m: { value: new THREE.Vector2(r.contrast ?? 0.45, r.front ?? 0.3) } },
      vertexShader: "varying vec3 v; void main() { v = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      // The side of the main light is brighter; the part in front of the devices is dark, so the glass stays black.
      fragmentShader: `varying vec3 v; uniform vec3 a, b, d, k; uniform vec2 m; void main() { vec3 n = normalize(v); float y = n.y;
        vec3 c = mix(mix(b, a, smoothstep(-0.1, 0.9, y)), d, smoothstep(-0.12, 0.3, -y)) * mix(1.0, 0.4, smoothstep(0.6, 1.0, -y));
        gl_FragColor = vec4(c * (1.0 + m.x * dot(n, k)) * mix(1.0, m.y, smoothstep(0.3, 0.85, n.z)), 1.0); }`,
    })));
    for (const l of set.lamps ?? []) {
      const dir = new THREE.Vector3(...l.dir).normalize(), far = 60;
      const box = new THREE.Mesh(new THREE.PlaneGeometry(2 * far * Math.tan(Math.min(l.w, 160) * RAD / 2), 2 * far * Math.tan(Math.min(l.h, 160) * RAD / 2)), new THREE.ShaderMaterial({
        transparent: true, side: THREE.DoubleSide, uniforms: { k: { value: c(l.color ?? "#ffffff").multiplyScalar(l.strength) }, s: { value: l.soft ?? 0.18 } },
        vertexShader: "varying vec2 q; void main() { q = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: "varying vec2 q; uniform vec3 k; uniform float s; void main() { vec2 e = smoothstep(vec2(0.0), vec2(s), 0.5 - abs(q - 0.5)); gl_FragColor = vec4(k, e.x * e.y); }",
      }));
      box.position.copy(dir.multiplyScalar(far)); box.lookAt(0, 0, 0);
      room.add(box);
    }
    const maker = new THREE.PMREMGenerator(this.stage.gl), made = maker.fromScene(room, 0, 0.1, 200, { size: 512 });
    maker.dispose();
    return made.texture;
  }

  draw(time, sample, n) {
    const { plan, stage, set, sphere, camera, scene } = this, t = Math.min(Math.max(time - plan.start, 0), plan.length);
    for (const d of this.devices) {
      const s = this.state(d.plan, Math.max(time, 0), d.plan.start, d.plan.start === plan.start ? plan.length : stage.film.duration);
      this.pose(d, s);
      d.screen.uBright.value = d.plan.brightness * s.screen;
      const [r, g, b] = d.stream ? d.stream.average : [0.003, 0.003, 0.003];
      d.shine.color.setRGB(r, g, b); d.shine.intensity = plan.effects.glow * (set.glow ?? 1) * d.plan.brightness * s.screen * (d.plan.family === "laptop" && s.lid < 30 ? 0 : 1);
    }
    const sweep = (plan.effects.sweep ?? []).find((s) => t >= s.at && t <= s.at + s.for);
    if (sweep) { const u = (t - sweep.at) / sweep.for; this.glass.uSweep.value.set(-0.35 + 1.7 * EASES.soft(u), sweep.strength); } else this.glass.uSweep.value.set(-1, 0);
    set.update?.(time, t);

    const state = alive(between(this.keys, t, plan.camera.flow), time, (t / plan.length) * 2 - 1, plan.effects);
    const view = place(camera, state, [stage.width, stage.height], sample.pixel, sample.lens);
    for (const d of this.devices) d.screen.uBlur.value.set(view.blur * Math.sqrt(Math.PI / n), 1 / view.focus);

    const aim = (light, lamp) => {
      const key = new THREE.Vector3(...lamp.dir).normalize(), a = new THREE.Vector3(0, 1, 0.01).cross(key).normalize(), b = key.clone().cross(a);
      key.addScaledVector(a, sample.lamp[0] * lamp.soft).addScaledVector(b, sample.lamp[1] * lamp.soft).normalize();
      light.position.copy(sphere.center).addScaledVector(key, this.reach); light.intensity = lamp.strength;
    };
    aim(this.keyLight, set.key);
    if (set.second) aim(this.secondLight, set.second);
    const dome = new THREE.Vector3(...sample.dome);
    this.domeLight.position.copy(sphere.center).addScaledVector(dome, this.reach);
    this.domeLight.color.copy(new THREE.Color(set.dome.side)).lerp(new THREE.Color(set.dome.top), dome.y); this.domeLight.intensity = 2 * Math.PI * set.dome.strength;
    // Low light throws long shadows; softer ones, or the few samples would show as streaks.
    this.domeLight.shadow.radius = 2 + 18 * (1 - dome.y) ** 1.5;

    if (sample === stage.pattern[0] && this.surfaces.length) this.touch();
    for (const u of this.surfaces) u.uTurn.value = (sample.time + 0.5) * 2 * Math.PI;
    stage.gl.shadowMap.needsUpdate = true;
    if (set.mirror && this.mirrors.length) this.reflect(view, sample);
    stage.render(scene, camera, stage.one);
  }

  /** The room seen in the floor, slightly tilted each time so that the reflection blurs with distance like on satin. */
  reflect(view, sample) {
    const { stage, scene, camera, set } = this, normal = new THREE.Vector3(sample.tilt[0] * set.mirror.blur, 1, sample.tilt[1] * set.mirror.blur).normalize();
    const flip = (v) => v.clone().addScaledVector(normal, -2 * v.dot(normal));
    const eye = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld), pivot = new THREE.Vector3(this.sphere.center.x, 0, this.sphere.center.z);
    const back = flip(view.back), up = flip(view.up), right = new THREE.Vector3().crossVectors(up, back);
    if (!stage.mirror.depthTexture) { stage.mirror.dispose(); stage.mirror.samples = 0; stage.mirror.depthTexture = new THREE.DepthTexture(stage.mirror.width, stage.mirror.height); }
    const other = this.other ??= new THREE.PerspectiveCamera();
    other.matrixAutoUpdate = false;
    other.projectionMatrix.copy(camera.projectionMatrix);
    // The mirrored view is flipped left to right, so its off-centre shift is too.
    other.projectionMatrix.elements[8] *= -1;
    other.projectionMatrixInverse.copy(other.projectionMatrix).invert();
    other.near = camera.near; other.far = camera.far;
    other.matrix.makeBasis(right, up, back).setPosition(flip(eye.sub(pivot)).add(pivot));
    other.matrixWorld.copy(other.matrix); other.matrixWorldInverse.copy(other.matrix).invert(); other.matrixWorldNeedsUpdate = false;
    for (const m of this.mirrors) m.visible = false;
    stage.render(scene, other, stage.mirror);
    for (const m of this.mirrors) {
      m.visible = true;
      const u = m.material.userData.surface;
      u.uMirror.value = stage.mirror.texture; u.uMirrorDepth.value = stage.mirror.depthTexture; u.uMirrorStrength.value.set(set.mirror.strength, set.mirror.blur);
      u.uMirrorMatrix.value.multiplyMatrices(other.projectionMatrix, other.matrixWorldInverse);
    }
  }
}
