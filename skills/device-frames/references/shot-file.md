# The shot file

One JSON object. Everything has a default; write only what matters. Paths inside it count from the folder of the shot file; `-o` counts from the folder you are in. `frames.mjs check shot.json` reads it without rendering and warns about problems. A `"note"` is allowed anywhere and ignored.

## Film

| key | meaning | default |
|---|---|---|
| `size` | `wide` 1920x1080, `classic` 1920x1440, `square` 1080x1080, `portrait` 1080x1350, `story` 1080x1920, `4k`, or `"1600x900"` | `wide` |
| `fps` | pictures per second | 60 |
| `duration` | seconds; without it, the length of the video (30 s at most) | video |
| `device` / `devices` | one device or a list | `laptop-pro` |
| `set` | a name, or `{ "name": "colour", "color": "#ff5a36" }` | `studio` |
| `camera` | a move, an angle, or a list of keys | `static` |
| `effects` | see below | |
| `shots` | several shots after each other instead of one `camera` and `duration` | |
| `fadeIn`, `fadeOut`, `fadeColor` | seconds, colour | 0, 0, black |
| `audio` | `"source"` keeps the sound of the first video; or a music file | none |
| `volume` | 0 to 1 | 1 |

## Device

`"laptop-pro"` or an object:

| key | meaning |
|---|---|
| `model`, `finish` | from `list devices`; the first finish is the default |
| `color` | any colour for the body instead of a finish's own |
| `video` | video, picture (png, jpg…) or gif. Without it the screen stays dark |
| `from`, `speed`, `loop` | start inside the video (s), speed (1.5 = faster), start over at the end. Without `loop` the last picture stands still when the video ends before the film; `check`, `sheet` and `render` say so |
| `at` | second of the film at which the video starts running (before that its first picture stands) |
| `fit` | `auto`: the device takes the shape of the video. `cover`: fill the screen, cut the rest. `contain`: bars in `pad` colour. `stretch` |
| `pose` | `stand`, `lean` (against a stand), `flat` (on its back), `float` (in the air); which ones a model has: `list devices` |
| `orientation` | `portrait` or `landscape` |
| `lid` | opening of a laptop in degrees, normally 108 |
| `statusBar` | `light` or `dark` text: draws the time (9:41), signal, battery and the home line. A video as tall as the whole screen lies under them, a shorter one starts below them. `homeBar: false` leaves out the line |
| `x`, `z`, `lift` | place in cm, from the middle of the table to the middle of the device: right, towards the camera, up |
| `turn`, `tilt`, `roll` | degrees: turns to the right, leans back, tips sideways |
| `scale`, `brightness`, `matte` | size, screen brightness, `true` for a screen without reflections |
| `motion` | see below |

Several devices without `x`, `z` and `turn` stand side by side with a small gap, turned slightly inwards, phones and tablets a little in front. Start with that and only write numbers to change it. A laptop is about 31 cm wide, a phone 7, so a phone right of a laptop is at `x` 19 or more.

**Motion:** an entrance (`open`, `rise`, `drop`, `spin`, `slide-left`, `slide-right`, `wake`), an idle motion (`float`, `sway`), both, or your own keys:

```json
"motion": "open"
"motion": { "enter": "spin", "at": 0.3, "for": 2.4, "idle": "float", "amount": 0.7 }
"motion": [ { "at": 0, "turn": -25 }, { "at": 3, "turn": 25, "ease": "smooth" }, { "at": 5, "lid": 60 } ]
```

Keys can move `x`, `z`, `lift`, `turn`, `tilt`, `roll`, `lid`, `scale`, `screen` (0 dark to 1 on). What a key does not name stays as it was.

## Camera

A move for the whole shot: `"push-in"`, or `{ "move": "push-in", "angle": "left", "amount": 0.6, "reverse": true, "ease": "glide", "on": "phone" }`. `list moves` has them all.

Or keys, for exact timing. Each key says where the camera **is** at that second; it travels from the key before.

| key | meaning |
|---|---|
| `at` | second within the shot |
| `angle` | a named angle. Whatever else the key says replaces that part of the angle: `macro-right` with `zoom: 2.6` has zoom 2.6 and keeps its own `look` and `dof` |
| `yaw`, `pitch`, `roll` | degrees: minus = camera stands left; up; tipped |
| `look` | `[across, down]` point on the screen that sits in the middle of the picture, 0 to 1. `[0.8, 0.2]` = upper right |
| `zoom` | closer: 2 = twice as large. With `look`, 1.8 to 3 shows part of the screen, 4 to 6 a detail |
| `fill` | for whole-device views, without `look`: how much of the picture the device takes, 0.78 = 78 % of the width or of the height, whichever is full first |
| `on` | which device to frame: number, model or family. Without it, all of them together |
| `lens` | mm: 28 dramatic, 50 normal, 85+ flat and calm |
| `shift` | `[x, y]` moves the device in the picture, `[0.2, 0]` = a fifth of the width to the right (second number: up), e.g. to leave room for text |
| `focus` | `[across, down]` or `[device, across, down]`: what is sharp, for pulling focus from one device to another. Without it: the point of `look`, else the middle of the screen of the `on` device or of the first one |
| `dof` | blur in front of and behind the focus for this key, 0 to 1 |
| `ease` | how it arrives here: `smooth`, `glide` (quick start, long soft landing), `soft`, `snap` (fast), `linear`, `in`, `out`, `spring` |
| `flow` | `true` on any key: the camera passes through the middle keys without stopping |

## Shots

```json
"shots": [
  { "for": 2.5, "camera": "macro-right" },
  { "for": 2.5, "camera": { "move": "glide-left" } },
  { "for": 4, "camera": "push-in", "transition": "fade", "transitionFor": 0.5 }
]
```

Each shot may have its own `camera`, `devices`, `set` and `effects`; the rest comes from the film. `transition` is how it starts: `cut` or `fade`. Camera times start at 0 in every shot. Device `motion` and videos of the film's own devices keep running through the cuts.

## Effects

| key | range | normal | |
|---|---|---|---|
| `dof` | 0 to 1 | 0.18, with several devices 0.05 | blur outside the focus. 0.3 visible, 0.5 strong; above that only in close-ups |
| `motionBlur` | 0 to 1 | 0.5 | |
| `handheld` | 0 to 2 | 0 | breathing camera. 0.4 is subtle |
| `drift` | -3 to 3 | 0 | very slow constant movement through the shot, keeps a still camera alive. 0.5 to 1 |
| `sweep` | second within the shot, or `{ "at": 3, "for": 1.3, "strength": 0.35 }`, or a list | none | streak of light over the glass. 0.35 is the normal strength; 0.2 over a dark interface that must stay readable |
| `glow` | 0 to 3 | 1 | light the screen throws on keyboard and table |
| `reflections` | 0 to 2 | 1 | the room in glass and metal |
| `bloom`, `vignette`, `grain` | 0 to 1 | 0.1, 0.18, 0.12 | |
| `exposure` | 0.2 to 3 | 1 | brightness of the whole picture, screen included |

## Commands

`frames.mjs render | still | sheet | check | look | list`. `look` takes a video (their footage or a finished film), the others a shot file or a video with options. Options: `--quality draft|good|best` (`best` for strong blur and final 4k films, three times slower), `--from 2 --to 4` (only that part, for checking motion), `--at 3` (still), `--count 12` (sheet), `--max-mb 10` (squeezes the finished file under an upload limit, in millions of bytes), `--crf 12` (larger file, finer picture).
