import manifest from "./catalog/launch-catalog.json" with { type: "json" };

const servicesBySlug = new Map(
  manifest.services.map((service) => [service.slug, service]),
);
const servicesById = new Map(
  manifest.services.map((service) => [service.id, service]),
);
const categoryAliases = new Map(
  Object.entries({
    installations: "facilities",
    moving: "transport",
    automotive: "auto",
    "auto-repair": "car-repair",
    "motorcycle-repair": "motorcycle-repair",
    "painting-and-decor": "house-painting",
    decor: "interior-decoration",
    clean: "cleaning",
    digital: "business",
    construction: "civil-construction",
    install: "plumbing",
    garden: "gardening",
    doors: "glass-framing",
    security: "safety-security",
    handyman: "building-facilities",
  }),
);

const categoryPaths = new Map();
for (const category of manifest.categories) {
  categoryPaths.set(category.id, `/category/${category.id}/`);
  for (const sub of category.subcategories) {
    categoryPaths.set(sub.id, `/category/${category.id}/${sub.id}/`);
    for (const oldId of sub.legacyIds)
      if (!categoryAliases.has(oldId)) categoryAliases.set(oldId, sub.id);
  }
}

export const citySlug = "tehran";
export const serviceDefinition = (id, services) =>
  services
    ? services.find((row) => row.slug === id) ||
      services.find((row) => row.id === id || row.aliases?.includes(id))
    : servicesBySlug.get(id) || servicesById.get(id);
export const servicePath = (id, city) =>
  `/services/${typeof id === "object" ? id.slug || serviceDefinition(id.id)?.slug || id.id : serviceDefinition(id)?.slug || id}/${city ? city + "/" : ""}`;
export const requestPath = (service) =>
  `/request/${service.slug || serviceDefinition(service.id)?.slug || service.id}/`;
export const categoryPath = (id = "all") =>
  categoryPaths.get(id) ||
  categoryPaths.get(categoryAliases.get(id)) ||
  "/category/";
export const legacyCategoryPath = (id) =>
  categoryPath(id === "moving" ? "transport" : id);
export const catalogCategories = (categories) =>
  categories.flatMap((category) => [
    category,
    ...(category.subcategories || []),
  ]);
export const categoryIdForSlug = (categories, slug) => {
  const valid = catalogCategories(categories);
  return (
    valid.find(({ id }) => id === slug)?.id ||
    valid.find(({ id }) => id === categoryAliases.get(slug))?.id
  );
};
export const matchesCategory = (service, id) =>
  id === "all" ||
  [id, categoryAliases.get(id)].some(
    (key) => key && (service.category === key || service.subcategory === key),
  );
export function findService(services, id) {
  return (
    serviceDefinition(id, services) ||
    services.find((service) => service.id === serviceDefinition(id)?.id)
  );
}

export function launchCatalog(catalog) {
  if (catalog.catalogVersion === "launch") return catalog;
  const details = new Map(
    catalog.services.map((service) => [service.id, service]),
  );
  const services = manifest.services.flatMap((service) => {
    const current = details.get(service.id);
    if (!current || !service.active || current.active === false) return [];
    return [
      {
        ...current,
        ...service,
        general_indexable: current.general_indexable === true,
        city_indexable: current.city_indexable === true,
      },
    ];
  });
  const counts = new Map();
  for (const { subcategory } of services)
    counts.set(subcategory, (counts.get(subcategory) || 0) + 1);
  const categories = [
    catalog.categories.find(({ id }) => id === "all") || {
      id: "all",
      name: "همه خدمات",
      icon: "LayoutGrid",
    },
    ...manifest.categories.map((group) => ({
      ...group,
      subcategories: group.subcategories.map((sub) => ({
        ...sub,
        count: counts.get(sub.id) || 0,
      })),
    })),
  ];
  return {
    ...catalog,
    categories,
    services,
    activeCities: { tehran: "تهران" },
  };
}

export const catalogPageSize = 24;
