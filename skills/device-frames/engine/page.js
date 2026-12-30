/** Runs inside the headless browser: gets source pictures from the script, renders, sends finished pictures back. */
import * as THREE from "./vendor/three.module.js";
import { Stage } from "./stage.js";

class Stream {
  constructor(id, info) {
    Object.assign(this, info, { id, at: -1, average: [0, 0, 0] });
    const texture = this.texture = new THREE.DataTexture(new Uint8Array(info.width * info.height * 4), info.width, info.height, THREE.RGBAFormat);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter; texture.magFilter = THREE.LinearFilter;
    texture.anisotropy = 16;
    this.coming = new Map();
  }
  frameAt(time) {
    const k = Math.max(0, Math.floor(time * this.fps + 1e-4));
    return this.loop ? k % this.count : Math.min(k, this.count - 1);
  }
  fetch(k) {
    if (!this.coming.has(k)) this.coming.set(k, fetch(`/frame/${this.id}/${k}`).then(async (r) => { if (!r.ok) throw new Error(await r.text()); return new Uint8Array(await r.arrayBuffer()); }));
    return this.coming.get(k);
  }
  async show(k) {
    if (k === this.at) return;
    const data = await this.fetch(k);
    for (const old of this.coming.keys()) if (old !== k && old !== k + 1) this.coming.delete(old);
    this.texture.image.data = data; this.texture.needsUpdate = true; this.at = k;
    const sum = [0, 0, 0], step = 4 * Math.max(1, Math.floor((this.width * this.height) / 4096) | 1);
    let n = 0;
    for (let i = 0; i < data.length; i += step, n++) for (let c = 0; c < 3; c++) sum[c] += (data[i + c] / 255) ** 2.2;
    this.average = sum.map((v) => v / n);
  }
}

let stage;
const notes = new Set();
window.start = ({ film, streams, quality }) => {
  const made = Object.fromEntries(Object.entries(streams).map(([id, info]) => [id, new Stream(id, info)]));
  stage = window.stage = new Stage(film, made, quality, (text) => notes.add(text));
  const gl = stage.gl.getContext(), info = gl.getExtension("WEBGL_debug_renderer_info");
  return String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "");
};

async function picture(number) {
  const time = number / stage.film.fps;
  await Promise.all(stage.needs(time).map(([id, k]) => stage.streams[id].show(k)));
  await stage.frame(number);
}
window.run = async (numbers) => {
  let sending = Promise.resolve();
  const buffers = [0, 1].map(() => new Uint8Array(stage.width * stage.height * 4));
  for (let i = 0; i < numbers.length; i++) {
    await picture(numbers[i]);
    if (i + 1 < numbers.length) for (const [id, k] of stage.needs(numbers[i + 1] / stage.film.fps)) if (stage.streams[id].at !== k) stage.streams[id].fetch(k).catch(() => {});
    await sending;
    const buffer = buffers[i % 2];
    await stage.read(buffer);
    // As a Blob: a plain array takes 25 times longer to leave the browser.
    sending = fetch("/out", { method: "POST", body: new Blob([buffer]) }).then(async (r) => { if (!r.ok) throw new Error(await r.text()); });
  }
  await sending;
  const error = stage.gl.getContext().getError();
  if (error) console.warn(`graphics error ${error}`);
  return [...notes];
};
window.ready = true;
