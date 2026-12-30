/**
 * Phones and tablets. Everything is built around the middle of the body (x right, y up, z towards the viewer) and then set on the floor.
 * What is behind sits in `back`, a group turned by 180°: there x runs to the right as seen from behind and z points away from the body.
 */
import * as THREE from "../vendor/three.module.js";
import { arc, at, line, loft, merge, outline, plate, slab, slabProfile, turned } from "../geometry.js";
import { clay, drawn, glass, metal, plastic, screen } from "../materials.js";

const RAD = Math.PI / 180, STEPS = 28, INK = "#030304";
const tint = (from, to, t) => `#${new THREE.Color(from).lerp(new THREE.Color(to), t).getHexString()}`;
const shift = (profile, o, z = 0) => profile.map(([a, b, na, nb]) => [a + o, b + z, na, nb]);
const circle = (r, steps = 14) => outline(r * 2, r * 2, r, { steps });

/* ---------- shapes only handhelds need ---------- */

/** The area inside `points` moved by `o` (minus = inwards), with uv across the whole body. `around` [w, h]. */
function face(points, o, [w, h]) {
  const position = [0, 0, 0], normal = [0, 0, 1], uv = [0.5, 0.5], index = [], n = points.length;
  for (const [x, y, nx, ny] of points) {
    const a = x + nx * o, b = y + ny * o;
    position.push(a, b, 0); normal.push(0, 0, 1); uv.push(a / w + 0.5, b / h + 0.5);
  }
  for (let i = 0; i < n; i++) index.push(0, 1 + i, 1 + ((i + 1) % n));
  return geometry(position, normal, uv, index);
}
function geometry(position, normal, uv, index) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  if (normal) g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  if (!normal) g.computeVertexNormals();
  return g;
}
/** Like face(), with round holes [x, y, r]. */
function sheet(points, o, holes = []) {
  const shape = new THREE.Shape(points.map(([x, y, nx, ny]) => new THREE.Vector2(x + nx * o, y + ny * o)));
  shape.holes = holes.map(([x, y, r]) => new THREE.Path(Array.from({ length: 72 }, (_, i) => new THREE.Vector2(x + r * Math.cos((-i / 72) * 2 * Math.PI), y + r * Math.sin((-i / 72) * 2 * Math.PI)))));
  return new THREE.ShapeGeometry(shape);
}
/** loft() with holes in its top. uv run across [w, h], so a map lies flat over the whole part. */
function solid(points, profile, holes, [w, h]) {
  const [o, z] = profile.at(-1);
  const made = merge([{ geometry: loft(points, profile, { capBack: false, capFront: false }), matrix: at() }, { geometry: sheet(points, o, holes), matrix: at(0, 0, z) }]);
  const p = made.attributes.position, uv = made.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
  return made;
}
/** A domed lens. */
const dome = (r, high, steps = 48) => loft(Array.from({ length: steps }, (_, i) => [0, 0, Math.cos((i / steps) * 2 * Math.PI), Math.sin((i / steps) * 2 * Math.PI)]), arc(0, 0, r, 0, 90, 12, high), { capBack: false, capFront: false });

const SIDES = { right: [1, 0], top: [0, 1], left: [-1, 0], bottom: [0, -1] };
/** The side walls of the body as a surface to put things on: `along` the edge, `z` across it, `up` above it. */
class Wall {
  constructor(profile, w, h) { this.profile = profile; this.w = w; this.h = h; }
  edge(z) {
    const p = this.profile;
    let i = 0;
    while (i < p.length - 2 && p[i + 1][1] < z) i++;
    const a = p[i], b = p[i + 1], t = b[1] - a[1] > 1e-6 ? Math.min(1, Math.max(0, (z - a[1]) / (b[1] - a[1]))) : 0;
    const no = a[2] + (b[2] - a[2]) * t, nz = a[3] + (b[3] - a[3]) * t, l = Math.hypot(no, nz) || 1;
    return [a[0] + (b[0] - a[0]) * t, no / l, nz / l];
  }
  /** The part of the front or back rounding between two insets, lifted by `up`: thin seams that follow a rounded edge. */
  ring(front, from, to, up = 0.003) {
    const out = [];
    for (let i = 0; i <= 4; i++) {
      const o = -(from + ((to - from) * i) / 4), [z, no, nz] = this.top(front, -o);
      out.push([o + no * up, z + nz * up, no, nz]);
    }
    return front ? out : out.reverse();
  }
  /** Height and normal of the front (or back) at an inset from the outer edge. */
  top(front, inset) {
    const p = front ? [...this.profile].reverse() : this.profile;
    if (inset >= -p[0][0]) return [p[0][1], 0, front ? 1 : -1];
    let i = 0;
    while (i < p.length - 2 && -p[i + 1][0] > inset) i++;
    const a = p[i], b = p[i + 1], t = b[0] - a[0] > 1e-6 ? (-inset - a[0]) / (b[0] - a[0]) : 0;
    const no = a[2] + (b[2] - a[2]) * t, nz = a[3] + (b[3] - a[3]) * t, l = Math.hypot(no, nz) || 1;
    return [a[1] + (b[1] - a[1]) * t, no / l, nz / l];
  }
  /** Where a place on a side is: from the top (or, if negative, from the bottom) on the long sides, x on the short ones. */
  along(side, u) { return side === "right" || side === "left" ? (u < 0 ? -this.h / 2 - u : this.h / 2 - u) * (side === "right" ? 1 : -1) : side === "bottom" ? u : -u; }
  /** Bends a loft (outline in along/z, profile in inset/up) onto the wall, so it follows a rounded side. */
  emboss(side, u, points, profile, z0 = 0) {
    const [nx, ny] = SIDES[side], far = nx ? this.w / 2 : this.h / 2, start = this.along(side, u);
    const position = [], normal = [], uv = [], index = [], n = points.length;
    const [lo, lz] = profile.at(-1), rows = [...profile.map((p) => [...p, 1]), ...[1, 0.8, 0.6, 0.4, 0.2, 0].map((k) => [lo, lz, 0, 1, k])];
    for (const [o, up, no, nup, k] of rows) for (const [x, y, px, py] of points) {
      const a = (x + px * o) * k + start, z = (y + py * o) * k + z0, [e, en, ez] = this.edge(z), out = far + e + en * up;
      position.push(nx * out - ny * a, ny * out + nx * a, z + ez * up);
      const ta = px * no, tz = py * no; // along the wall, across it, away from it
      const flat = en * nup - ez * tz;
      normal.push(nx * flat - ny * ta, ny * flat + nx * ta, ez * nup + en * tz);
      uv.push(a, z);
    }
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n; i++) {
      const a = j * n + i, b = j * n + ((i + 1) % n);
      index.push(a, b, b + n, a, b + n, a + n);
    }
    return geometry(position, normal, uv, index);
  }
  /** A thin band over the whole height of a side: the plastic gaps in a metal frame. */
  band(side, u, wide, up = 0.004) {
    const [nx, ny] = SIDES[side], far = nx ? this.w / 2 : this.h / 2, start = this.along(side, u);
    const position = [], normal = [], uv = [], index = [];
    this.profile.forEach(([o, z, no, nz], j) => {
      for (const a of [start - wide / 2, start + wide / 2]) {
        const out = far + o + no * up;
        position.push(nx * out - ny * a, ny * out + nx * a, z + nz * up); normal.push(nx * no, ny * no, nz); uv.push(a, z);
      }
      if (j) { const k = j * 2; index.push(k - 2, k - 1, k + 1, k - 2, k + 1, k); }
    });
    return geometry(position, normal, uv, index);
  }
  /** A raised strip that runs across the back from one long side to the other. `rows` = [[y, height, share kept at the sides], …], y downwards. */
  belt(rows) {
    const w = this.w / 2, deep = -this.profile[0][1], flat = w + this.profile[0][0], half = this.profile.filter(([, z]) => z < -0.001);
    const last = half.at(-1)[1];
    for (let i = 1; i <= 6; i++) { const z = last * (1 - i / 6), [o, no, nz] = this.edge(z); half.push([o, z, no, nz]); }
    const line = [...half.map(([o, z, no, nz]) => [w + o, z, no, nz])].reverse();
    for (let i = 1; i < 40; i++) line.push([flat - (i / 40) * flat * 2, -deep, 0, -1]);
    line.push(...half.map(([o, z, no, nz]) => [-w - o, z, -no, nz]));
    let run = 0;
    const way = line.map(([x, z], i) => (run += i ? Math.hypot(x - line[i - 1][0], z - line[i - 1][1]) : 0));
    const soft = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
    const position = [], uv = [], index = [], n = line.length;
    for (const [y, high, keep = 1] of rows) line.forEach(([x, z, nx, nz], i) => {
      const near = Math.min(way[i], run - way[i]), up = high * (keep + (1 - keep) * soft((near - deep * 0.7) / (deep * 1.8)));
      position.push(x + nx * up, y, z + nz * up); uv.push(way[i], y);
    });
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + 1; index.push(a, b + n, b, a, a + n, b + n); }
    return geometry(position, null, uv, index);
  }
}

/* ---------- materials only handhelds need ---------- */

/** Clear glass over something: adds nothing but its reflections. */
const cover = (tone = "#ffffff", strength = 1, roughness = 0.03) =>
  new THREE.MeshPhysicalMaterial({ color: 0x000000, metalness: 0, roughness, ior: 1.5, specularColor: new THREE.Color(tone), specularIntensity: strength, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
/** Coated optics: black that turns blue, violet or green where a lamp is reflected. */
const coated = (thick) => new THREE.MeshPhysicalMaterial({ color: 0x020203, metalness: 0, roughness: 0.05, ior: 1.7, iridescence: 1, iridescenceIOR: 1.9, iridescenceThicknessMinimum: thick, iridescenceThicknessMaximum: thick });

/** Black glass that stays black: a lab mirror would show the grey of the room in it. */
const ink = (uniforms, size, extra) => glass(INK, uniforms, size, { specularIntensity: 0.6, ...extra });
const pit = () => new THREE.MeshPhysicalMaterial({ color: 0x010101, metalness: 0, roughness: 0.9, specularIntensity: 0.12 });

/* ---------- parts ---------- */

const mesh = (into, shape, material, [x, y, z] = [0, 0, 0], flat = false) => {
  const m = new THREE.Mesh(shape, material);
  m.position.set(x, y, z);
  if (flat) m.userData.noShadow = true;
  into.add(m);
  return m;
};

/** A camera lens standing on z = 0 and reaching into the body through a hole of radius r - 0.05. */
function lens(into, x, y, z, { r, up = 0.14, deep = 0.3, lip = 0.075, coat = 0 }, ring) {
  const g = new THREE.Group(), glassy = r - lip - 0.045;
  g.position.set(x, y, z);
  into.add(g);
  const black = plastic("#050506", 0.4, { specularIntensity: 0.7 }), dark = pit();
  mesh(g, turned([[r + 0.014, 0.004], [r - 0.01, 0.004]], 72), dark, undefined, true);
  mesh(g, loft(circle(r, 24), [...slabProfile(up + 0.05, 0.035, 0), ...line(-0.035, up + 0.05, -lip, up + 0.05), ...line(-lip, up + 0.05, -lip - 0.045, up + 0.005)], { capBack: false, capFront: false }), ring, [0, 0, -0.05]);
  // What lies under the cover glass: a printed ring, a stepped funnel, a domed front lens.
  const a = glassy * 0.7, b = glassy * 0.62, c = glassy * 0.54, e = glassy * 0.46, top = up - 0.075;
  mesh(g, turned([[glassy + 0.03, top], [a, top]], 72), ink(null, null, { roughness: 0.25 }));
  mesh(g, turned([[a, top], [a - 0.012, top - 0.02], [b, top - 0.05], [b, top - 0.05 - deep * 0.25], [c, top - 0.05 - deep * 0.25], [c - 0.01, top - 0.05 - deep * 0.55], [e, top - 0.05 - deep * 0.55], [e, -deep], [0, -deep]], 72), black);
  mesh(g, turned([[a + 0.012, top + 0.004], [a - 0.004, top + 0.004]], 72), plastic("#2a2a2d", 0.3), undefined, true);
  mesh(g, dome(e, e * 0.34), coated([330, 420, 260][coat % 3]), [0, 0, -deep * 0.72]);
  mesh(g, dome(b, 0.035), cover(["#7f8cff", "#b083ff", "#6fd0b0"][coat % 3], 1, 0.06), [0, 0, top - 0.06], true);
  mesh(g, new THREE.CircleGeometry(glassy + 0.02, 72), cover("#ffffff", 1, 0.02), [0, 0, up - 0.022], true);
}

function flash(into, x, y, z, r, ring) {
  const map = drawn(256, 256, (g, W) => {
    g.fillStyle = "#fbf4e2"; g.fillRect(0, 0, W, W);
    g.strokeStyle = "rgba(120,104,70,.35)"; g.lineWidth = W * 0.018;
    for (let i = 1; i < 6; i++) { g.beginPath(); g.arc(W / 2, W / 2, (i / 12) * W, 0, 7); g.stroke(); }
    const shine = g.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W * 0.26);
    shine.addColorStop(0, "#f2c95c"); shine.addColorStop(0.55, "rgba(247,222,140,.75)"); shine.addColorStop(1, "rgba(255,244,214,0)");
    g.fillStyle = shine; g.fillRect(0, 0, W, W);
  });
  mesh(into, turned([[r, 0], [r, 0.014], [r - 0.03, 0.014], [r - 0.034, 0.004]], 48), ring, [x, y, z]);
  mesh(into, plate((r - 0.03) * 2, (r - 0.03) * 2, r - 0.03), new THREE.MeshPhysicalMaterial({ map, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.04 }), [x, y, z + 0.006], true);
}

/** A foot that folds out of a flat holder on the back, for devices that lean. Built in the room (y = 0 is the floor), not in the device. */
function foot(high, wide, lean, thick, material) {
  const g = new THREE.Group(), away = 25 * RAD, l = lean * RAD, t = 0.16, pad = 0.1;
  const upward = new THREE.Vector3(0, Math.cos(l), -Math.sin(l)), outward = new THREE.Vector3(0, -Math.sin(l), -Math.cos(l));
  const round = Math.min(0.8, wide * 0.2), hinge = upward.clone().multiplyScalar(high).addScaledVector(outward, thick + pad + 0.17);
  const long = (hinge.y - 0.02) / Math.cos(away);
  const leg = mesh(g, slab(wide, long, t, [0.05, 0.05, round, round], 0.05, 0.05, { steps: 14 }), material, [0, hinge.y - (long / 2) * Math.cos(away), hinge.z - (long / 2) * Math.sin(away) - t / 2]);
  leg.rotation.x = away;
  const plateLong = Math.min(high * 0.7, wide * 1.1), holder = new THREE.Mesh(slab(wide, plateLong, pad, [0.05, 0.05, round, round], 0.04, 0, { steps: 14 }), material);
  holder.matrixAutoUpdate = false;
  holder.matrix.makeBasis(new THREE.Vector3(-1, 0, 0), upward, outward).setPosition(upward.clone().multiplyScalar(high - plateLong / 2).addScaledVector(outward, thick));
  g.add(holder);
  const barrel = mesh(g, slab(0.34, wide - 0.1, 0.34, 0.17, 0.17, 0.17), material, [0, hinge.y, hinge.z - 0.17]);
  barrel.rotation.z = Math.PI / 2;
  return g;
}

/* ---------- the device ---------- */

/**
 * spec: w, d (body), r (corner), edge { front, back } (rounding of the sides, [across, deep]), flow (corner curve),
 *       bezel (body edge to picture; or [top, side, bottom]), rim (visible metal around the glass), glassEdge,
 *       cut { pill: [w, h] | hole: r, y } camera in the screen, chin { home, ear } older fronts,
 *       buttons [[side, from top (or x), length]], across (their width), mid (z of everything on the sides, for tapered bodies), lines (plastic gaps in the frame, from top and bottom), port { w, h, holes, from },
 *       panel (inset of the glass or metal plate on the back), gloss (varnished back), islands [{ x, y, w, h, r, high, edge, tone }], lenses [{ x, y, r, … , on }],
 *       flashes [[x, y, r]], dots [[x, y, r]], visor { y, h, high }. On the back, x and y count from its top left corner as seen from behind.
 */
export function handheld(spec, finish, shared, { aspect, plan, model }) {
  // A colour of one's own replaces every coloured part, not only the frame.
  if (plan?.color && !finish.clay) finish = { ...finish, back: finish.back && tint(plan.color, "#ffffff", 0.06), upper: finish.upper && tint(plan.color, "#000000", 0.4), visor: undefined, ring: undefined, line: undefined, homeRing: undefined };
  const { w, d, r } = spec, bare = Boolean(finish.clay);
  const [bt, bs, bb] = Array.isArray(spec.bezel) ? spec.bezel : [spec.bezel, spec.bezel, spec.bezel];
  const sw = w - bs * 2, sh = sw / aspect, h = sh + bt + bb;
  const points = outline(w, h, r, { flow: spec.flow ?? 2.4, steps: STEPS });
  const profile = shift(slabProfile(d, spec.edge.front, spec.edge.back, 12), 0, -d / 2);
  const wall = new Wall(profile, w, h), body = new THREE.Group(), contacts = [];

  // Shadows of thin things leak light where they touch the floor. An unseen core, a hair smaller than the body, closes that line.
  const core = mesh(body, loft(points, shift(profile, -0.05)), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, shadowSide: THREE.FrontSide }));
  core.scale.z = 1 - 0.1 / d;
  core.userData.castShadow = true;

  const frame = bare ? clay(finish.body) : metal(finish.body, finish.rough ?? 0.36, finish.extra);
  const even = Array.isArray(spec.bezel) === false;
  const display = new THREE.Mesh(even && spec.screenRound === undefined ? face(points, -bs, [sw, sh]) : plate(sw, sh, spec.screenRound ?? 0, { steps: 16 }), screen(shared.glass, [w, h], { matte: spec.matteScreen }));
  display.userData.noShadow = true;

  if (bare) {
    // One solid piece: a soft lip around a shallow tray, the picture lies in the tray.
    const lip = Math.min(bt, bs, bb) - 0.09, tray = 0.035;
    const shape = [...profile, ...line(profile.at(-1)[0], d / 2, -lip + 0.03, d / 2), ...arc(-lip + 0.03, d / 2 - 0.03, 0.03, 90, 180, 5), ...line(-lip, d / 2 - 0.03, -lip - 0.004, d / 2 - tray)];
    mesh(body, loft(points, shape), frame);
    display.position.set(0, (bb - bt) / 2, d / 2 - tray + 0.006);
    body.add(display);
  } else {
    details();
  }

  function details() {
    const rim = spec.rim ?? 0.075, front = d / 2;
    const backs = (x, y) => [x < 0 ? w / 2 + x : x - w / 2, h / 2 - y];
    const lenses = (spec.lenses ?? []).map((l) => { const [x, y] = backs(l.x, l.y); return { deep: Math.min(0.3, d * 0.5), up: 0.14, ...l, x, y }; });
    const holes = (on) => lenses.filter((l) => l.on === on || on === "back").map((l) => [l.x, l.y, l.r - 0.05]);
    const dark = pit(), seam = plastic("#0a0a0b", 0.8);
    const lineTone = plastic(finish.line ?? tint(finish.body, new THREE.Color(finish.body).getHSL({}).l > 0.35 ? "#ffffff" : "#8a8a8a", 0.22), 0.5);
    const ring = metal(finish.ring ?? finish.body, finish.ringRough ?? 0.22);

    // Body, front glass, picture.
    mesh(body, loft(points, profile, { capBack: false }), frame);
    const plain = finish.front ?? INK, pale = new THREE.Color(plain).getHSL({}).l > 0.15, top = 0.016;
    mesh(body, loft(points, wall.ring(true, rim - 0.014, rim + 0.03), { capBack: false, capFront: false }), pale ? plastic(tint(plain, "#000000", 0.55), 0.8) : seam, undefined, true);
    const ga = spec.glassEdge ?? 0.045, gz = Math.max(0.03, front - wall.top(true, rim)[0] + top - 0.004);
    mesh(body, loft(points, shift(slabProfile(gz + 0.02, [ga, gz], 0, 8), -rim), { capBack: false }), (finish.front ? glass(plain, shared.glass, [w, h]) : ink(shared.glass, [w, h])), [0, 0, front + top - gz - 0.02]);
    const lying = [0, (bb - bt) / 2, front + top + 0.008];
    if (pale) mesh(body, plate(sw + 0.07, sh + 0.07, 0.03), ink(shared.glass, [w, h]), [0, lying[1], front + top + 0.004], true);
    display.position.set(...lying);
    body.add(display);
    const screenTop = lying[1] + sh / 2, level = front + top + 0.012;
    if (spec.cut) {
      const eye = (x, y, size) => {
        mesh(body, plate(size * 2, size * 2, size), glass("#07090f", null, null, { roughness: 0.12 }), [x, y, level + 0.004], true);
        mesh(body, plate(size * 0.9, size * 0.9, size * 0.45), coated(300), [x, y, level + 0.008], true);
      };
      if (spec.cut.pill) {
        const [pw, ph] = spec.cut.pill, y = screenTop - spec.cut.y;
        mesh(body, plate(pw, ph, ph / 2, { steps: 24 }), ink(shared.glass, [w, h]), [0, y, level], true);
        eye(pw / 2 - ph / 2, y, ph * 0.22);
      }
      if (spec.cut.hole) {
        const y = screenTop - spec.cut.y;
        mesh(body, plate(spec.cut.hole * 2, spec.cut.hole * 2, spec.cut.hole, { steps: 24 }), ink(shared.glass, [w, h]), [0, y, level], true);
        eye(0, y, spec.cut.hole * 0.5);
      }
    }
    const g = front + top;
    if (spec.ear) {
      // The slit for the ear, and on older fronts the parts around it.
      const [ew, eh, ey] = spec.ear;
      mesh(body, plate(ew, eh, eh / 2), finish.ear ? plastic(finish.ear, 0.85) : dark, [0, h / 2 - ey, g + 0.004], true);
    }
    if (spec.eye) {
      const [ex, ey, er] = spec.eye;
      mesh(body, plate(er * 2, er * 2, er), glass("#05060a", null, null, { roughness: 0.1 }), [ex, h / 2 - ey, g + 0.004], true);
      mesh(body, plate(er * 0.9, er * 0.9, er * 0.45), coated(300), [ex, h / 2 - ey, g + 0.008], true);
    }
    if (spec.home) {
      const hr = spec.home, y = -h / 2 + bb * 0.5;
      mesh(body, turned([[hr, 0], [hr - 0.012, 0.014], [hr - 0.06, 0.014], [hr - 0.075, 0.004]], 96), metal(finish.homeRing ?? finish.body, 0.24), [0, y, g]);
      mesh(body, plate(hr * 2 - 0.13, hr * 2 - 0.13, hr - 0.065, { steps: 24 }), glass(plain, null, null, { roughness: 0.1 }), [0, y, g + 0.005], true);
    }

    // Sides.
    const across = spec.across ?? Math.min(0.34, d * 0.44), level1 = spec.mid ?? 0, press = metal(finish.button ?? finish.body, finish.rough ?? 0.36, finish.extra), keys = [], gaps = [];
    for (const [side, u, long, z = level1] of spec.buttons ?? []) {
      const shape = outline(long, across, across / 2, { steps: 12 }), up = side === "top" || side === "bottom" ? 0.03 : 0.045;
      keys.push({ geometry: wall.emboss(side, u, shape, shift(slabProfile(up + 0.03, 0.022, 0, 5), 0, -0.03), z), matrix: at() });
      gaps.push({ geometry: wall.emboss(side, u, shape, [[0.022, 0.004, 0, 1]], z), matrix: at() });
    }
    if (keys.length) { mesh(body, merge(keys), press); mesh(body, merge(gaps), dark, undefined, true); }
    const thin = spec.lineWide ?? 0.1;
    if (spec.lines) {
      const list = spec.lines.map(([side, u]) => ({ geometry: wall.band(side, u, thin), matrix: at() }));
      mesh(body, merge(list), lineTone, undefined, true);
    }
    const drill = [], lip = [];
    const hole = (side, u, hw, hh) => {
      const shape = outline(hw, hh, Math.min(hw, hh) / 2, { steps: hw === hh ? 6 : 12 });
      drill.push({ geometry: wall.emboss(side, u, shape, [[0, 0.006, 0, 1]], level1), matrix: at() });
      lip.push({ geometry: wall.emboss(side, u, shape, [[0.018, 0.003, 0, 1]], level1), matrix: at() });
    };
    if (spec.port) {
      const p = spec.port, ph = Math.min(0.3, across), upright = p.side === "right" || p.side === "left", mid = upright ? h / 2 : 0;
      hole(p.side ?? "bottom", mid, p.w ?? 0.88, ph);
      const small = Math.min(0.13, across * 0.42);
      for (const side of p.sides ?? [p.side ?? "bottom"]) for (let i = 0; i < p.holes; i++) for (const s of [-1, 1]) hole(side, s * (p.from + i * (p.step ?? 0.24)) + mid, small, small);
      mesh(body, merge(lip), metal(tint(finish.body, "#ffffff", 0.15), 0.3), undefined, true);
      mesh(body, merge(drill), dark, undefined, true);
      mesh(body, wall.emboss(p.side ?? "bottom", mid, outline((p.w ?? 0.88) - 0.26, ph * 0.26, ph * 0.12, { steps: 6 }), [[0, 0.01, 0, 1]], level1), plastic("#2c2c2e", 0.4), undefined, true);
      if (p.screws) {
        const spots = [-1, 1].map((s) => ({ geometry: wall.emboss("bottom", s * p.screws, circle(0.075, 6), [[0, 0.007, 0, 1]]), matrix: at() }));
        mesh(body, merge([-1, 1].map((s) => ({ geometry: wall.emboss("bottom", s * p.screws, circle(0.1, 6), [[0, 0.003, 0, 1]]), matrix: at() }))), dark, undefined, true);
        mesh(body, merge(spots), metal(finish.body, 0.3), undefined, true);
      }
    }

    // Back.
    const back = new THREE.Group();
    back.rotation.y = Math.PI;
    back.position.z = -d / 2;
    body.add(back);
    const flat = profile[0][0], tone = finish.back ?? finish.body;
    mesh(back, sheet(points, flat, holes("back")), frame);
    let level0 = 0;
    const skin = (color, rough = finish.backRough ?? 0.42, extra) => (finish.backMetal ? metal(color, rough) : plastic(color, rough, { ior: 1.5, ...extra }));
    if (spec.panel) {
      level0 = 0.014;
      const inset = spec.panel, pa = spec.panelEdge ?? 0.045, pz = Math.max(0.028, wall.top(false, inset)[0] + d / 2 + level0 - 0.004);
      mesh(body, loft(points, wall.ring(false, inset - 0.012, inset + 0.03), { capBack: false, capFront: false }), plastic(tint(tone, "#000000", 0.65), 0.8), undefined, true);
      const material = skin(tone, undefined, { coat: spec.gloss ? 1 : 0 });
      if (finish.upper) {
        const split = 1 - (spec.visor.y + spec.visor.h / 2) / h;
        material.color.set("#ffffff");
        material.map = drawn(8, 1024, (g, W, H) => { g.fillStyle = tone; g.fillRect(0, 0, W, H); g.fillStyle = finish.upper; g.fillRect(0, 0, W, H * (1 - split)); });
      }
      mesh(back, solid(points, shift(slabProfile(pz + 0.02, [pa, pz], 0, 8), -inset, level0 - pz - 0.02), holes("back"), [w, h]), material);
    }
    for (const i of spec.islands ?? []) {
      const [x, y] = backs(i.x, i.y), edge = i.edge ?? [0.09, 0.09];
      const inside = lenses.filter((l) => l.on === "island").map((l) => [l.x - x, l.y - y, l.r - 0.05]);
      const shape = outline(i.w, i.h, i.r, { steps: 24, flow: i.flow ?? 2.4 });
      const material = i.glass ? ink(null, null) : finish.island ? skin(finish.island, finish.islandRough) : skin(spec.panel ? tone : tint(tone, "#000000", 0.14), finish.islandRough);
      mesh(back, solid(shape, slabProfile(i.high, edge, 0, 10), inside, [i.w, i.h]), material, [x, y, level0]);
      contacts.push({ x: -x, y, rx: i.w / 2 - edge[0], ry: i.h / 2 - edge[0], up: level0 + i.high });
    }
    let visorTop = 0;
    if (spec.visor) {
      const v = spec.visor, y = h / 2 - v.y, rows = [], e = v.edge ?? 0.12, keep = v.keep ?? 0.35;
      for (let i = 0; i <= 10; i++) { const a = (i / 10) * (Math.PI / 2); rows.push([y + v.h / 2 - e + e * Math.cos(a), (v.high - e * 1.0) * Math.min(1, i / 3) + e * Math.sin(a), keep]); }
      for (let i = 1; i < 6; i++) rows.push([y + (v.h / 2 - e) * (1 - i / 3), v.high, keep]);
      for (let i = 10; i >= 0; i--) { const a = (i / 10) * (Math.PI / 2); rows.push([y - v.h / 2 + e - e * Math.cos(a), (v.high - e * 1.0) * Math.min(1, i / 3) + e * Math.sin(a), keep]); }
      rows.unshift([rows[0][0], -0.05, 1]); rows.push([rows.at(-1)[0], -0.05, 1]);
      const band = metal(finish.visor ?? finish.body, finish.visorRough ?? 0.3);
      const [ww, wh] = v.window, strap = wall.belt(rows), spot = strap.attributes.position;
      // The band is open behind the window, so that the lenses can reach into the body.
      for (let i = 0; i < spot.count; i++) strap.attributes.uv.setXY(i, spot.getX(i) / w + 0.5, spot.getY(i) / v.h + 0.5 - y / v.h);
      band.alphaMap = drawn(1024, 512, (g, W, H) => { g.fillStyle = "#fff"; g.fillRect(0, 0, W, H); g.fillStyle = "#000"; g.beginPath(); g.roundRect(W * (0.5 - (ww - 0.1) / 2 / w), H * (0.5 - (wh - 0.1) / 2 / v.h), (W * (ww - 0.1)) / w, (H * (wh - 0.1)) / v.h, [(H * (wh - 0.1)) / v.h / 2]); g.fill(); }, { srgb: false });
      band.alphaTest = 0.5;
      mesh(body, strap, band);
      visorTop = v.high;
      const inside = lenses.map((l) => [l.x, l.y - y, l.r - 0.05]);
      mesh(back, solid(outline(ww, wh, wh / 2, { steps: 24 }), slabProfile(0.05, 0.03, 0, 8), inside, [ww, wh]), ink(null, null), [0, y, v.high - 0.03]);
      mesh(back, sheet(outline(ww + 0.05, wh + 0.05, wh / 2 + 0.025, { steps: 24 }), 0, inside), dark, [0, y, v.high + 0.004], true);
      contacts.push({ x: 0, y, rx: w / 2 - 0.4, ry: v.h / 2 - e, up: v.high });
    }
    const heights = { back: level0, island: level0 + (spec.islands?.[0]?.high ?? 0), visor: visorTop + 0.02 };
    lenses.forEach((l, i) => {
      lens(back, l.x, l.y, heights[l.on ?? "back"], { coat: i, ...l }, l.dark ? metal("#1b1b1d", 0.3) : ring);
      contacts.push({ x: -l.x, y: l.y, rx: l.r, ry: l.r, up: heights[l.on ?? "back"] + l.up });
    });
    for (const [x, y, size, on = "back"] of spec.flashes ?? []) flash(back, ...backs(x, y), heights[on], size, ring);
    for (const [x, y, size, on = "back"] of spec.dots ?? []) {
      const [a, b] = backs(x, y);
      mesh(back, plate(size * 2, size * 2, size), size > 0.12 ? ink(null, null) : dark, [a, b, heights[on] + 0.004], true);
    }
    for (const y of spec.belts ?? []) {
      const c = y < 0 ? -h / 2 - y : h / 2 - y;
      mesh(body, wall.belt([[c + thin / 2, 0.004], [c - thin / 2, 0.004]]), lineTone, undefined, true);
    }
    for (const [x, y] of spec.pins ?? []) {
      const [a, b] = backs(x, y < 0 ? h + y : y);
      mesh(back, plate(0.36, 0.36, 0.18), dark, [a, b, 0.004], true);
      mesh(back, plate(0.3, 0.3, 0.15), metal(tint(finish.body, "#ffffff", 0.3), 0.3), [a, b, 0.008], true);
    }
  }

  /* ---------- setting it down ---------- */

  const group = new THREE.Group(), lies = plan?.orientation !== undefined && plan.orientation !== model.orientation;
  group.add(body);
  const [mw, mh] = model.size, up = lies ? w : h, wide = lies ? h : w;
  // The stage turns a lying device around the middle of its catalogue size; a body of another height is moved so that it stays in the middle.
  body.position.y = lies || plan?.pose === "flat" ? mh / 2 : h / 2;
  const lean = spec.lean ?? 16, made = { group, display, size: [sw, sh], lean };

  if (plan?.pose === "lean") {
    const l = lean * RAD, lowest = Math.min(...profile.map(([o, z]) => -o * Math.cos(l) + z * Math.sin(l))), raise = -lowest / Math.cos(l);
    lies ? (body.position.x = raise) : (body.position.y += raise);
    const holder = new THREE.Group(), stand = foot((up * (spec.hinge ?? 0.56)) + raise, Math.min(wide * 0.5, spec.footWide ?? 3.4), lean, d / 2 + (spec.panel ? 0.014 : 0), bare ? clay(finish.body) : metal(finish.foot ?? tint(finish.body, "#000000", 0.18), 0.42));
    // The foot is measured in the room, so the way the stage tips and turns the device is taken back.
    const undo = new THREE.Matrix4().makeRotationX(-l);
    if (lies) undo.multiply(new THREE.Matrix4().makeTranslation(0, mw / 2, 0)).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2)).multiply(new THREE.Matrix4().makeTranslation(0, -mh / 2, 0));
    holder.matrixAutoUpdate = false;
    holder.matrix.copy(undo.invert());
    holder.add(stand);
    group.add(holder);
  }
  // Lying on its back it rests on the lower edge and on the camera.
  const rest = profile[0][0];
  let tilt = 0;
  for (const c of contacts) { const low = lies ? c.x - c.rx : c.y - c.ry; tilt = Math.max(tilt, Math.atan2(c.up, low + up / 2 + rest)); }
  made.flatTilt = tilt;
  made.rise = (up / 2 + rest) * Math.sin(tilt) + (d / 2) * Math.cos(tilt) + 0.004;
  const { x: ox, y: oy } = body.position;
  made.points = () => [-1, 1].flatMap((a) => [-1, 1].flatMap((b) => [-1, 1].map((c) => [ox + (a * w) / 2, oy + (b * h) / 2, (c * d) / 2])));
  return made;
}
