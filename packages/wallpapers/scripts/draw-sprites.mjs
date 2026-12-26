import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { drawAquariumSprites } from "./aquarium-art.mjs";

const DEFAULT_ROOT = fileURLToPath(new URL("../src", import.meta.url));
const LINE_WIDTH = 100;

function formatEntry(key, value, last) {
  const comma = last ? "" : ",";
  if (!Array.isArray(value)) return [`  ${JSON.stringify(key)}: ${JSON.stringify(value)}${comma}`];
  const inline = `  ${JSON.stringify(key)}: [${value.map((item) => JSON.stringify(item)).join(", ")}]${comma}`;
  if (inline.length <= LINE_WIDTH) return [inline];
  return [
    `  ${JSON.stringify(key)}: [`,
    ...value.map(
      (item, index) => `    ${JSON.stringify(item)}${index === value.length - 1 ? "" : ","}`,
    ),
    `  ]${comma}`,
  ];
}

function formatSpriteFile(file) {
  const entries = Object.entries(file);
  const lines = entries.flatMap(([key, value], index) =>
    formatEntry(key, value, index === entries.length - 1),
  );
  return `{\n${lines.join("\n")}\n}\n`;
}

const root = resolve(process.argv[2] ?? DEFAULT_ROOT);
const server = await createServer({
  root: fileURLToPath(new URL("..", import.meta.url)),
  configFile: false,
  appType: "custom",
  logLevel: "silent",
  server: { middlewareMode: true },
  optimizeDeps: { noDiscovery: true },
});

try {
  const { encodeSprite } = await server.ssrLoadModule("@oleh-wallpapers/engine");
  const folder = join(root, "aquarium", "sprites");
  await mkdir(folder, { recursive: true });
  for (const sprite of drawAquariumSprites()) {
    await writeFile(join(folder, `${sprite.name}.json`), formatSpriteFile(encodeSprite(sprite)));
    console.log(`aquarium/sprites/${sprite.name}.json written`);
  }
} finally {
  await server.close();
}
