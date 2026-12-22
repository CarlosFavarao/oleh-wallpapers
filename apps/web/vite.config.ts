import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { cspPlugin } from "./csp.ts";

export default defineConfig({
  plugins: [react(), cspPlugin()],
  build: {
    assetsInlineLimit: (file) => (/\.(woff2?|ttf)$/.test(file) ? false : undefined),
  },
  server: { port: 5173, strictPort: true },
});
