import type { GridBuffers } from "../grid-buffers";

type Snapshot = Pick<GridBuffers, "cols" | "rows" | "chars" | "fg" | "bg">;

function fits(snapshot: Snapshot | null, buffers: GridBuffers): snapshot is Snapshot {
  return snapshot !== null && snapshot.cols === buffers.cols && snapshot.rows === buffers.rows;
}

export class KeptGrid {
  #snapshot: Snapshot | null = null;
  #valid = false;

  save(buffers: GridBuffers) {
    const snapshot = this.#snapshot;
    if (fits(snapshot, buffers)) {
      snapshot.chars.set(buffers.chars);
      snapshot.fg.set(buffers.fg);
      snapshot.bg.set(buffers.bg);
    } else {
      this.#snapshot = {
        cols: buffers.cols,
        rows: buffers.rows,
        chars: buffers.chars.slice(),
        fg: buffers.fg.slice(),
        bg: buffers.bg.slice(),
      };
    }
    this.#valid = true;
  }

  restoreInto(buffers: GridBuffers): boolean {
    const snapshot = this.#snapshot;
    if (!this.#valid || !fits(snapshot, buffers)) return false;
    buffers.chars.set(snapshot.chars);
    buffers.fg.set(snapshot.fg);
    buffers.bg.set(snapshot.bg);
    return true;
  }

  discard() {
    this.#valid = false;
  }
}
