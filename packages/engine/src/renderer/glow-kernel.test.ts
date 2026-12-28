import { describe, expect, it } from "vitest";
import { blurKernel, MAX_WIDE_LEVELS, wideBloom } from "./glow-kernel";
import { MAX_BLUR_TAPS } from "./shaders";

function total(kernel: ReturnType<typeof blurKernel>) {
  let sum = kernel.weights[0] ?? 0;
  for (let tap = 1; tap <= kernel.taps; tap++) sum += 2 * (kernel.weights[tap] ?? 0);
  return sum;
}

function linearSample(signal: number[], position: number) {
  const left = Math.floor(position);
  const fraction = position - left;
  return (signal[left] ?? 0) * (1 - fraction) + (signal[left + 1] ?? 0) * fraction;
}

function blurImpulse(kernel: ReturnType<typeof blurKernel>, radius: number) {
  const signal = Array.from({ length: 2 * radius + 1 }, (_, index) => (index === radius ? 1 : 0));
  return signal.map((_, index) => {
    let sum = linearSample(signal, index) * (kernel.weights[0] ?? 0);
    for (let tap = 1; tap <= kernel.taps; tap++) {
      const offset = kernel.offsets[tap] ?? 0;
      sum +=
        (linearSample(signal, index + offset) + linearSample(signal, index - offset)) *
        (kernel.weights[tap] ?? 0);
    }
    return sum;
  });
}

function discreteGaussian(sigma: number, reach: number, radius: number) {
  const weights = Array.from({ length: 2 * radius + 1 }, (_, index) => {
    const distance = Math.abs(index - radius);
    return distance > reach ? 0 : Math.exp(-(distance * distance) / (2 * sigma * sigma));
  });
  const sum = weights.reduce((a, b) => a + b, 0);
  return weights.map((weight) => weight / sum);
}

describe("blurKernel", () => {
  it("keeps the brightness of the image", () => {
    for (const sigma of [0.5, 2.4, 5.7, 40]) {
      expect(total(blurKernel(sigma))).toBeCloseTo(1, 5);
    }
  });

  it("blurs like a per-texel gaussian with half the texture reads", () => {
    const sigma = 2.4;
    const kernel = blurKernel(sigma);
    expect(kernel.taps).toBe(4);
    const blurred = blurImpulse(kernel, 12);
    const expected = discreteGaussian(sigma, 8, 12);
    blurred.forEach((value, index) => {
      expect(value).toBeCloseTo(expected[index] ?? 0, 6);
    });
  });

  it("spreads the taps apart instead of cutting a wide blur short", () => {
    const kernel = blurKernel(40);
    expect(kernel.taps).toBe(MAX_BLUR_TAPS);
    expect(kernel.offsets[kernel.taps]).toBeGreaterThan(110);
    expect(kernel.offsets[kernel.taps]).toBeLessThanOrEqual(120);
  });

  it("falls off from the center", () => {
    const blurred = blurImpulse(blurKernel(4), 16);
    for (let index = 17; index < 28; index++) {
      expect(blurred[index]).toBeLessThan(blurred[index - 1] ?? 0);
    }
  });

  it("leaves unused taps at zero", () => {
    const { offsets, weights, taps } = blurKernel(1);
    expect([...weights.slice(taps + 1)].every((weight) => weight === 0)).toBe(true);
    expect([...offsets.slice(taps + 1)].every((offset) => offset === 0)).toBe(true);
  });
});

describe("wideBloom", () => {
  const energy = ({ levels, falloff, gain }: ReturnType<typeof wideBloom>) => {
    let sum = 0;
    for (let level = 0; level < levels; level++) sum += gain * falloff ** level;
    return sum;
  };

  it("sums at least 3 levels, more for larger cells", () => {
    const levels = [2, 6, 9.3, 18.6, 40, 200].map((cellHeight) => wideBloom(cellHeight).levels);
    expect(levels.every((count) => count >= 3 && count <= MAX_WIDE_LEVELS)).toBe(true);
    expect(levels).toEqual([...levels].sort((a, b) => a - b));
    expect(levels[0]).toBeLessThan(levels.at(-1) ?? 0);
  });

  it("gives wider levels less weight", () => {
    const { falloff } = wideBloom(9.3);
    expect(falloff).toBeGreaterThan(0);
    expect(falloff).toBeLessThan(1);
  });

  it("keeps the same halo strength whatever the number of levels", () => {
    expect(energy(wideBloom(2))).toBeCloseTo(energy(wideBloom(200)), 6);
  });
});
