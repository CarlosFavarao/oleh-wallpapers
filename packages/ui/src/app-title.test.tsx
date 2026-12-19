import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { AppTitle } from "./app-title";

test("renders the app name as a heading", () => {
  render(<AppTitle />);
  expect(screen.getByRole("heading", { name: "Oleh Wallpapers" })).toBeTruthy();
});
