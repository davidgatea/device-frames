/** Finds what the scripts need (ffmpeg, a headless Chromium) and says plainly what is missing. */
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { platform } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const SCRIPTS = join(dirname(fileURLToPath(import.meta.url)), "..");
export const SKILL = join(SCRIPTS, "..");
const require = createRequire(join(SCRIPTS, "package.json"));

export class Problem extends Error {}
const SETUP = `node "${join(SCRIPTS, "setup.mjs")}"`;

let found;
/** The ffmpeg to run: $FFMPEG, the one on the PATH, or the npm copy that setup installs. */
export function ffmpegPath() {
  if (found) return found;
  const works = (bin) => bin && spawnSync(bin, ["-version"], { stdio: "ignore" }).status === 0;
  if (works(process.env.FFMPEG)) return (found = process.env.FFMPEG);
  if (works("ffmpeg")) return (found = "ffmpeg");
  try {
    const bin = require("ffmpeg-static");
    if (works(bin)) return (found = bin);
  } catch {}
  throw new Problem(`ffmpeg is missing. Run: ${SETUP}`);
}

/** Arguments that put heavy work behind whatever else the person is doing. */
export function polite(command, args) {
  return platform() === "win32" ? [command, args] : ["nice", ["-n", "10", command, ...args]];
}

export function ffmpeg(args, options = {}) {
  const [command, all] = polite(ffmpegPath(), ["-hide_banner", "-loglevel", "error", ...args]);
  return spawn(command, all, { stdio: ["pipe", "pipe", "pipe"], ...options });
}

/** Runs ffmpeg to the end and returns what it wrote to stdout. */
export async function ffmpegRun(args) {
  const run = ffmpeg(args, { stdio: ["ignore", "pipe", "pipe"] });
  const out = [], err = [];
  run.stdout.on("data", (part) => out.push(part));
  run.stderr.on("data", (part) => err.push(part));
  const [code] = await once(run, "close");
  if (code) throw new Problem(`ffmpeg failed: ${Buffer.concat(err).toString().trim().split("\n").slice(-4).join("\n")}`);
  return Buffer.concat(out);
}

export function playwright() {
  try {
    return require("playwright-core").chromium;
  } catch {
    throw new Problem(`The scripts are not set up yet. Run: ${SETUP}`);
  }
}

const GPU = {
  darwin: ["--use-angle=metal"],
  win32: ["--use-angle=d3d11"],
  linux: ["--use-angle=vulkan", "--enable-features=Vulkan"],
};

/**
 * A headless Chromium. `args` come on top of the graphics flags.
 * Uses Playwright's small headless shell (no window, no Dock icon); falls back to an installed Chrome or Edge unless `strict`.
 */
export async function launch({ args = [], gpu = true, strict = false, ...rest } = {}) {
  const chromium = playwright();
  const flags = [
    "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader", "--hide-scrollbars", "--mute-audio",
    "--force-color-profile=srgb", "--disable-background-timer-throttling", "--disable-renderer-backgrounding",
    ...(gpu && process.env.DEVICE_FRAMES_GPU !== "off" ? GPU[platform()] ?? [] : []),
    ...args,
  ];
  const tries = strict ? [{}] : [{}, { channel: "chrome" }, { channel: "msedge" }];
  let last;
  for (const choice of tries) {
    try {
      return await chromium.launch({ headless: true, args: flags, ...choice, ...rest });
    } catch (error) {
      last = error;
    }
  }
  throw new Problem(`No browser to render with. Run: ${SETUP}\n(${String(last?.message).split("\n")[0]})`);
}

/** Reads "--name value", "--name=value" and "--flag"; everything else lands in `_`. Short: -o is --out. */
export function args(argv, flags = []) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    let word = argv[i];
    if (word === "-o") word = "--out";
    if (!word.startsWith("--")) { out._.push(word); continue; }
    const cut = word.indexOf("=");
    if (cut > 0) { out[word.slice(2, cut)] = word.slice(cut + 1); continue; }
    const name = word.slice(2), next = argv[i + 1];
    if (flags.includes(name) || next === undefined || next.startsWith("--")) out[name] = true;
    else { out[name] = next; i++; }
  }
  return out;
}

/** Runs a command line's main function; a Problem is shown as one plain message, anything else with its stack. */
export async function main(run) {
  try {
    await run();
    process.exit(0);
  } catch (error) {
    console.error(error instanceof Problem ? `✗ ${error.message}` : error);
    process.exit(1);
  }
}
