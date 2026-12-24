import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { Switch } from "./switch";

test("reflects checked in aria-checked and has the label as name", () => {
  const { rerender } = render(<Switch label="Mirror" checked={false} onChange={() => undefined} />);
  expect(screen.getByRole("switch", { name: "Mirror" }).getAttribute("aria-checked")).toBe("false");
  rerender(<Switch label="Mirror" checked onChange={() => undefined} />);
  expect(screen.getByRole("switch", { name: "Mirror" }).getAttribute("aria-checked")).toBe("true");
});

test("clicking asks for the opposite value", () => {
  const onChange = vi.fn();
  const { rerender } = render(<Switch label="Mirror" checked={false} onChange={onChange} />);
  fireEvent.click(screen.getByRole("switch"));
  expect(onChange).toHaveBeenLastCalledWith(true);
  rerender(<Switch label="Mirror" checked onChange={onChange} />);
  fireEvent.click(screen.getByRole("switch"));
  expect(onChange).toHaveBeenLastCalledWith(false);
});

test("clicking the label toggles it too", () => {
  const onChange = vi.fn();
  render(<Switch label="Mirror" checked={false} onChange={onChange} />);
  fireEvent.click(screen.getByText("Mirror"));
  expect(onChange).toHaveBeenCalledWith(true);
});

test("describedBy points the switch at its help text", () => {
  render(<Switch label="Mirror" checked={false} describedBy="help" onChange={() => undefined} />);
  expect(screen.getByRole("switch").getAttribute("aria-describedby")).toBe("help");
});

test("the whole row, not just the label text, is the target", () => {
  const onChange = vi.fn();
  render(<Switch label="Mirror" checked={false} onChange={onChange} />);
  fireEvent.click(document.querySelector("[data-part=switch]") as Element);
  expect(onChange).toHaveBeenCalledWith(true);
});
