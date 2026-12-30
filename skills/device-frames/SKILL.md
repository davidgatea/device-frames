---
name: device-frames
description: Use when someone wants a screen recording, screenshot, website or app shown inside a device (laptop, MacBook-like, phone, tablet, iPad-like, monitor, TV, retro computer) as a video or picture for a post, launch, ad, portfolio or deck; asks for a device mockup, 3D mockup, product shot or showcase video; describes camera moves around a device (push in, orbit, angle to angle, static); or has a URL and no recording yet.
license: MIT
---

# Device frames

Films a video, a picture or a live web page inside a 3D device, with studio light, real shadows and a camera that moves the way the person describes. The film is written as one small JSON file (the shot file) and rendered on this computer.

`SKILL` below is the folder this file is in. Commands need Node 20+. Tested on macOS, written for Windows and Linux too; a graphics card makes it fast (about 5 to 10 s per second of film).

## Steps

1. **Once per computer:** `node SKILL/scripts/setup.mjs`. It installs what is missing and says if anything is wrong.
2. **Get the footage.**
   - They have a video or picture: use it as it is. Look at it first: `node SKILL/scripts/frames.mjs look their.mp4 -o look.jpg` makes a sheet with the second written on every picture, so you know what is on the screen, where, and when the good moments are. Closer: `--from 7 --to 11`, or `--at 9` for one large picture.
   - They have a URL, a local app or an HTML file: record it with `SKILL/scripts/record.mjs`. Read [references/recording.md](references/recording.md).
   - They have nothing yet: `SKILL/samples/` has clips to try things with (`website`, `dashboard`, `phone-app`, `rider-app`, `tablet-app`, `retro`, all .mp4), and `SKILL/examples/` five finished shot files that use them. Say that it is sample footage.
3. **Choose device, set and camera** from what they said. Look at the pictures before choosing: `SKILL/references/devices-laptop.jpg` (or `-phone`, `-tablet`, `-desktop`) and `SKILL/references/sets.jpg`. Names, finishes and options: [references/devices.md](references/devices.md), [references/sets.md](references/sets.md). Words to settings: [references/directing.md](references/directing.md). What they left open is yours to decide; say what you chose in the end.
4. **Write the shot file** next to their video, e.g. `launch.json`. All options: [references/shot-file.md](references/shot-file.md).
5. **Look before you render.** `node SKILL/scripts/frames.mjs sheet launch.json -o sheet.jpg` takes seconds. Open the picture and check the list below. Fix, repeat. For fine detail: `frames.mjs still launch.json --at 3.5 -o still.png`.
6. **Render:** `node SKILL/scripts/frames.mjs render launch.json -o launch.mp4`. For long films run it in the background; it prints the time left. An upload limit: `--max-mb 10` (megabytes) squeezes the finished film below it.
7. **Check the result:** `node SKILL/scripts/frames.mjs look launch.mp4 -o check.jpg` (`look` for a finished film, `sheet` for a shot file). Then give them the path, the length, and one or two sentences on what they will see. Offer one concrete change, not a list.

## Check on the sheet

- The part of the screen that matters is in the picture, sharp and big enough to read on a phone, at the moment it happens.
- Nothing important is cut off, and the device is not tiny in a tall format.
- The camera rests while something happens on the screen, and moves while nothing does.
- No warnings (lines with `!`) left that nobody wanted: bars beside the video, or a video that ends before the film and stands still.
- Two devices: neither stands in front of the other's screen at any moment, and both screens are sharp. A sheet is too small to judge that; take a `still`.
- The set does not swallow the device: no black device in `night` without a bright screen, no white one in `white`.

## Shortest way

For a simple wish, no shot file is needed:

```bash
node SKILL/scripts/frames.mjs render demo.mp4 --device phone-pro --finish black --set night --camera push-in --size portrait -o post.mp4
```

## A shot file

```json
{
  "size": "wide",
  "set": "studio",
  "device": { "model": "laptop-pro", "finish": "graphite", "video": "demo.mp4", "motion": "open" },
  "camera": [
    { "at": 0, "angle": "high-left" },
    { "at": 2.2, "angle": "left", "ease": "glide" },
    { "at": 4, "angle": "left" },
    { "at": 5.6, "angle": "close-right", "ease": "glide" },
    { "at": 8, "angle": "close-right" }
  ],
  "effects": { "dof": 0.35 }
}
```

Read it as: the laptop opens while the camera comes down to the left; it rests there until second 4, glides to the right part of the screen, arrives at 5.6 and stays. Two keys with the same angle are a rest. One key, or `"camera": "front"`, is a still camera.

## Names

`node SKILL/scripts/frames.mjs list` prints every device with its finishes, every set with its options, all angles, moves, motions, sizes and effects. A wrong name gets an answer with the closest right one.

## Good to know

- The body of a laptop, phone or monitor follows the shape of the video, so 16:9 and 16:10 both fit without bars. Only a video of a very different shape needs `"fit": "cover"`, another device or `"orientation"`.
- Recordings of web pages have no clock and battery at the top. On phones and tablets add `"statusBar": "light"` (white text) or `"dark"`. Its clock says 9:41; if the page shows the time too, give the recording the same one (`date` in recording.md). Real phone recordings already have one: leave it out.
- The video runs on through cuts, like one event filmed by several cameras. A device written inside a shot starts its video with that shot.
- Colours of the video stay exact. Do not brighten or grade the source.
- The devices are original designs without logos. If someone wants "a MacBook" or "an iPhone", use `laptop-pro` or `phone-pro` and do not add brand logos.
- Only record pages the person owns or may show. Never put passwords in a recipe; use the login step in recording.md.
