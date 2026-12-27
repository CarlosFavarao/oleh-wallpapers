# Flow Field

Thin currents drawn in braille dots, one dot wide. The currents are the streamlines of a slow flow that meanders from left to right, with eddies that form and dissolve. Sparks ride along them and leave trails that fade behind them, white at the head and tinted by how fast the flow runs where they are.

The wallpaper is written in cell mode and runs live at 30 fps. It uses an 8 px font and the renderer's glow, so each cell is 2 by 4 dots and the lines are drawn on a grid of about 820 by 460 dots at 1080p.

## Controls

| Parameter | What it does |
| --- | --- |
| Speed | How fast the sparks travel along the currents. 0 stops them |
| Drift | How fast the currents change shape. 0 freezes them |
| Turbulence | How much the currents bend and curl. 0 gives straight parallel lines |
| Density | How close together the currents run |
| Trail | Length of the trail behind each spark |
| Palette | Colors from slow to fast flow: tide, ember, moss, orchid or mono |

## How it is drawn

- Cell mode keeps no picture between frames, so the drawing is a function of the time and the position. The flow comes from a stream function: a steady drift plus five plane waves that turn and slide. Its level lines are the streamlines, so drawing the dots that sit on a whole-number level draws the currents exactly.
- Once per frame, on the first cell, the wallpaper fills tables for each wave along the columns and rows and evaluates the stream function at every cell corner. Each cell interpolates it at its eight dots. A dot is lit when it is within about half a dot of a level line, measured with the local gradient, so the lines keep the same width where the flow is fast or slow. Cells that no line crosses return early.
- Each line gets its own phase and pace from a hash of its level. A spark's brightness falls off linearly behind its head along the line, and the faint rest of the line stays visible as a guide. Where a line turns steep the spark fades out, because its position along the line is measured horizontally.
- The color comes from a table of flow speed by brightness, built when the palette changes. A frame allocates nothing per cell.

## Credits

Original wallpaper by Oleh Wallpapers, MIT license.
