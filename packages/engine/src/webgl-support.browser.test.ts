import { expect, test } from "vitest";

test("browser provides a working WebGL2 context", () => {
  const canvas = document.createElement("canvas");
  canvas.width = 4;
  canvas.height = 4;
  const gl = canvas.getContext("webgl2");
  expect(gl).not.toBeNull();
  if (!gl) return;

  gl.clearColor(1, 0, 0, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);
  const pixel = new Uint8Array(4);
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);

  expect(Array.from(pixel)).toEqual([255, 0, 0, 255]);
});
