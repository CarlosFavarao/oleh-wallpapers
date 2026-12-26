import { type Graph, validateGraph } from "@oleh-wallpapers/engine";
import { screen, waitFor, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { graphOf, manifestOf, mountEditor, spriteOf } from "./test-support";

const EMPTY_SCENE = graphOf({
  graphVersion: 2,
  nodes: [{ id: "scene", type: "scene", position: { x: 700, y: 0 } }],
  edges: [],
});

const WIRED_SCENE = graphOf({
  graphVersion: 2,
  nodes: [
    { id: "cell", type: "cell", position: { x: 0, y: 0 } },
    { id: "fill", type: "fill", position: { x: 260, y: 0 } },
    { id: "stack", type: "stack", position: { x: 460, y: 0 } },
    { id: "scene", type: "scene", position: { x: 700, y: 0 } },
  ],
  edges: [{ from: { node: "fill", port: "layer" }, to: { node: "stack", port: "a" } }],
});

async function addNode(search: string) {
  await userEvent.click(await screen.findByRole("button", { name: "Add node" }));
  await userEvent.type(await screen.findByRole("combobox", { name: "Search nodes" }), search);
  await userEvent.keyboard("{Enter}");
}

async function select(name: string) {
  await userEvent.click(await screen.findByRole("group", { name }));
  return screen.findByRole("region", { name: "Node properties" });
}

function port(node: HTMLElement, kind: "source" | "target", id: string): HTMLElement {
  const handle = node.querySelector<HTMLElement>(
    `[data-handleid="${id}"].react-flow__handle-${kind === "source" ? "right" : "left"}`,
  );
  if (!handle) throw new Error(`no ${kind} port ${id}`);
  return handle;
}

function connectFrom(properties: HTMLElement, input: string, source: string) {
  return userEvent.selectOptions(
    within(properties).getByRole("combobox", { name: `Connect ${input} from…` }),
    source,
  );
}

it("builds a scene from the palette without validator errors", { timeout: 30_000 }, async () => {
  const manifest = manifestOf();
  const { lastGraph } = mountEditor(EMPTY_SCENE, { manifest, sprites: [spriteOf("fish")] });
  const properties = () => screen.findByRole("region", { name: "Node properties" });
  await addNode("Pingpong");
  await addNode("Sprite layer");
  const swim = await properties();
  await userEvent.selectOptions(within(swim).getByRole("combobox", { name: "Sprite" }), "fish");
  await connectFrom(swim, "X", "pingpong · Value");
  await connectFrom(swim, "Flip", "pingpong · Back");
  await addNode("Particles");
  await addNode("Fill");
  await waitFor(() => expect(lastGraph().nodes).toHaveLength(5));
  await userEvent.click(screen.getByRole("button", { name: "Fit View" }));

  const scene = await select("Scene node, 0 inputs connected");
  await connectFrom(scene, "Layer 1", "fill · Layer");
  await connectFrom(scene, "Layer 2", "spriteLayer · Layer");
  await connectFrom(scene, "Layer 3", "particles · Layer");

  await waitFor(() => expect(lastGraph().edges).toHaveLength(5));
  const graph: Graph = lastGraph();
  expect(graph.graphVersion).toBe(2);
  expect(validateGraph(graph, manifest, ["fish"])).toEqual([]);
});

it("hides the nodes of another graph version in the palette", async () => {
  mountEditor(EMPTY_SCENE);
  await userEvent.click(await screen.findByRole("button", { name: "Add node" }));
  const list = await screen.findByRole("listbox", { name: "Nodes" });
  const headings = [...list.querySelectorAll("legend")].map((legend) => legend.textContent);
  expect(headings).toEqual(["Sources", "Math", "Color", "Character", "Layers", "Motion"]);
  expect(screen.queryByRole("option", { name: "Output" })).toBeNull();
  expect(screen.queryByRole("option", { name: "Scene" })).toBeNull();
  expect(screen.queryByRole("option", { name: "Group input" })).toBeNull();
});

it("draws layer ports with their own shape and links them only to layer ports", async () => {
  const { onChange, lastGraph } = mountEditor(WIRED_SCENE);
  const cell = await screen.findByRole("group", { name: "Cell node, 0 inputs connected" });
  const stack = await screen.findByRole("group", { name: "Stack node, 1 input connected" });
  const scene = await screen.findByRole("group", { name: "Scene node, 0 inputs connected" });
  expect(port(scene, "target", "layer1").getAttribute("data-type")).toBe("layer");
  expect(port(cell, "source", "x").getAttribute("data-type")).toBe("number");

  await userEvent.dragAndDrop(port(cell, "source", "x"), port(scene, "target", "layer1"));
  expect(onChange).not.toHaveBeenCalled();

  await userEvent.dragAndDrop(port(stack, "source", "layer"), port(scene, "target", "layer1"));
  await waitFor(() => expect(lastGraph().edges).toHaveLength(2));
});

it("offers only layers when linking a layer input", async () => {
  mountEditor(WIRED_SCENE);
  const properties = await select("Scene node, 0 inputs connected");
  const choices = within(properties).getByRole("combobox", { name: "Connect Layer 1 from…" });
  const labels = [...choices.querySelectorAll("option")].map((option) => option.textContent);
  expect(labels).toEqual(["Not connected", "fill · Layer", "stack · Layer"]);
  expect(within(properties).queryByRole("textbox", { name: "Layer 1 value" })).toBeNull();
});

it("edits integer, choice and long text values of a particles node", async () => {
  const { lastGraph } = mountEditor(
    graphOf({
      graphVersion: 2,
      nodes: [
        { id: "snow", type: "particles", position: { x: 0, y: 0 } },
        { id: "scene", type: "scene", position: { x: 400, y: 0 } },
      ],
      edges: [],
    }),
  );
  const properties = await select("Particles node, 0 inputs connected");
  const count = within(properties).getByRole("spinbutton", { name: "Count" });
  expect(count.getAttribute("step")).toBe("1");
  expect(count.getAttribute("min")).toBe("1");
  expect(count.getAttribute("max")).toBe("2000");
  await userEvent.clear(count);
  await userEvent.type(count, "9.5");
  await waitFor(() => expect(lastGraph().nodes[0]?.values?.count).toBe(95));
  expect((count as HTMLInputElement).value).toBe("95");
  await userEvent.fill(count, "90");
  await waitFor(() => expect(lastGraph().nodes[0]?.values?.count).toBe(90));

  await userEvent.selectOptions(within(properties).getByRole("combobox", { name: "Kind" }), "rise");
  await waitFor(() => expect(lastGraph().nodes[0]?.values?.kind).toBe("rise"));

  await userEvent.fill(within(properties).getByRole("textbox", { name: "Chars" }), "*+.");
  await waitFor(() => expect(lastGraph().nodes[0]?.values?.chars).toBe("*+."));
});

it("picks a sprite of the package and says when there are none", async () => {
  const graph = graphOf({
    graphVersion: 2,
    nodes: [
      { id: "body", type: "spriteLayer", position: { x: 0, y: 0 } },
      { id: "scene", type: "scene", position: { x: 400, y: 0 } },
    ],
    edges: [],
  });
  const first = mountEditor(graph, { sprites: [spriteOf("fish"), spriteOf("crab")] });
  const properties = await select("Sprite layer node, 0 inputs connected");
  const choice = within(properties).getByRole("combobox", { name: "Sprite" });
  const names = [...choice.querySelectorAll("option")].map((option) => option.textContent);
  expect(names).toEqual(["Choose a sprite", "fish", "crab"]);
  await userEvent.selectOptions(choice, "crab");
  await waitFor(() => expect(first.lastGraph().nodes[0]?.values?.sprite).toBe("crab"));
  expect(await within(properties).findByRole("img", { name: "Preview of crab" })).toBeTruthy();
});

it("tells the user to import sprites when the package has none", async () => {
  mountEditor(
    graphOf({
      graphVersion: 2,
      nodes: [
        { id: "body", type: "spriteLayer", position: { x: 0, y: 0 } },
        { id: "scene", type: "scene", position: { x: 400, y: 0 } },
      ],
      edges: [],
    }),
  );
  const properties = await select("Sprite layer node, 0 inputs connected");
  expect(
    within(properties).getByText("No sprites yet. Import one in the Sprites tab."),
  ).toBeTruthy();
});

it("does not delete the scene node", async () => {
  const { onChange } = mountEditor(EMPTY_SCENE);
  const properties = await select("Scene node, 0 inputs connected");
  expect(within(properties).queryByRole("button", { name: "Delete node" })).toBeNull();
  await userEvent.keyboard("{Delete}");
  expect(onChange).not.toHaveBeenCalled();
});

it("keeps layer inputs out of the node summary", async () => {
  mountEditor(EMPTY_SCENE);
  const scene = await screen.findByRole("group", { name: "Scene node, 0 inputs connected" });
  expect(scene.querySelector('[data-part="node-values"]')).toBeNull();
});
