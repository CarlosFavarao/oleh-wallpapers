import { expect, test } from "vitest";
import { API_VERSION } from "./index";

test("API_VERSION matches the apiVersion of the wallpaper spec", () => {
  expect(API_VERSION).toBe(1);
});
