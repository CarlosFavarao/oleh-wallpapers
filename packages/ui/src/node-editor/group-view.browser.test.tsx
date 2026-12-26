import { screen, waitFor, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { createGroup } from "./group-ops";
import { FISH_SCENE_GRAPH } from "./sample-graphs";
import { graphOf, manifestOf, mountEditor } from "./test-support";

const FLAT = graphOf(FISH_SCENE_GRAPH);
const GROUPED = (() => {
  const result = createGroup(FLAT, new Set(["swim", "bob", "body"]), manifestOf());
  if (!result.ok) throw new Error(result.reason);
  return result.graph;
})();

const GROUP_NODE = "Group group, 1 input connected, press Enter to open";

type View = { x: number; y: number; zoom: number };

function view(): View | null {
  const viewport = document.querySelector<HTMLElement>(".react-flow__viewport");
  const match = viewport?.style.transform.match(
    /translate\((-?[\d.]+)px, (-?[\d.]+)px\) scale\(([\d.]+)\)/,
  );
  if (!match) return null;
  return { x: Number(match[1]), y: Number(match[2]), zoom: Number(match[3]) };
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

function zoomIn() {
  const pane = document.querySelector<HTMLElement>(".react-flow__pane") as HTMLElement;
  const box = pane.getBoundingClientRect();
  pane.dispatchEvent(
    new WheelEvent("wheel", {
      deltaY: -300,
      ctrlKey: true,
      clientX: box.left + box.width - 40,
      clientY: box.top + box.height - 40,
      bubbles: true,
      cancelable: true,
    }),
  );
}

function groupNodeVisible(): boolean {
  const node = document.querySelector('.react-flow__node[data-id="group"]');
  const stage = document.querySelector('[data-part="node-editor"] > [tabindex="-1"]');
  if (!node || !stage) return false;
  const box = node.getBoundingClientRect();
  const area = stage.getBoundingClientRect();
  return (
    box.left >= area.left &&
    box.right <= area.right &&
    box.top >= area.top &&
    box.bottom <= area.bottom
  );
}

async function moveAndEnter(): Promise<View> {
  await settledView();
  zoomIn();
  const moved = await settledView();
  await userEvent.dblClick(await screen.findByRole("group", { name: GROUP_NODE }));
  await screen.findByRole("navigation", { name: "Group path" });
  await settledView();
  return moved;
}

it("restores the view the person had when leaving a group with Escape", async () => {
  mountEditor(GROUPED);
  const before = await moveAndEnter();
  await userEvent.keyboard("{Escape}");
  await screen.findByRole("group", { name: GROUP_NODE });
  expect(await settledView()).toEqual(before);
  await waitFor(() => expect(document.activeElement?.getAttribute("data-id")).toBe("group"));
  expect(groupNodeVisible()).toBe(true);
});

it("restores the view the person had when leaving through the trail", async () => {
  mountEditor(GROUPED);
  const before = await moveAndEnter();
  await userEvent.click(
    within(screen.getByRole("navigation", { name: "Group path" })).getByRole("button", {
      name: "Graph",
    }),
  );
  await screen.findByRole("group", { name: GROUP_NODE });
  expect(await settledView()).toEqual(before);
  await waitFor(() => expect(document.activeElement?.getAttribute("data-id")).toBe("group"));
  expect(groupNodeVisible()).toBe(true);
});
