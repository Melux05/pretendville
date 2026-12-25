import { defineConfig } from "vite";

// Relative base, so the site works under /pretendville/ and anywhere else.
export default defineConfig({
  base: "./",
  build: { target: "es2022", chunkSizeWarningLimit: 900 },
});
