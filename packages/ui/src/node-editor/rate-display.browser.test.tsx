import { validateGraph } from "@oleh-wallpapers/engine";
import { screen, waitFor, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { graphOf, manifestOf, mountEditor, spriteOf } from "./test-support";

const MESSAGE = "depends on the cell, but this input takes one value per frame";

function sceneWith(source: { node: string; type: string; port: string }) {
  return graphOf({
    graphVersion: 2,
    nodes: [
      { id: source.node, type: source.type, position: { x: 0, y: 0 } },
      { id: "body", type: "spriteLayer", position: { x: 260, y: 0 }, values: { sprite: "fish" } },
      { id: "scene", type: "scene", position: { x: 520, y: 0 } },
    ],
    edges: [
      { from: { node: source.node, port: source.port }, to: { node: "body", port: "x" } },
      { from: { node: "body", port: "layer" }, to: { node: "scene", port: "layer1" } },
    ],
  });
}

function tagsIn(node: HTMLElement): string[] {
  return [...node.querySelectorAll('[data-part="port-row"]')]
    .filter((row) => row.querySelector('[data-part="rate-tag"]'))
    .map((row) => row.querySelector('[data-part="port-label"]')?.textContent ?? "");
}

it("marks per-cell ports and shows the rate error on the port and the link", async () => {
  const graph = sceneWith({ node: "cell", type: "cell", port: "x" });
  const errors = validateGraph(graph, manifestOf(), ["fish"]);
  expect(errors.map((error) => error.message)).toEqual([MESSAGE]);
  mountEditor(graph, { errors, sprites: [spriteOf("fish")] });

  const cell = await screen.findByRole("group", { name: "Cell node, 0 inputs connected" });
  expect(tagsIn(cell)).toEqual(["X", "Y", "U", "V"]);
  const body = await screen.findByRole("group", {
    name: "Sprite layer node, 1 input connected, has errors",
  });
  expect(tagsIn(body)).toEqual(["X"]);
  const row = [...body.querySelectorAll('[data-part="port-row"]')].find(
    (item) => item.querySelector('[data-part="port-label"]')?.textContent === "X",
  );
  expect(row?.getAttribute("data-invalid")).toBe("true");
  expect(row?.getAttribute("title")).toBe(MESSAGE);
  expect(body.querySelector('[data-handleid="x"]')?.getAttribute("data-invalid")).toBe("true");

  const edge = document.querySelector(".react-flow__edge.invalid");
  expect(edge?.getAttribute("aria-label")).toBe(`Link from cell x to body x, error: ${MESSAGE}`);
  expect(document.querySelectorAll(".react-flow__edge.invalid")).toHaveLength(1);

  await userEvent.click(body);
  const properties = await screen.findByRole("region", { name: "Node properties" });
  const inputRow = within(properties).getByRole("group", { name: /^X/ });
  const described = inputRow.getAttribute("aria-describedby");
  expect(document.getElementById(described ?? "")?.textContent).toBe(MESSAGE);
});

it("shows no rate mark or error for a per-frame source", async () => {
  const graph = sceneWith({ node: "swim", type: "pingpong", port: "value" });
  const errors = validateGraph(graph, manifestOf(), ["fish"]);
  expect(errors).toEqual([]);
  mountEditor(graph, { errors, sprites: [spriteOf("fish")] });
  const swim = await screen.findByRole("group", { name: "Pingpong node, 0 inputs connected" });
  expect(tagsIn(swim)).toEqual([]);
  await waitFor(() => expect(document.querySelector(".react-flow__edge")).toBeTruthy());
  expect(document.querySelector(".react-flow__edge.invalid")).toBeNull();
});

it("marks the per-cell outputs of a node that follows the cell", async () => {
  const graph = graphOf({
    graphVersion: 2,
    nodes: [
      { id: "cell", type: "cell", position: { x: 0, y: 0 } },
      { id: "drift", type: "wander", position: { x: 260, y: 0 } },
      { id: "scene", type: "scene", position: { x: 520, y: 0 } },
    ],
    edges: [{ from: { node: "cell", port: "x" }, to: { node: "drift", port: "x" } }],
  });
  mountEditor(graph);
  const drift = await screen.findByRole("group", { name: "Wander node, 1 input connected" });
  expect(tagsIn(drift)).toEqual(["X", "X"]);
});
