# Clock

A big digital clock in grid mode. The digits are seven-segment shapes built from text glyphs that scale with the grid, from three cells wide on a 20×10 grid to a full-screen clock on a 400×135 grid. Unlit segments stay faintly visible as dots, and a digit melts into the next one when it changes. A field of dots breathes behind the clock in a slow ripple from the center.

It reads the local time with `Date`. The glow of the renderer lights the digits and the colon.

## Controls

| Parameter | What it does |
| --- | --- |
| Digit color | Color of the digits, the colon and the dots |
| Seconds | Adds seconds (HH:MM:SS). On a grid too narrow for them, the clock falls back to HH:MM |
| 24 hour | Switches between 24 hour and 12 hour time. In 12 hour time, AM or PM shows under the digits |
| Blink colon | Fades the colon out and in once per second |
| Dot field | Visibility of the breathing dots. 0 hides them |

## How it is drawn

- The time comes from `readClock(instant, options)`, a pure function of the instant, so tests can pin the time.
- Each digit is a mask built once per grid size from seven segments with beveled ends. A frame blends the previous and the next mask while a digit changes, with a short flash.
- Each cell of a lit segment picks a glyph from the ramp `.:-=+*#%@` by its depth inside the segment: full in the core, thin at the edges. A slow sheen runs diagonally across the digits and lifts the glyphs it passes over. Unlit segments and the colon between blinks show as `·`.
- The digit height is the largest that fits 80 percent of the width and 55 percent of the height of the grid.
- A frame writes `grid.chars`, `grid.fg` and `grid.bg` directly and allocates nothing per cell.

## Credits

Original by Oleh Wallpapers, MIT license.
