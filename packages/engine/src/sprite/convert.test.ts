import { assert, describe, expect, it } from "vitest";
import { type ConvertOptions, imageToSprite, type RgbaImage } from "./convert";
import { encodeSprite, parseSprite } from "./sprite";

type Pixel = readonly [number, number, number, number];

const RED: Pixel = [255, 0, 0, 255];
const GREEN: Pixel = [0, 255, 0, 255];
const BLUE: Pixel = [0, 0, 255, 255];
const WHITE: Pixel = [255, 255, 255, 255];
const BLACK: Pixel = [0, 0, 0, 255];
const CLEAR: Pixel = [0, 0, 0, 0];
const NONE = "------";

function imageOf(width: number, pixels: readonly Pixel[]): RgbaImage {
  return {
    width,
    height: pixels.length / width,
    data: Uint8ClampedArray.from(pixels.flatMap((pixel) => [...pixel])),
  };
}

function solid(width: number, height: number, pixel: Pixel): RgbaImage {
  return imageOf(width, new Array<Pixel>(width * height).fill(pixel));
}

function convert(image: RgbaImage, options: ConvertOptions) {
  const result = imageToSprite(image, options);
  assert(result.ok, "expected the conversion to succeed");
  const parsed = parseSprite("converted", result.value.file);
  assert(parsed.ok, "the output must pass parseSprite");
  expect(encodeSprite(parsed.value)).toEqual(result.value.file);
  return result.value;
}

function failure(image: RgbaImage, options: ConvertOptions) {
  const result = imageToSprite(image, options);
  assert(!result.ok, "expected the conversion to fail");
  return result.error;
}

describe("imageToSprite in blocks mode", () => {
  it("puts the top pixel in fg and the bottom pixel in bg", () => {
    const { file } = convert(imageOf(2, [RED, GREEN, BLUE, WHITE]), { columns: 2, mode: "blocks" });
    expect(file).toEqual({
      spriteVersion: 1,
      width: 2,
      height: 1,
      chars: ["▀▀"],
      fg: ["ff000000ff00"],
      bg: ["0000ffffffff"],
    });
  });

  it("draws a lower half block when only the top half is transparent", () => {
    const { file } = convert(imageOf(1, [CLEAR, BLUE]), { columns: 1, mode: "blocks" });
    expect(file.chars).toEqual(["▄"]);
    expect(file.fg).toEqual(["0000ff"]);
    expect(file.bg).toBeUndefined();
  });

  it("keeps bg transparent for an upper half block and a lower half block side by side", () => {
    const { file } = convert(imageOf(2, [RED, CLEAR, CLEAR, GREEN]), {
      columns: 2,
      mode: "blocks",
    });
    expect(file.chars).toEqual(["▀▄"]);
    expect(file.fg).toEqual(["ff000000ff00"]);
    expect(file.bg).toBeUndefined();
  });

  it("makes a fully transparent cell a space with no colors", () => {
    const { file } = convert(imageOf(2, [CLEAR, RED, CLEAR, GREEN]), {
      columns: 2,
      mode: "blocks",
    });
    expect(file.chars).toEqual([" ▀"]);
    expect(file.fg).toEqual([`${NONE}ff0000`]);
    expect(file.bg).toEqual([`${NONE}00ff00`]);
  });

  it("applies the alpha threshold to the averaged alpha", () => {
    const faint: Pixel = [10, 20, 30, 100];
    const image = imageOf(1, [faint, faint]);
    const opaque = convert(image, { columns: 1, mode: "blocks", alphaThreshold: 50 });
    expect(opaque.file.fg).toEqual(["0a141e"]);
    const hidden = convert(image, { columns: 1, mode: "blocks" });
    expect(hidden.file.chars).toEqual([" "]);
  });

  it("builds a 3x4 image with transparency cell by cell", () => {
    const image = imageOf(3, [
      RED,
      GREEN,
      BLUE,
      CLEAR,
      WHITE,
      CLEAR,
      BLACK,
      CLEAR,
      RED,
      BLACK,
      CLEAR,
      CLEAR,
    ]);
    const { file } = convert(image, { columns: 3, mode: "blocks" });
    expect(file).toEqual({
      spriteVersion: 1,
      width: 3,
      height: 2,
      chars: ["▀▀▀", "▀ ▀"],
      fg: ["ff000000ff000000ff", `000000${NONE}ff0000`],
      bg: [`${NONE}ffffff${NONE}`, `000000${NONE}${NONE}`],
    });
  });
});

describe("imageToSprite sampling", () => {
  it("averages the pixels of each sample with a box filter", () => {
    const image = imageOf(2, [BLACK, WHITE, BLACK, WHITE]);
    const { file } = convert(image, { columns: 1, mode: "blocks", cellAspect: 1 });
    expect(file.fg).toEqual(["808080"]);
    expect(file.bg).toEqual(["808080"]);
  });

  it("weights colors by alpha", () => {
    const hidden: Pixel = [0, 0, 255, 0];
    const image = imageOf(2, [RED, hidden, RED, hidden]);
    const { file } = convert(image, {
      columns: 1,
      mode: "blocks",
      cellAspect: 1,
      alphaThreshold: 100,
    });
    expect(file.fg).toEqual(["ff0000"]);
  });

  it("splits source pixels fractionally between neighbouring samples", () => {
    const image = imageOf(3, [BLACK, BLACK, WHITE]);
    const { file } = convert(image, { columns: 2, mode: "ascii", ramp: "ab", cellAspect: 1.5 });
    expect(file.chars).toEqual(["ab"]);
    expect(file.fg).toEqual(["000000aaaaaa"]);
  });

  it("converts a horizontal gradient to a monotonic ramp", () => {
    const pixels: Pixel[] = Array.from({ length: 10 }, (_, i) => {
      const v = Math.round((i / 9) * 255);
      return [v, v, v, 255];
    });
    const { file } = convert(imageOf(10, pixels), { columns: 10, mode: "ascii", cellAspect: 1 });
    expect(file.height).toBe(1);
    expect(file.chars).toEqual([" .:-=+*#%@"]);
  });

  it("is deterministic", () => {
    const image = imageOf(3, [RED, GREEN, BLUE, WHITE, BLACK, RED]);
    const options: ConvertOptions = { columns: 2, mode: "blocks" };
    expect(convert(image, options)).toEqual(convert(image, options));
  });
});

describe("imageToSprite in ascii mode", () => {
  it("maps luminance to the ramp and keeps the cell color", () => {
    const image = imageOf(2, [WHITE, RED]);
    const { file } = convert(image, { columns: 2, mode: "ascii", cellAspect: 1 });
    expect(file.chars).toEqual(["@:"]);
    expect(file.fg).toEqual(["ffffffff0000"]);
  });

  it("uses a custom ramp", () => {
    const image = imageOf(2, [BLACK, WHITE]);
    const { file } = convert(image, { columns: 2, mode: "ascii", ramp: "ab", cellAspect: 1 });
    expect(file.chars).toEqual(["ab"]);
  });

  it("makes cells below the alpha threshold fully transparent", () => {
    const image = imageOf(2, [CLEAR, WHITE]);
    const { file } = convert(image, { columns: 2, mode: "ascii", ramp: "ab", cellAspect: 1 });
    expect(file.chars).toEqual([" b"]);
    expect(file.fg).toEqual([`${NONE}ffffff`]);
  });

  it("makes a cell whose ramp character is a space fully transparent", () => {
    const image = imageOf(2, [BLACK, WHITE]);
    const { file } = convert(image, { columns: 2, mode: "ascii", cellAspect: 1 });
    expect(file.chars).toEqual([" @"]);
    expect(file.fg).toEqual([`${NONE}ffffff`]);
  });
});

describe("imageToSprite sizing", () => {
  it("derives rows from the image aspect and the cell aspect", () => {
    const wide = convert(solid(40, 10, RED), { columns: 20, mode: "ascii" });
    expect([wide.file.width, wide.file.height]).toEqual([20, 3]);
    const tall = convert(solid(10, 40, RED), { columns: 20, mode: "ascii" });
    expect([tall.file.width, tall.file.height]).toEqual([20, 40]);
    const square = convert(solid(10, 10, RED), { columns: 20, mode: "ascii", cellAspect: 1 });
    expect([square.file.width, square.file.height]).toEqual([20, 20]);
  });

  it("samples two pixel rows per cell in blocks mode", () => {
    const image = imageOf(1, [RED, GREEN, BLUE, WHITE]);
    const { file } = convert(image, { columns: 1, mode: "blocks" });
    expect(file.height).toBe(2);
    expect(file.fg).toEqual(["ff0000", "0000ff"]);
    expect(file.bg).toEqual(["00ff00", "ffffff"]);
  });

  it("reduces columns when the height passes 200 rows", () => {
    const result = convert(solid(10, 400, RED), { columns: 100, mode: "ascii" });
    expect(result.columnsReduced).toBe(true);
    expect(result.file.height).toBeLessThanOrEqual(200);
    expect(result.file.width).toBe(result.columns);
    expect(result.columns).toBeLessThan(100);
    expect(result.columns).toBe(10);
    expect(result.file.height).toBe(200);
  });

  it("keeps columns when the height fits", () => {
    const result = convert(solid(10, 10, RED), { columns: 8, mode: "ascii" });
    expect(result.columnsReduced).toBe(false);
    expect(result.columns).toBe(8);
  });

  it("never produces zero rows for a very wide image", () => {
    const result = convert(solid(400, 1, RED), { columns: 5, mode: "ascii" });
    expect(result.file.height).toBe(1);
  });
});

describe("imageToSprite validation", () => {
  const image = solid(2, 2, RED);

  it("rejects an empty image", () => {
    const errors = failure(
      { width: 0, height: 0, data: new Uint8ClampedArray(0) },
      {
        columns: 1,
        mode: "ascii",
      },
    );
    expect(errors[0]?.path).toBe("image");
  });

  it("rejects data of the wrong size", () => {
    const errors = failure(
      { width: 2, height: 2, data: new Uint8ClampedArray(12) },
      {
        columns: 1,
        mode: "ascii",
      },
    );
    expect(errors[0]?.path).toBe("image.data");
  });

  it("rejects columns outside 1 to 400", () => {
    for (const columns of [0, 401, 1.5, Number.NaN]) {
      expect(failure(image, { columns, mode: "ascii" })[0]?.path).toBe("columns");
    }
  });

  it("rejects an empty ramp and a ramp with an invalid character", () => {
    expect(failure(image, { columns: 1, mode: "ascii", ramp: "" })[0]?.path).toBe("ramp");
    expect(failure(image, { columns: 1, mode: "ascii", ramp: "a\u0007" })[0]?.path).toBe("ramp");
    expect(failure(image, { columns: 1, mode: "ascii", ramp: "a漢" })[0]?.path).toBe("ramp");
  });

  it("rejects a bad cellAspect and alphaThreshold", () => {
    expect(failure(image, { columns: 1, mode: "blocks", cellAspect: 0 })[0]?.path).toBe(
      "cellAspect",
    );
    expect(failure(image, { columns: 1, mode: "blocks", alphaThreshold: 300 })[0]?.path).toBe(
      "alphaThreshold",
    );
  });
});

describe("imageToSprite edge cases", () => {
  it("splits source pixels fractionally between vertical samples", () => {
    const image = imageOf(1, [BLACK, BLACK, WHITE]);
    const { file } = convert(image, { columns: 1, mode: "blocks", cellAspect: 1 / 3 });
    expect(file.fg).toEqual(["000000"]);
    expect(file.bg).toEqual(["aaaaaa"]);
  });

  it("treats a mean alpha exactly at the threshold as opaque", () => {
    const edge: Pixel = [10, 20, 30, 128];
    const { file } = convert(imageOf(1, [edge, edge]), { columns: 1, mode: "blocks" });
    expect(file.chars).toEqual(["▀"]);
    expect(file.fg).toEqual(["0a141e"]);
  });

  it("keeps zero-alpha samples transparent even with a zero threshold", () => {
    const blocks = convert(solid(1, 2, CLEAR), { columns: 1, mode: "blocks", alphaThreshold: 0 });
    expect(blocks.file.chars).toEqual([" "]);
    expect(blocks.file.fg).toEqual([NONE]);
    const ascii = convert(solid(1, 2, CLEAR), {
      columns: 1,
      mode: "ascii",
      ramp: "ab",
      alphaThreshold: 0,
    });
    expect(ascii.file.chars).toEqual([" "]);
  });

  it("limits a 1x4000 image to 200 rows", () => {
    const { file } = convert(solid(1, 4000, RED), { columns: 1, mode: "ascii" });
    expect([file.width, file.height]).toEqual([1, 200]);
  });
});

describe("imageToSprite large images", () => {
  it("converts 2000x2000 to 400 columns", () => {
    const image = solid(2000, 2000, RED);
    for (let i = 0; i < image.data.length; i += 4) image.data[i + 1] = (i / 4) % 256;
    const start = performance.now();
    const result = imageToSprite(image, { columns: 400, mode: "blocks" });
    const elapsed = performance.now() - start;
    assert(result.ok);
    expect([result.value.file.width, result.value.file.height]).toEqual([400, 200]);
    expect(elapsed).toBeLessThan(2000);
  });
});
