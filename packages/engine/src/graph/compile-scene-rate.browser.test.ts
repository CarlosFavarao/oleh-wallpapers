import { describe, expect, it } from "vitest";
import {
  compileScene,
  drawFrame,
  loadFrame,
  type NodeSpecEntry,
  sceneGraph,
  snapshot,
} from "./scene-test-helpers";

const CHAIN_LENGTH = 24;
const SHAPE = { cols: 120, rows: 40 };
const FRAMES = 25;
const WARMUP = 5;

function noiseChain(perCell: boolean) {
  const nodes: Record<string, NodeSpecEntry> = {
    clock: { type: "time" },
    cell: { type: "cell" },
    spot: { type: "add" },
    zero: { type: "multiply", values: { b: 0 } },
    seed: { type: "add" },
    ramp: { type: "ramp" },
    bg: { type: "fill" },
    out: { type: "scene" },
  };
  const links: [string, string][] = [
    ["clock.time", "seed.a"],
    ...(perCell
      ? ([
          ["cell.x", "spot.a"],
          ["cell.y", "spot.b"],
          ["spot.value", "zero.a"],
          ["zero.value", "seed.b"],
        ] as [string, string][])
      : []),
  ];
  let previous = "seed";
  for (let i = 0; i < CHAIN_LENGTH; i++) {
    nodes[`noise${i}`] = { type: "noise", values: { y: i } };
    links.push([`${previous}.value`, `noise${i}.x`]);
    previous = `noise${i}`;
  }
  links.push(
    [`${previous}.value`, "ramp.t"],
    ["ramp.value", "bg.char"],
    ["bg.layer", "out.layer1"],
  );
  return sceneGraph(nodes, links);
}

async function medianFrameMillis(code: string): Promise<number> {
  const frame = await loadFrame(code);
  const timings: number[] = [];
  for (let index = 0; index < FRAMES + WARMUP; index++) {
    const start = performance.now();
    drawFrame(frame, index, { shape: SHAPE });
    if (index >= WARMUP) timings.push(performance.now() - start);
  }
  return [...timings].sort((a, b) => a - b)[Math.floor(timings.length / 2)] ?? 0;
}

describe("rate in a compiled scene", () => {
  it("is faster to compute a chain once per frame than once per cell, with the same picture", async () => {
    const perFrame = compileScene(noiseChain(false));
    const perCell = compileScene(noiseChain(true));
    expect(perFrame.indexOf("= noise(")).toBeLessThan(perFrame.indexOf("for (let row"));
    expect(perCell.indexOf("= noise(")).toBeGreaterThan(perCell.indexOf("for (let column"));

    const sameShape = { shape: { cols: 9, rows: 4 } };
    for (const index of [0, 5]) {
      expect(snapshot(drawFrame(await loadFrame(perFrame), index, sameShape).buffers)).toEqual(
        snapshot(drawFrame(await loadFrame(perCell), index, sameShape).buffers),
      );
    }

    const after = await medianFrameMillis(perFrame);
    const before = await medianFrameMillis(perCell);
    expect(after).toBeLessThan(before / 3);
  });
});
