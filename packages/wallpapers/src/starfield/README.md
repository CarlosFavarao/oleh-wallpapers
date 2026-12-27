# Starfield

A flight through a field of stars. Far away they are faint dots that barely move. As they come closer they grow from a dot to `+`, `*` and `@`, get brighter, pick up a glow on the cells around them and stream away from the center with long trails. The nearest ones flare into a cross. Behind them, a band of nebula with a bright core marks the point the flight is heading for, and faint distant stars only turn with the field.

The scene is written in grid mode and runs live at 30 fps. It uses a 12 px font, so a near star is a character you can read, and the renderer's glow.

## Controls

| Parameter | What it does |
| --- | --- |
| Speed | How fast you fly. 0 stops the flight. Faster flight gives longer trails |
| Density | How many stars there are |
| Direction | Fly forward into the field or backward out of it |
| Roll | Turns the field around the line of flight. Negative turns the other way |
| Nebula | Shows or hides the nebula band, its core and its color |
| Nebula color | Main color of the nebula. It blends into a teal along the filaments |

## How it is drawn

- Each star has a position in 3D in typed arrays created in `setup` and `resize`. Every frame it moves along the line of flight and is projected to the grid with perspective, so stars spread out from the center as they come closer, and the closer they are the faster they move.
- There are two groups of stars. Most start far away and stay small dots for most of their way. A smaller group starts close and passes beside the camera, so a few big `@` stars are on screen at any moment.
- The trail follows the real path of the star on screen, from where it is to where it was a moment ago, so trails point away from the center at every angle. It is drawn with dots at three heights, `˙` `·` `.`, picked by where the path crosses the cell, so a slanted trail stays slanted instead of snapping to rows. It fades toward the tail. Far stars and dust use the same dots, so they do not line up in rows either.
- A star is written to a cell only if it is brighter than what is already there.
- Stars that leave the screen come back far away when flying forward. Flying backward, they come back near the camera just outside the edge, so the field never empties.
- The nebula samples a tileable noise texture built once in `setup`: ridges of the noise make the filaments, a slower layer decides where they show, and a band through the center holds most of it.

## Credits

Original scene by Oleh Wallpapers, MIT license.
