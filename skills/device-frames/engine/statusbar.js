/** The strip with time, signal and battery (and the line at the bottom) that a screen recording of a web page lacks. */
import { drawn } from "./materials.js";

/**
 * `model.bar` = { top, bottom } as parts of the screen height in the native orientation. Landscape phones have no strip.
 * Optional, as parts of the screen width: time (middle of the clock), right (right end of the battery), size (letters). home: false = no line at the bottom.
 */
export function strip(model, turned) {
  const bar = model.bar ?? { top: 0.045, bottom: 0.02 };
  return { top: turned ? 0 : bar.top, draw: (plan, size, lying) => overlay(plan, lying ? [size[1], size[0]] : size, turned ? 0 : bar.top, model, bar) };
}

function overlay(plan, [w, h], top, model, own) {
  const W = w > h ? 2400 : 1400, H = Math.round((W * h) / w), phone = model.family === "phone";
  const texture = drawn(W, H, (g) => {
    g.fillStyle = g.strokeStyle = "#ffffff";
    if (top > 0) {
      const bar = top * H, y = bar * (phone ? 0.56 : 0.52), size = own.size ? W * own.size : phone ? W * 0.043 : H * 0.0165, edge = phone ? W * 0.135 : W * 0.022;
      g.font = `600 ${size}px -apple-system, "SF Pro Text", "Segoe UI", Inter, Roboto, sans-serif`;
      g.textBaseline = "middle"; g.textAlign = own.time || phone ? "center" : "left";
      g.fillText("9:41", own.time ? W * own.time : edge, y);
      const u = size / 17, right = own.right ? W * own.right : W - (phone ? W * 0.075 : edge);
      const bw = 25 * u, bh = 12 * u, bx = right - bw - 2 * u;
      g.globalAlpha = 0.4; g.lineWidth = 1.1 * u; g.beginPath(); g.roundRect(bx, y - bh / 2, bw, bh, 3.8 * u); g.stroke();
      g.beginPath(); g.roundRect(bx + bw + 1.2 * u, y - 2.1 * u, 1.5 * u, 4.2 * u, 0.7 * u); g.fill();
      g.globalAlpha = 1; g.beginPath(); g.roundRect(bx + 2 * u, y - bh / 2 + 2 * u, bw - 4 * u, bh - 4 * u, 2.2 * u); g.fill();
      const wx = bx - 14 * u, wy = y + 5.2 * u;
      for (const [r0, r1] of [[0, 3.4], [5, 7.4], [9, 11.4]]) { g.beginPath(); g.arc(wx, wy, r1 * u, -Math.PI * 0.76, -Math.PI * 0.24); if (r0) g.arc(wx, wy, r0 * u, -Math.PI * 0.24, -Math.PI * 0.76, true); else g.lineTo(wx, wy); g.fill(); }
      for (let i = 0; i < 4; i++) { const ch = (4 + i * 2.6) * u; g.beginPath(); g.roundRect(wx - 32 * u + i * 4.9 * u, y + 5.8 * u - ch, 3.2 * u, ch, 0.9 * u); g.fill(); }
    }
    if (plan.homeBar && own.home !== false) {
      const bw = phone && h > w ? W * 0.36 : W * 0.24, bh = Math.max(4, (phone ? 5 / 852 : 4.2 / 834) * Math.max(H, phone ? W : 0));
      g.beginPath(); g.roundRect((W - bw) / 2, H - bh - Math.min(W, H) * (phone ? 0.021 : 0.009), bw, bh, bh / 2); g.fill();
    }
  });
  texture.flipY = false; // the screen reads its pictures from the top
  return texture;
}
