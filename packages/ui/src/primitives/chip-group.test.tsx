import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { expect, test, vi } from "vitest";
import { ChipGroup } from "./chip-group";

const OPTIONS = [
  { value: "dots", label: "Dots" },
  { value: "bars", label: "Bars" },
  { value: "waves", label: "Waves" },
] as const;

function Harness({ onChange }: { onChange?: (value: string) => void }) {
  const [value, setValue] = useState<string>("dots");
  return (
    <ChipGroup
      label="Style"
      options={OPTIONS}
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange?.(next);
      }}
    />
  );
}

function checkedChip() {
  return screen.getByRole("radio", { checked: true }).textContent;
}

test("is a radiogroup with a name and one checked chip", () => {
  render(<Harness />);
  expect(screen.getByRole("radiogroup", { name: "Style" })).toBeTruthy();
  expect(checkedChip()).toBe("Dots");
  expect(screen.getAllByRole("radio")).toHaveLength(3);
});

test("clicking a chip reports its value", () => {
  const onChange = vi.fn();
  render(<Harness onChange={onChange} />);
  fireEvent.click(screen.getByRole("radio", { name: "Waves" }));
  expect(onChange).toHaveBeenCalledWith("waves");
  expect(checkedChip()).toBe("Waves");
});

test("arrows move the selection and focus, wrapping around", () => {
  render(<Harness />);
  fireEvent.keyDown(screen.getByRole("radio", { name: "Dots" }), { key: "ArrowRight" });
  expect(checkedChip()).toBe("Bars");
  expect(document.activeElement).toBe(screen.getByRole("radio", { name: "Bars" }));
  fireEvent.keyDown(screen.getByRole("radio", { name: "Bars" }), { key: "ArrowLeft" });
  fireEvent.keyDown(screen.getByRole("radio", { name: "Dots" }), { key: "ArrowLeft" });
  expect(checkedChip()).toBe("Waves");
});

test("only the checked chip is in the tab order", () => {
  render(<Harness />);
  expect(screen.getByRole("radio", { name: "Dots" }).tabIndex).toBe(0);
  expect(screen.getByRole("radio", { name: "Bars" }).tabIndex).toBe(-1);
});

test("when the value matches no chip, the first chip is in the tab order", () => {
  render(
    <ChipGroup
      label="Style"
      options={OPTIONS}
      value={"missing" as "dots"}
      onChange={() => undefined}
    />,
  );
  expect(screen.getByRole("radio", { name: "Dots" }).tabIndex).toBe(0);
  expect(screen.getByRole("radio", { name: "Bars" }).tabIndex).toBe(-1);
});

test("disabled disables every chip", () => {
  render(
    <ChipGroup label="Style" options={OPTIONS} value="dots" disabled onChange={() => undefined} />,
  );
  for (const chip of screen.getAllByRole("radio"))
    expect((chip as HTMLButtonElement).disabled).toBe(true);
});

test("shows a visible label that names the group, and takes a description", () => {
  render(
    <ChipGroup
      label="Style"
      options={OPTIONS}
      value="dots"
      describedBy="help"
      onChange={() => undefined}
    />,
  );
  const group = screen.getByRole("radiogroup", { name: "Style" });
  expect(screen.getByText("Style")).toBeTruthy();
  expect(group.getAttribute("aria-describedby")).toBe("help");
});
