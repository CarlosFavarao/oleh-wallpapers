import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { TextField } from "./text-field";

test("associates the label with the input", () => {
  render(<TextField label="Name" value="Rain" onChange={() => undefined} />);
  expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe("Rain");
});

test("onChange receives the typed text", () => {
  const onChange = vi.fn();
  render(<TextField label="Name" value="Rain" onChange={onChange} />);
  fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Snow" } });
  expect(onChange).toHaveBeenCalledWith("Snow");
});

test("passes native attributes through", () => {
  render(<TextField label="Name" value="" placeholder="Untitled" onChange={() => undefined} />);
  expect(screen.getByPlaceholderText("Untitled")).toBeTruthy();
});

test("turns off autocomplete and spellcheck by default", () => {
  render(<TextField label="Name" value="" onChange={() => undefined} />);
  const input = screen.getByLabelText("Name") as HTMLInputElement;
  expect(input.autocomplete).toBe("off");
  expect(input.getAttribute("spellcheck")).toBe("false");
});

test("lets the props override the defaults", () => {
  render(
    <TextField label="Name" value="" autoComplete="email" spellCheck onChange={() => undefined} />,
  );
  const input = screen.getByLabelText("Name") as HTMLInputElement;
  expect(input.autocomplete).toBe("email");
  expect(input.getAttribute("spellcheck")).toBe("true");
});

test("describedBy points the input at its help text", () => {
  render(<TextField label="Name" value="" describedBy="help" onChange={() => undefined} />);
  expect(screen.getByLabelText("Name").getAttribute("aria-describedby")).toBe("help");
});
