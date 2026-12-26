import { parseManifest, parseSprite, type Sprite, writePackage } from "@oleh-wallpapers/engine";
import { type LibraryEntry, newWallpaperId } from "@oleh-wallpapers/ui/library-store";
import { assert, expect, test } from "vitest";
import { fromRecord, toRecord } from "./library-record";

function spriteNamed(name: string): Sprite {
  const parsed = parseSprite(name, {
    spriteVersion: 1,
    width: 2,
    height: 1,
    chars: ["▀ "],
    fg: ["ff8800------"],
    bg: ["0000ff------"],
  });
  assert(parsed.ok, "expected the fixture sprite to be valid");
  return parsed.value;
}

function entryWith(sprites?: Sprite[]): LibraryEntry {
  const manifest = parseManifest({
    apiVersion: 1,
    id: "rain",
    name: "Rain",
    version: "1.0.0",
    author: "Me",
  });
  assert(manifest.ok, "expected the fixture manifest to be valid");
  return {
    id: newWallpaperId(),
    origin: "user",
    updatedAt: 1,
    pkg: { manifest: manifest.value, code: "export default {};", ...(sprites && { sprites }) },
  };
}

test("sprites come back equal after toRecord and fromRecord", () => {
  const entry = entryWith([spriteNamed("hero"), spriteNamed("tree")]);
  const restored = fromRecord(structuredClone(toRecord(entry)));
  assert(restored.ok);
  expect(restored.value.pkg.sprites).toEqual(entry.pkg.sprites);
});

test("a record without sprites opens without any", () => {
  const record = toRecord(entryWith());
  expect("sprites" in record).toBe(false);
  const restored = fromRecord(record);
  assert(restored.ok);
  expect("sprites" in restored.value.pkg).toBe(false);
});

test("a tampered sprite makes the record corrupt", () => {
  const record = toRecord(entryWith([spriteNamed("hero")]));
  const tampered = {
    ...record,
    sprites: [{ name: "hero", file: { ...record.sprites?.[0]?.file, width: 5 } }],
  };
  expect(fromRecord(tampered)).toMatchObject({ ok: false, error: { kind: "corrupt" } });
});

test("a sprite with an invalid name makes the record corrupt", () => {
  const record = toRecord(entryWith([spriteNamed("hero")]));
  const renamed = { ...record, sprites: [{ ...record.sprites?.[0], name: "Not Valid" }] };
  expect(fromRecord(renamed)).toMatchObject({ ok: false, error: { kind: "corrupt" } });
});

test("sprites that are not a list make the record corrupt", () => {
  const record = { ...toRecord(entryWith()), sprites: { hero: {} } };
  expect(fromRecord(record)).toMatchObject({ ok: false, error: { kind: "corrupt" } });
});

test("repeated sprite names make the record corrupt", () => {
  const record = toRecord(entryWith([spriteNamed("hero")]));
  const twice = { ...record, sprites: [...(record.sprites ?? []), ...(record.sprites ?? [])] };
  expect(fromRecord(twice)).toMatchObject({ ok: false, error: { kind: "corrupt" } });
});

test("a record holds 32 sprites like a package but not 33", () => {
  const names = Array.from({ length: 33 }, (_, i) => `s${i}`);
  const record = (count: number) =>
    toRecord(entryWith(names.slice(0, count).map((name) => spriteNamed(name))));
  expect(fromRecord(record(32)).ok).toBe(true);
  expect(fromRecord(record(33))).toMatchObject({ ok: false, error: { kind: "corrupt" } });

  const { manifest, code } = entryWith().pkg;
  const sprites = (count: number) => names.slice(0, count).map((name) => spriteNamed(name));
  expect(writePackage({ manifest, code, sprites: sprites(32) }).ok).toBe(true);
  expect(writePackage({ manifest, code, sprites: sprites(33) }).ok).toBe(false);
});
