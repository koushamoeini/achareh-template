import { publicPaths } from "../../shared/seo";
import { getCatalog, indexable, origin } from "./catalog-data";

export default async function sitemap() {
  if (!indexable) return [];
  return publicPaths(await getCatalog()).map((path) => ({
    url: origin + path,
  }));
}
