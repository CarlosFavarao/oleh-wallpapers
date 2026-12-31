import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { focusCodeEditor, focusNodeStage } from "./focus-targets";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame"] });
});

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

function panelWith(html: string): HTMLElement {
  const panel = document.createElement("aside");
  panel.tabIndex = -1;
  panel.innerHTML = html;
  document.body.append(panel);
  return panel;
}

const FRAME_MS = 16;

test("focusNodeStage waits for the node editor to be ready and focuses its stage", () => {
  const panel = panelWith(
    '<div data-part="node-editor" data-state="loading"><div class="x"></div></div>',
  );
  focusNodeStage(panel);
  vi.advanceTimersByTime(FRAME_MS * 3);
  expect(document.activeElement).toBe(document.body);

  panel.innerHTML =
    '<div data-part="node-editor" data-state="ready"><div id="stage" tabindex="-1"></div></div>';
  vi.advanceTimersByTime(FRAME_MS * 2);
  expect(document.activeElement?.id).toBe("stage");
});

test("focusCodeEditor focuses the code input, or the panel when there is none", () => {
  const withCode = panelWith('<div data-part="code-editor"><textarea id="input"></textarea></div>');
  focusCodeEditor(withCode);
  vi.advanceTimersByTime(FRAME_MS * 3);
  expect(document.activeElement?.id).toBe("input");

  document.body.replaceChildren();
  const bare = panelWith("<p>nothing</p>");
  focusCodeEditor(bare);
  vi.advanceTimersByTime(FRAME_MS * 3);
  expect(document.activeElement).toBe(bare);
});
