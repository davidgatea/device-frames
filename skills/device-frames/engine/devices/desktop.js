/** Desktop computers, monitors and a big screen. `spec.kind` says which function below builds a model. Front faces +z, the feet are on y = 0. */
import * as THREE from "../vendor/three.module.js";
import { arc, at, line, loft, merge, outline, plate, slab, slabProfile, turned } from "../geometry.js";
import { clay, drawn, glass, glow, metal, plastic, rubber, screen } from "../materials.js";

const RAD = Math.PI / 180;
const { max, min, sin, cos, hypot, abs, round, ceil } = Math;

// ---------------------------------------------------------------- shapes

/** Triangles from flat lists. */
function made(position, normal, uv, index) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return geometry;
}
/** An outline() whose four straight sides have n more points, for shapes that bulge. */
const dense = (points, n = 14) => points.flatMap((p, i) => {
  const q = points[(i + 1) % points.length];
  return (i + 1) % (points.length / 4) ? [p] : Array.from({ length: n + 1 }, (_, k) => [p[0] + ((q[0] - p[0]) * k) / (n + 1), p[1] + ((q[1] - p[1]) * k) / (n + 1), p[2], p[3]]);
});
const shifted = (points, dx, dy) => points.map(([x, y, nx, ny]) => [x + dx, y + dy, nx, ny]);
const grown = (points, by) => points.map(([x, y, nx, ny]) => [x + nx * by, y + ny * by, nx, ny]);
const whole = (...parts) => merge(parts.map((p) => (p.geometry ? p : { geometry: p, matrix: at() })));

/** A flat face at height z with holes in it, looking up (side 1) or down (-1). */
function face(points, holes = [], z = 0, side = 1) {
  const two = (list) => list.filter((p, i) => { const q = list[(i + list.length - 1) % list.length]; return hypot(p[0] - q[0], p[1] - q[1]) > 1e-6; }).map(([x, y]) => new THREE.Vector2(x, y));
  const outer = two(points), inner = holes.map(two), all = [outer, ...inner].flat(), index = [];
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(outer, inner)) {
    const area = (all[b].x - all[a].x) * (all[c].y - all[a].y) - (all[c].x - all[a].x) * (all[b].y - all[a].y);
    area * side > 0 ? index.push(a, b, c) : index.push(a, c, b);
  }
  return made(all.flatMap((p) => [p.x, p.y, z]), all.flatMap(() => [0, 0, side]), all.flatMap((p) => [p.x, p.y]), index);
}

/** The inner wall of a hole from z = d down to z = 0 with a rounded edge in front (and behind). */
const holeProfile = (d, front = 0.05, back = 0) => [
  ...(front > 0 ? arc(front, d - front, front, 90, 180, 6) : []),
  [0, d - front, -1, 0], [0, back, -1, 0],
  ...(back > 0 ? arc(back, back, back, 180, 270, 6) : []),
];

/** A slab with holes. holes: [{ points, round, blind }]. A blind hole only opens the front. */
function solid(points, d, front, back, holes = []) {
  const profile = slabProfile(d, front, back, 8), first = profile[0], last = profile[profile.length - 1];
  const parts = [loft(points, profile, { capBack: false, capFront: false })];
  parts.push(face(grown(points, last[0]), holes.map((h) => grown(h.points, h.round ?? 0.05)), d, 1));
  parts.push(face(grown(points, first[0]), holes.filter((h) => !h.blind).map((h) => grown(h.points, h.round ?? 0.05)), 0, -1));
  for (const h of holes) {
    const r = h.round ?? 0.05, wall = h.blind ? holeProfile(h.blind, r, 0).map(([o, z, a, b]) => [o, z + d - h.blind, a, b]) : holeProfile(d, r, r);
    parts.push(loft(h.points, wall, { capBack: false, capFront: false }));
  }
  return whole(...parts);
}

/**
 * A body through stations from back to front: { w, h, r, z, x, y, hard, soft }. z may be a function of (x, y).
 * hard: a sharp edge there. soft: 0 to 0.5, how much of the way to its neighbours is rounded off.
 */
function hull(stations, { capBack = true, capFront = true, steps = 12, flow = 2.4, more = 0 } = {}) {
  const between = (a, b, t) => ({ w: a.w + (b.w - a.w) * t, h: a.h + (b.h - a.h) * t, r: a.r + (b.r - a.r) * t, x: (a.x ?? 0) + ((b.x ?? 0) - (a.x ?? 0)) * t, y: (a.y ?? 0) + ((b.y ?? 0) - (a.y ?? 0)) * t, z: typeof a.z === "number" && typeof b.z === "number" ? a.z + (b.z - a.z) * t : (px, py) => { const f = (s) => (typeof s.z === "number" ? s.z : s.z(px, py)); return f(a) + (f(b) - f(a)) * t; } });
  const list = [];
  stations.forEach((s, i) => {
    if (!s.soft || !i || i === stations.length - 1) { list.push(s); return; }
    const a = between(s, stations[i - 1], s.soft), b = between(s, stations[i + 1], s.soft);
    for (let k = 0; k <= 8; k++) list.push(between(between(a, s, k / 8), between(s, b, k / 8), k / 8));
  });
  const rows = list.map((s) => {
    const put = (x, y) => new THREE.Vector3(x + (s.x ?? 0), y + (s.y ?? 0), typeof s.z === "number" ? s.z : s.z(x + (s.x ?? 0), y + (s.y ?? 0)));
    const plain = outline(s.w, s.h, max(s.r, 0.02), { steps, flow }), points = more ? dense(plain, more) : plain;
    return { hard: s.hard, points, at: points.map(([x, y]) => put(x, y)), along: points.map(([x, y, nx, ny]) => put(x - ny * 0.01, y + nx * 0.01).sub(put(x, y)).normalize()) };
  });
  const position = [], normal = [], uv = [], index = [], n = rows[0].points.length, up = new THREE.Vector3(), v = new THREE.Vector3();
  const push = (j, from, to) => {
    const base = position.length / 3;
    for (let i = 0; i <= n; i++) {
      const k = i % n, p = rows[j].at[k];
      up.copy(rows[to].at[k]).sub(rows[from].at[k]);
      v.crossVectors(rows[j].along[k], up).normalize();
      position.push(p.x, p.y, p.z); normal.push(v.x, v.y, v.z); uv.push(p.x + p.z, p.y);
    }
    return base;
  };
  const last = rows.length - 1;
  let before = null;
  for (let j = 0; j <= last; j++) {
    const { hard } = rows[j];
    const here = j === 0 ? push(0, 0, 1) : push(j, j - 1, hard || j === last ? j : j + 1);
    if (before !== null) for (let i = 0; i < n; i++) index.push(before + i, before + i + 1, here + i + 1, before + i, here + i + 1, here + i);
    before = hard && j > 0 && j < last ? push(j, j, j + 1) : here;
  }
  const cap = (j, side) => {
    const base = position.length / 3, { at: ring } = rows[j], mid = ring.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(n);
    v.subVectors(ring[round(n / 4)], ring[0]).cross(up.subVectors(ring[round(n / 2)], ring[0])).normalize();
    if (v.z * side < 0) v.negate();
    for (const p of [mid, ...ring]) { position.push(p.x, p.y, p.z); normal.push(v.x, v.y, v.z); uv.push(p.x, p.y); }
    for (let i = 0; i < n; i++) side > 0 ? index.push(base, base + 1 + i, base + 1 + ((i + 1) % n)) : index.push(base, base + 1 + ((i + 1) % n), base + 1 + i);
  };
  if (capBack) cap(0, -1);
  if (capFront) cap(last, 1);
  return made(position, normal, uv, index);
}
/** Stations that round off the end of a hull: from the full size at z to an inset at z + deep. */
const rounded = (s, r, deep, steps = 7) => Array.from({ length: steps + 1 }, (_, i) => {
  const a = (i / steps) * (Math.PI / 2), o = r * (1 - cos(a)), z = deep * sin(a);
  return { ...s, w: s.w - o * 2, h: s.h - o * 2, r: max(s.r - o, 0.03), z: typeof s.z === "number" ? s.z + z : (x, y) => s.z(x, y) + z };
});

/** A shallow piece of a sphere (radius R) over an outline, z = 0 in its middle, uv 0…1. Negative R: a dish. */
function dome(points, w, h, R, rings = 22) {
  const n = points.length, position = [0, 0, 0], normal = [0, 0, 1], uv = [0.5, 0.5], index = [];
  for (let k = 1; k <= rings; k++) for (const [px, py] of points) {
    const x = (px * k) / rings, y = (py * k) / rings, up = Math.sqrt(R * R - x * x - y * y);
    position.push(x, y, up - R); normal.push(x / R, y / R, up / R); uv.push(x / w + 0.5, y / h + 0.5);
  }
  for (let i = 0; i < n; i++) index.push(0, 1 + i, 1 + ((i + 1) % n));
  for (let k = 0; k < rings - 1; k++) for (let i = 0; i < n; i++) {
    const a = 1 + k * n + i, b = 1 + k * n + ((i + 1) % n);
    index.push(a, a + n, b + n, a, b + n, b);
  }
  return made(position, normal, uv, index);
}

/** A shell for a flat panel, front at z = 0 and back at z = -d. Its back only looks a little crowned, so that light runs over it like over real sheet metal. */
function panel(w, h, d, r, front, back, crown = 0.1) {
  const points = outline(w, h, r, { steps: 18 }), profile = slabProfile(d, front, back, 8).map(([o, z, a, b]) => [o, z - d, a, b]);
  const cap = grown(points, profile[0][0]), rings = 16, n = cap.length, position = [0, 0, -d], normal = [0, 0, -1], uv = [0, 0], index = [];
  for (let k = 1; k <= rings; k++) for (const [px, py] of cap) {
    const x = (px * k) / rings, y = (py * k) / rings, a = (x / w) * 2, b = (y / h) * 2, nx = a * abs(a) * crown, ny = b * abs(b) * crown, l = hypot(nx, ny, 1);
    position.push(x, y, -d); normal.push(nx / l, ny / l, -1 / l); uv.push(x, y);
  }
  for (let i = 0; i < n; i++) index.push(0, 1 + ((i + 1) % n), 1 + i);
  for (let k = 0; k < rings - 1; k++) for (let i = 0; i < n; i++) { const a = 1 + k * n + i, b = 1 + k * n + ((i + 1) % n); index.push(a, b + n, a + n, a, b, b + n); }
  return whole(loft(points, profile, { capBack: false }), made(position, normal, uv, index));
}

/** A track made of ["go", length] and ["turn", radius, degrees] (plus = left). Gives the point and heading at any distance. */
function track([u, v], heading, parts) {
  const list = [], cuts = [];
  let s = 0, a = heading * RAD;
  for (const [what, size, degrees] of parts) {
    const turn = what === "turn" ? degrees * RAD : 0, long = turn ? size * abs(turn) : size;
    list.push({ s, long, u, v, a, turn, size });
    if (turn) { const n = ceil(max(abs(degrees) / 4, long / Math.sqrt(0.004 * size))); for (let i = 0; i <= n; i++) cuts.push(s + (long * i) / n); }
    if (turn) {
      const side = Math.sign(turn), cu = u - side * sin(a) * size, cv = v + side * cos(a) * size;
      u = cu + side * sin(a + turn) * size; v = cv - side * cos(a + turn) * size; a += turn;
    } else { u += cos(a) * size; v += sin(a) * size; }
    s += long;
  }
  return {
    length: s, cuts, end: [u, v],
    at(d) {
      const p = list.findLast((q) => d >= q.s) ?? list[0], t = d - p.s;
      if (!p.turn) return [p.u + cos(p.a) * t, p.v + sin(p.a) * t, p.a];
      const side = Math.sign(p.turn), b = p.a + (p.turn * t) / p.long, cu = p.u - side * sin(p.a) * p.size, cv = p.v + side * cos(p.a) * p.size;
      return [cu + side * sin(b) * p.size, cv - side * cos(b) * p.size, b];
    },
  };
}

/**
 * Bends a flat shape along a track. `axes` = which of the shape's axes runs [along, away to the left of, beside] the track,
 * `to(u, v, c)` puts the track's plane into space.
 */
function bent(geometry, way, axes, to, start = 0) {
  const flat = geometry.toNonIndexed(), P = flat.attributes.position, N = flat.attributes.normal, T = flat.attributes.uv;
  const [along, away, beside] = axes, cuts = way.cuts.map((c) => c - start), position = [], normal = [], uv = [], index = [];
  const get = (i) => [P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i), T.getX(i), T.getY(i)];
  const clip = (list, limit, keep) => {
    const out = [];
    list.forEach((a, i) => {
      const b = list[(i + 1) % list.length], da = (a[along] - limit) * keep, db = (b[along] - limit) * keep;
      if (da >= 0) out.push(a);
      if ((da > 0 && db < 0) || (da < 0 && db > 0)) { const [p, q] = a[along] < b[along] ? [a, b] : [b, a], t = (limit - p[along]) / (q[along] - p[along]); const m = p.map((x, k) => x + (q[k] - x) * t); m[along] = limit; out.push(m); }
    });
    return out;
  };
  const zero = to(0, 0, 0), dir = (u, v, c) => { const p = to(u, v, c); return [p[0] - zero[0], p[1] - zero[1], p[2] - zero[2]]; };
  const frame = [dir(1, 0, 0), dir(0, 1, 0), dir(0, 0, 1)], order = [0, 0, 0];
  order[along] = 0; order[away] = 1; order[beside] = 2;
  const m = order.map((k) => frame[k]);
  const flip = m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]) < 0;
  const emit = (list) => {
    if (list.length < 3) return;
    const base = position.length / 3;
    for (const q of list) {
      const [u, v, a] = way.at(q[along] + start), c = cos(a), s = sin(a), o = q[away];
      position.push(...to(u - s * o, v + c * o, q[beside]));
      const nl = q[3 + along], na = q[3 + away];
      normal.push(...dir(c * nl - s * na, s * nl + c * na, q[3 + beside])); uv.push(q[6], q[7]);
    }
    for (let i = 1; i < list.length - 1; i++) flip ? index.push(base, base + i + 1, base + i) : index.push(base, base + i, base + i + 1);
  };
  for (let i = 0; i < P.count; i += 3) {
    let rest = [get(i), get(i + 1), get(i + 2)];
    const low = min(...rest.map((q) => q[along])), high = max(...rest.map((q) => q[along]));
    for (const c of cuts) {
      if (c <= low + 1e-6 || c >= high - 1e-6) continue;
      emit(clip(rest, c, -1)); rest = clip(rest, c, 1);
    }
    emit(rest);
  }
  return made(position, normal, uv, index);
}

// ---------------------------------------------------------------- parts

const mesh = (geometry, material, x = 0, y = 0, z = 0, flat = false) => {
  const out = new THREE.Mesh(geometry, material);
  out.position.set(x, y, z);
  if (flat) out.userData.noShadow = true;
  return out;
};
const blend = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t);
/** The fine grain of moulded plastic: every spot of the surface faces a hair's breadth another way. `size` in centimetres. */
function grained(material, amount = 0.1, size = 0.035) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vGrain;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvGrain = position;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vGrain;
      vec3 grain3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx) - 0.5; }
      vec3 grainAt(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(grain3(i), grain3(i + vec3(1, 0, 0)), f.x), mix(grain3(i + vec3(0, 1, 0)), grain3(i + vec3(1, 1, 0)), f.x), f.y),
          mix(mix(grain3(i + vec3(0, 0, 1)), grain3(i + vec3(1, 0, 1)), f.x), mix(grain3(i + vec3(0, 1, 1)), grain3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      { vec3 at = vGrain / ${size.toFixed(4)}; float fine = 1.0 - smoothstep(0.35, 1.4, length(fwidth(at))); normal = normalize(normal + grainAt(at) * ${amount.toFixed(3)} * fine); }`);
  };
  material.customProgramCacheKey = () => `grained-${amount}-${size}`;
  return material;
}
const VOID = () => new THREE.MeshPhysicalMaterial({ color: 0x020202, roughness: 1, specularIntensity: 0.15 });
const rod = (r, l, edge = 0.06, steps = 64) => turned([[0, -l / 2], [r - edge, -l / 2], [r, -l / 2 + edge], [r, l / 2 - edge], [r - edge, l / 2], [0, l / 2]], steps);

/** Wood with the grain along x of the shape. */
function oak(tint) {
  const map = drawn(2048, 512, (g, W, H) => {
    let s = 7;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, base = new THREE.Color(tint).convertLinearToSRGB();
    const tone = (k, a) => `rgba(${[base.r, base.g, base.b].map((v) => round(255 * min(1, v * k))).join(",")},${a})`;
    g.fillStyle = tone(1, 1); g.fillRect(0, 0, W, H);
    for (let i = 0; i < 26; i++) { g.fillStyle = tone(0.86 + rnd() * 0.24, 0.35); g.fillRect(0, rnd() * H, W, 6 + rnd() * 34); }
    // Year rings: long waves that all follow the same bend and close up at the ends so the picture can repeat.
    const wave = (x, y) => sin((x / W) * 2 * Math.PI + y * 0.01) * 9 + sin((x / W) * 4 * Math.PI + 1 + y * 0.017) * 5;
    for (let y = -20, i = 0; y < H + 20; y += 5 + rnd() * 13, i++) {
      g.strokeStyle = tone(0.62 + rnd() * 0.2, 0.22 + rnd() * 0.3); g.lineWidth = 0.8 + rnd() * 2.2; g.beginPath();
      for (let x = 0; x <= W; x += 32) g.lineTo(x, y + wave(x, y));
      g.stroke();
    }
    for (let i = 0; i < 5200; i++) { const x = rnd() * W, y = rnd() * H; g.strokeStyle = tone(rnd() < 0.7 ? 0.5 : 1.15, 0.16 + rnd() * 0.22); g.lineWidth = 0.7 + rnd() * 0.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 8 + rnd() * 40, y + (rnd() - 0.5) * 1.4); g.stroke(); }
  }, { repeat: true });
  map.repeat.set(1 / 40, 1 / 10);
  return new THREE.MeshPhysicalMaterial({ map, roughness: 0.55, bumpMap: map, bumpScale: 0.6 });
}

/** Something seen from behind: lives in a group that is turned round, so +x is to the left of the viewer's front. */
function behind(z) {
  const group = new THREE.Group();
  group.rotation.y = Math.PI;
  group.position.z = z;
  return group;
}

/** Rows of small round holes as a decal, `w` by `h` centimetres. */
function holes(w, h, pitch = 0.32, size = 0.3) {
  const scale = min(170, 4096 / w);
  const map = drawn(round(w * scale), round(h * scale), (g, W, H) => {
    const step = pitch * scale, rows = Math.floor(H / (step * 0.866));
    g.fillStyle = "#000";
    for (let r = 0; r < rows; r++) {
      const y = (r + 0.5) * step * 0.866 + (H - rows * step * 0.866) / 2, off = r % 2 ? step / 2 : 0, n = Math.floor((W - step) / step);
      for (let i = 0; i < n; i++) { g.beginPath(); g.arc((W - (n - 0.5) * step) / 2 + step / 4 + i * step + off, y, step * size, 0, 7); g.fill(); }
    }
  });
  return mesh(plate(w, h), new THREE.MeshPhysicalMaterial({ map, transparent: true, roughness: 0.95, depthWrite: false, specularIntensity: 0.2 }), 0, 0, 0.005, true);
}

/** Sockets, seen from the front of the wall they are in. */
const SOCKETS = {
  usb: (g, edge) => {
    g.add(mesh(solid(outline(1.04, 0.44, 0.22), 0.014, 0.012, 0, [{ points: outline(0.88, 0.3, 0.15), round: 0.004 }]), edge), mesh(plate(0.9, 0.32, 0.16), VOID(), 0, 0, 0.004, true), mesh(slab(0.6, 0.075, 0.004, 0.02, 0.002, 0), plastic("#4c4c50", 0.5), 0, 0, 0.005));
  },
  power: (g, edge) => {
    g.add(mesh(solid(outline(1.9, 1.9, 0.95), 0.03, 0.025, 0, [{ points: outline(1.6, 1.6, 0.8), round: 0.01 }]), edge), mesh(plate(1.62, 1.62, 0.81), VOID(), 0, 0, 0.004, true), mesh(turned([[0.3, 0], [0.3, 0.012], [0, 0.012]], 40), metal("#8a8a8e", 0.3), 0, 0, 0.004));
  },
  wide: (g, edge) => { g.add(mesh(solid(outline(1.7, 0.72, 0.1), 0.014, 0.012, 0, [{ points: outline(1.5, 0.54, 0.06), round: 0.004 }]), edge), mesh(plate(1.52, 0.56, 0.07), VOID(), 0, 0, 0.004, true), mesh(slab(1.1, 0.12, 0.004, 0.03, 0.002, 0), plastic("#55555a", 0.5), 0, 0.02, 0.005)); },
  round: (g, edge) => { g.add(mesh(solid(outline(0.62, 0.62, 0.31), 0.02, 0.015, 0, [{ points: outline(0.38, 0.38, 0.19), round: 0.005 }]), edge), mesh(plate(0.4, 0.4, 0.2), VOID(), 0, 0, 0.004, true)); },
};
function socket(kind, edge, x, y, z = 0) {
  const g = new THREE.Group();
  SOCKETS[kind](g, edge);
  g.position.set(x, y, z);
  return g;
}

/** The black (or coloured) glass and the picture on it. The picture is a separate, slightly higher plate. `up` moves it off the middle. */
function picture(head, spec, shared, { w, h, sw, sh, up = 0, r, rim = 0.1, tint, sr = 0, shape = (g) => g }) {
  const inner = (v) => max(v - rim, 0.02), matte = spec.matteScreen;
  head.add(mesh(shape(slab(w - rim * 2, h - rim * 2, 0.03, Array.isArray(r) ? r.map(inner) : inner(r), 0.014, 0, { steps: 18 })), glass(tint, matte ? null : shared.glass, [w, h], { roughness: matte ? 0.5 : 0.06 }), 0, 0, -0.012));
  const display = mesh(shape(plate(sw, sh, sr, { steps: 14 })), screen(shared.glass, [w, h], { matte }), 0, up, 0.025, true);
  head.add(display);
  return display;
}

/** A bent metal plate: lies on the table, turns up `lean` degrees past upright and ends with its back face at [z, y]. */
function bentStand({ w, t, front, lean = 12, turn = 2.2, r = 1, hole, edge = 0.09, y0 = 0.06 }, [zt, yt], material) {
  const R = turn + t, l = lean * RAD, up = (yt - y0 - R - R * sin(l)) / cos(l), u0 = -zt + up * sin(l) - R * cos(l);
  const way = track([-front, y0], 0, [["go", u0 + front], ["turn", R, 90 + lean], ["go", up]]);
  const cut = hole ? [{ points: shifted(outline(hole.w, hole.h, min(hole.w, hole.h) / 2, { steps: 16 }), 0, way.length / 2 - up + hole.at), round: 0.08 }] : [];
  const shape = solid(outline(w, way.length, r, { steps: 14 }), t, edge, edge, cut);
  const stand = new THREE.Mesh(bent(shape, way, [1, 2, 0], (u, v, c) => [c, v, -u], way.length / 2), material);
  const pad = mesh(slab(w - 1, u0 + front - 1, y0, max(r - 0.4, 0.2), 0, 0), rubber(), 0, 0, 0);
  pad.rotation.x = -Math.PI / 2; pad.position.z = (front - u0) / 2;
  const group = new THREE.Group().add(stand, pad);
  group.userData = { w, front, back: -(u0 + R) };
  return group;
}

/** Where a point of a (tilted) group is in the whole model. */
const placed = (group, x, y, z) => { group.updateMatrix(); return new THREE.Vector3(x, y, z).applyMatrix4(group.matrix).toArray(); };
/** The outer corners for the camera: a box in the head and the footprint. */
const corners = (head, w, h, z0, z1, foot) => {
  const out = [];
  for (const x of [-w / 2, w / 2]) {
    for (const y of [-h / 2, h / 2]) for (const z of [z0, z1]) out.push(placed(head, x, y, z));
    if (foot) for (const z of [foot.back, foot.front]) out.push([(Math.sign(x) * foot.w) / 2, 0, z]);
  }
  return out;
};
/** Turns a body that was built along z upright. */
const upright = (m, x = 0, y = 0, z = 0) => { m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); return m; };
const sideways = (m, x = 0, y = 0, z = 0) => { m.rotation.y = Math.PI / 2; m.position.set(x, y, z); return m; };

/** The rows of the old keyboard: [label, width in key units, darker]. */
const OLD_KEYS = [
  [..."` 1 2 3 4 5 6 7 8 9 0 - =".split(" ").map((k) => [k, 1]), ["delete", 2, 1]],
  [["tab", 1.5, 1], ..."Q W E R T Y U I O P [ ]".split(" ").map((k) => [k, 1]), ["\\", 1.5]],
  [["caps", 1.75, 1], ..."A S D F G H J K L ; '".split(" ").map((k) => [k, 1]), ["return", 2.25, 1]],
  [["shift", 2.25, 1], ..."Z X C V B N M , . /".split(" ").map((k) => [k, 1]), ["shift", 2.75, 1]],
  [["ctrl", 1.5, 1], ["alt", 1.25, 1], ["", 1.25, 1], ["", 7], ["", 1.25, 1], ["alt", 1.25, 1], ["enter", 1.5, 1]],
];
const OVER = { "`": "~", 1: "!", 2: "@", 3: "#", 4: "$", 5: "%", 6: "^", 7: "&", 8: "*", 9: "(", 0: ")", "-": "_", "=": "+", "[": "{", "]": "}", "\\": "|", ";": ":", "'": '"', ",": "<", ".": ">", "/": "?" };
/** Tall light and dark keys on a wedge, and a curly cable to the computer. Returns how far it reaches to the front. */
function retroKeyboard(root, spec, finish, shell) {
  const { w, d, gap, unit = 1.9 } = spec.keyboard, board = new THREE.Group(), front = spec.z + gap + d, low = 1, high = 2.3, slope = Math.atan((high - low) / d);
  board.position.set(0, 0, front - d / 2);
  root.add(board);
  const top = (y) => low + (y / d + 0.5) * (high - low);
  board.add(upright(mesh(hull([{ w: w - 0.7, h: d - 0.7, r: 0.8, z: 0.22 }, { w: w - 0.16, h: d - 0.16, r: 1.1, z: 0.62, soft: 0.4 }, { w: w - 0.16, h: d - 0.16, r: 1.1, z: (x, y) => top(y) }], { steps: 14 }), shell)));
  for (const x of [-1, 1]) for (const z of [-1, 1]) board.add(upright(mesh(turned([[0.6, 0], [0.65, 0.05], [0.65, 0.3], [0, 0.3]], 32), rubber()), x * (w / 2 - 2), 0, z * (d / 2 - 1.6)));
  const deck = new THREE.Group(), long = d / cos(slope), kw = unit * 15, kd = unit * 5, t = 0.62, ky = -long / 2 + 1.35 + kd / 2;
  deck.rotation.x = -Math.PI / 2 + slope;
  deck.position.y = (low + high) / 2 + 0.05;
  board.add(deck);
  const well = shifted(outline(kw + 0.3, kd + 0.3, 0.3, { steps: 8 }), 0, ky);
  deck.add(mesh(solid(outline(w, long, 1.1, { steps: 14 }), t, 0.28, 0.05, [{ points: well, round: 0.1, blind: t - 0.03 }]), shell), mesh(face(well, [], 0.034), plastic("#1c1a17", 0.8)));
  for (let i = 0; i < 3; i++) deck.add(mesh(slab(0.6, 0.2, 0.03, 0.08, 0.02, 0), i ? plastic("#3a352c", 0.4) : glow(finish.led ?? "#59ff7a", 1.2), w / 2 - 2.2 - i * 1.3, long / 2 - 1.05, t, true));

  const caps = [], scale = 2800 / kw, map = drawn(2800, round(kd * scale), (g, W, Hh) => {
    let y = 0;
    for (const row of OLD_KEYS) {
      let x = 0;
      for (const [label, u, side] of row) {
        const px = unit * scale;
        g.fillStyle = `#${new THREE.Color(side ? finish.keysDark ?? "#a99f8b" : finish.keys ?? "#e4dcc8").getHexString()}`;
        g.fillRect(x * px, y * px, u * px + 1, px + 1);
        g.fillStyle = finish.legend ?? "#3b352b"; g.textBaseline = "alphabetic";
        const left = (x + 0.24) * px, face = 'px "Helvetica Neue", Helvetica, Arial, sans-serif';
        if (label.length > 1) { g.font = `500 ${0.17 * px}${face}`; g.fillText(label, left, (y + 0.4) * px); }
        else if (OVER[label]) { g.font = `500 ${0.24 * px}${face}`; g.fillText(OVER[label], left, (y + 0.36) * px); g.fillText(label, left, (y + 0.66) * px); }
        else if (label) { g.font = `500 ${0.31 * px}${face}`; g.fillText(label, left, (y + 0.43) * px); }
        x += u;
      }
      y += 1;
    }
  });
  OLD_KEYS.forEach((row, r) => {
    let x = -kw / 2;
    for (const [, u] of row) {
      const cw = u * unit, tw = cw - 0.56, th = unit - 0.62, cy = ky + kd / 2 - (r + 0.5) * unit, zt = 1.12 + abs(r - 2) * 0.05, dish = 0.07;
      const lid = outline(tw - 0.14, th - 0.14, 0.24, { steps: 5 });
      const sides = hull([{ w: cw - 0.14, h: unit - 0.14, r: 0.16, z: 0.22 }, { w: tw, h: th, r: 0.3, y: 0.07, z: zt - 0.08 }, ...rounded({ w: tw, h: th, r: 0.3, y: 0.07, z: zt - 0.08 }, 0.07, 0.08, 3).slice(1)], { capBack: false, capFront: false, steps: 5 });
      const bowl = dome(lid, tw, th, 1e5, 5), P = bowl.attributes.position, N = bowl.attributes.normal, a = (tw - 0.14) / 2, b = (th - 0.14) / 2;
      for (let i = 0; i < P.count; i++) {
        const px = P.getX(i), py = P.getY(i), ex = max(0, 1 - (px / a) ** 2), ey = max(0, 1 - (py / b) ** 2), n = new THREE.Vector3((-2 * dish * px * ey) / (a * a), (-2 * dish * py * ex) / (b * b), 1).normalize();
        P.setZ(i, -dish * ex * ey); N.setXYZ(i, n.x, n.y, n.z);
      }
      caps.push({ geometry: sides, matrix: at(x + cw / 2, cy, 0) }, { geometry: bowl, matrix: at(x + cw / 2, cy + 0.07, zt) });
      x += cw;
    }
  });
  const keys = merge(caps), P = keys.attributes.position, T = keys.attributes.uv;
  for (let i = 0; i < P.count; i++) T.setXY(i, P.getX(i) / kw + 0.5, (P.getY(i) - ky) / kd + 0.5);
  deck.add(mesh(keys, new THREE.MeshPhysicalMaterial({ map, roughness: 0.5 }), 0, 0, 0.03));

  // The curly cable lies between the two.
  const zb = front - d, mid = (zb + spec.z) / 2 + 0.2;
  const line3 = new THREE.CatmullRomCurve3([[-9, 1.3, zb + 0.6], [-9, 1.25, zb - 0.5], [-8.2, 0.75, mid + 0.2], [-5.5, 0.6, mid], [0, 0.6, mid + 0.25], [5.5, 0.6, mid], [8.2, 0.5, mid - 0.4], [9, 0.5, spec.z - 0.6], [9, 0.5, spec.z - 3]].map((q) => new THREE.Vector3(...q)));
  class Curl extends THREE.Curve {
    getPoint(u, out = new THREE.Vector3()) {
      const c = line3.getPointAt(u), g = line3.getTangentAt(u), n = new THREE.Vector3(0, 1, 0).cross(g).normalize(), up = g.clone().cross(n);
      const on = THREE.MathUtils.smoothstep(u, 0.17, 0.25) * (1 - THREE.MathUtils.smoothstep(u, 0.75, 0.83)), a = u * Math.PI * 2 * 46;
      return out.copy(c).addScaledVector(n, cos(a) * 0.42 * on).addScaledVector(up, sin(a) * 0.42 * on);
    }
  }
  const cable = new THREE.Mesh(new THREE.TubeGeometry(new Curl(), 1800, 0.14, 9), plastic(finish.cable ?? blend(finish.body, "#000000", 0.25), 0.45));
  root.add(cable);
  return front;
}

// ---------------------------------------------------------------- models

const KINDS = {
  /** A flat metal display on a bent metal plate. */
  studio(spec, finish, shared, { aspect }) {
    const root = new THREE.Group(), head = new THREE.Group(), body = metal(finish.body, finish.rough ?? 0.4, finish.extra);
    const { w, t, r, bezel: b, lift, stand } = spec, sw = w - b * 2, sh = sw / aspect, h = sh + b * 2;
    head.position.set(0, lift + h / 2, spec.z ?? 1.2);
    head.rotation.x = -(spec.tilt ?? 0) * RAD;
    root.add(head);
    head.add(mesh(panel(w, h, t, r, 0.05, [0.14, 0.14]), body));
    const display = picture(head, spec, shared, { w, h, sw, sh, r, tint: "#040405" });
    head.add(mesh(turned([[0.11, 0], [0.11, 0.003], [0, 0.003]], 32), glass("#0b1020", null, null, { roughness: 0.15 }), 0, h / 2 - b * 0.52, 0.0185));

    const rear = behind(-t), hy = h * (stand.at - 0.5);
    head.add(rear);
    const edge = metal(finish.body, 0.3), dark = metal(finish.body, 0.24);
    const band = holes(w * 0.56, 0.95, 0.3), low = holes(w * 0.56, 0.95, 0.3);
    band.position.y = h / 2 - 1.75; low.position.y = -h / 2 + 1.75;
    rear.add(band, low, socket("power", edge, 0, -h / 2 + 5.4));
    for (let i = 0; i < 4; i++) rear.add(socket("usb", edge, w * 0.27 + i * 2, -h / 2 + 5.4));
    rear.add(mesh(slab(stand.w * 0.66, 4.4, 0.75, 0.55, 0.12, 0), body, 0, hy, -0.01));
    const zb = 0.75 + 0.45;
    rear.add(sideways(mesh(rod(0.92, stand.w * 0.62), dark), 0, hy, zb));
    const arm = bentStand(stand, (([, y, z]) => [z - 0.42 - stand.t, y + 1.15])(placed(head, 0, hy, -t - zb)), body);
    root.add(arm);
    return { group: root, display, size: [sw, sh], points: () => corners(head, w, h, -t, 0, arm.userData) };
  },

  /** A very thin coloured computer with a pale face and a chin. */
  one(spec, finish, shared, { aspect, plan }) {
    const root = new THREE.Group(), head = new THREE.Group(), own = plan?.color ? {} : finish;
    const body = metal(finish.body, finish.rough ?? 0.42, { metalness: 0.84 }), pale = plastic(own.chin ?? blend(finish.body, "#ffffff", 0.45), 0.42);
    const { w, t, r, bezel: b, chin, lift, stand } = spec, sw = w - b * 2, sh = sw / aspect, h = sh + b * 2 + chin, rim = 0.09;
    head.position.set(0, lift + h / 2, spec.z ?? 0.8);
    head.rotation.x = -(spec.tilt ?? 0) * RAD;
    root.add(head);
    head.add(mesh(panel(w, h, t, r, 0.05, [0.12, 0.12]), body));
    // Two pieces of glass with a hairline between them: the pale one around the picture and the coloured chin.
    const top = h - chin, ri = r - rim, gap = 0.035;
    head.add(mesh(slab(w - rim * 2, top - rim - gap / 2, 0.03, [ri, ri, 0.02, 0.02], 0.014, 0, { steps: 18 }), glass(own.bezel ?? "#fbfcfd", shared.glass, [w, h], { roughness: 0.09 }), 0, h / 2 - rim - (top - rim - gap / 2) / 2, -0.012));
    head.add(mesh(slab(w - rim * 2, chin - rim - gap / 2, 0.03, [0.02, 0.02, ri, ri], 0.014, 0, { steps: 18 }), pale, 0, -h / 2 + rim + (chin - rim - gap / 2) / 2, -0.012));
    const up = h / 2 - b - sh / 2;
    head.add(mesh(plate(sw + 0.09, sh + 0.09), plastic("#0a0a0b", 0.4), 0, up, 0.0225, true));
    const display = mesh(plate(sw, sh), screen(shared.glass, [w, h], { matte: spec.matteScreen }), 0, up, 0.028, true);
    head.add(display, mesh(turned([[0.1, 0], [0.1, 0.003], [0, 0.003]], 32), glass("#0b1020", null, null, { roughness: 0.15 }), 0, h / 2 - b * 0.55, 0.0185));

    const rear = behind(-t), hy = h * (stand.at - 0.5), edge = metal(finish.body, 0.3);
    head.add(rear);
    for (let i = 0; i < 4; i++) rear.add(socket("usb", edge, w / 2 - 9.6 + i * 1.9, -h / 2 + 3.4));
    rear.add(socket("power", edge, 0, -h / 2 + 3.4), socket("round", edge, -w / 2 + 4, -h / 2 + 3.4));
    const under = holes(w * 0.72, 0.46, 0.2, 0.31);
    under.rotation.x = Math.PI / 2; under.position.set(0, -h / 2 - 0.004, -t / 2);
    head.add(under);
    rear.add(mesh(slab(stand.w * 0.6, 3, 0.4, 0.5, 0.1, 0), body, 0, hy, -0.01));
    const zb = 0.4 + 0.42;
    rear.add(sideways(mesh(rod(0.72, stand.w * 0.56), metal(finish.body, 0.3)), 0, hy, zb));
    const arm = bentStand(stand, (([, y, z]) => [z - 0.34 - stand.t, y + 0.9])(placed(head, 0, hy, -t - zb)), own.stand ? metal(own.stand, 0.42, { metalness: 0.84 }) : body);
    root.add(arm);
    return { group: root, display, size: [sw, sh], points: () => corners(head, w, h, -t, 0, arm.userData) };
  },

  /** A wide, gently curved gaming and work screen on a V-shaped foot. */
  wide(spec, finish, shared, { aspect }) {
    const root = new THREE.Group(), head = new THREE.Group();
    const shell = grained(plastic(finish.body, 0.5)), steel = metal(finish.stand, finish.standRough ?? 0.38);
    const { w, t, r, bezel: b, chin, lift, R } = spec, sw = w - b * 2, sh = sw / aspect, h = sh + b + chin;
    head.position.set(0, lift + h / 2, spec.z ?? 2);
    root.add(head);
    // Everything is made flat and then bent around a circle in front of the screen.
    const angle = (w * 1.02) / R, long = angle * R, way = track([-R * sin(angle / 2), R - R * cos(angle / 2)], (-angle / 2) / RAD, [["turn", R, angle / RAD]]);
    const curve = (g) => bent(g, way, [0, 2, 1], (u, v, c) => [u, c, v], long / 2);
    head.add(mesh(curve(panel(w, h, t, r, 0.06, [0.3, 0.3], 0)), shell));
    const display = picture(head, spec, shared, { w, h, sw, sh, up: (chin - b) / 2, r, rim: finish.rim ?? 0.12, tint: "#050506", sr: 0.12, shape: curve });
    // The middle of the picture is in between its deepest point and its edges, so that close-ups are sharp everywhere.
    display.geometry.translate(0, 0, -1.5); display.position.z += 1.5;
    // The stage adds the light of the picture to it. It has to start in front of the bent edges, or it would shine on their backs.
    const { add } = display;
    display.add = (light) => { light.position.z += R - R * cos(w / 2 / R); return add.call(display, light); };
    const hump = hull([...rounded({ w: w * 0.5, h: h * 0.5, r: 3.4, z: -t - 2.9 }, 1.1, -1.1).reverse(), { w: w * 0.86, h: h * 0.84, r: 3.4, z: -t - 0.5, soft: 0.45 }, { w: w * 0.93, h: h * 0.9, r: 2.6, z: -t + 0.02 }], { capFront: false });
    head.add(mesh(curve(hump), shell));
    const deep = t + 4, rear = behind(-deep), hy = h * 0.02;
    head.add(rear);
    // Vents: thin ribs over a dark bed.
    const ribs = [];
    for (let i = 0; i < 40; i++) ribs.push({ geometry: slab(0.28, 2.1, 0.07, 0.1, 0.03, 0), matrix: at((i - 19.5) * 0.62, h * 0.155, 0.004) });
    rear.add(mesh(plate(25, 2.1, 0.12), VOID(), 0, h * 0.155, 0.005, true), mesh(merge(ribs), shell));
    const edge = plastic(finish.port ?? "#1a1a1c", 0.4);
    ["wide", "wide", "usb", "usb", "round"].forEach((kind, i) => rear.add(socket(kind, edge, 6 + i * 2.2, -h * 0.2)));
    rear.add(socket("power", edge, -9, -h * 0.2));
    // Neck: a round plate on the back, a block that turns on it and the column.
    rear.add(upright(mesh(turned([[4.1, 0], [4.1, 0.4], [3.95, 0.52], [0, 0.52]], 96), steel), 0, hy, 0));
    rear.children.at(-1).rotation.x = 0;
    const zc = spec.z - deep - 3.1, foot = spec.foot, ch = lift + h / 2 + hy + 3.4;
    rear.add(sideways(mesh(rod(1.7, 4.6, 0.12), steel), 0, hy, 2), mesh(slab(4.4, 3.2, 1.9, 0.5, 0.1, 0), steel, 0, hy, 0.4));
    root.add(upright(mesh(hull([{ w: 6.2, h: 3.2, r: 1.6, z: foot.t - 0.02 }, { w: 5, h: 2.5, r: 1.25, z: 7, soft: 0.4 }, { w: 4.6, h: 2.2, r: 1.1, z: ch - 0.25 }, ...rounded({ w: 4.6, h: 2.2, r: 1.1, z: ch - 0.25 }, 0.25, 0.25).slice(1)], { capBack: false, steps: 16 }), steel), 0, 0.08, zc));
    // The V: one flat bar bent at the back.
    const bend = 3.2;
    const flat = track([0, 0], 90 - foot.open, [["go", foot.arm], ["turn", bend, foot.open * 2 - 180], ["go", foot.arm]]), mid = flat.at(flat.length / 2);
    const bar = bent(slab(flat.length, foot.w, foot.t, foot.w * 0.49, 0.12, 0.12, { steps: 16 }), flat, [0, 1, 2], (u, v, c) => [u - mid[0], c + 0.08, mid[1] - v + zc], flat.length / 2);
    root.add(new THREE.Mesh(bar, steel), upright(mesh(slab(8.6, 5.4, foot.t + 0.16, 2.6, 0.14, 0.12, { steps: 24 }), steel), 0, 0.08, zc));
    const reach = mid[1] + zc, wide = mid[0] * 2;
    for (const x of [-1, 1]) root.add(upright(mesh(turned([[0.7, 0], [0.7, 0.1], [0, 0.1]], 32), rubber()), x * (wide / 2 - 1.2), 0, reach - 1.6));
    root.add(upright(mesh(turned([[0.7, 0], [0.7, 0.1], [0, 0.1]], 32), rubber()), 0, 0, zc - 0.2));
    const sag = R - R * cos(w / 2 / R), across = 2 * R * sin(w / 2 / R);
    return { group: root, display, size: [sw, sh], points: () => corners(head, across, h, -deep, sag, { w: wide, back: zc - 2, front: reach }) };
  },

  /** A plain office monitor: thin border, chin, flat foot. */
  slim(spec, finish, shared, { aspect }) {
    const root = new THREE.Group(), head = new THREE.Group(), shell = grained(plastic(finish.body, 0.55)), leg = finish.leg ? metal(finish.leg, 0.4) : shell;
    const { w, t, r, bezel: b, chin, lift } = spec, sw = w - b * 2, sh = sw / aspect, h = sh + b + chin;
    head.position.set(0, lift + h / 2, spec.z ?? 1.4);
    head.rotation.x = -(spec.tilt ?? 0) * RAD;
    root.add(head);
    head.add(mesh(panel(w, h, t, r, 0.05, [0.25, 0.2], 0.05), shell));
    const rim = 0.1, bar = chin - 0.55, top = h - bar;
    head.add(mesh(slab(w - rim * 2, top - rim - 0.02, 0.03, [r - rim, r - rim, 0.02, 0.02], 0.014, 0, { steps: 14 }), plastic("#070708", 0.42), 0, bar / 2 - rim / 2, -0.012));
    head.add(mesh(slab(w - rim * 2, bar - rim - 0.02, 0.05, [0.02, 0.02, r - rim, r - rim], 0.02, 0, { steps: 14 }), shell, 0, -h / 2 + rim / 2 + bar / 2, -0.012));
    const display = mesh(plate(sw, sh), screen(shared.glass, [w, h], { matte: spec.matteScreen }), 0, h / 2 - b - sh / 2, 0.025, true);
    head.add(display, mesh(slab(0.7, 0.1, 0.01, 0.05, 0.005, 0), glow(finish.led ?? "#dfe8ff", 0.75), w / 2 - 3.2, -h / 2 + 0.5, 0.032, true));
    for (let i = 0; i < 4; i++) { const key = mesh(slab(0.95, 0.3, 0.12, 0.14, 0.05, 0), shell, w / 2 - 5.4 - i * 1.5, -h / 2, -0.75); key.rotation.x = Math.PI / 2; head.add(key); }

    const rear = behind(-t), bw = w * 0.56, bh = h * 0.56, by = -h * 0.08, deep = 3.2, hy = by + 0.6;
    head.add(rear);
    rear.add(mesh(hull([{ w: bw + 1.6, h: bh + 1.6, r: 2.2, y: by, z: -0.02 }, { w: bw, h: bh, r: 1.6, y: by, z: deep - 0.9, soft: 0.3 }, ...rounded({ w: bw - 0.3, h: bh - 0.3, r: 1.5, y: by, z: deep - 0.45 }, 0.45, 0.45)], { capBack: false }), shell));
    const ribs = [];
    for (let i = 0; i < 9; i++) for (const x of [-1, 1]) ribs.push({ geometry: slab(bw * 0.3, 0.2, 0.06, 0.08, 0.03, 0), matrix: at(x * bw * 0.32, by + bh / 2 - 1.5 - i * 0.42, deep + 0.002) });
    rear.add(mesh(plate(bw * 0.31, 3.8, 0.1), VOID(), -bw * 0.32, by + bh / 2 - 3.2, deep + 0.005, true), mesh(plate(bw * 0.31, 3.8, 0.1), VOID(), bw * 0.32, by + bh / 2 - 3.2, deep + 0.005, true), mesh(merge(ribs), shell));
    const edge = plastic("#1c1c1e", 0.4), row = -h * 0.08 - bh / 2 + 1.5;
    ["wide", "wide", "usb", "round"].forEach((kind, i) => rear.add(socket(kind, edge, 6.6 + i * 2.05, row, deep)));
    rear.add(socket("power", edge, -8, row, deep));
    // The plate that holds the neck, with its four screws.
    rear.add(mesh(slab(9, 9, 0.5, 0.7, 0.12, 0), leg, 0, hy, deep - 0.01));
    for (const x of [-1, 1]) for (const y of [-1, 1]) rear.add(mesh(turned([[0.32, 0], [0.32, 0.06], [0.26, 0.09], [0.16, 0.09], [0.12, 0.03], [0, 0.03]], 24), metal("#77787c", 0.35), x * 3.5, hy + y * 3.5, deep + 0.49));
    rear.add(sideways(mesh(rod(1.35, 4.4, 0.1), leg), 0, hy, deep + 1.5));
    const [, hyw, hzw] = placed(head, 0, hy, -t - deep - 1.5), zc = hzw - 1.35, { foot } = spec, z0 = spec.footZ ?? zc + foot.h * 0.32;
    root.add(upright(mesh(hull([{ w: 7.4, h: 3.4, r: 1.2, z: foot.t - 0.03 }, { w: 6, h: 1.9, r: 0.9, z: foot.t + 2.2, soft: 0.5 }, { w: 6, h: 1.9, r: 0.9, z: hyw + 1.6 }, ...rounded({ w: 6, h: 1.9, r: 0.9, z: hyw + 1.6 }, 0.3, 0.3).slice(1)], { capBack: false, steps: 14 }), leg), 0, 0.08, zc));
    root.add(upright(mesh(slab(foot.w, foot.h, foot.t, foot.r, [0.22, 0.2], [0.1, 0.1], { steps: 40, flow: 2.2 }), leg), 0, 0.08, z0), upright(mesh(slab(foot.w - 1.4, foot.h - 1.4, 0.1, foot.r - 0.7, 0, 0, { steps: 30 }), rubber()), 0, 0, z0));
    return { group: root, display, size: [sw, sh], points: () => corners(head, w, h, -t - deep, 0, { w: foot.w, back: z0 - foot.h / 2, front: z0 + foot.h / 2 }) };
  },

  /** A model-maker's monitor: only shapes, one colour. */
  clay(spec, finish, shared, { aspect }) {
    const root = new THREE.Group(), head = new THREE.Group(), mud = clay(finish.body);
    const { w, t, r, bezel: b, lift, foot } = spec, sw = w - b * 2, sh = sw / aspect, h = sh + b * 2, sr = spec.screenRound;
    head.position.set(0, lift + h / 2, spec.z ?? 1.6);
    root.add(head);
    const deep = 0.22;
    head.add(mesh(solid(outline(w, h, r, { steps: 22 }), t, 0.35, [0.9, 0.8], [{ points: outline(sw + 0.16, sh + 0.16, sr + 0.08, { steps: 16 }), round: 0.1, blind: deep }]), mud, 0, 0, -t));
    head.add(mesh(plate(sw + 0.3, sh + 0.3, sr), clay("#0c0c0d"), 0, 0, -deep, true));
    const display = mesh(plate(sw, sh, sr, { steps: 16 }), screen(shared.glass, [w, h], { matte: spec.matteScreen }), 0, 0, -deep + 0.012, true);
    head.add(display);
    const zc = head.position.z - t - 0.9, top = lift + h * 0.46;
    root.add(upright(mesh(hull([{ w: 8, h: 2.9, r: 1.4, z: foot.t - 0.4 }, { w: 6.6, h: 2.3, r: 1.1, z: foot.t + 0.9, soft: 0.5 }, { w: 6.6, h: 2.3, r: 1.1, z: top - 0.6 }, ...rounded({ w: 6.6, h: 2.3, r: 1.1, z: top - 0.6 }, 0.6, 0.6).slice(1)], { capBack: false, steps: 16 }), mud), 0, 0, zc));
    const z0 = zc + foot.h * 0.27;
    root.add(upright(mesh(slab(foot.w, foot.h, foot.t, foot.r, [0.45, 0.45], [0.2, 0.2], { steps: 24, edgeSteps: 10 }), mud), 0, 0, z0));
    return { group: root, display, size: [sw, sh], points: () => corners(head, w, h, -t, 0, { w: foot.w, back: z0 - foot.h / 2, front: z0 + foot.h / 2 }) };
  },

  /** A big flat screen in a thin metal rim or a wooden frame. */
  tv(spec, finish, shared, { aspect }) {
    const root = new THREE.Group(), head = new THREE.Group(), dark = grained(plastic("#141416", 0.6)), rail = metal(finish.metal ?? finish.body, 0.36);
    const wood = finish.wood, face = wood ? 1.5 : 0.28, deep = wood ? 3.4 : 2.6, inset = wood ? 0.45 : 0.06;
    const { w, t, bezel: b, lift } = spec, gw = w - face * 2, sw = gw - b * 2, sh = sw / aspect, gh = sh + b * 2, h = gh + face * 2;
    head.position.set(0, lift + h / 2, spec.z ?? 0.8);
    root.add(head);
    const display = picture(head, spec, shared, { w: gw, h: gh, sw, sh, r: 0.15, rim: 0, tint: "#030304" });
    for (const child of head.children) child.position.z -= inset;
    head.add(mesh(slab(gw + 0.02, gh + 0.02, t, 0.1, 0, 0.1), dark, 0, 0, -inset - t - 0.02));
    // The rim: four bars with mitred corners.
    const material = wood ? oak(finish.body) : rail;
    const bar = (long) => {
      const s = Math.SQRT1_2, o = [[-long / 2, 0], [long / 2, 0], [long / 2 - face, face], [-long / 2 + face, face]], q = [[0, -1], [s, s], [0, 1], [-s, s]];
      const points = o.flatMap(([x, y], i) => { const a = q[(i + 3) % 4], c = q[i]; return [[x, y, ...a], [x, y, ...c]]; });
      const bevel = wood ? 0.09 : 0.03;
      return loft(points, slabProfile(deep, bevel, bevel, 5));
    };
    for (const [long, off, turn] of [[w, h / 2, 0], [h, w / 2, 90], [w, h / 2, 180], [h, w / 2, 270]]) {
      const a = turn * RAD;
      const m = new THREE.Mesh(bar(long), material); m.rotation.z = a; m.position.set(sin(a) * off, -cos(a) * off, -deep); head.add(m);
    }
    const rear = behind(-deep), box = 2.6, bh = h * 0.62, by = -h * 0.13;
    head.add(rear);
    rear.add(mesh(slab(gw - 0.2, gh - 0.2, 0.3, 0.3, 0.08, 0), dark, 0, 0, -0.32));
    rear.add(mesh(hull([{ w: w * 0.8, h: bh, r: 2, y: by, z: -0.1 }, { w: w * 0.76, h: bh - 3, r: 2, y: by, z: box - 0.7, soft: 0.25 }, ...rounded({ w: w * 0.758, h: bh - 3.2, r: 2, y: by, z: box - 0.5 }, 0.5, 0.5)], { capBack: false }), dark));
    const ribs = [];
    for (let i = 0; i < 84; i++) ribs.push({ geometry: slab(0.42, 2.6, 0.08, 0.12, 0.03, 0), matrix: at((i - 41.5) * 0.86, by + bh / 2 - 4, box + 0.004) });
    rear.add(mesh(plate(72.5, 2.6, 0.1), VOID(), 0, by + bh / 2 - 4, box + 0.006, true), mesh(merge(ribs), dark));
    const edge = plastic("#232326", 0.4);
    ["wide", "wide", "wide", "usb", "round", "round"].forEach((kind, i) => rear.add(socket(kind, edge, 22 + i * 2.4, by - bh / 2 + 5, box)));
    rear.add(socket("power", edge, -30, by - bh / 2 + 5, box));
    for (const x of [-1, 1]) for (const y of [-1, 1]) rear.add(mesh(turned([[0.55, 0], [0.55, 0.05], [0.45, 0.08], [0.3, 0.08], [0.3, 0.02], [0, 0.02]], 32), metal("#606166", 0.4), x * 15, by + y * 10, box));
    // Feet: one bent bar on each side, shaped like a tent.
    const { foot } = spec, slope = foot.slope, l = 1 - cos(slope * RAD), toe = 1.5, back = head.position.z - deep / 2, y0 = 0.1;
    const arm = (lift + 0.2 - foot.t - y0 - 1.2 * l - foot.bend * l) / sin(slope * RAD);
    const way = track([0, y0], 0, [["go", toe], ["turn", 1.2, slope], ["go", arm], ["turn", foot.bend, -2 * slope], ["go", arm], ["turn", 1.2, slope], ["go", toe]]), half = way.end[0] / 2;
    const leg = bent(slab(foot.w, way.length, foot.t, 0.3, 0.07, 0.07), way, [1, 2, 0], (u, v, c) => [c, v, half - u], way.length / 2);
    for (const x of [-1, 1]) {
      const from = x * (w / 2 - foot.in);
      root.add(mesh(leg, rail, from, 0, back));
      for (const z of [-1, 1]) root.add(upright(mesh(slab(foot.w - 0.4, toe - 0.2, y0, 0.25, 0, 0), rubber()), from, 0, back + z * (half - toe / 2 - 0.05)));
    }
    return { group: root, display, size: [sw, sh], points: () => corners(head, w, h, -deep - box, 0, { w: w - foot.in * 2 + 2, back: back - half, front: back + half }) };
  },

  /** A computer from when screens were tubes: a plastic box, a bulging picture deep in its frame, a disk slot and a keyboard. */
  retro(spec, finish, shared, { plan }) {
    const root = new THREE.Group(), box = new THREE.Group(), clear = finish.clear;
    const shellOf = (tint, extra) => grained(plastic(tint, 0.52, extra), 0.1, 0.032);
    const shell = shellOf(finish.body), dim = shellOf((!plan?.color && finish.frame) || blend(finish.body, "#000000", 0.14)), dusk = plastic(blend(finish.body, "#0a0806", 0.82), 0.8);
    const { w: W, h: H, feet, tube } = spec, [sw, sh] = tube.size, yc = H / 2 - tube.top - tube.open[1] / 2, low = -H / 2 + (H - tube.top - tube.open[1]) / 2 - 0.1;
    box.position.set(0, feet + H / 2, spec.z);
    root.add(box);

    // The front: one thick frame with real openings for the tube, the disk drive, the switch and the loudspeaker.
    const thick = 8.2, driveX = W / 2 - 7.4, keyX = driveX - 7.9, slitX = -W / 2 + 7.6, slits = 6;
    const opening = shifted(outline(...tube.open, 2, { steps: 14 }), 0, yc), drive = shifted(outline(10.6, 3, 0.35), driveX, low), key = shifted(outline(2, 1.25, 0.25), keyX, low + 0.55);
    const slit = (i) => shifted(outline(10.4, 0.26, 0.13, { steps: 6 }), slitX, low + (i - (slits - 1) / 2) * 0.66);
    const front = solid(outline(W, H, 1.5, { steps: 16 }), thick, 0.55, 0.16, [
      { points: opening, round: 0.4, blind: 0.6 }, { points: drive, round: 0.09, blind: 0.35 }, { points: key, round: 0.07, blind: 0.3 },
      ...Array.from({ length: slits }, (_, i) => ({ points: slit(i), round: 0.05, blind: 0.4 })),
    ]);
    box.add(mesh(front, shell, 0, 0, -thick));
    box.add(mesh(whole(...Array.from({ length: slits }, (_, i) => face(slit(i), [], -0.4))), dusk));

    // The tube and the bevel that leads down to it. Everything follows the bulge of the glass.
    const bulge = (x, y) => tube.deep + Math.sqrt(max(tube.R ** 2 - x * x - (y - yc) ** 2, 0)) - tube.R, inner = [sw + 0.9, sh + 0.9];
    box.add(mesh(hull([
      { w: tube.open[0], h: tube.open[1], r: 2, y: yc, z: -0.6 },
      { w: inner[0], h: inner[1], r: 1.6, y: yc, z: (x, y) => bulge(x, y) + 0.3, soft: 0.12 },
      { w: inner[0] - 0.16, h: inner[1] - 0.16, r: 1.5, y: yc, z: (x, y) => bulge(x, y) - 0.4 },
    ], { capBack: false, capFront: false, steps: 14, more: 14 }), dim));
    // Black glass around the picture, then the picture itself.
    box.add(mesh(hull([{ w: inner[0], h: inner[1], r: 1.6, y: yc, z: bulge }, { w: sw - 0.2, h: sh - 0.2, r: 1.2, y: yc, z: (x, y) => bulge(x, y) - 0.02 }], { capBack: false, capFront: false, steps: 14, more: 14 }), glass("#0a0b0a", null, null, { roughness: 0.05 })));
    const display = mesh(dome(dense(outline(sw, sh, 1.25, { steps: 14 })), sw, sh, tube.R), screen(shared.glass, [sw, sh], { roughness: 0.05 }), 0, yc, tube.deep, true);
    display.material.userData.screen.uTube.value = 1;
    box.add(display);

    // Disk drive: a slot with a notch for the finger, a push button and a light.
    const corner = ["turn", 0.1, 90], notch = track([-4.5, -0.24], 0, [["go", 3.2], ["turn", 0.28, -75], ["turn", 0.28, 75], ["go", 1.52], ["turn", 0.28, 75], ["turn", 0.28, -75], ["go", 3.2], corner, ["go", 0.3], corner, ["go", 9.08], corner, ["go", 0.3], corner]);
    const slot = [...new Set([0, ...notch.cuts])].map((d) => { const [u, v, a] = notch.at(d); return [u, v, sin(a), -cos(a)]; });
    const mouth = shifted(slot, driveX, low + 0.42), plateZ = -0.35;
    box.add(mesh(face(drive, [grown(mouth, 0.05)], plateZ), dim));
    box.add(mesh(loft(mouth, holeProfile(0.9, 0.05).map(([o, z, a, b]) => [o, z + plateZ - 0.9, a, b]), { capBack: false, capFront: false }), dusk));
    box.add(mesh(face(grown(mouth, 0.2), [], plateZ - 0.9), VOID()), mesh(slab(9, 0.1, 0.05, 0.04, 0.02, 0), dusk, driveX, low + 0.42, plateZ - 0.5));
    box.add(mesh(slab(1.7, 0.5, 0.26, 0.1, 0.07, 0), shell, driveX + 3.9, low - 0.85, plateZ), mesh(slab(0.5, 0.2, 0.05, 0.05, 0.02, 0), glass(finish.lamp ?? "#7a2a12", null, null, { roughness: 0.2 }), driveX + 2.4, low - 0.85, plateZ));
    // Power: a push switch in its own hollow and a small green light under it.
    box.add(mesh(face(key, [], -0.3), dusk), mesh(slab(1.82, 1.07, 0.42, 0.2, 0.1, 0), dim, keyX, low + 0.55, -0.3));
    box.add(mesh(slab(0.72, 0.34, 0.03, 0.1, 0.02, 0), dusk, keyX, low - 0.85, -0.005), mesh(slab(0.56, 0.18, 0.02, 0.06, 0.01, 0), glow(finish.led ?? "#59ff7a", 1.5), keyX, low - 0.85, 0.022, true));

    // The back half gets smaller like the tube inside it.
    const D = spec.d, [rw, rh] = spec.back, ry = -H / 2 + 1.4 + rh / 2, straight = -spec.straight;
    const rearHull = (by) => hull([
      ...rounded({ w: rw - by * 2, h: rh - by * 2, r: 1.6, y: ry, z: -D + 0.9 + by }, 0.9, -0.9).reverse(),
      { w: W - 0.5 - by * 2, h: H - 0.5 - by * 2, r: 1.5, z: straight, soft: 0.24 },
      { w: W - 0.5 - by * 2, h: H - 0.5 - by * 2, r: 1.5, z: -thick - 0.34 },
      { w: W - 0.8 - by * 2, h: H - 0.8 - by * 2, r: 1.4, z: -thick - 0.26, hard: true },
      { w: W - 0.8 - by * 2, h: H - 0.8 - by * 2, r: 1.4, z: -thick + 0.05 },
    ], { capFront: false, steps: 14 });
    if (clear) {
      const skin = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(clear), roughness: 0.34, clearcoat: 0.3, clearcoatRoughness: 0.12, transparent: true, opacity: 0.68 });
      const out = mesh(rearHull(0), skin); out.userData.castShadow = false;
      box.add(out, mesh(rearHull(0.7), plastic(finish.core ?? "#d8dcdc", 0.6)));
    } else box.add(mesh(rearHull(0), shell));
    const outside = clear ? plastic(blend(clear, "#ffffff", 0.05), 0.3) : shell;

    // Louvres on top, on both sides and on the back: ribs over a dark bed.
    const louvre = (n, pitch, long, place) => {
      const g = new THREE.Group(), ribs = Array.from({ length: n + 1 }, (_, i) => ({ geometry: slab(pitch * 0.5, long, 0.1, 0.1, 0.05, 0), matrix: at((i - n / 2) * pitch, 0, 0) }));
      g.add(mesh(plate(n * pitch, long - 0.1, 0.05), VOID(), 0, 0, 0.006, true), mesh(merge(ribs), outside));
      place(g); box.add(g);
    };
    const vz = (straight - thick) / 2 - 0.1, vl = -straight - thick - 2.2;
    louvre(34, 0.72, vl, (g) => { g.rotation.x = -Math.PI / 2; g.position.set(0, H / 2 - 0.25, vz); });
    for (const x of [-1, 1]) louvre(16, 0.72, vl, (g) => { g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -x, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(x, 0, 0))); g.position.set(x * (W / 2 - 0.25), -4.5, vz); });

    const rear = behind(-D); box.add(rear);
    { const g = new THREE.Group(), n = 9, pitch = 0.72, ribs = Array.from({ length: n + 1 }, (_, i) => ({ geometry: slab(rw - 7, pitch * 0.5, 0.1, 0.1, 0.05, 0), matrix: at(0, (i - n / 2) * pitch, 0) }));
      g.add(mesh(plate(rw - 7.1, n * pitch, 0.05), VOID(), 0, 0, 0.006, true), mesh(merge(ribs), outside)); g.position.y = ry + rh / 2 - 6; rear.add(g); }
    // Sockets on their own darker plate.
    const py = ry - rh / 2 + 5, pw = rw - 5, panelTint = finish.panel ?? "#6f6a60";
    const inlet = shifted(outline(2.7, 2, 0.25), -pw / 2 + 2.6, 0), ports = [[-0.9, 3.1], [4.4, 3.9]].map(([x, long]) => shifted(outline(long, 1, 0.42), x, 0.4));
    const board = new THREE.Group(); board.position.set(0, py, 0); rear.add(board);
    board.add(mesh(solid(outline(pw, 5.2, 0.4), 0.42, 0.09, 0, [{ points: inlet, round: 0.05, blind: 0.4 }]), plastic(panelTint, 0.6), 0, 0, -0.02), mesh(face(inlet, [], 0.012), VOID()));
    for (const [x, y] of [[0, 0.42], [-0.62, -0.32], [0.62, -0.32]]) board.add(mesh(slab(0.16, 0.42, 0.34, 0.04, 0.03, 0), metal("#d5d0c0", 0.3), -pw / 2 + 2.6 + x, y, 0.01));
    ports.forEach((points, i) => {
      const [x, long] = [[-0.9, 3.1], [4.4, 3.9]][i], steel = metal("#c9c9c6", 0.35);
      board.add(mesh(slab(long + 1.9, 1.35, 0.06, 0.2, 0.03, 0), steel, x, 0.4, 0.4), mesh(solid(points, 0.5, 0.06, 0, [{ points: grown(points, -0.12), round: 0.03, blind: 0.4 }]), steel, 0, 0, 0.42), mesh(face(grown(points, -0.12), [], 0.6), plastic("#1b1b1d", 0.6)));
      const pins = [];
      for (let r = 0; r < 2; r++) for (let k = 0; k < (i ? 12 : 9) - r; k++) pins.push({ geometry: turned([[0.05, 0], [0.05, 0.004], [0, 0.004]], 12), matrix: at(x + (k - ((i ? 12 : 9) - 1 - r) / 2) * 0.28, 0.55 - r * 0.3, 0.602) });
      board.add(mesh(merge(pins), metal("#d9b45a", 0.35), 0, 0, 0, true));
      for (const side of [-1, 1]) board.add(mesh(turned([[0.26, 0], [0.26, 0.3], [0.2, 0.34], [0.09, 0.34], [0.09, 0.2], [0, 0.2]], 6), steel, x + side * (long / 2 + 0.5), 0.4, 0.44));
    });
    for (let i = 0; i < 3; i++) board.add(mesh(turned([[0.52, 0], [0.52, 0.08], [0.44, 0.1], [0.4, 0.1], [0.4, 0.01], [0, 0.01]], 40), plastic("#1b1b1d", 0.5), -0.6 + i * 1.7, -1.45, 0.4));
    for (const x of [-1, 1]) for (const y of [-1, 1]) board.add(mesh(turned([[0.24, 0], [0.24, 0.04], [0.18, 0.08], [0, 0.09]], 24), metal("#8d8a83", 0.35), x * (pw / 2 - 0.5), y * 2.1, 0.4));
    // A type plate with nothing but grey lines on it.
    rear.add(mesh(plate(6.2, 2.7, 0.15), new THREE.MeshPhysicalMaterial({ roughness: 0.4, map: drawn(1240, 540, (g, w, h) => {
      g.fillStyle = "#cfcfca"; g.fillRect(0, 0, w, h); g.fillStyle = "#3a3a3a";
      [[60, 60, 420, 26], [60, 120, 610, 14], [60, 150, 540, 14], [60, 180, 580, 14], [60, 230, 300, 14], [60, 260, 340, 14]].forEach((r) => g.fillRect(...r));
      for (let x = 60, i = 3; x < 760; i = (i * 37 + 11) % 97) { const b = 3 + (i % 4) * 3; g.fillRect(x, 340, b, 130); x += b + 4 + (i % 3) * 4; }
      g.lineWidth = 6; g.strokeStyle = "#3a3a3a"; g.strokeRect(880, 70, 280, 180); g.fillRect(910, 100, 120, 16); g.fillRect(910, 140, 200, 12); g.fillRect(910, 170, 180, 12);
    }) }), rw / 2 - 5.6, py + 5, 0.006, true));

    for (const x of [-1, 1]) for (const z of [-3.4, -D + 6]) root.add(upright(mesh(turned([[1.15, 0], [1.25, 0.1], [1.25, feet + 0.6], [0, feet + 0.6]], 48), rubber("#1a1918")), x * (z < -9 ? rw / 2 - 3 : W / 2 - 3.2), 0, spec.z + z));

    const front0 = spec.keyboard ? retroKeyboard(root, spec, finish, shell) : spec.z;
    return {
      group: root, display, size: [sw, sh],
      points: () => {
        const out = [];
        for (const x of [-1, 1]) {
          for (const y of [0, feet + H]) out.push([(x * W) / 2, y, spec.z], [(x * W) / 2, y, spec.z + straight]);
          out.push([(x * rw) / 2, feet + 1, spec.z - D], [(x * rw) / 2, feet + H / 2 + ry + rh / 2, spec.z - D]);
          if (spec.keyboard) out.push([(x * spec.keyboard.w) / 2, 0, front0], [(x * spec.keyboard.w) / 2, 1.5, front0]);
        }
        return out;
      },
    };
  },
};

export function desktop(spec, finish, shared, context) {
  return KINDS[spec.kind](spec, finish, shared, context);
}
