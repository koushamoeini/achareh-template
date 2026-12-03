const backend = process.env.KHANEYAR_API_ORIGIN || "http://127.0.0.1:3001";
const catalog = process.env.KHANEYAR_CATALOG_ORIGIN || backend;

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
