import { defineConfig } from "vite-plus";
import { characterRoutePaths } from "../src/web/navigation";

export default defineConfig({
  base: "/labatar/",
  build: {
    outDir: "../web-dist",
    emptyOutDir: true,
  },
  plugins: [
    {
      name: "character-route-entries",
      apply: "build",
      generateBundle: {
        order: "post",
        handler(_, bundle) {
          const entry = bundle["index.html"];
          if (entry?.type !== "asset") this.error("Missing web entry HTML");

          // GitHub Pages can serve each route directly as a directory index.
          for (const path of characterRoutePaths) {
            this.emitFile({ type: "asset", fileName: `${path}/index.html`, source: entry.source });
          }
        },
      },
    },
  ],
});
