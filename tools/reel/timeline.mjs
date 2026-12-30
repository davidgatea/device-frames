/**
 * The showreel as data. 150 beats a minute at 60 pictures a second: one beat = 24 pictures, one bar = 96. Every cut sits on a beat or half a beat.
 * A shot: { id, a, b (pictures, b excluded), device(s), from (second of the recording at a), set, cam(f, u) with f = picture of the film, u = 0 to 1 through the shot }
 */
import { EASES } from "../../skills/device-frames/engine/presets.js";
export const FPS = 60, BEAT = 24, SIZE = [1920, 1080];
const footage = new URL("../footage/", import.meta.url).pathname;
const V = Object.fromEntries(["landing", "landing-hero", "dashboard", "phone", "tablet", "retro", "rider"].map((n) => [n, `${footage}${n}.mp4`]));
export const mix = (a, b, t) => a + (b - a) * t, clamp = (t) => Math.min(1, Math.max(0, t));
export const part = (f, a, b, ease = "smooth") => (typeof ease === "function" ? ease : EASES[ease])(clamp((f - a) / (b - a)));
const blend = (p, q, t) => {
  const out = {};
  for (const k of Object.keys(q)) out[k] = Array.isArray(q[k]) ? q[k].map((v, i) => mix(p[k][i], v, t)) : k === "zoom" ? Math.exp(mix(Math.log(p[k]), Math.log(q[k]), t)) : mix(p[k], q[k], t);
  return out;
};
const inQuart = (t) => t ** 4, outQuart = (t) => 1 - (1 - t) ** 4;
/** A whip: `edge` in screen widths, over the last pictures of one shot and the first of the next. */
const leave = (f, b, n, x, y = 0) => { const t = inQuart(clamp((f - (b - n)) / n)); return [x * t, y * t]; };
const arrive = (f, a, n, x, y = 0) => { const t = 1 - outQuart(clamp((f - a) / n)); return [x * t, y * t]; };
const plus = (...list) => list.reduce((p, q) => [p[0] + q[0], p[1] + q[1]], [0, 0]);

const UP = 0.078; // room for the prompt line below
// ---------------------------------------------------------------- one laptop, ten places: one camera move from 36 to 384
const FLAT = { yaw: 0, pitch: 18, fill: 0.7, zoom: 2.5, look: [0.5, 0.455], shift: [0, 0], dof: 0 };
const around = (f) => { const t = part(f, 40, 392, (v) => mix(v, EASES.smooth(v), 0.35)); return { yaw: mix(-36, 27, t), pitch: mix(15, 8, t), fill: 0.71, zoom: mix(1, 1.05, t), look: [0.5, 0.72], shift: [0, UP], dof: 0.12 }; };
const opening = (f) => blend(FLAT, around(f), part(f, 34, 104, "glide"));
const hero = { model: "laptop-pro", finish: "silver", video: V["landing-hero"] };
export const PLACES = [
  ["studio", "studio"], ["white", "white"], ["desk", "desk"], ["orange", { name: "colour", color: "#ff5a36" }], ["concrete", "concrete"], ["window", "window"],
  ["podium", { name: "podium", color: "#bfe0cf" }], ["air", "gradient"], ["dusk", "dusk"], ["night", "night"],
];
const START = 96, STRIPS = 312, MODELS = 384;
export const shots = [];
PLACES.forEach(([id, set], i) => {
  const a = i ? START + (i - 1) * BEAT : 0, b = i ? a + BEAT : START;
  shots.push({ id: `place-${id}`, a, b, device: hero, from: a / FPS, set, cam: opening, effects: { motionBlur: 0.6 } });
  shots.push({ id: `strip-${id}`, a: STRIPS, b: MODELS, device: hero, from: STRIPS / FPS, set, cam: around, use: "strips", index: i, effects: { motionBlur: 0.6 } });
});

// ---------------------------------------------------------------- other laptops, half a beat each
const back = (f) => { const t = part(f, 384, 492, "soft"); return { yaw: mix(24, -22, t), pitch: mix(10, 16, t), fill: 0.71, zoom: 1, look: [0.5, 0.72], shift: plus([0, UP], leave(f, 480, 7, -1.5)), dof: 0.1 }; };
[["laptop-air", "sky", "#dfe9f2"], ["laptop-candy", "tangerine", "#ffd9b8"], ["laptop-edge", "sand", "#b98f63"], ["laptop-work", "moss", "#9fae8d"], ["laptop-candy", "lilac", "#7a5bd6"], ["laptop-clay", "blue", "#f1c232"], ["laptop-play", "ember", "#c9341c"], ["laptop-pro", "copper", "#f0d3c2"]]
  .forEach(([model, finish, color], i) => shots.push({ id: `laptop-${i}`, a: MODELS + i * 12, b: MODELS + (i + 1) * 12, device: { model, finish, video: V.landing }, from: 8.6 + (i * 12) / FPS, set: { name: "colour", color }, cam: back, effects: { motionBlur: 0.8 } }));

// ---------------------------------------------------------------- everything else
const app = { video: V.phone, statusBar: "light" };
shots.push({ id: "phone-spin", a: 480, b: 552, device: { model: "phone-pro", finish: "orange", ...app, motion: [{ at: 0, turn: -170 }, { at: 58, turn: 0, ease: "glide" }] }, from: 2.6, set: "night",
  cam: (f) => ({ yaw: mix(-20, -8, part(f, 480, 552, "out")), pitch: 5, fill: 0.8, zoom: mix(0.95, 1.03, part(f, 480, 552, "soft")), look: [0.5, 0.5], shift: plus([0, 0.06], arrive(f, 480, 12, 1.5)), dof: 0.25 }), effects: { motionBlur: 0.9 } });
[["phone-round", "yellow", "#f7c948"], ["phone-air", "blush", "#e58b7b"], ["phone-ultra", "navy", "#3f5fa8"], ["phone-visor", "forest", "#8fb08a"]]
  .forEach(([model, finish, color], i) => shots.push({ id: `phone-${i}`, a: 552 + i * 12, b: 564 + i * 12, device: { model, finish, ...app }, from: 3.8 + (i * 12) / FPS, set: { name: "colour", color },
    cam: (f) => ({ yaw: mix(-30, 30, part(f, 548, 604, "smooth")), pitch: 7, fill: 0.8, zoom: 1.0, look: [0.5, 0.5], shift: plus([0, 0.06], leave(f, 600, 6, 0, 1.6)), dof: 0.1 }), effects: { motionBlur: 0.8 } }));
shots.push({ id: "tablet", a: 600, b: 648, device: { model: "tablet-air", finish: "blue", pose: "flat", video: V.tablet, statusBar: "dark" }, from: 6.5, set: "window",
  cam: (f) => ({ yaw: mix(-6, -30, part(f, 600, 648, "soft")), pitch: mix(78, 40, part(f, 600, 650, "soft")), fill: 0.8, zoom: 1.02 * Math.exp(1.75 * inQuart(clamp((f - 636) / 12))), look: [mix(0.5, 0.47, part(f, 630, 648)), mix(0.5, 0.45, part(f, 630, 648))], shift: plus([0, UP], arrive(f, 600, 11, 0, -1.4)), dof: 0.1 }), effects: { motionBlur: 0.9 } });
shots.push({ id: "monitor", a: 648, b: 696, device: { model: "desktop-one", finish: "orange", video: V.dashboard }, from: 8.8, set: { name: "window", shadow: "leaves" },
  cam: (f) => ({ yaw: mix(26, 14, part(f, 648, 696, "out")), pitch: 7, fill: 0.8, zoom: Math.exp(1.6 * (1 - part(f, 648, 672, outQuart))), look: [mix(0.8, 0.5, part(f, 648, 672, outQuart)), mix(0.4, 0.68, part(f, 648, 672, outQuart))], shift: plus([0, UP], leave(f, 696, 7, 1.5)), dof: 0.15 }), effects: { motionBlur: 0.9 } });
shots.push({ id: "tv", a: 696, b: 720, device: { model: "desktop-tv", finish: "walnut", video: V.landing }, from: 14.6, set: "dusk",
  cam: (f) => ({ yaw: mix(-26, -16, part(f, 696, 720, "out")), pitch: 6, fill: 0.76, zoom: 1, look: [0.5, 0.56], shift: plus([0, UP], arrive(f, 696, 11, -1.5)), dof: 0.1 }), effects: { motionBlur: 0.9 } });
shots.push({ id: "retro", a: 720, b: 768, device: { model: "desktop-retro", finish: "beige", video: V.retro, fit: "cover" }, from: 4.6, set: { name: "podium", color: "#8fd3bf" },
  cam: (f) => ({ yaw: mix(34, -24, part(f, 720, 774, "glide")), pitch: 13, fill: 0.8, zoom: mix(1.0, 1.08, part(f, 720, 768, "linear")), look: [0.5, 0.78], shift: [0, UP], dof: 0.12 }), effects: { motionBlur: 0.8 } });

// ---------------------------------------------------------------- slow and close
const line = (a, b, p, q) => (f) => blend(p, q, clamp((f - a) / (b - a)));
shots.push({ id: "close-lens", a: 768, b: 816, device: { model: "phone-pro", finish: "orange", ...app }, from: 1, set: "studio",
  cam: line(768, 816, { yaw: 207, pitch: 7, fill: 0.78, zoom: 4.6, look: [0.7, 0.13], shift: [0, 0], dof: 0.42 }, { yaw: 192, pitch: 11, fill: 0.78, zoom: 4.0, look: [0.66, 0.15], shift: [0, 0], dof: 0.42 }), effects: {} });
shots.push({ id: "close-keys", a: 816, b: 864, device: { model: "laptop-play", finish: "shadow", video: V.landing }, from: 8.4, set: "night",
  cam: line(816, 864, { yaw: -38, pitch: 30, fill: 0.78, zoom: 3.5, look: [0.3, 1.3], shift: [0, 0], dof: 0.33 }, { yaw: -24, pitch: 24, fill: 0.78, zoom: 3.1, look: [0.44, 1.22], shift: [0, 0], dof: 0.33 }), effects: { glow: 1.6 } });
shots.push({ id: "close-retro", a: 864, b: 912, device: { model: "desktop-retro", finish: "beige", video: V.retro, fit: "cover" }, from: 9, set: { name: "podium", color: "#8fd3bf" },
  cam: line(864, 912, { yaw: -30, pitch: 6, fill: 0.8, zoom: 3.3, look: [0.8, 0.5], shift: [0, 0], dof: 0.4 }, { yaw: -22, pitch: 7, fill: 0.8, zoom: 3.0, look: [0.76, 0.52], shift: [0, 0], dof: 0.4 }), effects: {} });
// From the phone in front to the laptop behind it, then back until both are whole: this one becomes the middle of the wall.
const pair = [{ model: "laptop-pro", finish: "graphite", video: V.dashboard, x: -5, z: 0, turn: 8 }, { model: "phone-air", finish: "cream", video: V.rider, statusBar: "light", x: 15, z: 17, turn: -12 }];
const both = (f) => { const t = part(f, 940, 1010); return { on: 1, yaw: mix(9, -4, part(f, 905, 1100, "soft")), pitch: mix(5, 10, t), fill: 0.78, zoom: Math.exp(mix(Math.log(1.35), Math.log(0.6), t)), look: [mix(-0.35, -1.1, t), mix(0.42, 0.62, t)], shift: [0, 0],
  focus: [1, 0.5, 0.45], dof: mix(0.55, 0.12, t) }; };
/** No keys while the focus travels: the engine moves it evenly from one device to the other. */
const rack = (f) => (f > 922 && f < 948 ? null : { ...both(f), focus: f <= 922 ? [1, 0.5, 0.45] : [0, 0.75, 0.5], ...(f === 948 ? { ease: "smooth" } : {}) });
shots.push({ id: "pair", a: 912, b: 1200, devices: pair, froms: [9.4, 5.2], set: { name: "desk", wood: "walnut" }, cam: rack, use: "wall", effects: {} });

// ---------------------------------------------------------------- the wall: every device at least once, all turning together
export const WALL = { from: 960, until: 1200, across: 7 };
const wide = "website dashboard".split(" "), C = (color) => ({ name: "colour", color }), P = (color) => ({ name: "podium", color });
const L = V["landing-hero"], D = V.dashboard, T = V.tablet, R = V.rider, A = V.phone, M = V.retro, B = V.landing;
const tile = (model, finish, video, from, set, extra) => ({ model, finish, video, from, set, extra });
const tiles = [
  tile("laptop-air", "midnight", L, 1, C("#9db7e8")), tile("phone-clay", "sand", A, 2.6, C("#f3e1c7")), tile("desktop-one", "pink", D, 1.5, C("#f6c9d0")), tile("tablet-pro", "silver", T, 6, "desk"), tile("phone-pro", "blue", R, 6, "dusk"), tile("laptop-candy", "mint", B, 8.5, P("#f7b7a3")), tile("desktop-slim", "white", D, 9, "white"),
  tile("phone-round", "pink", A, 3, P("#f2a7b5")), tile("desktop-wide", "black", D, 8, "dusk", { fit: "cover" }), tile("laptop-pro", "midnight", L, 2, "studio"), tile("phone-visor", "coral", R, 5.6, "white"), tile("tablet-clay", "blue", T, 7, C("#ffd34d")), tile("desktop-tv", "oak", B, 8.4, "window"), tile("laptop-edge", "graphite", D, 9, "concrete"),
  tile("tablet-air", "peach", T, 5.8, C("#e96f4a")), tile("laptop-work", "black", B, 8.2, "concrete"), tile("phone-air", "sky", R, 6.2, "gradient"), tile("laptop-candy", "tangerine", L, 0.5, C("#2f6fe4")), tile("phone-ultra", "bronze", A, 2.8, "desk"), tile("desktop-retro", "aqua", M, 4, C("#f28fb1"), { fit: "cover" }), tile("phone-classic", "red", A, 3.4, "white", { fit: "cover" }),
  tile("desktop-clay", "white", D, 2, P("#b9a7f0")), tile("phone-pro", "titanium", A, 2.6, "window"), tile("tablet-mini", "lilac", A, 3, C("#cbb8f5"), { fit: "cover" }), null, tile("laptop-play", "frost", B, 8.6, C("#2fae7b")), tile("phone-clay", "blue", R, 6, C("#f4f0e6")), tile("tablet-wide", "moss", T, 6.4, "concrete"),
  tile("phone-round", "yellow", R, 5.8, C("#1f6f5c")), tile("desktop-one", "blue", L, 1, "desk"), tile("laptop-clay", "sand", L, 3, C("#c65b3a")), tile("phone-visor", "honey", A, 3.2, "dusk"), tile("laptop-air", "blush", B, 8.6, "white"), tile("tablet-classic", "gold", A, 2.4, P("#e7c9a4"), { fit: "cover" }), tile("phone-ultra", "graphite", R, 6.4, "studio"),
  tile("desktop-retro", "pink", M, 7.6, P("#8fd3bf"), { fit: "cover" }), tile("laptop-edge", "platinum", B, 8.8, "gradient"), tile("phone-air", "cream", A, 3, C("#33476b")), tile("desktop-studio", "midnight", D, 9.2, "night"), tile("tablet-pro", "ink", T, 7.2, C("#f0b429")), tile("phone-pro", "orange", R, 6, "white"), tile("laptop-pro", "copper", L, 0.8, "window"),
  tile("phone-round", "lilac", A, 2.6, C("#5a3fb0")), tile("laptop-work", "slate", D, 8.6, "desk"), tile("tablet-air", "purple", T, 6.2, "white"), tile("desktop-tv", "black", M, 8, "studio", { fit: "cover" }), tile("laptop-candy", "lemon", B, 8.4, C("#e4572e")), tile("phone-classic", "gold", A, 2.8, "dusk", { fit: "cover" }), tile("desktop-one", "green", L, 2.4, C("#f3dfb6")),
];
tiles.forEach((t, i) => {
  if (!t) return;
  const column = i % 7, row = Math.floor(i / 7), near = Math.max(Math.abs(column - 3), Math.abs(row - 3)) === 1, small = /phone|mini|classic/.test(t.model) && !t.model.startsWith("laptop"), bar = /phone-|tablet-(mini|classic|air|pro|wide|clay)/.test(t.model);
  shots.push({ id: `tile-${i}`, a: WALL.from, b: WALL.until, device: { model: t.model, finish: t.finish, video: t.video, ...(bar && t.video !== T ? { statusBar: "light" } : {}), ...t.extra }, from: t.from, set: t.set, size: near ? [1280, 720] : [640, 360], use: "wall", index: i, quality: "good",
    cam: (f) => ({ yaw: mix(-30, 26, part(f, 940, 1230, "smooth")), pitch: 10, fill: small ? 0.84 : 0.78, zoom: 1, shift: [0, 0], dof: 0.05 }), effects: {} });
});

// ---------------------------------------------------------------- the prompt line
export const WORDS = [
  [0, "put demo.mp4 in a laptop"], [96, "on white"], [120, "on a desk"], [144, "on orange"], [168, "on concrete"], [192, "by the window"], [216, "on a podium"], [240, "in mid-air"], [264, "at dusk"], [288, "at night"],
  [312, "all ten at once"], [384, "another laptop"], [480, "on a phone"], [552, "any colour"], [600, "on a tablet"], [648, "on a monitor"], [696, "on a tv"], [720, "on an old computer"], [768, "closer"], [950, "now all of them"], [1056, "device frames"],
];
export const FRAMES = 1200;
