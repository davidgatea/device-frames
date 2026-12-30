/**
 * node scripts/setup.mjs: gets the machine ready. Safe to run again; it only adds what is missing.
 * Installs the npm packages next to this file and Playwright's headless Chromium, and checks ffmpeg and the graphics card.
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { platform } from "node:os";
import { join } from "node:path";
import { ffmpegPath, launch, main, Problem, SCRIPTS } from "./lib/tools.mjs";

const win = platform() === "win32";
const run = (command, list) => {
  const done = spawnSync(command, list, { cwd: SCRIPTS, stdio: "inherit", shell: win });
  if (done.status !== 0) throw new Problem(`"${command} ${list.join(" ")}" did not finish. Its message is above.`);
};

await main(async () => {
  const major = Number(process.versions.node.split(".")[0]);
  if (major < 20) throw new Problem(`Node ${process.versions.node} is too old. Install Node 20 or newer from https://nodejs.org`);

  if (!existsSync(join(SCRIPTS, "node_modules", "playwright-core"))) {
    console.log("Installing the packages…");
    run("npm", ["install", "--no-audit", "--no-fund", "--loglevel=error"]);
  }
  let browser;
  try {
    browser = await launch({ strict: true });
  } catch {
    console.log("Downloading the headless browser (about 100 MB, once)…");
    try { run("node", [join("node_modules", "playwright-core", "cli.js"), "install", "chromium-headless-shell"]); } catch { console.log("! The download did not work; trying an installed Chrome or Edge instead."); }
    browser = await launch();
  }
  const page = await browser.newPage();
  const card = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl2");
    const info = gl?.getExtension("WEBGL_debug_renderer_info");
    return gl ? String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) : "";
  });
  await browser.close();
  if (!card) throw new Problem("The browser has no WebGL2, so nothing can be rendered here.");
  console.log(`✓ node ${process.versions.node}\n✓ ffmpeg (${ffmpegPath()})\n✓ graphics: ${card}`);
  if (/swiftshader|llvmpipe/i.test(card)) console.log("! No graphics card in use: rendering works, but is many times slower. Use --quality draft.");
  console.log("Ready.");
});
