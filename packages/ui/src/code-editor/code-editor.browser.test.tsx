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

const CODE = "export function main(cell, ctx) {\n  return { char: '#' };\n}\n";

it("keeps what was typed while Monaco was loading", async () => {
  const onChange = vi.fn();
  render(
    <ThemeProvider theme={defaultTheme}>
      <div style={{ width: 600, height: 300 }}>
        <CodeEditor
          label="Wallpaper code"
          value={CODE}
          onChange={onChange}
          manifest={null}
          markers={[]}
        />
      </div>
    </ThemeProvider>,
  );
  const text = screen.getByRole("textbox", { name: "Wallpaper code" });
  await userEvent.click(text, { position: { x: 590, y: 43 } });
  await userEvent.keyboard(" // QQQ{Backspace}{Enter}x");
  await userEvent.keyboard("{Control>}a{/Control}");
  expect(onChange).not.toHaveBeenCalled();

  gate.open();

  await waitFor(() => expect(onChange).toHaveBeenCalled(), { timeout: 15000 });
  const value = onChange.mock.lastCall?.[0];
  expect(value).toBe("export function main(cell, ctx) {\n  return { char: '#' }; // QQ\n  x\n}\n");
});
