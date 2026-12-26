# Lighthouse

A lighthouse on a rock at night, in a storm at sea. Layered clouds drift past the moon, the beam turns and sweeps through the mist and the rain, waves break on the rock and throw spray, and lightning flashes now and then.

The scene is written in grid mode and runs live at 30 fps. It uses an 8 px font and the renderer's glow, so the lamp, the windows, the beam, the moon and the lightning light up the cells around them.

## Controls

| Parameter | What it does |
| --- | --- |
| Wind | Speed of the clouds and the waves, slant of the rain, how often waves hit the rock |
| Rain | How much rain falls, from none to a downpour |
| Lightning | How often lightning strikes. At 1, a strike every 8 to 20 seconds. 0 turns it off |
| Beam color | Color of the lamp, the beam and its reflection on the water |
| Beam speed | How fast the beam turns. At 1, one turn every 9 seconds |
| Moon | Shows or hides the moon, its halo and its path on the water |

## How it is drawn

- The sky and the sea come from one tileable noise texture, built once in `setup`. Two cloud layers move at different speeds, and the sea samples the same texture with perspective, so the waves get smaller and darker toward the horizon.
- The rock, the keeper's house and the tower are painted once per grid size, at twice the vertical resolution, and turned into half-block cells (`▀` `▄`). The rock is shaded from the slope of the noise. The railing, the lantern mullions and the lightning rod use box drawing.
- Each frame writes `grid.chars`, `grid.fg` and `grid.bg` directly. Rain, spray and the lightning bolt live in typed arrays, so a frame allocates nothing per cell.

## Credits

Original scene by Oleh Wallpapers, MIT license. The detail and light were calibrated against [ascii-lab](https://github.com/sapozhkov/ascii-lab-public) and [leo.code.art](https://leo-code-art.vercel.app/), without copying any of their scenes.
