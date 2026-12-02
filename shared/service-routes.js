const formerCategories = new Map(
  Object.entries({
    hvac: "heating-cooling",
    install: "plumbing",
    decor: "interior-design",
    "painting-and-decor": "painting",
    clean: "cleaning",
    carpentry: "woodwork",
    assembly: "building-systems",
    move: "moving",
    doors: "glazing",
    security: "safety",
    garden: "gardening",
    construction: "civil-engineering",
    handyman: "building-systems",
    digital: "business",
    mobile: "mobile-repair",
    computer: "computer-repair",
    "auto-repair": "automotive",
    "car-wash": "auto-detailing",
    "auto-accessories": "automotive",
    "motorcycle-repair": "auto-mechanics",
  }),
);

export const servicePath = (id) => `/service/${id}`;
export const categoryPath = (id = "all") =>
  id === "all" ? "/services" : `/services/${id}`;

export const catalogCategories = (categories) =>
  categories.flatMap((category) => [
    category,
    ...(category.subcategories || []),
  ]);

export const categoryIdForSlug = (categories, slug) => {
  const id = formerCategories.get(slug) || slug;
  return catalogCategories(categories).find(
    (category) => category.id === id && id !== "all",
  )?.id;
};

export const matchesCategory = (service, id) =>
  id === "all" || service.category === id || service.subcategory === id;

export function findService(services, routeId) {
  const id = routeId === "building-painting" ? "decor-61a95b9e73" : routeId;
  return services.find((service) => service.id === id);
}
export const catalogPageSize = 24;
