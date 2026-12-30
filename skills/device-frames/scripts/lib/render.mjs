/** Opens the engine in a headless browser, feeds it source pictures and takes finished ones. */
import { once } from "node:events";
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, isAbsolute, join, normalize, resolve, sep } from "node:path";
import { readFilm, ShotError } from "../../engine/film.js";
import { probe, Source } from "./source.mjs";
import { ffmpeg, launch, Problem, SKILL } from "./tools.mjs";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2" };
export const RAW_TO_BT709 = "scale=in_range=pc:out_range=tv:out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int+lanczos,format=yuv420p";
export const H264 = (crf = 15, preset = "slow") => ["-c:v", "libx264", "-preset", preset, "-crf", String(crf), "-aq-mode", "3", "-g", "60", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", "-movflags", "+faststart"];

/** A shot file from disk (paths in it count from its own folder) or an object. */
export function loadShot(input, folder = process.cwd()) {
  let json = input;
  if (typeof input === "string") {
    const file = resolve(folder, input);
    if (!existsSync(file)) throw new Problem(`There is no shot file ${file}`);
    folder = resolve(file, "..");
    try { json = JSON.parse(readFileSync(file, "utf8")); } catch (error) { throw new Problem(`${input} is not valid JSON: ${error.message}`); }
  }
  const locate = (path) => {
    if (typeof path !== "string") return path;
    const tries = isAbsolute(path) ? [path] : [resolve(folder, path), resolve(process.cwd(), path), join(SKILL, path)];
    const hit = tries.find((p) => existsSync(p));
    if (!hit) throw new Problem(`The video "${path}" was not found (looked at ${tries[0]}).`);
    return hit;
  };
  let film;
  try { film = readFilm(json, (video) => probe(locate(video))); } catch (error) { throw error instanceof ShotError ? new Problem(error.message) : error; }
  const sources = {};
  const ids = new Map();
  for (const shot of film.shots) for (const device of shot.devices) {
    if (!device.video) continue;
    const file = locate(device.video), key = JSON.stringify([file, device.from, device.speed, device.loop]);
    if (!ids.has(key)) { const id = `s${ids.size}`; ids.set(key, id); sources[id] = { file, from: device.from, speed: device.speed, loop: device.loop }; }
    device.stream = ids.get(key);
  }
  if (typeof film.audio === "string" && film.audio !== "source") film.audio = locate(film.audio);
  return { film, sources };
}

export async function open({ film, sources }, quality) {
  const limit = Math.max(...film.size) > 2600 ? 3840 : 2560;
  const streams = Object.fromEntries(Object.entries(sources).map(([id, s]) => [id, new Source(s.file, { ...s, fps: film.fps, limit })]));
  let take = async () => {};
  const engine = join(SKILL, "engine");
  const server = createServer(async (request, response) => {
    try {
      const path = decodeURIComponent(new URL(request.url, "http://x").pathname);
      if (request.method === "POST") {
        const parts = [];
        for await (const part of request) parts.push(part);
        await take(Buffer.concat(parts));
        return response.end("ok");
      }
      const wanted = /^\/frame\/(\w+)\/(\d+)$/.exec(path);
      if (wanted) { const data = await streams[wanted[1]].get(Number(wanted[2])); response.writeHead(200, { "content-type": "application/octet-stream", "content-length": data.length }); return response.end(data); }
      const file = normalize(join(engine, path));
      if (!file.startsWith(engine + sep) || !existsSync(file) || !statSync(file).isFile()) { response.writeHead(404); return response.end(); }
      response.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
      createReadStream(file).pipe(response);
    } catch (error) { response.writeHead(500); response.end(String(error?.message ?? error)); }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const browser = await launch();
  const page = await browser.newPage();
  const problems = [];
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("console", (m) => { if (["error", "warning"].includes(m.type()) && !/favicon|GPU stall|GL Driver Message/.test(m.text() + m.location().url)) problems.push(m.text()); });
  const close = async () => { for (const s of Object.values(streams)) s.close(); await browser.close(); server.close(); server.closeAllConnections?.(); };
  try {
    await page.goto(`http://127.0.0.1:${server.address().port}/render.html`);
    await page.waitForFunction(() => window.ready, null, { timeout: 20_000 }).catch(() => { throw new Problem(`The engine did not start. ${problems.join(" | ")}`); });
    const card = await page.evaluate((job) => window.start(job), { film, quality, streams: Object.fromEntries(Object.entries(streams).map(([id, s]) => [id, s.public])) });
    return {
      card, problems, close, page,
      /** Renders the pictures with these numbers and hands each to `each(buffer, position)`. */
      async run(numbers, each) {
        let i = 0;
        take = (data) => each(data, i++);
        const notes = await page.evaluate((list) => window.run(list), numbers);
        const bad = problems.filter((p) => /error|invalid|fail/i.test(p));
        if (bad.length) throw new Problem(`The engine reported: ${[...new Set(bad)].slice(0, 3).join(" | ").slice(0, 1500)}`);
        return notes;
      },
    };
  } catch (error) { await close(); throw error; }
}

/** Raw pictures in, a file out. */
export function encoder(size, fps, output, args) {
  const run = ffmpeg(["-y", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", size.join("x"), "-framerate", String(fps), "-i", "-", ...args, output], { stdio: ["pipe", "ignore", "pipe"] });
  const errors = [];
  run.stderr.on("data", (d) => errors.push(d));
  run.stdin.on("error", () => {});
  const closed = once(run, "close");
  return {
    async write(data) {
      if (run.exitCode !== null) throw new Problem(`Encoding stopped: ${Buffer.concat(errors)}`);
      if (!run.stdin.write(data)) await Promise.race([once(run.stdin, "drain"), closed]);
    },
    async end() { run.stdin.end(); const [code] = await closed; if (code) throw new Problem(`Encoding failed: ${Buffer.concat(errors).toString().trim().split("\n").slice(-3).join("\n")}`); },
  };
}
