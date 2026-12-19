import {
  categoryPath,
  citySlug,
  legacyCategoryPath,
  requestPath,
  serviceDefinition,
  servicePath,
} from "./service-routes.js";

export const privatePaths = [
  "/request/",
  "/panel/",
  "/pro/",
  "/login/",
  "/register/",
  "/search/",
  "/pros/",
  "/api/",
  "/admin/",
  "/support/",
  "/saved/",
  "/orders/",
  "/payment-result/",
];
const publicInfo = new Set([
  "about",
  "contact",
  "faq",
  "terms",
  "privacy",
  "become-a-pro",
]);
const panelTabs = new Set([
  "overview",
  "requests",
  "conversations",
  "addresses",
  "details",
  "history",
  "support",
]);
const proTabs = new Set([
  "overview",
  "requests",
  "conversations",
  "wallet",
  "profile",
  "specialties",
  "details",
  "documents",
  "history",
  "reviews",
  "support",
]);
const withQuery = (path, params) => path + (params.size ? `?${params}` : "");

export function siteRoute(route, catalog) {
  const url = new URL(route, "http://localhost");
  const parts = url.pathname.split("/").filter(Boolean);
  const [page, id, third] = parts;
  const query = new URLSearchParams(url.search);
  const slash = parts.length ? `/${parts.join("/")}/` : "/";
  const serviceFor = (key) => serviceDefinition(key, catalog?.services);
  const result = (type, path = slash, extra = {}) => ({
    type,
    path,
    query,
    ...extra,
  });
  if (!page) return result("home");
  if (page === "services" || page === "service") {
    const candidate = serviceFor(id);
    const formerCategory =
      page === "services" &&
      parts.length === 2 &&
      legacyCategoryPath(id) !== "/category/";
    const service = formerCategory && candidate?.slug !== id ? null : candidate;
    if (service?.active && (page === "services" || parts.length === 2)) {
      if (parts.length === 2)
        return result("service", servicePath(service), { service });
      if (
        parts.length !== 3 ||
        !(catalog?.activeCities
          ? Object.hasOwn(catalog.activeCities, third)
          : third === citySlug)
      )
        return result("missing");
      if (service.service_area === "national")
        return result("service", servicePath(service), { service });
      return result("cityService", servicePath(service, third), {
        service,
        city: third,
      });
    }
    if (page === "services" && parts.length <= 2 && !service) {
      const key = id || query.get("category") || "all";
      const category = legacyCategoryPath(key);
      if (id && category === "/category/") return result("missing");
      if (!query.has("q") && !query.has("nearby")) query.delete("category");
      return result(
        query.has("q") || query.has("nearby") ? "search" : "category",
        query.has("q") || query.has("nearby") ? "/search/" : category,
        {
          category:
            category.split("/").filter(Boolean).at(-1) === "category"
              ? "all"
              : category.split("/").filter(Boolean).at(-1),
        },
      );
    }
    return result("missing");
  }
  if (page === "category") {
    const category = id ? categoryPath(third || id) : "/category/";
    if (parts.length > 3 || (id && category !== slash))
      return result("missing");
    return result("category", category, { category: third || id || "all" });
  }
  if (page === "search" && !id)
    return result("search", "/search/", {
      category: query.get("category") || "all",
    });
  if (page === "blog" && !third) return result("blog", slash, { id });
  if (!id && publicInfo.has(page)) return result(page);
  if (!id && page === "help") return result("faq", "/faq/");
  if (page === "guide" && !third && ["clean", "sofa", "pricing"].includes(id))
    return result("guide", slash, { id });
  if ((page === "login" || page === "register") && !id) return result(page);
  if (page === "account" || page === "professional") {
    if (id) return result("missing");
    const role = page === "professional" ? "pro" : "panel";
    const mode = query.get("mode");
    const tab = query.get("tab");
    if (mode === "register" || mode === "login") {
      query.delete("mode");
      if (role === "pro") query.set("role", "professional");
      return result(mode, `/${mode}/`);
    }
    query.delete("tab");
    if (role === "panel" && tab === "requests")
      return result("request", "/request/", { tab });
    const section = tab === "security" ? "details" : tab;
    const valid = role === "pro" ? proTabs : panelTabs;
    return result(
      role,
      section && section !== "overview" && valid.has(section)
        ? `/${role}/${section}/`
        : `/${role}/`,
      { tab: valid.has(section) ? section : "overview" },
    );
  }
  if (page === "request" && !third) {
    const service = id && serviceFor(id);
    if (id && !service?.active) return result("missing");
    return result(
      "request",
      service ? `/request/${service.slug}/` : "/request/",
      { tab: "requests", service },
    );
  }
  if ((page === "panel" || page === "pro") && !third) {
    if (id && !(page === "panel" ? panelTabs : proTabs).has(id))
      return result("missing");
    if (page === "panel" && id === "requests")
      return result("request", "/request/", { tab: "requests" });
    return result(page, id && id !== "overview" ? slash : `/${page}/`, {
      tab: id || "overview",
    });
  }
  if (page === "pros" && id && !third && /^pro-[a-z0-9-]+$/.test(id))
    return result("pros", slash, { id });
  if (!id && ["saved", "orders", "support", "payment-result"].includes(page))
    return result(page);
  if (page === "booking" && !third && serviceFor(id)?.active) {
    const service = serviceFor(id);
    return result("request", requestPath(service), {
      tab: "requests",
      service,
    });
  }
  if (
    page === "admin" &&
    !third &&
    (!id ||
      [
        "support",
        "ads",
        "orders",
        "users",
        "services",
        "blog",
        "identity",
      ].includes(id))
  )
    return result("admin");
  return result("missing");
}

export function siteHref(route, catalog) {
  const target = siteRoute(route, catalog);
  if (target.type === "missing") return route;
  return withQuery(target.path, target.query);
}
