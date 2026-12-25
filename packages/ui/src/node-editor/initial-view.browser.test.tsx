import { screen, waitFor } from "@testing-library/react";
import { expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { SPEC_EXAMPLE_GRAPH } from "./sample-graphs";
import { graphOf, mountEditor } from "./test-support";

type View = { x: number; y: number; zoom: number };

function view(): View | null {
  const viewport = document.querySelector<HTMLElement>(".react-flow__viewport");
  const match = viewport?.style.transform.match(
    /translate\((-?[\d.]+)px, (-?[\d.]+)px\) scale\(([\d.]+)\)/,
  );
  if (!match) return null;
  return { x: Number(match[1]), y: Number(match[2]), zoom: Number(match[3]) };
}

function host(): HTMLElement {
  const element = document.querySelector<HTMLElement>('[data-part="editor-host"]');
  if (!element) throw new Error("no editor host");
  return element;
}

function stage(): HTMLElement {
  const element = document.querySelector<HTMLElement>(
    '[data-part="node-editor"] > [tabindex="-1"]',
  );
  if (!element) throw new Error("no stage");
  return element;
}

function visible(element: Element): boolean {
  const box = element.getBoundingClientRect();
  const area = stage().getBoundingClientRect();
  return (
    box.left >= area.left &&
    box.right <= area.right &&
    box.top >= area.top &&
    box.bottom <= area.bottom
  );
}

async function settledView(): Promise<View> {
  let last: string | null = null;
  let stable = 0;
  await waitFor(
    () => {
      const current = view();
      const key = current && JSON.stringify(current);
      stable = key !== null && key === last ? stable + 1 : 0;
      last = key;
      expect(stable).toBeGreaterThan(4);
    },
    { interval: 50 },
  );
  const settled = view();
  if (!settled) throw new Error("no viewport");
  return settled;
}

const frame = () =>
  new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

function bigGraph() {
  const nodes = [];
  for (let column = 0; column < 30; column++) {
    for (let row = 0; row < 7; row++) {
      nodes.push({
        id: `n${column}_${row}`,
        type: "add",
        position: { x: column * 240, y: row * 140 },
      });
    }
  }
  nodes.push({ id: "out", type: "output", position: { x: 30 * 240, y: 300 } });
  return graphOf({ graphVersion: 1, nodes, edges: [] });
}

it("frames the graph again when the container changes size", async () => {
  mountEditor(graphOf(SPEC_EXAMPLE_GRAPH));
  const before = await settledView();

  host().style.width = "560px";
  await waitFor(() => expect(view()).not.toEqual(before));
  const after = await settledView();

  expect(after.zoom).toBeLessThan(before.zoom);
  expect(visible(document.querySelector('.react-flow__node[data-id="out"]') as Element)).toBe(true);
});

it("keeps the view the user chose when the container changes size", async () => {
  mountEditor(graphOf(SPEC_EXAMPLE_GRAPH));
  await settledView();
  const pane = document.querySelector<HTMLElement>(".react-flow__pane") as HTMLElement;
  const box = pane.getBoundingClientRect();
  pane.dispatchEvent(
    new WheelEvent("wheel", {
      deltaY: -200,
      ctrlKey: true,
      clientX: box.left + box.width / 2,
      clientY: box.top + box.height / 2,
      bubbles: true,
      cancelable: true,
    }),
  );
  const zoomed = await settledView();

  host().style.width = "560px";
  await frame();
  await frame();
  await frame();

  expect(view()).toEqual(zoomed);
});

it("opens a large graph at a readable zoom with the output in view", async () => {
  mountEditor(bigGraph());
  const settled = await settledView();

  expect(Math.abs(settled.zoom - 0.5)).toBeLessThan(0.01);
  expect(visible(document.querySelector('.react-flow__node[data-id="out"]') as Element)).toBe(true);
});

function wideGraph() {
  const nodes = [];
  for (let column = 0; column < 12; column++) {
    nodes.push({ id: `n${column}`, type: "add", position: { x: column * 240, y: 0 } });
  }
  nodes.push({ id: "out", type: "output", position: { x: 12 * 240, y: 0 } });
  return graphOf({ graphVersion: 1, nodes, edges: [] });
}

it("opens a wide graph whole instead of cropping it, down to the minimum zoom", async () => {
  mountEditor(wideGraph());
  const settled = await settledView();

  expect(settled.zoom).toBeLessThan(0.5);
  expect(settled.zoom).toBeGreaterThanOrEqual(0.25);
  const nodes = [...document.querySelectorAll(".react-flow__node")];
  expect(nodes).toHaveLength(13);
  expect(nodes.every(visible)).toBe(true);
});

it("does not move the view when a node is added before the user touched it", async () => {
  mountEditor(graphOf(SPEC_EXAMPLE_GRAPH));
  const before = await settledView();

  document.querySelector<HTMLElement>('[data-part="node-editor"] button')?.click();
  const search = await screen.findByRole("combobox", { name: "Search nodes" });
  await userEvent.type(search, "sin");
  await userEvent.keyboard("{Enter}");
  await waitFor(() => expect(document.querySelectorAll(".react-flow__node")).toHaveLength(9));
  await frame();
  await frame();

  expect(view()).toEqual(before);
});

function stageHeight(): number {
  return stage().getBoundingClientRect().height;
}

it("keeps the stage size and the view when a mouse click on a node opens its properties", async () => {
  mountEditor(graphOf(SPEC_EXAMPLE_GRAPH));
  const before = await settledView();
  const heightBefore = stageHeight();

  await userEvent.click(document.querySelector('.react-flow__node[data-id="level"]') as Element);
  await waitFor(() =>
    expect(document.querySelector('[data-part="properties-title"]')).not.toBeNull(),
  );
  await frame();
  await frame();
  await frame();

  expect(stageHeight()).toBe(heightBefore);
  expect(view()).toEqual(before);
});

it("keeps the view when a node is added from the palette with the mouse", async () => {
  mountEditor(graphOf(SPEC_EXAMPLE_GRAPH));
  const before = await settledView();

  await userEvent.click(await screen.findByRole("button", { name: "Add node" }));
  await userEvent.type(await screen.findByRole("combobox", { name: "Search nodes" }), "sin");
  await userEvent.click(await screen.findByRole("option", { name: /sin/i }));
  await waitFor(() => expect(document.querySelectorAll(".react-flow__node")).toHaveLength(9));
  await frame();
  await frame();
  await frame();

  expect(view()).toEqual(before);
});
