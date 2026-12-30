/** Which function builds which family (a model may name another one with "builder"). */
import { desktop } from "./devices/desktop.js";
import { handheld } from "./devices/handheld.js";
import { laptop } from "./devices/laptop.js";

export const BUILDERS = { laptop, phone: handheld, tablet: handheld, desktop };
