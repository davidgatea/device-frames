# From words to a film

## First, what is on the screen?

Look at the video before planning the camera (`frames.mjs look demo.mp4 -o look.jpg`, then `--from`/`--to` around the interesting part). Write down two or three moments with their second and their place on the screen (`[across, down]`). The camera has one job: be at the right place shortly **before** something happens, rest while it happens, then move on. A camera that moves over a busy screen makes both unreadable.

## What they say → what to set

| they say | set, light | camera | effects |
|---|---|---|---|
| clean, simple, minimal | `white` or `colour` in a pale brand tone | `front`, `drift: 0.5`; or `push-in` with `amount: 0.5` | `dof: 0.1` |
| product shot, like in the studio, calm | `studio` | `corner-to-full`, `glide-left` | `dof: 0.3` |
| cinematic, premium, dramatic, dark | `night` or `dusk` | long rests, `glide`, `macro-right` first and the whole device last | `dof: 0.45`, `sweep` |
| warm light, sun, evening | `window` (`dusk` is coloured and dark) | any | |
| human, cosy, lifestyle | `window`, `desk` | `left` or `high-left`, slow `push-in` | `handheld: 0.4`, `dof: 0.35` |
| energetic, launch, hype | `colour` in a strong tone, `gradient` | 3 to 5 `shots` of 1 to 2 s with cuts, `snap` | `motionBlur: 0.6` |
| playful, fun, retro | `colour` or `podium` with `laptop-candy`, `phone-round`, `desktop-retro` | `sway` or `float` motion, `orbit` | `ease: "spring"` for entrances |
| serious, business, architecture | `concrete`, `studio` | `static`, `left` | `dof: 0.15` |
| static, does not move | any | one angle, no `drift`, no `handheld` | |
| from angle to angle | any | `angle-to-angle`, or keys with pairs of equal angles as rests | |
| slowly from angle to angle | any | keys 2.5 to 3 s apart with `smooth`, small rests. It may run over a scrolling page; put the rests where something must be read | |
| show the details, text must be read | any | `close-left`, `close-right`, or `look` + `zoom` 2 to 3 | `dof` below 0.2 |
| reveal, tease | `night` | `reveal`, or motion `open` / `spin` | |
| our brand | `colour` / `podium` / `gradient` with their hex values | | |

## Which device

- A web app or website: a laptop. `laptop-pro` is the neutral choice, `laptop-air` lighter, `laptop-edge` elegant, `laptop-clay` when only the screen should count.
- Data-heavy or wide pages: `desktop-studio`, `desktop-wide`. Team or office: `desktop-one`.
- An app: `phone-pro`, or `phone-clay` for a drawing-like look. Something for two hands, drawing, reading, kitchen, planning: a tablet.
- Responsive product: laptop and phone together, each with its own recording. Leave out `x`, `z` and `turn` first; they stand well by themselves.
- Dark interface: light finish or a lit set, so the edge of the device is visible. Premium and dark at once: `night` with a silver device. Light interface: every set works; `night` turns it into the lamp of the scene.

## Which format

| | |
|---|---|
| X, YouTube, site, deck | `wide` |
| LinkedIn | `classic`; `portrait` when the device is a phone |
| Instagram feed | `portrait` or `square` |
| Stories, reels, shorts | `story` |

A laptop in `story` is small: use `look` with `zoom` 1.6 to 2.4 so that its screen fills the width, or show the phone version. Two devices in a tall format: the phone in front, the laptop behind (`z`), and frame them together.

## Timing that feels right

- Whole film 6 to 12 s. First picture already interesting: people decide in one second. X and others show the first picture before the film plays, so no `fadeIn` for posts.
- A move between two angles takes 1.2 to 2 s, a rest at least 1 s, 1.5 to 2.5 s where something must be read.
- One big move per film is enough. Small moves around it.
- Do not end in the middle of a move: rest for the last second.
- Entrances (`open`, `spin`, `rise`) take 1.5 to 2.4 s; the video should start when the screen is visible: `"at": 1.2` on the device.
- Stills with life: one angle plus `drift: 0.6`. Really static: just the angle.

## Recipes

**Close, then the whole thing** (needs no knowledge of the content)
```json
{ "size": "wide", "set": "studio", "device": { "model": "laptop-pro", "video": "demo.mp4" }, "camera": "corner-to-full", "effects": { "dof": 0.3 } }
```

**Phone turns round and shows its screen**
```json
{ "size": "portrait", "set": "night", "device": { "model": "phone-pro", "finish": "black", "video": "app.mp4", "at": 1, "statusBar": "light", "motion": { "enter": "spin", "for": 2.4 } }, "camera": [{ "at": 0, "angle": "left" }, { "at": 3, "angle": "front", "ease": "glide" }, { "at": 8, "angle": "front", "zoom": 1.15, "ease": "soft" }], "effects": { "sweep": 3 } }
```

**Three cameras on one recording**
```json
{ "set": { "name": "colour", "color": "#e9e4da" }, "video": "demo.mp4", "devices": ["desktop-studio"], "shots": [{ "for": 2, "camera": { "angle": "macro-left" } }, { "for": 2.4, "camera": "glide-right" }, { "for": 4, "camera": { "move": "pull-out", "amount": 0.4 } }] }
```

**From laptop to phone by pulling focus**
```json
{ "devices": [{ "model": "laptop-air", "video": "web.mp4", "x": -5, "turn": 12 }, { "model": "phone-air", "video": "app.mp4", "x": 14, "z": 14, "turn": -10, "statusBar": "dark" }], "camera": [{ "at": 0, "yaw": 8, "pitch": 9, "focus": [0, 0.5, 0.5], "dof": 0.55 }, { "at": 3, "yaw": 8, "pitch": 9, "focus": [0, 0.5, 0.5], "dof": 0.55 }, { "at": 4.4, "yaw": 2, "pitch": 9, "focus": [1, 0.5, 0.5], "dof": 0.55, "ease": "soft" }, { "at": 7, "yaw": -2, "pitch": 9, "focus": [1, 0.5, 0.5], "dof": 0.55 }] }
```
