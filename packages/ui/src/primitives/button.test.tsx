import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { Button } from "./button";

test("defaults to type button so it never submits a form", () => {
  render(<Button>Save</Button>);
  expect(screen.getByRole("button", { name: "Save" }).getAttribute("type")).toBe("button");
});

test("calls onClick", () => {
  const onClick = vi.fn();
  render(<Button onClick={onClick}>Save</Button>);
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(onClick).toHaveBeenCalledTimes(1);
});

test("does not call onClick when disabled", () => {
  const onClick = vi.fn();
  render(
    <Button disabled onClick={onClick}>
      Save
    </Button>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(onClick).not.toHaveBeenCalled();
});

test("marks the variant", () => {
  render(<Button variant="primary">Export</Button>);
  expect(screen.getByRole("button", { name: "Export" }).dataset.variant).toBe("primary");
});
