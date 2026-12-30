# Device frames

A skill for Claude Code. It puts a screen recording, a picture or a live web page into a 3D laptop, phone, tablet or monitor, lights it like a product shoot, moves the camera the way you describe, and gives you a video ready to post.

- **27 devices**: 7 laptops, 7 phones, 6 tablets, 7 monitors and computers, each in several colours. Our own designs, without logos.
- **10 sets**: grey studio, white, night, any colour, window light, wooden desk, concrete, podium, gradient, dusk.
- **Camera**: still, or from angle to angle, with close-ups, cuts, focus and light effects.
- **No video yet?** It records a web page for you: scrolling, clicking, typing, at 60 frames per second.

Everything runs on your own computer. Nothing is uploaded.

## Install

`npx skills add davidgatea/device-frames`, then start a new Claude Code session.

From the zip instead: unzip `device-frames.zip` into the folder `~/.claude/skills`, so that `~/.claude/skills/device-frames/SKILL.md` exists. (On a Mac: in Finder, Go > Go to Folder, type `~/.claude`, make a folder `skills` if there is none.)

You need [Node](https://nodejs.org) 20 or newer. The first time, Claude runs a setup that downloads a small browser and, if you have none, ffmpeg (about 150 MB in all). A Mac or PC with a normal graphics card is enough.

## Use

Say what you want:

> Put demo.mp4 in a laptop, grey studio. Start close on the right side of the screen and slowly open up to the whole laptop.

> Record https://example.com, scroll to the pricing, and show it on a phone against a dark background.

More to copy in [PROMPTS.md](PROMPTS.md). Claude looks at still pictures first, then renders. A 10 second film in full HD takes one to two minutes on a recent Mac, longer on a computer with a weaker graphics card.

Pictures of everything: [laptops](references/devices-laptop.jpg), [phones](references/devices-phone.jpg), [tablets](references/devices-tablet.jpg), [monitors](references/devices-desktop.jpg), [sets](references/sets.jpg). Five finished examples to start from are in `examples/`.

MIT licence. 3D by [three.js](https://threejs.org) (MIT too, included in `engine/vendor`). Source: [github.com/davidgatea/device-frames](https://github.com/davidgatea/device-frames).
