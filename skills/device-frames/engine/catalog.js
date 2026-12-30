/**
 * Every device: its measurements in centimetres and its finishes. Data only (also read by the command line, so no three.js here).
 *
 *   family       laptop | phone | tablet | desktop
 *   about        one line in plain words
 *   size         [width, height] as it stands upright in its own orientation, in cm
 *   screen       [w, h] shape of the picture in its own orientation; adapts: false if the shape must not follow the video
 *   orientation  how it is built: "landscape" or "portrait"
 *   poses        ways it can rest, the usual one first: stand, float, flat (on its back), lean (against a small stand)
 *   view         the recorder's view that fits it: laptop, phone, tablet, desktop
 *   bar          { top, bottom } parts of the screen height that the status bar and the home line take (phones, tablets)
 *   spec         measurements for its builder
 *   finishes     { name: colours }; the first is the usual one. Every device has at least three.
 */
import { DESKTOPS } from "./devices/desktops.data.js";
import { PHONES, TABLETS } from "./devices/handhelds.data.js";
import { LAPTOPS } from "./devices/laptops.data.js";

export const DEVICES = { ...LAPTOPS, ...PHONES, ...TABLETS, ...DESKTOPS };
