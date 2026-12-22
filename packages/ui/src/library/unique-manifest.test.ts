import { type Manifest, parseManifest } from "@oleh-wallpapers/engine";
import { assert, expect, test } from "vitest";
import { withFreeIdentity } from "./unique-manifest";

function manifestOf(id: string, name: string): Manifest {
  const parsed = parseManifest({ apiVersion: 1, id, name, version: "1.0.0", author: "Me" });
  assert(parsed.ok, "expected a valid manifest");
  return parsed.value;
}

function expectValid(manifest: Manifest): void {
  const parsed = parseManifest(manifest);
  expect(parsed.ok).toBe(true);
}

test("picks the first free numbered id and matching name", () => {
  const result = withFreeIdentity(
    manifestOf("rain", "Rain"),
    new Set(["rain", "rain-2"]),
    "numbered",
  );
  expect(result.id).toBe("rain-3");
  expect(result.name).toBe("Rain (3)");
});

test("copies get a copy suffix and a free id", () => {
  const result = withFreeIdentity(manifestOf("rain", "Rain"), new Set(["rain"]), "copy");
  expect(result.id).toBe("rain-2");
  expect(result.name).toBe("Rain (copy)");
});

test("stays within the id and name limits", () => {
  const id = `a${"b".repeat(47)}`;
  const name = "n".repeat(60);
  const first = withFreeIdentity(manifestOf(id, name), new Set([id]), "copy");
  expect(first.id.length).toBeLessThanOrEqual(48);
  expect(first.name.length).toBeLessThanOrEqual(60);
  expectValid(first);

  const second = withFreeIdentity(first, new Set([id, first.id]), "numbered");
  expect(second.id).not.toBe(first.id);
  expect(second.id.length).toBeLessThanOrEqual(48);
  expect(second.name.length).toBeLessThanOrEqual(60);
  expectValid(second);
});

test("never cuts a surrogate pair in half", () => {
  const name = "\u{1F327}".repeat(30);
  const result = withFreeIdentity(manifestOf("rain", name), new Set(["rain"]), "copy");
  expect(result.name).toBe(`${"\u{1F327}".repeat(26)} (copy)`);
  expect(result.name.length).toBeLessThanOrEqual(60);
  expect(Array.from(result.name).every((char) => char !== "\uFFFD")).toBe(true);
});
