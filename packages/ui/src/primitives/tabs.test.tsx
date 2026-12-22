import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { expect, test } from "vitest";
import { Tabs } from "./tabs";

type Id = "code" | "manifest" | "readme";

function Harness({ initial = "code" }: { initial?: Id }) {
  const [value, setValue] = useState<Id>(initial);
  return (
    <Tabs
      label="Editor"
      value={value}
      onChange={setValue}
      items={[
        { value: "code", label: "Code", panel: <p>code panel</p> },
        { value: "manifest", label: "Manifest", panel: <p>manifest panel</p> },
        { value: "readme", label: "Readme", panel: <p>readme panel</p> },
      ]}
    />
  );
}

function selectedTab() {
  return screen.getByRole("tab", { selected: true }).textContent;
}

test("shows only the selected panel, labelled by its tab", () => {
  render(<Harness />);
  expect(screen.getByRole("tabpanel", { name: "Code" }).textContent).toBe("code panel");
  expect(screen.queryByRole("tabpanel", { name: "Manifest" })).toBeNull();
});

test("every tab controls a panel that exists", () => {
  render(<Harness />);
  for (const tab of screen.getAllByRole("tab")) {
    const panelId = tab.getAttribute("aria-controls") ?? "";
    expect(document.getElementById(panelId)).not.toBeNull();
  }
});

function DraftHarness() {
  const [value, setValue] = useState<"code" | "manifest">("code");
  return (
    <Tabs
      label="Editor"
      value={value}
      onChange={setValue}
      items={[
        { value: "code", label: "Code", panel: <input aria-label="Draft" /> },
        { value: "manifest", label: "Manifest", panel: <p>manifest panel</p> },
      ]}
    />
  );
}

test("an inactive panel stays mounted and keeps its state across tab switches", () => {
  render(<DraftHarness />);
  const draft = screen.getByLabelText("Draft") as HTMLInputElement;
  fireEvent.change(draft, { target: { value: "hello" } });
  fireEvent.click(screen.getByRole("tab", { name: "Manifest" }));
  expect(draft.isConnected).toBe(true);
  expect(draft.closest("[role=tabpanel]")?.hasAttribute("hidden")).toBe(true);
  fireEvent.click(screen.getByRole("tab", { name: "Code" }));
  expect(screen.getByLabelText("Draft")).toBe(draft);
  expect(draft.value).toBe("hello");
});

test("clicking a tab selects it", () => {
  render(<Harness />);
  fireEvent.click(screen.getByRole("tab", { name: "Manifest" }));
  expect(selectedTab()).toBe("Manifest");
  expect(screen.getByRole("tabpanel").textContent).toBe("manifest panel");
});

test("right and left arrows move between tabs and wrap", () => {
  render(<Harness />);
  fireEvent.keyDown(screen.getByRole("tab", { name: "Code" }), { key: "ArrowRight" });
  expect(selectedTab()).toBe("Manifest");
  fireEvent.keyDown(screen.getByRole("tab", { name: "Manifest" }), { key: "ArrowLeft" });
  expect(selectedTab()).toBe("Code");
  fireEvent.keyDown(screen.getByRole("tab", { name: "Code" }), { key: "ArrowLeft" });
  expect(selectedTab()).toBe("Readme");
});

test("Home and End go to the ends", () => {
  render(<Harness initial="manifest" />);
  fireEvent.keyDown(screen.getByRole("tab", { name: "Manifest" }), { key: "End" });
  expect(selectedTab()).toBe("Readme");
  fireEvent.keyDown(screen.getByRole("tab", { name: "Readme" }), { key: "Home" });
  expect(selectedTab()).toBe("Code");
});

test("keyboard navigation moves focus to the new tab", () => {
  render(<Harness />);
  screen.getByRole("tab", { name: "Code" }).focus();
  fireEvent.keyDown(screen.getByRole("tab", { name: "Code" }), { key: "ArrowRight" });
  expect(document.activeElement).toBe(screen.getByRole("tab", { name: "Manifest" }));
});

test("up and down arrows do nothing", () => {
  render(<Harness />);
  fireEvent.keyDown(screen.getByRole("tab", { name: "Code" }), { key: "ArrowDown" });
  expect(selectedTab()).toBe("Code");
});

test("when the value matches no tab, the first tab is in the tab order", () => {
  render(
    <Tabs
      label="Editor"
      value={"missing" as "code"}
      onChange={() => undefined}
      items={[
        { value: "code", label: "Code", panel: null },
        { value: "manifest", label: "Manifest", panel: null },
      ]}
    />,
  );
  expect(screen.getByRole("tab", { name: "Code" }).tabIndex).toBe(0);
  expect(screen.getByRole("tab", { name: "Manifest" }).tabIndex).toBe(-1);
});

test("only the selected tab is in the tab order", () => {
  render(<Harness />);
  expect(screen.getByRole("tab", { name: "Code" }).tabIndex).toBe(0);
  expect(screen.getByRole("tab", { name: "Manifest" }).tabIndex).toBe(-1);
});

test("the tablist has an accessible name", () => {
  render(<Harness />);
  expect(screen.getByRole("tablist", { name: "Editor" })).toBeTruthy();
});
