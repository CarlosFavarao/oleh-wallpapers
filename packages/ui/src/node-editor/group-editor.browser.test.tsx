import { screen, waitFor, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { FISH_SCENE_GRAPH } from "./sample-graphs";
import { graphOf, mountEditor } from "./test-support";

const FISH = graphOf(FISH_SCENE_GRAPH);

async function selectNodes(names: string[]) {
  const [first, ...rest] = names;
  if (!first) return;
  await userEvent.click(await screen.findByRole("group", { name: first }));
  for (const name of rest) {
    const node = await screen.findByRole("group", { name });
    await userEvent.keyboard("{Control>}");
    await userEvent.click(node);
    await userEvent.keyboard("{/Control}");
  }
}

const THREE = [
  "Pingpong node, 1 input connected",
  "Wave node, 0 inputs connected",
  "Sprite layer node, 3 inputs connected",
];

it("groups the selection in one edit and undoes it in one step", async () => {
  const { onChange, lastGraph } = mountEditor(FISH);
  await selectNodes(THREE);
  const groupButton = await screen.findByRole("button", { name: "Group selection" });
  await waitFor(() => expect(groupButton).toHaveProperty("disabled", false));
  await userEvent.click(groupButton);

  await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
  const grouped = lastGraph();
  expect(grouped.groups).toHaveLength(1);
  expect(grouped.nodes.map((node) => node.id)).toContain("group");
  expect(grouped.nodes.map((node) => node.id)).not.toContain("swim");
  expect(await screen.findByRole("group", { name: "Group node, 1 input connected" })).toBeTruthy();
  expect(document.activeElement?.getAttribute("data-id")).toBe("group");

  await userEvent.click(await screen.findByRole("button", { name: "Undo" }));
  await waitFor(() => expect(onChange).toHaveBeenCalledTimes(2));
  expect(lastGraph()).toEqual(FISH);
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Undo" })).toHaveProperty("disabled", true),
  );
});

it("groups with Ctrl+G and undoes with Ctrl+Z from the keyboard", async () => {
  const { lastGraph } = mountEditor(FISH);
  await selectNodes(THREE);
  await userEvent.keyboard("{Control>}g{/Control}");
  await waitFor(() => expect(lastGraph().groups).toHaveLength(1));
  await userEvent.keyboard("{Control>}z{/Control}");
  await waitFor(() => expect(lastGraph()).toEqual(FISH));
});

it("keeps Group selection disabled until two nodes are selected", async () => {
  mountEditor(FISH);
  const groupButton = await screen.findByRole("button", { name: "Group selection" });
  expect(groupButton).toHaveProperty("disabled", true);
  await userEvent.click(await screen.findByRole("group", { name: THREE[0] ?? "" }));
  expect(groupButton).toHaveProperty("disabled", true);
});

it("says why a selection cannot become a group", async () => {
  const { onChange } = mountEditor(FISH);
  await selectNodes(["Pingpong node, 1 input connected", "Scene node, 3 inputs connected"]);
  await userEvent.click(await screen.findByRole("button", { name: "Group selection" }));
  expect(await screen.findByText(/Scene cannot go into a group/)).toBeTruthy();
  expect(onChange).not.toHaveBeenCalled();
});

it("adds another use of a group from the palette", async () => {
  const { lastGraph } = mountEditor(FISH);
  await selectNodes(THREE);
  await userEvent.click(await screen.findByRole("button", { name: "Group selection" }));
  await screen.findByRole("group", { name: "Group node, 1 input connected" });
  await userEvent.click(screen.getByRole("button", { name: "Add node" }));
  await userEvent.type(await screen.findByRole("combobox", { name: "Search nodes" }), "group");
  const option = await screen.findByRole("option", { name: "Group (group)" });
  expect(within(option.closest("fieldset") as HTMLElement).getByText("Groups")).toBeTruthy();
  await userEvent.keyboard("{Enter}");
  await waitFor(() => expect(lastGraph().nodes.at(-1)?.id).toBe("group-2"));
  expect(lastGraph().nodes.at(-1)?.values).toEqual({ group: "group" });
  expect(await screen.findByRole("group", { name: "Group node, 0 inputs connected" })).toBeTruthy();
});

it("types the output of a group node by its definition", async () => {
  const { lastGraph } = mountEditor(FISH);
  await selectNodes(THREE);
  await userEvent.click(await screen.findByRole("button", { name: "Group selection" }));
  await waitFor(() => expect(lastGraph().groups).toHaveLength(1));
  const groupNode = () => document.querySelector('.react-flow__node[data-id="group"]');
  await waitFor(() => expect(groupNode()).not.toBeNull());
  const outputs = [...(groupNode()?.querySelectorAll(".react-flow__handle-right") ?? [])];
  expect(outputs.map((handle) => handle.getAttribute("data-type")).sort()).toEqual([
    "layer",
    "number",
  ]);
});
