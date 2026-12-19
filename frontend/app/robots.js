import { origin, indexable } from "./_data/catalog-data";
import { privatePaths } from "../../shared/site-routes";

export default function robots() {
  return {
    rules: {
      userAgent: "*",
      ...(indexable
        ? { allow: "/", disallow: privatePaths }
        : { disallow: "/" }),
    },
    ...(indexable && { sitemap: origin + "/sitemap.xml" }),
  };
}
