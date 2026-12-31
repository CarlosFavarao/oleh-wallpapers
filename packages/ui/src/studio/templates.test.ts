import { expect, test } from "vitest";
import { newEntryFromTemplate } from "./templates";

test("the first new entry is Untitled with a user origin", () => {
  const entry = newEntryFromTemplate("cell", []);
  expect(entry.origin).toBe("user");
  expect(entry.pkg.manifest.id).toBe("untitled");
  expect(entry.pkg.manifest.name).toBe("Untitled");
  expect(entry.pkg.code).toContain("export function main");
});

test("the grid template exports frame", () => {
  expect(newEntryFromTemplate("grid", []).pkg.code).toContain("export function frame");
});

test("ids and names skip the ones already taken", () => {
  const first = newEntryFromTemplate("cell", []);
  const second = newEntryFromTemplate("grid", [first]);
  const third = newEntryFromTemplate("cell", [first, second]);
  expect(second.pkg.manifest.id).toBe("untitled-2");
  expect(second.pkg.manifest.name).toBe("Untitled 2");
  expect(third.pkg.manifest.id).toBe("untitled-3");
  expect(third.pkg.manifest.name).toBe("Untitled 3");
});

test("a gap in the numbering is filled", () => {
  const first = newEntryFromTemplate("cell", []);
  const second = newEntryFromTemplate("cell", [first]);
  const third = newEntryFromTemplate("cell", [first, second]);
  expect(newEntryFromTemplate("cell", [first, third]).pkg.manifest.id).toBe("untitled-2");
});

test("every new entry gets a distinct wallpaper id", () => {
  expect(newEntryFromTemplate("cell", []).id).not.toBe(newEntryFromTemplate("cell", []).id);
});

test("the nodes template carries its graph and the code compiled from it", () => {
  const entry = newEntryFromTemplate("nodes", []);
  expect(entry.pkg.graph?.nodes.length).toBeGreaterThan(0);
  expect(entry.pkg.code).toContain("export function main");
  expect(entry.pkg.manifest.id).toBe("untitled");
});

test("the scene template carries a scene graph and grid-mode code", () => {
  const entry = newEntryFromTemplate("scene", []);
  expect(entry.pkg.graph?.graphVersion).toBe(2);
  expect(entry.pkg.graph?.nodes.some((node) => node.type === "scene")).toBe(true);
  expect(entry.pkg.code).toContain("export function frame");
  expect(entry.pkg.sprites).toBeUndefined();
});

test("the other templates have no graph", () => {
  expect(newEntryFromTemplate("cell", []).pkg.graph).toBeUndefined();
  expect(newEntryFromTemplate("grid", []).pkg.graph).toBeUndefined();
});
