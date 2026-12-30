# Sets

Made by tools/catalog.mjs from the engine's data. Picture: `sets.jpg`. Use a name, or an object with options: `"set": { "name": "colour", "color": "#ff5a36" }`.

## studio

grey photo studio: soft wall, pale stone tabletop, like a product shoot

- `color` ("#8d8d90"): wall colour
- `floor` ("#c9c9cb"): tabletop colour
- `light` ("left"): "left", "right", "top" or "front": where the main light comes from
- `strength` (1): 0 to 2, how strong the lights are

## white

bright white, no visible horizon, soft grey shadow

- `color` ("#f5f5f6"): the white; can be a very light tint
- `light` ("left"): "left", "right", "top" or "front": where the main light comes from
- `strength` (1): 0 to 2, how strong the lights are

## colour

seamless paper in any colour, floor and wall in one tone

- `color` ("#ff5a36"): any colour
- `light` ("left"): "left", "right", "top" or "front": where the main light comes from
- `strength` (1): 0 to 2, how strong the lights are

## window

warm late sun on a plaster wall and a desk, with the shadow of a window falling across

- `shadow` ("window"): "window" (bars), "blinds" or "leaves" (a blurred plant)
- `color` ("#e6dccf"): wall colour
- `floor` ("#ece3d6"): desk colour
- `sun` ("#ffe5c6"): colour of the sunlight
- `light` ("left"): "left" or "right": where the window is
- `strength` (1): 0 to 2, how strong the lights are

## desk

a real wooden desk before a bright room out of focus

- `wood` ("oak"): "oak", "walnut" or "ash"
- `room` (1): 0.2 to 1.3, how bright the room behind is
- `light` ("left"): "left", "right", "top" or "front": where the main light comes from
- `strength` (1): 0 to 2, how strong the lights are

## concrete

concrete wall and slab in hard sunlight from the side, architectural

- `wall` ("concrete"): "concrete" (cast, with joints) or "plaster"
- `color` ("#b6b5b3"): tone of wall and slab
- `light` ("left"): "left" or "right": where the sun is
- `strength` (1): 0 to 2, how strong the lights are

## podium

on a low round plinth, everything in one tone

- `color` ("#e6d5c8"): any colour
- `steps` (2): 1 to 3 steps
- `light` ("left"): "left", "right", "top" or "front": where the main light comes from
- `strength` (1): 0 to 2, how strong the lights are

## gradient

floating before a soft gradient that moves slowly, no floor

- `colors` (["#ff7a59","#ffc371","#8e6bff","#2f5bff"]): list of 2 to 6 colours
- `light` ("left"): "left", "right", "top" or "front": where the main light comes from
- `strength` (1): 0 to 2, how strong the lights are

## dusk

warm light from one side, cool from the other, dark hazy backdrop

- `warm` ("#ff8a3c"): colour of the first lamp
- `cool` ("#3f7bff"): colour of the lamp across
- `color` ("#15151d"): tone of the dark room
- `light` ("left"): "left" or "right": where the warm lamp is
- `strength` (1): 0 to 2, how strong the lights are

## night

near-black room, glossy floor that mirrors the device, thin light along the edges

- `color` ("#1b1e26"): tone of the dark room
- `rim` ("#dfe8ff"): colour of the light along the edges
- `gloss` (1): 0 to 1.5, how much the floor mirrors
- `light` ("left"): "left", "right", "top" or "front": where the main light comes from
- `strength` (1): 0 to 2, how strong the lights are
