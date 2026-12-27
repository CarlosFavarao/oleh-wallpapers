# Night Rain

Rain at night in a city, under a street lamp. The rain falls in four layers of depth: far drops are fine, dark and slow, near ones are thick, bright and fast. Each drop lands at the depth it falls at, so far drops splash near the horizon and near ones at the bottom of the screen. On the wet street they throw a small crown of spray, and in a puddle they leave a ring that spreads and fades.

The scene is written in grid mode and runs live at 30 fps. It uses an 8 px font and the renderer's glow, so the lamp and the drops in its light shine.

## Controls

| Parameter | What it does |
| --- | --- |
| Rain | How much rain falls, from none to a downpour |
| Wind | Slant of the rain. Negative blows to the left. Past a light breeze the drops turn into slanted strokes |
| Speed | How fast the rain falls |
| Fog | Mist along the horizon and over the street, and how much of the lamp's light the air catches |
| Lamp color | Color of the lamp, its cone of light, the pool on the street and its reflection |
| City | Shows or hides the skyline, its lit windows and the blinking beacons on the masts |

## How it is drawn

- The sky is a gradient with a faint glow of city light near the horizon and slow clouds from a tileable noise texture built once in `setup`.
- The skyline has two rows of buildings built once per grid size. The far row sits in the haze; the near row is darker, with lit windows drawn as `▀` and a few masts with a blinking red light.
- The lamp's light is a field built once per grid size: a halo around the lamp and a cone below it. The cone lights the fog, so it shows more with more fog, and it lights every drop that falls through it.
- The street reflects the scene above the horizon, mirrored and rippled row by row. Puddles reflect much more than the asphalt, and the street reflects more toward the horizon, as wet ground does at a grazing angle. Bright reflections shimmer with `-` and `~`. Under the lamp there is a pool of light and a rippled streak of its reflection.
- Drops, splashes and ripples live in typed arrays created in `setup` and `resize`. Each frame writes `grid.chars`, `grid.fg` and `grid.bg` directly and allocates nothing per cell.

## Credits

Original scene by Oleh Wallpapers, MIT license.
