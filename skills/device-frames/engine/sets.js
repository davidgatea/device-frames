/**
 * The places devices are filmed in. Each set returns its light plan and adds its things to `group`.
 *
 *   key     { dir, color, strength, soft }   the main light: direction it comes from, softness as the radius of its lamp (0.05 hard … 0.5 very soft)
 *   second  the same again: another lamp with its own shadow
 *   rims    [{ dir, color, strength }]       extra lights without shadows, they only touch the devices
 *   fill    { dir, color, strength }         soft light on the faces that look into this direction, without shine; only for the devices
 *   dome    { top, side, strength }          light from all around; it alone makes the soft contact shadows
 *   room    { top, side, floor, contrast, front }  what metal and glass reflect where there is no lamp. contrast: how much brighter the key's side is,
 *           front: brightness of the part in front of the devices (dark, so that black stays black on the screens)
 *   lamps   [{ dir, w, h, color, strength, soft, high }] bright softboxes that only show up as reflections (dir from the device, w/h in degrees,
 *           soft edge 0 to 0.5; high: true if it hangs where screens that lie flat would mirror it)
 *   mirror  { strength, blur }               a glossy floor: meshes with userData.mirror and surface({ mirror: true })
 *   bounce  light from the floor upwards, glow: how much of the screens' light one sees around them, vignette: 0 to 1 where dark corners do not fit
 *   backdrop colour behind everything, update(time) for things that move
 *   spread  how many centimetres around the devices the key's shadows reach, sharp: 2 for twice the detail in them, around: the same for the dome
 *
 * Builders get { group, options, radius, sphere, devices }: sizes count in `radius` (half the diagonal of all devices, about 19 for a laptop).
 */
import * as THREE from "./vendor/three.module.js";
import { FROM_PERCEPTUAL, perceptual, surface } from "./surfaces.js";

const SIDES = { left: [-0.95, 1, 0.42], right: [0.95, 1, 0.42], top: [-0.12, 1, 0.1], front: [-0.25, 0.8, 1] };
const side = (name) => SIDES[name] ?? SIDES.left;
const colour = (value) => new THREE.Color(value);
export const mix = (a, b, t) => colour(a).lerp(colour(b), t);
const times = (value, k) => colour(value).multiplyScalar(k);

/** What metal mirrors of a coloured room: a part of its colour (`tone`), the rest as grey of the same brightness. */
const tinted = (value, k, tone) => { const c = colour(value), grey = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; return new THREE.Color(grey, grey, grey).lerp(c, tone).multiplyScalar(k); };

/** Key and dome so that a floor of a colour comes out in exactly that colour (times `level`). `part`: how much of the light is the key's. */
function balance(dir, level, part) {
  const up = dir[1] / Math.hypot(...dir);
  return { key: (Math.PI * level * part) / up, dome: (level * (1 - part)) / 1.04 };
}

/** Shapes turned around the middle, seen from above or inside. points: [radius, height] from the outer end to the middle. */
const lathe = (points, material) => new THREE.Mesh(new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), 160), material);
/** A floor that curves up into a wall all around; from outside it cannot be seen, so the camera may stand anywhere. */
export function bowl(material, { size, bend = size * 0.55, high = size * 6, floor = 0, middle }) {
  const points = [[size, high + floor], [size, bend + floor]];
  for (let i = 1; i < 32; i++) { const a = (i / 32) * (Math.PI / 2); points.push([size - bend + Math.cos(a) * bend, floor + bend - Math.sin(a) * bend]); }
  points.push([size - bend, floor], [0.001, floor]);
  const mesh = lathe(points, material);
  mesh.position.set(middle.x, 0, middle.z);
  return mesh;
}
/** A wall all around, without corners. */
export function drum(material, { size, low = -size, high = size * 5, middle }) {
  const mesh = lathe([[size, high], [size, low]], material);
  mesh.position.set(middle.x, 0, middle.z);
  return mesh;
}
/** Four flat walls that look inwards. */
export function walls(material, { back, front = back * 6, left = back * 5, right = left, low = -back * 2, high = back * 8, middle }) {
  const group = new THREE.Group();
  const add = (wide, x, z, turn) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(wide, high - low), material); m.position.set(middle.x + x, (high + low) / 2, middle.z + z); m.rotation.y = turn; group.add(m); };
  add(left + right, (right - left) / 2, -back, 0); add(left + right, (right - left) / 2, front, Math.PI);
  add(front + back, -left, (front - back) / 2, Math.PI / 2); add(front + back, right, (front - back) / 2, -Math.PI / 2);
  return group;
}
/** A table: its back edge is `back` behind the middle, slightly rounded. */
export function tabletop(material, { back, front = back * 9, wide = back * 24, thick = 3, round = 0.25, middle }) {
  const shape = new THREE.Shape(), z0 = -back, z1 = front;
  shape.moveTo(z1, -thick); shape.lineTo(z1, 0); shape.lineTo(z0 + round, 0); shape.absarc(z0 + round, -round, round, Math.PI / 2, Math.PI, false); shape.lineTo(z0, -thick);
  const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: wide, bevelEnabled: false, curveSegments: 10 }), material);
  mesh.geometry.translate(0, 0, -wide / 2); mesh.geometry.rotateY(-Math.PI / 2);
  mesh.position.set(middle.x, 0, middle.z);
  return mesh;
}
const glossy = (mesh) => { mesh.userData.mirror = true; return mesh; };

/**
 * Softboxes for metal: a big one on the key's side, a weak one across, a strip high up behind that draws the edges, and two soft patches of
 * lit floor behind that give backs a gradient. All of them stay clear of the angles at which the screens mirror.
 */
const softboxes = (light, k = 1, { near = "#ffffff", far = "#ffffff", patch = 1.4 } = {}) => {
  const left = light !== "right";
  return [
    { dir: [left ? -1 : 1, -0.55, -0.75], w: 75, h: 50, strength: patch * k, color: near, soft: 0.5 },
    { dir: [left ? 1 : -1, -0.35, -0.6], w: 50, h: 40, strength: 0.6 * patch * k, color: far, soft: 0.5 },
    { dir: [left ? -1 : 1, 0.3, -0.06], w: 34, h: 96, strength: 5.5 * k, color: near, soft: 0.3 },
    { dir: [left ? 1 : -1, 0.3, -0.06], w: 20, h: 90, strength: 1.8 * k, color: far, soft: 0.3 },
    { dir: [0, 1, -0.52], w: 150, h: 15, strength: 6 * k, soft: 0.3, high: true },
  ];
};
/** Neutral light on upright faces that look at the camera, from the side the key does not come from. Only the devices get it. */
const front = (light, strength) => ({ dir: [light === "right" ? -0.4 : 0.4, 0.1, 1], color: "#ffffff", strength });
/** Everything lies on its back and is seen from above. */
const lying = (devices, radius) => Math.max(...devices.map((d) => d.box.max.y)) < radius * 0.4;

/** Lamp geometry that is not in the picture but throws shadows. */
const shade = (geometry) => {
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }));
  mesh.userData.castShadow = true;
  return mesh;
};
/** How far the devices reach from the middle on the floor. */
const footprint = (devices, { x, z }) => Math.max(...devices.flatMap(({ box: { min, max } }) => [min.x, max.x].flatMap((a) => [min.z, max.z].map((b) => Math.hypot(a - x, b - z)))));

/** A board between lamp and room. toWall(x, y) gives the point on it whose shadow falls on that point of the back wall; all counts in radii. */
function board({ center, radius, dir, far, back, mirrored }) {
  const group = new THREE.Group();
  group.position.copy(center).addScaledVector(new THREE.Vector3(...dir).normalize(), far * radius); group.lookAt(center); group.scale.setScalar(radius); group.updateMatrixWorld();
  const local = (x, y, z) => { const p = group.worldToLocal(new THREE.Vector3(center.x + (mirrored ? -x : x) * radius, y * radius, center.z + z)); return new THREE.Vector2(p.x, p.y); };
  return { group, toWall: (x, y) => local(x, y, -back), toFloor: (x, z) => local(x, 0, z * radius) };
}

/** Branches with leaves, some nearer to the lamp than others, so that some shadows are softer. Always the same plant. */
function plant(toWall, toFloor) {
  const group = new THREE.Group(), leaf = new THREE.Shape();
  leaf.moveTo(0, 0); leaf.bezierCurveTo(0.17, 0.2, 0.19, 0.55, 0, 1); leaf.bezierCurveTo(-0.19, 0.55, -0.17, 0.2, 0, 0);
  const shape = new THREE.ShapeGeometry(leaf, 12);
  let seed = 11;
  const dice = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const branches = [
    [toWall(-3.6, 3.3), toWall(-1.75, 0.35), 0], [toWall(-1.6, 3.9), toWall(-0.1, 1.9), 1.4], [toWall(4.6, 3.6), toWall(1.9, 1.35), 0], [toWall(5.6, 1.6), toWall(3.1, 0.25), 0.8], [toWall(2.6, 4.2), toWall(0.9, 2.3), 2],
    [toFloor(-3.4, 1.4), toFloor(-1, 1.15), 0.3], [toFloor(2.9, -1.2), toFloor(1.15, -0.1), 0.6],
  ];
  for (const [from, to, z] of branches) {
    const way = to.clone().sub(from), long = way.length(), branch = new THREE.Group();
    branch.position.set(from.x, from.y, z); branch.rotation.z = Math.atan2(way.y, way.x) - Math.PI / 2;
    const stem = shade(new THREE.PlaneGeometry(0.035, long)); stem.position.y = long / 2; branch.add(stem);
    for (let s = 0.2, i = 0; s <= long + 0.05; s += 0.2 + 0.07 * dice(), i++) {
      const one = shade(shape), last = s > long - 0.15;
      one.position.set(0, Math.min(s, long), (dice() - 0.5) * 0.5); one.rotation.set((dice() - 0.5) * 1.1, (dice() - 0.5) * 1.3, last ? 0 : (i % 2 ? 1 : -1) * (0.65 + 0.4 * dice())); one.scale.setScalar(0.62 + 0.38 * dice());
      branch.add(one);
    }
    group.add(branch);
  }
  return group;
}

/** A bright room far out of focus: windows, walls, a shelf, plants, a lamp. Already soft, so it stays calm without depth of field. */
function interior({ size, middle, level, flip }) {
  // [middle and half width in degrees around, middle and half height, softness, colour, strength]
  const things = [
    [-23, 11, 0.66, 0.62, 0.10, "#ffffff", 1.3], [-23, 0.8, 0.66, 0.64, 0.045, "#cfc8bd", 1], [35, 13, 0.66, 0.6, 0.10, "#ffffff", 1.25], [35, 0.9, 0.66, 0.62, 0.05, "#cfc8bd", 1], [6, 9, 0.2, 0.17, 0.09, "#a98a68", 1],
    [14, 4.5, 0.42, 0.3, 0.12, "#6f8560", 1], [-7, 3.5, 0.5, 0.16, 0.08, "#c98863", 1], [62, 7, 0.36, 0.42, 0.13, "#7d8f6c", 1], [92, 14, 0.62, 0.6, 0.10, "#ffffff", 1.2], [122, 11, 0.3, 0.42, 0.13, "#b7a083", 1], [152, 15, 0.62, 0.55, 0.12, "#ffffff", 1.15],
    [-172, 7, 0.34, 0.36, 0.12, "#a08a6d", 1], [-142, 13, 0.62, 0.6, 0.12, "#ffffff", 1.2], [-108, 9, 0.32, 0.4, 0.13, "#7f906f", 1], [-75, 14, 0.62, 0.58, 0.11, "#ffffff", 1.2], [-48, 5, 0.24, 0.26, 0.11, "#b08e6a", 1],
  ];
  const mesh = drum(new THREE.ShaderMaterial({
    uniforms: { uWhere: { value: things.map(([a, w, y, h]) => new THREE.Vector4(a * flip, w, y, h)) }, uTone: { value: things.map(([, , , , soft, c, s]) => { const k = colour(c).multiplyScalar(s); return new THREE.Vector4(k.r, k.g, k.b, soft); }) }, uLevel: { value: level }, uSize: { value: size } },
    vertexShader: "varying vec3 v; void main() { v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: /* glsl */ `varying vec3 v; uniform vec4 uWhere[16], uTone[16]; uniform float uLevel, uSize;
      void main() {
        float a = degrees(atan(v.x, -v.z)), y = v.y / uSize;
        vec3 c = mix(vec3(0.42, 0.36, 0.29), vec3(0.80, 0.755, 0.68), smoothstep(-0.35, 0.5, y));
        c *= 0.86 + 0.14 * cos(radians(a + 38.0));
        for (int i = 0; i < 16; i++) {
          float d = abs(mod(a - uWhere[i].x + 180.0, 360.0) - 180.0) / 57.3, s = uTone[i].w;
          vec2 e = smoothstep(vec2(-s), vec2(s), vec2(uWhere[i].y / 57.3 - d, uWhere[i].w - abs(y - uWhere[i].z)));
          c = mix(c, uTone[i].rgb, e.x * e.y);
        }
        gl_FragColor = vec4(c * uLevel, 1.0);
      }`,
  }), { size, middle, low: -size * 2 });
  mesh.userData.noShadow = true;
  return mesh;
}

const PLACES = {
  studio({ group, options, radius, devices, sphere: { center } }) {
    const dir = side(options.light), k = options.strength, { key, dome } = balance(dir, 1.0 * k, 0.68);
    group.add(drum(surface(options.color, { center, radius, lit: 1, level: 1.06 * k, halo: { size: 2.7, edge: 0.3 }, grain: "paper" }), { size: radius * 11, middle: center }));
    group.add(glossy(tabletop(surface(options.floor, { center, radius, roughness: 0.5, grain: "stone", pool: { radius: radius * 5.5, edge: 0.34 }, mirror: true, reflect: 0.25 }), { back: radius * 3.6, middle: center })));
    return {
      backdrop: options.color,
      key: { dir, color: "#fffaf4", strength: key, soft: 0.2 },
      dome: { top: "#ffffff", side: "#e3e6ec", strength: dome },
      mirror: { strength: 0.8, blur: 0.07 }, glow: 0.6,
      fill: front(options.light, 1.1 * k),
      room: { top: times(options.color, 0.8), side: times(options.color, 0.7), floor: times(options.floor, 0.8) },
      lamps: softboxes(options.light),
    };
  },

  white({ group, options, radius, devices, sphere: { center } }) {
    const dir = side(options.light), k = options.strength, { key, dome } = balance(dir, k, 0.46);
    group.add(bowl(surface(options.color, { center, radius, roughness: 0.8, lit: [0, 1, radius * 2.6, radius * 6], level: k, halo: { size: 5, edge: 0.97 }, reflect: 0.1 }), { size: radius * 13, middle: center }));
    return {
      backdrop: options.color,
      key: { dir, color: "#ffffff", strength: key, soft: 0.34 },
      dome: { top: "#ffffff", side: "#ffffff", strength: dome },
      glow: 0.35, bounce: 0.7, vignette: 0.2,
      fill: front(options.light, 1.0 * k),
      room: { top: "#e8e8ea", side: "#bdbec2", floor: "#e4e4e6", contrast: 0.3, front: 0.13 },
      lamps: softboxes(options.light),
    };
  },

  colour({ group, options, radius, devices, sphere: { center } }) {
    const dir = side(options.light), k = options.strength, { key, dome } = balance(dir, k, 0.62), paper = options.color;
    group.add(bowl(surface(paper, { center, radius, roughness: 0.92, grain: "paper", lit: [0, 1, radius * 2.6, radius * 6], level: k, halo: { size: 3.6, edge: 0.7 }, reflect: 0.08, shine: 0.12 }), { size: radius * 13, middle: center }));
    return {
      backdrop: paper,
      key: { dir, color: "#fffdf9", strength: key, soft: 0.26 },
      dome: { top: "#ffffff", side: mix("#ffffff", paper, 0.5), strength: dome },
      glow: 0.35, bounce: 0.6, vignette: 0.6,
      fill: front(options.light, 1.15 * k),
      room: { top: tinted(paper, 0.8, 0.5), side: tinted(paper, 0.75, 0.6), floor: tinted(paper, 0.95, 0.6), front: 0.14 },
      lamps: softboxes(options.light, 0.9, { patch: 1 }),
    };
  },

  night({ group, options, radius, sphere: { center } }) {
    const k = options.strength, tone = options.color;
    group.add(drum(surface(tone, { center, radius, lit: 1, level: 1.15 * k, halo: { size: 1.9, edge: 0.07 } }), { size: radius * 12, middle: center }));
    group.add(glossy(tabletop(surface(times(tone, 0.35), { center, radius, roughness: 0.36, pool: { radius: radius * 6, edge: 0.2 }, mirror: true, reflect: 0 }), { back: radius * 11.5, middle: center })));
    const left = options.light !== "right", rim = options.rim;
    return {
      backdrop: "#020203",
      key: { dir: [left ? -0.7 : 0.7, 1, -0.75], color: rim, strength: 0.5 * k, soft: 0.3 },
      dome: { top: "#aab4cc", side: "#5c6680", strength: 0.05 * k },
      mirror: { strength: options.gloss, blur: 0.018 }, glow: 1.5, bounce: 0.1,
      rims: [{ dir: [left ? -1 : 1, 0.35, -0.9], color: rim, strength: 0.9 * k }],
      room: { top: "#08090c", side: "#0b0c10", floor: "#050608" },
      lamps: [
        { dir: [-1, 0.3, -0.3], w: 9, h: 110, strength: (left ? 16 : 7) * k, color: rim, soft: 0.35 },
        { dir: [1, 0.3, -0.3], w: 9, h: 110, strength: (left ? 7 : 16) * k, color: rim, soft: 0.35 },
        { dir: [0, 1, -0.55], w: 150, h: 9, strength: 10 * k, color: rim, soft: 0.35, high: true },
        { dir: [-1, -0.3, -0.7], w: 40, h: 60, strength: (left ? 3.4 : 1.5) * k, color: rim, soft: 0.5 },
        { dir: [1, -0.3, -0.7], w: 40, h: 60, strength: (left ? 1.5 : 3.4) * k, color: rim, soft: 0.5 },
      ],
    };
  },

  window({ group, options, radius, devices, sphere: { center } }) {
    const k = options.strength, left = options.light !== "right", dir = [left ? -1 : 1, 0.78, 0.8], { key, dome } = balance(dir, 1.18 * k, 0.8), back = radius * 2.9, flat = lying(devices, radius);
    const wall = { center, radius, roughness: 0.95, grain: "plaster", shaded: true, pool: { radius: radius * 9, edge: 0.4 }, lit: [0.12, 0.12, 1, 2], level: 0.55 * k };
    group.add(walls(surface(options.color, wall), { back, middle: center }));
    group.add(glossy(tabletop(surface(options.floor, { center, radius, roughness: 0.55, grain: "stone", shaded: true, pool: { radius: radius * 8, edge: 0.4 }, mirror: true, reflect: 0.2 }), { back: back - 0.05, middle: center })));
    // The window hangs between the sun and the room, square to the light, big enough to reach the wall. Its bars are so close that a few of them lie
    // next to the devices on the desk; things that lie flat are seen from above and show little desk, so there the panes are smaller.
    const { group: pane, toWall, toFloor } = board({ center, radius, dir, far: 6, back, mirrored: !left });
    if (options.shadow === "leaves") pane.add(plant(toWall, toFloor));
    else {
      const out = 24, w = left ? 1 : -1, block = (x, y, wide, high) => { const m = shade(new THREE.PlaneGeometry(wide, high)); m.position.set(w * x, y, 0); pane.add(m); };
      const [x0, x1, y0, y1] = [-3.1, 6.4, -2.7, 4.6], row = (from, to, step, each) => { for (let v = from; v < to; v += step) each(v); };
      block(0, y1 + out / 2, out * 2, out); block(0, y0 - out / 2, out * 2, out); block(x0 - out / 2, 0, out, out * 2); block(x1 + out / 2, 0, out, out * 2);
      if (options.shadow === "blinds") { const step = flat ? 0.27 : 0.42; row(y0 + 0.2, y1, step, (y) => block(1.65, y, 10, step * 0.48)); row(-1.7, x1, 3.2, (x) => block(x, 1, 0.06, 8)); }
      else if (flat) { row(-2.93, x1, 1.05, (x) => block(x, 1, 0.13, 8)); row(-2.35, y1, 0.66, (y) => block(1.65, y, 10, 0.085)); }
      else { row(-1.2, x1, 1.9, (x) => block(x, 1, 0.2, 8)); row(-1, y1, 1.72, (y) => block(1.65, y, 10, 0.17)); }
    }
    group.add(pane);
    return {
      backdrop: times(options.color, 0.4),
      key: { dir, color: options.sun, strength: key, soft: flat ? 0.008 : 0.014 },
      dome: { top: "#e6e8f4", side: "#f6e6d6", strength: dome },
      spread: radius * 8.5, sharp: 2, mirror: { strength: 0.6, blur: 0.09 }, glow: 0.5, bounce: 0.5,
      fill: front(options.light, 0.8 * k),
      room: { top: tinted(options.color, 0.55, 0.8), side: tinted(options.color, 0.6, 0.8), floor: tinted(options.floor, 0.7, 0.8), contrast: 0.6, front: 0.16 },
      lamps: softboxes(options.light, 0.9, { near: options.sun }),
    };
  },

  desk({ group, options, radius, devices, sphere: { center } }) {
    const k = options.strength, left = options.light !== "right", dir = options.light === "front" || options.light === "top" ? side(options.light) : [left ? -1 : 1, 0.95, -0.05], { key, dome } = balance(dir, 0.95 * k, 0.6);
    const woods = { oak: ["#dbb183", "#9a6a3e"], walnut: ["#6f4830", "#2f1c12"], ash: ["#dcc6a6", "#b0906a"] }, [light, dark] = woods[options.wood] ?? woods.oak;
    group.add(interior({ size: radius * 14, middle: center, level: options.room * k, flip: left ? 1 : -1 }));
    group.add(glossy(tabletop(surface(light, { second: dark, center, radius, roughness: 0.46, grain: "wood", pool: { radius: radius * 7, edge: 0.55 }, mirror: true, reflect: 0.3 }), { back: radius * 2.7, middle: center, round: 0.5 })));
    return {
      backdrop: "#b9b2a8",
      key: { dir, color: "#fff3e2", strength: key, soft: 0.24 },
      dome: { top: "#ffffff", side: "#eef0f4", strength: dome },
      mirror: { strength: 0.75, blur: 0.055 }, glow: 0.5, bounce: 0.5, vignette: 0.6,
      fill: front(options.light, 0.9 * k),
      room: { top: "#a9a7a3", side: "#98938b", floor: tinted(light, 0.7, 0.8) },
      lamps: softboxes(options.light, 1, { near: "#fffaf2" }),
    };
  },

  concrete({ group, options, radius, devices, sphere: { center } }) {
    const k = options.strength, left = options.light !== "right", dir = [left ? -1 : 1, 0.88, 0.85], { key, dome } = balance(dir, 1.05 * k, 0.74), u = Math.max(0.5, radius / 19), back = radius * 3.8;
    const plaster = options.wall === "plaster";
    group.add(walls(surface(options.color, { center, radius, roughness: 0.95, grain: plaster ? "plaster" : "formwork", scale: u, shaded: true, pool: { radius: radius * 9, edge: 0.45 }, lit: 0.08, level: 0.6 * k }), { back, middle: center }));
    group.add(tabletop(surface(options.color, { center, radius, roughness: 0.75, grain: "concrete", shaded: true, pool: { radius: radius * 8, edge: 0.5 }, reflect: 0.15 }), { back: radius * 2.4, thick: radius * 0.8, round: 0.35, middle: center }));
    // The edge of a building keeps the sun off a corner of the wall, along a line between two points.
    const { group: edge, toWall } = board({ center, radius, dir, far: 9, back, mirrored: !left }), from = toWall(-1.5, 2.7), along = toWall(3.1, 0.1).sub(from).normalize(), up = new THREE.Vector2(-along.y, along.x);
    if (up.y < 0) up.negate();
    const roof = shade(new THREE.PlaneGeometry(80, 40)), at = from.addScaledVector(up, 20);
    roof.position.set(at.x, at.y, 0); roof.rotation.z = Math.atan2(along.y, along.x);
    edge.add(roof); group.add(edge);
    return {
      backdrop: times(options.color, 0.4),
      key: { dir, color: "#fff5e8", strength: key, soft: 0.012 },
      dome: { top: "#e9eefa", side: "#e6e6ea", strength: dome },
      spread: radius * 8.5, sharp: 2, glow: 0.45, bounce: 0.5,
      fill: front(options.light, 0.5 * k),
      room: { top: times(options.color, 0.6), side: times(options.color, 0.55), floor: times(options.color, 0.8), contrast: 0.6 },
      lamps: softboxes(options.light),
    };
  },

  podium({ group, options, radius, devices, sphere: { center } }) {
    const dir = side(options.light), k = options.strength, { key, dome } = balance(dir, k, 0.6), tone = options.color;
    const top = footprint(devices, center) + radius * 0.24, step = radius * 0.3, steps = Math.max(1, Math.min(3, Math.round(options.steps))), wide = top + (steps - 1) * radius * 0.55, low = -step * steps;
    const look = { center, radius, roughness: 0.8, grain: "paper", reflect: 0.12, shine: 0.2 };
    for (let i = 0; i < steps; i++) {
      const r = top + i * radius * 0.55, y = -i * step, b = Math.min(0.35, step * 0.12), points = [[r, y - step - 0.1], [r, y - b - 0.02]];
      for (let j = 0; j <= 8; j++) { const a = (j / 8) * (Math.PI / 2); points.push([r - b + Math.cos(a) * b, y - b + Math.sin(a) * b]); }
      points.push([r - b - 0.02, y], [0.001, y]);
      const disc = lathe(points, surface(tone, look));
      disc.position.set(center.x, 0, center.z); disc.userData.castShadow = true;
      group.add(disc);
    }
    group.add(bowl(surface(tone, { ...look, lit: [0, 1, wide + radius * 1.6, wide + radius * 5], level: k, halo: { size: 3.6, edge: 0.66 } }), { size: wide + radius * 11, floor: low, middle: center }));
    return {
      backdrop: tone,
      key: { dir, color: "#fffcf6", strength: key, soft: 0.2 },
      dome: { top: "#ffffff", side: mix("#ffffff", tone, 0.4), strength: dome },
      spread: wide * 1.5 + radius, around: wide * 1.3 + radius * 0.5, glow: 0.4, bounce: 0.6, vignette: 0.6,
      fill: front(options.light, 1.15 * k),
      room: { top: tinted(tone, 0.8, 0.5), side: tinted(tone, 0.75, 0.6), floor: tinted(tone, 0.95, 0.6), front: 0.14 },
      lamps: softboxes(options.light, 0.95, { patch: 1.1 }),
    };
  },

  gradient({ group, options, radius, devices }) {
    const k = options.strength, dir = side(options.light), list = options.colors.slice(0, 6), first = list[0], last = list.at(-1);
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      depthWrite: false, uniforms: { uColors: { value: Array.from({ length: 6 }, (_, i) => perceptual(list[i % list.length])) }, uCount: { value: list.length }, uTime: { value: 0 } },
      vertexShader: "varying vec2 at; varying vec3 look; void main() { at = position.xy; look = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]); at *= vec2(max(1.0, projectionMatrix[1][1] / projectionMatrix[0][0]), max(1.0, projectionMatrix[0][0] / projectionMatrix[1][1])) / max(1.0, 0.75 * max(projectionMatrix[1][1] / projectionMatrix[0][0], projectionMatrix[0][0] / projectionMatrix[1][1])); gl_Position = vec4(position.xy, 0.99999, 1.0); }",
      fragmentShader: /* glsl */ `varying vec2 at; varying vec3 look; uniform vec3 uColors[6]; uniform int uCount; uniform float uTime; ${FROM_PERCEPTUAL}
        void main() {
          // Part of the picture, part of the room: it drifts a little when the camera turns.
          vec2 p = at + vec2(atan(look.x, -look.z) * 0.45, look.y * 0.5); float t = uTime * 0.22;
          p += 0.22 * vec2(sin(p.y * 1.7 + t * 1.1 + 0.4), cos(p.x * 1.5 - t * 0.9)); p += 0.10 * vec2(sin(p.y * 3.1 - t * 1.3), cos(p.x * 2.7 + t));
          vec3 sum = vec3(0.0); float all = 0.0;
          for (int i = 0; i < uCount; i++) {
            float a = float(i) * 6.28318 / float(uCount) + 2.4, w = float(i) * 1.7;
            vec2 c = vec2(cos(a), sin(a)) * (i == 0 ? 0.55 : 0.95) + 0.22 * vec2(sin(t * 0.8 + w), cos(t * 0.7 + w * 1.3)), d = p - c;
            float near = exp(-dot(d, d) * 1.7) + 1e-4; sum += uColors[i] * near; all += near;
          }
          gl_FragColor = vec4(fromPerceptual(sum / all), 1.0);
        }`,
    }));
    sky.renderOrder = -10;
    group.add(sky);
    return {
      backdrop: first, update(time) { sky.material.uniforms.uTime.value = time; },
      key: { dir, color: mix("#ffffff", first, 0.12), strength: 1.8 * k, soft: 0.35 },
      dome: { top: "#ffffff", side: mix("#ffffff", last, 0.35), strength: 0.5 * k },
      glow: 0.4, bounce: 0.8, vignette: 0.3,
      fill: front(options.light, 0.8 * k),
      room: { top: tinted(first, 0.7, 0.6), side: tinted(list[Math.min(1, list.length - 1)], 0.6, 0.6), floor: tinted(last, 0.7, 0.6), front: 0.16 },
      lamps: softboxes(options.light, 0.9, { patch: 1.2 }),
    };
  },

  dusk({ group, options, radius, sphere: { center } }) {
    const k = options.strength, { warm, cool, color } = options, left = options.light !== "right", w = left ? -1 : 1;
    const glows = [{ dir: [w * 2, 0.35, -0.3], size: 1.35, color: warm, strength: 0.85 * k }, { dir: [-w * 2, 0.6, -0.3], size: 1.45, color: cool, strength: 0.7 * k }];
    // Floor and wall carry the same clouds of light, so the line between them drowns in the haze.
    const air = { center, radius, level: k, halo: { size: 2.4, edge: 0.25 }, glows };
    group.add(drum(surface(color, { ...air, lit: 1 }), { size: radius * 12, middle: center }));
    group.add(glossy(tabletop(surface(color, { ...air, roughness: 0.42, grain: "stone", pool: { radius: radius * 4, edge: 0.3 }, lit: [0, 1, radius, radius * 6], mirror: true, reflect: 0.15 }), { back: radius * 11.5, middle: center })));
    return {
      backdrop: color,
      key: { dir: [w, 0.72, -0.12], color: warm, strength: 9 * k, soft: 0.16 },
      second: { dir: [-w, 0.8, -0.05], color: cool, strength: 8 * k, soft: 0.2 },
      dome: { top: "#8d93b8", side: "#5b5f86", strength: 0.16 * k },
      mirror: { strength: 0.9, blur: 0.05 }, glow: 0.8, bounce: 0.2,
      rims: [{ dir: [w, 0.3, -0.8], color: warm, strength: 1.2 * k }, { dir: [-w, 0.3, -0.8], color: cool, strength: 1.2 * k }],
      room: { top: times(color, 1.2), side: times(color, 1.4), floor: times(color, 1.6), contrast: 0 },
      lamps: [
        { dir: [w, 0.3, -0.15], w: 36, h: 100, strength: 6 * k, color: warm, soft: 0.35 }, { dir: [-w, 0.3, -0.15], w: 36, h: 100, strength: 5 * k, color: cool, soft: 0.35 },
        { dir: [w * 0.6, 1, -0.5], w: 60, h: 14, strength: 4 * k, color: warm, soft: 0.4, high: true }, { dir: [-w * 0.6, 1, -0.5], w: 60, h: 14, strength: 4 * k, color: cool, soft: 0.4, high: true },
        { dir: [w, -0.35, -0.7], w: 60, h: 60, strength: 1.6 * k, color: warm, soft: 0.5 }, { dir: [-w, -0.35, -0.7], w: 60, h: 60, strength: 1.6 * k, color: cool, soft: 0.5 },
      ],
    };
  },
};

/** Screens that lie flat look at the ceiling: there it gets darker, or it would lie on the picture like a veil. */
export const BUILD = Object.fromEntries(Object.entries(PLACES).map(([name, build]) => [name, (place) => {
  const set = build(place);
  if (!lying(place.devices, place.radius)) return set;
  return { ...set, room: { ...set.room, top: times(set.room.top, 0.4), side: times(set.room.side, 0.55) }, lamps: set.lamps.map((l) => (l.high ? { ...l, strength: l.strength * 0.08 } : l)) };
}]));
