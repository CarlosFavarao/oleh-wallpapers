import { describe, expect, it } from "vitest";
import { highlight, splitLines } from "./highlight";

function kinds(language: string, text: string) {
  return highlight(language, splitLines(text)).map((line) =>
    line.map((span) => `${span.kind}:${span.text}`),
  );
}

describe("highlight", () => {
  it("colors the api objects, calls and keywords of a wallpaper", () => {
    expect(kinds("wallpaper-js", "const v = Math.sin(ctx.time);")).toEqual([
      [
        "keyword:const",
        "plain: v = ",
        "type:Math",
        "plain:.",
        "function:sin",
        "plain:(",
        "type:ctx",
        "plain:.time);",
      ],
    ]);
  });

  it("carries a block comment and a template string across lines", () => {
    expect(kinds("wallpaper-js", `/* a\nb */ x\n\`t \${n}\nu\``)).toEqual([
      ["comment:/* a"],
      ["comment:b */", "plain: x"],
      ["string:`t ", `plain:\${n}`],
      ["string:u`"],
    ]);
  });

  it("tells json keys from values", () => {
    expect(kinds("json", '{ "fps": 30, "on": true, "name": "a" }')).toEqual([
      [
        "plain:{ ",
        'type:"fps"',
        "plain:: ",
        "number:30",
        "plain:, ",
        'type:"on"',
        "plain:: ",
        "keyword:true",
        "plain:, ",
        'type:"name"',
        "plain:: ",
        'string:"a"',
        "plain: }",
      ],
    ]);
  });

  it("splits windows and unix line endings alike", () => {
    expect(kinds("text", "a\r\nb\nc")).toEqual([["plain:a"], ["plain:b"], ["plain:c"]]);
  });
});
