import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  test: {
    name: "web-dom",
    environment: "jsdom",
    include: ["src/**/*.test.tsx"],
    exclude: ["**/node_modules/**", "**/*.browser.test.tsx"],
    setupFiles: ["./src/test-setup.ts"],
  },
});
