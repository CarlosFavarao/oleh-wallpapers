import {
  encodeSprite,
  parseGraph,
  parseManifest,
  parseSprite,
  writePackage,
} from "@oleh-wallpapers/engine";
import nodesGraphJson from "@oleh-wallpapers/wallpapers/templates/nodes/graph.json";
import nodesManifestJson from "@oleh-wallpapers/wallpapers/templates/nodes/manifest.json";
import { assert, expect, test } from "vitest";
import { otherPackageBytes } from "./package-bytes";

const FIVE_MB = 5 * 1024 * 1024;
const encoder = new TextEncoder();

test("matches the point where the package writer refuses the unpacked size", () => {
  const manifest = parseManifest(nodesManifestJson);
  const graph = parseGraph(nodesGraphJson);
  const bigSprite = parseSprite("big", {
    spriteVersion: 1,
    width: 400,
    height: 200,
    chars: Array.from({ length: 200 }, () => "▀".repeat(400)),
    fg: Array.from({ length: 200 }, () => "ff8800".repeat(400)),
    bg: Array.from({ length: 200 }, () => "0000ff".repeat(400)),
  });
  assert(manifest.ok && graph.ok && bigSprite.ok);
  const sprites = [bigSprite.value, { ...bigSprite.value, name: "big-2" }];
  const base = {
    manifest: manifest.value,
    code: "export function frame() {}",
    graph: graph.value,
    preview: new Uint8Array(1000),
    sprites,
  };
  const used =
    otherPackageBytes({ ...base, readme: "" }) +
    sprites.reduce(
      (sum, sprite) =>
        sum + encoder.encode(JSON.stringify(encodeSprite(sprite), null, 2)).byteLength,
      0,
    );
  const readmeBytes = FIVE_MB - used;

  expect(writePackage({ ...base, readme: " ".repeat(readmeBytes) }).ok).toBe(true);
  expect(writePackage({ ...base, readme: " ".repeat(readmeBytes + 1) }).ok).toBe(false);
});
