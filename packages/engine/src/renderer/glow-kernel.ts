import { MAX_BLUR_TAPS } from "./shaders";

export type BlurKernel = {
  taps: number;
  step: number;
  weights: Float32Array<ArrayBuffer>;
};

const SPREAD_IN_SIGMAS = 3;

export function blurKernel(sigma: number): BlurKernel {
  const reach = Math.max(1, Math.ceil(SPREAD_IN_SIGMAS * sigma));
  const taps = Math.min(reach, MAX_BLUR_TAPS);
  const step = reach / taps;
  const weights = new Float32Array(MAX_BLUR_TAPS + 1);
  let total = 0;
  for (let tap = 0; tap <= taps; tap++) {
    const distance = tap * step;
    const weight = Math.exp(-(distance * distance) / (2 * sigma * sigma));
    weights[tap] = weight;
    total += tap === 0 ? weight : 2 * weight;
  }
  for (let tap = 0; tap <= taps; tap++) weights[tap] = (weights[tap] ?? 0) / total;
  return { taps, step, weights };
}
