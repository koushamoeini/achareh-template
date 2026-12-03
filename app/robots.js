import { origin, indexable } from "./catalog-data";

export default function robots() {
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/api/" },
    ...(indexable && { sitemap: origin + "/sitemap.xml" }),
  };
}
