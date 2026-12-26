import { render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { defaultTheme, ThemeProvider } from "../theme";
import { CodeEditor } from "./code-editor";
import { loadMonaco } from "./load-monaco";

const CODE = "export function main(cell, ctx) {\n  return { char: '#' };\n}\n";

function renderEditor(onChange: (value: string) => void = () => undefined) {
  render(
    <ThemeProvider theme={defaultTheme}>
      <button type="button">Before</button>
      <div data-testid="editor-frame" style={{ width: 600, height: 300 }}>
        <CodeEditor
          label="Wallpaper code"
          value={CODE}
          onChange={onChange}
          manifest={null}
          markers={[]}
        />
      </div>
      <button type="button">After</button>
    </ThemeProvider>,
  );
}

async function loadMonacoWithoutKeyboardFocus() {
  const root = document.querySelector<HTMLElement>('[data-part="code-editor"]') as HTMLElement;
  screen.getByRole("textbox", { name: "Wallpaper code" }).focus();
  await waitFor(() => expect(root.dataset.editor).toBe("monaco"), { timeout: 15000 });
  (document.activeElement as HTMLElement).blur();
  return root;
}

async function enterEditorByKeyboard() {
  screen.getByRole("button", { name: "Before" }).focus();
  await userEvent.tab();
  const root = document.querySelector<HTMLElement>('[data-part="code-editor"]');
  await waitFor(() => expect(root?.dataset.editor).toBe("monaco"), { timeout: 15000 });
  await waitFor(() => expect(root?.contains(document.activeElement)).toBe(true));
  return root as HTMLElement;
}

it("lets Tab leave the editor when focus arrived by keyboard", async () => {
  const onChange = vi.fn();
  renderEditor(onChange);
  await enterEditorByKeyboard();

  await userEvent.tab();

  expect(document.activeElement).toBe(screen.getByRole("button", { name: "After" }));
  expect(onChange).not.toHaveBeenCalled();
});

it("tells keyboard users how Tab behaves through aria-describedby", async () => {
  renderEditor();
  await enterEditorByKeyboard();

  const input = document.activeElement as HTMLElement;
  const hint = document.getElementById(input.getAttribute("aria-describedby") ?? "");
  await waitFor(() => {
    expect(hint?.textContent).toMatch(
      /^Tab leaves the editor\. Press Ctrl\+M to indent with Tab\./,
    );
    expect(hint?.getAttribute("data-visible")).toBe("true");
  });
});

it("lets Tab leave when the keyboard reaches Monaco while it is still mounting", async () => {
  await loadMonaco();
  renderEditor();
  await userEvent.hover(page.getByTestId("editor-frame"));
  await enterEditorByKeyboard();
  const input = document.activeElement as HTMLElement;
  const hint = document.getElementById(input.getAttribute("aria-describedby") ?? "");
  expect(hint?.textContent).toMatch(/^Tab leaves the editor\./);

  await userEvent.tab();

  expect(document.activeElement).toBe(screen.getByRole("button", { name: "After" }));
});

it("indents with Tab after typing, and Ctrl+M switches back to leaving", async () => {
  const onChange = vi.fn();
  renderEditor(onChange);
  await enterEditorByKeyboard();

  await userEvent.keyboard("{Enter}");
  await userEvent.tab();
  expect(onChange).toHaveBeenCalledTimes(2);
  expect(document.activeElement).not.toBe(screen.getByRole("button", { name: "After" }));

  await userEvent.keyboard("{Control>}m{/Control}");
  await userEvent.tab();
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "After" }));
});

it("indents with Tab when the editor was entered with a click", async () => {
  const onChange = vi.fn();
  renderEditor(onChange);
  const root = await loadMonacoWithoutKeyboardFocus();
  await userEvent.click(root?.querySelector(".view-lines") as Element);

  await userEvent.tab();

  expect(onChange).toHaveBeenCalledTimes(1);
  expect(root?.contains(document.activeElement)).toBe(true);
});

it("does not count a pointer press that gave no focus as a click into the editor", async () => {
  const onChange = vi.fn();
  renderEditor(onChange);
  const root = await loadMonacoWithoutKeyboardFocus();
  root.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
  await new Promise((resolve) => setTimeout(resolve, 400));

  await enterEditorByKeyboard();
  await userEvent.tab();

  expect(document.activeElement).toBe(screen.getByRole("button", { name: "After" }));
  expect(onChange).not.toHaveBeenCalled();
});

it("describes what Tab does after a click, and hides the hint once the code changes", async () => {
  renderEditor();
  const root = await loadMonacoWithoutKeyboardFocus();
  await userEvent.click(root.querySelector(".view-lines") as Element);
  const input = document.activeElement as HTMLElement;
  const hint = document.getElementById(input.getAttribute("aria-describedby") ?? "") as HTMLElement;
  expect(hint.textContent).toMatch(/^Tab indents here/);

  await userEvent.keyboard("{Control>}m{/Control}");
  expect(hint.textContent).toMatch(/^Tab leaves the editor/);
  expect(hint.getAttribute("data-visible")).toBe("true");
  await userEvent.keyboard("{Enter}");
  expect(hint.getAttribute("data-visible")).toBe("false");
});

it("outlines the editor while Monaco has focus", async () => {
  renderEditor();
  const root = await enterEditorByKeyboard();

  const ring = getComputedStyle(root, "::after");
  expect(ring.borderTopStyle).toBe("solid");
  expect(ring.borderTopWidth).toBe("2px");
  expect(ring.zIndex).toBe("3");
});

it("ignores typing when the editor is read-only", async () => {
  const onChange = vi.fn();
  render(
    <ThemeProvider theme={defaultTheme}>
      <button type="button">Before</button>
      <div style={{ width: 600, height: 300 }}>
        <CodeEditor
          label="Wallpaper code"
          value={CODE}
          onChange={onChange}
          manifest={null}
          markers={[]}
          readOnly
        />
      </div>
    </ThemeProvider>,
  );
  await enterEditorByKeyboard();

  await userEvent.keyboard("abc{Enter}");

  expect(onChange).not.toHaveBeenCalled();
});
