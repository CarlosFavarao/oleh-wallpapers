import { assert, expect, it, vi } from "vitest";
import type { Manifest } from "../manifest/manifest";

vi.mock("fflate", async (importOriginal) => ({
  ...(await importOriginal<typeof import("fflate")>()),
  zipSync: () => new Uint8Array(5 * 1024 * 1024 + 1),
}));

it("refuses a zip above 5 MB", async () => {
  const { writePackage } = await import("./package");
  const manifest: Manifest = {
    apiVersion: 1,
    id: "plasma",
    name: "Plasma",
    version: "1.0.0",
    author: "Me",
    render: { fps: 30, fontSize: 16, background: "#000000", foreground: "#ffffff" },
    params: {},
  };
  const result = writePackage({ manifest, code: "x" });
  assert(!result.ok, "expected the package to be refused");
  expect(result.error).toEqual([{ file: null, message: "package is larger than the 5 MB limit" }]);
});
