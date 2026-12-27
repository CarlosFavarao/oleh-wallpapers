# Braille Plasma

A slow plasma drawn in braille dots. Three plane waves that turn and drift, and two sets of ripples that circle the screen, add up to one field. The field folds into bands, and each band lights up its dots, so ridges of light open, close and slide into each other.

The wallpaper is written in cell mode and runs live at 30 fps. It uses an 8 px font and the renderer's glow, so each cell is 2 by 4 dots and a 1080p screen gets about 820 by 460 of them.

## Controls

| Parameter | What it does |
| --- | --- |
| Speed | How fast the waves and ripples move. 0 holds the picture still |
| Scale | Size of the waves. Lower values give smaller, busier bands |
| Palette | Colors from dark to light: dusk, ember, lagoon, aurora or mono |
| Contrast | How sharp the edge of a band is. Low values give soft glows, high values crisp ridges |
| Backdrop | How much color fills the space between the dots. 0 leaves it black |

## How it is drawn

- Once per frame, on the first cell, the wallpaper fills tables for each wave along the columns and rows, so a wave at any point costs two products. It evaluates the field at every cell corner from those tables.
- Each cell interpolates the field at its eight dots and folds it into a brightness. A dot lights up when its brightness beats an 8 by 8 ordered dither threshold, so the dot density follows the field and the glyph is `U+2800` plus the bits of the lit dots.
- The dot color comes from the brightness, nudged along the palette by the slowest wave, so the same ridge shifts hue across the screen. The space between the dots takes a dim color from the slowest wave alone, which keeps a smooth gradient under the dots.
- All tables and the cell value are allocated in `setup` and `resize`. A frame allocates nothing per cell.

## Credits

Original wallpaper by Oleh Wallpapers, MIT license.
