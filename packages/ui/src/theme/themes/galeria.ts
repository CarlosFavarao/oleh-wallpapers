import type { Theme } from "../theme";

export const galeria: Theme = {
  id: "galeria",
  label: "Galeria",
  colorScheme: "dark",
  colors: {
    bg: "#13100c",
    surface: "#1b1712",
    raised: "#241f18",
    line: "#322b22",
    "line-strong": "#7a6e5d",
    text: "#efe6d6",
    "text-muted": "#988b78",
    accent: "#ff5a36",
    "on-accent": "#1a0d08",
    danger: "#ff6b81",
    success: "#7bd88f",
    stage: "#000000",
  },
  fonts: {
    display: '"Instrument Serif", Georgia, serif',
    body: '"Hanken Grotesk", "Segoe UI", sans-serif',
    mono: '"Fragment Mono", "Cascadia Mono", monospace',
  },
  shape: {
    radiusControl: "999px",
    radiusPanel: "10px",
    radiusStage: "6px",
    shadowStage:
      "0 0 0 1px #000, 0 0 0 10px #0c0a07, 0 0 0 11px #322b22, 0 40px 80px -30px rgb(0 0 0 / 0.8)",
    backdrop:
      "radial-gradient(1200px 600px at 30% -10%, rgb(255 90 54 / 0.06), transparent 60%), #13100c",
  },
  code: {
    keyword: "#ff8f6b",
    string: "#c3e88d",
    number: "#f2c879",
    type: "#9cc4ff",
    function: "#fff3e0",
    comment: "#988b78",
    plain: "#efe6d6",
  },
  loadFonts: () => import("./galeria-fonts"),
};
