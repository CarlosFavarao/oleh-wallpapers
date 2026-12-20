import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseManifest } from "@oleh-wallpapers/engine";
import { describe, expect, test } from "vitest";

const SRC = import.meta.dirname;
const folders = readdirSync(SRC, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

test("the package ships the plasma and rain examples", () => {
  expect(folders).toEqual(expect.arrayContaining(["plasma", "rain"]));
});

describe.each(folders)("%s", (folder) => {
  const manifest = parseManifest(
    JSON.parse(readFileSync(join(SRC, folder, "manifest.json"), "utf8")),
  );

  test("manifest passes parseManifest", () => {
    expect(manifest).toMatchObject({ ok: true });
  });

  test("id is the folder name", () => {
    expect(manifest.ok && manifest.value.id).toBe(folder);
  });

  test("main.js exists", () => {
    expect(readFileSync(join(SRC, folder, "main.js"), "utf8").length).toBeGreaterThan(0);
  });
});
