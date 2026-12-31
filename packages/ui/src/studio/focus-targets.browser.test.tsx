import { afterEach, expect, it } from "vitest";
import { focusNodeStage } from "./focus-targets";

afterEach(() => {
  document.body.replaceChildren();
});

function mountDrawer(): { panel: HTMLElement; stage: HTMLElement; reveal: () => void } {
  const opener = document.createElement("button");
  opener.textContent = "Edit";
  const panel = document.createElement("aside");
  panel.style.visibility = "hidden";
  panel.innerHTML =
    '<div data-part="node-editor" data-state="ready"><div id="stage" tabindex="-1">stage</div></div>';
  document.body.append(opener, panel);
  opener.focus();
  const stage = panel.querySelector<HTMLElement>("#stage") as HTMLElement;
  return { panel, stage, reveal: () => (panel.style.visibility = "visible") };
}

const frames = async (count: number) => {
  for (let index = 0; index < count; index++) {
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
};

it("keeps trying until a drawer that starts hidden lets the stage take focus", async () => {
  const { stage, reveal } = mountDrawer();
  focusNodeStage(stage.closest("aside"));
  await frames(3);
  expect(document.activeElement).not.toBe(stage);

  reveal();
  await frames(3);

  expect(document.activeElement).toBe(stage);
});

it("gives up when focus moved to another element in the meantime", async () => {
  const { stage, reveal } = mountDrawer();
  focusNodeStage(stage.closest("aside"));
  const other = document.createElement("input");
  document.body.append(other);
  other.focus();

  reveal();
  await frames(4);

  expect(document.activeElement).toBe(other);
});
