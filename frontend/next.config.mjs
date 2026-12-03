import { previewOrigins } from "../shared/preview-origins.js";

const { backend, catalog } = previewOrigins();

export default {
  agentRules: false,
  experimental: { agentUpgrade: false },
  env: { NEXT_PUBLIC_MAP_WORKER_URL: "/assets/maplibre-worker.mjs" },
  async rewrites() {
    return [
      { source: "/api/services", destination: `${catalog}/api/services` },
      { source: "/api/:path*", destination: `${backend}/api/:path*` },
    ];
  },
};
