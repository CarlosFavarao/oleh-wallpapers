import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

export default defineConfig({
  optimizeDeps: { include: ["@oleh-wallpapers/engine > zod", "@oleh-wallpapers/engine > fflate"] },
  test: {
    name: "wallpapers-browser",
    include: ["src/**/*.browser.test.ts"],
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
