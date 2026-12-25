import react from "@vitejs/plugin-react";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  optimizeDeps: { include: ["@oleh-wallpapers/engine > fflate", "@oleh-wallpapers/engine > zod"] },
  test: {
    name: "web-browser",
    include: ["src/**/*.browser.test.tsx"],
    setupFiles: ["./src/browser-setup.ts"],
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
