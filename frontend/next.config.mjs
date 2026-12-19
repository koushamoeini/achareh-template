import { djangoApiPaths, previewOrigins } from "../shared/preview-origins.js";

const { backend, catalog, django } = previewOrigins();

export default {
  skipTrailingSlashRedirect: true,
  agentRules: false,
  experimental: { agentUpgrade: false },
  env: { NEXT_PUBLIC_MAP_WORKER_URL: "/assets/maplibre-worker.mjs" },
  async rewrites() {
    return [
      ...djangoApiPaths.map((path) => ({
        source: `${path}/:path*`,
        destination: `${django}${path}/:path*`,
      })),
      { source: "/api/services", destination: `${catalog}/api/services` },
      { source: "/api/:path*", destination: `${backend}/api/:path*` },
    ];
  },
};
