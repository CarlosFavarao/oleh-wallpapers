import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import type { Rollup } from "vite";
import { build } from "vite";
import { expect, test } from "vitest";

const ENTRY = "virtual:node-editor-entry";
const INDEX = resolve(import.meta.dirname, "index.ts");

async function buildImporter(): Promise<Rollup.OutputChunk[]> {
  const result = await build({
    configFile: false,
    logLevel: "silent",
    plugins: [
      react(),
      {
        name: "entry",
        resolveId: (id) => (id === ENTRY ? `\0${ENTRY}` : null),
        load: (id) =>
          id === `\0${ENTRY}`
            ? `import { NodeEditor } from ${JSON.stringify(INDEX)}; console.log(NodeEditor);`
            : null,
      },
    ],
    build: { write: false, minify: false, rollupOptions: { input: ENTRY } },
  });
  const outputs = Array.isArray(result) ? result : [result];
  return outputs.flatMap((output) =>
    "output" in output ? output.output.filter((item) => item.type === "chunk") : [],
  );
}

test("importing the node editor leaves React Flow in a chunk loaded on demand", async () => {
  const chunks = await buildImporter();
  const entry = chunks.filter((chunk) => chunk.isEntry);
  const lazy = chunks.filter((chunk) => !chunk.isEntry);

  expect(entry).toHaveLength(1);
  expect(entry[0]?.code).not.toMatch(/react-flow|xyflow/i);
  expect(entry[0]?.dynamicImports.length).toBeGreaterThan(0);
  expect(lazy.some((chunk) => /react-flow__node/.test(chunk.code))).toBe(true);
}, 60_000);
