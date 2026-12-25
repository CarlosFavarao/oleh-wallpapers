import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    name: "wallpapers",
    environment: "node",
    exclude: ["**/node_modules/**", "**/*.browser.test.ts"],
  },
});
