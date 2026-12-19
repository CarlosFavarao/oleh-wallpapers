export type GridSize = { cols: number; rows: number };

export type GridBuffers = GridSize & {
  chars: Uint32Array<ArrayBuffer>;
  fg: Uint32Array<ArrayBuffer>;
  bg: Uint32Array<ArrayBuffer>;
};

export function createGridBuffers({ cols, rows }: GridSize): GridBuffers {
  const length = cols * rows;
  return {
    cols,
    rows,
    chars: new Uint32Array(length),
    fg: new Uint32Array(length),
    bg: new Uint32Array(length),
  };
}
