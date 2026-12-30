/**
 * Reads a shot file (the JSON a person or Claude writes), fills in every default and checks it.
 * Pure JavaScript, used by the command line (to complain early) and by the page that renders.
 */
import { DEVICES } from "./catalog.js";
import { ANGLES, EASES, IDLES, ENTERS, MOVES, SETS, SIZES } from "./presets.js";

export class ShotError extends Error {}

const distance = (a, b) => {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let last = row[0]++;
    for (let j = 1; j <= b.length; j++) [last, row[j]] = [row[j], Math.min(row[j] + 1, row[j - 1] + 1, last + (a[i - 1] === b[j - 1] ? 0 : 1))];
  }
  return row[b.length];
};
export function pick(what, name, table) {
  if (Object.hasOwn(table, name)) return table[name];
  const names = Object.keys(table), text = String(name).toLowerCase();
  const near = names.filter((n) => n.includes(text) || text.includes(n) || distance(n, text) <= 2).slice(0, 4);
  throw new ShotError(`There is no ${what} "${name}". ${near.length ? `Did you mean ${near.map((n) => `"${n}"`).join(" or ")}? ` : ""}There are: ${names.join(", ")}.`);
}
const known = (where, object, allowed) => {
  for (const key of Object.keys(object)) {
    if (allowed.includes(key) || key === "note") continue;
    const near = allowed.find((a) => distance(a.toLowerCase(), key.toLowerCase()) <= 2);
    throw new ShotError(`${where}: "${key}" is not an option.${near ? ` Did you mean "${near}"?` : ""} Options: ${allowed.join(", ")}.`);
  }
};
const number = (where, value, low, high) => {
  if (typeof value !== "number" || !Number.isFinite(value)) throw new ShotError(`${where} must be a number, not ${JSON.stringify(value)}.`);
  if (value < low || value > high) throw new ShotError(`${where} is ${value}; it can be ${low} to ${high}.`);
  return value;
};

export function sizeOf(size = "wide") {
  if (Object.hasOwn(SIZES, size)) return SIZES[size].px;
  const m = /^(\d+)\s*[x×]\s*(\d+)$/.exec(String(size));
  if (!m) pick("size", size, SIZES);
  const px = [Number(m[1]), Number(m[2])];
  if (px.some((v) => v < 64 || v > 8192)) throw new ShotError(`Size ${size} is out of range (64 to 8192).`);
  return px.map((v) => v - (v % 2));
}

const DEVICE_KEYS = ["model", "finish", "color", "video", "from", "speed", "loop", "at", "fit", "pad", "x", "z", "lift", "turn", "tilt", "roll", "pose", "orientation", "lid", "brightness", "statusBar", "homeBar", "motion", "screenAspect", "scale", "matte"];
const MOTION_KEYS = ["at", "ease", "x", "z", "lift", "turn", "tilt", "roll", "lid", "screen", "scale"];
const CAMERA_KEYS = ["at", "ease", "angle", "yaw", "pitch", "roll", "fill", "zoom", "look", "on", "lens", "shift", "focus", "dof"];
const SHOT_KEYS = ["for", "camera", "devices", "set", "effects", "transition", "transitionFor"];
const FILM_KEYS = ["size", "fps", "duration", "devices", "device", "set", "camera", "effects", "shots", "fadeIn", "fadeOut", "fadeColor", "audio", "volume", "video", "finish"];
export const EFFECTS = {
  dof: [0, 1, 0.18], motionBlur: [0, 1, 0.5], grain: [0, 1, 0.12], vignette: [0, 1, 0.18], bloom: [0, 1, 0.1], reflections: [0, 2, 1],
  glow: [0, 3, 1], handheld: [0, 2, 0], drift: [-3, 3, 0], exposure: [0.2, 3, 1],
};

function effects(where, own = {}, base = {}) {
  known(where, own, [...Object.keys(EFFECTS), "sweep"]);
  const out = { ...base };
  for (const [key, [low, high, normal]] of Object.entries(EFFECTS)) {
    if (own[key] === true) own[key] = key === "motionBlur" ? 0.5 : (high + normal) / 2;
    if (own[key] === false) own[key] = 0;
    out[key] = own[key] === undefined ? base[key] ?? normal : number(`${where}.${key}`, own[key], low, high);
  }
  if (own.sweep !== undefined) {
    const sweeps = own.sweep === true ? [{ at: 0.8 }] : typeof own.sweep === "number" ? [{ at: own.sweep }] : Array.isArray(own.sweep) ? own.sweep.map((s) => (typeof s === "number" ? { at: s } : s)) : own.sweep ? [own.sweep] : [];
    out.sweep = sweeps.map((s) => ({ at: s.at ?? 0.8, for: s.for ?? 1.3, strength: s.strength ?? 0.35 }));
  }
  return out;
}

function setOf(value = "studio") {
  const own = typeof value === "string" ? { name: value } : { ...value };
  if (!own.name) own.name = "studio";
  const set = pick("set", own.name, SETS);
  const { name, note, ...options } = own;
  known(`set "${name}"`, options, Object.keys(set.options));
  return { name, ...Object.fromEntries(Object.entries(set.options).map(([k, v]) => [k, v.default])), ...options };
}

function motionOf(where, value, length) {
  if (!value) return { keys: [], idle: null };
  if (typeof value === "string") value = { enter: value in ENTERS ? value : undefined, idle: value in IDLES ? value : undefined, name: value };
  if (!Array.isArray(value)) {
    if (value.name && !value.enter && !value.idle) pick("device motion", value.name, { ...ENTERS, ...IDLES });
    known(where, value, ["enter", "idle", "name", "for", "at", "amount", "keys"]);
    const enter = value.enter ? pick("entrance", value.enter, ENTERS) : null;
    if (value.idle) pick("idle motion", value.idle, IDLES);
    const span = value.for ?? enter?.for, start = value.at ?? 0;
    const keys = enter ? enter.keys.map((k) => ({ ...k, at: start + k.p * span, relative: true })) : [];
    return { keys: [...keys, ...motionKeys(where, value.keys ?? [])], idle: value.idle ? { name: value.idle, amount: value.amount ?? 1 } : null };
  }
  return { keys: motionKeys(where, value), idle: null };
}
const motionKeys = (where, list) => list.map((key, i) => {
  known(`${where}[${i}]`, key, MOTION_KEYS);
  number(`${where}[${i}].at`, key.at ?? 0, 0, 3600);
  if (key.ease) pick("ease", key.ease, EASES);
  return { at: 0, ...key };
}).sort((a, b) => a.at - b.at);

function deviceOf(where, value, base) {
  const own = typeof value === "string" ? { model: value } : { ...value };
  known(where, own, DEVICE_KEYS);
  const id = own.model ?? "laptop-pro";
  const model = pick("device", id, DEVICES);
  const finish = own.finish ?? Object.keys(model.finishes)[0];
  pick(`finish for ${id}`, finish, model.finishes);
  if (own.orientation && !["portrait", "landscape"].includes(own.orientation)) throw new ShotError(`${where}.orientation is "portrait" or "landscape".`);
  const held = model.family === "phone" || model.family === "tablet";
  if (own.orientation === "portrait" && !held) throw new ShotError(`${where}.orientation: a ${model.family} cannot stand upright. Use a phone or a tablet, or "fit": "cover".`);
  if (own.statusBar && !held) throw new ShotError(`${where}.statusBar is for phones and tablets.`);
  if (own.pose) pick(`pose for ${id}`, own.pose, Object.fromEntries(model.poses.map((p) => [p, p])));
  if (own.fit && !["auto", "cover", "contain", "stretch"].includes(own.fit)) throw new ShotError(`${where}.fit is "auto", "cover", "contain" or "stretch".`);
  if (own.statusBar && !["light", "dark"].includes(own.statusBar)) throw new ShotError(`${where}.statusBar is "light" (white text) or "dark" (black text).`);
  return {
    x: own.x ?? null, z: own.z ?? null, lift: 0, turn: own.turn ?? null, tilt: 0, roll: 0, scale: 1, lid: model.lid ?? 0, brightness: 1, from: 0, speed: 1, loop: false,
    fit: "auto", pad: "#000000", homeBar: Boolean(own.statusBar),
    ...Object.fromEntries(Object.entries(own).filter(([, v]) => v !== undefined && v !== null)),
    model: id, finish, family: model.family,
    pose: own.pose ?? model.poses[0], orientation: own.orientation ?? model.orientation,
    video: own.video ?? null, at: own.at ?? base, start: base,
    motion: motionOf(`${where}.motion`, own.motion),
  };
}

/** Places devices that say nothing about where they stand: one in the middle, more side by side, turned a little inwards. */
function arrange(devices) {
  const widths = devices.map((d) => {
    const m = DEVICES[d.model], lying = d.orientation !== m.orientation;
    return (lying ? m.size[1] : m.size[0]) * d.scale;
  });
  const gap = 5, total = widths.reduce((a, b) => a + b, 0) + gap * (devices.length - 1);
  let left = -total / 2;
  devices.forEach((d, i) => {
    const middle = left + widths[i] / 2, small = d.family === "phone" || d.family === "tablet";
    left += widths[i] + gap;
    d.x ??= devices.length === 1 ? 0 : middle;
    d.z ??= devices.length > 1 && small ? 9 : 0;
    d.turn ??= devices.length === 1 ? 0 : -Math.sign(middle) * Math.min(14, Math.abs(middle) * 0.6);
  });
  return devices;
}

function cameraOf(where, value, length) {
  if (value === undefined) value = "static";
  let move = null;
  if (typeof value === "string") move = { move: value };
  else if (!Array.isArray(value) && value.move) move = value;
  if (move) {
    if (move.move in ANGLES) return { keys: [{ at: 0, ...cameraKey(where, { angle: move.move }) }], flow: false };
    known(where, move, ["move", "angle", "amount", "reverse", "ease", "on", "look", "lens", "dof", "fill"]);
    const preset = pick("camera move", move.move, { ...MOVES, ...ANGLES }), amount = number(`${where}.amount`, move.amount ?? 1, 0, 3);
    const shared = Object.fromEntries(["on", "look", "lens", "dof", "fill"].filter((k) => move[k] !== undefined).map((k) => [k, move[k]]));
    let keys = preset.keys(amount, move.angle).map((k) => ({ ...k, ...shared }));
    if (move.reverse) keys = keys.map((k) => ({ ...k, p: 1 - k.p })).reverse();
    return { keys: keys.map(({ p, ...k }) => ({ ...cameraKey(where, move.ease ? { ...k, ease: move.ease } : k), at: p * length })), flow: Boolean(preset.flow) };
  }
  if (!Array.isArray(value)) value = [value];
  if (value.length > 1) value.forEach((k, i) => { if (i && k.at === undefined) throw new ShotError(`${where}[${i}] needs "at": the second the camera arrives there.`); });
  let flow = false;
  const keys = value.map((k, i) => {
    if (typeof k === "string") k = { angle: k };
    const { flow: through, ...key } = k;
    if (through) flow = true;
    return { at: 0, ...cameraKey(`${where}[${i}]`, key) };
  }).sort((a, b) => a.at - b.at);
  return { keys, flow };
}
function cameraKey(where, key) {
  known(where, key, CAMERA_KEYS);
  const base = key.angle ? pick("camera angle", key.angle, ANGLES) : ANGLES.front;
  if (key.ease) pick("ease", key.ease, EASES);
  const { about, ...angle } = base, out = { lens: 50, roll: 0, zoom: 1, fill: 0.78, ...angle, ...key };
  number(`${where}.lens`, out.lens, 14, 200); number(`${where}.fill`, out.fill, 0.05, 6); number(`${where}.zoom`, out.zoom, 0.1, 20);
  number(`${where}.pitch`, out.pitch, -89, 89.5);
  if (out.look && !(Array.isArray(out.look) && out.look.length === 2)) throw new ShotError(`${where}.look is [across, down] on the screen, each 0 to 1, for example [0.8, 0.3].`);
  return out;
}

/** The whole film with nothing left open. `probe(video)` gives { duration } for the default length. */
export function readFilm(json, probe = () => ({})) {
  if (!json || typeof json !== "object" || Array.isArray(json)) throw new ShotError("The shot file must hold one JSON object.");
  known("shot file", json, FILM_KEYS);
  const raw = { ...json };
  if (raw.device && !raw.devices) raw.devices = [raw.device];
  if (raw.devices && !Array.isArray(raw.devices)) raw.devices = [raw.devices];
  if (!raw.devices && !raw.shots?.some((s) => s.devices)) raw.devices = [{ model: "laptop-pro" }];
  const share = (list) => (list ?? []).map((d) => {
    const own = typeof d === "string" ? { model: d } : { ...d };
    if (raw.video && own.video === undefined) own.video = raw.video;
    if (raw.finish && own.finish === undefined) own.finish = raw.finish;
    return own;
  });
  const size = sizeOf(raw.size), fps = number("fps", raw.fps ?? 60, 1, 120);
  let duration = raw.duration;
  if (duration === undefined && !raw.shots) {
    const lengths = share(raw.devices).filter((d) => d.video).map((d) => (d.at ?? 0) + ((probe(d.video).duration || 0) - (d.from ?? 0)) / (d.speed ?? 1)).filter((v) => v > 0.2);
    duration = lengths.length ? Math.min(30, Math.max(...lengths)) : 6;
  }
  const list = raw.shots ?? [{ for: duration }];
  if (!list.length) throw new ShotError("shots is empty.");
  const base = effects("effects", { ...raw.effects });
  const shots = [];
  let start = 0;
  list.forEach((shot, i) => {
    const where = raw.shots ? `shots[${i}]` : "film";
    known(where, shot, SHOT_KEYS);
    const length = number(`${where}.for`, shot.for ?? 3, 0.05, 600);
    const transition = shot.transition ?? "cut";
    if (!["cut", "fade"].includes(transition)) throw new ShotError(`${where}.transition is "cut" or "fade".`);
    const overlap = i && transition === "fade" ? Math.min(shot.transitionFor ?? 0.5, length, shots[i - 1].length) : 0;
    start -= overlap;
    const devices = arrange(share(shot.devices ?? raw.devices).map((d, j) => deviceOf(`${shot.devices ? where : "device"}${(shot.devices ?? raw.devices).length > 1 ? `[${j}]` : ""}`, d, shot.devices ? start : 0)));
    if (!devices.length) throw new ShotError(`${where} has no device.`);
    const camera = cameraOf(`${where}.camera`, shot.camera ?? raw.camera, length);
    for (const key of camera.keys) if (key.on !== undefined) onIndex(devices, key.on);
    const look = effects(`${where}.effects`, { ...shot.effects }, base);
    if (devices.length > 1 && (shot.effects?.dof ?? raw.effects?.dof) === undefined) look.dof = 0.05; // they stand at different depths, and every screen should be readable
    shots.push({ start, length, overlap, devices, set: setOf(shot.set ?? raw.set), camera, effects: look });
    start += length;
  });
  const total = start;
  if (raw.duration !== undefined && raw.shots && Math.abs(raw.duration - total) > 0.02) throw new ShotError(`duration is ${raw.duration} s but the shots add up to ${total.toFixed(2)} s. Leave duration out.`);
  return { size, fps, duration: total, frames: Math.max(1, Math.round(total * fps)), shots, fadeIn: raw.fadeIn ?? 0, fadeOut: raw.fadeOut ?? 0, fadeColor: raw.fadeColor ?? "#000000", audio: raw.audio ?? null, volume: raw.volume ?? 1 };
}

/** Which device a camera key means: its number (0, 1…), its model or its family. */
export function onIndex(devices, on) {
  if (typeof on === "number" && devices[on]) return on;
  const i = devices.findIndex((d) => d.model === on || d.family === on);
  if (i < 0) throw new ShotError(`"on": ${JSON.stringify(on)} matches no device in the shot. Use ${devices.map((d, j) => `${j} or "${d.family}"`).join(", ")}.`);
  return i;
}
