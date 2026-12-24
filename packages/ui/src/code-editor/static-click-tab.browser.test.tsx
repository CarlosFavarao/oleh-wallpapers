import { render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { defaultTheme, ThemeProvider } from "../theme";
import { CodeEditor } from "./code-editor";

vi.mock(import("./load-monaco"), async (importOriginal) => {
  const real = await importOriginal();
  return {
    loadMonaco: async () => {
      await new Promise((resolve) => setTimeout(resolve, 700));
      return real.loadMonaco();
    },
  };
});

it("indents with Tab after a click on the static code, however late Monaco arrives", async () => {
  const onChange = vi.fn();
  render(
    <ThemeProvider theme={defaultTheme}>
      <div style={{ width: 600, height: 300 }}>
        <CodeEditor
          label="Wallpaper code"
          value={"export function main(cell, ctx) {\n  return { char: '#' };\n}\n"}
          onChange={onChange}
          manifest={null}
          markers={[]}
        />
      </div>
      <button type="button">After</button>
    </ThemeProvider>,
  );
  const root = document.querySelector<HTMLElement>('[data-part="code-editor"]');
  await userEvent.click(screen.getByRole("textbox", { name: "Wallpaper code" }));
  await waitFor(() => expect(root?.dataset.editor).toBe("monaco"), { timeout: 15000 });
  await waitFor(() => expect(root?.contains(document.activeElement)).toBe(true));

  await userEvent.tab();

  expect(onChange).toHaveBeenCalledTimes(1);
  expect(root?.contains(document.activeElement)).toBe(true);
  expect(
    document.querySelector('[data-part="code-editor-hint"]')?.getAttribute("data-visible"),
  ).toBe("false");
});
