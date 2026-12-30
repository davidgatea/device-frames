/**
 * Writes what the skill shows about its devices and sets: references/devices.md + sets.md from the data, and the pictures
 * references/devices-*.jpg (every model with the colours of its finishes) and sets.jpg.   node tools/catalog.mjs [text]
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { DEVICES } from "../skills/device-frames/engine/catalog.js";
import { SETS } from "../skills/device-frames/engine/presets.js";
import { encoder, loadShot, open } from "../skills/device-frames/scripts/lib/render.mjs";
import { launch } from "../skills/device-frames/scripts/lib/tools.mjs";

const root = join(import.meta.dirname, ".."), refs = join(root, "skills/device-frames/references"), screens = join(root, "tools/dummy/stills");
const families = { laptop: "Laptops", phone: "Phones", tablet: "Tablets", desktop: "Monitors and computers" };
const cm = (v) => String(Math.round(v * 10) / 10);

let text = "# Devices\n\nMade by tools/catalog.mjs from the engine's data. Pictures: `devices-laptop.jpg`, `devices-phone.jpg`, `devices-tablet.jpg`, `devices-desktop.jpg` in this folder, with every model's name and the colours of its finishes.\n";
for (const [family, title] of Object.entries(families)) {
  text += `\n## ${title}\n\n| model | character | finishes | poses | size in cm |\n|---|---|---|---|---|\n`;
  for (const [id, d] of Object.entries(DEVICES)) if (d.family === family) text += `| \`${id}\` | ${d.about} | ${Object.keys(d.finishes).join(", ")} | ${d.poses.join(", ")} | ${d.size.map(cm).join(" x ")} |\n`;
}
writeFileSync(join(refs, "devices.md"), text);
text = "# Sets\n\nMade by tools/catalog.mjs from the engine's data. Picture: `sets.jpg`. Use a name, or an object with options: `\"set\": { \"name\": \"colour\", \"color\": \"#ff5a36\" }`.\n";
for (const [id, s] of Object.entries(SETS)) text += `\n## ${id}\n\n${s.about}\n\n${Object.entries(s.options).map(([k, o]) => `- \`${k}\` (${JSON.stringify(o.default)}): ${o.about}`).join("\n")}\n`;
writeFileSync(join(refs, "sets.md"), text);
if (process.argv[2] === "text") process.exit(0);

const tmp = mkdtempSync(join(tmpdir(), "frames-"));
const picture = async (shot, file) => {
  const job = loadShot({ duration: 1, ...shot }), engine = await open(job, "good");
  try { await engine.run([0], async (data) => { const out = encoder(job.film.size, 1, file, ["-frames:v", "1", "-update", "1"]); await out.write(data); await out.end(); }); } finally { await engine.close(); }
};
/** Pictures side by side with names under them: { file, name, more?, colours? } */
const sheet = async (tiles, across, wide, output) => {
  const html = `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#fff;color:#111;font:500 19px/1.3 -apple-system,"Segoe UI",Roboto,sans-serif}main{display:grid;grid-template-columns:repeat(${across},${wide}px);gap:22px 8px;padding:8px;width:max-content}
    img{width:100%;display:block}p{margin:9px 4px 0}span{color:#666;font-size:15px;font-weight:400;margin-right:12px;white-space:nowrap}i{display:inline-block;width:13px;height:13px;border-radius:50%;margin-right:5px;vertical-align:-1px;box-shadow:inset 0 0 0 1px #0003}</style>
    <main>${tiles.map((t) => `<div><img src="${pathToFileURL(t.file)}"><p>${t.name}</p>${t.colours ? t.colours.map(([n, c]) => `<span><i style="background:${c}"></i>${n}</span>`).join("") : ""}</div>`).join("")}</main>`;
  const page = join(tmp, "sheet.html"); writeFileSync(page, html);
  const browser = await launch({ gpu: false }), tab = await browser.newPage({ viewport: { width: 1960, height: 800 } });
  await tab.goto(String(pathToFileURL(page)));
  await tab.locator("main").screenshot({ path: output, type: "jpeg", quality: 84 });
  await browser.close();
};
const colour = (f) => f.upper ?? f.clear ?? f.body; // what one would call the device by
const SCREEN = { laptop: "landing.png", phone: "phone.png", tablet: "tablet.png", desktop: "dashboard.png" };
const own = { "desktop-retro": "retro.png", "tablet-mini": "phone.png", "tablet-classic": "phone.png" };
for (const family of Object.keys(families)) {
  if (process.argv[2] && process.argv[2] !== family) continue;
  const files = [];
  for (const [id, d] of Object.entries(DEVICES)) {
    if (d.family !== family) continue;
    const names = Object.keys(d.finishes), file = join(tmp, `${id}.png`);
    await picture({ size: family === "phone" ? "900x1000" : "1200x800", set: { name: "studio" }, camera: { angle: family === "phone" ? "right" : "left", fill: 0.8 }, device: { model: id, finish: names[files.length % 2 ? Math.min(1, names.length - 1) : 0], video: join(screens, own[id] ?? SCREEN[family]), ...(own[id] || ["phone-classic", "desktop-wide"].includes(id) ? { fit: "cover" } : {}) } }, file);
    files.push({ file, name: id, colours: names.map((n) => [n, colour(d.finishes[n])]) }); process.stderr.write(`${id}\n`);
  }
  await sheet(files, family === "phone" ? 4 : 3, family === "phone" ? 480 : 640, join(refs, `devices-${family}.jpg`));
}
if (!process.argv[2] || process.argv[2] === "sets") {
  const files = [];
  for (const id of Object.keys(SETS)) {
    const file = join(tmp, `set-${id}.png`);
    await picture({ size: "1200x800", set: id, camera: { angle: "left", fill: 0.7 }, device: { model: "laptop-pro", finish: "silver", video: join(screens, id === "night" || id === "dusk" ? "dashboard.png" : "landing.png") } }, file);
    files.push({ file, name: id }); process.stderr.write(`${id}\n`);
  }
  await sheet(files, 3, 640, join(refs, "sets.jpg"));
}
rmSync(tmp, { recursive: true, force: true });
process.exit(0);
