import { describe, expect, it } from "vitest";
import { blurKernel } from "./glow-kernel";
import { MAX_BLUR_TAPS } from "./shaders";

function total(kernel: ReturnType<typeof blurKernel>) {
  let sum = kernel.weights[0] ?? 0;
  for (let tap = 1; tap <= kernel.taps; tap++) sum += 2 * (kernel.weights[tap] ?? 0);
  return sum;
}

describe("blurKernel", () => {
  it("keeps the brightness of the image", () => {
    for (const sigma of [0.5, 2.4, 5.7, 40]) {
      expect(total(blurKernel(sigma))).toBeCloseTo(1, 5);
    }
  });

  it("reaches three sigmas with one texel per tap while it fits", () => {
    const kernel = blurKernel(2.4);
    expect(kernel.taps).toBe(8);
    expect(kernel.step).toBe(1);
  });

  it("spreads the taps apart instead of cutting a wide blur short", () => {
    const kernel = blurKernel(20);
    expect(kernel.taps).toBe(MAX_BLUR_TAPS);
    expect(kernel.taps * kernel.step).toBeCloseTo(60);
  });

  it("falls off from the center", () => {
    const { weights, taps } = blurKernel(4);
    for (let tap = 1; tap <= taps; tap++) {
      expect(weights[tap]).toBeLessThan(weights[tap - 1] ?? 0);
    }
  });

  it("leaves unused tap weights at zero", () => {
    const { weights, taps } = blurKernel(1);
    expect([...weights.slice(taps + 1)].every((weight) => weight === 0)).toBe(true);
  });
});
