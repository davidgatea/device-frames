/** Phones and tablets: measurements in centimetres and finishes. What the fields of `spec` mean is written at the top of handheld.js. */

/** Height of the body for the usual screen shape. */
const tall = (w, [sw, sh], bezel) => {
  const [top, side, bottom] = Array.isArray(bezel) ? bezel : [bezel, bezel, bezel];
  return Math.round((((w - side * 2) * sh) / sw + top + bottom) * 1000) / 1000;
};
const make = (base, about, screen, spec, finishes, extra) => ({ ...base, about, size: [spec.w, tall(spec.w, screen, spec.bezel)], screen, spec, finishes, ...extra });

const phone = { family: "phone", view: "phone", poses: ["stand", "float", "flat", "lean"], orientation: "portrait", bar: { top: 59 / 852, bottom: 34 / 852, time: 0.155 } };
const hole = { top: 50 / 852, bottom: 24 / 852, time: 0.11, right: 0.95 }, square = { top: 50 / 852, bottom: 24 / 852, time: 0.095, right: 0.955 };
const tablet = { family: "tablet", view: "tablet", poses: ["lean", "stand", "float", "flat"], orientation: "landscape", bar: { top: 0.03, bottom: 0.022 } };

const TALL = [9, 19.5];
const CLAY = {
  white: { clay: true, body: "#e9e8e5" },
  grey: { clay: true, body: "#9c9c9e" },
  black: { clay: true, body: "#232325" },
  sand: { clay: true, body: "#d3bfa3" },
  blue: { clay: true, body: "#6d8fc4" },
};

/**
 * bar, besides top and bottom: `time` and `right` say where the middle of the time and the right end of the battery are (parts of the width),
 * `size` is the size of the text (part of the width), `home: false` means there is no line at the bottom.
 */
export const PHONES = {
  "phone-pro": make(phone, "the flagship: flat metal rails, thin even bezel, pill camera, three big lenses", TALL, {
    w: 7.16, d: 0.84, r: 1.34, edge: { front: 0.045, back: 0.045 }, bezel: 0.255, panel: 0.08, ear: [1.3, 0.05, 0.12],
    cut: { pill: [2.02, 0.59], y: 0.56 },
    buttons: [["left", 3.35, 0.78], ["left", 4.75, 1.12], ["left", 6.2, 1.12], ["right", 5.35, 1.8]],
    lines: [["left", 1.95], ["right", 1.95], ["left", -1.95], ["right", -1.95], ["top", 1.75]],
    port: { holes: 5, from: 1.0, step: 0.22, screws: 0.7 },
    islands: [{ x: 2.13, y: 2.13, w: 3.66, h: 3.66, r: 1.02, high: 0.2 }],
    lenses: [{ x: 1.28, y: 1.28, r: 0.78, on: "island" }, { x: 1.28, y: 2.98, r: 0.78, on: "island" }, { x: 2.94, y: 2.13, r: 0.78, on: "island" }],
    flashes: [[2.98, 0.88, 0.25, "island"]], dots: [[3.02, 3.36, 0.21, "island"], [2.38, 3.38, 0.045, "island"]],
  }, {
    titanium: { body: "#a8a094", rough: 0.38, back: "#aaa297", line: "#8b857b" },
    black: { body: "#333335", rough: 0.36, back: "#1e1e20", ring: "#47474a", line: "#1f1f21" },
    white: { body: "#d6d5d2", rough: 0.34, back: "#ecebe7", line: "#dddbd6" },
    orange: { body: "#de7740", rough: 0.4, back: "#de7740", backMetal: true, line: "#dd9469" },
    blue: { body: "#46566f", rough: 0.4, back: "#46566f", backMetal: true, line: "#66758d" },
  }),
  "phone-air": make(phone, "extremely thin, polished rail, one lens in a horizontal camera bar", TALL, {
    w: 7.47, d: 0.56, r: 1.42, edge: { front: [0.07, 0.07], back: [0.07, 0.07] }, bezel: 0.255, panel: 0.1, ear: [1.3, 0.05, 0.12],
    cut: { pill: [2.02, 0.59], y: 0.58 },
    buttons: [["left", 3.5, 0.78], ["left", 5.0, 1.12], ["left", 6.4, 1.12], ["right", 5.5, 1.8]],
    lines: [["left", 2.05], ["right", 2.05], ["left", -2.05], ["right", -2.05]], lineWide: 0.09,
    port: { holes: 4, from: 1.05, step: 0.22, screws: 0.72 },
    islands: [{ x: 3.735, y: 1.66, w: 6.5, h: 2.16, r: 1.08, high: 0.3, edge: [0.2, 0.2] }],
    lenses: [{ x: 1.62, y: 1.66, r: 0.86, up: 0.12, on: "island" }],
    flashes: [[5.98, 1.66, 0.24, "island"]], dots: [[5.3, 1.66, 0.05, "island"]],
  }, {
    sky: { body: "#c9d8e4", rough: 0.14, back: "#cfdde8", line: "#d9e4ec" },
    cream: { body: "#ecdcbf", rough: 0.14, back: "#f0e7d6", line: "#efe5d0" },
    cloud: { body: "#e6e6e4", rough: 0.12, back: "#f1f1ef", line: "#e8e8e6" },
    blush: { body: "#ecc9c2", rough: 0.14, back: "#f1dad5", line: "#efd8d3" },
  }),
  "phone-round": make(phone, "friendly: fully rounded coloured aluminium, two lenses set diagonally", TALL, {
    w: 7.2, d: 0.82, r: 1.42, edge: { front: [0.3, 0.41], back: [0.36, 0.41] }, bezel: 0.36, rim: 0.12, glassEdge: 0.2, panel: 0.26, gloss: true, panelEdge: 0.14, ear: [1.2, 0.05, 0.18],
    cut: { pill: [2.02, 0.59], y: 0.54 },
    buttons: [["left", 3.4, 0.6], ["left", 4.75, 1.05], ["left", 6.1, 1.05], ["right", 5.3, 1.6]],
    lines: [["left", 2.05], ["right", 2.05], ["left", -2.05], ["right", -2.05]],
    port: { holes: 5, from: 1.05, screws: 0.72 },
    islands: [{ x: 2.02, y: 2.02, w: 2.86, h: 2.86, r: 0.98, high: 0.13, edge: [0.1, 0.1] }],
    lenses: [{ x: 1.42, y: 1.42, r: 0.64, on: "island" }, { x: 2.62, y: 2.62, r: 0.64, on: "island" }],
    flashes: [[2.66, 1.4, 0.22, "island"]], dots: [[1.4, 2.64, 0.045, "island"]],
  }, {
    mint: { body: "#93bda8", rough: 0.36, back: "#b4dec8", backRough: 0.3 },
    pink: { body: "#dc9aa6", rough: 0.36, back: "#f7c0ca", backRough: 0.3 },
    yellow: { body: "#e4bd48", rough: 0.36, back: "#f8dc78", backRough: 0.3 },
    lilac: { body: "#a99cc9", rough: 0.36, back: "#cfc2ee", backRough: 0.3 },
    blue: { body: "#6694c4", rough: 0.36, back: "#8cbaea", backRough: 0.3 },
  }),
  "phone-ultra": make(phone, "large and serious: almost square corners, small round camera, separate lens rings on the back", TALL, {
    w: 7.76, d: 0.86, r: 0.46, flow: 2.2, edge: { front: [0.05, 0.05], back: [0.05, 0.05] }, bezel: 0.225, panel: 0.09, ear: [1.4, 0.045, 0.11],
    cut: { hole: 0.2, y: 0.52 },
    buttons: [["right", 4.4, 2.1], ["right", 6.9, 1.25]],
    lines: [["left", 1.5], ["right", 1.5], ["left", -1.5], ["right", -1.5], ["top", -2.6], ["bottom", 2.6]],
    port: { holes: 6, from: 1.15, screws: 0 },
    lenses: [{ x: 1.3, y: 1.45, r: 0.72, up: 0.2 }, { x: 1.3, y: 3.35, r: 0.72, up: 0.2 }, { x: 1.3, y: 5.25, r: 0.72, up: 0.2 }, { x: 3.0, y: 3.35, r: 0.46, up: 0.14, lip: 0.06 }],
    flashes: [[3.0, 1.9, 0.2]], dots: [[3.0, 4.75, 0.16], [3.0, 2.55, 0.045]],
  }, {
    black: { body: "#3a3a3c", rough: 0.4, back: "#1b1b1c", ring: "#3f3f42" },
    graphite: { body: "#77777a", rough: 0.4, back: "#5b5c5f", ring: "#6b6b6e" },
    navy: { body: "#46516a", rough: 0.4, back: "#29324a", ring: "#465069" },
    bronze: { body: "#7c6a58", rough: 0.4, back: "#4b4036", ring: "#75624f" },
  }, { bar: square }),
  "phone-visor": make(phone, "rounded, small round camera, a raised metal band across the two-coloured back", TALL, {
    w: 7.3, d: 0.86, r: 1.3, edge: { front: [0.16, 0.2], back: [0.36, 0.42] }, bezel: 0.27, rim: 0.09, glassEdge: 0.12, panel: 0.3, gloss: true, panelEdge: 0.12, ear: [1.3, 0.045, 0.13],
    cut: { hole: 0.21, y: 0.48 },
    buttons: [["right", 4.35, 1.1], ["right", 6.5, 2.1]],
    lines: [["left", 1.95], ["right", 1.95], ["left", -1.95], ["right", -1.95]],
    port: { holes: 6, from: 1.05 },
    visor: { y: 3.35, h: 2.06, high: 0.24, keep: 0.04, window: [5.7, 1.42] },
    lenses: [{ x: 1.75, y: 3.35, r: 0.62, up: 0.03, lip: 0.05, on: "visor" }, { x: 3.4, y: 3.35, r: 0.62, up: 0.03, lip: 0.05, on: "visor" }],
    flashes: [[5.75, 3.35, 0.22, "visor"]], dots: [[4.95, 3.35, 0.05, "visor"]],
  }, {
    coral: { body: "#c9c4bd", rough: 0.3, back: "#f2ede4", upper: "#ee7a5b", visor: "#d5d0c9", backRough: 0.2 },
    forest: { body: "#8f9a8c", rough: 0.32, back: "#c9d2bf", upper: "#4d6450", visor: "#8f9a8c", backRough: 0.2 },
    ink: { body: "#4a4c52", rough: 0.34, back: "#2a2c31", upper: "#5e636d", visor: "#4a4c52", backRough: 0.24 },
    honey: { body: "#d9bf8c", rough: 0.3, back: "#f3e3c0", upper: "#e3a93f", visor: "#dcc393", backRough: 0.2 },
  }, { bar: hole }),
  "phone-classic": make(phone, "older style: forehead, chin and a round home button, 16:9 screen", [9, 16], {
    w: 6.72, d: 0.72, r: 1.02, edge: { front: [0.26, 0.36], back: [0.36, 0.36] }, bezel: [1.66, 0.42, 1.66], rim: 0.14, glassEdge: 0.16,
    home: 0.56, ear: [1.05, 0.13, 0.82], eye: [-1.02, 0.82, 0.13],
    buttons: [["left", 2.45, 0.5], ["left", 3.75, 0.95], ["left", 5.0, 0.95], ["right", 3.75, 0.95]],
    belts: [1.56, -1.56], lines: [["left", 1.56], ["right", 1.56], ["left", -1.56], ["right", -1.56]],
    port: { holes: 6, from: 0.95, screws: 0.68, w: 0.8 },
    lenses: [{ x: 1.02, y: 0.86, r: 0.47, up: 0.09, lip: 0.06, deep: 0.24 }],
    flashes: [[2.2, 0.86, 0.17]], dots: [[1.72, 0.86, 0.045]],
  }, {
    silver: { body: "#d3d4d6", rough: 0.4, front: "#fbfbfa", ear: "#4a4a4c", homeRing: "#c9cacc", line: "#f0f0ef" },
    black: { body: "#3b3b3e", rough: 0.4, line: "#1f1f21", homeRing: "#2a2a2c" },
    red: { body: "#b2202c", rough: 0.42, front: "#fbfbfa", ear: "#4a4a4c", homeRing: "#cfa9ab", line: "#e8d8d6" },
    gold: { body: "#dfc09a", rough: 0.4, front: "#fbfbfa", ear: "#4a4a4c", homeRing: "#dcc3a0", line: "#f2ebe0" },
  }, { bar: { top: 20 / 667, bottom: 0, time: 0.5, size: 0.033, right: 0.985, home: false } }),
  "phone-clay": make(phone, "a plain matte model without any details", TALL, {
    w: 7.3, d: 0.9, r: 1.36, edge: { front: 0.16, back: 0.2 }, bezel: 0.32, footWide: 3.2,
  }, CLAY),
};

export const TABLETS = {
  "tablet-pro": make(tablet, "13 inch, very thin, flat rails, thin bezel", [4, 3], {
    w: 28.1, d: 0.53, r: 1.75, edge: { front: 0.05, back: 0.05 }, bezel: 0.86, lean: 18, hinge: 0.46, footWide: 9,
    eye: [0, 0.43, 0.11],
    buttons: [["top", -11.2, 1.5], ["top", -8.6, 1.35], ["top", -7.0, 1.35]],
    port: { side: "right", sides: ["right", "left"], holes: 6, from: 5.6, step: 0.3 },
    islands: [{ x: 2.5, y: 2.5, w: 2.9, h: 2.9, r: 0.86, high: 0.12 }],
    lenses: [{ x: 1.92, y: 1.92, r: 0.6, up: 0.09, on: "island" }],
    flashes: [[3.2, 1.86, 0.2, "island"]], dots: [[3.16, 3.16, 0.2, "island"], [1.86, 3.2, 0.045, "island"]],
    pins: [[13.3, -1.9], [14.05, -1.9], [14.8, -1.9]],
  }, {
    graphite: { body: "#58585b", rough: 0.42, ring: "#4a4a4d" },
    silver: { body: "#d0d1d3", rough: 0.42 },
    ink: { body: "#333f55", rough: 0.42 },
  }),
  "tablet-air": make(tablet, "11 inch, coloured aluminium", [4.3, 3], {
    w: 24.8, d: 0.62, r: 1.6, edge: { front: 0.05, back: [0.12, 0.12] }, bezel: 0.95, lean: 18, hinge: 0.46, footWide: 8,
    eye: [0, 0.48, 0.11],
    buttons: [["top", -9.6, 1.5], ["top", -7.2, 1.3], ["top", -5.65, 1.3]],
    port: { side: "right", sides: ["right", "left"], holes: 6, from: 4.6, step: 0.28 },
    lenses: [{ x: 1.75, y: 1.75, r: 0.62, up: 0.1 }], dots: [[2.85, 1.75, 0.045]],
    pins: [[11.65, -1.7], [12.4, -1.7], [13.15, -1.7]],
  }, {
    blue: { body: "#8fb0d4", rough: 0.42 },
    purple: { body: "#b5aad0", rough: 0.42 },
    peach: { body: "#eebfa6", rough: 0.42 },
    grey: { body: "#8d8e92", rough: 0.42 },
  }),
  "tablet-mini": make(tablet, "8.3 inch, held upright in one hand", [2, 3], {
    w: 13.5, d: 0.64, r: 1.45, edge: { front: 0.05, back: [0.12, 0.12] }, bezel: 0.88, lean: 17, hinge: 0.52, footWide: 6,
    eye: [0, 0.44, 0.1],
    buttons: [["top", 4.4, 1.5], ["top", -4.6, 1.2], ["top", -3.0, 1.2]],
    port: { holes: 6, from: 2.6, step: 0.26 },
    lenses: [{ x: 1.65, y: 1.65, r: 0.58, up: 0.1 }], flashes: [[2.75, 1.65, 0.17]], dots: [[1.65, 2.6, 0.045]],
  }, {
    lilac: { body: "#b9b0d6", rough: 0.42 },
    starlight: { body: "#e2d8c8", rough: 0.42 },
    graphite: { body: "#606064", rough: 0.42 },
    rose: { body: "#e6b3b0", rough: 0.42 },
  }, { orientation: "portrait", bar: { top: 0.022, bottom: 0.018, size: 0.0195, right: 0.965, time: 0.06 } }),
  "tablet-classic": make(tablet, "older style: wide bezels and a round home button", [3, 4], {
    w: 16.9, d: 0.75, r: 1.15, edge: { front: [0.1, 0.1], back: [0.7, 0.5] }, bezel: [2.02, 1.02, 2.02], rim: 0.13, lean: 17, hinge: 0.52, footWide: 7,
    across: 0.24, mid: 0.15, home: 0.66, eye: [0, 0.98, 0.12],
    buttons: [["top", 6.3, 1.0], ["right", 2.8, 0.8], ["right", 4.2, 0.8]],
    port: { holes: 14, from: 1.3, step: 0.2, w: 0.8 },
    lenses: [{ x: 1.45, y: 1.45, r: 0.42, up: 0.04, lip: 0.05, deep: 0.3 }], dots: [[8.45, 0.9, 0.05]],
  }, {
    silver: { body: "#d3d4d6", rough: 0.42, front: "#fbfbfa", homeRing: "#cfd0d2" },
    black: { body: "#55565a", rough: 0.42, homeRing: "#2c2c2e" },
    gold: { body: "#e2c6a4", rough: 0.42, front: "#fbfbfa", homeRing: "#dcc3a0" },
  }, { orientation: "portrait", bar: { top: 20 / 1024, bottom: 0, time: 0.5, size: 0.0165, right: 0.99, home: false } }),
  "tablet-wide": make(tablet, "16:10 for films, dark, rounder corners, two lenses in an upright pill", [16, 10], {
    w: 28.4, d: 0.58, r: 2.0, edge: { front: [0.08, 0.08], back: [0.2, 0.2] }, bezel: 0.74, lean: 18, hinge: 0.46, footWide: 9,
    eye: [0, 0.37, 0.1],
    buttons: [["top", -10.6, 1.4], ["top", -8.2, 2.3]],
    port: { side: "right", sides: ["right", "left"], holes: 7, from: 4.4, step: 0.28 },
    islands: [{ x: 2.05, y: 2.7, w: 1.7, h: 3.2, r: 0.85, high: 0.1 }],
    lenses: [{ x: 2.05, y: 1.95, r: 0.52, up: 0.08, on: "island" }, { x: 2.05, y: 3.45, r: 0.52, up: 0.08, on: "island" }],
    flashes: [[2.05, 4.75, 0.17]],
  }, {
    carbon: { body: "#3a3b3e", rough: 0.44, ring: "#4a4b4f" },
    slate: { body: "#4d5b66", rough: 0.44 },
    moss: { body: "#5a6354", rough: 0.44 },
  }),
  "tablet-clay": make(tablet, "a plain matte model without any details", [4, 3], {
    w: 25.4, d: 0.8, r: 1.6, edge: { front: 0.16, back: 0.2 }, bezel: 0.86, lean: 18, hinge: 0.46, footWide: 8,
  }, CLAY),
};
