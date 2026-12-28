# Lava Lamp

A lava lamp on a wooden table at night, by a window. Wax heats over the bulb, rises, cools under the cap and sinks again. Blobs merge and split on the way, and the lamp washes the wall, the table and a stack of books in its color. Outside, a crescent moon hangs over the city, stars twinkle and the lit windows of the buildings go on and off. The moonlight falls through the window onto the table.

The scene is written in grid mode and runs live at 30 fps, with an 8 px font and the renderer's glow.

## Controls

| Parameter | What it does |
| --- | --- |
| Wax color | Color of the wax, and most of the light the lamp throws on the room |
| Liquid color | Color of the liquid in the glass, mixed into the light on the room |
| Speed | How fast the wax heats, rises, cools and sinks. Changing it never makes the wax jump |
| Wax | How many blobs float in the lamp, from 3 to 12. Blobs grow and dissolve smoothly when it changes |
| Window | Shows or hides the window, the night sky and the moonlight on the table |

## How it is drawn

- The wax is a small buoyancy simulation. Each blob carries a temperature: it heats over the bulb, cools under the cap and barely changes in between. Warm wax floats and cool wax sinks, so each blob keeps cycling, and blobs of different sizes heat and move at different rates, so the lamp never repeats. The state lives in `state` and advances by `ctx.dt` times the speed in fixed steps, so a new speed carries on from the same wax. `setup` runs the simulation for a while first, so the first frame already shows the lamp in its usual state.
- The blobs are metaballs over a pool of wax at the bottom, so they bulge, merge and pinch into a neck as they part. A moving blob stretches along its path and trails a tail behind it. The wax shades from the field's own gradient: a light, translucent core lit from below by the bulb, a darker rim and a soft highlight on the top of the dome. The glyphs thin out toward the rim. On the outline, each cell takes a half block turned along the gradient, colored by how much of each half is wax, so the edge stays smooth.
- The glass is composed by hand: liquid that is lighter and warmer near the bulb and darker toward the cap, a glow from the wax into the liquid around it, a soft band of reflected light that follows the curve of the glass, a faint echo on the far side and a clean outline. The base and the cap are brushed metal with their own soft sheen, warmed by the bulb at the collar.
- The room is built once per grid size, with each cell's own color and how much lamp light it takes. Each frame mixes in the lamp color, so changing the colors costs nothing. The wall takes a wide pool of light, the table a pool that falls off from the glass, and the books cast a shadow away from the lamp.
- Each frame writes `grid.chars`, `grid.fg` and `grid.bg` directly, and allocates nothing per cell.

## Credits

Original scene by Oleh Wallpapers, MIT license.
