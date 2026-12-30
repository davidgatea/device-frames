/** The soundtrack, made from nothing but arithmetic, on the same beat grid as the cuts.   node tools/reel/sound.mjs out.wav */
import { writeFileSync } from "node:fs";
import { FRAMES } from "./timeline.mjs";
const SR = 48000, PER = SR / 60, BEAT = 24 * PER, STEP = BEAT / 4, N = Math.round((FRAMES + 30) * PER);
const at = (frame) => Math.round(frame * PER), hz = (note) => 440 * 2 ** ((note - 69) / 12), TAU = Math.PI * 2;
let seed = 7; const noise = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2147483648 - 1; };
const bus = () => [new Float32Array(N), new Float32Array(N)];
const drums = bus(), music = bus(), bass = bus(), air = bus(), send = bus();
const put = (out, start, length, make, { gain = 1, pan = 0, wet = 0 } = {}) => {
  const l = Math.cos(((pan + 1) * Math.PI) / 4) * Math.SQRT2 * gain, r = Math.sin(((pan + 1) * Math.PI) / 4) * Math.SQRT2 * gain;
  for (let i = 0, k = Math.round(start); i < length && k < N; i++, k++) { if (k < 0) continue; const v = make(i / SR, i); out[0][k] += v * l; out[1][k] += v * r; send[0][k] += v * l * wet; send[1][k] += v * r * wet; }
};
/** A filter whose frequency can move: gives [low, band, high]. */
const filter = (q = 0.8) => { let a = 0, b = 0; const k = 1 / q; return (x, f) => { const g = Math.tan(Math.PI * Math.min(0.45, f / SR)), h = 1 / (1 + g * (g + k)), v1 = h * (a + g * (x - b)), v2 = b + g * v1; a = 2 * v1 - a; b = 2 * v2 - b; return [v2, v1, x - k * v1 - v2]; }; };
const saw = (phase) => 2 * (phase - Math.floor(phase + 0.5));

const kicks = [];
const kick = (f, gain = 1) => { kicks.push(at(f)); let p = 0; put(drums, at(f), SR * 0.32, (t) => { p += (47 + 150 * Math.exp(-t * 38) + 900 * Math.exp(-t * 420)) / SR; return Math.tanh(Math.sin(TAU * p) * 1.9 * Math.exp(-t * 9.5)) * Math.min(1, (0.32 - t) * 60); }, { gain: 0.62 * gain }); };
const clap = (f, gain = 1) => { const s = filter(1.1), h = filter(0.7); put(drums, at(f), SR * 0.24, (t) => { const burst = [0, 0.011, 0.022].reduce((a, d) => a + (t >= d ? Math.exp(-(t - d) * 190) : 0), 0) * 0.55 + (t > 0.022 ? Math.exp(-(t - 0.022) * 24) * 0.6 : 0); return h(s(noise(), 1750)[1] * burst * 1.5, 700)[2]; }, { gain: 0.8 * gain, wet: 0.2 }); };
const hat = (f, gain = 1, long = false, pan = 0.12) => { const s = filter(0.9); put(drums, at(f), SR * (long ? 0.2 : 0.06), (t) => s(noise(), 8800)[2] * Math.exp(-t * (long ? 17 : 75)), { gain: 0.34 * gain, pan }); };
const chord = { Am: [57, 60, 64, 67, 71], F: [53, 57, 60, 64, 67], C: [55, 60, 64, 67, 71], G: [55, 59, 62, 67, 69], Cend: [48, 55, 60, 64, 67, 71, 74] };
const stab = (f, notes, { gain = 1, bright = 3400, length = 0.34, wet = 0.3 } = {}) => notes.forEach((n, i) => [-1, 0, 1].forEach((d) => { const s = filter(0.9), w = (hz(n + 12) * 2 ** ((d * 9) / 1200)) / SR; let p = (i * 0.37 + d * 0.21 + 1) % 1; put(music, at(f), SR * length, (t) => { p += w; return s(saw(p), 260 + bright * Math.exp(-t * 13))[0] * Math.exp(-t * 7) * Math.min(1, t * 400) * Math.min(1, (length - t) * 40); }, { gain: 0.105 * gain, pan: d * 0.55, wet }); }));
const pluck = (f, note, { gain = 1, pan = 0, wet = 0.5, length = 0.7 } = {}) => put(music, at(f), SR * length, (t) => { const w = TAU * hz(note) * t; return Math.sin(w + 1.7 * Math.exp(-t * 16) * Math.sin(w * 2.0) + 0.5 * Math.exp(-t * 40) * Math.sin(w * 7.0)) * Math.exp(-t * 7.5) * Math.min(1, t * 900) * Math.min(1, (length - t) * 20); }, { gain: 0.23 * gain, pan, wet });
const low = (f, note, steps, gain = 1) => { const s = filter(1.3), length = (steps * STEP) / SR * 0.92, w = hz(note + 12) / SR; let p = 0; put(bass, at(f), SR * length, (t) => { p += w; return Math.tanh((s(saw(p) * 0.8 + saw(p * 1.004) * 0.5, 240 + 1700 * Math.exp(-t * 17))[0] + Math.sin(TAU * p) * 0.45) * 1.5) * Math.min(1, t * 300) * Math.min(1, (length - t) * 90); }, { gain: 0.2 * gain }); };
const pad = (a, b, notes, { gain = 1, from = 500, to = 1800 } = {}) => { const total = (b - a) * PER / SR + 0.5; notes.forEach((n, i) => [-1, 1].forEach((d) => { const s = filter(0.7), w = (hz(n) * 2 ** ((d * 7 + i) / 1200)) / SR; let p = (i * 0.31 + (d + 1) * 0.2) % 1; put(music, at(a), SR * total, (t) => { p += w; return s(saw(p), from + (to - from) * (t / total))[0] * Math.min(1, t * 5) * Math.min(1, (total - t) * 2.2); }, { gain: 0.062 * gain, pan: d * 0.8, wet: 0.45 }); })); };
const whoosh = (f, { gain = 1, span = 22, dir = 1 } = {}) => { const total = (span * PER) / SR, s = filter(1.6), z = filter(1.6); for (const side of [-1, 1]) put(air, at(f - span * 0.6), SR * total, (t) => { const u = t / total, shape = u < 0.6 ? (u / 0.6) ** 3 : ((1 - u) / 0.4) ** 1.6, move = 0.5 + 0.5 * side * dir * (u * 2 - 1); return (side < 0 ? s : z)(noise(), 500 + 4200 * shape)[1] * shape * move; }, { gain: 0.5 * gain, pan: side * 0.8, wet: 0.2 }); };
const riser = (a, b, gain = 1) => { const total = ((b - a) * PER) / SR, s = filter(1.4); let p = 0; put(air, at(a), SR * total, (t) => { const u = t / total; p += (180 * 2 ** (u * 2.6)) / SR; return (s(noise(), 400 + 8000 * u * u)[1] * 0.8 + Math.sin(TAU * p) * 0.16) * u * u * Math.min(1, (total - t) * 160); }, { gain: 0.42 * gain, wet: 0.25 }); };
const boom = (f, gain = 1) => { let p = 0; const s = filter(0.7); put(drums, at(f), SR * 1.5, (t) => { p += (36 + 60 * Math.exp(-t * 9)) / SR; return Math.tanh(Math.sin(TAU * p) * 1.4) * Math.exp(-t * 2.8) + s(noise(), 3200 * Math.exp(-t * 5) + 200)[0] * Math.exp(-t * 6) * 0.55; }, { gain: 0.5 * gain, wet: 0.22 }); };
const click = (f, gain = 1) => { const s = filter(2); put(air, at(f), SR * 0.05, (t) => s(noise(), 2600)[1] * Math.exp(-t * 160) + Math.sin(TAU * 1500 * t) * Math.exp(-t * 120) * 0.5, { gain: 0.5 * gain, wet: 0.15 }); };

/** A card snapping onto the next one: dry noise and a short dull knock, no note in it. */
const flick = (f, { gain = 1, pan = 0 } = {}) => { const s = filter(1.2), z = filter(0.8); let p = 0; put(air, at(f), SR * 0.045, (t) => { p += (190 - 1800 * t) / SR; const x = noise(); return (s(x, 2300)[1] * 0.9 + z(x, 5200)[2] * 0.25) * Math.exp(-t * 150) + Math.sin(TAU * p) * Math.exp(-t * 95) * 0.55; }, { gain: 0.5 * gain, pan, wet: 0.1 }); };
/** Air moving once across the picture, from the left edge to the right one. */
const sweep = (a, b, gain = 1) => { const total = ((b - a) * PER) / SR; for (const side of [-1, 1]) { const s = filter(1.1); put(air, at(a), SR * total, (t) => { const u = t / total; return s(noise(), 350 + 2200 * Math.sin(Math.PI * u) ** 1.5)[1] * Math.sin(Math.PI * u) ** 1.6 * (side < 0 ? 1 - u : u); }, { gain: 0.75 * gain, pan: side * 0.9, wet: 0.15 }); } };

// ---------------------------------------------------------------- opening: a held chord, the button, up
pad(0, 96, chord.Am, { gain: 1.15, from: 350, to: 2600 }); click(30, 0.9); pluck(30, 76, { gain: 1.1 }); pluck(33, 83, { gain: 0.8, pan: 0.3 }); whoosh(46, { gain: 0.8, span: 40 }); riser(36, 96, 1);
// ---------------------------------------------------------------- the beat: bars [first picture, chord, root]
const groove = (a, name, root, { full = true, stabs = [0, 3, 6, 10, 13], last = false } = {}) => {
  for (let b = 0; b < 4; b++) { kick(a + b * 24); hat(a + b * 24 + 12, 1.1, true, -0.15); if (b % 2) clap(a + b * 24); }
  for (let s = 0; s < 16; s++) { hat(a + s * 6, [0.35, 0.6, 0.25, 0.7][s % 4], false, s % 2 ? 0.35 : -0.3); if (full && s % 4) low(a + s * 6, root + (s === 15 || s === 11 ? 12 : 0), 1, s % 4 === 2 ? 1.05 : 0.85); }
  for (const s of stabs) stab(a + s * 6, chord[name], { gain: s % 8 === 0 ? 1.1 : 0.85, bright: 2200 + 130 * s });
};
boom(96, 0.8);
groove(96, "Am", 33); groove(192, "F", 29);
// a small tone on every change of place
[96, 120, 144, 168, 192, 216, 240, 264].forEach((f, i) => pluck(f, [69, 71, 72, 74, 76, 77, 79, 81][i], { gain: 0.95, pan: i % 2 ? 0.35 : -0.35 }));
// strips: the chords go on, a low hit, one swipe from left to right and the strips landing like a riffled deck of cards
groove(288, "C", 36, { stabs: [0, 4, 7, 10] }); boom(312, 0.55); sweep(306, 334);
for (let i = 0; i < 10; i++) flick(317 + i * 1.6, { pan: -0.85 + i * 0.19, gain: 0.7 + i * 0.05 });
for (let i = 0; i < 8; i++) clap(360 + i * 3, 0.25 + i * 0.07); riser(336, 384, 0.8);
// eight laptops, eight chords
boom(384, 0.5); groove(384, "G", 31, { stabs: [] }); for (let i = 0; i < 8; i++) stab(384 + i * 12, chord.G.map((n) => n + [0, 0, 5, 0, 7, 5, 0, 12][i]), { gain: 1.05, bright: 2600 + 300 * i });
whoosh(480, { gain: 1.1 });
groove(480, "Am", 33); groove(576, "F", 29); groove(672, "C", 36, { stabs: [0, 3, 6, 10] });
[552, 564, 576, 588].forEach((f, i) => pluck(f, [81, 84, 88, 91][i], { gain: 0.9, pan: [-0.5, -0.2, 0.2, 0.5][i] }));
whoosh(600, { gain: 1.1, dir: -1 }); whoosh(648, { gain: 1.2, span: 26 }); whoosh(696, { gain: 1.1 }); pluck(720, 88, { gain: 0.9 }); for (let i = 0; i < 4; i++) clap(756 + i * 3, 0.35 + i * 0.12);
// ---------------------------------------------------------------- slow and close: no drums
boom(768, 1); pad(768, 864, chord.F, { gain: 1.5, from: 500, to: 1500 }); pad(864, 966, chord.G, { gain: 1.5, from: 900, to: 4200 });
[[768, 84], [792, 79], [816, 88], [840, 83], [864, 86], [888, 81], [912, 91], [936, 86]].forEach(([f, n], i) => pluck(f, n, { gain: i % 2 ? 0.6 : 1.15, pan: i % 2 ? 0.45 : -0.3, wet: 0.9, length: 1.1 }));
for (let i = 0; i < 8; i++) { hat(864 + i * 12, 0.25 + i * 0.07, false, 0.3); } riser(888, 960, 1.15); for (let i = 0; i < 8; i++) clap(936 + i * 3, 0.2 + i * 0.09);
// ---------------------------------------------------------------- the wall, then one last chord
boom(960, 1.1); whoosh(964, { gain: 1.2, span: 40 }); groove(960, "Am", 33, { stabs: [0, 3, 6, 8, 10, 13] }); for (let i = 0; i < 16; i++) pluck(960 + i * 6, [81, 84, 88, 91, 93, 91, 88, 84][i % 8], { gain: 0.5, pan: Math.sin(i) * 0.7, wet: 0.5 });
boom(1056, 1.15); kick(1056); stab(1056, chord.Cend, { gain: 1.5, bright: 4200, length: 1.6, wet: 0.8 }); pad(1056, 1140, chord.Cend, { gain: 1.35, from: 2400, to: 700 }); [84, 88, 91, 95].forEach((n, i) => pluck(1056 + i * 6, n, { gain: 0.8, pan: -0.5 + i * 0.33, wet: 1, length: 1.6 })); pluck(1086, 96, { gain: 0.6, wet: 1, length: 1.6 });

// ---------------------------------------------------------------- mix: echo, room, the kick pushing the rest aside, a soft ceiling
const echo = [0, 1].map(() => new Float32Array(N)), gap = Math.round(STEP * 3);
for (let i = 0; i < N; i++) for (const c of [0, 1]) echo[c][i] = (i >= gap ? music[1 - c][i - gap] * 0.2 + echo[1 - c][i - gap] * 0.38 : 0);
const room = bus(), taps = [1557, 1933, 2281, 2707, 3163, 3613, 4129, 4583], lines = taps.map((n) => new Float32Array(n)), dull = new Float32Array(8), spot = new Int32Array(8);
for (let i = 0; i < N; i++) {
  const got = lines.map((l, k) => (dull[k] += (l[spot[k]] - dull[k]) * 0.42)), sum = got.reduce((a, b) => a + b, 0) / 4;
  lines.forEach((l, k) => { l[spot[k]] = (send[k % 2][i] + echo[k % 2][i] * 0.3) * 0.5 + (got[k] - sum) * 0.86; spot[k] = (spot[k] + 1) % taps[k]; });
  room[0][i] = (got[0] + got[2] + got[4] + got[6]) * 0.5; room[1][i] = (got[1] + got[3] + got[5] + got[7]) * 0.5;
}
const duck = new Float32Array(N).fill(1);
for (const k of kicks) for (let i = 0; i < SR * 0.24 && k + i < N; i++) duck[k + i] = Math.min(duck[k + i], 0.22 + 0.78 * Math.min(1, (i / (SR * 0.2)) ** 1.4));
const pcm = Buffer.alloc(N * 4); let peak = 0; const master = bus(), cut = [filter(0.7), filter(0.7)];
for (const c of [0, 1]) for (let i = 0; i < N; i++) { const x = drums[c][i] + bass[c][i] * duck[i] + (music[c][i] + echo[c][i] + room[c][i] * 0.8) * (0.3 + 0.7 * duck[i]) + air[c][i]; master[c][i] = Math.tanh(cut[c](x, 34)[2] * 1.15); peak = Math.max(peak, Math.abs(master[c][i])); }
for (let i = 0; i < N; i++) { const end = Math.min(1, (N - i) / (SR * 0.7)); for (const c of [0, 1]) pcm.writeInt16LE(Math.round((master[c][i] / peak) * 0.89 * end * 32767), i * 4 + c * 2); }
const head = Buffer.alloc(44); head.write("RIFF"); head.writeUInt32LE(36 + pcm.length, 4); head.write("WAVEfmt ", 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(2, 22); head.writeUInt32LE(SR, 24); head.writeUInt32LE(SR * 4, 28); head.writeUInt16LE(4, 32); head.writeUInt16LE(16, 34); head.write("data", 36); head.writeUInt32LE(pcm.length, 40);
writeFileSync(process.argv[2], Buffer.concat([head, pcm])); console.log(`✓ ${process.argv[2]}  peak ${peak.toFixed(2)}`);
