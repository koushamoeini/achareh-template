import { publicPaths } from "../../shared/seo";
import { getCatalog, indexable, origin } from "./_data/catalog-data";
import { getBlog } from "./_data/blog-data";
import { getPublicProfessionalData } from "./_data/professional-data";

export const dynamic = "force-dynamic";

export default async function sitemap() {
  if (!indexable) return [];
  const [catalog, blog, coverage] = await Promise.all([
    getCatalog(),
    getBlog(),
    getPublicProfessionalData("service-coverage"),
  ]);
  const services = new Map(
    catalog.services.map((service) => [service.slug, service]),
  );
  return [
    ...publicPaths(catalog, coverage || {}),
    ...(blog?.posts || []).map(({ slug }) => `/blog/${slug}/`),
  ].map((path) => {
    const [, section, slug, city] = path.split("/");
    const service = section === "services" ? services.get(slug) : null;
    return {
      url: origin + path,
      lastModified: city
        ? service?.city_pages?.[city]?.updated_at
        : service?.updated_at,
    };
  });
}
