/** Laptops. The base lies on the floor (y = 0) with its middle at the origin, the lid turns on the back edge. */
import * as THREE from "../vendor/three.module.js";
import { at, merge, outline, loft, plate, slab, slabProfile, turned } from "../geometry.js";
import { clay, drawn, glass, metal, plastic, rubber, screen } from "../materials.js";

const ROWS = [
  [["esc", 1.5], ..."F1 F2 F3 F4 F5 F6 F7 F8 F9 F10 F11 F12".split(" ").map((k) => [k, 1]), ["", 1]],
  [..."` 1 2 3 4 5 6 7 8 9 0 - =".split(" ").map((k) => [k, 1]), ["delete", 1.5, "right"]],
  [["tab", 1.5, "left"], ..."Q W E R T Y U I O P [ ] \\".split(" ").map((k) => [k, 1])],
  [["caps", 1.78, "left"], ..."A S D F G H J K L ; '".split(" ").map((k) => [k, 1]), ["return", 1.72, "right"]],
  [["shift", 2.3, "left"], ..."Z X C V B N M , . /".split(" ").map((k) => [k, 1]), ["shift", 2.2, "right"]],
  [["fn", 1], ["ctrl", 1], ["alt", 1], ["cmd", 1.25], ["", 5.05], ["cmd", 1.25], ["alt", 1], ["◂", 1], ["▴▾", 1], ["▸", 1]],
];

function keyboard(spec, look, w, d) {
  const group = new THREE.Group();
  const gap = spec.keyGap ?? 0.3, round = spec.keyRound ?? 0.16;
  const units = 14.5, unit = w / units, heights = [spec.shortTop ? 0.62 : 1, 1, 1, 1, 1, 1];
  const row = d / heights.reduce((a, b) => a + b, 0);
  const caps = [], labels = [];
  let y = d / 2;
  ROWS.forEach((keys, r) => {
    const h = heights[r] * row, sum = keys.reduce((a, [, u]) => a + u, 0);
    let x = -w / 2;
    for (const [label, u, side] of keys) {
      const kw = (u * w) / sum;
      caps.push({ geometry: slab(kw - gap, h - gap, 0.13, round, 0.045, 0, { steps: 5, edgeSteps: 3 }), matrix: at(x + kw / 2, y - h / 2, 0) });
      if (label) labels.push({ label, side, x: x + kw / 2, y: y - h / 2, w: kw - gap, h: h - gap });
      x += kw;
    }
    y -= h;
  });
  group.add(new THREE.Mesh(merge(caps), look.keys));
  if (look.legend) {
    const scale = 2600 / w;
    const map = drawn(2600, Math.round(d * scale), (g, W, H) => {
      if (Array.isArray(look.legend)) {
        const across = g.createLinearGradient(0, 0, W, 0);
        look.legend.forEach((c, i, all) => across.addColorStop(i / Math.max(1, all.length - 1), c));
        g.fillStyle = across;
      } else g.fillStyle = look.legend;
      g.textBaseline = "middle";
      for (const k of labels) {
        const cx = (k.x + w / 2) * scale, cy = (d / 2 - k.y) * scale, word = k.label.length > 1;
        g.font = `${word ? 400 : 450} ${(word ? 0.3 : 0.56) * scale * (k.h < 0.9 ? 0.8 : 1)}px -apple-system, "Segoe UI", Inter, Helvetica, Arial, sans-serif`;
        g.textAlign = k.side ?? "center";
        const inset = 0.2 * scale;
        g.fillText(k.label, k.side === "left" ? cx - (k.w / 2) * scale + inset : k.side === "right" ? cx + (k.w / 2) * scale - inset : cx, cy + (k.side ? (k.h / 2) * scale - inset * 1.35 : 0));
      }
    });
    const legends = new THREE.Mesh(plate(w, d), new THREE.MeshPhysicalMaterial({ map, transparent: true, roughness: 0.6, depthWrite: false, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: look.backlight ?? 0.12 }));
    legends.position.z = 0.136;
    legends.userData.noShadow = true;
    group.add(legends);
  }
  return group;
}

/** The raised, vented back end behind the lid of a gaming machine. */
function tail(base, spec, finish, body) {
  const { w, depth } = spec, deep = spec.hingeIn - 0.75;
  const block = new THREE.Mesh(slab(w - 1.6, deep, 0.42, 0.4, 0.12, 0), body);
  block.position.set(0, depth / 2 - deep / 2 - 0.08, spec.base - 0.02);
  base.add(block);
  const fins = [];
  for (const side of [-1, 1]) for (let i = 0; i < 26; i++) fins.push({ geometry: plate(0.14, 0.9, 0.06), matrix: at(side * (w * 0.2 + i * 0.32), depth / 2 + 0.006, spec.base * 0.55, -Math.PI / 2, 0, 0) });
  const vents = new THREE.Mesh(merge(fins), plastic("#050506", 0.9));
  vents.material.side = THREE.DoubleSide; vents.userData.noShadow = true;
  base.add(vents);
  // A line of light under the front edge, in the colours of the keys.
  const colours = drawn(1024, 4, (g, W, H) => {
    const across = g.createLinearGradient(0, 0, W, 0);
    finish.legend.forEach((c, i, all) => across.addColorStop(i / Math.max(1, all.length - 1), c));
    g.fillStyle = across; g.fillRect(0, 0, W, H);
  });
  const strip = new THREE.Mesh(plate(w * 0.86, 0.11, 0.055), new THREE.MeshBasicMaterial({ map: colours, color: new THREE.Color(1.7, 1.7, 1.7) }));
  strip.rotation.x = Math.PI / 2; strip.position.set(0, -depth / 2 - 0.006, spec.base * 0.62);
  strip.userData.noShadow = true;
  base.add(strip);
}

/**
 * spec: w, depth (footprint), base (thickness of the base), lid (thickness of the lid), r (corner radius), edge / lidEdge ([across, deep] rounding),
 *       bezel [top, side, bottom], screenRound, keys {…}; look: the materials' colours (see catalog.js).
 */
export function laptop(spec, finish, shared, { aspect }) {
  const root = new THREE.Group();
  const bare = finish.clay;
  const body = bare ? clay(finish.body) : (spec.plastic ? plastic : metal)(finish.body, finish.rough ?? 0.42, finish.extra);
  const deckMaterial = finish.deck ? plastic(finish.deck, 0.55) : body;
  const dark = bare ? clay(finish.body) : plastic(finish.hinge ?? "#101012", 0.5);
  const { w, depth, r } = spec;
  const [bt, bs, bb] = spec.bezel;
  const sw = w - bs * 2, sh = sw / aspect, lh = sh + bt + bb;
  const feet = spec.feet ?? 0.12, top = feet + spec.base;

  // Base: drawn in XY, laid down so that its back edge points away from the viewer.
  const base = new THREE.Group();
  base.rotation.x = -Math.PI / 2;
  base.position.y = feet;
  root.add(base);
  base.add(new THREE.Mesh(loft(outline(w, depth, r, { steps: 18 }), slabProfile(spec.base, spec.edge?.top ?? 0.08, spec.edge?.bottom ?? [0.5, 0.35], 10)), body));
  if (finish.deck) {
    const deck = new THREE.Mesh(slab(w - 0.24, depth - 0.24, 0.02, r - 0.1, 0.01, 0), deckMaterial);
    deck.position.z = spec.base - 0.012;
    base.add(deck);
  }
  for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const foot = new THREE.Mesh(turned([[0.75, 0], [0.8, 0.08], [0.8, 0.4], [0, 0.4]], 40), bare ? body : rubber());
    foot.position.set(x * (w / 2 - 2.6), y * (depth / 2 - 2.2), -feet);
    base.add(foot);
  }

  // Keyboard, trackpad, speakers.
  const kw = w - (spec.keyMargin ?? 3) * 2, kd = spec.keyDepth ?? 10.4, ky = depth / 2 - (spec.keyTop ?? 1.9) - kd / 2;
  const well = new THREE.Mesh(plate(kw + 0.3, kd + 0.3, 0.32), bare ? body : plastic(finish.well ?? finish.keys ?? "#0c0c0d", 0.8, { specularIntensity: 0.25 }));
  well.position.set(0, ky, spec.base + 0.012);
  base.add(well);
  const keys = keyboard(spec, { keys: bare ? body : plastic(finish.keys ?? "#111113", finish.keyRough ?? 0.6, { specularIntensity: 0.5 }), legend: bare ? null : finish.legend ?? "#f0f0f2", backlight: finish.backlight }, kw, kd);
  keys.position.set(0, ky, spec.base + 0.014);
  base.add(keys);
  const pw = spec.pad?.[0] ?? 13, pd = spec.pad?.[1] ?? 7.8, py = -depth / 2 + (spec.pad?.[2] ?? 0.5) + pd / 2;
  const line = new THREE.Mesh(plate(pw + 0.07, pd + 0.07, 0.5), bare ? body : plastic("#050506", 0.8));
  line.position.set(0, py, spec.base + 0.010);
  const pad = new THREE.Mesh(slab(pw, pd, 0.012, 0.47, 0.006, 0), bare ? body : finish.pad ? plastic(finish.pad, 0.4) : deckMaterial);
  pad.position.set(0, py, spec.base + 0.008);
  base.add(line, pad);
  if (spec.speakers && !bare) {
    const sx = (w / 2 - kw / 2 - 0.15) - 0.9, holes = drawn(128, 1024, (g, W, H) => {
      g.fillStyle = "#000";
      const n = 7, step = W / n;
      for (let y = step / 2; y < H; y += step) for (let i = 0; i < n; i++) { g.beginPath(); g.arc((i + 0.5) * step, y, step * 0.27, 0, 7); g.fill(); }
    });
    for (const side of [-1, 1]) {
      const grille = new THREE.Mesh(plate(sx, sx * 8), new THREE.MeshPhysicalMaterial({ map: holes, transparent: true, roughness: 0.9, depthWrite: false }));
      grille.position.set(side * (kw / 2 + 0.15 + (w / 2 - kw / 2 - 0.15) / 2), ky, spec.base + 0.011);
      grille.userData.noShadow = true;
      base.add(grille);
    }
  }
  if (spec.nub && !bare) {
    const nub = new THREE.Mesh(turned([[0.2, 0], [0.22, 0.2], [0.14, 0.27], [0, 0.27]], 32), rubber(finish.accent ?? "#c8102e"));
    nub.position.set(kw * -0.035, ky - kd * 0.08, spec.base + 0.03);
    base.add(nub);
  }
  // The scoop that lets a finger under the lid.
  const scoop = new THREE.Mesh(slab(spec.scoop ?? 5.6, 0.5, 0.3, [0.02, 0.02, 0.24, 0.24], 0.04, 0.04), bare ? body : metal(finish.scoop ?? "#1b1b1d", 0.55));
  scoop.scale.y = 0.2;
  scoop.position.set(0, -depth / 2 + 0.045, spec.base - 0.297);
  if (spec.scoop !== 0) base.add(scoop);
  // Ports: dark slots a hair outside the side walls.
  if (spec.ports && !bare) {
    for (const [side, y, long, high] of spec.ports) {
      const port = new THREE.Mesh(plate(long, high, high / 2), plastic("#050506", 0.9));
      port.rotation.set(Math.PI / 2, side > 0 ? Math.PI / 2 : -Math.PI / 2, 0, "YXZ");
      port.rotation.order = "XYZ";
      port.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, side, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(side, 0, 0)));
      port.position.set(side * (w / 2 + 0.004), y, spec.base * 0.56);
      base.add(port);
    }
  }

  // Lid: stands on its hinge, screen towards +z.
  const hinge = new THREE.Group();
  hinge.position.set(0, top + (spec.hingeUp ?? 0.02), -depth / 2 + (spec.hingeIn ?? 0.55));
  root.add(hinge);
  const bar = spec.barrelSize ?? 0.44, long = w * (spec.barrel ?? 0.86);
  for (const x of spec.twoHinges ? [-1, 1] : [0]) {
    const barrel = new THREE.Mesh(slab(spec.twoHinges ? w * 0.075 : long, bar, bar, bar / 2, bar / 2, bar / 2, { flow: 2 }), dark);
    barrel.position.set(x * w * 0.36, hinge.position.y + 0.02, hinge.position.z - bar / 2);
    root.add(barrel);
  }
  if (spec.tail) tail(base, spec, finish, body);
  const lid = new THREE.Group();
  lid.position.y = spec.lidGap ?? 0.13;
  hinge.add(lid);
  const [rt, rb] = spec.lidRound ?? [r, r * 0.35];
  const shell = new THREE.Mesh(loft(outline(w, lh, [rt, rt, rb, rb], { steps: 18 }), slabProfile(spec.lid, spec.lidEdge?.front ?? 0.05, spec.lidEdge?.back ?? [0.35, 0.22], 10)), body);
  shell.position.set(0, lh / 2, -spec.lid);
  lid.add(shell);
  const rim = bare ? 0 : spec.rim ?? 0.09;
  const front = new THREE.Mesh(slab(w - rim * 2, lh - rim * 2, 0.03, [rt - rim, rt - rim, Math.max(rb - rim, 0), Math.max(rb - rim, 0)], 0.015, 0, { steps: 18 }), bare ? clay(finish.front ?? "#1a1a1c") : glass(finish.front ?? "#050506", spec.matteScreen ? null : shared.glass, [w, lh], { roughness: spec.matteScreen ? 0.5 : 0.06 }));
  front.position.set(0, lh / 2, -0.012);
  if (!bare) lid.add(front);
  const sr = spec.screenRound ?? [0.55, 0.55, 0, 0];
  const display = new THREE.Mesh(plate(sw, sh, sr, { steps: 16 }), screen(shared.glass, [w, lh], { matte: spec.matteScreen }));
  display.position.set(0, bb + sh / 2, 0.024);
  display.userData.noShadow = true;
  lid.add(display);
  if (!bare) {
    const eye = new THREE.Mesh(turned([[0.13, 0], [0.13, 0.002], [0, 0.002]], 32), glass("#0c1018", null, null, { roughness: 0.15 }));
    eye.position.set(0, lh - bt * 0.5, 0.0195);
    lid.add(eye);
  }

  return {
    group: root,
    display,
    size: [sw, sh],
    height: top + lh,
    lids: true,
    setLid(angle) { hinge.rotation.x = -((angle - 90) * Math.PI) / 180; },
    points(angle) {
      const a = ((angle - 90) * Math.PI) / 180, out = [];
      for (const x of [-w / 2, w / 2]) {
        for (const z of [-depth / 2, depth / 2]) out.push([x, feet, z], [x, top, z]);
        out.push([x, hinge.position.y + Math.cos(a) * lh, hinge.position.z - Math.sin(a) * lh]);
      }
      return out;
    },
  };
}
