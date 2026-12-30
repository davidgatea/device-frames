/**
 * Shapes every device is made of. Units are centimetres.
 * outline()  a rounded rectangle whose corners flow like a real product's, with exact normals
 * loft()     sweeps an edge profile around an outline: bodies, frames, glass, buttons, keys
 * plate()    a flat rounded rectangle with texture coordinates: screens, decals
 */
import * as THREE from "./vendor/three.module.js";

const TAU = Math.PI * 2;

/** Points [x, y, nx, ny] counter-clockwise. `r` is one radius or [topLeft, topRight, bottomRight, bottomLeft]. `flow` 2 = circle, 2.6 = soft. */
export function outline(w, h, r = 1, { flow = 2.4, steps = 14 } = {}) {
  const max = Math.min(w, h) / 2;
  const [tl, tr, br, bl] = (Array.isArray(r) ? r : [r, r, r, r]).map((v) => Math.min(Math.max(v, 0), max));
  // A softer curve leaves the straight side earlier, so it needs a larger corner box to look equally round.
  const grow = 1 + (flow - 2) * 0.42;
  const points = [];
  const corner = (cx, cy, sx, sy, radius, from) => {
    const box = Math.min(radius * grow, max);
    if (box < 1e-4) {
      const a = from, b = from + Math.PI / 2;
      points.push([cx, cy, Math.cos(a), Math.sin(a)], [cx, cy, Math.cos(b), Math.sin(b)]);
      return;
    }
    const n = radius >= max * 0.98 ? 2 : flow;
    const edge = n === 2 ? Math.min(radius, max) : box;
    const ox = cx - sx * edge, oy = cy - sy * edge;
    for (let i = 0; i <= steps; i++) {
      const a = from + (i / steps) * (Math.PI / 2);
      const c = Math.cos(a), s = Math.sin(a);
      const x = Math.sign(c) * Math.abs(c) ** (2 / n), y = Math.sign(s) * Math.abs(s) ** (2 / n);
      let nx = Math.sign(c) * Math.abs(x) ** (n - 1), ny = Math.sign(s) * Math.abs(y) ** (n - 1);
      if (i === 0) [nx, ny] = [Math.round(Math.cos(from)), Math.round(Math.sin(from))];
      if (i === steps) [nx, ny] = [Math.round(Math.cos(from + Math.PI / 2)), Math.round(Math.sin(from + Math.PI / 2))];
      const l = Math.hypot(nx, ny) || 1;
      points.push([ox + x * edge, oy + y * edge, nx / l, ny / l]);
    }
  };
  const x = w / 2, y = h / 2;
  corner(x, y, 1, 1, tr, 0);
  corner(-x, y, -1, 1, tl, Math.PI / 2);
  corner(-x, -y, -1, -1, bl, Math.PI);
  corner(x, -y, 1, -1, br, Math.PI * 1.5);
  return points;
}

/** Pieces of an edge profile: `o` is how far outside the outline (negative = inside), `z` the height. */
export const arc = (o, z, r, from, to, steps = 6, rz = r) => {
  const out = [];
  for (let i = 0; i <= steps; i++) {
    const a = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
    const c = Math.cos(a), s = Math.sin(a), l = Math.hypot(c * rz, s * r) || 1;
    out.push([o + r * c, z + rz * s, (c * rz) / l, (s * r) / l]);
  }
  return out;
};
export const line = (o0, z0, o1, z1) => {
  const l = Math.hypot(o1 - o0, z1 - z0) || 1, no = (z1 - z0) / l, nz = -(o1 - o0) / l;
  return [[o0, z0, no, nz], [o1, z1, no, nz]];
};

/** The profile of a slab from z = 0 to z = d. `back`/`front` are the edge radii, `[across, deep]` for an oval edge. */
export function slabProfile(d, front = 0.05, back = front, steps = 6) {
  const [fo, fz] = Array.isArray(front) ? front : [front, front];
  const [bo, bz] = Array.isArray(back) ? back : [back, back];
  const out = [];
  if (bo > 0) out.push(...arc(-bo, bz, bo, -90, 0, steps, bz));
  if (d - fz - bz > 1e-5) out.push(...line(0, bz, 0, d - fz));
  if (fo > 0) out.push(...arc(-fo, d - fz, fo, 0, 90, steps, fz));
  return out;
}

/** Sweeps `profile` around `points`. Closes the ends with flat caps unless told not to. */
export function loft(points, profile, { capBack = true, capFront = true } = {}) {
  const position = [], normal = [], uv = [], index = [];
  const n = points.length, m = profile.length;
  let along = 0;
  const lengths = points.map((p, i) => {
    const q = points[(i + n - 1) % n];
    if (i) along += Math.hypot(p[0] - q[0], p[1] - q[1]);
    return along;
  });
  for (let j = 0; j < m; j++) {
    const [o, z, no, nz] = profile[j];
    for (let i = 0; i <= n; i++) {
      const [x, y, nx, ny] = points[i % n];
      position.push(x + nx * o, y + ny * o, z);
      normal.push(nx * no, ny * no, nz);
      uv.push(i === n ? along : lengths[i], z);
    }
  }
  for (let j = 0; j < m - 1; j++) {
    if (Math.hypot(profile[j][0] - profile[j + 1][0], profile[j][1] - profile[j + 1][1]) < 1e-7) continue;
    for (let i = 0; i < n; i++) {
      const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1;
      index.push(a, b, d, a, d, c);
    }
  }
  const cap = (j, side) => {
    const [o, z] = profile[j], base = position.length / 3;
    position.push(0, 0, z); normal.push(0, 0, side); uv.push(0, 0);
    for (let i = 0; i <= n; i++) {
      const [x, y, nx, ny] = points[i % n];
      position.push(x + nx * o, y + ny * o, z); normal.push(0, 0, side); uv.push(x, y);
    }
    for (let i = 0; i < n; i++) side > 0 ? index.push(base, base + 1 + i, base + 2 + i) : index.push(base, base + 2 + i, base + 1 + i);
  };
  if (capBack) cap(0, -1);
  if (capFront) cap(m - 1, 1);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return geometry;
}

/** A solid rounded slab, lying in the XY plane from z = 0 to z = d. */
export const slab = (w, h, d, r, front = 0.05, back = front, options = {}) =>
  loft(outline(w, h, r, options), slabProfile(d, front, back, options.edgeSteps));

/** A flat rounded rectangle facing +z with uv from bottom-left (0,0) to top-right (1,1). */
export function plate(w, h, r = 0, options = {}) {
  const points = outline(w, h, r, options), n = points.length;
  const position = [0, 0, 0], normal = [0, 0, 1], uv = [0.5, 0.5], index = [];
  for (const [x, y] of points) {
    position.push(x, y, 0); normal.push(0, 0, 1); uv.push(x / w + 0.5, y / h + 0.5);
  }
  for (let i = 0; i < n; i++) index.push(0, 1 + i, 1 + ((i + 1) % n));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return geometry;
}

/** A solid of revolution around z: lens rings, feet, knobs. `profile` as [radius, z] pairs; edges stay hard. */
export function turned(pairs, steps = 64) {
  const profile = [];
  for (let i = 0; i < pairs.length - 1; i++) profile.push(...line(pairs[i][0], pairs[i][1], pairs[i + 1][0], pairs[i + 1][1]));
  const points = Array.from({ length: steps }, (_, i) => {
    const a = (i / steps) * TAU;
    return [0, 0, Math.cos(a), Math.sin(a)];
  });
  return loft(points, profile, { capBack: false, capFront: false });
}

/** Many copies of small geometry as one mesh. `items` = [{ geometry, matrix }]. */
export function merge(items) {
  const position = [], normal = [], uv = [], index = [];
  const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const { geometry, matrix } of items) {
    const base = position.length / 3, p = geometry.attributes.position, q = geometry.attributes.normal, t = geometry.attributes.uv;
    nm.getNormalMatrix(matrix);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(matrix); position.push(v.x, v.y, v.z);
      v.fromBufferAttribute(q, i).applyMatrix3(nm).normalize(); normal.push(v.x, v.y, v.z);
      uv.push(t.getX(i), t.getY(i));
    }
    for (let i = 0; i < geometry.index.count; i++) index.push(base + geometry.index.getX(i));
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  out.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  out.setIndex(index);
  return out;
}

export const at = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, s, s));
