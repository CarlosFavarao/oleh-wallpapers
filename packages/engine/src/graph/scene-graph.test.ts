import { assert, describe, expect, it } from "vitest";
import { type Manifest, parseManifest } from "../manifest/manifest";
import { compileGraph } from "./compile-graph";
import { type Graph, parseGraph } from "./graph";
import { validateGraph } from "./validate";

type Json = { graphVersion: number; nodes: Record<string, unknown>[]; edges: unknown[] };

function manifest(): Manifest {
  const result = parseManifest({
    apiVersion: 1,
    id: "demo",
    name: "Demo",
    version: "1.0.0",
    author: "Me",
  });
  assert(result.ok, "manifest must parse");
  return result.value;
}

function sceneJson(): Json {
  return {
    graphVersion: 2,
    nodes: [
      { id: "bg", type: "fill", position: { x: 0, y: 0 }, values: {} },
      { id: "fish", type: "spriteLayer", position: { x: 0, y: 0 }, values: { art: "><>" } },
      { id: "out", type: "scene", position: { x: 0, y: 0 } },
    ],
    edges: [
      { from: { node: "bg", port: "layer" }, to: { node: "out", port: "layer1" } },
      { from: { node: "fish", port: "layer" }, to: { node: "out", port: "layer2" } },
    ],
  };
}

function withNode(json: Json, node: Record<string, unknown>): Json {
  return { ...json, nodes: [...json.nodes, { position: { x: 0, y: 0 }, ...node }] };
}

function parsed(json: Json): Graph {
  const result = parseGraph(json);
  assert(result.ok, "the graph must parse");
  return result.value;
}

function parseErrors(json: unknown) {
  const result = parseGraph(json);
  assert(!result.ok, "expected the graph to be rejected");
  return result.error;
}

function valueErrors(type: string, values: Record<string, unknown>) {
  return parseErrors(
    withNode({ graphVersion: 2, nodes: [], edges: [] }, { id: "n", type, values }),
  );
}

describe("scene graphs", () => {
  it("accepts a scene graph of version 2 with no errors", () => {
    expect(validateGraph(parsed(sceneJson()), manifest())).toEqual([]);
  });

  it("refuses groups for now", () => {
    const errors = parseErrors({ ...sceneJson(), groups: [] });
    expect(errors[0]).toMatchObject({ path: "groups", message: "is not supported yet" });
  });

  it("flags a scene node in a version 1 graph at the node", () => {
    const graph = parsed({ ...sceneJson(), graphVersion: 1 });
    const errors = validateGraph(graph, manifest());
    expect(errors.map((e) => [e.node, e.path, e.message])).toEqual([
      [null, "nodes", "needs one output node"],
      ["bg", "nodes.0.type", "fill needs graphVersion 2"],
      ["fish", "nodes.1.type", "spriteLayer needs graphVersion 2"],
      ["out", "nodes.2.type", "scene needs graphVersion 2"],
    ]);
  });

  it("flags a scene and an output together on the node that came second", () => {
    const json = withNode(sceneJson(), { id: "cells", type: "output" });
    const [error, ...rest] = validateGraph(parsed(json), manifest());
    expect(rest).toEqual([]);
    expect(error).toMatchObject({ node: "cells", path: "nodes.3" });
    expect(error?.message).toContain("not both");
  });

  it("flags a second scene node and a graph with neither", () => {
    const twice = validateGraph(
      parsed(withNode(sceneJson(), { id: "two", type: "scene" })),
      manifest(),
    );
    expect(twice).toMatchObject([
      { node: "two", message: expect.stringContaining("second scene") },
    ]);
    const none = validateGraph(
      parsed({ graphVersion: 2, nodes: sceneJson().nodes.slice(0, 1), edges: [] }),
      manifest(),
    );
    expect(none[0]).toMatchObject({
      node: null,
      path: "nodes",
      message: "needs an output or a scene node",
    });
  });

  it("type-checks layer ports", () => {
    const json = withNode(sceneJson(), { id: "t", type: "time" });
    json.edges.push({ from: { node: "t", port: "time" }, to: { node: "out", port: "layer3" } });
    const [error] = validateGraph(parsed(json), manifest());
    expect(error).toMatchObject({ node: "out", port: "layer3", path: "edges.2.to.port" });
    expect(error?.message).toBe("expects layer but is connected to number");
  });

  it("does not accept a layer in values", () => {
    const [error] = valueErrors("stack", { a: 1 });
    expect(error).toMatchObject({ node: "n", port: "a", path: "nodes.0.values.a" });
  });

  it("checks the particle kind", () => {
    expect(valueErrors("particles", { kind: "sideways" })[0]?.message).toBe(
      'must be one of "fall", "rise", "drift", "twinkle"',
    );
    for (const kind of ["fall", "rise", "drift", "twinkle"]) {
      const json = withNode(
        { graphVersion: 2, nodes: [], edges: [] },
        { id: "n", type: "particles", values: { kind } },
      );
      expect(parseGraph(json).ok).toBe(true);
    }
  });

  it("limits the particle count to an integer from 1 to 2000", () => {
    for (const count of [0, 2001, 1.5, -1, "10"]) {
      expect(valueErrors("particles", { count })[0]?.message).toBe(
        "must be an integer from 1 to 2000",
      );
    }
    for (const count of [1, 2000]) {
      const json = withNode(
        { graphVersion: 2, nodes: [], edges: [] },
        { id: "n", type: "particles", values: { count } },
      );
      expect(parseGraph(json).ok).toBe(true);
    }
  });

  it("takes any integer as a seed", () => {
    expect(valueErrors("particles", { seed: 1.5 })[0]?.message).toBe("must be an integer");
    expect(valueErrors("wander", { seed: "1" })[0]?.message).toBe("must be an integer");
    const json = withNode(
      { graphVersion: 2, nodes: [], edges: [] },
      { id: "n", type: "particles", values: { seed: -(2 ** 40) } },
    );
    expect(parseGraph(json).ok).toBe(true);
  });

  it("limits chars to 1 to 16 characters and text to 1 to 200", () => {
    expect(valueErrors("particles", { chars: "" })[0]?.message).toBe(
      "must have at least 1 character",
    );
    expect(valueErrors("particles", { chars: "a".repeat(17) })[0]?.message).toBe(
      "lines must have at most 16 characters",
    );
    expect(valueErrors("particles", { chars: "a\nb" })[0]?.message).toBe(
      "must have at most 1 line",
    );
    expect(valueErrors("text", { text: "" })[0]?.message).toBe("must have at least 1 character");
    expect(valueErrors("text", { text: "a".repeat(201) })[0]?.message).toBe(
      "lines must have at most 200 characters",
    );
    const ok = withNode(
      { graphVersion: 2, nodes: [], edges: [] },
      { id: "n", type: "text", values: { text: "a".repeat(200) } },
    );
    expect(parseGraph(ok).ok).toBe(true);
  });

  it("limits sprite art like the sprite node", () => {
    expect(valueErrors("spriteLayer", { art: "x".repeat(161) })[0]?.message).toBe(
      "lines must have at most 160 characters",
    );
    expect(valueErrors("spriteLayer", { sprite: "Fish" })[0]?.message).toBe(
      "must match ^[a-z0-9][a-z0-9-]{0,31}$",
    );
  });

  it("needs exactly one of sprite or art in a spriteLayer", () => {
    const make = (values: Record<string, unknown>) =>
      validateGraph(
        parsed(withNode(sceneJson(), { id: "s", type: "spriteLayer", values })),
        manifest(),
      );
    expect(make({ sprite: "fish", art: "><>" })[0]).toMatchObject({
      node: "s",
      path: "nodes.3.values",
      message: "has both sprite and art; it takes exactly one of them",
    });
    expect(make({})[0]).toMatchObject({ node: "s", message: "needs exactly one of sprite or art" });
  });

  it("needs the text of a text node", () => {
    const json = withNode(sceneJson(), { id: "t", type: "text" });
    const [error] = validateGraph(parsed(json), manifest());
    expect(error).toMatchObject({ node: "t", port: "text", path: "nodes.3.values.text" });
  });

  it("refuses to compile a version 2 graph until scenes have a compiler", () => {
    const result = compileGraph(parsed(sceneJson()), manifest());
    assert(!result.ok, "expected a refusal");
    expect(result.error[0]?.message).toBe("graphVersion 2 graphs cannot be compiled yet");
  });
});

describe("sprite names in scene graphs", () => {
  function fishGraph(values: Record<string, unknown>): Graph {
    return parsed(withNode(sceneJson(), { id: "s", type: "spriteLayer", values }));
  }

  it("flags a sprite that is not in the package at the node", () => {
    const [error, ...rest] = validateGraph(fishGraph({ sprite: "whale" }), manifest(), ["fish"]);
    expect(rest).toEqual([]);
    expect(error).toEqual({
      node: "s",
      port: "sprite",
      path: "nodes.3.values.sprite",
      message: 'refers to the sprite "whale", which is not in the package',
    });
  });

  it("accepts a sprite that is in the package", () => {
    expect(validateGraph(fishGraph({ sprite: "fish" }), manifest(), ["fish", "whale"])).toEqual([]);
  });

  it("treats the sprite list as empty by default", () => {
    const [error] = validateGraph(fishGraph({ sprite: "fish" }), manifest());
    expect(error?.node).toBe("s");
  });

  it("does not look at sprites for an art layer", () => {
    expect(validateGraph(fishGraph({ art: "><>" }), manifest())).toEqual([]);
  });

  it("passes the sprite names on when compiling", () => {
    const result = compileGraph(fishGraph({ sprite: "whale" }), manifest(), ["fish"]);
    assert(!result.ok, "expected an error");
    expect(result.error[0]?.node).toBe("s");
  });
});
