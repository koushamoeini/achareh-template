// The public catalog has its own cutover switch; these routes always use Django.
export const djangoApiPaths = [
  "/api/catalog",
  "/api/blog",
  "/api/admin/blog",
  "/api/admin/services",
  "/api/saved-services",
];

function httpOrigin(value, name) {
  const url = new URL(value);
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  )
    throw new Error(
      `${name} must be an HTTP origin without credentials or a path.`,
    );
  return url.origin;
}

export function previewOrigins(env = process.env) {
  const backend = httpOrigin(
    env.KHANEYAR_API_ORIGIN || "http://127.0.0.1:3001",
    "KHANEYAR_API_ORIGIN",
  );
  return {
    backend,
    django: httpOrigin(
      env.KHANEYAR_DJANGO_ORIGIN || "http://127.0.0.1:8000",
      "KHANEYAR_DJANGO_ORIGIN",
    ),
    catalog: httpOrigin(
      env.KHANEYAR_CATALOG_ORIGIN || backend,
      "KHANEYAR_CATALOG_ORIGIN",
    ),
    site: httpOrigin(env.SITE_URL || "http://127.0.0.1:3100", "SITE_URL"),
  };
}
