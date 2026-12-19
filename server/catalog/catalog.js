import taxonomy from "./service-taxonomy.json" with { type: "json" };
import legacyCatalog from "./customer-specialties.json" with { type: "json" };
import servicePhotos from "./service-photos.json" with { type: "json" };
import { services as demoServices } from "./demo-catalog.js";

export const categories = [
  { id: "all", name: "همه خدمات", icon: "LayoutGrid" },
  ...taxonomy.groups.map(({ id, name, icon, subcategories }) => ({
    id,
    name,
    icon,
    subcategories: subcategories.map(({ id, name, icon, specialties }) => ({
      id,
      name,
      icon,
      count: specialties.length,
    })),
  })),
];

const demoById = new Map(demoServices.map((service) => [service.id, service]));
export const services = taxonomy.groups.flatMap((group) =>
  group.subcategories.flatMap((sub) =>
    sub.specialties.map(({ id, name }) => {
      const demo = demoById.get(id);
      const photo = servicePhotos[id];
      return {
        price: null,
        rating: null,
        reviews: null,
        duration: "با هماهنگی",
        unit: "درخواست",
        includes: [
          "بررسی شرح درخواست و شرایط انجام کار",
          "توافق درباره زمان و هزینه پیش از شروع",
        ],
        excludes: [
          "هزینه خدمات و لوازم، پس از مشخص‌شدن جزئیات کار تعیین می‌شود.",
        ],
        ...demo,
        rating: null,
        reviews: null,
        id,
        category: group.id,
        subcategory: sub.id,
        name,
        summary: demo?.summary || sub.name,
        image: photo ? `services/${id}` : null,
        ...(photo?.author && { photoCredit: photo }),
        icon: demo?.icon || sub.icon,
        pricingPending: !demo,
      };
    }),
  ),
);

// Orders created before the taxonomy change still carry the original service IDs.
const serviceNames = new Map(
  legacyCatalog.groups.flatMap((group) =>
    group.specialties.map(({ id, name }) => [id, name]),
  ),
);
for (const { id, name } of services) serviceNames.set(id, name);
export const serviceName = (id) => serviceNames.get(id);

export const specialtySource = {
  file: taxonomy.source,
  categoryCount: taxonomy.groups.length,
  subcategoryCount: taxonomy.groups.reduce(
    (count, group) => count + group.subcategories.length,
    0,
  ),
  specialtyCount: services.length,
};
