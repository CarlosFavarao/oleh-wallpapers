import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { compileFolder, graphFolders, SRC } from "./graph-test-helpers";

const SCRIPT = join(SRC, "..", "scripts", "build-graphs.mjs");

const MANIFEST = {
  apiVersion: 1,
  id: "demo",
  name: "Demo",
  version: "1.0.0",
  author: "Me",
  params: { speed: { type: "number", label: "Speed", min: 0, max: 4, default: 1 } },
};

function graphReading(param: string) {
  return {
    graphVersion: 1,
    nodes: [
      { id: "time", type: "time", position: { x: 0, y: 0 } },
      { id: "speed", type: "param", position: { x: 0, y: 120 }, values: { name: param } },
      { id: "pace", type: "multiply", position: { x: 200, y: 60 } },
      { id: "ramp", type: "ramp", position: { x: 400, y: 60 } },
      { id: "out", type: "output", position: { x: 600, y: 60 } },
    ],
    edges: [
      { from: { node: "time", port: "time" }, to: { node: "pace", port: "a" } },
      { from: { node: "speed", port: "value" }, to: { node: "pace", port: "b" } },
      { from: { node: "pace", port: "value" }, to: { node: "ramp", port: "t" } },
      { from: { node: "ramp", port: "value" }, to: { node: "out", port: "char" } },
    ],
  };
}

const scratch: string[] = [];

function makeRoot(param: string): { root: string; folder: string } {
  const root = mkdtempSync(join(tmpdir(), "oleh-build-graphs-"));
  scratch.push(root);
  const folder = join(root, "demo");
  mkdirSync(folder);
  writeFileSync(join(folder, "manifest.json"), JSON.stringify(MANIFEST));
  writeFileSync(join(folder, "graph.json"), JSON.stringify(graphReading(param)));
  return { root, folder };
}

function runScript(root: string) {
  return spawnSync(process.execPath, [SCRIPT, root], { encoding: "utf8" });
}

afterEach(() => {
  for (const root of scratch.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe.each(graphFolders().map((folder) => relative(SRC, folder).replaceAll("\\", "/")))(
  "%s",
  (name) => {
    test("the committed main.js is what the compiler generates now", () => {
      const folder = join(SRC, name);
      expect(readFileSync(join(folder, "main.js"), "utf8")).toBe(compileFolder(folder));
    });
  },
);

const SCRIPT_TIMEOUT = 30_000;

describe("build:graphs", { timeout: SCRIPT_TIMEOUT }, () => {
  test("replaces a stale main.js with the compiled graph", () => {
    const { root, folder } = makeRoot("speed");
    writeFileSync(join(folder, "main.js"), "stale");

    const result = runScript(root);

    expect(result.status).toBe(0);
    expect(readFileSync(join(folder, "main.js"), "utf8")).toBe(compileFolder(folder));
  });

  test("gives the same bytes when run twice", () => {
    const { root, folder } = makeRoot("speed");
    runScript(root);
    const first = readFileSync(join(folder, "main.js"), "utf8");

    runScript(root);

    expect(readFileSync(join(folder, "main.js"), "utf8")).toBe(first);
  });

  test("fails with the node and the message when the graph does not compile", () => {
    const { root, folder } = makeRoot("missing");
    writeFileSync(join(folder, "main.js"), "untouched");

    const result = runScript(root);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("demo: speed");
    expect(result.stderr).toContain("missing");
    expect(readFileSync(join(folder, "main.js"), "utf8")).toBe("untouched");
  });
});
