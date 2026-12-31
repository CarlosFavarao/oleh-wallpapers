import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin, type Rollup } from "vite";
import { EDITOR_ASSETS_META } from "../../packages/ui/src/studio/prefetch-editor.ts";
import { cspPlugin } from "./csp.ts";

function editorAssets(bundle: Rollup.OutputBundle): string[] {
  const runtime = Object.values(bundle).find(
    (output): output is Rollup.OutputChunk =>
      output.type === "chunk" &&
      output.isDynamicEntry &&
      (output.facadeModuleId?.endsWith("/code-editor/monaco-runtime.ts") ?? false),
  );
  if (!runtime) throw new Error("the build has no monaco-runtime chunk to prefetch");
  const shared = runtime.imports.filter((file) => {
    const imported = bundle[file];
    return !(imported?.type === "chunk" && imported.isEntry);
  });
  return [runtime.fileName, ...shared, ...(runtime.viteMetadata?.importedCss ?? [])];
}

function editorPrefetchPlugin(): Plugin {
  let base = "/";
  return {
    name: "oleh-editor-prefetch",
    apply: "build",
    configResolved(config) {
      base = config.base;
    },
    transformIndexHtml: {
      order: "post",
      handler(_html, context) {
        if (!context.bundle) return;
        const hrefs = editorAssets(context.bundle).map((file) => `${base}${file}`);
        return [
          {
            tag: "meta",
            attrs: { name: EDITOR_ASSETS_META, content: hrefs.join(" ") },
            injectTo: "head",
          },
        ];
      },
    },
  };
}

export default defineConfig({
  plugins: [react(), cspPlugin(), editorPrefetchPlugin()],
  build: {
    assetsInlineLimit: (file) => (/\.(woff2?|ttf)$/.test(file) ? false : undefined),
  },
  server: { port: 5173, strictPort: true },
});
