/** Reads videos and pictures: what they are, and any picture of them as raw pixels in the order the film needs them. */
import { existsSync } from "node:fs";
import { basename, extname } from "node:path";
import { spawnSync } from "node:child_process";
import { ffmpeg, ffmpegPath, Problem } from "./tools.mjs";

const STILL = new Set([".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tif", ".tiff", ".heic", ".avif"]);

const seen = new Map();
/** { file, width, height, duration, fps, still, audio, matrix } */
export function probe(file) {
  if (seen.has(file)) return seen.get(file);
  if (!existsSync(file)) throw new Problem(`There is no file ${file}`);
  const text = spawnSync(ffmpegPath(), ["-hide_banner", "-i", file], { encoding: "utf8" }).stderr;
  const line = text.split("\n").find((l) => /Stream #.*Video:/.test(l));
  if (!line) throw new Problem(`${basename(file)} is not a video or picture that can be read.`);
  const still = STILL.has(extname(file).toLowerCase());
  // The first picture as it will really look: turned upright and with square pixels.
  const first = spawnSync(ffmpegPath(), ["-hide_banner", "-loglevel", "error", "-i", file, "-frames:v", "1", "-vf", "scale=trunc(iw*sar):ih,setsar=1", "-f", "image2pipe", "-c:v", "png", "-"], { maxBuffer: 1 << 28 }).stdout;
  if (!first || first.length < 32) throw new Problem(`${basename(file)} has no readable picture in it.`);
  const width = first.readUInt32BE(16), height = first.readUInt32BE(20);
  const m = /Duration: (\d+):(\d+):([\d.]+)/.exec(text);
  const duration = still ? 0 : m ? m[1] * 3600 + m[2] * 60 + Number(m[3]) : 0;
  const rgb = /Video: (png|gif|bmp|webp)|\b(rgb|bgr|gbr|pal8)/.test(line), tagged = /bt709|bt470bg|smpte170m|bt2020|bt601/.test(line);
  const info = { file, width, height, duration, fps: Number(/([\d.]+) fps/.exec(line)?.[1] ?? 0), still, audio: /Stream #.*Audio:/.test(text), matrix: rgb || tagged ? null : height >= 700 || width >= 1200 ? "bt709" : "bt601" };
  seen.set(file, info);
  return info;
}

export class Source {
  constructor(file, { from = 0, speed = 1, loop = false, fps = 60, limit = 2560 }) {
    const info = probe(file), shrink = Math.min(1, limit / Math.max(info.width, info.height));
    Object.assign(this, { file, from, speed, loop, fps, info });
    this.width = Math.max(2, Math.round(info.width * shrink)); this.height = Math.max(2, Math.round(info.height * shrink));
    if (!info.still && from >= info.duration) throw new Problem(`"from": ${from} is after the end of ${basename(file)} (${info.duration.toFixed(1)} s).`);
    this.count = info.still ? 1 : Math.max(1, Math.floor(((info.duration - from) / speed) * fps + 0.01));
    this.size = this.width * this.height * 4;
    this.next = -1;
  }
  get public() { return { width: this.width, height: this.height, count: this.count, fps: this.fps, loop: this.loop }; }

  open(k) {
    this.close();
    const { info } = this;
    const filters = [info.still ? null : `setpts=(PTS-STARTPTS)/${this.speed}`, info.still ? null : `fps=${this.fps}`, `scale=${this.width}:${this.height}:flags=lanczos+accurate_rnd+full_chroma_int${info.matrix ? `:in_color_matrix=${info.matrix}` : ""}`, "format=rgba"].filter(Boolean);
    const seek = this.from + (k / this.fps) * this.speed;
    this.run = ffmpeg([...(info.still ? [] : ["-ss", seek.toFixed(5)]), "-i", this.file, "-an", "-sn", "-vf", filters.join(","), ...(info.still ? ["-frames:v", "1"] : []), "-f", "rawvideo", "-"], { stdio: ["ignore", "pipe", "ignore"] });
    this.parts = this.pictures(this.run.stdout);
    this.next = k;
  }
  async *pictures(stream) {
    let picture = Buffer.allocUnsafe(this.size), filled = 0;
    for await (let part of stream) {
      while (part.length) {
        const take = Math.min(part.length, this.size - filled);
        part.copy(picture, filled, 0, take); filled += take; part = part.subarray(take);
        if (filled === this.size) { yield picture; picture = Buffer.allocUnsafe(this.size); filled = 0; }
      }
    }
  }
  /** Picture number k. Requests are answered one after another. */
  get(k) { return (this.queue = (this.queue ?? Promise.resolve()).then(() => this.read(k))); }
  async read(k) {
    if (this.last?.k === k) return this.last.data;
    if (this.next < 0 || k < this.next || k > this.next + 90) this.open(k);
    while (true) {
      const { value, done } = await this.parts.next();
      if (done) {
        // Files are often a picture or two shorter than they say.
        if (this.last) return this.last.data;
        if (k > 0) { this.open(Math.max(0, k - 5)); k = this.next; continue; }
        throw new Problem(`No picture could be read from ${basename(this.file)}.`);
      }
      this.last = { k: this.next++, data: value };
      if (this.last.k >= k) return value;
    }
  }
  close() { this.run?.kill(); this.run = null; }
}
