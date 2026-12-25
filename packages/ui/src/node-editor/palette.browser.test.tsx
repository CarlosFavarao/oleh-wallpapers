import nodesTemplateJson from "@oleh-wallpapers/wallpapers/templates/nodes/graph.json";
import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { graphOf, mountEditor } from "./test-support";

const SMALL = graphOf({
  graphVersion: 1,
  nodes: [
    { id: "sin", type: "sin", position: { x: 0, y: 0 } },
    { id: "out", type: "output", position: { x: 300, y: 0 } },
  ],
  edges: [],
});

it("opens from the Add node button and adds the chosen node with a valid unique id", async () => {
  const { lastGraph } = mountEditor(SMALL);
  await userEvent.click(await screen.findByRole("button", { name: "Add node" }));
  const search = await screen.findByRole("combobox", { name: "Search nodes" });
  await userEvent.type(search, "sin");
  await userEvent.keyboard("{Enter}");
  await waitFor(() => expect(lastGraph().nodes).toHaveLength(3));
  const added = lastGraph().nodes.at(-1);
  expect(added?.type).toBe("sin");
  expect(added?.id).toBe("sin-2");
  expect(added?.id).toMatch(/^[A-Za-z0-9_-]{1,32}$/);
  expect(screen.queryByRole("dialog", { name: "Add node" })).toBeNull();
  await waitFor(() => expect(document.activeElement?.getAttribute("data-id")).toBe("sin-2"));
});

it("opens with Shift+A from a focused node and groups the nodes by category", async () => {
  mountEditor(SMALL);
  const node = await screen.findByRole("group", { name: "Sin node, 0 inputs connected" });
  node.focus();
  await userEvent.keyboard("{Shift>}a{/Shift}");
  const list = await screen.findByRole("listbox", { name: "Nodes" });
  const groups = [...list.querySelectorAll("legend")].map((legend) => legend.textContent);
  expect(groups).toEqual(["Sources", "Math", "Color", "Character"]);
  expect(screen.queryByRole("option", { name: "Output" })).toBeNull();
});

it("moves with the arrow keys, adds with Enter and closes with Escape", async () => {
  const { lastGraph } = mountEditor(SMALL);
  await userEvent.click(await screen.findByRole("button", { name: "Add node" }));
  const search = await screen.findByRole("combobox", { name: "Search nodes" });
  const first = search.getAttribute("aria-activedescendant");
  await userEvent.keyboard("{ArrowDown}");
  expect(search.getAttribute("aria-activedescendant")).not.toBe(first);
  await userEvent.keyboard("{ArrowUp}");
  expect(search.getAttribute("aria-activedescendant")).toBe(first);
  await userEvent.keyboard("{Enter}");
  await waitFor(() => expect(lastGraph().nodes.at(-1)?.type).toBe("cell"));

  await userEvent.click(screen.getByRole("button", { name: "Add node" }));
  await screen.findByRole("combobox", { name: "Search nodes" });
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Add node" })).toBeNull());
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Add node" }));
});

it("says so when nothing matches", async () => {
  mountEditor(SMALL);
  await userEvent.click(await screen.findByRole("button", { name: "Add node" }));
  await userEvent.type(await screen.findByRole("combobox", { name: "Search nodes" }), "zzzz");
  expect(await screen.findByText(/No node matches/)).toBeTruthy();
});

it("keeps the active option in view while moving with the arrow keys", async () => {
  mountEditor(SMALL);
  await userEvent.click(await screen.findByRole("button", { name: "Add node" }));
  const search = await screen.findByRole("combobox", { name: "Search nodes" });
  const list = screen.getByRole("listbox", { name: "Nodes" });
  expect(list.scrollHeight).toBeGreaterThan(list.clientHeight);
  for (let step = 0; step < 25; step++) await userEvent.keyboard("{ArrowDown}");
  const active = document.getElementById(search.getAttribute("aria-activedescendant") ?? "");
  if (!active) throw new Error("no active option");
  const box = active.getBoundingClientRect();
  const view = list.getBoundingClientRect();
  expect(box.top).toBeGreaterThanOrEqual(view.top);
  expect(box.bottom).toBeLessThanOrEqual(view.bottom);
});

it("still opens with Shift+A after clicking the empty canvas", async () => {
  mountEditor(SMALL);
  await screen.findByRole("group", { name: "Sin node, 0 inputs connected" });
  const pane = document.querySelector<HTMLElement>(".react-flow__pane");
  if (!pane) throw new Error("no pane");
  await userEvent.click(pane, { position: { x: 20, y: 200 } });
  await userEvent.keyboard("{Shift>}a{/Shift}");
  expect(await screen.findByRole("dialog", { name: "Add node" })).toBeTruthy();
});

it("reaches Add node before any node when tabbing", async () => {
  mountEditor(SMALL);
  const button = await screen.findByRole("button", { name: "Add node" });
  const node = await screen.findByRole("group", { name: "Sin node, 0 inputs connected" });
  expect(button.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it("places a new node clear of the ones already there, even when stacked at the center", async () => {
  const { lastGraph } = mountEditor(SMALL);
  for (let n = 0; n < 3; n++) {
    await userEvent.click(await screen.findByRole("button", { name: "Add node" }));
    await userEvent.type(await screen.findByRole("combobox", { name: "Search nodes" }), "mix");
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(lastGraph().nodes).toHaveLength(3 + n));
  }
  const boxes = lastGraph()
    .nodes.filter((node) => node.type === "mix")
    .map((node) => {
      const element = document.querySelector<HTMLElement>(
        `.react-flow__node[data-id="${node.id}"]`,
      );
      return { ...node.position, height: element?.offsetHeight ?? 0 };
    });
  expect(boxes).toHaveLength(3);
  const sorted = [...boxes].sort((a, b) => a.y - b.y);
  for (let i = 1; i < sorted.length; i++) {
    const [above, below] = [sorted[i - 1], sorted[i]];
    if (above && below && Math.abs(above.x - below.x) < 184) {
      expect(below.y).toBeGreaterThanOrEqual(above.y + above.height);
    }
  }
});

it("opens the palette with Shift+A after deleting a node with the keyboard", async () => {
  mountEditor(SMALL);
  const node = await screen.findByRole("group", { name: "Sin node, 0 inputs connected" });
  node.focus();
  await userEvent.keyboard("{Enter}{Delete}");
  await waitFor(() =>
    expect(document.querySelector('.react-flow__node[data-id="sin"]')).toBeNull(),
  );
  await userEvent.keyboard("{Shift>}a{/Shift}");
  expect(await screen.findByRole("dialog", { name: "Add node" })).toBeTruthy();
});

it("closes the palette when a node is clicked", async () => {
  mountEditor(SMALL);
  await userEvent.click(await screen.findByRole("button", { name: "Add node" }));
  await screen.findByRole("dialog", { name: "Add node" });
  screen.getByRole("group", { name: "Sin node, 0 inputs connected" }).click();
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Add node" })).toBeNull());
});

it("brings the group title into view when moving up to the first item of a group", async () => {
  mountEditor(SMALL);
  await userEvent.click(await screen.findByRole("button", { name: "Add node" }));
  await screen.findByRole("combobox", { name: "Search nodes" });
  const list = screen.getByRole("listbox", { name: "Nodes" });
  for (let step = 0; step < 25; step++) await userEvent.keyboard("{ArrowDown}");
  for (let step = 0; step < 25; step++) await userEvent.keyboard("{ArrowUp}");
  const legend = list.querySelector("legend");
  expect(list.scrollTop).toBe(0);
  expect(legend?.getBoundingClientRect().top).toBeGreaterThanOrEqual(
    list.getBoundingClientRect().top,
  );
});

it("does not scroll the list when the mouse changes the active option", async () => {
  mountEditor(SMALL);
  await userEvent.click(await screen.findByRole("button", { name: "Add node" }));
  await screen.findByRole("combobox", { name: "Search nodes" });
  const list = screen.getByRole("listbox", { name: "Nodes" });
  list.scrollTop = 78;
  const top = list.getBoundingClientRect().top;
  const clipped = [...list.querySelectorAll<HTMLElement>('[role="option"]')].find((option) => {
    const box = option.getBoundingClientRect();
    return box.top < top && box.bottom > top;
  });
  if (!clipped) throw new Error("no partly hidden option");
  clipped.dispatchEvent(new MouseEvent("mousemove", { bubbles: true }));
  await new Promise((resolve) => setTimeout(resolve, 100));
  expect(list.scrollTop).toBe(78);
  expect(clipped.getAttribute("aria-selected")).toBe("true");
});

function nodesTemplate() {
  return graphOf(nodesTemplateJson);
}

function viewTransform(): string {
  return document.querySelector<HTMLElement>(".react-flow__viewport")?.style.transform ?? "";
}

async function settledTransform(): Promise<string> {
  let last = "";
  let stable = 0;
  await waitFor(
    () => {
      const current = viewTransform();
      stable = current !== "" && current === last ? stable + 1 : 0;
      last = current;
      expect(stable).toBeGreaterThan(4);
    },
    { interval: 50 },
  );
  return last;
}

function insideStage(id: string): boolean {
  const stage = document.querySelector('[data-part="node-editor"] > [tabindex="-1"]');
  const node = document.querySelector(`.react-flow__node[data-id="${id}"]`);
  if (!stage || !node) return false;
  const area = stage.getBoundingClientRect();
  const box = node.getBoundingClientRect();
  return (
    box.left >= area.left &&
    box.right <= area.right &&
    box.top >= area.top &&
    box.bottom <= area.bottom
  );
}

describe.each([
  { width: 704, height: 640 },
  { width: 960, height: 1000 },
])("adding to the node model in a $width x $height editor", (size) => {
  it("lands whole inside the stage without moving the view when picked with Enter", async () => {
    const { lastGraph } = mountEditor(nodesTemplate(), { size });
    const before = await settledTransform();
    await userEvent.click(await screen.findByRole("button", { name: "Add node" }));
    await userEvent.type(await screen.findByRole("combobox", { name: "Search nodes" }), "mix");
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(lastGraph().nodes.at(-1)?.type).toBe("mix"));
    const id = lastGraph().nodes.at(-1)?.id ?? "";
    await waitFor(() => expect(insideStage(id)).toBe(true));
    await frame();
    expect(viewTransform()).toBe(before);
  });

  it("lands whole inside the stage without moving the view when clicked", async () => {
    const { lastGraph } = mountEditor(nodesTemplate(), { size });
    const before = await settledTransform();
    await userEvent.click(await screen.findByRole("button", { name: "Add node" }));
    await userEvent.type(await screen.findByRole("combobox", { name: "Search nodes" }), "mix");
    const [first] = await screen.findAllByRole("option", { name: /^Mix\b/ });
    if (!first) throw new Error("no option");
    await userEvent.click(first);
    await waitFor(() => expect(lastGraph().nodes.at(-1)?.type).toBe("mix"));
    const id = lastGraph().nodes.at(-1)?.id ?? "";
    await waitFor(() => expect(insideStage(id)).toBe(true));
    await frame();
    expect(viewTransform()).toBe(before);
  });
});

const frame = () =>
  new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
