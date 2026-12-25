export const SPEC_EXAMPLE_GRAPH = {
  graphVersion: 1,
  nodes: [
    { id: "cell", type: "cell", position: { x: 0, y: 0 } },
    { id: "time", type: "time", position: { x: 0, y: 160 } },
    { id: "wave", type: "add", position: { x: 240, y: 80 } },
    { id: "sin", type: "sin", position: { x: 440, y: 80 } },
    {
      id: "level",
      type: "remap",
      position: { x: 640, y: 80 },
      values: { inMin: -1, inMax: 1 },
    },
    {
      id: "ramp",
      type: "ramp",
      position: { x: 840, y: 40 },
      values: { chars: " .:-=+*#%@" },
    },
    {
      id: "tint",
      type: "gradient",
      position: { x: 840, y: 160 },
      values: {
        stops: [
          { at: 0, color: "#13304a" },
          { at: 1, color: "#7fd4ff" },
        ],
      },
    },
    { id: "out", type: "output", position: { x: 1080, y: 80 } },
  ],
  edges: [
    { from: { node: "cell", port: "u" }, to: { node: "wave", port: "a" } },
    { from: { node: "time", port: "time" }, to: { node: "wave", port: "b" } },
    { from: { node: "wave", port: "value" }, to: { node: "sin", port: "x" } },
    { from: { node: "sin", port: "value" }, to: { node: "level", port: "x" } },
    { from: { node: "level", port: "value" }, to: { node: "ramp", port: "t" } },
    { from: { node: "level", port: "value" }, to: { node: "tint", port: "t" } },
    { from: { node: "ramp", port: "value" }, to: { node: "out", port: "char" } },
    { from: { node: "tint", port: "value" }, to: { node: "out", port: "fg" } },
  ],
};
