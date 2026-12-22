import { defineConfig } from "vite";

// Vite builds the page into dist/; Wrangler serves dist/ as static assets next to the Worker.
export default defineConfig({
  build: { outDir: "dist", emptyOutDir: true },
});
