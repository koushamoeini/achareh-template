import { publicPaths } from "../../shared/seo";
import { getCatalog, indexable, origin } from "./catalog-data";
import { getBlog } from "./blog-data";

export default async function sitemap() {
  if (!indexable) return [];
  const [catalog, blog] = await Promise.all([getCatalog(), getBlog()]);
  return [...publicPaths(catalog), ...(blog?.posts || []).map(({ slug }) => `/blog/${slug}`)].map((path) => ({
    url: origin + path,
  }));
}
