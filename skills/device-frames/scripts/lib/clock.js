/**
 * The page's side of the recorder. `pageScript` is injected into every document before its own scripts,
 * so it must not use anything from outside its own body.
 *
 * Time stands still from the first line on and only moves when the recorder says so:
 *   advance(ms)   moves the clock and runs the timers that are due
 *   render(...)   scrolls, runs the frame callbacks, and moves every CSS transition, CSS animation,
 *                 Web Animation, SVG animation and video by the same amount
 * One advance and one render make the exact picture the page shows 1/60 s later, however long the screenshot takes.
 */
export function pageScript(config) {
  if (window.__film) return;
  const START = 1000;
  const real = {
    requestFrame: window.requestAnimationFrame.bind(window),
    setTimeout: window.setTimeout.bind(window),
    clearTimeout: window.clearTimeout.bind(window),
  };
  const isTop = window === window.top;
  const report = (error) => (window.reportError ? window.reportError(error) : console.error(error));

  // ── The clock ──────────────────────────────────────────────────────────────────────────────────────────────

  let time = START;
  let due = START;
  let reads = 0;
  const now = () => {
    // A script that spins until the clock moves would hang on a clock that stands still.
    reads += 1;
    if (reads > 50_000) time += 0.02;
    return time;
  };
  performance.now = now;

  const RealDate = Date;
  const today = () => Math.floor(config.date + now() - START);
  function FakeDate(...parts) {
    if (!new.target) return new RealDate(today()).toString();
    return Reflect.construct(RealDate, parts.length ? parts : [today()], new.target === FakeDate ? RealDate : new.target);
  }
  Object.setPrototypeOf(FakeDate, RealDate);
  FakeDate.prototype = RealDate.prototype;
  Object.defineProperty(FakeDate, "name", { value: "Date" });
  Object.defineProperty(RealDate.prototype, "constructor", { configurable: true, value: FakeDate, writable: true });
  FakeDate.now = today;
  window.Date = FakeDate;

  Object.defineProperty(Event.prototype, "timeStamp", { configurable: true, get: now });
  const timelineTime = Object.getOwnPropertyDescriptor(AnimationTimeline.prototype, "currentTime");
  Object.defineProperty(AnimationTimeline.prototype, "currentTime", {
    ...timelineTime,
    get() {
      return this === document.timeline ? now() : timelineTime.get.call(this);
    },
  });

  let seed = config.seed | 0;
  Math.random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // ── Timers and frame callbacks ─────────────────────────────────────────────────────────────────────────────

  let nextId = 1;
  let level = 0;
  let frames = new Map();
  let running = new Map();
  const timers = new Map();

  window.requestAnimationFrame = (callback) => {
    const id = nextId++;
    frames.set(id, callback);
    return id;
  };
  window.cancelAnimationFrame = (id) => {
    frames.delete(id);
    running.delete(id);
  };
  const schedule = (work, delay, repeat, args) => {
    const id = nextId++;
    // Like the browser: from the fifth nested timer on, no timer is shorter than 4 ms.
    const wait = Math.max(level >= 5 ? 4 : 0, Number(delay) || 0);
    const run = typeof work === "function" ? work : () => (0, eval)(String(work));
    timers.set(id, { args, at: time + wait, every: repeat ? Math.max(4, wait) : 0, id, level: level + 1, run });
    return id;
  };
  const unschedule = (id) => void timers.delete(Number(id));
  window.setTimeout = (work, delay = 0, ...args) => schedule(work, delay, false, args);
  window.setInterval = (work, delay = 0, ...args) => schedule(work, delay, true, args);
  window.clearTimeout = unschedule;
  window.clearInterval = unschedule;
  window.requestIdleCallback = (work) => schedule(() => work({ didTimeout: false, timeRemaining: () => 12 }), 1, false, []);
  window.cancelIdleCallback = unschedule;
  if (window.scheduler?.postTask) {
    const post = window.scheduler.postTask.bind(window.scheduler);
    window.scheduler.postTask = (work, options = {}) =>
      options.delay > 0
        ? new Promise((done) => schedule(done, options.delay, false, [])).then(() => post(work, { ...options, delay: 0 }))
        : post(work, options);
  }

  // Frameworks commit updates from a MessageChannel task, so a turn of the same queue lets them land.
  const turn = () =>
    new Promise((resolve) => {
      const channel = new MessageChannel();
      channel.port1.onmessage = () => {
        channel.port1.close();
        resolve();
      };
      channel.port2.postMessage(0);
    });

  const runTimers = async (until) => {
    for (let count = 0; count < 5000; count += 1) {
      let next;
      for (const timer of timers.values()) if (timer.at <= until && (!next || timer.at < next.at)) next = timer;
      if (!next) return;
      time = Math.max(time, next.at);
      if (next.every) next.at += next.every;
      else timers.delete(next.id);
      level = next.level;
      try {
        next.run(...next.args);
      } catch (error) {
        report(error);
      }
      level = 0;
      await (count < 200 ? turn() : null);
    }
  };
  const runFrames = async () => {
    running = frames;
    frames = new Map();
    for (const [id, callback] of running) {
      running.delete(id);
      try {
        callback(time);
      } catch (error) {
        report(error);
      }
      await null;
    }
  };

  // ── CSS transitions, CSS animations, Web Animations ────────────────────────────────────────────────────────
  // Each one is paused when it starts and moved by hand. What the page asks of it (pause, play, reverse) is kept.

  const motion = Animation.prototype;
  const native = { pause: motion.pause, play: motion.play };
  const stateOf = Object.getOwnPropertyDescriptor(motion, "playState");
  const startOf = Object.getOwnPropertyDescriptor(motion, "startTime");
  const ours = new WeakSet();
  const held = new WeakSet();
  let fresh = new WeakSet();

  const adopt = (animation, restart = true) => {
    if (ours.has(animation) || animation.timeline !== document.timeline) return;
    if (stateOf.get.call(animation) === "idle") return;
    ours.add(animation);
    native.pause.call(animation);
    if (restart) animation.currentTime = animation.playbackRate < 0 ? Number(animation.effect?.getComputedTiming().endTime) || 0 : 0;
    fresh.add(animation);
  };
  const shadows = [];
  const attach = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function attachShadow(options) {
    const root = attach.call(this, options);
    shadows.push(new WeakRef(root));
    root.addEventListener("animationstart", adoptAll, true);
    root.addEventListener("transitionrun", adoptAll, true);
    return root;
  };
  const animations = () => {
    const all = new Set(document.getAnimations());
    for (const ref of shadows) for (const animation of ref.deref()?.getAnimations() ?? []) all.add(animation);
    return all;
  };
  // Real time goes on while a picture is taken, so an animation is taken over the moment it starts.
  function adoptAll() {
    for (const animation of animations()) adopt(animation);
  }
  window.addEventListener("animationstart", adoptAll, true);
  window.addEventListener("transitionrun", adoptAll, true);

  const animate = Element.prototype.animate;
  Element.prototype.animate = function (...args) {
    const animation = animate.apply(this, args);
    adopt(animation);
    return animation;
  };
  motion.pause = function pause() {
    if (ours.has(this)) held.add(this);
    else native.pause.call(this);
  };
  motion.play = function play() {
    if (!ours.has(this)) {
      native.play.call(this);
      adopt(this, false);
      return;
    }
    held.delete(this);
    const end = Number(this.effect?.getComputedTiming().endTime);
    const at = Number(this.currentTime ?? 0);
    const state = stateOf.get.call(this);
    if (state === "idle" || state === "finished") {
      native.play.call(this);
      native.pause.call(this);
    }
    if (this.playbackRate < 0) this.currentTime = at <= 0 && Number.isFinite(end) ? end : at;
    else this.currentTime = at >= end ? 0 : at;
  };
  motion.reverse = function reverse() {
    adopt(this, false);
    this.playbackRate = -this.playbackRate;
    this.play();
  };
  Object.defineProperty(motion, "playState", {
    ...stateOf,
    get() {
      const state = stateOf.get.call(this);
      return state === "paused" && ours.has(this) && !held.has(this) ? "running" : state;
    },
  });
  // Motion libraries line an animation up with the page's clock through startTime, which would set it running.
  Object.defineProperty(motion, "startTime", {
    ...startOf,
    set(value) {
      if (!ours.has(this)) startOf.set.call(this, value);
    },
  });

  /** animation-play-state no longer reaches an animation that was paused by script, so it is read here. */
  const stopped = (animation) => {
    if (!(animation instanceof CSSAnimation) || !animation.effect?.target) return false;
    const style = getComputedStyle(animation.effect.target, animation.effect.pseudoElement);
    const states = style.animationPlayState.split(", ");
    return states[style.animationName.split(", ").indexOf(animation.animationName) % states.length] === "paused";
  };
  const stepAnimations = (ms) => {
    for (const animation of animations()) {
      if (animation.timeline !== document.timeline) continue;
      if (!ours.has(animation)) {
        adopt(animation);
        continue;
      }
      if (fresh.has(animation) || held.has(animation) || stopped(animation)) continue;
      const state = stateOf.get.call(animation);
      if (state === "running") native.pause.call(animation);
      else if (state !== "paused") continue;
      const rate = animation.playbackRate;
      if (!rate) continue;
      const next = Number(animation.currentTime ?? 0) + ms * rate;
      const end = Number(animation.effect?.getComputedTiming().endTime);
      if ((rate > 0 && next >= end) || (rate < 0 && next <= 0)) animation.finish();
      else animation.currentTime = next;
    }
    fresh = new WeakSet();
  };

  const drawings = new WeakMap();
  const stepDrawings = () => {
    for (const part of document.querySelectorAll("animate, animateTransform, animateMotion, set")) {
      let svg = part.ownerSVGElement;
      while (svg?.ownerSVGElement) svg = svg.ownerSVGElement;
      if (!svg?.setCurrentTime || drawings.get(svg)?.at === time) continue;
      const state = drawings.get(svg) ?? { from: time };
      state.at = time;
      drawings.set(svg, state);
      svg.pauseAnimations();
      svg.setCurrentTime((time - state.from) / 1000);
    }
  };

  // ── Video and audio ────────────────────────────────────────────────────────────────────────────────────────
  // The real player never runs. The element is moved to the right time for each picture, and the page hears the
  // events it would have heard.

  const media = HTMLMediaElement.prototype;
  const player = {
    pause: media.pause,
    paused: Object.getOwnPropertyDescriptor(media, "paused").get,
    time: Object.getOwnPropertyDescriptor(media, "currentTime"),
  };
  const playing = new Map();
  const seeking = new WeakSet();
  const tell = (element, type) => element.dispatchEvent(new Event(type));
  Object.defineProperty(media, "currentTime", {
    configurable: true,
    enumerable: true,
    get() {
      return playing.get(this)?.time ?? player.time.get.call(this);
    },
    set(value) {
      const state = playing.get(this);
      if (state) Object.assign(state, { shown: -1, time: Number(value) });
      player.time.set.call(this, value);
    },
  });
  Object.defineProperty(media, "paused", { configurable: true, enumerable: true, get() { return !playing.has(this); } });
  const takeOver = (element) => {
    playing.set(element, { frame: 0, heard: 0, shown: -1, time: player.time.get.call(element) });
    if (!player.paused.call(element)) player.pause.call(element);
  };
  media.play = function play() {
    if (!playing.has(this)) {
      if (this.ended) player.time.set.call(this, 0);
      takeOver(this);
      if (this.preload === "none") this.load();
      tell(this, "play");
      tell(this, "playing");
    }
    return Promise.resolve();
  };
  media.pause = function pause() {
    if (playing.delete(this)) tell(this, "pause");
  };
  // autoplay starts the real player by itself: taken over here, before the page hears of it.
  for (const type of ["play", "playing"]) {
    window.addEventListener(type, (event) => {
      if (event.isTrusted && !playing.has(event.target) && !player.paused.call(event.target)) takeOver(event.target);
    }, true);
  }
  for (const type of ["pause", "seeking", "seeked", "timeupdate", "waiting"]) {
    window.addEventListener(type, (event) => {
      if (event.isTrusted && (type === "pause" || seeking.has(event.target))) event.stopImmediatePropagation();
    }, true);
  }
  const seek = (element, state) =>
    new Promise((resolve) => {
      let drawn = false;
      const finish = () => {
        real.clearTimeout(guard);
        element.removeEventListener("seeked", arrived);
        real.setTimeout(() => seeking.delete(element), 0);
        resolve();
      };
      const guard = real.setTimeout(finish, 2000);
      const arrived = () => {
        // The same picture again is not always announced, so it is only waited for a moment.
        if (!drawn && element.requestVideoFrameCallback) real.setTimeout(finish, 40);
        else finish();
      };
      seeking.add(element);
      element.addEventListener("seeked", arrived);
      element.requestVideoFrameCallback?.((_, info) => {
        drawn = true;
        // The gap between two pictures of the video, once known, saves seeks that would show the same one.
        const gap = info.mediaTime - state.shown;
        if (state.shown >= 0 && gap > 0.004) state.frame = state.frame ? Math.min(state.frame, gap) : gap;
        state.shown = info.mediaTime;
        finish();
      });
      player.time.set.call(element, state.time);
    });
  const stepMedia = async (ms) => {
    const moves = [];
    for (const [element, state] of playing) {
      if (element.readyState < 1) continue;
      state.time += (ms / 1000) * element.playbackRate;
      if (state.time >= element.duration) {
        if (element.loop) {
          state.time %= element.duration;
          state.shown = -1;
        } else {
          playing.delete(element);
          player.time.set.call(element, element.duration);
          tell(element, "timeupdate");
          tell(element, "pause");
          tell(element, "ended");
          continue;
        }
      }
      if (time - state.heard > 250) {
        state.heard = time;
        tell(element, "timeupdate");
      }
      if (!(element instanceof HTMLVideoElement)) continue;
      if (state.frame && state.shown >= 0 && state.time < state.shown + state.frame - 0.001) continue;
      moves.push(seek(element, state));
    }
    await Promise.all(moves);
  };

  // ── Scrolling ──────────────────────────────────────────────────────────────────────────────────────────────

  const ease = (t) => t * t * t * (10 + t * (-15 + 6 * t));
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  const scroll = Object.fromEntries(["scroll", "scrollTo", "scrollBy", "scrollIntoView"].map((name) => [name, Element.prototype[name]]));
  const inWindow = Object.fromEntries(["scroll", "scrollTo", "scrollBy"].map((name) => [name, window[name].bind(window)]));
  const put = (element, left, top) => scroll.scrollTo.call(element, { behavior: "instant", left, top });
  const page = () => document.scrollingElement ?? document.documentElement;
  const isSmooth = (element) => getComputedStyle(element).scrollBehavior === "smooth";
  const parentOf = (element) => element.assignedSlot ?? element.parentElement ?? element.getRootNode()?.host ?? null;

  // Scroll snapping fights every step in between, so it is off while an element moves; where it would have come
  // to rest is asked beforehand.
  const snaps = new Map();
  const unsnap = (element) => {
    if (snaps.has(element) || getComputedStyle(element).scrollSnapType === "none") return;
    snaps.set(element, [element.style.getPropertyValue("scroll-snap-type"), element.style.getPropertyPriority("scroll-snap-type")]);
    element.style.setProperty("scroll-snap-type", "none", "important");
  };
  const resnap = (element) => {
    const before = snaps.get(element);
    if (!before) return;
    snaps.delete(element);
    if (before[0]) element.style.setProperty("scroll-snap-type", ...before);
    else element.style.removeProperty("scroll-snap-type");
  };
  const restAt = (element, left, top) => {
    resnap(element);
    const from = [element.scrollLeft, element.scrollTop];
    put(element, left, top);
    const rest = [element.scrollLeft, element.scrollTop];
    unsnap(element);
    put(element, ...from);
    return rest;
  };

  const glides = new Map();
  const stop = (element) => {
    glides.delete(element);
    resnap(element);
  };
  /** Runs an instant jump, puts everything back, and takes the same way smoothly on this clock. */
  const glideAfter = (before) => {
    for (const [element, x, y] of before) {
      const to = [element.scrollLeft, element.scrollTop];
      const far = Math.hypot(to[0] - x, to[1] - y);
      if (far < 1) continue;
      unsnap(element);
      put(element, x, y);
      glides.set(element, { from: [x, y], length: Math.min(900, 320 + far * 0.4), t: 0, to });
    }
  };
  const soften = (elements, jump) => {
    const before = elements.map((element) => [element, element.scrollLeft, element.scrollTop]);
    for (const element of elements) stop(element);
    jump();
    glideAfter(before);
  };
  const stepGlides = (ms) => {
    for (const [element, glide] of glides) {
      glide.t += ms;
      let at;
      let done;
      if (glide.speed) {
        // Coasting after a swipe: fast at first, then ever slower.
        const left = Math.exp(-glide.t / 325);
        at = glide.to.map((to, axis) => to - (to - glide.from[axis]) * left);
        done = glide.t > 325 && Math.hypot(at[0] - glide.to[0], at[1] - glide.to[1]) < 0.3;
      } else {
        const part = ease(Math.min(1, glide.t / glide.length));
        at = glide.from.map((from, axis) => from + (glide.to[axis] - from) * part);
        done = glide.t >= glide.length;
      }
      put(element, ...(done ? glide.to : at));
      if (done) stop(element);
    }
  };
  window.addEventListener("scrollend", (event) => {
    const element = event.target === document ? page() : event.target;
    if (glides.has(element) || drives.some((drive) => drive.element === element)) event.stopImmediatePropagation();
  }, true);

  const readScroll = (args, vertical = "top") => {
    if (args.length > 1) return { left: args[0], [vertical]: args[1] };
    return args[0] && typeof args[0] === "object" ? { ...args[0] } : {};
  };
  for (const name of ["scroll", "scrollTo", "scrollBy"]) {
    const patched = (run, elementOf) =>
      function (...args) {
        const options = readScroll(args);
        const element = elementOf(this);
        const jump = () => run.call(this, { ...options, behavior: "instant" });
        if (options.behavior === "smooth" || (options.behavior !== "instant" && isSmooth(element))) soften([element], jump);
        else {
          stop(element);
          jump();
        }
      };
    Element.prototype[name] = patched(scroll[name], (element) => element);
    window[name] = patched(inWindow[name], page);
  }
  const chainOf = (element) => {
    const chain = [];
    for (let up = parentOf(element); up; up = parentOf(up)) if (canScroll(up) || canScroll(up, "x")) chain.push(up);
    if (!chain.includes(page())) chain.push(page());
    return chain;
  };
  Element.prototype.scrollIntoView = function scrollIntoView(how) {
    const options = how && typeof how === "object" ? { ...how } : { block: how === false ? "end" : "start" };
    const jump = () => scroll.scrollIntoView.call(this, { ...options, behavior: "instant" });
    const chain = chainOf(this);
    if (options.behavior === "smooth" || (options.behavior !== "instant" && chain.some(isSmooth))) soften(chain, jump);
    else {
      chain.forEach(stop);
      jump();
    }
  };
  for (const name of ["scrollTop", "scrollLeft"]) {
    const own = Object.getOwnPropertyDescriptor(Element.prototype, name);
    Object.defineProperty(Element.prototype, name, {
      ...own,
      set(value) {
        const side = name === "scrollTop" ? "top" : "left";
        if (isSmooth(this)) this.scrollTo({ [side]: value });
        else {
          stop(this);
          own.set.call(this, value);
        }
      },
    });
  }
  // A link to a place in the page jumps after the click is over: caught before the next picture.
  let jumped = null;
  window.addEventListener("click", (event) => {
    const link = event.composedPath().find((node) => node instanceof HTMLAnchorElement && node.hash);
    if (!link || event.defaultPrevented || link.href.split("#")[0] !== location.href.split("#")[0]) return;
    const place = document.getElementById(decodeURIComponent(link.hash.slice(1)));
    const chain = place ? chainOf(place) : [page()];
    if (!chain.some(isSmooth)) return;
    jumped = chain.map((element) => {
      const before = [element.style.getPropertyValue("scroll-behavior"), element.style.getPropertyPriority("scroll-behavior")];
      element.style.setProperty("scroll-behavior", "auto", "important");
      return { before, place: [element, element.scrollLeft, element.scrollTop] };
    });
  });
  const afterJump = () => {
    if (!jumped) return;
    glideAfter(jumped.map((entry) => entry.place));
    for (const { before, place } of jumped) {
      place[0].style.removeProperty("scroll-behavior");
      if (before[0]) place[0].style.setProperty("scroll-behavior", ...before);
    }
    jumped = null;
  };

  // The film's own scrolling: finds what scrolls, where it should come to rest, and is moved by the recorder.
  const isViewport = (element) => element === page() || element === document.documentElement;
  function canScroll(element, axis = "y") {
    const room = axis === "y" ? element.scrollHeight - element.clientHeight : element.scrollWidth - element.clientWidth;
    if (room < 2) return false;
    const over = (node) => getComputedStyle(node)[axis === "y" ? "overflowY" : "overflowX"];
    if (isViewport(element)) {
      const own = over(document.documentElement);
      const effective = own === "visible" && document.body ? over(document.body) : own;
      return effective !== "hidden" && effective !== "clip";
    }
    if (element === document.body && over(document.documentElement) === "visible") return false;
    return /auto|scroll|overlay/.test(over(element));
  }
  const under = (x, y) => {
    let element = document.elementFromPoint(x, y);
    while (element?.shadowRoot) {
      const inner = element.shadowRoot.elementFromPoint(x, y);
      if (!inner || inner === element) break;
      element = inner;
    }
    return element;
  };
  // The recorder points at the picture; a page made for desktops is zoomed out on a phone, so its own px differ.
  const toPage = (x, y) => [x / visualViewport.scale + visualViewport.offsetLeft, y / visualViewport.scale + visualViewport.offsetTop];
  const toPicture = (x, y) => [(x - visualViewport.offsetLeft) * visualViewport.scale, (y - visualViewport.offsetTop) * visualViewport.scale];
  const mainScroller = () => {
    const big = (element) => {
      const box = element.getBoundingClientRect();
      return box.height >= innerHeight * 0.5 && box.width >= innerWidth * 0.4;
    };
    for (let element = under(innerWidth / 2, innerHeight / 2); element; element = parentOf(element)) {
      if (!isViewport(element) && canScroll(element) && (big(element) || element.closest("dialog[open], [aria-modal=true], [role=dialog]"))) return element;
    }
    if (canScroll(page())) return page();
    let best = null;
    for (const element of document.querySelectorAll("body, body *")) {
      if (element.scrollHeight - element.clientHeight < 2 || !big(element) || !canScroll(element)) continue;
      if (!best || element.clientHeight * element.clientWidth > best.clientHeight * best.clientWidth) best = element;
    }
    return best;
  };
  /** How much of the top a header covers that stays while the page scrolls. */
  const headerHeight = () => {
    let height = 0;
    const seen = new Set(document.querySelectorAll("header, nav, [class*=header i], [class*=nav i]"));
    for (const x of [0.2, 0.5, 0.8]) for (let up = under(innerWidth * x, 6); up; up = parentOf(up)) seen.add(up);
    for (const element of seen) {
      const style = getComputedStyle(element);
      if (style.position !== "fixed" && style.position !== "sticky") continue;
      const box = element.getBoundingClientRect();
      const top = Number.parseFloat(style.top);
      if (top <= 32 && box.height > 0 && box.height < innerHeight * 0.25 && box.width > innerWidth * 0.4) height = Math.max(height, top + box.height);
    }
    return height;
  };
  const viewOf = (element) => {
    if (isViewport(element)) {
      const covered = headerHeight();
      return { covered, height: innerHeight - covered, top: covered };
    }
    const box = element.getBoundingClientRect();
    return { covered: 0, height: element.clientHeight, top: box.top + element.clientTop };
  };
  const limit = (element, top) => clamp(top, 0, element.scrollHeight - element.clientHeight);
  /** The scroll position that shows `subject` well: "show" puts it in the middle, "start" near the top. */
  const placeFor = (element, subject, how, view) => {
    const box = subject.getBoundingClientRect();
    const margin = Number.parseFloat(getComputedStyle(subject).scrollMarginTop) || 0;
    let room;
    if (how === "start" && margin) room = margin - view.covered;
    else if (box.height > view.height * (how === "start" ? 0.6 : 0.95)) room = 0;
    else if (how === "start") room = Math.min(view.height * 0.16, (view.height - box.height) / 2);
    else room = (view.height - box.height) / 2;
    return limit(element, element.scrollTop + box.top - view.top - room);
  };
  /** The sideways position that shows all of `subject`: unchanged when it already does. */
  const acrossFor = (element, subject) => {
    if (!canScroll(element, "x")) return element.scrollLeft;
    const box = subject.getBoundingClientRect();
    const view = isViewport(element) ? { left: 0, width: innerWidth } : { left: element.getBoundingClientRect().left, width: element.clientWidth };
    if (box.left >= view.left - 1 && box.right <= view.left + view.width + 1) return element.scrollLeft;
    const left = element.scrollLeft + box.left - view.left - Math.max(16, (view.width - box.width) / 2);
    return clamp(left, 0, element.scrollWidth - element.clientWidth);
  };
  let drives = [];
  let stops = [];
  const startScroll = ({ by, how = "start", stop: at, to }, subject, inside) => {
    drives = [];
    if (at !== undefined) return begin([[mainScroller(), stops[at].goal]]);
    if (subject) {
      if (how === "show") {
        const { covered, height, inside: seen } = film.spot(subject);
        const box = subject.getBoundingClientRect();
        const whole = box.top >= 0 && box.bottom <= innerHeight;
        if (seen && !covered && (whole || height > innerHeight * 0.8)) return { far: 0, view: innerHeight };
      }
      const chain = chainOf(subject).filter((element) => canScroll(element) || canScroll(element, "x"));
      return begin(chain.map((element, index) => {
        const what = index ? chain[index - 1] : subject;
        const view = viewOf(element);
        const box = what.getBoundingClientRect();
        const fits = (how === "show" || index > 0) && box.top >= view.top + 8 && box.bottom <= view.top + view.height - 8;
        const down = () => (fits || !canScroll(element) ? element.scrollTop : placeFor(element, what, index ? "show" : how, view));
        const sideways = acrossFor(element, what);
        return [element, down, () => sideways];
      }));
    }
    let element = mainScroller();
    if (inside) {
      element = [inside, ...inside.querySelectorAll("*"), ...chainOf(inside)].find((one) => canScroll(one));
    }
    if (!element) return null;
    const from = element.scrollTop;
    if (to === "top") return begin([[element, () => 0]]);
    if (to === "bottom") return begin([[element, () => element.scrollHeight - element.clientHeight]]);
    return begin([[element, () => limit(element, from + by)]]);
  };
  const begin = (list) => {
    let far = 0;
    drives = list.map(([element, down, sideways = () => element.scrollLeft]) => {
      glides.delete(element);
      const from = [element.scrollLeft, element.scrollTop];
      let goal = () => [sideways(), down()];
      if (snaps.has(element) || getComputedStyle(element).scrollSnapType !== "none") {
        const rest = restAt(element, ...goal());
        goal = () => rest;
      }
      const end = goal();
      far = Math.max(far, Math.hypot(end[0] - from[0], end[1] - from[1]));
      return { element, from, goal };
    });
    return { far, view: innerHeight };
  };
  const stepScroll = (part) => {
    for (const { element, from, goal } of drives) put(element, ...goal().map((to, axis) => from[axis] + (to - from[axis]) * part));
    if (part < 1) return;
    for (const { element } of drives) stop(element);
    drives = [];
  };

  /** The places an unscripted film stops at: the page's sections, top to bottom. */
  const tour = () => {
    const element = mainScroller();
    if (!element) return { stops: [], view: innerHeight };
    const view = viewOf(element);
    const sections = [];
    const parts = (node) =>
      [...node.children].filter((child) => {
        const style = getComputedStyle(child);
        return !/fixed|absolute/.test(style.position) && style.display !== "none" && child.getBoundingClientRect().height > view.height * 0.3;
      });
    const walk = (node, depth) => {
      const children = parts(node);
      const height = node.getBoundingClientRect().height;
      const tall = height > view.height * 1.6 || node === element || node === document.body;
      const sum = children.reduce((total, child) => total + child.getBoundingClientRect().height, 0);
      const stacked = children.length < 2 || children[1].getBoundingClientRect().top >= children[0].getBoundingClientRect().bottom - 2;
      if (depth < 12 && children.length && tall && stacked && sum > height * 0.5) for (const child of children) walk(child, depth + 1);
      else if (node !== element) sections.push(node);
    };
    walk(isViewport(element) ? document.body : element, 0);
    if (sections.length < 2) sections.push(...[...element.querySelectorAll("h2, h3")].filter((title) => title.getBoundingClientRect().height));
    const from = element.scrollTop;
    const end = element.scrollHeight - element.clientHeight;
    const gap = view.height * 0.45;
    stops = [];
    let last = from;
    const places = sections.map((node) => ({ at: placeFor(element, node, /^H/.test(node.tagName) ? "start" : "show", view), node })).sort((a, b) => a.at - b.at);
    for (const { at, node } of places) {
      if (at < last + gap) continue;
      const how = /^H/.test(node.tagName) ? "start" : "show";
      stops.push({ at, goal: () => placeFor(element, node, how, view) });
      last = at;
    }
    if (end > last + view.height * 0.25) stops.push({ at: end, goal: () => element.scrollHeight - element.clientHeight });
    return { from, stops: stops.map((one) => one.at), view: view.height };
  };

  // A finger's swipe scrolls by itself while it touches; what follows is ours.
  let touched = null;
  const touch = (x, y) => {
    const element = under(...toPage(x, y));
    touched = element ? [element, ...chainOf(element)].map((one) => [one, one.scrollLeft, one.scrollTop]) : [];
    for (const [one] of touched) {
      glides.delete(one);
      unsnap(one);
    }
  };
  const release = (vx, vy) => {
    for (const [element, x, y] of touched ?? []) {
      const moved = [Math.abs(element.scrollLeft - x) > 1, Math.abs(element.scrollTop - y) > 1];
      if (!moved[0] && !moved[1]) {
        resnap(element);
        continue;
      }
      const from = [element.scrollLeft, element.scrollTop];
      const to = restAt(element, from[0] + (moved[0] ? vx * 0.325 : 0), from[1] + (moved[1] ? vy * 0.325 : 0));
      glides.set(element, { from, speed: true, t: 0, to });
    }
    touched = null;
  };

  // ── The styles of the film: what is hidden, and a caret that blinks on this clock ──────────────────────────

  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`*{caret-animation:manual!important}\n${config.css}`);
  const caret = new CSSStyleSheet();
  caret.replaceSync("*{caret-color:transparent!important}");
  caret.disabled = true;
  let typed = START;
  for (const type of ["keydown", "input", "focusin", "pointerdown"]) window.addEventListener(type, () => { typed = time; }, true);
  const dress = () => {
    // A page a little wider than the phone would be zoomed out, and its fixed header would slide out of the picture.
    if (config.mobile && isTop) {
      for (const meta of document.querySelectorAll('meta[name="viewport" i]')) {
        if (/device-width/i.test(meta.content) && !/minimum-scale/i.test(meta.content)) meta.content += ", minimum-scale=1";
      }
    }
    if (!document.adoptedStyleSheets.includes(sheet)) document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet, caret];
    caret.disabled = (time - typed) % 1060 < 530;
  };
  dress();

  // ── The pointer ────────────────────────────────────────────────────────────────────────────────────────────
  // An arrow or a touch dot above everything, dialogs included. It never catches an event.

  const SVG = "http://www.w3.org/2000/svg";
  const draw = (tag, attributes, children = []) => {
    const node = document.createElementNS(SVG, tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    node.append(...children);
    return node;
  };
  const both = (parts) => [
    draw("g", { fill: "#fff", stroke: "#fff", "stroke-linejoin": "round", "stroke-width": 3 }, parts()),
    draw("g", { fill: "#111", stroke: "#111", "stroke-linejoin": "round", "stroke-width": 0.6 }, parts()),
  ];
  // White with a dark outline, from shapes that melt into one another.
  const glove = (parts, lines = []) => [
    draw("g", { fill: "#111", stroke: "#111", "stroke-linejoin": "round", "stroke-width": 2.5 }, parts()),
    draw("g", { fill: "#fff" }, parts()),
    draw("g", { fill: "none", stroke: "#111", "stroke-linecap": "round", "stroke-width": 1 }, lines.map((d) => draw("path", { d }))),
  ];
  const finger = (x, y, height, width = 3.1) => draw("rect", { height, rx: width / 2, width, x, y });
  const palm = "M8.6 13.6h12.2v4.2c0 2.6-.7 4.1-1.6 5.5v1.7h-8.6v-1.6c-1.3-1.3-2.2-2.7-3.2-4.6l-2.5-4.3c-.9-1.6 1.3-3 2.5-1.6l1 1.3z";
  const SHAPES = {
    arrow: { at: [2.2, 1.6], parts: () => both(() => [draw("path", { d: "M2.6 2.2v17.2l4-3.7 2.5 5.9 3-1.3-2.5-5.8h5.4z" })]) },
    grab: {
      at: [13, 14],
      parts: () => glove(() => [finger(8.4, 5.6, 12), finger(11.5, 4, 12), finger(14.6, 4.6, 12), finger(17.7, 6.8, 11), draw("path", { d: palm })], ["M11.5 8.5v4.5", "M14.6 8.5v4.5", "M17.7 9.5v3.5"]),
    },
    grabbing: {
      at: [13, 14],
      parts: () => glove(() => [finger(8.4, 10, 8), finger(11.5, 9.2, 8), finger(14.6, 9.4, 8), finger(17.7, 10.4, 8), draw("path", { d: palm })], ["M11.5 11.6v2", "M14.6 11.6v2", "M17.7 12v1.6"]),
    },
    hand: {
      at: [10, 3],
      parts: () => glove(() => [finger(8.4, 2.6, 15), finger(11.5, 8.6, 9), finger(14.6, 9.4, 8), finger(17.7, 10.6, 7), draw("path", { d: palm })], ["M11.5 11v2.6", "M14.6 11.6v2", "M17.7 12.4v1.4"]),
    },
    resize: {
      at: [12, 12],
      parts: () => both(() => [draw("path", { d: "M2.5 12l4.7-4.6v3.5h9.6V7.4l4.7 4.6-4.7 4.6v-3.5H7.2v3.5z" })]),
    },
    text: {
      at: [12, 12],
      parts: () => {
        const beam = "M8.8 3.6c1.9 0 3.2.6 3.2 2.2v12.4c0 1.6-1.3 2.2-3.2 2.2M15.2 3.6c-1.9 0-3.2.6-3.2 2.2v12.4c0 1.6 1.3 2.2 3.2 2.2";
        return ["#fff:3.4", "#111:1.5"].map((pen) => draw("path", { d: beam, fill: "none", stroke: pen.split(":")[0], "stroke-linecap": "round", "stroke-width": pen.split(":")[1] }));
      },
    },
  };
  const kindOf = (x, y) => {
    const element = under(x, y);
    const name = element ? getComputedStyle(element).cursor.split(",").pop().trim() : "auto";
    if (name === "none") return null;
    if (name === "pointer") return ["hand", 0];
    if (name === "text" || name === "vertical-text") return ["text", name === "text" ? 0 : 90];
    if (name === "grab" || name === "grabbing") return [name, 0];
    if (/^(e|w|ew|col)-resize$/.test(name)) return ["resize", 0];
    if (/^(n|s|ns|row)-resize$/.test(name)) return ["resize", 90];
    if (/^(nwse|nw|se)-resize$/.test(name)) return ["resize", 45];
    if (/^(nesw|ne|sw)-resize$/.test(name)) return ["resize", -45];
    return ["arrow", 0];
  };
  let host = null;
  let hands = null;
  let raise = false;
  const build = () => {
    host = document.createElement("film-pointer");
    const style = {
      all: "initial", background: "none", border: "0", display: "block", height: "0", inset: "0 auto auto 0", margin: "0", overflow: "visible",
      padding: "0", "pointer-events": "none", position: "fixed", width: "0", "z-index": "2147483647",
    };
    for (const [name, value] of Object.entries(style)) host.style.setProperty(name, value, "important");
    host.setAttribute("aria-hidden", "true");
    if (host.showPopover) host.setAttribute("popover", "manual");
    const root = attach.call(host, { mode: "closed" });
    hands = {};
    for (const [name, { parts }] of Object.entries(SHAPES)) {
      const svg = draw("svg", { height: 24, viewBox: "0 0 24 24", width: 24 }, [draw("g", {}, parts())]);
      Object.assign(svg.style, { filter: "drop-shadow(0 1px 1.5px rgba(0,0,0,.28))", left: "0", overflow: "visible", position: "absolute", top: "0", transformOrigin: "0 0" });
      hands[name] = svg;
    }
    const dot = document.createElement("div");
    Object.assign(dot.style, {
      background: "rgba(128,128,136,.42)", border: "1.5px solid rgba(255,255,255,.75)", borderRadius: "50%", boxShadow: "0 0 0 .5px rgba(0,0,0,.18), 0 3px 12px rgba(0,0,0,.22)",
      boxSizing: "border-box", height: "44px", left: "0", position: "absolute", top: "0", transformOrigin: "0 0", width: "44px",
    });
    hands.dot = dot;
    root.append(...Object.values(hands));
  };
  const showPointer = ({ press, scale: size, shown, touch: isFinger, x: left, y: top }) => {
    const scale = size / visualViewport.scale;
    const [x, y] = toPage(left, top);
    if (!isTop || !document.documentElement) return;
    if (!shown && !host) return;
    if (!host) build();
    if (!host.isConnected) {
      document.documentElement.append(host);
      raise = true;
    }
    if (raise && host.showPopover) {
      if (host.matches(":popover-open")) host.hidePopover();
      host.showPopover();
      raise = false;
    }
    for (const node of Object.values(hands)) node.style.visibility = "hidden";
    if (!shown) return;
    if (isFinger) {
      Object.assign(hands.dot.style, { opacity: String(shown * (0.8 + 0.2 * press)), transform: `translate(${x}px,${y}px) scale(${scale * (1.25 - 0.25 * shown) * (1 - 0.2 * press)}) translate(-22px,-22px)`, visibility: "visible" });
      return;
    }
    const kind = kindOf(x, y);
    if (!kind) return;
    const [name, angle] = kind;
    const [cx, cy] = SHAPES[name].at;
    // Turned inside of the drawing: a turned layer with a shadow gets ragged edges.
    hands[name].firstChild.setAttribute("transform", `rotate(${angle} ${cx} ${cy})`);
    Object.assign(hands[name].style, { transform: `translate(${x}px,${y}px) scale(${scale * (1 - 0.16 * press)}) translate(${-cx}px,${-cy}px)`, visibility: "visible" });
  };
  for (const type of ["beforetoggle", "toggle", "fullscreenchange"]) {
    window.addEventListener(type, (event) => {
      if (event.target === host) event.stopImmediatePropagation();
      else raise = true;
    }, true);
  }
  for (const [owner, name] of [[HTMLDialogElement.prototype, "showModal"], [HTMLElement.prototype, "showPopover"]]) {
    const open = owner[name];
    if (!open) continue;
    owner[name] = function (...args) {
      if (this !== host) raise = true;
      return open.apply(this, args);
    };
  }

  // A view transition needs the browser's own pace (see FAST in record.mjs), so without it the change happens at once.
  let skipped = false;
  if (!config.viewTransitions && document.startViewTransition) {
    document.startViewTransition = (change) => {
      skipped = true;
      const update = typeof change === "function" ? change : change?.update;
      const done = Promise.resolve().then(() => update?.());
      const over = done.then(() => {});
      return { finished: over, ready: over, skipTransition() {}, types: new Set(change?.types ?? []), updateCallbackDone: done };
    };
    for (const type of ["pageswap", "pagereveal"]) {
      window.addEventListener(type, (event) => {
        if (!event.viewTransition) return;
        skipped = true;
        event.viewTransition.skipTransition();
      });
    }
  }

  // ── What the recorder calls ────────────────────────────────────────────────────────────────────────────────

  const frame = () => new Promise((resolve) => real.requestFrame(resolve));
  // Two real frames: the first takes the changes to the compositor, the second sees them drawn. Observers fire in
  // between, and what they change is part of the same picture.
  const paint = async () => {
    await frame();
    await turn();
    await frame();
    await turn();
    adoptAll();
    fresh = new WeakSet();
  };
  const film = {
    async advance(ms) {
      reads = 0;
      due += ms;
      await runTimers(due);
      time = Math.max(time, due);
      await turn();
    },
    /** A consent banner that is still in the picture, as a selector. */
    banner() {
      const seen = new Set();
      for (const x of [0.1, 0.5, 0.9]) for (const y of [0.06, 0.5, 0.94]) for (let up = under(innerWidth * x, innerHeight * y); up; up = parentOf(up)) seen.add(up);
      for (const element of seen) {
        const text = element.innerText ?? "";
        if (getComputedStyle(element).position !== "fixed" || text.length > 1500 || !/cookie|consent|gdpr/i.test(text)) continue;
        if (element.id) return `#${CSS.escape(element.id)}`;
        const name = element.classList[0];
        return element.tagName.toLowerCase() + (name ? `.${CSS.escape(name)}` : "");
      }
      return null;
    },
    paint,
    async render({ ms, pointer, scroll: part }) {
      reads = 0;
      await turn();
      afterJump();
      stepGlides(ms);
      if (part !== undefined) stepScroll(part);
      await stepMedia(ms);
      await runFrames();
      await turn();
      stepAnimations(ms);
      stepDrawings();
      dress();
      if (pointer) showPointer(pointer);
      // A frame the browser does not draw (hidden, or out of sight) would never come back from here.
      if (isTop) await paint();
      return { skipped };
    },
    release,
    startScroll,
    touch,
    tour,
    /** Where to point at an element, and whether something else lies on top of it there. */
    spot(element) {
      const boxes = [...element.getClientRects()].filter((box) => box.width && box.height);
      const box = boxes.sort((a, b) => b.width * b.height - a.width * a.height)[0] ?? element.getBoundingClientRect();
      const writes = element.matches("input:not([type=checkbox], [type=radio], [type=button], [type=submit], [type=range]), textarea, [contenteditable]");
      let x = box.x + (writes ? Math.min(box.width * 0.4, 150) : box.width * 0.52);
      if (element.type === "range") {
        // A slider is taken by its handle.
        const low = Number(element.min || 0);
        x = box.x + 8 + ((element.valueAsNumber - low) / (Number(element.max || 100) - low || 1)) * (box.width - 16);
      }
      const y = box.y + (writes && box.height > 80 ? 28 : box.height * 0.56);
      const inside = x > 0 && y > 0 && x < innerWidth && y < innerHeight;
      const top = inside ? under(x, y) : null;
      let clear = !top;
      for (let up = top; up; up = parentOf(up)) if (up === element) clear = true;
      if (top && (top.contains(element) || top.closest("label")?.control === element)) clear = true;
      const name = top && `<${top.tagName.toLowerCase()}${top.id ? `#${top.id}` : ""}${typeof top.className === "string" && top.className ? `.${top.className.trim().split(/\s+/)[0]}` : ""}>`;
      const [left, high] = toPicture(x, y);
      return { covered: clear ? null : name, height: box.height, inside, width: box.width, x: left, y: high };
    },
    /** The texts one could click or fill in, to help with a target that is not there. */
    texts() {
      const found = new Set();
      for (const element of document.querySelectorAll("a, button, [role=button], [role=tab], [role=menuitem], label, input, textarea, select, summary")) {
        const box = element.getBoundingClientRect();
        if (!box.width || !box.height || getComputedStyle(element).visibility === "hidden") continue;
        const text = (element.innerText || element.getAttribute("aria-label") || element.getAttribute("placeholder") || "").trim().replace(/\s+/g, " ");
        if (text && text.length < 60) found.add(text);
        if (found.size > 400) break;
      }
      return [...found];
    },
  };
  Object.defineProperty(window, "__film", { value: film });
}
