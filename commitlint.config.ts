export default {
  extends: ["@commitlint/config-conventional"],
  rules: {
    "type-enum": [
      2,
      "always",
      ["feat", "fix", "refactor", "perf", "test", "docs", "build", "ci", "chore"],
    ],
    "scope-empty": [2, "never"],
    "scope-enum": [
      2,
      "always",
      [
        "engine",
        "runtime",
        "renderer",
        "ui",
        "web",
        "desktop",
        "tauri",
        "wallpapers",
        "spec",
        "adr",
        "roadmap",
        "plans",
        "repo",
      ],
    ],
    "body-max-line-length": [2, "always", 72],
  },
};
