import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { NewMenu } from "./new-menu";

test("offers Nodes, Scene, Cell mode and Grid mode in that order", () => {
  render(<NewMenu onChoose={vi.fn()} onClose={vi.fn()} />);
  expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
    "Nodes",
    "Scene",
    "Cell mode",
    "Grid mode",
  ]);
});

test("choosing Scene asks for the scene template", () => {
  const onChoose = vi.fn();
  render(<NewMenu onChoose={onChoose} onClose={vi.fn()} />);
  fireEvent.click(screen.getByRole("menuitem", { name: "Scene" }));
  expect(onChoose).toHaveBeenCalledWith("scene");
});
