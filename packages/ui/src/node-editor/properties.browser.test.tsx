import type { Graph } from "@oleh-wallpapers/engine";
import { render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { defaultTheme, ThemeProvider } from "../theme";
import { NodeEditor } from "./node-editor";
import { SPRITE_GRAPH } from "./sample-graphs";
import { graphOf, manifestOf, mountEditor } from "./test-support";

const GRAPH = graphOf({
  graphVersion: 1,
  nodes: [
    { id: "cell", type: "cell", position: { x: 0, y: 0 } },
    { id: "time", type: "time", position: { x: 0, y: 220 } },
    { id: "sin", type: "sin", position: { x: 260, y: 0 } },
    { id: "out", type: "output", position: { x: 520, y: 0 } },
  ],
  edges: [{ from: { node: "cell", port: "u" }, to: { node: "sin", port: "x" } }],
});

async function select(name: string) {
  await userEvent.click(await screen.findByRole("group", { name }));
  return screen.findByRole("region", { name: "Node properties" });
}

function Swap({ first, second }: { first: Graph; second: Graph }) {
  const [graph, setGraph] = useState(first);
  return (
    <ThemeProvider theme={defaultTheme}>
      <button type="button" onClick={() => setGraph(second)}>
        Swap graph
      </button>
      <div style={{ width: 960, height: 640 }}>
        <NodeEditor graph={graph} manifest={manifestOf()} errors={[]} onChange={() => {}} />
      </div>
    </ThemeProvider>
  );
}

function stageHasFocus(): boolean {
  const stage = document.querySelector('[data-part="node-editor"] [tabindex="-1"]');
  return stage?.contains(document.activeElement) ?? false;
}

function inputRow(properties: HTMLElement, label: string): HTMLElement {
  const legend = [...properties.querySelectorAll("legend")].find((item) =>
    item.textContent?.startsWith(label),
  );
  const row = legend?.closest("fieldset");
  if (!row) throw new Error(`no input row ${label}`);
  return row;
}

it("shows a hint when no node is selected", async () => {
  mountEditor(GRAPH);
  expect(await screen.findByText("Select a node to edit its values and links.")).toBeTruthy();
});

it("links an input from the Connect from select and replaces the link", async () => {
  const { lastGraph } = mountEditor(GRAPH);
  const properties = await select("Sin node, 1 input connected");
  const connect = within(inputRow(properties, "X")).getByLabelText("Connect X from…");
  await userEvent.selectOptions(connect, "time.time");
  await waitFor(() => expect(lastGraph().edges).toHaveLength(1));
  expect(lastGraph().edges[0]?.from).toEqual({ node: "time", port: "time" });
  expect(lastGraph().edges[0]?.to).toEqual({ node: "sin", port: "x" });

  await userEvent.selectOptions(connect, "Not connected");
  await waitFor(() => expect(lastGraph().edges).toEqual([]));
});

it("lists only compatible outputs in Connect from", async () => {
  mountEditor(GRAPH);
  const properties = await select("Output node, 0 inputs connected");
  const char = within(inputRow(properties, "Char")).getByLabelText("Connect Char from…");
  expect([...char.querySelectorAll("option")].map((option) => option.textContent)).toEqual([
    "Not connected",
  ]);
  const fg = within(inputRow(properties, "Fg")).getByLabelText("Connect Fg from…");
  expect([...fg.querySelectorAll("option")].map((option) => option.textContent)).toEqual([
    "Not connected",
  ]);
});

it("edits a number value and clears it back to the default", async () => {
  const { lastGraph } = mountEditor(GRAPH);
  const properties = await select("Sin node, 1 input connected");
  await userEvent.selectOptions(
    within(inputRow(properties, "X")).getByLabelText("Connect X from…"),
    "Not connected",
  );
  const value = await within(properties).findByLabelText("X value");
  await userEvent.type(value, "2.5");
  await waitFor(() =>
    expect(lastGraph().nodes.find((node) => node.id === "sin")?.values).toEqual({ x: 2.5 }),
  );
  await userEvent.clear(value);
  await waitFor(() =>
    expect(lastGraph().nodes.find((node) => node.id === "sin")).not.toHaveProperty("values"),
  );
});

it("deletes the selected node from the properties and never the output", async () => {
  const { lastGraph } = mountEditor(GRAPH);
  const properties = await select("Sin node, 1 input connected");
  await userEvent.click(within(properties).getByRole("button", { name: "Delete node" }));
  await waitFor(() =>
    expect(lastGraph().nodes.map((node) => node.id)).toEqual(["cell", "time", "out"]),
  );
  expect(stageHasFocus()).toBe(true);
  const output = await select("Output node, 0 inputs connected");
  expect(within(output).getByRole("button", { name: "Delete node" }).hasAttribute("disabled")).toBe(
    true,
  );
});

it("lists the errors of the selected node", async () => {
  mountEditor(GRAPH, {
    errors: [
      { node: "sin" as never, port: "x", path: "edges.0", message: "needs a number" },
      { node: "cell" as never, port: null, path: "nodes.0", message: "other node" },
    ],
  });
  const properties = await select("Sin node, 1 input connected, has errors");
  const list = within(properties).getByRole("list", { name: "Errors" });
  expect(
    within(list)
      .getAllByRole("listitem")
      .map((item) => item.textContent),
  ).toEqual(["x: needs a number"]);
});

it("edits the art, the chosen parameter and the gradient stops", async () => {
  const manifest = manifestOf({
    speed: { type: "number", label: "Speed", min: 0, max: 1, default: 0.5 },
  });
  const { lastGraph } = mountEditor(graphOf(SPRITE_GRAPH), { manifest });
  const sprite = await select("Sprite node, 2 inputs connected");
  const art = within(sprite).getByLabelText("Art");
  expect((art as HTMLTextAreaElement).value).toContain("/__\\");
  await userEvent.clear(art);
  await userEvent.type(art, "ab");
  await waitFor(() =>
    expect(lastGraph().nodes.find((node) => node.id === "ship")?.values).toEqual({ art: "ab" }),
  );

  const gradient = await select("Gradient node, 1 input connected");
  await userEvent.click(within(gradient).getByRole("button", { name: "Add stop" }));
  await waitFor(() => {
    const stops = lastGraph().nodes.find((node) => node.id === "glow")?.values?.stops;
    expect(Array.isArray(stops) && stops.length).toBe(3);
  });
  await userEvent.click(within(gradient).getByRole("button", { name: "Remove stop 3" }));
  await waitFor(() => {
    const stops = lastGraph().nodes.find((node) => node.id === "glow")?.values?.stops;
    expect(Array.isArray(stops) && stops.length).toBe(2);
  });
});

it("picks a manifest parameter for a param node", async () => {
  const manifest = manifestOf({
    speed: { type: "number", label: "Speed", min: 0, max: 1, default: 0.5 },
  });
  const graph = graphOf({
    graphVersion: 1,
    nodes: [
      { id: "p", type: "param", position: { x: 0, y: 0 } },
      { id: "out", type: "output", position: { x: 300, y: 0 } },
    ],
    edges: [],
  });
  const { lastGraph } = mountEditor(graph, { manifest });
  const properties = await select("Param node, 0 inputs connected");
  await userEvent.selectOptions(within(properties).getByLabelText("Name"), "speed");
  await waitFor(() =>
    expect(lastGraph().nodes.find((node) => node.id === "p")?.values).toEqual({ name: "speed" }),
  );
});

it("sets and clears the output colors against the manifest default", async () => {
  const { lastGraph } = mountEditor(GRAPH);
  const properties = await select("Output node, 0 inputs connected");
  const fg = inputRow(properties, "Fg");
  await userEvent.click(within(fg).getByRole("button", { name: "Set Fg" }));
  await waitFor(() =>
    expect(lastGraph().nodes.find((node) => node.id === "out")?.values?.fg).toBe("#ffffff"),
  );
  await userEvent.click(within(fg).getByRole("button", { name: "Use default Fg" }));
  await waitFor(() =>
    expect(lastGraph().nodes.find((node) => node.id === "out")).not.toHaveProperty("values"),
  );
});

it("sets the output background from the manifest background, not the foreground", async () => {
  const manifest = manifestOf();
  const withColors = {
    ...manifest,
    render: { ...manifest.render, background: "#102030", foreground: "#c8d3e0" },
  };
  const { lastGraph } = mountEditor(GRAPH, { manifest: withColors });
  const properties = await select("Output node, 0 inputs connected");
  await userEvent.click(within(inputRow(properties, "Bg")).getByRole("button", { name: "Set Bg" }));
  await waitFor(() =>
    expect(lastGraph().nodes.find((node) => node.id === "out")?.values?.bg).toBe("#102030"),
  );
});

it("drops the selection when the graph is replaced by one without that node", async () => {
  const other = graphOf({
    graphVersion: 1,
    nodes: [{ id: "out", type: "output", position: { x: 0, y: 0 } }],
    edges: [],
  });
  render(<Swap first={GRAPH} second={other} />);
  await select("Sin node, 1 input connected");
  await screen.findByRole("heading", { name: "Sin" });
  await userEvent.click(screen.getByRole("button", { name: "Swap graph" }));
  expect(await screen.findByText("Select a node to edit its values and links.")).toBeTruthy();
});

it("moves the focus to a neighbouring stop or to Add stop after removing a stop", async () => {
  mountEditor(graphOf(SPRITE_GRAPH));
  const gradient = await select("Gradient node, 1 input connected");
  const add = within(gradient).getByRole("button", { name: "Add stop" });
  await userEvent.click(add);
  await userEvent.click(add);
  await userEvent.click(within(gradient).getByRole("button", { name: "Remove stop 2" }));
  await waitFor(() =>
    expect(document.activeElement).toBe(
      within(gradient).getByRole("button", { name: "Remove stop 2" }),
    ),
  );
  await userEvent.click(within(gradient).getByRole("button", { name: "Remove stop 2" }));
  await waitFor(() => expect(document.activeElement).toBe(add));
});
