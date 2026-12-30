/** Films a web page, frame by frame, at 60 fps. How to use it: references/recording.md */
import { login, record, VIEWS } from "./lib/record.mjs";
import { args, main, Problem } from "./lib/tools.mjs";

const HELP = `node record.mjs <url | file.html | recipe.json> -o clip.mp4
  --view ${Object.keys(VIEWS).join(" | ")} | 1280x800   (default laptop)
  --seconds 10      length of the automatic tour (default 10); with a recipe, the exact length of the film
  --scale 2         device pixels per CSS px        --fps 60
  --dark            dark colour scheme
  --safe-area | --no-safe-area   phone: start the page below the status bar, or fill the whole screen (default: as a phone does)
  --shot 2.5        one PNG at that second instead of a film
  --storage auth.json   use a saved login. Make it with: node record.mjs --login <url> --storage auth.json`;

const FLAGS = ["dark", "safe-area", "no-safe-area", "help"];
const KNOWN = [...FLAGS, "_", "login", "out", "view", "seconds", "scale", "fps", "shot", "storage"];

await main(async () => {
  const given = args(process.argv.slice(2), FLAGS);
  const odd = Object.keys(given).find((name) => !KNOWN.includes(name));
  if (odd) throw new Problem(`There is no option --${odd}.\n${HELP}`);
  if (given.help || (!given.login && !given._.length)) return console.log(HELP);
  for (const name of ["out", "view", "seconds", "scale", "fps", "shot", "storage"]) if (given[name] === true) throw new Problem(`--${name} needs a value.\n${HELP}`);

  if (given.login) {
    const { cookies, file } = await login({ storage: given.storage, url: given.login === true ? given._[0] : given.login });
    return console.log(`✓ ${file} (${cookies} cookies)\n  This file is a signed-in session: do not share or commit it.`);
  }
  if (given._.length > 1) throw new Problem(`One page at a time, please. I got: ${given._.join(", ")}`);
  const { dark, fps, out, scale, seconds, shot, storage, view } = given;
  const done = await record({ dark, fps, out, safeArea: given["no-safe-area"] ? false : given["safe-area"], scale, seconds, shot, source: given._[0], storage, view });
  if (!done.frames) return console.log(`✓ ${done.file}\n  ${done.width}x${done.height} px`);
  console.log(`✓ ${done.file}\n  ${done.width}x${done.height} px, ${done.seconds.toFixed(2)} s, ${done.frames} frames at ${done.fps} fps (filmed in ${Math.round(done.took)} s)`);
});
