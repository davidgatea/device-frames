/**
 * The camera: turns named angles into exact positions for any device and any picture shape, and moves between them.
 * A position is { yaw, pitch, roll, reach (log of the distance), x, y, z (what it looks at), lens, shiftX, shiftY, fx, fy, fz (focus point), dof }.
 */
import * as THREE from "./vendor/three.module.js";
import { EASES } from "./presets.js";

const RAD = Math.PI / 180;
/** Full-frame lens to vertical field of view. Tall pictures use the lens for their long side, so a "50 mm" shot feels alike. */
export const fieldOfView = (lens, aspect) => {
  const long = 2 * Math.atan(18 / lens);
  return aspect >= 1 ? (2 * Math.atan(Math.tan(long / 2) / Math.max(aspect, 1.2))) / RAD : long / RAD * 0.86;
};

function basis(yaw, pitch, roll) {
  const y = yaw * RAD, p = pitch * RAD, r = roll * RAD;
  const back = new THREE.Vector3(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p));
  const right = new THREE.Vector3(Math.cos(y), 0, -Math.sin(y));
  const up = new THREE.Vector3().crossVectors(back, right);
  if (r) { right.applyAxisAngle(back, r); up.applyAxisAngle(back, r); }
  return { back, right, up };
}

/** The distance and the point to look at so that `points` sit in the middle and take `fill` of the picture. */
function frame(points, key, aspect) {
  const { back, right, up } = basis(key.yaw, key.pitch, key.roll);
  const half = Math.tan((fieldOfView(key.lens, aspect) * RAD) / 2);
  const target = points.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(points.length);
  let far = 100;
  const d = new THREE.Vector3();
  for (let round = 0; round < 24; round++) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of points) {
      d.copy(p).sub(target);
      const z = Math.max(far - d.dot(back), 0.5), x = d.dot(right) / z / (half * aspect), y = d.dot(up) / z / half;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    target.addScaledVector(right, ((x0 + x1) / 2) * half * aspect * far).addScaledVector(up, ((y0 + y1) / 2) * half * far);
    const size = Math.max(x1 - x0, y1 - y0) / 2;
    far *= 1 + (size / key.fill - 1) * 0.9;
  }
  return { target, far };
}

/** `scene.points(i)` gives a device's corners at rest, `scene.spot(i, u, v)` a point on its screen. `on` undefined = all devices. */
export function resolve(key, scene, aspect) {
  const all = key.on === undefined ? scene.devices.flatMap((_, i) => scene.points(i)) : scene.points(key.on);
  const { target, far } = frame(all, key, aspect);
  const main = key.on ?? 0;
  const look = key.look ? scene.spot(main, ...key.look) : target;
  const focus = key.focus ? scene.spot(...(key.focus.length === 3 ? key.focus : [main, ...key.focus])) : key.look ? look : scene.spot(main, 0.5, 0.5);
  return {
    yaw: key.yaw, pitch: key.pitch, roll: key.roll, reach: Math.log(far / key.zoom), x: look.x, y: look.y, z: look.z, lens: Math.log(key.lens),
    shiftX: key.shift?.[0] ?? 0, shiftY: key.shift?.[1] ?? 0, fx: focus.x, fy: focus.y, fz: focus.z, dof: key.dof ?? scene.dof,
  };
}

const FIELDS = ["yaw", "pitch", "roll", "reach", "x", "y", "z", "lens", "shiftX", "shiftY", "fx", "fy", "fz", "dof"];

/** Position at time t between resolved keys [{ at, ease, state }]. With `flow` it passes through the middle keys without stopping. */
export function between(keys, t, flow) {
  if (t <= keys[0].at || keys.length === 1) return { ...keys[0].state };
  const last = keys[keys.length - 1];
  if (t >= last.at) return { ...last.state };
  let i = 0;
  while (keys[i + 1].at < t) i++;
  const a = keys[i], b = keys[i + 1], span = b.at - a.at, u = span > 0 ? (t - a.at) / span : 1;
  const out = {};
  if (!flow || keys.length < 3) {
    const e = EASES[b.ease ?? "smooth"](u);
    for (const f of FIELDS) out[f] = a.state[f] + (b.state[f] - a.state[f]) * e;
    return out;
  }
  // Monotone cubic: no overshoot, still at both ends.
  const slope = (f, k) => {
    if (k === 0 || k === keys.length - 1) return 0;
    const p = keys[k - 1], q = keys[k], r = keys[k + 1], h0 = q.at - p.at, h1 = r.at - q.at;
    const d0 = (q.state[f] - p.state[f]) / h0, d1 = (r.state[f] - q.state[f]) / h1;
    return d0 * d1 <= 0 ? 0 : (3 * (h0 + h1)) / ((2 * h1 + h0) / d0 + (h1 + 2 * h0) / d1);
  };
  const u2 = u * u, u3 = u2 * u;
  for (const f of FIELDS) out[f] = (2 * u3 - 3 * u2 + 1) * a.state[f] + (u3 - 2 * u2 + u) * span * slope(f, i) + (3 * u2 - 2 * u3) * b.state[f] + (u3 - u2) * span * slope(f, i + 1);
  return out;
}

const wave = (t, seed) => Math.sin(t * 1.1 + seed) * 0.5 + Math.sin(t * 2.3 + seed * 2.1) * 0.27 + Math.sin(t * 4.1 + seed * 3.7) * 0.1;

/** Adds the breath of a hand and a slow constant drift. `u` runs from -1 to 1 over the shot. */
export function alive(state, t, u, { handheld, drift }) {
  if (drift) { state.yaw += drift * 2.2 * u; state.reach -= drift * 0.035 * u; }
  if (handheld) {
    state.yaw += wave(t, 1) * 0.55 * handheld; state.pitch += wave(t, 5) * 0.4 * handheld; state.roll += wave(t, 9) * 0.35 * handheld;
    state.x += wave(t, 13) * 0.004 * Math.exp(state.reach) * handheld; state.y += wave(t, 17) * 0.004 * Math.exp(state.reach) * handheld;
  }
  return state;
}

/** Puts a three.js camera at a position. `jitter` [x, y] in pixels, `aperture` [x, y] on the lens (unit disc). A point at depth d is blurred over a radius of blur * |1/focus - 1/d| pixels. */
export function place(camera, state, [width, height], jitter = [0, 0], aperture = [0, 0]) {
  const aspect = width / height, far = Math.exp(state.reach), pitch = Math.min(89.9, state.pitch);
  const { back, right, up } = basis(state.yaw, pitch, state.roll);
  const target = new THREE.Vector3(state.x, state.y, state.z), eye = target.clone().addScaledVector(back, far);
  if (eye.y < 0.35) eye.y = 0.35;
  const focus = Math.max(1, eye.clone().sub(new THREE.Vector3(state.fx, state.fy, state.fz)).dot(back));
  const fov = fieldOfView(Math.exp(state.lens), aspect), near = Math.max(0.4, Math.min(far, focus) * 0.06), halfY = Math.tan((fov * RAD) / 2) * near, halfX = halfY * aspect;
  const lens = state.dof * state.dof * 0.055 * focus, ax = aperture[0] * lens, ay = aperture[1] * lens;
  eye.addScaledVector(right, ax).addScaledVector(up, ay);
  const sx = (jitter[0] / width) * 2 * halfX - state.shiftX * 2 * halfX - (ax * near) / focus, sy = (jitter[1] / height) * 2 * halfY - state.shiftY * 2 * halfY - (ay * near) / focus;
  camera.matrixAutoUpdate = false;
  camera.near = near; camera.far = Math.max(1500, far * 12);
  camera.projectionMatrix.makePerspective(-halfX + sx, halfX + sx, halfY + sy, -halfY + sy, near, camera.far, camera.coordinateSystem);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  camera.matrix.makeBasis(right, up, back).setPosition(eye);
  camera.matrixWorld.copy(camera.matrix);
  camera.matrixWorldInverse.copy(camera.matrix).invert();
  camera.matrixWorldNeedsUpdate = false;
  return { focus, eye, back, right, up, blur: lens * (height / 2 / Math.tan((fov * RAD) / 2)) };
}
