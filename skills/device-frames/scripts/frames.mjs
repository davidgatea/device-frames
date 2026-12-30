/**
 * Puts videos into 3D devices.
 *   node scripts/frames.mjs render <shot.json> -o film.mp4     the film
 *   node scripts/frames.mjs still  <shot.json> -o picture.png  one moment (--at seconds, default the middle)
 *   node scripts/frames.mjs sheet  <shot.json> -o sheet.jpg    several moments side by side, to check before rendering (--count 8)
 *   node scripts/frames.mjs check  <shot.json>                 reads the file and says what it will do
 *   node scripts/frames.mjs look   <video> -o look.jpg         any video as a sheet with the seconds on it: footage before planning, films
 *                                                              after rendering (--count 12, --from 2 --to 5, or --at 3 for one large picture)
 *   node scripts/frames.mjs list   [devices|finishes|sets|angles|moves|motions|eases|sizes|effects]
 * Instead of a shot file: a video plus options, e.g.
 *   node scripts/frames.mjs render demo.mp4 --device phone-pro --finish black --set night --camera push-in --size portrait -o film.mp4
 * --quality draft | good (default) | best    --max-mb 10    --from 2 --to 5 (only that part)
 */
import { mkdirSync, renameSync, rmSync, statSync } from "node:fs";
import { basename, dirname, extname, resolve } from "node:path";
import { DEVICES } from "../engine/catalog.js";
import { EFFECTS } from "../engine/film.js";
import * as presets from "../engine/presets.js";
import { encoder, H264, loadShot, open, RAW_TO_BT709 } from "./lib/render.mjs";
import { probe } from "./lib/source.mjs";
import { args, ffmpegRun, main, Problem } from "./lib/tools.mjs";

const COMMANDS = ["render", "still", "sheet", "check", "look", "list"];
const options = args(process.argv.slice(2), ["loop", "help"]);
for (const name of ["at", "from", "to", "count", "crf", "max-mb", "duration", "fps"]) {
  if (options[name] === undefined) continue;
  const value = Number(options[name]);
  if (options[name] === true || !Number.isFinite(value) || value < 0) { console.error(`✗ --${name} needs a number.`); process.exit(1); }
  options[name] = value;
}
const KNOWN = ["at", "from", "to", "count", "crf", "max-mb", "duration", "fps", "quality", "out", "loop", "help", "size", "set", "camera", "effects", "device", "finish", "motion", "fit", "orientation", "pose", "status-bar"];
for (const name of Object.keys(options)) if (name !== "_" && !KNOWN.includes(name)) { console.error(`✗ --${name} is not an option. Options: ${KNOWN.map((k) => `--${k}`).join(" ")}`); process.exit(1); }
if (options.quality && !["draft", "good", "best"].includes(options.quality)) { console.error("✗ --quality is draft, good or best."); process.exit(1); }
if (process.argv.length < 3) options.help = true;
const command = COMMANDS.includes(options._[0]) ? options._.shift() : "render";
const clock = (s) => (s >= 90 ? `${Math.round(s / 60)} min` : `${Math.max(1, Math.round(s))} s`);

/** The shot from a file or from the options on the command line. */
function shot() {
  const [input] = options._;
  if (input && extname(input) === ".json") {
    const made = loadShot(input);
    if (options.size) throw new Problem("--size belongs in the shot file when there is one.");
    return made;
  }
  if (!input && !options.device) throw new Problem("Give a shot file or a video. Help: node scripts/frames.mjs --help");
  const names = String(options.device ?? "laptop-pro").split(","), finishes = String(options.finish ?? "").split(",");
  return loadShot({
    size: options.size, duration: options.duration, fps: options.fps, set: options.set, camera: options.camera, effects: options.effects ? parse(options.effects) : undefined,
    devices: names.map((model, i) => ({ model, finish: finishes[i] || undefined, video: options._[i] ?? options._[0], motion: options.motion, fit: options.fit, orientation: options.orientation, pose: options.pose, statusBar: options["status-bar"], loop: options.loop })),
  });
}

function parse(text) {
  try { return JSON.parse(text); } catch { throw new Problem(`--effects takes JSON, for example --effects '{"dof":0.4}'.`); }
}

function out(fallback) {
  const file = resolve(options.out ?? fallback);
  mkdirSync(dirname(file), { recursive: true });
  return file;
}
const done = (file, extra = "") => console.log(`✓ ${file}  (${(statSync(file).size / 1e6).toFixed(1)} MB${extra})`);
const say = (notes) => notes.forEach((n) => console.log(`! ${n}`));

/** Videos that end before the film does: their last picture would stand still. */
function early({ film, sources }) {
  const ends = new Map();
  for (const s of film.shots) for (const d of s.devices) if (d.stream) ends.set(`${d.stream} ${d.at}`, { ...d, until: s.start + s.length });
  return [...ends.values()].flatMap((d) => {
    const { file, from, speed, loop } = sources[d.stream], { still, duration } = probe(file), rest = duration - from, stops = d.at + rest / speed, frozen = d.until - stops;
    if (still || loop || frozen < 0.25) return [];
    const slower = Math.floor((rest / (d.until - d.at)) * 100) / 100;
    return `${basename(file)} ends at ${stops.toFixed(1)} s, the film at ${d.until.toFixed(1)} s: its last picture stands still for ${frozen.toFixed(1)} s. To fill it: ${slower >= 0.6 ? `"speed": ${slower}, ` : ""}${from ? `an earlier "from", ` : ""}a shorter film or "loop": true.`;
  });
}

async function stills(job, times) {
  const { film } = job, engine = await open(job, options.quality ?? "good"), pictures = [];
  try {
    say(await engine.run(times.map((t) => Math.min(film.frames - 1, Math.max(0, Math.round(t * film.fps)))), async (data) => { pictures.push(data); }));
  } finally { await engine.close(); }
  return pictures;
}

async function render() {
  const job = shot(), { film } = job, file = out(`${basename(options._[0] ?? "film", extname(options._[0] ?? ""))}-framed.mp4`);
  const first = Math.max(0, Math.round((options.from ?? 0) * film.fps)), last = Math.min(film.frames, options.to ? Math.round(options.to * film.fps) : film.frames);
  const numbers = Array.from({ length: last - first }, (_, i) => first + i);
  if (!numbers.length) throw new Problem("--from and --to leave nothing to render.");
  say(early(job));
  const engine = await open(job, options.quality ?? "good");
  if (/swiftshader|llvmpipe/i.test(engine.card)) console.log("! No graphics card in use, this will be slow. --quality draft helps.");
  // The film only gets its real name when it is finished, so nobody opens half a film.
  const silent = `${file}.silent.mp4`, part = `${file}.part.mp4`;
  const clean = () => [silent, part].forEach((f) => rmSync(f, { force: true }));
  process.once("SIGINT", () => { clean(); process.exit(130); });
  const video = encoder(film.size, film.fps, silent, ["-vf", RAW_TO_BT709, ...H264(options.crf ?? 15)]);
  const began = Date.now();
  let told = 0;
  try {
    say(await engine.run(numbers, async (data, i) => {
      await video.write(data);
      const now = Date.now();
      if (i > 8 && now - told > 5000) { told = now; const each = (now - began) / (i + 1) / 1000; process.stderr.write(`  ${i + 1} of ${numbers.length} pictures, about ${clock(each * (numbers.length - i - 1))} left\n`); }
    }));
    await video.end();
    if (film.audio) await sound(job, silent, part, first / film.fps, numbers.length / film.fps); else renameSync(silent, part);
    if (options["max-mb"]) await fit(part, options["max-mb"], numbers.length / film.fps);
    renameSync(part, file);
  } finally { clean(); await engine.close(); }
  done(file, `, ${film.size.join("x")}, ${(numbers.length / film.fps).toFixed(1)} s at ${film.fps} fps, rendered in ${clock((Date.now() - began) / 1000)}`);
}

/** "source" keeps the sound of the first video; anything else is a music file. */
async function sound({ film, sources }, silent, file, start, length) {
  const device = film.shots[0].devices.find((d) => d.stream), own = film.audio === "source";
  const source = own ? device && sources[device.stream] : { file: film.audio, from: 0, speed: 1 };
  if (!source) throw new Problem('"audio": "source" needs a device with a video.');
  const begin = own ? device.at : 0, filters = [`atrim=start=${source.from}`, "asetpts=PTS-STARTPTS", source.speed !== 1 ? `atempo=${source.speed}` : null, begin ? `adelay=${Math.round(begin * 1000)}:all=1` : null, `atrim=start=${start}:duration=${length}`, "asetpts=PTS-STARTPTS", `volume=${film.volume}`, `afade=t=out:st=${Math.max(0, length - 0.6)}:d=0.6`, "apad"].filter(Boolean);
  try {
    await ffmpegRun(["-y", "-i", silent, "-i", source.file, "-filter_complex", `[1:a]${filters.join(",")}[a]`, "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-t", String(length), "-movflags", "+faststart", file]);
  } catch (error) {
    if (!/matches no streams/.test(error.message)) throw error;
    console.log("! The video has no sound, so the film has none."); renameSync(silent, file);
  }
  rmSync(silent, { force: true });
}

/** Makes a file smaller than a limit (some uploads allow only so much), in two passes. */
async function fit(file, limit, length) {
  if (statSync(file).size <= limit * 1e6) return;
  const rate = Math.floor((limit * 0.94 * 8000) / length) - 200, log = `${file}.pass`, small = `${file}.small.mp4`;
  if (rate < 300) throw new Problem(`${limit} MB is too little for ${length.toFixed(0)} s of film.`);
  const common = ["-c:v", "libx264", "-preset", "slow", "-b:v", `${rate}k`, "-maxrate", `${rate * 2}k`, "-bufsize", `${rate * 3}k`, "-aq-mode", "3", "-passlogfile", log];
  await ffmpegRun(["-y", "-i", file, ...common, "-pass", "1", "-an", "-f", "null", process.platform === "win32" ? "NUL" : "/dev/null"]);
  await ffmpegRun(["-y", "-i", file, ...common, "-pass", "2", "-c:a", "copy", "-movflags", "+faststart", small]);
  for (const end of ["-0.log", "-0.log.mbtree"]) rmSync(log + end, { force: true });
  renameSync(small, file);
}

async function still() {
  const job = shot(), { film } = job, file = out("still.png"), at = options.at ?? film.duration / 2;
  const [data] = await stills(job, [at]);
  const picture = encoder(film.size, 1, file, ["-frames:v", "1", "-update", "1", ...(/jpe?g$/i.test(file) ? ["-q:v", "2"] : [])]);
  await picture.write(data); await picture.end();
  done(file, `, second ${at.toFixed(2)}`);
}

/** Moments evenly spread, the first and the last picture included. */
const spread = (from, to, count) => (count < 2 ? [(from + to) / 2] : Array.from({ length: count }, (_, i) => from + ((to - from) * i) / (count - 1)));

async function sheet() {
  options.quality ??= "draft";
  const job = shot(), { film } = job, count = options.count ?? 8, file = out("sheet.jpg");
  const times = spread(0, film.duration, count);
  const across = film.size[0] >= film.size[1] ? Math.min(count, 4) : Math.min(count, 6), wide = Math.round(1920 / across / 2) * 2;
  say(early(job));
  await tiles(await stills(job, times), times, film.size, across, wide, file);
}

/** Pictures side by side, each with its second in the corner. */
async function tiles(pictures, times, size, across, wide, file) {
  const picture = encoder(size, 1, file, ["-vf", `scale=${wide}:-2:flags=lanczos,tile=${across}x${Math.ceil(pictures.length / across)}:padding=6:color=white`, "-frames:v", "1", "-update", "1", "-q:v", "3"]);
  for (const [i, data] of pictures.entries()) { stamp(data, size[0], times[i].toFixed(1), Math.max(1, Math.round((size[0] / wide) * 3))); await picture.write(data); }
  await picture.end();
  done(file, `, seconds ${times.map((t) => t.toFixed(1)).join(", ")}`);
}

/** Writes a number into raw RGBA pixels, bottom left, white on black. Not every ffmpeg can write text. */
const ROWS = { 0: [7, 5, 5, 5, 7], 1: [2, 6, 2, 2, 7], 2: [7, 1, 7, 4, 7], 3: [7, 1, 7, 1, 7], 4: [5, 5, 7, 1, 1], 5: [7, 4, 7, 1, 7], 6: [7, 4, 7, 5, 7], 7: [7, 1, 1, 1, 1], 8: [7, 5, 7, 5, 7], 9: [7, 5, 7, 1, 7], ".": [0, 0, 0, 0, 2] };
function stamp(data, width, text, dot) {
  const height = data.length / 4 / width, wide = (text.length * 4 + 3) * dot, high = 9 * dot;
  for (let y = 0; y < high; y++) for (let x = 0; x < Math.min(wide, width); x++) {
    const column = Math.floor(x / dot) - 2, row = Math.floor(y / dot) - 2, bits = ROWS[text[Math.floor(column / 4)]]?.[row] ?? 0;
    const on = column >= 0 && column % 4 < 3 && (bits >> (2 - (column % 4))) & 1;
    data.fill(on ? 255 : 0, ((height - high + y) * width + x) * 4, ((height - high + y) * width + x) * 4 + 3);
  }
}

/** Any video as a sheet: to find its good moments, or to check a finished film. */
async function look() {
  const [input] = options._;
  if (!input || extname(input) === ".json") throw new Problem("look takes a video, for example: frames.mjs look demo.mp4 -o look.jpg. For a shot file use sheet.");
  const info = probe(resolve(input)), { width, height, duration } = info;
  console.log(`${basename(input)}: ${width}x${height}${info.still ? ", a picture" : `, ${duration.toFixed(1)} s, ${info.fps} fps, ${info.audio ? "with" : "no"} sound`}`);
  if (info.still) return;
  const first = Math.min(options.from ?? 0, duration), last = Math.min(options.to ?? duration, duration), count = options.at === undefined ? Math.max(1, Math.round(options.count ?? 12)) : 1;
  if (last <= first) throw new Problem("--from and --to leave nothing to look at.");
  const times = options.at === undefined ? spread(first, last, count) : [Math.min(options.at, duration)];
  const across = Math.min(count, width >= height ? 4 : 6), wide = Math.round(Math.min(width, 1920 / across) / 2) * 2, high = Math.round((wide * height) / width / 2) * 2;
  const pictures = [];
  for (const t of times) {
    const shoot = (at) => ffmpegRun(["-ss", Math.max(0, at).toFixed(3), "-i", info.file, "-frames:v", "1", "-vf", `scale=${wide}:${high}:flags=lanczos`, "-pix_fmt", "rgba", "-f", "rawvideo", "-"]);
    let data = await shoot(Math.min(t, duration - 0.05));
    if (!data.length) data = await shoot(duration - 0.5); // files are often a little shorter than they say
    if (!data.length) throw new Problem(`No picture could be read at second ${t.toFixed(1)}.`);
    pictures.push(data);
  }
  await tiles(pictures, times, [wide, high], across, wide, out("look.jpg"));
}

function check() {
  const job = shot(), { film, sources } = job;
  console.log(`${film.size.join("x")}, ${film.duration.toFixed(2)} s, ${film.fps} fps, ${film.frames} pictures`);
  film.shots.forEach((s, i) => {
    console.log(`shot ${i + 1}: ${s.start.toFixed(2)} to ${(s.start + s.length).toFixed(2)} s, set ${s.set.name}, camera ${s.camera.keys.map((k) => `${k.at.toFixed(1)}s ${k.angle ?? "own"}`).join(" → ")}`);
    for (const d of s.devices) console.log(`  ${d.model} in ${d.finish}${d.stream ? `, ${basename(sources[d.stream].file)}${d.from ? ` from ${d.from} s` : ""}${d.speed !== 1 ? ` at speed ${d.speed}` : ""}${d.at > s.start ? `, starts at ${d.at} s` : ""}` : ", no video (dark screen)"}`);
  });
  say(early(job));
}

function list() {
  const what = options._[0];
  const about = (table) => Object.entries(table).map(([k, v]) => `  ${k.padEnd(18)}${v.about ?? ""}`).join("\n");
  const parts = {
    devices: () => Object.entries(DEVICES).map(([k, d]) => `  ${k.padEnd(18)}${d.about}\n${" ".repeat(20)}finishes: ${Object.keys(d.finishes).join(", ")}   poses: ${d.poses.join(", ")}`).join("\n"),
    sets: () => Object.entries(presets.SETS).map(([k, s]) => `  ${k.padEnd(18)}${s.about}\n${" ".repeat(20)}${Object.entries(s.options).map(([o, v]) => `${o} (${JSON.stringify(v.default)}): ${v.about}`).join("\n" + " ".repeat(20))}`).join("\n"),
    angles: () => about(presets.ANGLES), moves: () => about(presets.MOVES), motions: () => `${about(presets.ENTERS)}\n${about(presets.IDLES)}`,
    eases: () => `  ${Object.keys(presets.EASES).join(", ")}`, sizes: () => about(presets.SIZES), effects: () => `${Object.entries(EFFECTS).map(([k, [a, b, n]]) => `  ${k.padEnd(18)}${a} to ${b}, normally ${n}`).join("\n")}\n  sweep             a streak of light over the glass: {"at": second, "for": 1.3, "strength": 0.35}`,
  };
  if (what === "finishes") parts.finishes = parts.devices;
  if (what && !parts[what]) throw new Problem(`list what? ${Object.keys(parts).join(", ")}`);
  for (const [name, text] of Object.entries(parts)) if (!what || what === name) console.log(`${name}\n${text()}\n`);
}

await main(async () => {
  if (options.help) { const { readFileSync } = await import("node:fs"); const text = readFileSync(new URL(import.meta.url), "utf8"); console.log(text.slice(3, text.indexOf("*/")).replaceAll(/^ \* ?/gm, "").trim()); return; }
  await { render, still, sheet, check, look, list }[command]();
});
