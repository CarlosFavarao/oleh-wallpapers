import { act, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { defaultTheme, ThemeProvider } from "../theme";
import { ManifestEditor } from "./manifest-editor";

vi.mock("./load-monaco", () => ({ loadMonaco: () => new Promise(() => undefined) }));

function renderEditor(value: string) {
  render(
    <ThemeProvider theme={defaultTheme}>
      <ManifestEditor label="Manifest" value={value} onChange={() => undefined} />
    </ThemeProvider>,
  );
}

const INVALID = JSON.stringify(
  {
    apiVersion: 1,
    id: "demo",
    name: "Demo",
    version: "1.0.0",
    author: "Someone",
    render: { fps: 100 },
  },
  null,
  2,
);

it("lists each manifest error with its path", () => {
  renderEditor(INVALID);
  const list = screen.getByRole("list", { name: "Manifest errors" });
  expect(list.textContent).toContain("render.fps");
});

it("lists a syntax error without a path", () => {
  renderEditor("{ nope");
  expect(screen.getByRole("list", { name: "Manifest errors" })).toBeTruthy();
});

it("keeps the status region mounted and empty for a valid manifest", () => {
  renderEditor(
    JSON.stringify({ apiVersion: 1, id: "demo", name: "Demo", version: "1.0.0", author: "Me" }),
  );
  expect(screen.getByRole("status").textContent).toBe("");
  expect(screen.queryAllByRole("listitem")).toHaveLength(0);
});

it("announces errors only after typing pauses", () => {
  vi.useFakeTimers();
  try {
    const view = render(
      <ThemeProvider theme={defaultTheme}>
        <ManifestEditor label="Manifest" value="{}" onChange={() => undefined} />
      </ThemeProvider>,
    );
    const announced = () => screen.getByRole("status").textContent;
    expect(announced()).toContain("id");

    view.rerender(
      <ThemeProvider theme={defaultTheme}>
        <ManifestEditor label="Manifest" value="{ nope" onChange={() => undefined} />
      </ThemeProvider>,
    );
    act(() => vi.advanceTimersByTime(500));
    expect(announced()).toContain("id");
    expect(screen.getByRole("list", { name: "Manifest errors" }).textContent).not.toContain("id");

    act(() => vi.advanceTimersByTime(400));
    expect(announced()).not.toContain("id");
  } finally {
    vi.useRealTimers();
  }
});

it("shows the text as a placeholder while the editor loads", () => {
  renderEditor("{}");
  expect(document.querySelector("[data-part=code-editor-placeholder]")?.textContent).toBe("{}");
});
