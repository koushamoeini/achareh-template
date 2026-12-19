import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { djangoApiPaths, previewOrigins } from "../shared/preview-origins.js";

const { backend, catalog, django } = previewOrigins();

export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  build: {
    outDir: fileURLToPath(new URL("../dist", import.meta.url)),
    emptyOutDir: true,
  },
  worker: { format: "es" },
  test: { environment: "jsdom", include: ["src/tests/**/*.test.jsx"] },
  plugins: [react()],
  server: {
    proxy: {
      ...Object.fromEntries(
        djangoApiPaths.map((path) => [`^${path}(?:[/?]|$)`, django]),
      ),
      "^/api/services(?:[?]|$)": catalog,
      "/api": backend,
    },
  },
});
