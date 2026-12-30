# Recording a page

For people who have no screen recording yet. The recorder opens the page in a headless browser and takes it picture by picture, on a clock that only moves when a picture is taken. So the film has all 60 frames of every second, whatever the machine. Expect 2 to 3 seconds of work per second of film, up to 5 on heavy sites.

```sh
node SKILL/scripts/record.mjs https://example.com -o clip.mp4                       # a 10 s tour of the page
node SKILL/scripts/record.mjs localhost:3000 -o clip.mp4 --view phone --seconds 8 --dark
node SKILL/scripts/record.mjs recipe.json --shot 2.5 -o look.png                    # one picture, to check a moment
node SKILL/scripts/record.mjs recipe.json -o clip.mp4
```

| option | |
|---|---|
| `--view` | `laptop` 1440x900 (default), `desktop` 1600x900, `tablet` 1194x834, `tablet-portrait` 834x1194, `phone` 393x852, or a size like `1280x800` |
| `--seconds` | length of the tour, default 10. With a recipe: the exact length, cut or held |
| `--scale` | device pixels per CSS px: 2, on the phone 3 |
| `--fps`, `--dark`, `--shot 2.5` | default 60; dark colour scheme; one PNG at that second instead of a film |
| `--storage auth.json` | a saved login, see below |
| `--safe-area`, `--no-safe-area` | phone only, see below |

Without steps the film is a tour: a short hold, then from section to section as far as the time allows. That is enough for a landing page. For an app, or to show one feature, write a recipe.

## How to work

1. Look at the page first (`--shot 0`): is it the right state, is a banner in the way?
2. Write the recipe: one idea, 6 to 12 seconds, two or three actions, a rest of 0.5 to 1 s after each so it can be read. The 3D camera adds its own movement, so do less here than in a plain screen film.
3. Check moments with `--shot`. It runs the same steps on the same clock, so it shows exactly that moment.
4. Film. Lines that start with `!` say what to fix (a banner over a button, a step that did nothing).

## Recipe

```json
{
  "url": "http://localhost:3000/projects",
  "view": "laptop",
  "hide": [".chat-bubble"],
  "before": [
    { "click": "text=Accept all", "note": "off camera: close the banner" },
    { "waitFor": "text=All projects" }
  ],
  "steps": [
    { "wait": 0.6 },
    { "click": "text=New project" },
    { "wait": 0.5 },
    { "type": "Autumn campaign", "into": "input[name=title]" },
    { "click": "dialog >> text=Create" },
    { "wait": 1 },
    { "scrollTo": "#activity", "for": 1.4 },
    { "wait": 1 }
  ]
}
```

| key | |
|---|---|
| `url` | web address, or an HTML file relative to the recipe |
| `view`, `scale`, `fps`, `dark`, `seconds`, `storage` | as on the command line, which wins |
| `steps`, `before` | what happens on camera, and before it |
| `hide`, `css` | selectors to leave out; extra CSS for the page |
| `cursor` | `false` for none, `true` to always show it, a number for its size (1.25). By default it is there when a step uses it |
| `settle` | seconds the page runs before the film, default 2. `0` films the entrance animation from its first frame |
| `safeArea`, `touch` | phone: see below; `touch` turns a size like `800x1000` into a touch screen |
| `date`, `locale` | the date the page sees, like `"2026-03-12T09:41"`; a language like `"de-DE"` |
| `banners` | `true` keeps the cookie banners and chat bubbles of the common services, which are hidden by default |
| `viewTransitions` | `true` when the page animates changes with the View Transitions API. Takes longer; the recorder says when it is needed |

Steps. A target is a CSS selector, `"text=Sign up"`, a mix like `"header >> text=Pricing"`, or `[x, y]` in CSS px. The first visible match counts, it is scrolled into view when needed, and waited for up to 4 s.

| step | |
|---|---|
| `{"wait": 1}` | hold |
| `{"waitFor": target}` | until it is visible |
| `{"scroll": 900, "for": 2}` | by px, negative goes up. `"in": ".sidebar"` picks what scrolls; by default it is the page or the big scroll area in the middle |
| `{"scrollTo": "#pricing", "for": 2}` | or `"top"`, `"bottom"` |
| `{"move": target, "for": 0.6}`, `{"hover": target}` | `hover` stays there for 0.6 s |
| `{"click": target}` | moves there, settles, presses. A tap on touch views |
| `{"type": "text", "into": target, "per": 0.05}` | `into` is clicked first; without it the text goes where the focus is |
| `{"press": "Enter"}` | also `Escape`, `ArrowDown`, `ControlOrMeta+K` |
| `{"drag": [from, to], "for": 1}` | a slider is taken by its handle |
| `{"swipe": "up"}` | touch views; where the finger goes, so `up` scrolls down, with momentum. `"on": ".carousel"` swipes there |

`for` can be left out: the time then follows the distance. Any step may carry a `"note"`.

## Phone

The top 59 px and the bottom 34 px of the screen belong to the status bar and the home line, which the 3D side draws with `"statusBar"`. The recorder does what a phone does: a page with `viewport-fit=cover` in its viewport tag fills the whole 852 px and is told the insets; any other page starts below the status bar and is 793 px high. The output says which one it was, and the 3D side recognises both by the height of the film. `"safeArea": true` (or `--safe-area`) forces the start below the bar, `false` (`--no-safe-area`) the full height.

## Laptop and phone in one film

Two recipes with the same `seconds`, the same waits, and `scrollTo` the same sections with the same `for`, so both screens show the same thing at the same time. `scroll` by pixels drifts apart: the phone page is longer. If the page shows the time, give both `"date": "2026-03-12T09:41"`, like the clock of the 3D status bar.

## Pages behind a login

```sh
node SKILL/scripts/record.mjs --login https://app.example.com/login --storage auth.json
node SKILL/scripts/record.mjs recipe.json --storage auth.json -o clip.mp4
```

The first line opens a visible window of the installed Chrome or Edge with an empty profile. The person signs in there themselves and closes the window; ask them to, and never ask for a password. `auth.json` then holds their signed-in session: whoever has the file is signed in as them. Do not share it, do not commit it, delete it when the films are done. Steps are real: a click on "Send" sends. Prefer a demo account, and look for private data in the picture before showing the film to anyone.

## Limits

- Animated GIF and WebP pictures, web workers and live data keep their own time, so they can run too fast. Videos, CSS, canvas, WebGL and SVG animations are exact.
- Menus the system draws are not in the picture: an open `<select>`, date pickers, file choosers.
- Targets inside an iframe only work as `[x, y]`.
- The film stays on the first tab. A new tab is reported, not filmed.
- Some sites turn automated browsers away. Use a local or preview address, or a screen recording made by hand.
- On touch views the keyboard does not appear while typing.
