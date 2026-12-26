import { assert, describe, expect, it } from "vitest";
import { type Manifest, parseManifest } from "./manifest";

const base = { apiVersion: 1, id: "rain", name: "Rain", version: "1.0.0", author: "Me" };

function parse(overrides: Record<string, unknown>) {
  return parseManifest({ ...base, ...overrides });
}

function errorPaths(json: unknown): string[] {
  const result = parseManifest(json);
  assert(!result.ok, "expected the manifest to be rejected");
  return result.error.map((e) => e.path);
}

function accepted(json: unknown): Manifest {
  const result = parseManifest(json);
  assert(
    result.ok,
    `expected the manifest to be accepted: ${JSON.stringify(!result.ok && result.error)}`,
  );
  return result.value;
}

const speed = { type: "number", label: "Speed", min: 0.1, max: 3, step: 0.1, default: 1 };

describe("parseManifest root", () => {
  it("rejects non-objects", () => {
    for (const value of [null, 1, "x", []]) {
      const result = parseManifest(value);
      assert(!result.ok);
      expect(result.error).toHaveLength(1);
    }
  });

  it("ignores unknown fields", () => {
    const manifest = accepted({ ...base, futureField: 1, render: { extra: true } });
    expect(manifest).not.toHaveProperty("futureField");
  });

  it("reports every error at once", () => {
    const paths = errorPaths({ apiVersion: 2, id: "X", name: "", version: "1", author: "" });
    expect(paths.sort()).toEqual(["apiVersion", "author", "id", "name", "version"]);
  });
});

describe("manifest fields", () => {
  it("accepts apiVersion 1 and rejects others", () => {
    accepted(base);
    for (const apiVersion of [2, 0, "1", 1.5, undefined]) {
      expect(errorPaths({ ...base, apiVersion })).toEqual(["apiVersion"]);
    }
  });

  it("validates id", () => {
    accepted({ ...base, id: "a1" });
    accepted({ ...base, id: "0-x" });
    accepted({ ...base, id: `a${"b".repeat(47)}` });
    for (const id of ["a", "-ab", "Ab", "a_b", "a b", `a${"b".repeat(48)}`, "", 3, undefined]) {
      expect(errorPaths({ ...base, id })).toEqual(["id"]);
    }
  });

  it("validates name", () => {
    accepted({ ...base, name: "x".repeat(60) });
    for (const name of ["", "x".repeat(61), 1, undefined]) {
      expect(errorPaths({ ...base, name })).toEqual(["name"]);
    }
  });

  it("validates version", () => {
    accepted({ ...base, version: "0.10.200" });
    for (const version of [
      "1",
      "1.0",
      "1.0.0.0",
      "v1.0.0",
      "01.0.0",
      "1.0.0-beta",
      "",
      undefined,
    ]) {
      expect(errorPaths({ ...base, version })).toEqual(["version"]);
    }
  });

  it("validates author", () => {
    accepted({ ...base, author: "x".repeat(60) });
    for (const author of ["", "x".repeat(61), undefined]) {
      expect(errorPaths({ ...base, author })).toEqual(["author"]);
    }
  });

  it("validates description", () => {
    accepted({ ...base, description: "x".repeat(280) });
    accepted(base);
    expect(errorPaths({ ...base, description: "x".repeat(281) })).toEqual(["description"]);
  });

  it("validates license", () => {
    expect(accepted({ ...base, license: "MIT" }).license).toBe("MIT");
    expect(errorPaths({ ...base, license: 3 })).toEqual(["license"]);
    expect(errorPaths({ ...base, license: "" })).toEqual(["license"]);
  });
});

describe("render", () => {
  it("fills defaults", () => {
    expect(accepted(base).render).toEqual({
      fps: 30,
      fontSize: 16,
      background: "#000000",
      foreground: "#ffffff",
    });
    expect(accepted({ ...base, render: {} }).render.fps).toBe(30);
  });

  it("keeps cols optional", () => {
    expect(accepted(base).render.cols).toBeUndefined();
    expect(accepted({ ...base, render: { cols: 80 } }).render.cols).toBe(80);
  });

  it("validates fps", () => {
    for (const fps of [1, 60]) accepted({ ...base, render: { fps } });
    for (const fps of [0, 61, 30.5, "30"]) {
      expect(errorPaths({ ...base, render: { fps } })).toEqual(["render.fps"]);
    }
  });

  it("validates fontSize", () => {
    for (const fontSize of [8, 12.5, 48]) accepted({ ...base, render: { fontSize } });
    for (const fontSize of [7.9, 48.1, "16"]) {
      expect(errorPaths({ ...base, render: { fontSize } })).toEqual(["render.fontSize"]);
    }
  });

  it("validates cols", () => {
    for (const cols of [20, 400]) accepted({ ...base, render: { cols } });
    for (const cols of [19, 401, 80.5]) {
      expect(errorPaths({ ...base, render: { cols } })).toEqual(["render.cols"]);
    }
  });

  it("validates background and foreground", () => {
    const render = { background: "#abc", foreground: "#A1B2C3" };
    expect(accepted({ ...base, render }).render).toMatchObject(render);
    for (const key of ["background", "foreground"]) {
      for (const value of ["red", "#12", "123456", 0x123456]) {
        expect(errorPaths({ ...base, render: { [key]: value } })).toEqual([`render.${key}`]);
      }
    }
  });

  it("leaves glow unset when it is missing", () => {
    expect(accepted(base).render.glow).toBeUndefined();
  });

  it("validates glow", () => {
    for (const glow of [0, 0.5, 1]) {
      expect(accepted({ ...base, render: { glow } }).render.glow).toBe(glow);
    }
    for (const glow of [-0.01, 1.01, Number.POSITIVE_INFINITY, Number.NaN, "0.5", null]) {
      expect(errorPaths({ ...base, render: { glow } })).toEqual(["render.glow"]);
    }
  });

  it("rejects a non-object render", () => {
    expect(errorPaths({ ...base, render: 3 })).toEqual(["render"]);
  });
});

describe("params", () => {
  it("defaults to no params", () => {
    expect(accepted(base).params).toEqual({});
  });

  it("accepts up to 16 params and rejects 17", () => {
    const make = (n: number) =>
      Object.fromEntries(
        Array.from({ length: n }, (_, i) => [
          `p${i}`,
          { type: "boolean", label: "L", default: true },
        ]),
      );
    accepted({ ...base, params: make(16) });
    expect(errorPaths({ ...base, params: make(17) })).toEqual(["params"]);
  });

  it("validates param keys and names the key in the path", () => {
    const param = { type: "boolean", label: "L", default: true };
    accepted({ ...base, params: { a: param, A1b2: param, [`a${"b".repeat(31)}`]: param } });
    for (const key of ["1a", "a-b", "a_b", "", `a${"b".repeat(32)}`]) {
      const result = parse({ params: { [key]: param } });
      assert(!result.ok);
      expect(result.error).toHaveLength(1);
      expect(result.error[0]?.path).toBe(`params.${key}`);
      expect(result.error[0]?.message).toContain("^[a-zA-Z]");
    }
  });

  it("rejects a non-object params", () => {
    expect(errorPaths({ ...base, params: [] })).toEqual(["params"]);
  });

  it("rejects an unknown param type", () => {
    const paths = errorPaths({ ...base, params: { a: { type: "vec3", label: "L", default: 1 } } });
    expect(paths).toEqual(["params.a.type"]);
  });

  it("requires label up to 40 characters", () => {
    const p = (label: unknown) => ({ a: { type: "boolean", label, default: true } });
    accepted({ ...base, params: p("x".repeat(40)) });
    for (const label of ["", "x".repeat(41), undefined]) {
      expect(errorPaths({ ...base, params: p(label) })).toEqual(["params.a.label"]);
    }
  });

  it("limits param description to 140 characters", () => {
    const p = (description: string) => ({
      a: { type: "boolean", label: "L", default: true, description },
    });
    accepted({ ...base, params: p("x".repeat(140)) });
    expect(errorPaths({ ...base, params: p("x".repeat(141)) })).toEqual(["params.a.description"]);
  });

  it("defaults restart to false", () => {
    const params = { a: { type: "boolean", label: "L", default: true } };
    expect(accepted({ ...base, params }).params.a?.restart).toBe(false);
    const restarting = { a: { ...params.a, restart: true } };
    expect(accepted({ ...base, params: restarting }).params.a?.restart).toBe(true);
    expect(errorPaths({ ...base, params: { a: { ...params.a, restart: "yes" } } })).toEqual([
      "params.a.restart",
    ]);
  });
});

describe("number params", () => {
  const p = (extra: Record<string, unknown>) => ({ params: { s: { ...speed, ...extra } } });

  it("accepts defaults on the limits", () => {
    accepted({ ...base, ...p({ default: 0.1 }) });
    accepted({ ...base, ...p({ default: 3 }) });
  });

  it("rejects a default outside min and max", () => {
    for (const value of [0.09, 3.1]) {
      expect(errorPaths({ ...base, ...p({ default: value }) })).toEqual(["params.s.default"]);
    }
  });

  it("rejects a default of the wrong type", () => {
    expect(errorPaths({ ...base, ...p({ default: "1" }) })).toEqual(["params.s.default"]);
  });

  it("requires min and max", () => {
    expect(errorPaths({ ...base, ...p({ min: undefined }) })).toContain("params.s.min");
    expect(errorPaths({ ...base, ...p({ max: undefined }) })).toContain("params.s.max");
  });

  it("rejects min greater than max", () => {
    expect(errorPaths({ ...base, ...p({ min: 5, max: 1, default: 3 }) })).toContain("params.s.max");
  });

  it("keeps step optional but positive", () => {
    accepted({ ...base, ...p({ step: undefined }) });
    expect(errorPaths({ ...base, ...p({ step: 0 }) })).toEqual(["params.s.step"]);
    expect(errorPaths({ ...base, ...p({ step: "1" }) })).toEqual(["params.s.step"]);
  });
});

describe("boolean params", () => {
  const p = (value: unknown) => ({
    params: { t: { type: "boolean", label: "T", default: value } },
  });

  it("accepts boolean defaults", () => {
    accepted({ ...base, ...p(false) });
  });

  it("rejects other defaults", () => {
    for (const value of [1, "true", undefined]) {
      expect(errorPaths({ ...base, ...p(value) })).toEqual(["params.t.default"]);
    }
  });
});

describe("color params", () => {
  const p = (value: unknown) => ({ params: { c: { type: "color", label: "C", default: value } } });

  it("keeps the color as a string", () => {
    expect(accepted({ ...base, ...p("#7fd4ff") }).params.c?.default).toBe("#7fd4ff");
  });

  it("rejects invalid colors", () => {
    for (const value of ["red", "#12", 0x7fd4ff, undefined]) {
      expect(errorPaths({ ...base, ...p(value) })).toEqual(["params.c.default"]);
    }
  });
});

describe("select params", () => {
  const p = (extra: Record<string, unknown>) => ({
    params: { s: { type: "select", label: "S", options: ["a", "b"], default: "a", ...extra } },
  });

  it("accepts a default in options", () => {
    accepted({ ...base, ...p({ default: "b" }) });
  });

  it("rejects a default outside options", () => {
    expect(errorPaths({ ...base, ...p({ default: "c" }) })).toEqual(["params.s.default"]);
    expect(errorPaths({ ...base, ...p({ default: 1 }) })).toEqual(["params.s.default"]);
  });

  it("requires 2 to 16 string options", () => {
    const sixteen = Array.from({ length: 16 }, (_, i) => `o${i}`);
    accepted({ ...base, ...p({ options: sixteen, default: "o0" }) });
    expect(errorPaths({ ...base, ...p({ options: ["a"] }) })).toEqual(["params.s.options"]);
    expect(errorPaths({ ...base, ...p({ options: [...sixteen, "x"], default: "o0" }) })).toEqual([
      "params.s.options",
    ]);
    expect(errorPaths({ ...base, ...p({ options: undefined }) })).toContain("params.s.options");
    expect(errorPaths({ ...base, ...p({ options: ["a", 1] }) })).toContain("params.s.options.1");
  });
});

describe("spec examples", () => {
  const plasma = {
    apiVersion: 1,
    id: "plasma",
    name: "Plasma",
    version: "1.0.0",
    author: "Oleh Wallpapers",
    params: {
      speed: { type: "number", label: "Velocidade", min: 0.1, max: 3, step: 0.1, default: 1 },
      scale: { type: "number", label: "Escala", min: 0.02, max: 0.3, step: 0.01, default: 0.1 },
    },
  };
  const rain = {
    apiVersion: 1,
    id: "rain",
    name: "Rain",
    version: "1.0.0",
    author: "Oleh Wallpapers",
    render: { background: "#05070a" },
    params: {
      speed: { type: "number", label: "Velocidade", min: 0.2, max: 4, step: 0.1, default: 1 },
      tint: { type: "color", label: "Cor", default: "#7fd4ff" },
    },
  };
  const full = {
    apiVersion: 1,
    id: "rain",
    name: "Rain",
    version: "1.0.0",
    author: "Seu Nome",
    description: "Chuva caindo em colunas.",
    license: "MIT",
    render: { fps: 30, fontSize: 16, background: "#05070a", foreground: "#c8d3e0" },
    params: {
      speed: { type: "number", label: "Velocidade", min: 0.1, max: 3, step: 0.1, default: 1 },
      tint: { type: "color", label: "Cor", default: "#7fd4ff" },
      trails: { type: "boolean", label: "Rastro", default: true },
      style: {
        type: "select",
        label: "Estilo",
        options: ["thin", "heavy"],
        default: "thin",
        restart: true,
      },
    },
  };

  it("accepts the plasma example with defaults", () => {
    const manifest = accepted(plasma);
    expect(manifest.render).toEqual({
      fps: 30,
      fontSize: 16,
      background: "#000000",
      foreground: "#ffffff",
    });
    expect(Object.keys(manifest.params)).toEqual(["speed", "scale"]);
    expect(manifest.params.speed?.restart).toBe(false);
  });

  it("accepts the rain example with defaults", () => {
    const manifest = accepted(rain);
    expect(manifest.render).toEqual({
      fps: 30,
      fontSize: 16,
      background: "#05070a",
      foreground: "#ffffff",
    });
  });

  it("accepts the full example", () => {
    const manifest = accepted(full);
    expect(manifest.params.style?.restart).toBe(true);
    expect(manifest.params.trails?.restart).toBe(false);
  });
});

describe("independent checks", () => {
  const withParam = (param: Record<string, unknown>) => ({ ...base, params: { a: param } });

  it("reports a bad color default next to a missing label", () => {
    const paths = errorPaths(withParam({ type: "color", default: "red" }));
    expect(paths.sort()).toEqual(["params.a.default", "params.a.label"]);
  });

  it("reports a select default outside options next to a missing label", () => {
    const paths = errorPaths(withParam({ type: "select", options: ["a", "b"], default: "c" }));
    expect(paths.sort()).toEqual(["params.a.default", "params.a.label"]);
  });

  it("reports min greater than max next to a missing label", () => {
    const paths = errorPaths(withParam({ type: "number", min: 5, max: 1, default: 3 }));
    expect(paths).toContain("params.a.max");
    expect(paths).toContain("params.a.label");
  });

  it("counts params with an invalid key toward the limit", () => {
    const param = { type: "boolean", label: "L", default: true };
    const params = Object.fromEntries(Array.from({ length: 17 }, (_, i) => [`p_${i}`, param]));
    const paths = errorPaths({ ...base, params });
    expect(paths).toContain("params");
    expect(paths).toContain("params.p_0");
  });

  it("limits the errors of a manifest with a huge number of params", () => {
    const params = Object.fromEntries(Array.from({ length: 200_000 }, (_, i) => [`k${i}`, 1]));
    const paths = errorPaths({ ...base, params });
    expect(paths).toContain("params");
    expect(paths.length).toBeLessThanOrEqual(17);
  });

  it("limits the errors of a select with a huge number of options", () => {
    const options = new Array(1_000_000).fill(1);
    const paths = errorPaths(withParam({ type: "select", label: "L", options, default: "a" }));
    expect(paths).toEqual(["params.a.options"]);
  });

  it("reports the 16 params limit next to an invalid param", () => {
    const params: Record<string, unknown> = Object.fromEntries(
      Array.from({ length: 17 }, (_, i) => [
        `p${i}`,
        { type: "boolean", label: "L", default: true },
      ]),
    );
    params.p0 = { type: "boolean", label: "L", default: "no" };
    expect(errorPaths({ ...base, params }).sort()).toEqual(["params", "params.p0.default"]);
  });

  it("does not report a default when the field it depends on is invalid", () => {
    const paths = errorPaths(
      withParam({ type: "select", label: "L", options: "ab", default: "a" }),
    );
    expect(paths).toEqual(["params.a.options"]);
  });
});

describe("__proto__ param key", () => {
  it("rejects it with the key rule", () => {
    const result = parseManifest(
      JSON.parse(
        '{"apiVersion":1,"id":"rain","name":"Rain","version":"1.0.0","author":"Me","params":{"__proto__":5}}',
      ),
    );
    assert(!result.ok);
    expect(result.error).toHaveLength(1);
    expect(result.error[0]?.path).toBe("params.__proto__");
    expect(result.error[0]?.message).toContain("^[a-zA-Z]");
  });
});
