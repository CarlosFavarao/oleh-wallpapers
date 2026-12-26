import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentProps } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { defaultTheme, ThemeProvider } from "../theme";
import { CodeEditor } from "./code-editor";
import type { MonacoRuntime } from "./load-monaco";

const CODE = "export function main(cell, ctx) {\n  return { char: '#' };\n}\n";

const editor = {
  setScrollPosition: vi.fn(),
  focus: vi.fn(),
  getTargetAtClientPoint: vi.fn((): { position: unknown } | null => null),
  setPosition: vi.fn(),
  revealLineInCenter: vi.fn(),
  trigger: vi.fn(),
  updateOptions: vi.fn(),
  pushUndoStop: vi.fn(),
  createDecorationsCollection: vi.fn(() => ({ clear: vi.fn() })),
  dispose: vi.fn(),
  getDomNode: vi.fn(() => null),
  onDidFocusEditorText: vi.fn(() => ({ dispose: vi.fn() })),
  onDidBlurEditorText: vi.fn(() => ({ dispose: vi.fn() })),
  onKeyDown: vi.fn(() => ({ dispose: vi.fn() })),
  hasTextFocus: vi.fn(() => false),
};

const model = {
  onDidChangeContent: vi.fn(() => ({ dispose: vi.fn() })),
  getValue: () => CODE,
  getLineCount: () => 4,
  getLineMaxColumn: () => 1,
  dispose: vi.fn(),
};

const runtime = {
  monaco: {
    editor: {
      defineTheme: vi.fn(),
      setTheme: vi.fn(),
      createModel: vi.fn(() => model),
      create: vi.fn(() => editor),
      setModelMarkers: vi.fn(),
      remeasureFonts: vi.fn(),
      ScrollType: { Immediate: 1 },
    },
    MarkerSeverity: { Error: 8 },
    Range: class {},
  },
} as unknown as MonacoRuntime;

const loadMonaco = vi.fn(() => Promise.resolve(runtime));

vi.mock("./load-monaco", () => ({ loadMonaco: () => loadMonaco() }));
vi.mock("./wallpaper-types", () => ({
  attachWallpaperTypes: () => ({ setManifest: vi.fn(), dispose: vi.fn() }),
}));

beforeEach(() => {
  vi.clearAllMocks();
});

type Props = Partial<ComponentProps<typeof CodeEditor>>;

function editorElement(props: Props = {}) {
  return (
    <ThemeProvider theme={defaultTheme}>
      <CodeEditor
        label="Wallpaper code"
        value={CODE}
        onChange={() => undefined}
        manifest={null}
        markers={[]}
        {...props}
      />
    </ThemeProvider>
  );
}

function staticCode() {
  return screen.getByRole("textbox", { name: "Wallpaper code" });
}

async function monacoShown() {
  await waitFor(() =>
    expect(document.querySelector("[data-part=code-editor]")?.getAttribute("data-editor")).toBe(
      "monaco",
    ),
  );
}

it("shows the code as text without loading Monaco", async () => {
  render(editorElement());
  await act(() => Promise.resolve());
  expect(loadMonaco).not.toHaveBeenCalled();
  expect(staticCode().getAttribute("aria-readonly")).toBe("true");
  expect(document.querySelector("[data-part=code-editor-placeholder]")?.textContent).toBe(CODE);
});

it("loads Monaco once on the first intent to edit", async () => {
  render(editorElement());
  const root = document.querySelector("[data-part=code-editor]");
  if (!root) throw new Error("missing editor root");
  fireEvent.pointerEnter(root);
  fireEvent.focus(staticCode());
  fireEvent.pointerDown(staticCode());
  await monacoShown();
  expect(loadMonaco).toHaveBeenCalledTimes(1);
  expect(runtime.monaco.editor.create).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("textbox", { name: "Wallpaper code" })).toBeNull();
});

it("hands focus to Monaco when the text had it", async () => {
  render(editorElement());
  act(() => staticCode().focus());
  await monacoShown();
  expect(editor.focus).toHaveBeenCalled();
});

it("keeps the scroll position of the text", async () => {
  render(editorElement());
  staticCode().scrollTop = 42;
  fireEvent.focus(staticCode());
  await monacoShown();
  expect(editor.setScrollPosition).toHaveBeenCalledWith({ scrollTop: 42, scrollLeft: 0 }, 1);
});

it("loads Monaco and moves to the line asked by go to line", async () => {
  const { rerender } = render(editorElement());
  rerender(editorElement({ revealLine: { line: 2, nonce: 1 } }));
  await monacoShown();
  expect(loadMonaco).toHaveBeenCalledTimes(1);
  expect(editor.revealLineInCenter).toHaveBeenCalledWith(2);
  expect(editor.setPosition).toHaveBeenCalledWith({ lineNumber: 2, column: 1 });
});

it("loads Monaco to show an error marker", async () => {
  render(editorElement({ markers: [{ line: 2, message: "boom" }] }));
  await monacoShown();
  expect(runtime.monaco.editor.setModelMarkers).toHaveBeenCalledWith(model, "wallpaper-runtime", [
    expect.objectContaining({ message: "boom", startLineNumber: 2 }),
  ]);
});

it("types what was pressed before Monaco mounted, at the clicked spot", async () => {
  let finishLoading = (_runtime: MonacoRuntime) => {};
  loadMonaco.mockImplementationOnce(
    () => new Promise<MonacoRuntime>((resolve) => (finishLoading = resolve)),
  );
  const clicked = { lineNumber: 2, column: 5 };
  editor.getTargetAtClientPoint.mockReturnValueOnce({ position: clicked });
  render(editorElement());
  fireEvent.pointerDown(staticCode(), { clientX: 90, clientY: 40 });
  act(() => staticCode().focus());
  for (const key of ["Q", "Q", "Backspace", "Enter"]) fireEvent.keyDown(staticCode(), { key });
  fireEvent.keyDown(staticCode(), { key: "s", ctrlKey: true });
  fireEvent.keyDown(staticCode(), { key: "Tab" });
  expect(editor.trigger).not.toHaveBeenCalled();

  await act(async () => finishLoading(runtime));
  await monacoShown();

  expect(editor.getTargetAtClientPoint).toHaveBeenCalledWith(90, 40);
  expect(editor.trigger.mock.calls).toEqual([
    ["keyboard", "type", { text: "Q" }],
    ["keyboard", "type", { text: "Q" }],
    ["keyboard", "deleteLeft", null],
    ["keyboard", "type", { text: "\n" }],
  ]);
  const placed = editor.setPosition.mock.invocationCallOrder[0] ?? Infinity;
  const typed = editor.trigger.mock.invocationCallOrder[0] ?? -Infinity;
  expect(editor.setPosition).toHaveBeenCalledWith(clicked);
  expect(placed).toBeLessThan(typed);
  expect(editor.focus).toHaveBeenCalled();
});

it("types keys pressed after a Tab focus from the start of the code", async () => {
  render(editorElement());
  act(() => staticCode().focus());
  fireEvent.keyDown(staticCode(), { key: "x" });
  await monacoShown();
  expect(editor.setPosition).not.toHaveBeenCalled();
  expect(editor.trigger).toHaveBeenCalledWith("keyboard", "type", { text: "x" });
});
