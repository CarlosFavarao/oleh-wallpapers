import { createGridBuffers, type GridBuffers } from "../grid-buffers";
import type { GridShape } from "./protocol";

export class BufferExchange {
  #shape: GridShape;
  #front: GridBuffers | null = null;
  #spare: GridBuffers;

  constructor(shape: GridShape) {
    this.#shape = shape;
    this.#spare = createGridBuffers(shape);
  }

  get shape(): GridShape {
    return this.#shape;
  }

  resize(shape: GridShape) {
    this.#shape = shape;
    this.#spare = createGridBuffers(shape);
  }

  checkout(): GridBuffers {
    return this.#spare;
  }

  accept(returned: GridBuffers, drawn: boolean) {
    if (drawn) {
      const previousFront = this.#front;
      this.#front = returned;
      this.#recycle(previousFront);
    } else {
      this.#recycle(returned);
    }
  }

  #recycle(candidate: GridBuffers | null) {
    const fits =
      candidate !== null &&
      candidate.cols === this.#shape.cols &&
      candidate.rows === this.#shape.rows;
    this.#spare = fits ? candidate : createGridBuffers(this.#shape);
  }
}
