/**
 * Films a web page picture by picture. The page's clock (clock.js) only moves when a picture is taken,
 * so the film has every one of its 60 frames a second, however slow the machine is.
 */
import { once } from "node:events";
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, extname, isAbsolute, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { pageScript } from "./clock.js";
import { ffmpeg, launch, Problem } from "./tools.mjs";

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const sum = (list) => list.reduce((total, one) => total + one, 0);
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
const IPAD = "Mozilla/5.0 (iPad; CPU OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
export const VIEWS = {
  desktop: { height: 900, scale: 2, width: 1600 },
  laptop: { height: 900, scale: 2, width: 1440 },
  phone: { agent: IPHONE, height: 852, scale: 3, touch: true, width: 393 },
  tablet: { agent: IPAD, height: 834, scale: 2, touch: true, width: 1194 },
  "tablet-portrait": { agent: IPAD, height: 1194, scale: 2, touch: true, width: 834 },
};
/** What a phone draws over the page: the status bar and the home indicator, in CSS px. */
const PHONE_BARS = { bottom: 34, top: 59 };

const FLAGS = [
  // Everything on one thread and nothing skipped, or a layer can be missing from a picture.
  "--run-all-compositor-stages-before-draw", "--disable-checker-imaging", "--disable-threaded-animation", "--disable-threaded-scrolling",
  "--disable-new-content-rendering-timeout", "--disable-image-animation-resync", "--disable-smooth-scrolling", "--disable-lcd-text",
  "--allow-file-access-from-files",
];
/** Pictures as fast as the machine can take them, not 60 a second. A view transition would never end with these. */
const FAST = ["--disable-frame-rate-limit", "--disable-gpu-vsync"];

/** Consent banners and chat bubbles of the common services. `"banners": true` keeps them. */
const BANNERS = [
  "#onetrust-consent-sdk", "#CybotCookiebotDialog", "#CybotCookiebotDialogBodyUnderlay", "#usercentrics-root", "#usercentrics-cmp-ui", "#didomi-host", "#truste-consent-track",
  "#cookie-law-info-bar", "#hs-eu-cookie-confirmation", "#iubenda-cs-banner", "#cookiescript_injected", "#termly-code-snippet-support", ".cky-consent-container", ".cky-overlay", ".osano-cm-window",
  ".qc-cmp2-container", ".fc-consent-root", ".cc-window", "#cc-main", "#intercom-container", ".intercom-lightweight-app", "#hubspot-messages-iframe-container",
  "#crisp-chatbox", ".crisp-client", "#drift-widget-container", "#drift-frame-controller", "#tawkchat-container", "iframe#launcher",
];

// ── The recipe ───────────────────────────────────────────────────────────────────────────────────────────────

const VERBS = ["wait", "waitFor", "scroll", "scrollTo", "move", "hover", "click", "type", "press", "drag", "swipe"];
const EXTRAS = { drag: ["for"], move: ["for"], hover: ["for"], click: ["for"], scroll: ["for", "in"], scrollTo: ["for"], swipe: ["for", "on"], type: ["into", "per"] };
const RECIPE = ["url", "view", "scale", "fps", "dark", "css", "hide", "cursor", "before", "steps", "safeArea", "seconds", "settle", "banners", "date", "locale", "touch", "storage", "viewTransitions", "note", "$schema"];
const isPoint = (value) => Array.isArray(value) && value.length === 2 && value.every((part) => Number.isFinite(part));
const isTarget = (value) => isPoint(value) || (typeof value === "string" && value.trim() !== "");

function checkSteps(steps, where, touch) {
  if (steps === undefined) return [];
  if (!Array.isArray(steps)) throw new Problem(`"${where}" in the recipe must be a list of steps, like [{"wait": 1}, {"scroll": 900, "for": 2}].`);
  return steps.map((step, index) => {
    const name = `${where === "steps" ? "Step" : `"${where}" step`} ${index + 1} ${JSON.stringify(step)}`;
    const fail = (why) => { throw new Problem(`${name}: ${why}`); };
    if (!step || typeof step !== "object" || Array.isArray(step)) fail(`must be an object like {"wait": 1}.`);
    const verbs = Object.keys(step).filter((key) => VERBS.includes(key));
    if (verbs.length !== 1) fail(`needs exactly one of ${VERBS.join(", ")}.`);
    const [verb] = verbs;
    const value = step[verb];
    const known = [verb, "note", ...(EXTRAS[verb] ?? [])];
    const odd = Object.keys(step).find((key) => !known.includes(key));
    if (odd) fail(`"${odd}" means nothing here. "${verb}" takes ${known.slice(2).map((key) => `"${key}"`).join(" and ") || "nothing else"}.`);
    for (const key of ["for", "per"]) if (step[key] !== undefined && !(step[key] >= 0 && step[key] <= 120)) fail(`"${key}" is a number of seconds.`);
    if (verb === "wait" && !(value >= 0)) fail("wait takes a number of seconds.");
    if (verb === "scroll" && !Number.isFinite(value)) fail("scroll takes a number of px, negative to go up.");
    if (verb === "scrollTo" && (typeof value !== "string" || !value)) fail(`scrollTo takes "top", "bottom" or a target like "#pricing".`);
    if (["move", "hover", "click"].includes(verb) && !isTarget(value)) fail(`${verb} takes a target: a CSS selector, "text=Sign up", or [x, y] in px.`);
    if (verb === "waitFor" && (typeof value !== "string" || !value)) fail("waitFor takes a CSS selector or \"text=…\".");
    if ((verb === "type" || verb === "press") && (typeof value !== "string" || !value)) fail(`${verb} takes a text.`);
    if (verb === "type" && step.into !== undefined && !isTarget(step.into)) fail(`"into" takes a target.`);
    if (verb === "drag" && !(Array.isArray(value) && value.length === 2 && value.every(isTarget))) fail("drag takes two targets: [from, to].");
    if (verb === "swipe") {
      if (!["up", "down", "left", "right"].includes(value)) fail(`swipe takes "up", "down", "left" or "right" (where the finger goes).`);
      if (!touch) fail("swipe needs a touch view (phone or tablet). Use scroll or drag here.");
    }
    return { ...step, index: index + 1, name, verb };
  });
}

function addressOf(source, folder) {
  if (/^(https?|file|data):/i.test(source)) return source;
  const file = isAbsolute(source) ? source : resolve(folder, source);
  if (existsSync(file)) return pathToFileURL(file).href;
  if (/\.html?$/i.test(source) && !/^[\w-]+(\.[\w-]+)+\//.test(source)) throw new Problem(`There is no file ${file}.`);
  return `${/^(localhost|127\.|0\.0\.0\.0|\[::1\]|192\.168\.|10\.)/.test(source) ? "http" : "https"}://${source}`;
}

/** Puts the recipe and the command line together (the command line wins) and checks both. */
function planOf(options) {
  let recipe = options.recipe ?? {};
  let source = options.source;
  let folder = process.cwd();
  if (typeof source === "string" && /\.json$/i.test(source) && !/^https?:/i.test(source)) {
    const file = resolve(source);
    if (!existsSync(file)) throw new Problem(`There is no recipe at ${file}.`);
    try {
      recipe = JSON.parse(readFileSync(file, "utf8"));
    } catch (error) {
      throw new Problem(`${file} is not valid JSON: ${error.message}`);
    }
    folder = dirname(file);
    source = recipe.url;
    if (!source) throw new Problem(`${file} has no "url".`);
  }
  source ??= recipe.url;
  if (!source) throw new Problem("What should be filmed? Give a web address, an HTML file or a recipe.json.");
  const odd = Object.keys(recipe).find((key) => !RECIPE.includes(key));
  if (odd) throw new Problem(`"${odd}" is not something a recipe can say. It knows: ${RECIPE.slice(0, -2).join(", ")}.`);

  const pick = (key, fallback) => options[key] ?? recipe[key] ?? fallback;
  const name = String(pick("view", "laptop"));
  const size = name.match(/^(\d+)x(\d+)$/);
  if (!size && !VIEWS[name]) throw new Problem(`There is no view "${name}". Views: ${Object.keys(VIEWS).join(", ")}, or a size like 1280x800.`);
  let view = VIEWS[name];
  if (size) {
    const [width, height] = [Number(size[1]), Number(size[2])];
    const small = width <= 500;
    view = { height, scale: small ? 3 : 2, touch: small, width, ...(small && { agent: IPHONE }) };
    if (width < 200 || height < 200 || width > 4096 || height > 4096) throw new Problem(`A view of ${name} is out of range (200 to 4096 px a side).`);
  }
  const isPhone = name === "phone" || (size && view.agent === IPHONE);
  if (recipe.touch !== undefined) view = { ...view, touch: Boolean(recipe.touch) };

  const number = (key, fallback, low, high) => {
    const value = Number(pick(key, fallback));
    if (!(value >= low && value <= high)) throw new Problem(`"${key}" must be a number from ${low} to ${high}, not ${JSON.stringify(pick(key, fallback))}.`);
    return value;
  };
  const steps = checkSteps(recipe.steps, "steps", view.touch);
  const before = checkSteps(recipe.before, "before", view.touch);
  const points = [...steps].some((step) => ["move", "hover", "click", "drag"].includes(step.verb) || (step.verb === "type" && step.into));
  const cursor = recipe.cursor ?? (points || view.touch);
  const hide = [recipe.hide ?? []].flat();
  if (!hide.every((one) => typeof one === "string")) throw new Problem(`"hide" takes a list of CSS selectors.`);
  const hidden = [...(recipe.banners ? [] : BANNERS), ...hide];
  const seconds = options.seconds ?? recipe.seconds;
  const date = recipe.date === undefined ? Date.now() : Date.parse(recipe.date);
  if (Number.isNaN(date)) throw new Problem(`"date" must look like "2026-03-12T09:41".`);
  const storage = options.storage ? resolve(options.storage) : recipe.storage && resolve(folder, recipe.storage);
  if (storage && !existsSync(storage)) throw new Problem(`There is no saved session at ${storage}. Make it with: record.mjs --login <url> --storage ${storage}`);
  return {
    before,
    // One rule each: a selector the browser does not know must not take the others with it.
    css: [...hidden.map((one) => `${one}{display:none!important}`), recipe.css ?? ""].join("\n"),
    cursor: Boolean(cursor),
    cursorSize: typeof cursor === "number" ? clamp(cursor, 0.5, 4) : 1.25,
    dark: Boolean(pick("dark", false)),
    date,
    fps: number("fps", 60, 1, 120),
    isPhone,
    locale: recipe.locale,
    safeArea: pick("safeArea", undefined),
    scale: number("scale", view.scale, 1, 4),
    seconds: seconds === undefined ? undefined : number("seconds", 10, 0.1, 600),
    settle: number("settle", 2, 0, 60),
    steps,
    storage,
    url: addressOf(source, folder),
    view,
    viewTransitions: Boolean(recipe.viewTransitions),
  };
}

// ── The film ─────────────────────────────────────────────────────────────────────────────────────────────────

/** Minimum jerk: how a hand starts and stops. */
const reach = (t) => t * t * t * (10 + t * (-15 + 6 * t));
/** Requests worth waiting for. A picture that is still loading does not belong in a film. */
const AWAITED = new Set(["document", "stylesheet", "image", "font", "script", "fetch", "xhr"]);
class Enough extends Error {}

class Film {
  frame = 0;
  filming = false;
  length = Infinity;
  take = null;
  open = new Map();
  slow = new Set();
  patience = 10_000;
  pointer = { goal: 0, press: 0, pressing: 0, shown: 0, x: 0, y: 0 };

  constructor(page, cdp, plan, log) {
    Object.assign(this, { cdp, log, page, plan });
    this.ms = 1000 / plan.fps;
    this.touch = plan.view.touch;
    this.size = plan.view;
    Object.assign(this.pointer, { x: Math.round(this.size.width * 0.6), y: Math.round(this.size.height * 0.64) });
    if (!this.touch) this.pointer.goal = this.pointer.shown = 1;
    page.on("request", (request) => AWAITED.has(request.resourceType()) && this.open.set(request, Date.now()));
    for (const type of ["requestfinished", "requestfailed"]) page.on(type, (request) => this.open.delete(request));
    page.context().on("page", (other) => other !== page && log("! The page opened a new tab. The film stays on the first one."));
    page.on("crash", () => { this.crashed = true; });
  }

  /** Whether a request is worth another moment. One that takes too long (a live connection, a dead tracker) is let be, and its kind from then on. */
  worth([request, since]) {
    const age = Date.now() - since;
    if (age < 200) return true;
    const kind = `${request.resourceType()} ${URL.canParse(request.url()) ? new URL(request.url()).host : ""}`;
    if (age >= this.patience) this.slow.add(kind);
    return age < this.patience && !this.slow.has(kind);
  }

  /** Waits in real time until nothing is loading. */
  async quiet() {
    const from = Date.now();
    let waited = false;
    while ([...this.open].some((entry) => this.worth(entry)) && Date.now() - from < this.patience * 2) {
      waited = true;
      await sleep(4);
    }
    return waited;
  }

  /** Runs `work` in the page; when the page is just leaving for another one, waits for that one first. */
  async inPage(work, value) {
    for (let tries = 0; ; tries += 1) {
      let timer;
      const stuck = new Promise((_, fail) => {
        timer = setTimeout(() => fail(new Problem(`The page stopped drawing ${(this.frame / this.plan.fps).toFixed(1)} s into the film. Try again, or leave out the step before that moment.`)), 60_000);
      });
      try {
        return await Promise.race([this.page.evaluate(work, value), stuck]);
      } catch (error) {
        if (error instanceof Problem) throw error;
        const text = String(error?.message);
        if (this.crashed || /crashed|has been closed/i.test(text)) throw new Problem("The page crashed while it was filmed. Try a smaller --scale, or a shorter film.");
        if (tries > 8 || !/context was destroyed|cannot find context|navigat|reading '(advance|render|paint)'/i.test(text)) throw error;
        await this.page.waitForLoadState("load", { timeout: 20_000 }).catch(() => {});
        await this.quiet();
        await sleep(20);
      } finally {
        clearTimeout(timer);
      }
    }
  }

  children(call) {
    const others = this.page.frames().filter((frame) => frame !== this.page.mainFrame() && !frame.isDetached());
    if (!others.length) return null;
    const all = others.map((frame) => frame.evaluate(call, this.ms).catch(() => {}));
    return Promise.race([Promise.all(all), sleep(1500)]);
  }

  /** One picture: time moves, the input lands, the page draws, the picture is taken. */
  async step(input, scroll) {
    if (this.filming && this.frame >= this.length) throw new Enough();
    const { ms, pointer } = this;
    await Promise.all([this.inPage((time) => window.__film.advance(time), ms), this.children((time) => window.__film?.advance(time))]);
    await input?.();
    const follow = (value, goal, pace) => (Math.abs(goal - value) < 0.004 ? goal : goal + (value - goal) * Math.exp(-ms / pace));
    pointer.press = follow(pointer.press, pointer.pressing, pointer.pressing ? 22 : 55);
    pointer.shown = follow(pointer.shown, pointer.goal, 60);
    const drawn = { press: pointer.press, scale: this.touch ? 1 : this.plan.cursorSize, shown: this.plan.cursor ? pointer.shown : 0, touch: this.touch, x: pointer.x, y: pointer.y };
    await this.children((time) => window.__film?.render({ ms: time }));
    const { skipped } = await this.inPage((all) => window.__film.render(all), { ms, pointer: drawn, scroll });
    if (skipped && !this.told) {
      this.told = true;
      this.log('! The page uses view transitions; they are left out, so the change happens at once. "viewTransitions": true in the recipe films them, but takes longer.');
    }
    // What the page asked for in this frame belongs in this frame.
    for (let round = 0; round < 8 && (await this.quiet()); round += 1) await this.inPage(() => window.__film.paint());
    if (!this.filming) return;
    await this.take?.(this.frame);
    this.frame += 1;
  }

  shoot() {
    return this.cdp.send("Page.captureScreenshot", { captureBeyondViewport: false, format: "png", optimizeForSpeed: true }).then(({ data }) => Buffer.from(data, "base64"));
  }

  frames(seconds) {
    return Math.max(1, Math.round(seconds * this.plan.fps));
  }

  async hold(seconds) {
    if (seconds <= 0) return;
    // The mouse is told again where it is, so what moves under it lights up as it would.
    for (let left = this.frames(seconds); left > 0; left -= 1) await this.step();
  }

  // ── Targets ──

  async find(target, step) {
    if (isPoint(target)) return { at: target };
    const locator = this.page.locator(target).filter({ visible: true });
    const until = Date.now() + (this.filming ? 10_000 : 15_000);
    for (let tries = 0; ; tries += 1) {
      let count = 0;
      try {
        count = await locator.count();
      } catch (error) {
        if (!/context|navigat/i.test(error.message)) throw new Problem(`${step.name}: "${target}" is not a target the browser understands. Use a CSS selector or "text=Sign up".`);
      }
      if (count) return { handle: await locator.first().elementHandle(), locator: locator.first(), target };
      // It may still be on its way: up to 4 seconds of the page's own time.
      if (tries > 4 * this.plan.fps || Date.now() > until) break;
      await this.step();
    }
    throw new Problem(`Target "${target}" was not found at ${step.name.toLowerCase().split(" {")[0]}.${await this.closest(target)}`);
  }

  async closest(target) {
    const texts = await this.inPage(() => window.__film.texts());
    if (!texts.length) return " There are no visible buttons, links or fields on the page at that moment.";
    const wanted = target.replace(/^text=|["']/g, "").toLowerCase();
    const pairs = (text) => new Set([...text].slice(1).map((letter, index) => text[index] + letter));
    const mine = pairs(wanted);
    const score = (text) => {
      const other = pairs(text.toLowerCase());
      return (2 * [...mine].filter((pair) => other.has(pair)).length) / (mine.size + other.size || 1) + (text.toLowerCase().includes(wanted) ? 1 : 0);
    };
    const near = texts.map((text) => [score(text), text]).sort((a, b) => b[0] - a[0]).slice(0, 8);
    return ` Visible at that moment: ${near.map(([, text]) => `"${text}"`).join(", ")}.`;
  }

  async spot(place) {
    if (place.at) return { inside: true, x: place.at[0], y: place.at[1] };
    try {
      return await place.handle.evaluate((element) => (element.isConnected ? window.__film.spot(element) : null)) ?? (await this.again(place));
    } catch {
      return this.again(place);
    }
  }

  /** The page drew its parts anew: the same target, looked up again. */
  async again(place) {
    place.handle = await place.locator.elementHandle({ timeout: 5000 }).catch(() => null);
    if (!place.handle) throw new Problem(`"${place.target}" went away while the pointer was on its way to it.`);
    return place.handle.evaluate((element) => window.__film.spot(element));
  }

  // ── The pointer ──

  mouse(type) {
    const { x, y } = this.pointer;
    return type === "move" ? this.page.mouse.move(x, y) : this.page.mouse[type]();
  }

  finger(type, points = [this.pointer]) {
    return this.cdp.send("Input.dispatchTouchEvent", { touchPoints: type === "touchEnd" ? [] : points.map(({ x, y }) => ({ x, y })), type });
  }

  /** Scrolls until the target is in view, when it is not. */
  async reveal(place) {
    if (place.at) return;
    const far = await place.handle.evaluate((element) => window.__film.startScroll({ how: "show" }, element)).catch(() => null);
    if (far && far.far > 2) await this.drive(clamp(0.5 + (0.55 * far.far) / far.view, 0.5, 2.2));
  }

  /** A hand's way to a place: a slight bow, slow at both ends. The place may move meanwhile. */
  async travel(place, seconds, input = () => this.mouse("move"), bow = 0.07) {
    const from = { x: this.pointer.x, y: this.pointer.y };
    let to = await this.spot(place);
    const far = Math.hypot(to.x - from.x, to.y - from.y);
    if (far < 1 && seconds === undefined) return to;
    const count = this.frames(seconds ?? 0.28 + 0.3 * Math.log2(1 + far / 200));
    const side = to.x >= from.x ? 1 : -1;
    for (let index = 1; index <= count; index += 1) {
      if (!place.at) to = await this.spot(place);
      const t = reach((index / count) ** 0.92);
      const lift = Math.min(70 / (far || 1), bow) * side;
      const middle = { x: (from.x + to.x) / 2 + (to.y - from.y) * lift, y: (from.y + to.y) / 2 - (to.x - from.x) * lift };
      const u = 1 - t;
      this.pointer.x = u * u * from.x + 2 * u * t * middle.x + t * t * to.x;
      this.pointer.y = u * u * from.y + 2 * u * t * middle.y + t * t * to.y;
      await this.step(input);
    }
    return to;
  }

  async goTo(target, step, seconds) {
    const place = await this.find(target, step);
    await this.reveal(place);
    this.warn(await this.travel(place, seconds), step);
    return place;
  }

  warn({ covered, inside }, step) {
    if (covered) this.log(`! ${step.name}: ${covered} lies on top of the target. If it is a banner, add its selector to "hide".`);
    if (!inside) this.log(`! ${step.name}: the target is outside of the view.`);
  }

  async tap(target, step) {
    const place = await this.find(target, step);
    await this.reveal(place);
    const at = await this.spot(place);
    this.warn(at, step);
    Object.assign(this.pointer, { goal: 1, x: at.x, y: at.y });
    await this.hold(0.16);
    this.pointer.pressing = 1;
    await this.step(() => this.finger("touchStart"));
    // Held for half a real second a touch becomes a long press, so the finger lifts on the next frame.
    await this.step(() => this.finger("touchEnd"));
    await this.hold(0.06);
    Object.assign(this.pointer, { goal: 0, pressing: 0 });
    await this.hold(0.3);
  }

  async click(target, step) {
    if (this.touch) return this.tap(target, step);
    await this.goTo(target, step, step.verb === "click" ? step.for : undefined);
    await this.hold(0.12);
    this.pointer.pressing = 1;
    await this.step(() => this.mouse("down"));
    await this.hold(0.07);
    this.pointer.pressing = 0;
    await this.step(() => this.mouse("up"));
    await this.hold(0.25);
  }

  async drag([from, to], step) {
    const start = await this.find(from, step);
    if (!this.touch) {
      await this.goTo(from, step);
      await this.hold(0.1);
      this.pointer.pressing = 1;
      await this.step(() => this.mouse("down"));
      await this.travel(await this.find(to, step), step.for ?? 1, undefined, 0.03);
      await this.hold(0.1);
      this.pointer.pressing = 0;
      await this.step(() => this.mouse("up"));
      return this.hold(0.2);
    }
    await this.reveal(start);
    const at = await this.spot(start);
    const goal = await this.find(to, step);
    const end = await this.spot(goal);
    await this.land(at, Math.sign(end.x - at.x), Math.sign(end.y - at.y), Math.abs(end.x - at.x) > Math.abs(end.y - at.y));
    await this.travel(goal, step.for ?? 1, () => this.finger("touchMove"), 0.03);
    await this.hold(0.1);
    return this.lift(0, 0);
  }

  /** The finger comes down. A first jerk past the touch slop tells the browser at once that this is no long press. */
  async land(at, dx, dy, sideways) {
    Object.assign(this.pointer, { goal: 1, x: at.x, y: at.y });
    await this.hold(0.14);
    this.pointer.pressing = 1;
    await this.inPage(([x, y]) => window.__film.touch(x, y), [at.x, at.y]);
    await this.step(async () => {
      await this.finger("touchStart");
      await this.finger("touchMove", [{ x: at.x + (sideways ? 18 * dx : 0), y: at.y + (sideways ? 0 : 18 * dy) }]);
      await this.finger("touchMove");
    });
  }

  async lift(vx, vy) {
    Object.assign(this.pointer, { goal: 0, pressing: 0 });
    // The browser flings on its own when the finger was moving just now in real time; the clock's own coasting takes over instead.
    await sleep(60);
    await this.step(async () => {
      await this.finger("touchEnd");
      await this.inPage(([x, y]) => window.__film.release(x, y), [vx, vy]);
    });
  }

  async swipe(step) {
    const { height, width } = this.size;
    const direction = step.swipe;
    const sideways = direction === "left" || direction === "right";
    const sign = direction === "left" || direction === "up" ? -1 : 1;
    let middle = { x: width * 0.56, y: height * 0.52 };
    if (step.on) {
      const place = await this.find(step.on, step);
      await this.reveal(place);
      middle = await this.spot(place);
    }
    const far = (sideways ? width * 0.58 : height * 0.42) * sign;
    const at = sideways ? { x: width / 2 - far / 2, y: middle.y } : { x: middle.x, y: clamp(middle.y, height * 0.35, height * 0.65) - far / 2 };
    const seconds = step.for ?? 0.34;
    await this.land(at, Math.sign(far), Math.sign(far), sideways);
    const count = this.frames(seconds);
    for (let index = 1; index <= count; index += 1) {
      const t = index / count;
      const way = far * (0.4 * t + 0.6 * t * t);
      const sag = Math.sin(t * Math.PI * 0.6) * 9;
      Object.assign(this.pointer, sideways ? { x: at.x + way, y: at.y + sag } : { x: at.x + sag, y: at.y + way });
      await this.step(() => this.finger("touchMove"));
    }
    const speed = (-far * 1.6) / seconds;
    await this.lift(sideways ? speed : 0, sideways ? 0 : speed);
    await this.hold(1.1);
  }

  // ── Scrolling ──

  async drive(seconds) {
    const count = this.frames(seconds);
    const over = !this.touch && this.plan.cursor;
    for (let index = 1; index <= count; index += 1) await this.step(over ? () => this.mouse("move") : undefined, reach(index / count));
  }

  async scroll(what, step, target, inside) {
    const seconds = (far, view) => step.for ?? clamp(0.6 + (0.65 * far) / view, 0.6, 4);
    const start = (handle) => handle.evaluate((element, [how, isInside]) => window.__film.startScroll(how, isInside ? null : element, isInside ? element : null), [what, Boolean(inside)]);
    const place = target ?? inside;
    const way = place ? await start(place.handle) : await this.inPage((how) => window.__film.startScroll(how), what);
    if (way && (way.far >= 1 || !what.by)) return this.drive(seconds(way.far, way.view));
    if (way || inside) {
      this.log(`! ${step.name}: ${inside ? "it does not scroll" : "the page is already at its end"}.`);
      return this.hold(step.for ?? 0.5);
    }
    if (!what.by) throw new Problem(`${step.name}: nothing on this page scrolls. If a banner or a dialog locks it, close that first with a click in "before".`);
    // Nothing scrolls by itself: some pages listen to the wheel and move their content on their own.
    const { height, width } = this.size;
    if (!this.plan.cursor) await this.page.mouse.move(width / 2, height / 2);
    const count = this.frames(seconds(Math.abs(what.by), height));
    for (let index = 1; index <= count; index += 1) {
      await this.step(() => this.page.mouse.wheel(0, what.by * (reach(index / count) - reach((index - 1) / count))));
    }
  }

  // ── The steps ──

  async play(step) {
    const { verb } = step;
    const value = step[verb];
    if (verb === "wait") return this.hold(value);
    if (verb === "waitFor") {
      const locator = this.page.locator(value).filter({ visible: true });
      for (const until = Date.now() + 30_000; Date.now() < until; await this.step()) {
        if (await locator.count().catch(() => 0)) return;
        if (!this.filming) await sleep(10);
      }
      throw new Problem(`${step.name}: "${value}" did not appear within 30 seconds.${await this.closest(value)}`);
    }
    if (verb === "scroll") return this.scroll({ by: value }, step, null, step.in && (await this.find(step.in, step)));
    if (verb === "scrollTo") {
      if (value === "top" || value === "bottom") return this.scroll({ to: value }, step);
      return this.scroll({ how: "start" }, step, await this.find(value, step));
    }
    if (verb === "click") return this.click(value, step);
    if (verb === "drag") return this.drag(value, step);
    if (verb === "swipe") return this.swipe(step);
    if (verb === "move" || verb === "hover") {
      if (this.touch) {
        this.log(`! ${step.name}: a finger does not hover, so this only waits.`);
        return this.hold(step.for ?? 0.6);
      }
      await this.goTo(value, step, step.for);
      return verb === "hover" ? this.hold(0.6) : undefined;
    }
    if (verb === "press") {
      await this.step(() => this.page.keyboard.press(value).catch((error) => {
        throw /unknown key/i.test(error.message) ? new Problem(`${step.name}: there is no key "${value}". Use names like Enter, Escape, Tab, ArrowDown, ControlOrMeta+K.`) : error;
      }));
      return this.hold(0.2);
    }
    if (step.into) await this.click(step.into, step);
    return this.write([...value], step.per ?? 0.06);
  }

  /** Typing with a rhythm: no two keys the same, a breath after a word or a sentence. */
  async write(letters, per) {
    let owed = 0;
    let seed = 11;
    for (const letter of letters) {
      await this.step(() => (letter === "\n" ? this.page.keyboard.press("Enter") : this.page.keyboard.type(letter)));
      seed = (seed * 48_271) % 2_147_483_647;
      const breath = /[.,!?\n]/.test(letter) ? 2.4 : letter === " " ? 1.25 : 1;
      owed += per * breath * (0.7 + 0.6 * (seed / 2_147_483_647)) - 1 / this.plan.fps;
      while (owed > 0.5 / this.plan.fps) {
        await this.step();
        owed -= 1 / this.plan.fps;
      }
    }
    await this.hold(0.2);
  }

  /** A film without a script: a short hold, then from section to section, as far as the time allows. */
  async tour(seconds) {
    const { from, stops, view } = await this.inPage(() => window.__film.tour());
    const opening = Math.min(1.1, seconds * 0.14);
    const ending = 0.5;
    const rest = 0.75;
    const ways = stops.map((at, index) => at - (index ? stops[index - 1] : from));
    const legs = ways.map((way) => 0.6 + (0.62 * way) / view);
    let count = stops.length;
    while (count > 0 && opening + ending + sum(legs.slice(0, count)) + rest * count > seconds) count -= 1;
    if (!stops.length) return this.hold(seconds);
    if (!count) {
      // Not even the first section can be reached at a calm pace: go as far as is comfortable.
      const time = seconds - opening - ending;
      if (time < 0.8) return this.hold(seconds);
      await this.hold(opening);
      const way = clamp(((time - 0.6) / 0.62) * view, view * 0.3, ways[0]);
      await this.inPage((by) => window.__film.startScroll({ by }), way);
      await this.drive(time);
      return this.hold(ending);
    }
    // Time left over goes to the pace first, then to the pauses.
    const moving = sum(legs.slice(0, count));
    const left = seconds - opening - ending - moving - rest * count;
    const slower = Math.min(1.5, 1 + (left * 0.6) / moving);
    const pause = rest + (left - moving * (slower - 1)) / (count + 1);
    await this.hold(opening + pause - rest);
    for (let index = 0; index < count; index += 1) {
      await this.inPage((stop) => window.__film.startScroll({ stop }), index);
      await this.drive(legs[index] * slower);
      await this.hold(pause);
    }
    return this.hold(ending);
  }

  /** A guess of how long the steps take, for the progress line. */
  guess(steps) {
    const one = (step) => {
      const view = this.size.height;
      if (step.verb === "wait") return step.wait;
      if (step.verb === "scroll") return step.for ?? clamp(0.6 + (0.65 * Math.abs(step.scroll)) / view, 0.6, 4);
      if (step.verb === "scrollTo") return step.for ?? 1.8;
      if (step.verb === "swipe") return (step.for ?? 0.34) + 1.25;
      if (step.verb === "drag") return (step.for ?? 1) + 1.2;
      if (step.verb === "type") return step.type.length * (step.per ?? 0.06) * 1.1 + (step.into ? 1.6 : 0) + 0.2;
      if (step.verb === "press" || step.verb === "waitFor") return 0.2;
      return (step.for ?? 0.8) + (step.verb === "click" ? 0.5 : 0) + (step.verb === "hover" ? 0.6 : 0);
    };
    return sum(steps.map(one));
  }
}

// ── The pictures on their way into the file ──────────────────────────────────────────────────────────────────

/** Screenshots are full-range RGB; players expect bt709 in video range, and say so in the file. */
const COLOUR = "scale=out_color_matrix=bt709:out_range=tv:flags=bicubic+accurate_rnd+full_chroma_int+full_chroma_inp,format=yuv420p,setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=bt709";
function encoder(file, fps) {
  const run = ffmpeg([
    "-y", "-f", "image2pipe", "-framerate", String(fps), "-c:v", "png", "-i", "-",
    "-vf", `crop=trunc(iw/2)*2:trunc(ih/2)*2:0:0,${COLOUR}`,
    "-an", "-c:v", "libx264", "-preset", "medium", "-crf", "12", "-g", String(Math.max(1, Math.round(fps / 2))), "-pix_fmt", "yuv420p",
    "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", "-movflags", "+faststart", "-f", "mp4", file,
  ], { stdio: ["pipe", "ignore", "pipe"] });
  const errors = [];
  run.stderr.on("data", (part) => errors.push(part));
  run.stdin.on("error", () => {});
  const closed = once(run, "close");
  const failed = () => new Problem(`ffmpeg stopped: ${Buffer.concat(errors).toString().trim().split("\n").slice(-3).join("\n") || "no reason given"}`);
  return {
    async add(picture) {
      if (run.exitCode !== null) throw failed();
      if (!run.stdin.write(picture)) await Promise.race([once(run.stdin, "drain"), closed]);
    },
    async end() {
      run.stdin.end();
      const [code] = await closed;
      if (code) throw failed();
    },
    stop: () => run.kill("SIGKILL"),
  };
}

function progress(log) {
  const live = process.stderr.isTTY;
  const from = Date.now();
  let last = 0;
  return {
    done: () => live && last && process.stderr.write("\r\x1b[K"),
    tell(frame, fps, total) {
      const now = Date.now();
      if (now - (last || from) < (live ? 1000 : 5000)) return;
      last = now;
      const left = total > frame ? Math.round(((now - from) / frame) * (total - frame) / 1000) : 0;
      const text = `  frame ${frame}${total ? ` of ~${total}, ${Math.min(99, Math.floor((frame / total) * 100))} %` : ""} (${(frame / fps).toFixed(1)} s of film)${left ? `, about ${left} s left` : ""}`;
      if (live) process.stderr.write(`\r\x1b[K${text}`);
      else log(text);
    },
  };
}

// ── Opening the page ─────────────────────────────────────────────────────────────────────────────────────────

/**
 * Where a page starts on a phone, as a phone's browser does it: below the status bar, unless it asks for the whole
 * screen with viewport-fit=cover. `safeArea` in the recipe decides otherwise.
 */
async function fitPhone(film) {
  const { cdp, page, plan } = film;
  if (!plan.isPhone) return;
  const covers = () => film.inPage(() => [...document.querySelectorAll('meta[name="viewport" i]')].some((meta) => /viewport-fit\s*=\s*cover/i.test(meta.content)));
  const below = plan.safeArea ?? !(await covers());
  if (film.below === below) return;
  film.below = below;
  film.size = { ...plan.view, height: plan.view.height - (below ? PHONE_BARS.top : 0) };
  await page.setViewportSize({ height: film.size.height, width: film.size.width });
  await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { bottom: PHONE_BARS.bottom, left: 0, right: 0, top: below ? 0 : PHONE_BARS.top } }).catch(() => {});
}

async function visit(film, url) {
  const { page } = film;
  let response;
  try {
    response = await page.goto(url, { timeout: 45_000, waitUntil: "commit" });
  } catch (error) {
    const text = String(error?.message);
    const host = URL.canParse(url) ? new URL(url).host || url : url;
    if (/ERR_CONNECTION_REFUSED/.test(text)) throw new Problem(`Nothing answers at ${host}. Is the server running?`);
    if (/ERR_NAME_NOT_RESOLVED|ERR_ADDRESS/.test(text)) throw new Problem(`There is no site at ${host}. Check the address and the connection.`);
    if (/ERR_INTERNET_DISCONNECTED|ERR_NETWORK/.test(text)) throw new Problem("There is no internet connection.");
    if (/ERR_CERT|ERR_SSL/.test(text)) throw new Problem(`The security certificate of ${host} is not valid, so the browser will not open it.`);
    if (/ERR_FILE_NOT_FOUND/.test(text)) throw new Problem(`There is no file ${url}.`);
    if (/invalid url/i.test(text)) throw new Problem(`"${url}" is not a web address.`);
    throw new Problem(`The page did not load: ${text.split("\n")[0].replace(/^page\.goto: /, "")}`);
  }
  const status = response?.status() ?? 200;
  if (status === 401 || status === 403) film.log(`! The page answered ${status}: it wants a login, or turns automated browsers away. For a login see --login.`);
  else if (status >= 400) throw new Problem(`The page answered with an error (${status}). Check the address: ${url}`);

  // Early, before the page has measured itself.
  if (film.plan.isPhone) {
    for (let tries = 0; tries < 400 && !(await film.inPage(() => Boolean(document.body))); tries += 1) await sleep(5);
    await fitPhone(film);
  }

  // Loading is real; the page's own clock only moves when the page waits for it.
  const until = Date.now() + 45_000;
  let calm = Date.now();
  while (Date.now() < until && (await film.inPage(() => document.readyState)) !== "complete") {
    if (await film.quiet()) calm = Date.now();
    if (Date.now() - calm > 400) await film.step();
    else await sleep(15);
  }
  await film.quiet();
  await Promise.race([film.inPage(() => document.fonts.ready.then(() => true)), sleep(5000)]);
  await fitPhone(film);
}

async function agentOf(browser) {
  const page = await browser.newPage();
  const agent = await page.evaluate(() => navigator.userAgent);
  await page.close();
  return agent.replace("HeadlessChrome", "Chrome");
}

/**
 * Films a page, or takes one picture of it.
 * options: { source | recipe, out, view, seconds, scale, fps, dark, storage, safeArea, shot, log }
 * `source` is a web address, an HTML file or a recipe.json; `recipe` is the same as an object. `shot` is a second.
 * Returns { file, width, height, seconds, frames, fps }.
 */
export async function record(options) {
  const log = options.log ?? ((text) => console.error(text));
  const plan = planOf(options);
  const still = options.shot !== undefined;
  const file = resolve(options.out ?? (still ? "shot.png" : "clip.mp4"));
  const wanted = still ? [".png"] : [".mp4", ".m4v", ".mov"];
  if (!wanted.includes(extname(file).toLowerCase())) throw new Problem(`The ${still ? "picture" : "film"} must end in ${wanted[0]}, not "${extname(file)}".`);
  if (still && !(Number(options.shot) >= 0)) throw new Problem("--shot takes the second to take the picture at, like --shot 2.5.");
  mkdirSync(dirname(file), { recursive: true });
  const { fps, scale, view } = plan;
  if (Math.max(view.width, view.height) * scale > 4096) log(`! ${view.width * scale}x${view.height * scale} px is more than many players can show (4096). A smaller --scale is safer.`);

  const browser = await launch({ args: [...FLAGS, ...(plan.viewTransitions ? [] : FAST), `--force-device-scale-factor=${scale}`] });
  const part = join(dirname(file), `.${Date.now().toString(36)}.part`);
  let video;
  try {
    const context = await browser.newContext({
      colorScheme: plan.dark ? "dark" : "light", deviceScaleFactor: scale, hasTouch: Boolean(view.touch), isMobile: Boolean(view.touch), reducedMotion: "no-preference",
      serviceWorkers: "block", userAgent: view.agent ?? (await agentOf(browser)), viewport: { height: view.height, width: view.width },
      ...(plan.locale && { locale: plan.locale }), ...(plan.storage && { storageState: plan.storage }),
    }).catch((error) => { throw plan.storage && /storage|json/i.test(error.message) ? new Problem(`${plan.storage} is not a saved session. Make it again with --login.`) : error; });
    await context.addInitScript(pageScript, { css: plan.css, date: plan.date, mobile: Boolean(view.touch), seed: 7, viewTransitions: plan.viewTransitions });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    const film = new Film(page, cdp, plan, log);

    log(`Opening ${plan.url}`);
    await visit(film, plan.url);
    if (plan.isPhone) log(film.below ? `The page starts below the status bar (${film.size.height} px high).` : `The page fills the whole screen (${film.size.height} px high), under the status bar.`);
    const opened = Date.now();
    await film.hold(plan.settle);
    if (plan.settle) await sleep(Math.max(0, 800 - (Date.now() - opened)));
    for (const step of plan.before) await film.play(step);
    if (plan.before.length) await film.hold(0.8);
    film.patience = 3000;
    const banner = await film.inPage(() => window.__film.banner());
    if (banner) log(`! A cookie banner is in the picture (${banner}). Close it with a click in "before", or add it to "hide".`);

    const guess = plan.steps.length ? (plan.seconds ?? film.guess(plan.steps)) : (plan.seconds ?? 10);
    if (plan.seconds) film.length = Math.round(plan.seconds * fps);
    const bar = progress(log);
    let pixels;
    let picture;
    if (still) {
      film.length = Math.floor(Number(options.shot) * fps) + 1;
      film.take = async (frame) => {
        if (frame === film.length - 1) picture = await film.shoot();
      };
    } else {
      video = encoder(part, fps);
      film.take = async (frame) => {
        const shot = await film.shoot();
        pixels ??= [shot.readUInt32BE(16), shot.readUInt32BE(20)];
        await video.add(shot);
        bar.tell(frame + 1, fps, Math.round(guess * fps));
      };
    }
    film.filming = true;
    const from = Date.now();
    try {
      if (plan.steps.length) for (const step of plan.steps) await film.play(step);
      else await film.tour(plan.seconds ?? 10);
      if (still || plan.seconds) while (film.frame < film.length) await film.step();
    } catch (error) {
      if (!(error instanceof Enough)) throw error;
    }
    bar.done();
    if (still) {
      writeFileSync(file, picture);
      return { file, height: picture.readUInt32BE(20), width: picture.readUInt32BE(16) };
    }
    await video.end();
    renameSync(part, file);
    const [width, height] = pixels.map((size) => Math.floor(size / 2) * 2);
    return { file, fps, frames: film.frame, height, seconds: film.frame / fps, took: (Date.now() - from) / 1000, width };
  } finally {
    video?.stop();
    rmSync(part, { force: true });
    await browser.close().catch(() => {});
  }
}

/**
 * Opens a visible browser, lets the person sign in, and saves the session once they close the window.
 * `headless` and `opened` are only for a dry run.
 */
export async function login({ headless = false, log = (text) => console.error(text), opened, storage, url }) {
  if (!url || typeof url !== "string") throw new Problem("--login needs the address to sign in at.");
  if (!storage || typeof storage !== "string") throw new Problem("Say where to keep the session: --storage auth.json");
  const file = resolve(storage);
  let browser;
  // The browser of the setup has no window, so the person's own one is used, with an empty profile.
  for (const channel of headless ? [undefined] : ["chrome", "msedge"]) {
    browser ??= await launch({ args: ["--window-size=1280,900"], headless, strict: true, ...(channel && { channel }) }).catch(() => undefined);
  }
  if (!browser) throw new Problem("Signing in needs a browser with a window. Install Google Chrome or Microsoft Edge, then try again.");
  try {
    const context = await browser.newContext({ viewport: null, ...(existsSync(file) && { storageState: file }) });
    const closed = new Promise((done) => {
      context.on("page", (page) => page.on("close", () => context.pages().length || done("window")));
      browser.on("disconnected", () => done("browser"));
    });
    const page = await context.newPage();
    log("A browser window is open. Sign in there, then close the window to save the session.");
    await page.goto(addressOf(url, process.cwd()), { timeout: 60_000, waitUntil: "commit" }).catch((error) => {
      if (!page.isClosed()) throw new Problem(`${url} did not open: ${String(error.message).split("\n")[0]}`);
    });
    await opened?.(page);
    const how = await closed;
    const state = how === "window" ? await context.storageState({ indexedDB: true }).catch(() => null) : null;
    if (!state) throw new Problem("The browser was quit before the session could be saved. Try again, and close only the window.");
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(state), { mode: 0o600 });
    chmodSync(file, 0o600);
    return { cookies: state.cookies.length, file };
  } finally {
    await browser.close().catch(() => {});
  }
}
