import {
  type GridBuffers,
  parseManifest,
  parseSprite,
  type Sprite,
  WallpaperHost,
} from "@oleh-wallpapers/engine";
import { afterEach, describe, expect, test, vi } from "vitest";

const manifests = import.meta.glob<unknown>("./**/manifest.json", {
  eager: true,
  import: "default",
});
const modules = import.meta.glob<string>("./**/main.js", {
  eager: true,
  query: "?raw",
  import: "default",
});

const spriteFiles = import.meta.glob<unknown>("./**/sprites/*.json", {
  eager: true,
  import: "default",
});

function spritesOf(folder: string): Sprite[] {
  return Object.entries(spriteFiles)
    .filter(([path]) => path.startsWith(`${folder}/sprites/`))
    .map(([path, json]) => {
      const name = path.slice(`${folder}/sprites/`.length, -".json".length);
      const sprite = parseSprite(name, json);
      if (!sprite.ok) throw new Error(`${path} must parse`);
      return sprite.value;
    });
}

const folders = Object.keys(manifests).map((path) => path.replace(/\/manifest\.json$/, ""));
const FRAMES = 6;
const SHAPE = { cols: 96, rows: 32, aspect: 0.5 };

type Session = {
  frames: GridBuffers[];
  errors: unknown[];
  warnings: string[];
  stops: unknown[];
};

const hosts: WallpaperHost[] = [];

function run(folder: string): Session {
  const manifest = parseManifest(manifests[`${folder}/manifest.json`]);
  if (!manifest.ok) throw new Error(`${folder}/manifest.json must parse`);
  const session: Session = { frames: [], errors: [], warnings: [], stops: [] };
  const host = new WallpaperHost({
    manifest: manifest.value,
    code: modules[`${folder}/main.js`] ?? "",
    shape: SHAPE,
    overrides: {},
    sprites: spritesOf(folder),
    onFrame: (buffers) => session.frames.push({ ...buffers, chars: buffers.chars.slice() }),
    onError: (error) => session.errors.push(error),
    onWarning: (message) => session.warnings.push(message),
    onStopped: (reason) => session.stops.push(reason),
  });
  hosts.push(host);
  return session;
}

afterEach(() => {
  for (const host of hosts.splice(0)) host.dispose();
});

describe.each(folders)("%s in the worker", (folder) => {
  test("draws frames without warnings or errors", async () => {
    const session = run(folder);

    await vi.waitFor(() => expect(session.frames.length).toBeGreaterThanOrEqual(FRAMES), {
      timeout: 10000,
    });

    expect(session.errors).toEqual([]);
    expect(session.warnings).toEqual([]);
    expect(session.stops).toEqual([]);
    const drawn = session.frames.map((frame) => frame.chars.filter((code) => code !== 32).length);
    expect(drawn.every((count) => count > 0)).toBe(true);
  });
});
