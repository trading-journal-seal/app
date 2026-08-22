import { defineConfig } from "vite";

/**
 * One HTML file, one JS chunk, no hashed names — `inline.mjs` folds the
 * script into the page afterwards so the built reader is a single
 * self-contained file. That file is what gets pinned by content hash:
 * its address then *is* the guarantee of which code runs.
 */
export default defineConfig({
  build: {
    target: "es2020",
    assetsInlineLimit: 100_000_000,
    cssCodeSplit: false,
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
        entryFileNames: "reader.js",
        assetFileNames: "[name][extname]",
      },
    },
  },
});
