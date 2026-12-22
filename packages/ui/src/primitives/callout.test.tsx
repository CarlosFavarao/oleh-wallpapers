import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { Callout } from "./callout";

test("is announced as an alert with title and message", () => {
  render(<Callout tone="danger" title="SyntaxError" message="Unexpected token" />);
  const alert = screen.getByRole("alert");
  expect(alert.textContent).toContain("SyntaxError");
  expect(alert.textContent).toContain("Unexpected token");
});

test("shows no action unless one is given", () => {
  render(<Callout tone="danger" title="SyntaxError" message="Unexpected token" />);
  expect(screen.queryByRole("button")).toBeNull();
});

test("the action runs its handler", () => {
  const onClick = vi.fn();
  render(
    <Callout
      tone="danger"
      title="SyntaxError"
      message="Unexpected token"
      action={{ label: "Go to line 12", onClick }}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Go to line 12" }));
  expect(onClick).toHaveBeenCalledTimes(1);
});
