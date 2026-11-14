import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  worker: { format: "es" },
  test: { environment: "jsdom", include: ["src/**/*.test.jsx"] },
  plugins: [react()],
  server: { proxy: { "/api": "http://127.0.0.1:3001" } },
});
