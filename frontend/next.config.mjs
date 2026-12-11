import { previewOrigins } from "../shared/preview-origins.js";

const { backend, catalog, django } = previewOrigins();

export default {
  agentRules: false,
  experimental: { agentUpgrade: false },
  env: { NEXT_PUBLIC_MAP_WORKER_URL: "/assets/maplibre-worker.mjs" },
  async rewrites() {
    return [
      { source: "/api/blog/:path*", destination: `${django}/api/blog/:path*` },
      { source: "/api/admin/blog/:path*", destination: `${django}/api/admin/blog/:path*` },
      { source: "/api/services", destination: `${catalog}/api/services` },
      {
        source: "/api/admin/services/:path*",
        destination: `${django}/api/admin/services/:path*`,
      },
      {
        source: "/api/saved-services/:path*",
        destination: `${django}/api/saved-services/:path*`,
      },
      { source: "/api/:path*", destination: `${backend}/api/:path*` },
    ];
  },
};
