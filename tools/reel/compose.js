/** Runs in the headless browser: puts the rendered shots, the strips, the wall and the prompt line together, one picture at a time. */
import { clamp, mix, part, shots, SIZE, WALL, WORDS } from "/tools/reel/timeline.mjs";

const [W, H] = SIZE;
let gl, program, loc, float, scale, textures = new Map(), width, height;

const VERTEX = `#version 300 es
uniform vec4 box; uniform vec4 uv; out vec2 at; out vec2 inside;
void main() { vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1); inside = c; at = mix(uv.xy, uv.zw, c); vec2 p = mix(box.xy, box.zw, c); gl_Position = vec4(p.x * 2. - 1., 1. - p.y * 2., 0., 1.); }`;
const FRAGMENT = `#version 300 es
precision highp float; uniform sampler2D map; uniform float weight, dim, radius; uniform vec2 pixels; in vec2 at, inside; out vec4 color;
void main() { vec4 c = texture(map, at); float a = c.a;
  if (radius > 0.) { vec2 q = abs(inside - .5) * pixels - pixels * .5 + radius; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - radius; a *= clamp(.5 - d, 0., 1.); }
  color = vec4(c.rgb * dim * a, a) * weight; }`;

const compile = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
let final, prompt, pen;

window.start = async (size) => {
  [width, height] = size; scale = width / W;
  const canvas = new OffscreenCanvas(width, height);
  gl = canvas.getContext("webgl2", { antialias: false, premultipliedAlpha: true });
  gl.getExtension("EXT_color_buffer_float"); gl.getExtension("EXT_float_blend");
  program = gl.createProgram(); gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX)); gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT)); gl.linkProgram(program); gl.useProgram(program);
  loc = Object.fromEntries(["box", "uv", "weight", "dim", "radius", "pixels"].map((n) => [n, gl.getUniformLocation(program, n)]));
  gl.bindVertexArray(gl.createVertexArray());
  const target = (inner) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, inner, width, height); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f }; };
  float = target(gl.RGBA16F); final = target(gl.RGBA8);
  prompt = new OffscreenCanvas(width, height); pen = prompt.getContext("2d");
  await document.fonts.load("500 54px Aspekta"); if (!document.fonts.check("500 54px Aspekta")) throw new Error("the font is missing");
};

async function load(id, k, w, h) {
  const data = new Uint8Array(await (await fetch(`/frame/${id}/${k}`)).arrayBuffer());
  let t = textures.get(id);
  if (!t) { t = gl.createTexture(); textures.set(id, t); }
  gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data); gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}
/** Everything in units of the 1920 x 1080 picture. */
function quad(texture, x0, y0, x1, y1, { uv = [0, 0, 1, 1], weight = 1, dim = 1, radius = 0 } = {}) {
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.uniform4f(loc.box, x0 / W, y0 / H, x1 / W, y1 / H); gl.uniform4f(loc.uv, ...uv); gl.uniform1f(loc.weight, weight); gl.uniform1f(loc.dim, dim); gl.uniform1f(loc.radius, radius * scale); gl.uniform2f(loc.pixels, (x1 - x0) * scale, (y1 - y0) * scale);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}

// ---------------------------------------------------------------- strips: ten places over one laptop
const ORDER = ["white", "orange", "studio", "air", "desk", "dusk", "window", "podium", "concrete", "night"], STRIP = W / 10, A = 312;
const outExpo = (t) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t));
function strips(time) {
  const flow = 0.55 * STRIP * ((time - A) / 24) ** 1.6 * 0.5; // the edges start to wander over the laptop, faster and faster
  quad(textures.get("strip-night"), 0, 0, W, H);
  for (let n = -10; n < 10; n++) {
    const id = `strip-${ORDER[(n + 10) % 10]}`, x0 = Math.max(0, n * STRIP + flow), x1 = Math.min(W, (n + 1) * STRIP + flow);
    if (x1 <= x0) continue;
    const place = Math.min(9, Math.max(0, n)), t = outExpo(clamp((time - A - place * 1.6) / 15)), y = (1 - t) * H * (place % 2 ? 1 : -1);
    quad(textures.get(id), x0, y, x1, y + H, { uv: [x0 / W, 0, x1 / W, 1] });
  }
}

// ---------------------------------------------------------------- the wall
const GAP = 66, tiles = shots.filter((s) => s.id.startsWith("tile-"));
const wallScale = (time) => { const t = part(time, WALL.from - 2, WALL.from + 92, (v) => { const e = 1 - (1 - v) ** 4; return mix(v * v * (3 - 2 * v), e, 0.72); }); return Math.exp(mix(0, Math.log(0.158), t)) * mix(1, 0.9, clamp((time - WALL.from) / 240)); };
function wall(time) {
  const s = wallScale(time), dim = mix(1, 0.28, part(time, 1054, 1080)), open = clamp((1 - s) * 4);
  const put = (texture, column, row) => {
    const x = W / 2 + ((column - 3) * (W + GAP) - W / 2) * s, y = H / 2 + ((row - 3) * (H + GAP) - H / 2) * s;
    if (x > W || y > H || x + W * s < 0 || y + H * s < 0) return;
    quad(texture, x, y, x + W * s, y + H * s, { dim, radius: 46 * s * open });
  };
  for (const t of tiles) put(textures.get(t.id), t.index % 7, Math.floor(t.index / 7));
  put(textures.get("pair"), 3, 3);
}

// ---------------------------------------------------------------- the prompt line
const FONT = 54, TALL = 116, BUTTON = 84, LEAD = 3, HOME = H - 104;
const measure = (text) => { pen.font = `500 ${FONT}px Aspekta`; return pen.measureText(text).width; };
const settle = (t) => 1 - Math.exp(-5.2 * t) * (1 + 5.2 * t) * (t < 1 ? 1 : 0); // critically damped
function line(f) {
  pen.setTransform(1, 0, 0, 1, 0, 0); pen.clearRect(0, 0, width, height);
  pen.setTransform(scale, 0, 0, scale, 0, 0);
  let i = WORDS.length - 1; while (i > 0 && f < WORDS[i][0] - LEAD) i--;
  const since = f - (WORDS[i][0] - LEAD), now = WORDS[i][1], before = i ? WORDS[i - 1][1] : now, t = i ? settle(clamp(since / 8)) : 1;
  const away = part(f, 800, 814, "smooth") * (1 - part(f, 950, 966, "out")), end = part(f, 1052, 1080, "smooth");
  if (away >= 1) return;
  const inner = mix(measure(before), measure(now), t), button = 1 - part(f, 1050, 1064), left = mix(FONT * 0.95, FONT * 0.98, end), right = mix(left, 16, button), wide = left + inner + (28 + BUTTON) * button + right;
  const press = f < 60 ? part(f, 27, 32) * (1 - part(f, 34, 44)) : i && button === 1 ? 1 - clamp(since / 9) : 0, big = mix(1, 2.15, end);
  const under = part(f, 1086, 1106, "out");
  if (under) { pen.save(); pen.globalAlpha = under; pen.fillStyle = "#fff"; pen.font = "500 44px Aspekta"; pen.textAlign = "center"; pen.fillText("a skill for claude code", W / 2, H / 2 + 176 + 18 * (1 - under)); pen.restore(); }
  pen.translate(W / 2, mix(HOME, H / 2 - 22, end) + away * 220); pen.scale(big, big); pen.translate(-wide / 2, -TALL / 2);
  pen.shadowColor = "rgba(0,0,0,.28)"; pen.shadowBlur = 40 * scale * big; pen.shadowOffsetY = 14 * scale * big;
  pen.fillStyle = "#0c0c0e"; pen.beginPath(); pen.roundRect(0, 0, wide, TALL, TALL / 2); pen.fill(); pen.shadowColor = "transparent";
  pen.strokeStyle = "rgba(255,255,255,.16)"; pen.lineWidth = 1.5; pen.beginPath(); pen.roundRect(0.75, 0.75, wide - 1.5, TALL - 1.5, TALL / 2 - 0.75); pen.stroke();
  pen.save(); pen.beginPath(); pen.rect(left - 4, 6, inner + 40, TALL - 12); pen.clip();
  pen.font = `500 ${FONT}px Aspekta`; pen.textBaseline = "alphabetic"; pen.fillStyle = "#fff"; const base = TALL / 2 + FONT * 0.345;
  if (i && since < 6) { const o = clamp(since / 5); pen.globalAlpha = 1 - o; pen.fillText(before, left, base - 46 * o * o); }
  const n = i ? 1 - (1 - clamp(since / 8)) ** 3 : 1; pen.globalAlpha = clamp(n * 1.4); pen.fillText(now, left, base + 46 * (1 - n));
  pen.restore(); pen.globalAlpha = 1;
  if (button > 0) {
    const x = wide - 16 - BUTTON / 2, r = (BUTTON / 2) * (1 - 0.13 * press) * button; pen.globalAlpha = button;
    pen.fillStyle = "#fff"; pen.beginPath(); pen.arc(x, TALL / 2, r, 0, Math.PI * 2); pen.fill();
    pen.strokeStyle = "#0c0c0e"; pen.lineWidth = 6.5 * (r / 42); pen.lineCap = pen.lineJoin = "round"; const a = 15 * (r / 42);
    pen.beginPath(); pen.moveTo(x, TALL / 2 + a); pen.lineTo(x, TALL / 2 - a); pen.moveTo(x - a * 0.92, TALL / 2 - a * 0.08); pen.lineTo(x, TALL / 2 - a); pen.lineTo(x + a * 0.92, TALL / 2 - a * 0.08); pen.stroke(); pen.globalAlpha = 1;
  }
}

/** Which source pictures a picture of the film needs: [id, number]. */
window.needs = (f) => shots.filter((s) => f >= s.a && f < s.b && (s.use !== "wall" || s.id === "pair" || f >= WALL.from)).map((s) => [s.id, f - s.a]);

window.picture = async (f, sizes) => {
  for (const [id, k] of window.needs(f)) await load(id, k, ...sizes[id]);
  gl.bindFramebuffer(gl.FRAMEBUFFER, float.f); gl.viewport(0, 0, width, height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const moving = (f >= A && f < 384) || f >= WALL.from, rounds = moving ? (f < 340 ? 96 : 24) : 1;
  gl.bindFramebuffer(gl.FRAMEBUFFER, float.f);
  // Several moments of the same picture are averaged: motion blur and soft edges for what moves here.
  if (rounds === 1) { const [[id]] = window.needs(f); quad(textures.get(id), 0, 0, W, H); }
  else {
    window.layer ??= (() => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, width, height); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); const b = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, b); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, b }; })();
    for (let i = 0; i < rounds; i++) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, window.layer.b); gl.clearColor(0.035, 0.035, 0.04, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const time = f + ((i + 0.5) / rounds - 0.5) * 0.6;
      if (f >= WALL.from) wall(time); else strips(time);
      gl.bindFramebuffer(gl.FRAMEBUFFER, float.f); gl.blendFunc(gl.ONE, gl.ONE); quad(window.layer.t, 0, 0, W, H, { uv: [0, 1, 1, 0], weight: 1 / rounds });
    }
  }
  line(f);
  const words = window.words ??= gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, words); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, prompt); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.bindFramebuffer(gl.FRAMEBUFFER, final.f); gl.blendFunc(gl.ONE, gl.ZERO); quad(float.t, 0, 0, W, H, { uv: [0, 1, 1, 0] });
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); over(words);
  const data = new Uint8Array(width * height * 4), row = width * 4, flipped = new Uint8Array(data.length);
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, data);
  for (let y = 0; y < height; y++) flipped.set(data.subarray((height - 1 - y) * row, (height - y) * row), y * row);
  await fetch("/out", { method: "POST", body: new Blob([flipped]) });
  const e = gl.getError(); if (e) throw new Error(`graphics error ${e}`);
};
/** The prompt canvas is already multiplied by its own alpha, so the shader must not do it again. */
let plain;
function over(texture) {
  plain ??= (() => { const p = gl.createProgram(); gl.attachShader(p, compile(gl.VERTEX_SHADER, VERTEX)); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, `#version 300 es\nprecision highp float; uniform sampler2D map; in vec2 at, inside; out vec4 color; void main() { color = texture(map, at); }`)); gl.linkProgram(p); return { p, box: gl.getUniformLocation(p, "box"), uv: gl.getUniformLocation(p, "uv") }; })();
  gl.useProgram(plain.p); gl.bindTexture(gl.TEXTURE_2D, texture); gl.uniform4f(plain.box, 0, 0, 1, 1); gl.uniform4f(plain.uv, 0, 0, 1, 1); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.useProgram(program);
}
window.ready = true;
