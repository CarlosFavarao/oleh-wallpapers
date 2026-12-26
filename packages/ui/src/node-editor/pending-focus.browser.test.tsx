import { screen, waitFor } from "@testing-library/react";
import { expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { SPEC_EXAMPLE_GRAPH } from "./sample-graphs";
import { graphOf, mountEditor } from "./test-support";

function host(): HTMLElement {
  const element = document.querySelector<HTMLElement>('[data-part="editor-host"]');
  if (!element) throw new Error("no editor host");
  return element;
}

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

async function addHiddenSin(): Promise<void> {
  await userEvent.click(await screen.findByRole("button", { name: "Add node" }));
  await userEvent.type(await screen.findByRole("combobox", { name: "Search nodes" }), "sin");
  const option = await screen.findByRole("option", { name: /sin/i });
  host().inert = true;
  option.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
  await waitFor(() => {
    const added = document.querySelector<HTMLElement>('.react-flow__node[data-id="sin-2"]');
    expect(added?.style.visibility).toBe("visible");
  });
  await nextFrame();
  await nextFrame();
}

const selectedIds = () =>
  [...document.querySelectorAll(".react-flow__node.selected")].map((node) =>
    node.getAttribute("data-id"),
  );

it("keeps trying to focus an added node that could not take focus at first", async () => {
  mountEditor(graphOf(SPEC_EXAMPLE_GRAPH));
  await addHiddenSin();
  expect(document.activeElement?.getAttribute("data-id")).not.toBe("sin-2");

  const focused: (string | null)[] = [];
  const record = (event: FocusEvent) =>
    focused.push((event.target as Element).getAttribute("data-id"));
  document.addEventListener("focusin", record);
  host().inert = false;
  await userEvent.click(screen.getByRole("button", { name: "Add node" }));

  await waitFor(() => expect(focused).toContain("sin-2"));
  document.removeEventListener("focusin", record);
});
it("does not pull focus back to the added node after the user chose another node", async () => {
  mountEditor(graphOf(SPEC_EXAMPLE_GRAPH));
  await addHiddenSin();

  const focused: (string | null)[] = [];
  const record = (event: FocusEvent) =>
    focused.push((event.target as Element).getAttribute("data-id"));
  const startRecording = () => document.addEventListener("focusin", record);
  document.addEventListener("pointerdown", startRecording, { capture: true, once: true });
  host().inert = false;
  await userEvent.click(document.querySelector('.react-flow__node[data-id="wave"]') as Element);
  await userEvent.click(screen.getByRole("button", { name: "Add node" }));
  await userEvent.keyboard("{Escape}");
  document.removeEventListener("focusin", record);

  expect(focused).not.toContain("sin-2");
  expect(selectedIds()).toEqual(["wave"]);
});
