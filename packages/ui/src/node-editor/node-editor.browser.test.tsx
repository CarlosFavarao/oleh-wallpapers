import { screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { SPEC_EXAMPLE_GRAPH } from "./sample-graphs";
import { graphOf, mountEditor } from "./test-support";

const SMALL = graphOf({
  graphVersion: 1,
  nodes: [
    { id: "cell", type: "cell", position: { x: 0, y: 0 } },
    { id: "sin", type: "sin", position: { x: 260, y: 0 } },
    { id: "out", type: "output", position: { x: 520, y: 0 } },
  ],
  edges: [{ from: { node: "cell", port: "u" }, to: { node: "sin", port: "x" } }],
});

async function nodeNamed(name: string): Promise<HTMLElement> {
  return screen.findByRole("group", { name });
}

function port(node: HTMLElement, kind: "source" | "target", id: string): HTMLElement {
  const handle = node.querySelector<HTMLElement>(
    `[data-handleid="${id}"].react-flow__handle-${kind === "source" ? "right" : "left"}`,
  );
  if (!handle) throw new Error(`no ${kind} port ${id}`);
  return handle;
}

it("shows every node of the graph with a spoken label", async () => {
  mountEditor(graphOf(SPEC_EXAMPLE_GRAPH));
  expect(await nodeNamed("Add node, 2 inputs connected")).toBeTruthy();
  expect(await nodeNamed("Sin node, 1 input connected")).toBeTruthy();
  expect(await nodeNamed("Cell node, 0 inputs connected")).toBeTruthy();
  expect(await nodeNamed("Output node, 2 inputs connected")).toBeTruthy();
});

it("marks a node that has errors", async () => {
  mountEditor(SMALL, {
    errors: [{ node: "sin" as never, port: "x", path: "edges.0", message: "wrong type" }],
  });
  const sin = await nodeNamed("Sin node, 1 input connected, has errors");
  const card = sin.querySelector('[data-part="node"]');
  expect(card?.getAttribute("data-invalid")).toBe("true");
  expect(card?.getAttribute("title")).toBe("x: wrong type");
});

it("refuses a link between ports of different types", async () => {
  const { onChange } = mountEditor(SMALL);
  const cell = await nodeNamed("Cell node, 0 inputs connected");
  const out = await nodeNamed("Output node, 0 inputs connected");
  await userEvent.dragAndDrop(port(cell, "source", "u"), port(out, "target", "fg"));
  expect(onChange).not.toHaveBeenCalled();
});

it("links ports of the same type and replaces the link into a wired input", async () => {
  const { lastGraph } = mountEditor(SMALL);
  const cell = await nodeNamed("Cell node, 0 inputs connected");
  const sin = await nodeNamed("Sin node, 1 input connected");
  await userEvent.dragAndDrop(port(cell, "source", "v"), port(sin, "target", "x"));
  await waitFor(() => expect(lastGraph().edges).toHaveLength(1));
  expect(lastGraph().edges[0]?.from).toEqual({ node: "cell", port: "v" });
});

it("deletes the selected node with Delete and keeps the output", async () => {
  const { lastGraph, onChange } = mountEditor(SMALL);
  const sin = await nodeNamed("Sin node, 1 input connected");
  await userEvent.click(sin);
  await userEvent.keyboard("{Delete}");
  await waitFor(() => expect(lastGraph().nodes.map((node) => node.id)).toEqual(["cell", "out"]));
  expect(lastGraph().edges).toEqual([]);

  const out = await nodeNamed("Output node, 0 inputs connected");
  await userEvent.click(out);
  onChange.mockClear();
  await userEvent.keyboard("{Backspace}");
  expect(onChange).not.toHaveBeenCalled();
});

it("writes the position into the graph when a drag ends", async () => {
  const { lastGraph, onChange } = mountEditor(SMALL);
  const sin = await nodeNamed("Sin node, 1 input connected");
  const title = sin.querySelector<HTMLElement>('[data-part="node-title"]');
  if (!title) throw new Error("no title");
  await userEvent.dragAndDrop(title, document.body, {
    sourcePosition: { x: 20, y: 10 },
    targetPosition: { x: 20, y: 90 },
    steps: 10,
  });
  await waitFor(() => expect(onChange).toHaveBeenCalled());
  expect(onChange).toHaveBeenCalledTimes(1);
  const moved = lastGraph().nodes.find((node) => node.id === "sin");
  expect(moved?.position).not.toEqual({ x: 260, y: 0 });
});

it("moves the selected node with the arrow keys", async () => {
  const { lastGraph } = mountEditor(SMALL);
  const sin = await nodeNamed("Sin node, 1 input connected");
  sin.focus();
  await userEvent.keyboard("{Enter}");
  await userEvent.keyboard("{ArrowDown}{ArrowDown}");
  await waitFor(() => {
    const moved = lastGraph().nodes.find((node) => node.id === "sin");
    expect(moved?.position.y).toBeGreaterThan(0);
  });
});

it("shows the catalog defaults of unlinked inputs inside the node", async () => {
  mountEditor(
    graphOf({
      graphVersion: 1,
      nodes: [
        { id: "m", type: "mixColor", position: { x: 0, y: 0 } },
        { id: "out", type: "output", position: { x: 300, y: 0 } },
      ],
      edges: [],
    }),
  );
  const mix = await nodeNamed("Mix color node, 0 inputs connected");
  const text = [...mix.querySelectorAll('[data-part="node-value"]')].map((row) => row.textContent);
  expect(text).toEqual(["A#000000", "B#ffffff", "T0.5"]);
});

it("marks linked output ports as connected", async () => {
  mountEditor(SMALL);
  const cell = await nodeNamed("Cell node, 0 inputs connected");
  expect(port(cell, "source", "u").hasAttribute("data-connected")).toBe(true);
  expect(port(cell, "source", "v").hasAttribute("data-connected")).toBe(false);
});

it("keeps the console clean and shows the attribution", async () => {
  const warn = vi.spyOn(console, "warn");
  const error = vi.spyOn(console, "error");
  mountEditor(SMALL);
  await nodeNamed("Cell node, 0 inputs connected");
  expect(document.querySelector(".react-flow__attribution")).not.toBeNull();
  expect(warn).not.toHaveBeenCalled();
  expect(error).not.toHaveBeenCalled();
  warn.mockRestore();
  error.mockRestore();
});

it("keeps the focus on the canvas after deleting with the keyboard", async () => {
  mountEditor(SMALL);
  const sin = await nodeNamed("Sin node, 1 input connected");
  sin.focus();
  await userEvent.keyboard("{Enter}{Delete}");
  await waitFor(() =>
    expect(document.querySelector('.react-flow__node[data-id="sin"]')).toBeNull(),
  );
  const stage = document.querySelector('[data-part="node-editor"] [tabindex="-1"]');
  expect(document.activeElement).toBe(stage);
});

it("ignores Backspace and Delete while a control other than a node has the focus", async () => {
  const { onChange } = mountEditor(SMALL);
  await userEvent.click(await nodeNamed("Sin node, 1 input connected"));
  const zoom = await screen.findByRole("button", { name: "Zoom In" });
  zoom.focus();
  await userEvent.keyboard("{Backspace}{Delete}");
  expect(onChange).not.toHaveBeenCalled();
});

it("draws the focus ring of the canvas above React Flow", async () => {
  mountEditor(SMALL);
  const sin = await nodeNamed("Sin node, 1 input connected");
  sin.focus();
  await userEvent.keyboard("{Enter}{Delete}");
  const stage = document.querySelector<HTMLElement>('[data-part="node-editor"] [tabindex="-1"]');
  if (!stage) throw new Error("no stage");
  await waitFor(() => expect(document.activeElement).toBe(stage));
  const ring = getComputedStyle(stage, "::after");
  const flow = stage.querySelector<HTMLElement>(".react-flow");
  expect(ring.content).not.toBe("none");
  expect(ring.position).toBe("absolute");
  expect(ring.borderTopWidth).toBe("2px");
  const probe = document.createElement("div");
  probe.style.color = "var(--color-accent)";
  stage.append(probe);
  expect(ring.borderTopColor).toBe(getComputedStyle(probe).color);
  probe.remove();
  expect(Number(ring.zIndex)).toBeGreaterThan(
    Number(getComputedStyle(flow as Element).zIndex) || 0,
  );
  const box = stage.getBoundingClientRect();
  expect(parseFloat(ring.width)).toBeCloseTo(box.width, 0);
  const edge = document.elementFromPoint(box.left + 1, box.top + box.height / 2);
  expect(stage.contains(edge)).toBe(true);
});

it("leaves the Space key alone so controls outside the graph can use it", async () => {
  mountEditor(graphOf(SPEC_EXAMPLE_GRAPH));
  await screen.findByRole("button", { name: "Add node" });
  const press = new KeyboardEvent("keydown", {
    key: " ",
    code: "Space",
    bubbles: true,
    cancelable: true,
  });
  document.body.dispatchEvent(press);
  expect(press.defaultPrevented).toBe(false);
});
