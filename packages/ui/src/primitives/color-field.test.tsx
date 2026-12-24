import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { ColorField } from "./color-field";

test("is a color input found by its label, with the hex shown", () => {
  render(<ColorField label="Tint" value="#ff5a36" onChange={() => undefined} />);
  const input = screen.getByLabelText("Tint") as HTMLInputElement;
  expect(input.type).toBe("color");
  expect(input.value).toBe("#ff5a36");
  expect(screen.getByText("#ff5a36")).toBeTruthy();
});

test("onChange receives the new hex", () => {
  const onChange = vi.fn();
  render(<ColorField label="Tint" value="#ff5a36" onChange={onChange} />);
  fireEvent.change(screen.getByLabelText("Tint"), { target: { value: "#00ff80" } });
  expect(onChange).toHaveBeenCalledWith("#00ff80");
});

test("describedBy points the color input at its help text", () => {
  render(<ColorField label="Tint" value="#112233" describedBy="help" onChange={() => undefined} />);
  expect(screen.getByLabelText("Tint").getAttribute("aria-describedby")).toBe("help");
});

test("the hex value is not translated", () => {
  render(<ColorField label="Tint" value="#aabbcc" onChange={() => undefined} />);
  expect(screen.getByText("#aabbcc").getAttribute("translate")).toBe("no");
});
