import { describe, expect, it } from "vitest";
import type { Manifest } from "../manifest/manifest";
import {
  buildGraph,
  compileOrThrow,
  DEMO_PARAMS,
  loadMain,
  makeCell,
  makeContext,
  manifestWith,
  runGraph,
} from "./compile-test-helpers";

const DOLLAR = "$";
const HOSTILE = `\`${DOLLAR}{x}*/</script>\u2028\u2029"'\\\\u0041//`;

describe("compiled code treats node text as data", () => {
  it("keeps every ramp character", async () => {
    const chars = [...HOSTILE];
    const graph = buildGraph(
      { n: ["number", { value: 1 }], ramp: ["ramp", { chars: HOSTILE }], out: ["output"] },
      [
        ["n.value", "ramp.t"],
        ["ramp.value", "out.char"],
      ],
    );
    const code = compileOrThrow(graph);
    expect(code).not.toContain("</script>");
    expect(code).not.toContain("\u2028");
    expect(code).not.toContain("\u2029");
    for (let index = 0; index < chars.length; index++) {
      const at = buildGraph(
        {
          n: ["number", { value: index / (chars.length - 1) }],
          ramp: ["ramp", { chars: HOSTILE }],
          out: ["output"],
        },
        [
          ["n.value", "ramp.t"],
          ["ramp.value", "out.char"],
        ],
      );
      expect(await runGraph(at)).toEqual({ char: chars[index] });
    }
  });

  it("keeps every sprite character", async () => {
    const art = `${HOSTILE}\n\`${DOLLAR}{y}`;
    const graph = buildGraph({ sprite: ["sprite", { art }], out: ["output"] }, [
      ["sprite.char", "out.char"],
    ]);
    const rows = art.split("\n").map((line) => [...line]);
    for (const [y, row] of rows.entries()) {
      for (const [x, expected] of row.entries()) {
        expect(await runGraph(graph, { cell: { x, y } })).toEqual({ char: expected });
      }
    }
  });

  it("keeps select options as strings", async () => {
    const options = [`${DOLLAR}{a}`, "*/</script>", "\u2028", 'q"\\'];
    const manifest = manifestWith({
      mode: { type: "select", label: "Mode", options, default: options[0] },
    });
    const graph = buildGraph(
      {
        mode: ["param", { name: "mode" }],
        third: ["divide", { b: 3 }],
        ramp: ["ramp", { chars: "0123" }],
        out: ["output"],
      },
      [
        ["mode.value", "third.a"],
        ["third.value", "ramp.t"],
        ["ramp.value", "out.char"],
      ],
    );
    const main = await loadMain(compileOrThrow(graph, manifest));
    for (const [index, option] of options.entries()) {
      const result = main(makeCell(), makeContext({ params: { mode: option } }));
      expect(result).toEqual({ char: String(index) });
    }
  });

  it("keeps hostile parameter names inside the property lookup", async () => {
    const name = `a\`${DOLLAR}{x}*/</script>\u2028"'\n\\`;
    const base = manifestWith(DEMO_PARAMS);
    const manifest: Manifest = {
      ...base,
      params: {
        [name]: { type: "number", label: "Hostile", min: 0, max: 1, default: 0.5, restart: false },
      },
    };
    const graph = buildGraph(
      {
        param: ["param", { name }],
        plus: ["add"],
        ramp: ["ramp"],
        out: ["output"],
      },
      [
        ["param.value", "plus.a"],
        ["plus.value", "ramp.t"],
        ["ramp.value", "out.char"],
      ],
    );
    const code = compileOrThrow(graph, manifest);
    const main = await loadMain(code);
    expect(main(makeCell(), makeContext({ params: { [name]: 1 } }))).toEqual({ char: "@" });
    expect(code).not.toContain("</script>");
  });
});
