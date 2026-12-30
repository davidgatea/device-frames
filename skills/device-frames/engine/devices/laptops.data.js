const base = { family: "laptop", poses: ["stand", "float"], orientation: "landscape", lid: 108, view: "laptop", screen: [16, 10] };
const usb = (side, ...ys) => ys.map((y) => [side, y, 0.9, 0.3]);

export const LAPTOPS = {
  "laptop-pro": {
    ...base, about: "the serious one: flat metal slab, round corners, black keyboard", size: [31.3, 21.4],
    spec: { w: 31.3, depth: 22.1, base: 1.08, lid: 0.42, r: 1.15, edge: { top: 0.1, bottom: [0.42, 0.5] }, lidEdge: { front: 0.04, back: [0.22, 0.2] }, bezel: [0.72, 0.42, 0.95], screenRound: [0.62, 0.62, 0, 0], keyMargin: 2.3, keyDepth: 11.2, keyTop: 1.5, pad: [13, 7.9, 0.45], speakers: true, ports: [[-1, 7.2, 1.5, 0.42], ...usb(-1, 4.6, 2.9), [1, 7.4, 1.5, 0.42], ...usb(1, 4.8)] },
    finishes: {
      graphite: { body: "#4b4b4e", rough: 0.4, keys: "#0b0b0c" },
      silver: { body: "#c9cacc", rough: 0.4, keys: "#0b0b0c" },
      midnight: { body: "#2a3242", rough: 0.4, keys: "#0a0b0e" },
      copper: { body: "#b87a58", rough: 0.4, keys: "#100d0c" },
    },
  },
  "laptop-air": {
    ...base, about: "thin and light, soft edges, gentle colours", size: [30.4, 20.8],
    spec: { w: 30.4, depth: 21.5, base: 0.74, lid: 0.36, r: 1.25, edge: { top: 0.12, bottom: [0.62, 0.5] }, lidEdge: { front: 0.05, back: [0.3, 0.2] }, bezel: [0.78, 0.5, 0.95], screenRound: [0.62, 0.62, 0, 0], keyMargin: 1.75, keyDepth: 10.9, keyTop: 1.6, pad: [12.4, 7.7, 0.45], ports: usb(-1, 7.2, 5.5) },
    finishes: {
      sky: { body: "#a9bfd2", rough: 0.42, keys: "#0b0c0e" },
      starlight: { body: "#d9cfbf", rough: 0.42, keys: "#0d0c0b" },
      midnight: { body: "#232a37", rough: 0.4, keys: "#0a0b0e" },
      silver: { body: "#cbccce", rough: 0.42, keys: "#0b0b0c" },
      blush: { body: "#d8b0a8", rough: 0.42, keys: "#100c0c" },
    },
  },
  "laptop-edge": {
    ...base, about: "sharp ultrabook: hardly any bezel, keys from edge to edge", size: [29.6, 19.9],
    spec: { w: 29.6, depth: 19.9, base: 0.92, lid: 0.4, r: 0.55, edge: { top: 0.05, bottom: [0.9, 0.55] }, lidEdge: { front: 0.03, back: 0.12 }, lidRound: [0.55, 0.2], bezel: [0.56, 0.36, 0.5], screenRound: 0.12, keyMargin: 0.75, keyDepth: 10.6, keyTop: 1.2, keyGap: 0.1, keyRound: 0.12, pad: [11.2, 6.9, 0.35], scoop: 0, barrel: 0.9, ports: usb(1, 7.4) },
    finishes: {
      platinum: { body: "#d3d4d6", rough: 0.34, deck: "#eceae6", keys: "#f1efeb", well: "#c9c6c0", legend: "#5b5a58", hinge: "#c6c7c9" },
      graphite: { body: "#3b3d41", rough: 0.36, deck: "#141416", keys: "#17171a", well: "#060607" },
      sand: { body: "#cdb79a", rough: 0.36, deck: "#efe6d8", keys: "#f4ecdf", well: "#cfc2ae", legend: "#6b5d49", hinge: "#bda88b" },
    },
  },
  "laptop-work": {
    ...base, about: "black business machine: boxy, matte screen, a coloured dot between the keys", size: [31.5, 21.8],
    spec: { w: 31.5, depth: 22.2, base: 1.25, lid: 0.62, r: 0.42, edge: { top: 0.06, bottom: [0.35, 0.3] }, lidEdge: { front: 0.05, back: 0.12 }, lidRound: [0.42, 0.3], bezel: [0.95, 0.62, 1.35], screenRound: 0, matteScreen: true, plastic: true, keyMargin: 1.6, keyDepth: 11.1, keyTop: 1.7, keyRound: 0.26, keyGap: 0.34, pad: [11.4, 6.2, 0.7], nub: true, barrel: 0.3, twoHinges: true, scoop: 0, ports: [[-1, 7.6, 1.4, 0.6], ...usb(-1, 5.4, 3.8), [1, 7.6, 1.5, 0.62], [1, 5, 1.4, 0.55]] },
    finishes: {
      black: { body: "#161617", rough: 0.56, keys: "#0f0f10", well: "#0a0a0b", accent: "#d0202e" },
      slate: { body: "#4d5257", rough: 0.5, keys: "#17181a", well: "#0e0f10", accent: "#2f7de1" },
      moss: { body: "#3f4a3c", rough: 0.52, keys: "#141613", well: "#0c0d0b", accent: "#e8a13a" },
    },
  },
  "laptop-candy": {
    ...base, about: "chunky, glossy and colourful, very round corners, white keys", size: [30.6, 22],
    spec: { w: 30.6, depth: 22.6, base: 1.7, lid: 0.95, r: 2.9, edge: { top: 0.42, bottom: [0.9, 0.7] }, lidEdge: { front: 0.25, back: [0.75, 0.55] }, lidRound: [2.9, 1.6], rim: 0.62, bezel: [1.55, 1.35, 1.75], screenRound: 0.7, plastic: true, keyMargin: 2.7, keyDepth: 10.6, keyTop: 2.4, keyRound: 0.34, keyGap: 0.36, pad: [8.6, 5.8, 1.1], scoop: 0, barrel: 0.52, barrelSize: 0.95 },
    finishes: {
      tangerine: { body: "#ff6a1f", rough: 0.3, extra: { coat: 0.7 }, keys: "#fff6ee", well: "#d94f0c", legend: "#d94f0c", pad: "#ff8747", hinge: "#ff6a1f" },
      mint: { body: "#5fd0b0", rough: 0.3, extra: { coat: 0.7 }, keys: "#f4fffb", well: "#38a98a", legend: "#2c8f74", pad: "#80dcc2", hinge: "#5fd0b0" },
      lilac: { body: "#b79cf0", rough: 0.3, extra: { coat: 0.7 }, keys: "#fbf8ff", well: "#8e70cf", legend: "#7a5cc0", pad: "#c9b4f5", hinge: "#b79cf0" },
      lemon: { body: "#ffd338", rough: 0.3, extra: { coat: 0.7 }, keys: "#fffbea", well: "#dcae12", legend: "#a57f00", pad: "#ffdf6b", hinge: "#ffd338" },
      snow: { body: "#f1f1ef", rough: 0.3, extra: { coat: 0.7 }, keys: "#ffffff", well: "#cfcfcc", legend: "#77777a", pad: "#fafaf9", hinge: "#e6e6e3" },
    },
  },
  "laptop-play": {
    ...base, about: "gaming machine: dark, angular, glowing keys", size: [35.4, 24],
    spec: { w: 35.4, depth: 24.8, base: 1.55, lid: 0.55, r: 0.5, edge: { top: 0.18, bottom: [0.9, 0.6] }, lidEdge: { front: 0.04, back: [0.5, 0.25] }, lidRound: [0.5, 0.25], bezel: [0.85, 0.5, 1.5], screenRound: 0.08, hingeIn: 2.6, keyMargin: 2.4, keyDepth: 11.4, keyTop: 4.3, keyRound: 0.14, keyGap: 0.32, pad: [12, 6.6, 0.6], scoop: 0, barrel: 0.56, tail: true, ports: [[-1, 4, 1.4, 0.6], ...usb(-1, 2), [1, 4, 1.4, 0.6], [1, 1.6, 1.4, 0.6]] },
    finishes: {
      shadow: { body: "#1b1c20", rough: 0.42, keys: "#08080a", well: "#050506", legend: ["#ff3d6e", "#b14bff", "#3f7bff", "#19d9c5"], backlight: 5 },
      ember: { body: "#232021", rough: 0.42, keys: "#090808", well: "#050505", legend: ["#ff3a1f", "#ff8a1f"], backlight: 5 },
      frost: { body: "#dcdee2", rough: 0.42, keys: "#f2f3f5", well: "#c3c6cc", legend: ["#2f8cff", "#7a5cff"], backlight: 1.6, hinge: "#c9ccd2" },
    },
  },
  "laptop-clay": {
    ...base, about: "a plain model without details, one matte colour, all eyes on the screen", size: [31.3, 21.6],
    spec: { w: 31.3, depth: 22.1, base: 1.1, lid: 0.55, r: 1.3, edge: { top: 0.22, bottom: 0.45 }, lidEdge: { front: 0.2, back: 0.3 }, rim: 0.0, bezel: [0.85, 0.85, 1.0], screenRound: 0.5, keyMargin: 2.3, keyDepth: 11, keyTop: 1.6, keyRound: 0.3, keyGap: 0.36, pad: [13, 7.7, 0.55], scoop: 0, barrel: 0.7 },
    finishes: {
      white: { clay: true, body: "#ebebe8" }, grey: { clay: true, body: "#8f9093" }, black: { clay: true, body: "#1f1f21" }, sand: { clay: true, body: "#d8c3a5" }, blue: { clay: true, body: "#3b62d8" },
    },
  },
};
