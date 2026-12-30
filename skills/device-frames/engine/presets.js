/** Names a person can say: sizes, sets, camera angles, camera moves, device motions, easings. Data only. */

export const SIZES = {
  wide: { px: [1920, 1080], about: "16:9, X, YouTube, sites, slides" },
  classic: { px: [1920, 1440], about: "4:3, large in an X feed" },
  square: { px: [1080, 1080], about: "1:1 feed post" },
  portrait: { px: [1080, 1350], about: "4:5 Instagram feed" },
  story: { px: [1080, 1920], about: "9:16 stories, reels, TikTok, shorts" },
  "4k": { px: [3840, 2160], about: "16:9 in 4K (renders about four times slower)" },
};

const light = { default: "left", about: '"left", "right", "top" or "front": where the main light comes from' };
const strength = { default: 1, about: "0 to 2, how strong the lights are" };
export const SETS = {
  studio: { about: "grey photo studio: soft wall, pale stone tabletop, like a product shoot", options: { color: { default: "#8d8d90", about: "wall colour" }, floor: { default: "#c9c9cb", about: "tabletop colour" }, light, strength } },
  white: { about: "bright white, no visible horizon, soft grey shadow", options: { color: { default: "#f5f5f6", about: "the white; can be a very light tint" }, light, strength } },
  colour: { about: "seamless paper in any colour, floor and wall in one tone", options: { color: { default: "#ff5a36", about: "any colour" }, light, strength } },
  window: { about: "warm late sun on a plaster wall and a desk, with the shadow of a window falling across", options: { shadow: { default: "window", about: '"window" (bars), "blinds" or "leaves" (a blurred plant)' }, color: { default: "#e6dccf", about: "wall colour" }, floor: { default: "#ece3d6", about: "desk colour" }, sun: { default: "#ffe5c6", about: "colour of the sunlight" }, light: { default: "left", about: '"left" or "right": where the window is' }, strength } },
  desk: { about: "a real wooden desk before a bright room out of focus", options: { wood: { default: "oak", about: '"oak", "walnut" or "ash"' }, room: { default: 1, about: "0.2 to 1.3, how bright the room behind is" }, light, strength } },
  concrete: { about: "concrete wall and slab in hard sunlight from the side, architectural", options: { wall: { default: "concrete", about: '"concrete" (cast, with joints) or "plaster"' }, color: { default: "#b6b5b3", about: "tone of wall and slab" }, light: { default: "left", about: '"left" or "right": where the sun is' }, strength } },
  podium: { about: "on a low round plinth, everything in one tone", options: { color: { default: "#e6d5c8", about: "any colour" }, steps: { default: 2, about: "1 to 3 steps" }, light, strength } },
  gradient: { about: "floating before a soft gradient that moves slowly, no floor", options: { colors: { default: ["#ff7a59", "#ffc371", "#8e6bff", "#2f5bff"], about: "list of 2 to 6 colours" }, light, strength } },
  dusk: { about: "warm light from one side, cool from the other, dark hazy backdrop", options: { warm: { default: "#ff8a3c", about: "colour of the first lamp" }, cool: { default: "#3f7bff", about: "colour of the lamp across" }, color: { default: "#15151d", about: "tone of the dark room" }, light: { default: "left", about: '"left" or "right": where the warm lamp is' }, strength } },
  night: { about: "near-black room, glossy floor that mirrors the device, thin light along the edges", options: { color: { default: "#1b1e26", about: "tone of the dark room" }, rim: { default: "#dfe8ff", about: "colour of the light along the edges" }, gloss: { default: 1, about: "0 to 1.5, how much the floor mirrors" }, light, strength } },
};

/**
 * Camera angles. yaw: degrees to the side (minus = camera stands left), pitch: degrees up,
 * fill: how much of the picture the devices take, look: [across, down] point on the screen, zoom: closer than fill, lens: mm.
 */
export const ANGLES = {
  front: { yaw: 0, pitch: 5, fill: 0.78, about: "straight on" },
  "front-tight": { yaw: 0, pitch: 3, fill: 0.98, about: "straight on, the device fills the picture" },
  "front-high": { yaw: 0, pitch: 24, fill: 0.76, about: "straight on, from above eye level" },
  left: { yaw: -30, pitch: 12, fill: 0.78, about: "three-quarter view from the left" },
  right: { yaw: 30, pitch: 12, fill: 0.78, about: "three-quarter view from the right" },
  "far-left": { yaw: -58, pitch: 9, fill: 0.76, about: "almost from the side, shows how thin it is" },
  "far-right": { yaw: 58, pitch: 9, fill: 0.76, about: "almost from the side, shows how thin it is" },
  "low-left": { yaw: -26, pitch: 2, fill: 0.82, lens: 30, about: "heroic: low, wide lens, from the left" },
  "low-right": { yaw: 26, pitch: 2, fill: 0.82, lens: 30, about: "heroic: low, wide lens, from the right" },
  "high-left": { yaw: -34, pitch: 38, fill: 0.78, about: "looking down from the left" },
  "high-right": { yaw: 34, pitch: 38, fill: 0.78, about: "looking down from the right" },
  top: { yaw: 0, pitch: 86, fill: 0.8, about: "bird's eye; for devices lying flat" },
  "close-left": { yaw: -18, pitch: 5, look: [0.22, 0.4], zoom: 2.2, about: "close on the left part of the screen" },
  "close-right": { yaw: 18, pitch: 5, look: [0.78, 0.4], zoom: 2.2, about: "close on the right part of the screen" },
  "close-top": { yaw: -8, pitch: 10, look: [0.5, 0.16], zoom: 2.2, about: "close on the top of the screen" },
  "close-bottom": { yaw: 8, pitch: 8, look: [0.5, 0.82], zoom: 2.2, about: "close on the lower part of the screen" },
  "close-middle": { yaw: 0, pitch: 3, look: [0.5, 0.5], zoom: 2.2, about: "close on the middle of the screen" },
  "macro-left": { yaw: -46, pitch: 10, look: [0.12, 0.3], zoom: 4, dof: 0.5, about: "very close and slanted, strong blur" },
  "macro-right": { yaw: 46, pitch: 10, look: [0.88, 0.3], zoom: 4, dof: 0.5, about: "very close and slanted, strong blur" },
  "back-left": { yaw: -148, pitch: 14, fill: 0.76, about: "from behind, left" },
  "back-right": { yaw: 148, pitch: 14, fill: 0.76, about: "from behind, right" },
  back: { yaw: 180, pitch: 8, fill: 0.76, about: "from behind" },
};

const from = (angle, extra) => ({ angle, ...extra });
/** Camera moves over the whole shot. keys(amount, angle): p = part of the shot, 0 to 1. flow = passes through the middle keys without stopping. */
export const MOVES = {
  static: { about: "does not move", keys: (a, angle = "front") => [{ p: 0, ...from(angle) }] },
  "push-in": { about: "slowly closer", keys: (a, angle = "front") => [{ p: 0, ...from(angle), zoom: 1, ease: "smooth" }, { p: 1, ...from(angle), zoom: 1 + 0.45 * a, ease: "smooth" }] },
  "pull-out": { about: "starts on the screen, ends on the whole device", keys: (a, angle = "front") => [{ p: 0, ...from(angle), look: [0.5, 0.5], zoom: 1 + 0.9 * a }, { p: 1, ...from(angle), zoom: 1, ease: "glide" }] },
  orbit: { about: "around the device, left to right", keys: (a) => [{ p: 0, ...from("left"), yaw: -34 * a }, { p: 1, ...from("right"), yaw: 34 * a, ease: "smooth" }] },
  "angle-to-angle": { about: "three angles, resting on each", keys: () => [{ p: 0, ...from("left") }, { p: 0.16, ...from("left") }, { p: 0.42, ...from("close-right"), ease: "glide" }, { p: 0.6, ...from("close-right") }, { p: 0.88, ...from("front"), ease: "glide" }, { p: 1, ...from("front") }] },
  "glide-right": { about: "close to the screen, travels from left to right along it", keys: (a) => [{ p: 0, ...from("close-left"), yaw: -14 * a }, { p: 1, ...from("close-right"), yaw: 14 * a, ease: "smooth" }] },
  "glide-left": { about: "close to the screen, travels from right to left along it", keys: (a) => [{ p: 0, ...from("close-right"), yaw: 14 * a }, { p: 1, ...from("close-left"), yaw: -14 * a, ease: "smooth" }] },
  "corner-to-full": { about: "starts close on the right edge, opens up to the whole device", keys: () => [{ p: 0, ...from("close-right"), zoom: 2.6 }, { p: 0.3, ...from("close-right"), zoom: 2.5, ease: "linear" }, { p: 1, ...from("front"), ease: "glide" }] },
  "top-down": { about: "from above down to eye level", keys: (a) => [{ p: 0, ...from("front-high"), pitch: 5 + 58 * a }, { p: 1, ...from("front"), ease: "glide" }] },
  rise: { about: "from table height upwards", keys: (a) => [{ p: 0, ...from("front"), pitch: 1 }, { p: 1, ...from("front"), pitch: 1 + 24 * a, ease: "smooth" }] },
  reveal: { about: "from behind the device round to the screen", keys: (a, angle = "right") => [{ p: 0, ...from("back-right") }, { p: 0.72, ...from(angle), ease: "glide" }, { p: 1, ...from(angle), zoom: 1.06, ease: "out" }] },
  vertigo: { about: "comes closer while the lens goes wide: the background stretches", keys: (a, angle = "front") => [{ p: 0, ...from(angle), lens: 95 }, { p: 1, ...from(angle), lens: 95 - 67 * Math.min(1, a), ease: "smooth" }] },
};

/** Entrances: keys relative to where the device ends up. p = part of `for`. */
export const ENTERS = {
  open: { about: "a laptop opens and its screen lights up", for: 1.8, keys: [{ p: 0, lidFrom: 4, screen: 0 }, { p: 0.55, screen: 0 }, { p: 1, lidFrom: null, screen: 1, ease: "glide" }] },
  rise: { about: "comes up from below", for: 1.4, keys: [{ p: 0, lift: -30, tilt: 14 }, { p: 1, lift: 0, tilt: 0, ease: "glide" }] },
  drop: { about: "comes down from above and settles", for: 1.2, keys: [{ p: 0, lift: 34, tilt: -10 }, { p: 1, lift: 0, tilt: 0, ease: "glide" }] },
  spin: { about: "turns once around itself, back first", for: 2.2, keys: [{ p: 0, turn: -200, lift: 1.5 }, { p: 1, turn: 0, lift: 0, ease: "glide" }] },
  "slide-left": { about: "slides in from the left", for: 1.4, keys: [{ p: 0, x: -60, turn: 24 }, { p: 1, x: 0, turn: 0, ease: "glide" }] },
  "slide-right": { about: "slides in from the right", for: 1.4, keys: [{ p: 0, x: 60, turn: -24 }, { p: 1, x: 0, turn: 0, ease: "glide" }] },
  wake: { about: "the screen lights up", for: 0.9, keys: [{ p: 0, screen: 0 }, { p: 1, screen: 1, ease: "smooth" }] },
};
export const IDLES = {
  float: { about: "hovers gently for the whole shot" },
  sway: { about: "turns slowly left and right" },
};

const clamp = (t) => Math.min(1, Math.max(0, t));
/** A CSS-style cubic-bezier. */
const bezier = (x1, y1, x2, y2) => (t) => {
  t = clamp(t);
  if (t === 0 || t === 1) return t;
  const at = (a, b, u) => 3 * a * u * (1 - u) ** 2 + 3 * b * u * u * (1 - u) + u ** 3;
  let low = 0, high = 1;
  for (let i = 0; i < 40; i++) { const mid = (low + high) / 2; at(x1, x2, mid) < t ? (low = mid) : (high = mid); }
  return at(y1, y2, (low + high) / 2);
};
/** How a move gets from one key to the next. */
export const EASES = {
  smooth: (t) => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10); },
  soft: bezier(0.45, 0, 0.55, 1),
  glide: bezier(0.32, 0, 0.08, 1),
  snap: bezier(0.8, 0, 0.1, 1),
  linear: clamp,
  in: bezier(0.55, 0, 1, 0.6),
  out: bezier(0, 0.45, 0.35, 1),
  spring: (t) => { t = clamp(t); return t === 1 ? 1 : 1 - Math.exp(-6 * t) * Math.cos(9 * t) * (1 - t * t); },
};
