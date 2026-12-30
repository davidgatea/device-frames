/** Puts the rendered shots together:  node tools/reel/compose.mjs draft|best out.mp4 [first last]   or, for single pictures:  … out.jpg f1,f2,f3 */
import { once } from "node:events";
import { createReadStream, existsSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, sep } from "node:path";
import { encoder, H264, RAW_TO_BT709 } from "../../skills/device-frames/scripts/lib/render.mjs";
import { Source } from "../../skills/device-frames/scripts/lib/source.mjs";
import { launch } from "../../skills/device-frames/scripts/lib/tools.mjs";
import { plan } from "./render.mjs";
import { FPS, FRAMES, shots, SIZE } from "./timeline.mjs";

const [quality, out, first, last] = process.argv.slice(2), draft = quality !== "best", root = join(import.meta.dirname, "../.."), size = SIZE.map((v) => v / (draft ? 2 : 1));
const stills = /jpe?g|png/.test(extname(out)), numbers = stills ? first.split(",").map(Number) : Array.from({ length: Number(last ?? FRAMES) - Number(first ?? 0) }, (_, i) => Number(first ?? 0) + i);
const sources = {}, sizes = {};
for (const s of shots) {
  if (!numbers.some((f) => f >= s.a && f < s.b)) continue;
  const { file, size: own } = plan(s, draft);
  if (!existsSync(file)) { console.error(`✗ ${s.id} is not rendered yet`); process.exit(1); }
  sources[s.id] = new Source(file, { fps: FPS, limit: 4096 }); sizes[s.id] = own;
}
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".woff2": "font/woff2" };
let take;
const server = createServer(async (request, response) => {
  try {
    const path = new URL(request.url, "http://x").pathname, wanted = /^\/frame\/([\w-]+)\/(\d+)$/.exec(path);
    if (request.method === "POST") { const parts = []; for await (const p of request) parts.push(p); await take(Buffer.concat(parts)); return response.end("ok"); }
    if (wanted) return response.end(await sources[wanted[1]].get(Number(wanted[2])));
    const file = normalize(join(root, path)); if (!file.startsWith(root + sep) || !existsSync(file)) { response.writeHead(404); return response.end(); }
    response.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" }); createReadStream(file).pipe(response);
  } catch (error) { response.writeHead(500); response.end(String(error)); }
});
server.listen(0, "127.0.0.1"); await once(server, "listening");
const browser = await launch(), page = await browser.newPage();
page.on("pageerror", (e) => { console.error(e.message); process.exit(1); });
await page.goto(`http://127.0.0.1:${server.address().port}/tools/reel/compose.html`);
await page.waitForFunction(() => window.ready); await page.evaluate((s) => window.start(s), size);
const across = Math.min(4, numbers.length), silent = `${out}.part.mp4`;
const film = stills ? encoder(size, 1, out, ["-vf", `${numbers.length > 1 ? "scale=640:-2," : ""}tile=${across}x${Math.ceil(numbers.length / across)}:padding=4`, "-frames:v", "1", "-update", "1", "-q:v", "2"]) : encoder(size, FPS, silent, ["-vf", RAW_TO_BT709, ...H264(draft ? 20 : 13)]);
take = (data) => film.write(data);
const began = Date.now(); let told = began;
for (const [i, f] of numbers.entries()) {
  await page.evaluate(([n, s]) => window.picture(n, s), [f, sizes]);
  for (const s of shots) if (sources[s.id] && !stills && f >= s.b) { sources[s.id].close(); delete sources[s.id]; }
  if (Date.now() - told > 10000) { told = Date.now(); console.log(`  ${i + 1} of ${numbers.length}`); }
}
await film.end(); await browser.close();
if (!stills) { const { renameSync } = await import("node:fs"); rmSync(out, { force: true }); renameSync(silent, out); }
console.log(`✓ ${out}  (${((Date.now() - began) / 1000).toFixed(0)} s)`);
process.exit(0);
