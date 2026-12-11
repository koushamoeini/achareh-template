import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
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
      "/api/saved-services": "http://127.0.0.1:8000",
      "/api": "http://127.0.0.1:3001",
    },
  },
});
