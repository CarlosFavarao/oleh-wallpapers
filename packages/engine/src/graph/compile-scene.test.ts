import { assert, describe, expect, it } from "vitest";
import { NODE_CATALOG, NODE_TYPES } from "./catalog";
import { compileGraph } from "./compile-graph";
import { CompileFailure } from "./compile-shared";
import { manifestWith } from "./compile-test-helpers";
import { emitNode } from "./emit-node";
import type { GraphNode, NodeId } from "./graph";
import { compileScene, sceneGraph } from "./scene-test-helpers";

const FRAME_SIGNATURE = "export function frame(ctx, state, grid) {";

function perFrameScene() {
  return sceneGraph(
    {
      time: { type: "time" },
      cell: { type: "cell" },
      swing: { type: "sin" },
      hue: { type: "hsl", values: { s: 1, l: 0.5 } },
      shade: { type: "multiply", values: { b: 360 } },
      ramp: { type: "ramp" },
      other: { type: "fill", values: { char: "." } },
      bg: { type: "fill" },
      out: { type: "scene" },
    },
    [
      ["time.time", "swing.x"],
      ["swing.value", "hue.h"],
      ["hue.value", "bg.fg"],
      ["hue.value", "other.fg"],
      ["cell.u", "shade.a"],
      ["shade.value", "ramp.t"],
      ["ramp.value", "bg.char"],
      ["bg.layer", "out.layer1"],
      ["other.layer", "out.layer2"],
    ],
  );
}

describe("rates per output port", () => {
  it("compiles a wander whose x depends on the cell while its y feeds a per-frame input", () => {
    const graph = sceneGraph(
      {
        cell: { type: "cell" },
        w: { type: "wander", values: { y: 2, radius: 0 } },
        label: { type: "text", values: { text: "T" } },
        out: { type: "scene" },
      },
      [
        ["cell.u", "w.x"],
        ["w.y", "label.y"],
        ["label.layer", "out.layer1"],
      ],
    );
    const code = compileScene(graph);
    expect(code).toContain("const n1_y =");
    expect(code).not.toContain("const n1_x =");
  });

  it("keeps wander y outside the cell loop and wander x inside it", () => {
    const graph = sceneGraph(
      {
        cell: { type: "cell" },
        w: { type: "wander" },
        ramp: { type: "ramp" },
        bg: { type: "fill" },
        label: { type: "text", values: { text: "T" } },
        out: { type: "scene" },
      },
      [
        ["cell.u", "w.x"],
        ["w.x", "ramp.t"],
        ["ramp.value", "bg.char"],
        ["w.y", "label.y"],
        ["bg.layer", "out.layer1"],
        ["label.layer", "out.layer2"],
      ],
    );
    const code = compileScene(graph);
    const loop = code.indexOf("for (let ");
    expect(code.split("const n1_y =")).toHaveLength(2);
    expect(code.indexOf("const n1_y =")).toBeLessThan(loop);
    expect(code.split("const n1_x =")).toHaveLength(2);
    expect(code.indexOf("const n1_x =")).toBeGreaterThan(loop);
  });

  it("computes the cycle once per frame and the value per cell when only from is per cell", () => {
    const graph = sceneGraph(
      {
        cell: { type: "cell" },
        pp: { type: "pingpong" },
        ramp: { type: "ramp" },
        bg: { type: "fill" },
        out: { type: "scene" },
      },
      [
        ["cell.u", "pp.from"],
        ["pp.value", "ramp.t"],
        ["ramp.value", "bg.char"],
        ["bg.layer", "out.layer1"],
      ],
    );
    const code = compileScene(graph);
    const loop = code.indexOf("for (let ");
    expect(code.indexOf("const n1_progress =")).toBeLessThan(loop);
    expect(code.indexOf("const n1_value =")).toBeGreaterThan(loop);
    expect(code.indexOf("const n1_back =")).toBeLessThan(loop);
  });
});

describe("compileGraph for scene graphs", () => {
  it("writes a grid mode module with the frame signature of the spec", () => {
    const code = compileScene(perFrameScene());
    expect(code).toContain(FRAME_SIGNATURE);
    expect(code).not.toContain("export function main");
  });

  it("is deterministic, byte for byte", () => {
    const graph = perFrameScene();
    const first = compileScene(graph);
    expect(compileScene(graph)).toBe(first);
    expect(compileScene(structuredClone(graph))).toBe(first);
  });

  it("computes a per-frame value once, outside the cell loops", () => {
    const code = compileScene(perFrameScene());
    const wave = code.split("\n").filter((line) => line.includes("Math.sin"));
    expect(wave).toHaveLength(1);
    const firstLoop = code.indexOf("for (let ");
    expect(code.indexOf("Math.sin")).toBeLessThan(firstLoop);
    expect(code.indexOf("const n3_value = ctx.hsl")).toBeGreaterThan(-1);
    expect(code.indexOf("const n3_value = ctx.hsl")).toBeLessThan(firstLoop);
  });

  it("computes a per-cell value inside the loop of the fill that uses it", () => {
    const code = compileScene(perFrameScene());
    const inLoop = code.slice(code.indexOf("for (let column"));
    expect(inLoop).toContain("cell.u");
    expect(inLoop).toContain("codePointAt");
    expect(code.slice(0, code.indexOf("for (let "))).not.toContain("cell.u");
  });

  it("computes the per-cell paint of a fill only where its per-cell mask is on", () => {
    const graph = sceneGraph(
      {
        cell: { type: "cell" },
        lower: { type: "step", values: { edge: 0.5 } },
        shade: { type: "multiply" },
        hue: { type: "hsl", values: { s: 1, l: 0.5 } },
        ramp: { type: "ramp" },
        sea: { type: "fill" },
        out: { type: "scene" },
      },
      [
        ["cell.v", "lower.x"],
        ["lower.value", "sea.mask"],
        ["cell.u", "shade.a"],
        ["lower.value", "shade.b"],
        ["shade.value", "hue.h"],
        ["hue.value", "sea.fg"],
        ["shade.value", "ramp.t"],
        ["ramp.value", "sea.char"],
        ["sea.layer", "out.layer1"],
      ],
    );
    const code = compileScene(graph);
    const gate = code.indexOf("if (n1_value >= 0.5)");
    expect(gate).toBeGreaterThan(code.indexOf("for (let column"));
    expect(code.split("const n1_value =")).toHaveLength(2);
    expect(code.indexOf("const n1_value =")).toBeLessThan(gate);
    for (const paint of ["const n2_value =", "const n3_value = ctx.hsl", "const n4_value ="]) {
      expect(code.indexOf(paint), paint).toBeGreaterThan(gate);
    }
  });

  it("computes a per-cell value that only follows the row once per row", () => {
    const graph = sceneGraph(
      {
        cell: { type: "cell" },
        shade: { type: "multiply", values: { b: 360 } },
        hue: { type: "hsl", values: { s: 1, l: 0.5 } },
        both: { type: "multiply" },
        ramp: { type: "ramp" },
        sea: { type: "fill" },
        out: { type: "scene" },
      },
      [
        ["cell.v", "shade.a"],
        ["shade.value", "hue.h"],
        ["hue.value", "sea.bg"],
        ["cell.u", "both.a"],
        ["cell.v", "both.b"],
        ["both.value", "ramp.t"],
        ["ramp.value", "sea.char"],
        ["sea.layer", "out.layer1"],
      ],
    );
    const code = compileScene(graph);
    const rowLoop = code.indexOf("for (let row");
    const columnLoop = code.indexOf("for (let column");
    for (const perRow of ["const n1_value =", "const n2_value = ctx.hsl"]) {
      expect(code.split(perRow), perRow).toHaveLength(2);
      expect(code.indexOf(perRow), perRow).toBeGreaterThan(rowLoop);
      expect(code.indexOf(perRow), perRow).toBeLessThan(columnLoop);
    }
    expect(code.indexOf("const n3_value =")).toBeGreaterThan(columnLoop);
  });

  it("computes a per-cell value that only follows the column once per column", () => {
    const graph = sceneGraph(
      {
        cell: { type: "cell" },
        shade: { type: "multiply", values: { b: 360 } },
        hue: { type: "hsl", values: { s: 1, l: 0.5 } },
        both: { type: "multiply" },
        ramp: { type: "ramp" },
        sea: { type: "fill" },
        out: { type: "scene" },
      },
      [
        ["cell.u", "shade.a"],
        ["shade.value", "hue.h"],
        ["hue.value", "sea.bg"],
        ["cell.u", "both.a"],
        ["cell.v", "both.b"],
        ["both.value", "ramp.t"],
        ["ramp.value", "sea.char"],
        ["sea.layer", "out.layer1"],
      ],
    );
    const code = compileScene(graph);
    const rowLoop = code.indexOf("for (let row");
    const cellLoop = code.indexOf("for (let column", rowLoop);
    expect(code.split("ctx.hsl")).toHaveLength(2);
    expect(code.indexOf("const n2_value = ctx.hsl")).toBeLessThan(rowLoop);
    expect(code.indexOf("const n2_value = n2_value_columns[column];")).toBeGreaterThan(cellLoop);
    expect(code.indexOf("const n3_value =")).toBeGreaterThan(cellLoop);
  });

  it("emits only the helpers the scene uses", () => {
    const graph = sceneGraph(
      { label: { type: "text", values: { text: "hi" } }, out: { type: "scene" } },
      [["label.layer", "out.layer1"]],
    );
    const code = compileScene(graph);
    expect(code).not.toMatch(/^function /m);
    expect(code).toContain('grid.text(Math.floor(0), Math.floor(0), "hi");');
  });

  it("draws a layer connected twice twice, and a stack in order", () => {
    const graph = sceneGraph(
      {
        one: { type: "spriteLayer", values: { art: "#" } },
        two: { type: "text", values: { text: "2" } },
        pair: { type: "stack" },
        out: { type: "scene" },
      },
      [
        ["one.layer", "pair.a"],
        ["two.layer", "pair.b"],
        ["one.layer", "pair.c"],
        ["pair.layer", "out.layer1"],
        ["one.layer", "out.layer2"],
      ],
    );
    const calls = compileScene(graph)
      .split("\n")
      .filter((line) => line.startsWith("  drawArt(") || line.startsWith("  grid.text("))
      .map((line) => line.trim().split("(")[0]);
    expect(calls).toEqual(["drawArt", "grid.text", "drawArt", "drawArt"]);
  });

  it("treats a layer fan-in that explodes as an error instead of expanding it", () => {
    const levels = Array.from({ length: 40 }, (_, level) => `s${level}`);
    const nodes: Record<string, { type: string }> = { out: { type: "scene" } };
    const links: [string, string][] = [["s39.layer", "out.layer1"]];
    for (const [level, id] of levels.entries()) {
      nodes[id] = { type: "stack" };
      if (level === 0) continue;
      for (const port of ["a", "b", "c", "d"]) links.push([`s${level - 1}.layer`, `${id}.${port}`]);
    }
    const result = compileGraph(sceneGraph(nodes, links), manifestWith());
    assert(!result.ok, "expected the compiler to refuse");
    expect(result.error[0]).toMatchObject({
      node: "out",
      message: expect.stringContaining("layer"),
    });
  });

  it("refuses a sprite name that skipped the parser and is not a valid name", () => {
    const graph = sceneGraph(
      {
        fish: { type: "spriteLayer", values: { sprite: "fish" } },
        out: { type: "scene" },
      },
      [["fish.layer", "out.layer1"]],
    );
    const hostile = "x'];globalThis.pwned=1;//";
    const forged = {
      ...graph,
      nodes: graph.nodes.map((node) =>
        node.type === "spriteLayer" ? { ...node, values: { sprite: hostile } } : node,
      ),
    };
    const result = compileGraph(forged, manifestWith(), [hostile]);
    assert(!result.ok, "expected the compiler to refuse");
    expect(result.error[0]).toMatchObject({ node: "fish" });
  });

  it("fails loudly for a layer node that is asked for value code", () => {
    const graph = sceneGraph({ bg: { type: "fill" }, out: { type: "scene" } }, [
      ["bg.layer", "out.layer1"],
    ]);
    const node = graph.nodes[0];
    assert(node, "the graph has a node");
    const scope = { tables: [], helpers: new Set<never>() };
    expect(() =>
      emitNode({
        node,
        index: 0,
        manifest: manifestWith(),
        scope,
        input: () => "undefined",
        isWired: () => false,
      }),
    ).toThrow(CompileFailure);
  });

  it("returns the parts of every node whose outputs name a dependsOn", () => {
    const types = NODE_TYPES.filter((type) =>
      NODE_CATALOG[type].outputs.some((output) => output.dependsOn !== undefined),
    );
    expect(types).toEqual(["pingpong", "wander"]);
    for (const type of types) {
      const node: GraphNode = { id: "n" as NodeId, type, position: { x: 0, y: 0 } };
      const code = emitNode({
        node,
        index: 0,
        manifest: manifestWith(),
        scope: { tables: [], helpers: new Set<never>() },
        input: () => "0",
        isWired: () => false,
      });
      expect(code.parts, type).toBeDefined();
    }
  });
});
