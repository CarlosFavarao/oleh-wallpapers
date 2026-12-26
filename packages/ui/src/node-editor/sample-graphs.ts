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

export const ERROR_GRAPH = {
  graphVersion: 1,
  nodes: [
    { id: "cell", type: "cell", position: { x: 0, y: 0 } },
    { id: "tint", type: "param", position: { x: 0, y: 220 }, values: { name: "missing" } },
    { id: "wave", type: "sin", position: { x: 240, y: 20 } },
    { id: "pick", type: "mixColor", position: { x: 240, y: 200 } },
    { id: "out", type: "output", position: { x: 520, y: 80 } },
  ],
  edges: [
    { from: { node: "cell", port: "u" }, to: { node: "wave", port: "x" } },
    { from: { node: "cell", port: "v" }, to: { node: "out", port: "char" } },
    { from: { node: "tint", port: "value" }, to: { node: "pick", port: "a" } },
    { from: { node: "pick", port: "value" }, to: { node: "out", port: "fg" } },
  ],
};

export const SPRITE_GRAPH = {
  graphVersion: 1,
  nodes: [
    { id: "cell", type: "cell", position: { x: 0, y: 0 } },
    { id: "time", type: "time", position: { x: 0, y: 200 } },
    { id: "slide", type: "mod", position: { x: 220, y: 200 }, values: { b: 40 } },
    {
      id: "ship",
      type: "sprite",
      position: { x: 460, y: 40 },
      values: { art: " /\\ \n/__\\\n |  |" },
    },
    { id: "glow", type: "gradient", position: { x: 460, y: 280 } },
    { id: "out", type: "output", position: { x: 740, y: 120 } },
  ],
  edges: [
    { from: { node: "cell", port: "x" }, to: { node: "ship", port: "x" } },
    { from: { node: "cell", port: "y" }, to: { node: "ship", port: "y" } },
    { from: { node: "time", port: "time" }, to: { node: "slide", port: "a" } },
    { from: { node: "slide", port: "value" }, to: { node: "glow", port: "t" } },
    { from: { node: "ship", port: "char" }, to: { node: "out", port: "char" } },
    { from: { node: "glow", port: "value" }, to: { node: "out", port: "fg" } },
  ],
};

export const FISH_SCENE_GRAPH = {
  graphVersion: 2,
  nodes: [
    { id: "speed", type: "number", position: { x: 0, y: 0 }, values: { value: 30 } },
    { id: "swim", type: "pingpong", position: { x: 220, y: 0 }, values: { to: 60 } },
    { id: "bob", type: "wave", position: { x: 220, y: 160 }, values: { center: 10 } },
    {
      id: "body",
      type: "spriteLayer",
      position: { x: 440, y: 0 },
      values: { art: "><>" },
    },
    { id: "snow", type: "particles", position: { x: 440, y: 200 } },
    { id: "backdrop", type: "fill", position: { x: 440, y: 400 } },
    { id: "scene", type: "scene", position: { x: 700, y: 0 } },
  ],
  edges: [
    { from: { node: "speed", port: "value" }, to: { node: "swim", port: "period" } },
    { from: { node: "swim", port: "value" }, to: { node: "body", port: "x" } },
    { from: { node: "swim", port: "back" }, to: { node: "body", port: "flip" } },
    { from: { node: "swim", port: "back" }, to: { node: "snow", port: "speed" } },
    { from: { node: "bob", port: "value" }, to: { node: "body", port: "y" } },
    { from: { node: "backdrop", port: "layer" }, to: { node: "scene", port: "layer1" } },
    { from: { node: "body", port: "layer" }, to: { node: "scene", port: "layer2" } },
    { from: { node: "snow", port: "layer" }, to: { node: "scene", port: "layer3" } },
  ],
};
