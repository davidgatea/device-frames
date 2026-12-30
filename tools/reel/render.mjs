/** Renders the shots of the timeline, one after another, and keeps them: a shot is only rendered again when something in it changed.   node tools/reel/render.mjs [draft|best] [id…] */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { encoder, loadShot, open } from "../../skills/device-frames/scripts/lib/render.mjs";
import { shots, SIZE, FPS } from "./timeline.mjs";

export const CLIPS = join(import.meta.dirname, "../out/reel/clips");
const PRE = 2; // pictures before the shot, so that the first one already has its motion blur

export function plan(shot, draft) {
  const n = shot.b - shot.a, pre = Math.min(PRE, shot.a), half = draft ? 2 : 1, size = (shot.size ?? SIZE).map((v) => v / half);
  const keys = Array.from({ length: n + pre + 2 }, (_, i) => [i, shot.cam(shot.a - pre + i)]).filter(([, key]) => key).map(([i, key]) => ({ at: i / FPS, ease: "linear", ...key }));
  const list = (shot.devices ?? [shot.device]).map((d, i) => {
    const second = (shot.froms?.[i] ?? shot.from) - pre / FPS;
    return { ...d, from: Math.max(0, second), motion: Array.isArray(d.motion) ? d.motion.map((k) => ({ ...k, at: (k.at + pre) / FPS })) : d.motion };
  });
  const json = { size: size.join("x"), fps: FPS, duration: (n + pre + 2) / FPS, devices: list, set: shot.set, camera: keys, effects: { grain: 0, ...shot.effects } };
  const quality = draft ? "draft" : shot.quality ?? "best";
  return { json, quality, n, pre, size, file: join(CLIPS, `${shot.id}-${createHash("sha1").update(JSON.stringify([json, quality, list.map((d) => Math.round(statSync(d.video).mtimeMs))])).digest("hex").slice(0, 10)}.mkv`) };
}

export async function renderShot(shot, draft) {
  const { json, quality, n, pre, size, file } = plan(shot, draft);
  if (existsSync(file)) return file;
  mkdirSync(CLIPS, { recursive: true });
  const began = Date.now(), job = loadShot(json), engine = await open(job, quality), part = file.replace(".mkv", ".part.mkv");
  try {
    const video = encoder(size, FPS, part, ["-c:v", "libx264rgb", "-preset", "veryfast", "-crf", "5", "-g", "30"]);
    for (const note of await engine.run(Array.from({ length: n }, (_, i) => pre + i), (data) => video.write(data))) console.log(`  ! ${shot.id}: ${note}`);
    await video.end(); renameSync(part, file);
  } finally { await engine.close(); rmSync(part, { force: true }); }
  for (const old of readdirSync(CLIPS)) if (old.startsWith(`${shot.id}-`) && /-[0-9a-f]{10}\.mkv$/.test(old) && old.slice(0, -15) === shot.id && draft && join(CLIPS, old) !== file) rmSync(join(CLIPS, old));
  console.log(`${shot.id}  ${n} pictures, ${((Date.now() - began) / 1000).toFixed(0)} s`);
  return file;
}

if (process.argv[1] === import.meta.filename) {
  const [quality = "draft", ...ids] = process.argv.slice(2);
  for (const shot of shots) if (!ids.length || ids.some((id) => shot.id.startsWith(id))) await renderShot(shot, quality === "draft");
  process.exit(0);
}
