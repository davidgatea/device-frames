/** Every JSON example in SKILL.md, references/ and examples/ must be a valid film, and every device, set, angle and move named in the docs must exist.   node tools/check-docs.mjs */
import { mkdtempSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { DEVICES } from "../skills/device-frames/engine/catalog.js";
const skill = join(import.meta.dirname, "../skills/device-frames"), footage = join(import.meta.dirname, "footage"), tmp = mkdtempSync(join(tmpdir(), "docs-"));
for (const [name, from] of Object.entries({ "demo.mp4": "landing", "web.mp4": "landing", "app.mp4": "phone", "video.mp4": "landing" })) symlinkSync(join(footage, `${from}.mp4`), join(tmp, name));
let bad = 0, good = 0;
for (const file of ["SKILL.md", ...readdirSync(join(skill, "references")).filter((f) => f.endsWith(".md")).map((f) => `references/${f}`)]) {
  const text = readFileSync(join(skill, file), "utf8");
  for (const [i, block] of [...text.matchAll(/```json\n([\s\S]*?)```/g)].entries()) {
    if (!block[1].trim().startsWith("{")) continue; // a fragment
    let shot; try { shot = JSON.parse(block[1]); } catch (e) { console.log(`✗ ${file} example ${i + 1}: ${e.message}`); bad++; continue; }
    if (shot.url || shot.steps || !(shot.device || shot.devices || shot.shots)) continue; // recipes for the recorder, fragments
    const path = join(tmp, "shot.json"); writeFileSync(path, block[1]);
    const run = spawnSync("node", [join(skill, "scripts/frames.mjs"), "check", path], { encoding: "utf8" });
    if (run.status) { bad++; console.log(`✗ ${file} example ${i + 1}: ${run.stderr || run.stdout}`); } else good++;
  }
  for (const [, name] of text.matchAll(/`((?:laptop|phone|tablet|desktop)-[a-z]+)`/g)) if (!DEVICES[name] && !["phone-app", "tablet-app", "tablet-portrait"].includes(name)) { bad++; console.log(`✗ ${file}: no device ${name}`); }
}
for (const file of readdirSync(join(skill, "examples"))) {
  const run = spawnSync("node", [join(skill, "scripts/frames.mjs"), "check", join(skill, "examples", file)], { encoding: "utf8" }), warned = run.stdout.split("\n").filter((l) => l.startsWith("!"));
  if (run.status || warned.length) { bad++; console.log(`✗ examples/${file}: ${run.stderr || warned.join(" ")}`); } else good++;
}
console.log(`${good} examples work, ${bad} problems`); process.exit(bad ? 1 : 0);
