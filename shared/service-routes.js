const categorySlugs = {
  clean: "cleaning",
  repair: "appliance-repair",
  install: "plumbing",
  decor: "painting-and-decor",
  move: "moving",
};
export const servicePath = (id) => `/service/${id}`;
export const categoryPath = (id = "all") =>
  id === "all"
    ? "/services"
    : `/services/${Object.hasOwn(categorySlugs, id) ? categorySlugs[id] : id}`;
export const categoryIdForSlug = (categories, slug) =>
  categories.find(
    (category) => categoryPath(category.id) === `/services/${slug}`,
  )?.id;

export function findService(services, routeId) {
  const id = routeId === "building-painting" ? "decor-61a95b9e73" : routeId;
  return services.find((service) => service.id === id);
}
