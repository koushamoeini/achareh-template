const slugs = { "decor-61a95b9e73": "building-painting" };

export const servicePath = (id) =>
  `/service/${Object.hasOwn(slugs, id) ? slugs[id] : id}`;

export function findService(services, routeId) {
  return services.find(
    (service) =>
      service.id === routeId ||
      servicePath(service.id) === `/service/${routeId}`,
  );
}
