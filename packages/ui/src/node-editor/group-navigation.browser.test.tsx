import { compileGraph, type GraphError, type NodeId, validateGraph } from "@oleh-wallpapers/engine";
import { screen, waitFor, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { createGroup } from "./group-ops";
import { FISH_SCENE_GRAPH } from "./sample-graphs";
import { graphOf, manifestOf, mountEditor } from "./test-support";

const manifest = manifestOf();
const FLAT = graphOf(FISH_SCENE_GRAPH);
const GROUPED = (() => {
  const result = createGroup(FLAT, new Set(["swim", "bob", "body"]), manifest);
  if (!result.ok) throw new Error(result.reason);
  return result.graph;
})();

const GROUP_NODE = "Group group, 1 input connected, press Enter to open";
const WAVE = "Wave node, 0 inputs connected";

function focusedId(): string | null {
  return document.activeElement?.getAttribute("data-id") ?? null;
}

async function enter() {
  await userEvent.dblClick(await screen.findByRole("group", { name: GROUP_NODE }));
  await screen.findByRole("navigation", { name: "Group path" });
}

it("enters a group with a double click and shows its nodes and a trail", async () => {
  mountEditor(GROUPED);
  expect(screen.queryByRole("navigation", { name: "Group path" })).toBeNull();
  await enter();
  expect(
    await screen.findByRole("group", { name: "Group input node, 0 inputs connected" }),
  ).toBeTruthy();
  expect(await screen.findByRole("group", { name: WAVE })).toBeTruthy();
  expect(screen.queryByRole("group", { name: GROUP_NODE })).toBeNull();
  const trail = screen.getByRole("navigation", { name: "Group path" });
  expect(within(trail).getByRole("button", { name: "Graph" })).toBeTruthy();
  expect(trail.querySelector('[aria-current="location"]')?.textContent).toBe("Group");
  await waitFor(() => expect(focusedId()).toBe("groupInput"));
});

it("leaves with Escape and puts the focus back on the group node", async () => {
  mountEditor(GROUPED);
  await enter();
  await screen.findByRole("group", { name: WAVE });
  await userEvent.keyboard("{Escape}");
  await screen.findByRole("group", { name: GROUP_NODE });
  expect(screen.queryByRole("navigation", { name: "Group path" })).toBeNull();
  await waitFor(() => expect(focusedId()).toBe("group"));
});

it("leaves through the trail", async () => {
  mountEditor(GROUPED);
  await enter();
  await userEvent.click(
    within(screen.getByRole("navigation", { name: "Group path" })).getByRole("button", {
      name: "Graph",
    }),
  );
  await screen.findByRole("group", { name: GROUP_NODE });
  await waitFor(() => expect(focusedId()).toBe("group"));
});

it("enters with Enter on the focused group node and with Open group", async () => {
  mountEditor(GROUPED);
  const node = await screen.findByRole("group", { name: GROUP_NODE });
  node.focus();
  await userEvent.keyboard("{Enter}");
  await screen.findByRole("navigation", { name: "Group path" });
  await userEvent.keyboard("{Escape}");
  await userEvent.click(await screen.findByRole("group", { name: GROUP_NODE }));
  await userEvent.click(await screen.findByRole("button", { name: "Open group" }));
  expect(await screen.findByRole("navigation", { name: "Group path" })).toBeTruthy();
});

it("announces entering and leaving", async () => {
  mountEditor(GROUPED);
  await enter();
  await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Entered group Group"));
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Left Group"));
});

it("edits the group definition from inside and leaves the top level untouched", async () => {
  const { lastGraph } = mountEditor(GROUPED);
  await enter();
  await userEvent.click(await screen.findByRole("group", { name: WAVE }));
  const properties = await screen.findByRole("region", { name: "Node properties" });
  await userEvent.fill(within(properties).getByRole("spinbutton", { name: "Center value" }), "3");
  await waitFor(() => {
    const wave = lastGraph().groups?.[0]?.nodes.find((node) => node.id === "bob");
    expect(wave?.values?.center).toBe(3);
  });
  expect(lastGraph().nodes).toEqual(GROUPED.nodes);
  expect(lastGraph().edges).toEqual(GROUPED.edges);
  expect(validateGraph(lastGraph(), manifest)).toEqual([]);
  expect(compileGraph(lastGraph(), manifest).ok).toBe(true);
});

it("adds a node inside the group and does not offer the group itself", async () => {
  const { lastGraph } = mountEditor(GROUPED);
  await enter();
  await userEvent.click(await screen.findByRole("button", { name: "Add node" }));
  const search = await screen.findByRole("combobox", { name: "Search nodes" });
  await userEvent.type(search, "group");
  expect(screen.queryByRole("option", { name: "Group (group)" })).toBeNull();
  await userEvent.clear(search);
  await userEvent.type(search, "number");
  await userEvent.keyboard("{Enter}");
  await waitFor(() => expect(lastGraph().groups?.[0]?.nodes).toHaveLength(6));
  expect(lastGraph().nodes).toEqual(GROUPED.nodes);
});

it("marks the group node with a count and the node and port inside with the error", async () => {
  const errors: GraphError[] = [
    {
      node: "body" as NodeId,
      port: "x",
      path: "groups.0.nodes.3",
      message: "depends on the cell, but this input takes one value per frame",
      groups: [GROUPED.groups?.[0]?.id ?? ("" as never)],
      instances: ["group" as NodeId],
    },
  ];
  mountEditor(GROUPED, { errors });
  const outer = await screen.findByRole("group", {
    name: "Group group, 1 input connected, has errors, press Enter to open",
  });
  expect(outer.querySelector('[data-part="node"]')?.getAttribute("title")).toBe(
    "1 error inside this group",
  );
  await userEvent.dblClick(outer);
  const body = await screen.findByRole("group", {
    name: "Sprite layer node, 3 inputs connected, has errors",
  });
  const row = [...body.querySelectorAll('[data-part="port-row"]')].find(
    (item) => item.getAttribute("data-invalid") === "true",
  );
  expect(row?.querySelector('[data-part="port-label"]')?.textContent).toBe("X");
});

it("marks per-cell ports inside a group too", async () => {
  const flat = graphOf({
    graphVersion: 2,
    nodes: [
      { id: "cell", type: "cell", position: { x: 0, y: 0 } },
      { id: "drift", type: "wander", position: { x: 260, y: 0 } },
      { id: "dot", type: "spriteLayer", position: { x: 520, y: 0 }, values: { art: "o" } },
      { id: "scene", type: "scene", position: { x: 780, y: 0 } },
    ],
    edges: [
      { from: { node: "cell", port: "u" }, to: { node: "drift", port: "x" } },
      { from: { node: "drift", port: "y" }, to: { node: "dot", port: "y" } },
      { from: { node: "dot", port: "layer" }, to: { node: "scene", port: "layer1" } },
    ],
  });
  const result = createGroup(flat, new Set(["cell", "drift", "dot"]), manifest);
  if (!result.ok) throw new Error(result.reason);
  mountEditor(result.graph);
  await userEvent.dblClick(
    await screen.findByRole("group", {
      name: "Group group, 0 inputs connected, press Enter to open",
    }),
  );
  const drift = await screen.findByRole("group", { name: "Wander node, 1 input connected" });
  const tagged = [...drift.querySelectorAll('[data-part="port-row"]')]
    .filter((row) => row.querySelector('[data-part="rate-tag"]'))
    .map((row) => row.querySelector('[data-part="port-label"]')?.textContent);
  expect(tagged).toEqual(["X", "X"]);
});

it("types the boundary ports of a group by its definition", async () => {
  mountEditor(GROUPED);
  await enter();
  const groupInput = await screen.findByRole("group", {
    name: "Group input node, 0 inputs connected",
  });
  const groupOutput = await screen.findByRole("group", { name: /^Group output node, / });
  const types = (node: HTMLElement, side: "left" | "right") =>
    [...node.querySelectorAll(`.react-flow__handle-${side}`)].map((handle) =>
      handle.getAttribute("data-type"),
    );
  expect(types(groupInput, "right")).toEqual(["number"]);
  expect(types(groupOutput, "left").sort()).toEqual(["layer", "number"]);
});
