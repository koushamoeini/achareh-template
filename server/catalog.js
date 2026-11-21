import customerCatalog from "./customer-specialties.json" with { type: "json" };
import servicePhotos from "./service-photos.json" with { type: "json" };
import { services as demoServices } from "./demo-catalog.js";
export const categories = [
  { id: "all", name: "همه خدمات", icon: "LayoutGrid" },
  ...customerCatalog.groups.map(({ id, name, icon }) => ({ id, name, icon })),
];
const previous = new Map(demoServices.map((service) => [service.id, service]));
const categoryPhotos = new Set([
  "carpentry",
  "decor",
  "masonry",
  "mobile",
  "computer",
  "digital",
]);
export const services = customerCatalog.groups.flatMap((group) =>
  group.specialties.map((specialty) => {
    const demo = previous.get(specialty.id);
    const photo = servicePhotos[specialty.id];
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
      id: specialty.id,
      category: group.id,
      name: specialty.name,
      summary: demo?.summary || group.name,
      image: photo
        ? `services/${specialty.id}`
        : demo?.image ||
          group.image ||
          (categoryPhotos.has(group.id) ? group.id : null),
      ...(photo?.author && { photoCredit: photo }),
      icon: demo?.icon || group.icon,
      pricingPending: !demo,
      sourceCell: specialty.sourceCell,
    };
  }),
);
// Preserve the existing demo order and booking URLs for the matching services.
const rank = new Map(demoServices.map((service, index) => [service.id, index]));
services.sort((a, b) => (rank.get(a.id) ?? 1000) - (rank.get(b.id) ?? 1000));
export const specialtySource = {
  file: customerCatalog.source,
  categoryCount: customerCatalog.categoryCount,
  specialtyCount: customerCatalog.specialtyCount,
};
