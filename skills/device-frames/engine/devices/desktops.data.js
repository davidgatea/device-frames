const base = { family: "desktop", poses: ["stand", "float"], orientation: "landscape", view: "desktop" };

export const DESKTOPS = {
  "desktop-studio": {
    ...base, about: "27 inch metal display, thin black border, stands on a bent metal plate", size: [61.4, 46.3], screen: [16, 9],
    spec: { kind: "studio", w: 61.4, t: 1.9, r: 1.05, bezel: 1.05, lift: 10.8, z: 1.6, stand: { w: 17.6, t: 0.95, front: 8.4, lean: 9, turn: 2.4, r: 0.9, at: 0.5, hole: { w: 5.2, h: 2.5, at: 3.5 } } },
    finishes: {
      silver: { body: "#dcdddf", rough: 0.42, extra: { metalness: 0.86 } },
      graphite: { body: "#4d4e52", rough: 0.44 },
      midnight: { body: "#2c3850", rough: 0.42 },
    },
  },
  "desktop-one": {
    ...base, about: "24 inch all-in-one computer: very thin, coloured, pale border and a chin", size: [54.6, 45.3], screen: [16, 9],
    spec: { kind: "one", w: 54.6, t: 1.15, r: 1.2, bezel: 1.15, chin: 4.3, lift: 9.3, z: 1.2, stand: { w: 14.6, t: 0.55, front: 7.4, lean: 12, turn: 1.7, r: 1.3, at: 0.3, hole: { w: 3, h: 3, at: 3.3 } } },
    finishes: {
      blue: { body: "#3f74b5", chin: "#9cc6f6" },
      green: { body: "#3f8f78", chin: "#93dcc0" },
      pink: { body: "#c9566a", chin: "#fbacb6" },
      yellow: { body: "#dba02c", chin: "#fbd873" },
      orange: { body: "#d96a35", chin: "#fdb48a" },
      purple: { body: "#6f5fae", chin: "#c0b4f3" },
      silver: { body: "#d2d3d6", chin: "#c2c4c9" },
    },
  },
  "desktop-wide": {
    ...base, about: "34 inch ultrawide monitor, gently curved, on a V-shaped metal foot", size: [80.2, 48.9], screen: [43, 18],
    spec: { kind: "wide", w: 81, t: 1.1, r: 0.55, bezel: 0.8, chin: 1.3, R: 165, lift: 13.6, z: 2, foot: { arm: 25, open: 52, w: 2.3, t: 0.85 } },
    finishes: {
      black: { body: "#161618", stand: "#2b2b2e", standRough: 0.42 },
      white: { body: "#e9e9ea", stand: "#d5d6d9", port: "#c9c9cc", rim: 0.3 },
      grey: { body: "#6f7176", stand: "#8d8f94", rim: 0.2 },
    },
  },
  "desktop-slim": {
    ...base, about: "plain 24 inch office monitor: hair-thin border, small chin, flat foot, matte screen", size: [54, 46.8], screen: [16, 9],
    spec: { kind: "slim", w: 54, t: 1, r: 0.4, bezel: 0.72, chin: 2.1, lift: 14.4, z: 3.4, tilt: 2, matteScreen: true, foot: { w: 23, h: 19, t: 0.8, r: 2.2 } },
    finishes: {
      black: { body: "#19191b" },
      white: { body: "#e8e8e8", leg: "#c9cacd" },
      grey: { body: "#8b8d92", leg: "#77797e" },
    },
  },
  "desktop-tv": {
    ...base, about: "55 inch television like a picture frame, on two slim feet", size: [122.6, 76.2], screen: [16, 9],
    spec: { kind: "tv", w: 122.6, t: 1.4, bezel: 0.55, lift: 6.6, foot: { in: 15, w: 2, t: 0.75, slope: 32, bend: 2 } },
    finishes: {
      black: { body: "#2a2a2d" },
      oak: { body: "#c79a63", wood: true, metal: "#2a2a2d" },
      walnut: { body: "#7a5038", wood: true, metal: "#2a2a2d" },
    },
  },
  "desktop-retro": {
    ...base, about: "late-80s computer: plastic box, bulging tube screen, disk slot, keyboard with a curly cable", size: [35, 34.4], screen: [4, 3], adapts: false,
    spec: { kind: "retro", w: 35, h: 33.6, d: 31, feet: 0.8, z: 4, straight: 17, back: [25.5, 23.5], tube: { size: [26.8, 20.1], open: [31, 24.3], top: 2, deep: -1.1, R: 50 }, keyboard: { w: 31.4, d: 13.2, gap: 4.6 } },
    finishes: {
      beige: { body: "#d8ccb0", frame: "#c8bb9d", keys: "#e6ddc6", keysDark: "#aea28a" },
      grey: { body: "#b9bab8", frame: "#a4a6a5", keys: "#dcdcd8", keysDark: "#8f9292", legend: "#2f3131" },
      aqua: { body: "#e9ecea", frame: "#d3d9d7", clear: "#2aa7ad", keys: "#f0f1ef", keysDark: "#58b7bb", legend: "#23484b", cable: "#2aa7ad", panel: "#d5dbda" },
      pink: { body: "#f0b6c0", frame: "#e59fae", keys: "#fbeeee", keysDark: "#e08a9d", legend: "#6b2f3e", panel: "#c98594" },
    },
  },
  "desktop-clay": {
    ...base, about: "monitor without details, one matte colour", size: [58, 45.4], screen: [16, 9],
    spec: { kind: "clay", w: 58, t: 2.8, r: 2, bezel: 1.5, screenRound: 0.7, lift: 11.5, foot: { w: 22, h: 16, t: 1.3, r: 4.5 } },
    finishes: {
      white: { body: "#e9e8e5", clay: true },
      grey: { body: "#a3a4a7", clay: true },
      black: { body: "#29292c", clay: true },
      sand: { body: "#d9c2a0", clay: true },
      blue: { body: "#5f8fd6", clay: true },
    },
  },
};
