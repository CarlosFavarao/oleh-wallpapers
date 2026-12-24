import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { Slider } from "./slider";

test("is a range input found by its label, with the given bounds", () => {
  render(<Slider label="Speed" value={2} min={0} max={10} step={0.5} onChange={() => undefined} />);
  const input = screen.getByLabelText("Speed") as HTMLInputElement;
  expect(input.type).toBe("range");
  expect(input.min).toBe("0");
  expect(input.max).toBe("10");
  expect(input.step).toBe("0.5");
  expect(input.value).toBe("2");
});

test("shows the current value", () => {
  render(
    <Slider label="Speed" value={2.5} min={0} max={10} step={0.5} onChange={() => undefined} />,
  );
  expect(screen.getByText("2.5")).toBeTruthy();
});

test("onChange receives a number", () => {
  const onChange = vi.fn();
  render(<Slider label="Speed" value={2} min={0} max={10} step={1} onChange={onChange} />);
  fireEvent.change(screen.getByLabelText("Speed"), { target: { value: "7" } });
  expect(onChange).toHaveBeenCalledWith(7);
});

test("disabled blocks interaction", () => {
  render(
    <Slider
      label="Speed"
      value={2}
      min={0}
      max={10}
      step={1}
      disabled
      onChange={() => undefined}
    />,
  );
  expect((screen.getByLabelText("Speed") as HTMLInputElement).disabled).toBe(true);
});

test("format controls how the value is shown", () => {
  render(
    <Slider
      label="Gain"
      value={1}
      min={0}
      max={2}
      step={0.01}
      format={(value) => value.toFixed(2)}
      onChange={() => undefined}
    />,
  );
  expect(screen.getByText("1.00")).toBeTruthy();
});

test("describedBy points the range input at its help text", () => {
  render(
    <>
      <p id="help">Faster is busier</p>
      <Slider
        label="Speed"
        value={2}
        min={0}
        max={10}
        step={1}
        describedBy="help"
        onChange={() => undefined}
      />
    </>,
  );
  expect(screen.getByLabelText("Speed").getAttribute("aria-describedby")).toBe("help");
});

test("the screen reader hears the formatted value", () => {
  render(
    <Slider
      label="Speed"
      value={0.1}
      min={0}
      max={1}
      step={0.01}
      onChange={() => undefined}
      format={(value) => value.toFixed(2)}
    />,
  );
  expect(screen.getByLabelText("Speed").getAttribute("aria-valuetext")).toBe("0.10");
});
