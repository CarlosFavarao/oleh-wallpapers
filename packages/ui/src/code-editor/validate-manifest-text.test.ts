import { describe, expect, it } from "vitest";
import { validateManifestText } from "./validate-manifest-text";

const VALID = JSON.stringify({
  apiVersion: 1,
  id: "plasma",
  name: "Plasma",
  version: "1.0.0",
  author: "Someone",
  params: {},
});

describe("validateManifestText", () => {
  it("reports broken JSON as an error with an empty path", () => {
    const result = validateManifestText('{ "id": ');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toHaveLength(1);
    expect(result.error[0]?.path).toBe("");
    expect(result.error[0]?.message).not.toBe("");
  });

  it("reports schema violations with their path", () => {
    const text = JSON.stringify({ ...JSON.parse(VALID), render: { fps: 100 } });
    const result = validateManifestText(text);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.map((error) => error.path)).toContain("render.fps");
  });

  it("returns the manifest when the text is valid", () => {
    const result = validateManifestText(VALID);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.id).toBe("plasma");
  });
});
