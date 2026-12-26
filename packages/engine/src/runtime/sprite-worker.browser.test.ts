import { afterEach, assert, describe, expect, it, vi } from "vitest";
import { hexColorToNumber } from "../color";
import { parseManifest } from "../manifest/manifest";
import { parseSprite, type Sprite } from "../sprite/sprite";
import { WallpaperHost } from "./wallpaper-host";

const COLS = 10;
const ROWS = 6;
const GAP = { char: "#", fg: 0x111111, bg: 0x222222 };
const FILL = 'grid.fill("#", 0x111111, 0x222222);';

const manifest = parseManifest({
  apiVersion: 1,
  id: "sprite-test",
  name: "Sprite test",
  version: "1.0.0",
  author: "test",
  render: { fps: 60, foreground: "#c8d3e0", background: "#05070a" },
  params: {},
});
assert(manifest.ok, "test manifest should be valid");
const MANIFEST = manifest.value;
const DEFAULT_FG = hexColorToNumber(MANIFEST.render.foreground);

type Cell = { char: string; fg: number; bg: number };
type Snapshot = { cell(x: number, y: number): Cell; changed(): Map<string, Cell> };
type Run = { warnings: string[]; snapshot: Snapshot };

const hosts: WallpaperHost[] = [];

afterEach(() => {
  for (const host of hosts.splice(0)) host.dispose();
});

function sprite(name: string, file: object): Sprite {
  const parsed = parseSprite(name, { spriteVersion: 1, ...file });
  assert(parsed.ok, `sprite ${name} should be valid`);
  return parsed.value;
}

function snapshotOf(buffers: { chars: Uint32Array; fg: Uint32Array; bg: Uint32Array }): Snapshot {
  const chars = buffers.chars.slice();
  const fg = buffers.fg.slice();
  const bg = buffers.bg.slice();
  const cell = (x: number, y: number): Cell => {
    const i = y * COLS + x;
    return { char: String.fromCodePoint(chars[i] ?? 0), fg: fg[i] ?? 0, bg: bg[i] ?? 0 };
  };
  return {
    cell,
    changed() {
      const result = new Map<string, Cell>();
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          const current = cell(x, y);
          if (JSON.stringify(current) !== JSON.stringify(GAP)) result.set(`${x},${y}`, current);
        }
      }
      return result;
    },
  };
}

async function run(code: string, sprites: Sprite[], frames = 1): Promise<Run> {
  const warnings: string[] = [];
  let seen = 0;
  let snapshot: Snapshot | null = null;
  const host = new WallpaperHost({
    manifest: MANIFEST,
    code,
    shape: { cols: COLS, rows: ROWS, aspect: 0.5 },
    overrides: {},
    sprites,
    onFrame(buffers) {
      seen++;
      if (seen === frames) snapshot = snapshotOf(buffers);
    },
    onError: (error) => {
      throw new Error(error.message);
    },
    onWarning: (message) => warnings.push(message),
    onStopped: (reason) => {
      throw new Error(`stopped: ${JSON.stringify(reason)}`);
    },
  });
  hosts.push(host);
  await vi.waitFor(() => expect(seen).toBeGreaterThanOrEqual(frames), { timeout: 5000 });
  assert(snapshot, "a frame should have been drawn");
  return { warnings, snapshot };
}

function gridCode(body: string): string {
  return `export function frame(ctx, state, grid) { ${FILL} ${body} }`;
}

const PROBE = sprite("probe", {
  width: 3,
  height: 2,
  chars: ["ab ", " cd"],
  fg: ["ff0000------------", "------123456------"],
  bg: ["00ff00------0000ff", "------------------"],
});

const TILE = sprite("tile", {
  width: 3,
  height: 2,
  chars: ["abc", "def"],
  fg: ["ff0000".repeat(3), "ff0000".repeat(3)],
  bg: ["00ff00".repeat(3), "00ff00".repeat(3)],
});

describe("grid.sprite in a real Worker", () => {
  it("keeps the grid under transparent bg, uses the default fg and skips empty cells", async () => {
    const { snapshot } = await run(gridCode("grid.sprite(ctx.sprites.probe, 1, 1);"), [PROBE]);

    expect(snapshot.changed()).toEqual(
      new Map<string, Cell>([
        ["1,1", { char: "a", fg: 0xff0000, bg: 0x00ff00 }],
        ["2,1", { char: "b", fg: DEFAULT_FG, bg: GAP.bg }],
        ["3,1", { char: " ", fg: DEFAULT_FG, bg: 0x0000ff }],
        ["2,2", { char: "c", fg: 0x123456, bg: GAP.bg }],
        ["3,2", { char: "d", fg: DEFAULT_FG, bg: GAP.bg }],
      ]),
    );
    expect(snapshot.cell(1, 2)).toEqual(GAP);
  });

  it("accepts the sprite name and floors the position", async () => {
    const byObject = await run(gridCode("grid.sprite(ctx.sprites.probe, 1, 1);"), [PROBE]);
    const byName = await run(gridCode('grid.sprite("probe", 1.9, 1.2);'), [PROBE]);
    const negative = await run(gridCode('grid.sprite("probe", -0.5, -0.5);'), [PROBE]);

    expect(byName.snapshot.changed()).toEqual(byObject.snapshot.changed());
    expect(negative.snapshot.changed()).toEqual(
      new Map<string, Cell>([
        ["0,0", { char: "c", fg: 0x123456, bg: GAP.bg }],
        ["1,0", { char: "d", fg: DEFAULT_FG, bg: GAP.bg }],
      ]),
    );
  });

  it("clips at the four edges", async () => {
    const { snapshot } = await run(
      gridCode(`
        grid.sprite("tile", -1, -1);
        grid.sprite("tile", ${COLS - 2}, -1);
        grid.sprite("tile", -2, ${ROWS - 1});
        grid.sprite("tile", ${COLS - 1}, ${ROWS - 1});
      `),
      [TILE],
    );
    const cell = (char: string): Cell => ({ char, fg: 0xff0000, bg: 0x00ff00 });

    expect(snapshot.changed()).toEqual(
      new Map<string, Cell>([
        ["0,0", cell("e")],
        ["1,0", cell("f")],
        [`${COLS - 2},0`, cell("d")],
        [`${COLS - 1},0`, cell("e")],
        [`0,${ROWS - 1}`, cell("c")],
        [`${COLS - 1},${ROWS - 1}`, cell("a")],
      ]),
    );
  });

  it("ignores a sprite placed completely outside the grid", async () => {
    const { snapshot } = await run(
      gridCode(`
        grid.sprite("tile", ${COLS}, 0);
        grid.sprite("tile", 0, ${ROWS});
        grid.sprite("tile", -3, 0);
        grid.sprite("tile", 0, -2);
        grid.sprite("tile", Number.NaN, 0);
        grid.sprite("tile", Infinity, 0);
      `),
      [TILE],
    );

    expect(snapshot.changed().size).toBe(0);
  });

  it("flips horizontally and swaps paired glyphs together with their colors", async () => {
    const arrows = sprite("arrows", {
      width: 5,
      height: 1,
      chars: ["(x[{/"],
      fg: ["010101020202030303040404050505"],
      bg: ["------------------------------"],
    });
    const plain = await run(gridCode('grid.sprite("arrows", 2, 2);'), [arrows]);
    const flipped = await run(gridCode('grid.sprite("arrows", 2, 2, { flip: true });'), [arrows]);

    const row = (snapshot: Snapshot) =>
      Array.from({ length: 5 }, (_, i) => snapshot.cell(2 + i, 2));
    expect(
      row(plain.snapshot)
        .map((c) => c.char)
        .join(""),
    ).toBe("(x[{/");
    expect(
      row(flipped.snapshot)
        .map((c) => c.char)
        .join(""),
    ).toBe("\\}]x)");
    expect(row(flipped.snapshot).map((c) => c.fg)).toEqual([
      0x050505, 0x040404, 0x030303, 0x020202, 0x010101,
    ]);
  });

  it("swaps the angle brackets and keeps spaces transparent when flipping", async () => {
    const fish = sprite("fish", {
      width: 4,
      height: 1,
      chars: ["><> "],
      fg: ["ff9f43ff9f43ff9f43------"],
    });
    const { snapshot } = await run(gridCode('grid.sprite("fish", 0, 0, { flip: true });'), [fish]);

    expect(snapshot.changed()).toEqual(
      new Map<string, Cell>([
        ["1,0", { char: "<", fg: 0xff9f43, bg: GAP.bg }],
        ["2,0", { char: ">", fg: 0xff9f43, bg: GAP.bg }],
        ["3,0", { char: "<", fg: 0xff9f43, bg: GAP.bg }],
      ]),
    );
  });

  it("tints non-space cells and leaves spaces alone", async () => {
    const { snapshot } = await run(
      gridCode(`
        grid.sprite("probe", 0, 0, { tint: "#00ff00" });
        grid.sprite("probe", 5, 3, { tint: 0x0000ff });
      `),
      [PROBE],
    );

    expect(snapshot.cell(0, 0)).toEqual({ char: "a", fg: 0x00ff00, bg: 0x00ff00 });
    expect(snapshot.cell(1, 0).fg).toBe(0x00ff00);
    expect(snapshot.cell(2, 0)).toEqual({ char: " ", fg: DEFAULT_FG, bg: 0x0000ff });
    expect(snapshot.cell(2, 1).fg).toBe(0x00ff00);
    expect(snapshot.cell(6, 4).fg).toBe(0x0000ff);
  });

  it("warns once about an unknown name and draws nothing", async () => {
    const { snapshot, warnings } = await run(gridCode('grid.sprite("ghost", 1, 1);'), [PROBE], 3);

    expect(snapshot.changed().size).toBe(0);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('Unknown sprite "ghost"');
  });

  it("fails the frame when the first argument is not a sprite", async () => {
    const errors: string[] = [];
    const host = new WallpaperHost({
      manifest: MANIFEST,
      code: gridCode("grid.sprite({ width: 1, height: 1 }, 0, 0);"),
      shape: { cols: COLS, rows: ROWS, aspect: 0.5 },
      overrides: {},
      sprites: [],
      onFrame: () => {},
      onError: (error) => errors.push(error.message),
      onWarning: () => {},
      onStopped: () => {},
    });
    hosts.push(host);

    await vi.waitFor(() => expect(errors.length).toBeGreaterThan(0), { timeout: 5000 });
    expect(errors[0]).toContain("sprite must be an entry of ctx.sprites or a sprite name");
  });
});

describe("ctx.sprites in a real Worker", () => {
  it("is a frozen object with the package sprites in grid mode", async () => {
    const { snapshot } = await run(
      `let first;
      export function frame(ctx, state, grid) {
        if (ctx.frame === 0) first = ctx.sprites.probe.chars;
        grid.set(0, 0, Object.isFrozen(ctx.sprites) ? "F" : "M");
        grid.set(1, 0, String(Object.keys(ctx.sprites).length));
        grid.set(2, 0, String(ctx.sprites.probe.width));
        grid.set(3, 0, first === ctx.sprites.probe.chars ? "S" : "D");
      }`,
      [PROBE, TILE],
      2,
    );

    expect([0, 1, 2, 3].map((x) => snapshot.cell(x, 0).char).join("")).toBe("F23S");
  });

  it("is an empty frozen object without sprites, in cell mode too", async () => {
    const { snapshot } = await run(
      `export function main(cell, ctx) {
        return Object.isFrozen(ctx.sprites) && Object.keys(ctx.sprites).length === 0 ? "Y" : "N";
      }`,
      [],
    );

    expect(snapshot.cell(0, 0).char).toBe("Y");
  });

  it("exposes the sprites to cell mode", async () => {
    const { snapshot } = await run(
      `export function main(cell, ctx) { return String(ctx.sprites.probe.height); }`,
      [PROBE],
    );

    expect(snapshot.cell(3, 3).char).toBe("2");
  });
});
