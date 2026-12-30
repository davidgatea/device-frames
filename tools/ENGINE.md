# How the engine is put together (for whoever adds devices or sets)

`engine/` renders with three.js r188 (vendored). Units are centimetres, y is up, the viewer is at +z.

- `film.js` reads the shot JSON · `presets.js` names (angles, moves, sets' options) · `catalog.js` device data
- `stage.js` renders: every picture is the average of N passes with moving pixel grid, lens point, lamp point, dome light and time
- `materials.js` metal, plastic, clay, rubber, glass, screen, glow, drawn (canvas texture) · `geometry.js` outline, loft, slab, plate, turned, merge, at
- `sets.js` + `surfaces.js` places · `builders.js` which function builds which family

## A builder
`builder(spec, finish, shared, { aspect, plan, model })` returns
```
{ group,            // THREE.Group: stands on y = 0, middle of its footprint at x = z = 0, front towards +z, upright in its own orientation
  display,          // Mesh: plate(sw, sh, radius) with screen(shared.glass, [frontWidth, frontHeight]); userData.noShadow = true
  size: [sw, sh],   // size of the picture in cm
  points(lid),      // [[x, y, z], …] outer corners in the group's space; the camera frames these
  setLid(angle),    // laptops only
  rise, flatTilt,   // pose "flat": how far the back is above the ground (camera bump) and a small tilt in radians
  lean }            // pose "lean": degrees it leans back
```
`aspect` is the shape the picture must have: derive the screen height (or width) from it, so the body follows the video's shape.
`shared.glass` are the uniforms of the light sweep: pass them to `glass()` and `screen()`.
Set `mesh.userData.noShadow = true` on decals and other flat things. Overlapping flat parts need at least 0.004 cm between them.
A finish with `clay: true` has no details: every part uses `clay(finish.body)`, only the screen stays a screen.
No logos, no brand names, no model names of real companies, anywhere (also not in comments).

## Looking at it
From `skills/device-frames/scripts`: `nice -n 10 node frames.mjs still <video or picture> --device NAME --finish NAME --set studio --camera left --size wide -o out.png`
(about 3 seconds), or a shot file for exact cameras: `{"size":"wide","duration":4,"device":{"model":"…","video":"…"},"camera":{"angle":"front","yaw":-40,"pitch":10,"zoom":2,"look":[0.9,0.2]}}`.
`frames.mjs list angles` names the cameras. Always look at the picture itself, and zoom into corners.
