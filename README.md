# Device frames

A skill for Claude Code that puts your screen recording into a 3D laptop, phone, tablet or monitor and films it like a product shoot. You say what you want, it gives you the video.

![One recording in many devices and places](media/preview.webp)

```bash
npx skills add davidgatea/device-frames
```

Then start a new Claude Code session and say something like:

> Put demo.mp4 in a laptop on a wooden desk. Start close on the right side of the screen and slowly open up to the whole laptop.

> Record https://example.com, scroll to the pricing, and show it on a phone against a dark background.

> Same film, but as a story and as a square.

More to copy in [PROMPTS.md](skills/device-frames/PROMPTS.md).

## What it can do

- **27 devices**: 7 laptops, 7 phones, 6 tablets, 7 monitors and computers, each in several colours or in yours
- **10 sets**: grey studio, white, night, any colour, window light, wooden desk, concrete, podium, gradient, dusk
- **Camera**: still, or from angle to angle, with close-ups, cuts, focus pulls and several devices in one film
- **No video yet?** It records a web page for you, frame by frame at 60 fps: scrolling, clicking, typing
- **Any format**: wide, square, portrait, story, with your own music and a size limit for uploads

![Laptops](skills/device-frames/references/devices-laptop.jpg)

![Sets](skills/device-frames/references/sets.jpg)

Also: [phones](skills/device-frames/references/devices-phone.jpg), [tablets](skills/device-frames/references/devices-tablet.jpg), [monitors and computers](skills/device-frames/references/devices-desktop.jpg).

## What you need

- [Node](https://nodejs.org) 20 or newer.
- The first time, a setup downloads a small headless browser and, if you have none, ffmpeg (about 150 MB in all).
- A normal graphics card. A 10 second film in full HD takes one to two minutes on a recent Mac.

Your recordings stay on your computer: rendering happens there and nothing is uploaded.

Built and tested on macOS. It is written to run on Windows and Linux too, but nobody has tried it there yet, so please [open an issue](https://github.com/davidgatea/device-frames/issues) if something breaks.

## How it works

Every film is one small JSON file: which device, which set, where the camera is at which second. A [three.js](https://threejs.org) scene in a headless browser renders each frame many times with slightly different light, lens and time, and averages them. That is where the soft shadows, the focus and the motion blur come from.

The skill is in [`skills/device-frames`](skills/device-frames). `tools/` is what I use to build it: the demo apps, the example films and the showreel above. [AGENTS.md](AGENTS.md) explains it.

## Licence

[MIT](LICENSE). three.js is MIT, the Aspekta font on the demo pages is under the [SIL Open Font License](tools/dummy/fonts/LICENSE-Aspekta.txt). The devices are my own models without logos, not connected to or endorsed by any manufacturer. The apps on the screens are made up.
