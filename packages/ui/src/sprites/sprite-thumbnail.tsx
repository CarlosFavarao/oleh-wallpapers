import type { Sprite } from "@oleh-wallpapers/engine";
import { useEffect, useRef } from "react";
import styles from "./sprites-panel.module.css";

const CELL_WIDTH = 3;
const CELL_HEIGHT = 6;
const UPPER_HALF = 0x2580;
const LOWER_HALF = 0x2584;
const SPACE = 0x20;
const GLYPH_COVERAGE = 0.6;

function hex(color: number): string {
  return `#${color.toString(16).padStart(6, "0")}`;
}

function paint(context: CanvasRenderingContext2D, sprite: Sprite): void {
  context.clearRect(0, 0, sprite.width * CELL_WIDTH, sprite.height * CELL_HEIGHT);
  for (let y = 0; y < sprite.height; y++) {
    for (let x = 0; x < sprite.width; x++) {
      const index = y * sprite.width + x;
      const left = x * CELL_WIDTH;
      const top = y * CELL_HEIGHT;
      const bg = sprite.bg[index] ?? -1;
      if (bg >= 0) {
        context.fillStyle = hex(bg);
        context.fillRect(left, top, CELL_WIDTH, CELL_HEIGHT);
      }
      const fg = sprite.fg[index] ?? -1;
      const char = sprite.chars[index] ?? SPACE;
      if (fg < 0 || char === SPACE) continue;
      context.fillStyle = hex(fg);
      if (char === UPPER_HALF) context.fillRect(left, top, CELL_WIDTH, CELL_HEIGHT / 2);
      else if (char === LOWER_HALF) {
        context.fillRect(left, top + CELL_HEIGHT / 2, CELL_WIDTH, CELL_HEIGHT / 2);
      } else {
        const inset = (1 - GLYPH_COVERAGE) / 2;
        context.fillRect(
          left + CELL_WIDTH * inset,
          top + CELL_HEIGHT * inset,
          CELL_WIDTH * GLYPH_COVERAGE,
          CELL_HEIGHT * GLYPH_COVERAGE,
        );
      }
    }
  }
}

export function SpriteThumbnail({ sprite, label }: { sprite: Sprite; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (context) paint(context, sprite);
  }, [sprite]);

  return (
    <canvas
      ref={canvas}
      role="img"
      aria-label={label}
      data-part="sprite-thumbnail"
      width={sprite.width * CELL_WIDTH}
      height={sprite.height * CELL_HEIGHT}
      className={styles.thumbnail}
    />
  );
}
