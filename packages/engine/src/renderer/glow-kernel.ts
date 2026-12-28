import { MAX_BLUR_TAPS } from "./shaders";

export type BlurKernel = {
  taps: number;
  offsets: Float32Array<ArrayBuffer>;
  weights: Float32Array<ArrayBuffer>;
};

export type WideBloom = {
  levels: number;
  falloff: number;
  gain: number;
};

export const MAX_WIDE_LEVELS = 4;

const SPREAD_IN_SIGMAS = 3;
const MIN_WIDE_LEVELS = 3;
const WIDE_FALLOFF = 0.85;
const WIDE_GAIN = 6;

function gaussian(distance: number, sigma: number) {
  return Math.exp(-(distance * distance) / (2 * sigma * sigma));
}

export function blurKernel(sigma: number): BlurKernel {
  const reach = Math.max(1, Math.ceil(SPREAD_IN_SIGMAS * sigma));
  const pairs = Math.min(Math.ceil(reach / 2), MAX_BLUR_TAPS);
  const spacing = Math.max(1, reach / (2 * pairs));
  const offsets = new Float32Array(MAX_BLUR_TAPS + 1);
  const weights = new Float32Array(MAX_BLUR_TAPS + 1);
  weights[0] = gaussian(0, sigma);
  let total = weights[0];
  for (let tap = 1; tap <= pairs; tap++) {
    const near = (2 * tap - 1) * spacing;
    const far = 2 * tap * spacing;
    const nearWeight = gaussian(near, sigma);
    const farWeight = gaussian(far, sigma);
    const weight = nearWeight + farWeight;
    offsets[tap] = (near * nearWeight + far * farWeight) / weight;
    weights[tap] = weight;
    total += 2 * weight;
  }
  for (let tap = 0; tap <= pairs; tap++) weights[tap] = (weights[tap] ?? 0) / total;
  return { taps: pairs, offsets, weights };
}

export function wideBloom(cellHeight: number): WideBloom {
  const levels = Math.min(
    MAX_WIDE_LEVELS,
    Math.max(MIN_WIDE_LEVELS, Math.round(Math.log2(Math.max(1, cellHeight)))),
  );
  let energy = 0;
  for (let level = 0; level < levels; level++) energy += WIDE_FALLOFF ** level;
  return { levels, falloff: WIDE_FALLOFF, gain: WIDE_GAIN / energy };
}
