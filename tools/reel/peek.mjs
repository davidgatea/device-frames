/** Pictures of rendered shots on one sheet, to judge them: node tools/reel/peek.mjs out.jpg across id:picture id:picture…   (picture counts from the start of the shot) */
import { ffmpegRun } from "../../skills/device-frames/scripts/lib/tools.mjs";
import { shots } from "./timeline.mjs";
import { plan } from "./render.mjs";
import { existsSync } from "node:fs";
const [out, across, ...list] = process.argv.slice(2);
const inputs = [], filters = [];
for (const [i, one] of list.entries()) {
  const [id, k] = one.split(":"), shot = shots.find((s) => s.id === id), best = plan(shot, false).file, file = existsSync(best) ? best : plan(shot, true).file;
  inputs.push("-i", file); filters.push(`[${i}]select=eq(n\\,${k}),scale=640:360,setpts=0[p${i}]`);
}
await ffmpegRun(["-y", ...inputs, "-filter_complex", `${filters.join(";")};${list.map((_, i) => `[p${i}]`).join("")}concat=n=${list.length}:v=1:a=0,tile=${across}x${Math.ceil(list.length / across)}:padding=4`, "-frames:v", "1", "-update", "1", "-q:v", "3", out]);
process.exit(0);
