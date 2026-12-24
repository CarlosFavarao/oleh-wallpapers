import { render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { defaultTheme, ThemeProvider } from "../theme";
import { CodeEditor } from "./code-editor";

const gate = vi.hoisted(() => {
  let open = () => {};
  const opened = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { opened, open: () => open() };
});

vi.mock(import("./load-monaco"), async (importOriginal) => {
  const real = await importOriginal();
  return { loadMonaco: () => gate.opened.then(() => real.loadMonaco()) };
});

it("keeps focus on the next control when Monaco replaces the static code after a Tab", async () => {
  render(
    <ThemeProvider theme={defaultTheme}>
      <div style={{ width: 600, height: 300 }}>
        <CodeEditor
          label="Wallpaper code"
          value={`// ${"x".repeat(400)}\nexport function main(cell, ctx) {\n  return { char: '#' };\n}\n`}
          onChange={() => undefined}
          manifest={null}
          markers={[]}
        />
      </div>
      <button type="button">After</button>
    </ThemeProvider>,
  );
  const root = document.querySelector<HTMLElement>('[data-part="code-editor"]');
  screen.getByRole("textbox", { name: "Wallpaper code" }).focus();

  await userEvent.tab();
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "After" }));

  gate.open();
  await waitFor(() => expect(root?.dataset.editor).toBe("monaco"), { timeout: 15000 });
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "After" }));
});
