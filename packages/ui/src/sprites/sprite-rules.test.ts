import {
  parseManifest,
  parseSprite,
  type Sprite,
  type SpriteFile,
  writePackage,
} from "@oleh-wallpapers/engine";
import { assert, describe, expect, test } from "vitest";
import {
  limitProblem,
  nameProblem,
  SPRITE_LIMIT,
  spriteFileBytes,
  spriteReference,
  spritesBytes,
  suggestSpriteName,
} from "./sprite-rules";

function sprite(name: string, width = 1, height = 1): Sprite {
  const color = "ff8800";
  const parsed = parseSprite(name, {
    spriteVersion: 1,
    width,
    height,
    chars: Array.from({ length: height }, () => "▀".repeat(width)),
    fg: Array.from({ length: height }, () => color.repeat(width)),
    bg: Array.from({ length: height }, () => color.repeat(width)),
  });
  assert(parsed.ok, "expected the fixture sprite to be valid");
  return parsed.value;
}

function tinyFile(): SpriteFile {
  return { spriteVersion: 1, width: 1, height: 1, chars: ["#"], fg: ["ffffff"] };
}

describe("suggestSpriteName", () => {
  test.each([
    ["My Hero.png", "my-hero"],
    ["Ünïcode__Name!!.PNG", "n-code-name"],
    ["12 monkeys.png", "12-monkeys"],
    ["...png", "sprite"],
    [`${"a".repeat(60)}.png`, "a".repeat(32)],
  ])("turns %s into %s", (fileName, expected) => {
    expect(suggestSpriteName(fileName, new Set())).toBe(expected);
  });

  test("avoids names that are taken", () => {
    const taken = new Set(["hero", "hero-2"]);
    expect(suggestSpriteName("hero.png", taken)).toBe("hero-3");
  });

  test("keeps a long name inside 32 characters when it needs a suffix", () => {
    const long = "a".repeat(32);
    const suggested = suggestSpriteName(`${long}.png`, new Set([long]));
    expect(suggested).toHaveLength(32);
    expect(suggested.endsWith("-2")).toBe(true);
    expect(nameProblem(suggested, new Set())).toBeNull();
  });
});

describe("nameProblem", () => {
  test("accepts a valid name", () => {
    expect(nameProblem("hero-2", new Set())).toBeNull();
  });

  test.each(["", "Hero", "-hero", "has space", "a".repeat(33)])("rejects %j", (name) => {
    expect(nameProblem(name, new Set())).not.toBeNull();
  });

  test("rejects a name that is already used", () => {
    expect(nameProblem("hero", new Set(["hero"]))).toContain("already exists");
  });
});

test("references a plain name as a property and others by key", () => {
  expect(spriteReference("hero")).toBe("ctx.sprites.hero");
  expect(spriteReference("hero-2")).toBe('ctx.sprites["hero-2"]');
  expect(spriteReference("2d")).toBe('ctx.sprites["2d"]');
});

describe("limitProblem", () => {
  const room = { count: 1, existingBytes: 1000, candidateBytes: 1000, otherBytes: 1000 };
  const MB = 1024 * 1024;

  test("allows a sprite while there is room", () => {
    expect(limitProblem(room)).toBeNull();
  });

  test("refuses the 33rd sprite, the same limit the package writer enforces", () => {
    const full = Array.from({ length: SPRITE_LIMIT }, (_, i) => sprite(`s${i}`));
    expect(limitProblem({ ...room, count: SPRITE_LIMIT })).toContain(`${SPRITE_LIMIT} sprites`);

    const manifest = parseManifest({
      apiVersion: 1,
      id: "limits",
      name: "Limits",
      version: "1.0.0",
      author: "test",
    });
    assert(manifest.ok);
    const base = { manifest: manifest.value, code: "" };
    expect(writePackage({ ...base, sprites: full }).ok).toBe(true);
    expect(writePackage({ ...base, sprites: [...full, sprite("extra")] }).ok).toBe(false);
  });

  test("refuses a sprite file over 1.5 MB", () => {
    expect(limitProblem({ ...room, candidateBytes: 1.5 * MB + 1 })).toContain(
      "limit for one sprite",
    );
  });

  test("measures a real sprite file against the one-file limit", () => {
    const row = "▀".repeat(1200);
    const huge: SpriteFile = {
      spriteVersion: 1,
      width: 400,
      height: 200,
      chars: Array.from({ length: 200 }, () => row),
      fg: Array.from({ length: 200 }, () => "ffffff".repeat(400)),
      bg: Array.from({ length: 200 }, () => "ffffff".repeat(400)),
    };
    expect(spriteFileBytes(huge)).toBeGreaterThan(1.5 * MB);
    expect(spriteFileBytes(tinyFile())).toBeLessThan(200);
  });

  test("counts the rest of the package toward the 5 MB limit", () => {
    const weights = { count: 4, existingBytes: 4.5 * MB, candidateBytes: 0.4 * MB, otherBytes: 0 };
    expect(limitProblem(weights)).toBeNull();
    expect(limitProblem({ ...weights, otherBytes: 0.2 * MB })).toContain("package limit");
  });

  test("agrees with the package writer on the unpacked limit", () => {
    const manifest = parseManifest({
      apiVersion: 1,
      id: "limits",
      name: "Limits",
      version: "1.0.0",
      author: "test",
    });
    assert(manifest.ok);
    const sprites = [sprite("a", 400, 200), sprite("b", 400, 200), sprite("c", 400, 200)];
    const spriteBytes = spritesBytes(sprites);
    const encoder = new TextEncoder();
    const manifestBytes = encoder.encode(JSON.stringify(manifest.value, null, 2)).byteLength;
    const codeBytes = "export function frame() {}".length;
    const readmeBytes = 5 * MB - spriteBytes - manifestBytes - codeBytes;
    const code = "export function frame() {}";
    const fits = { manifest: manifest.value, code, readme: " ".repeat(readmeBytes), sprites };
    const over = { ...fits, readme: " ".repeat(readmeBytes + 1) };
    const weights = (readme: string) => ({
      count: 0,
      existingBytes: spriteBytes,
      candidateBytes: 0,
      otherBytes: manifestBytes + codeBytes + encoder.encode(readme).byteLength,
    });

    const written = writePackage(fits);
    expect(written.ok ? [] : written.error).toEqual([]);
    expect(limitProblem(weights(fits.readme))).toBeNull();
    expect(writePackage(over).ok).toBe(false);
    expect(limitProblem(weights(over.readme))).toContain("package limit");
  });
});
