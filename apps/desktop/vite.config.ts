import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { wallpaperDevNonce } from "./dev-csp";

export default defineConfig({
  plugins: [react(), wallpaperDevNonce()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    watch: { ignored: ["**/src-tauri/**"] },
  },
  build: {
    rolldownOptions: {
      input: {
        main: "index.html",
        wallpaper: "wallpaper.html",
      },
    },
  },
});
