import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseManifest } from "@oleh-wallpapers/engine";
import { describe, expect, test } from "vitest";

const SRC = import.meta.dirname;
const folders = readdirSync(SRC, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && entry.name !== "templates")
  .map((entry) => entry.name);

test("the package ships the plasma, rain, aquarium and lighthouse examples", () => {
  expect(folders).toEqual(expect.arrayContaining(["plasma", "rain", "aquarium", "lighthouse"]));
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

describe.each([
  ["cell", "main"],
  ["grid", "frame"],
  ["nodes", "main"],
  ["scene", "frame"],
])("%s template", (folder, exportName) => {
  const directory = join(SRC, "templates", folder);

  test("manifest passes parseManifest", () => {
    const manifest = parseManifest(
      JSON.parse(readFileSync(join(directory, "manifest.json"), "utf8")),
    );
    expect(manifest).toMatchObject({ ok: true });
  });

  test(`main.js exports ${exportName}`, async () => {
    const module = await import(pathToFileURL(join(directory, "main.js")).href);
    expect(typeof module[exportName]).toBe("function");
  });
});

test("the grid template keeps the point inside the grid when speed changes", async () => {
  const module = await import(pathToFileURL(join(SRC, "templates", "grid", "main.js")).href);
  const ctx = { cols: 20, rows: 10, dt: 0.05, time: 0, params: { speed: 4 }, hsl: () => 0 };
  const state = module.setup(ctx);
  const written: Array<[number, number]> = [];
  const grid = { set: (x: number, y: number) => written.push([x, y]) };

  for (let frame = 0; frame < 400; frame++) {
    ctx.params.speed = frame < 100 ? 4 : frame < 200 ? 0.5 : 3;
    ctx.time += ctx.dt;
    module.frame(ctx, state, grid);
  }

  expect(written).toHaveLength(400);
  for (const [x, y] of written) {
    expect(x).toBeGreaterThanOrEqual(0);
    expect(x).toBeLessThanOrEqual(ctx.cols - 1);
    expect(y).toBeGreaterThanOrEqual(0);
    expect(y).toBeLessThanOrEqual(ctx.rows - 1);
  }
});
