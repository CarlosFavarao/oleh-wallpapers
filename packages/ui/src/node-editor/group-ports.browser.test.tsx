import { screen, waitFor, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { createGroup } from "./group-ops";
import { FISH_SCENE_GRAPH } from "./sample-graphs";
import { graphOf, manifestOf, mountEditor } from "./test-support";

const GROUPED = (() => {
  const result = createGroup(
    graphOf(FISH_SCENE_GRAPH),
    new Set(["swim", "bob", "body"]),
    manifestOf(),
  );
  if (!result.ok) throw new Error(result.reason);
  return result.graph;
})();

async function openGroupNode(name: string) {
  await userEvent.dblClick(
    await screen.findByRole("group", {
      name: "Group group, 1 input connected, press Enter to open",
    }),
  );
  await userEvent.click(await screen.findByRole("group", { name }));
  return screen.findByRole("region", { name: "Node properties" });
}

it("renames a group input and rewires every use", async () => {
  const { lastGraph, onChange } = mountEditor(GROUPED);
  const properties = await openGroupNode("Group input node, 0 inputs connected");
  const field = within(properties).getByRole("textbox", { name: "Name of input 1" });
  await userEvent.fill(field, "length");
  expect(onChange).not.toHaveBeenCalled();
  await userEvent.keyboard("{Enter}");
  await waitFor(() => expect(lastGraph().groups?.[0]?.inputs[0]?.name).toBe("length"));
  const top = lastGraph().edges.find((edge) => edge.from.node === "speed");
  expect(top?.to).toEqual({ node: "group", port: "length" });
  const inner = lastGraph().groups?.[0]?.edges.find((edge) => edge.from.node === "groupInput");
  expect(inner?.from.port).toBe("length");
  expect(onChange).toHaveBeenCalledTimes(1);
});

it("shows the error in the field and keeps the group unchanged for a bad name", async () => {
  const { onChange } = mountEditor(GROUPED);
  const properties = await openGroupNode("Group input node, 0 inputs connected");
  const field = within(properties).getByRole("textbox", { name: "Name of input 1" });
  await userEvent.fill(field, "group");
  const message = await within(properties).findByText(/reserved for the id of the group/);
  expect(field.getAttribute("aria-invalid")).toBe("true");
  expect(field.getAttribute("aria-describedby")).toBe(message.id);
  await userEvent.fill(field, "9lives");
  expect(await within(properties).findByText(/letter first/)).toBeTruthy();
  expect(onChange).not.toHaveBeenCalled();
});

it("refuses an output name that another output uses", async () => {
  const { onChange } = mountEditor(GROUPED);
  const properties = await openGroupNode("Group output node, 2 inputs connected");
  await userEvent.fill(
    within(properties).getByRole("textbox", { name: "Name of output 2" }),
    "back",
  );
  expect(await within(properties).findByText(/already used by another output/)).toBeTruthy();
  expect(onChange).not.toHaveBeenCalled();
});

it("sets the default of an input and removes an output", async () => {
  const { lastGraph } = mountEditor(GROUPED);
  const inputs = await openGroupNode("Group input node, 0 inputs connected");
  await userEvent.fill(within(inputs).getByRole("spinbutton", { name: "period default" }), "12");
  await waitFor(() => expect(lastGraph().groups?.[0]?.inputs[0]?.default).toBe(12));

  await userEvent.click(
    await screen.findByRole("group", { name: "Group output node, 2 inputs connected" }),
  );
  const outputs = await screen.findByRole("region", { name: "Node properties" });
  await userEvent.click(within(outputs).getByRole("button", { name: "Remove output back" }));
  await waitFor(() =>
    expect(lastGraph().groups?.[0]?.outputs.map((out) => out.name)).toEqual(["layer"]),
  );
  expect(lastGraph().edges.some((edge) => edge.from.port === "back")).toBe(false);
  expect(within(outputs).getByRole("button", { name: "Remove output layer" })).toHaveProperty(
    "disabled",
    true,
  );
});

it("renames the group from its node", async () => {
  const { lastGraph } = mountEditor(GROUPED);
  await userEvent.click(
    await screen.findByRole("group", {
      name: "Group group, 1 input connected, press Enter to open",
    }),
  );
  const properties = await screen.findByRole("region", { name: "Node properties" });
  await userEvent.fill(within(properties).getByRole("textbox", { name: "Group name" }), "Fish");
  await userEvent.keyboard("{Tab}");
  await waitFor(() => expect(lastGraph().groups?.[0]?.name).toBe("Fish"));
  expect(
    await screen.findByRole("group", {
      name: "Fish group, 1 input connected, press Enter to open",
    }),
  ).toBeTruthy();
});
