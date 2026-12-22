import react from "@vitejs/plugin-react";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  test: {
    name: "ui-browser",
    include: ["src/**/*.browser.test.tsx"],
    setupFiles: ["./src/test-setup.ts"],
    browser: {
      enabled: true,
      headless: true,
      screenshotFailures: false,
      provider: playwright({
        launchOptions: { channel: process.platform === "win32" ? "msedge" : "chrome" },
      }),
      instances: [{ browser: "chromium" }],
    },
  },
});
