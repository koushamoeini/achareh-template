import {
  categoryPath,
  findService,
  matchesCategory,
  servicePath,
} from "./service-routes.js";
import { siteRoute } from "./site-routes.js";

export const brand = "همه فن حریف";
export const plumbingCopy = [
  "هزینه تعمیر لوله‌کشی به محل نشتی، جنس لوله و دسترسی به اتصالات بستگی دارد. باز کردن کف یا دیوار و تعویض قطعه جداگانه برآورد می‌شود.",
];
export const serviceGuidance = {
  "decor-61a95b9e73":
    "متراژ تقریبی، جنس دیوار و وجود نم یا ترک را اعلام کنید تا هزینهٔ زیرسازی و رنگ مشخص شود.",
  "repair-6550e66903":
    "برند، مدل و نشانه خرابی را بنویسید. کد خطا و عکس برچسب مدل به تشخیص نوع قطعه و هزینهٔ تعمیر کمک می‌کند.",
  "decor-ee3c2a7e15":
    "جنس و وضعیت سطح، متراژ و بافت دلخواه را مشخص کنید. این جزئیات بر زمان اجرا و هزینه مواد اثر دارند.",
};

const publicInfo = {
  about: "درباره ما",
  contact: "تماس با ما",
  faq: "راهنمای سفارش و پرسش‌های متداول",
  terms: "شرایط استفاده",
  privacy: "حریم خصوصی",
  "become-a-pro": "همکاری با متخصصان",
};

export function publicPaths(
  { categories, services, activeCities },
  coverage = {},
) {
  return [
    "/",
    "/category/",
    ...categories
      .filter((category) => category.id !== "all")
      .flatMap((category) => [
        categoryPath(category.id),
        ...category.subcategories
          .filter((sub) => sub.count > 0)
          .map((sub) => categoryPath(sub.id)),
      ]),
    ...services.flatMap((service) => [
      ...(service.general_indexable ? [servicePath(service)] : []),
      ...(service.service_area === "local"
        ? Object.keys(activeCities || {})
            .filter(
              (city) =>
                service.city_pages?.[city]?.indexable &&
                coverage[city]?.[service.id] > 0,
            )
            .map((city) => servicePath(service, city))
        : []),
    ]),
    "/blog/",
    ...Object.keys(publicInfo).map((page) => `/${page}/`),
  ];
}

export function seoFor(
  route,
  {
    siteUrl = "http://127.0.0.1:3001",
    indexable = false,
    catalog,
    post,
    publicProfile,
    cityProfiles,
  } = {},
) {
  const target = siteRoute(route, catalog);
  const { type, path, query } = target;
  const { categories, services } = catalog;
  const origin = new URL(siteUrl).origin;
  const defaults =
    "برای خدمات منزل، تعمیرات، نظافت و خدمات تخصصی درخواست ثبت کنید.";
  let title = `${brand}، خدمات منزل و تعمیرات`;
  let description = defaults;
  let status = type === "missing" ? 404 : 200;
  let canIndex = false;
  const item = target.service && findService(services, target.service.id);
  const graph = [
    {
      "@type": "Organization",
      "@id": origin + "/#organization",
      name: brand,
      url: origin + "/",
      logo: origin + "/assets/hame-fan-harif-mark.svg",
    },
    {
      "@type": "WebSite",
      "@id": origin + "/#website",
      url: origin + "/",
      name: brand,
      alternateName: "Hame Fan Harif",
      inLanguage: "fa-IR",
      publisher: { "@id": origin + "/#organization" },
    },
  ];
  const crumbs = [[brand, "/"]];
  if (type === "home") canIndex = true;
  else if (type === "service" || type === "cityService") {
    if (!item) status = 404;
    else {
      const city =
        type === "cityService"
          ? catalog.activeCities?.[target.city] || "تهران"
          : null;
      const group = categories.find(({ id }) => id === item.category);
      const sub = group?.subcategories.find(
        ({ id }) => id === item.subcategory,
      );
      title = city ? `${item.name} در ${city}` : `قیمت و راهنمای ${item.name}`;
      description = city
        ? `درخواست ${item.name} در ${city} را ثبت کنید و با متخصص‌های فعال همین خدمت گفتگو کنید.`
        : `با عوامل مؤثر بر هزینهٔ ${item.name}، شرح خدمت و پرسش‌های رایج آشنا شوید.`;
      canIndex = city
        ? item.city_pages?.[target.city]?.indexable && cityProfiles?.length > 0
        : item.general_indexable;
      if (group) crumbs.push([group.name, categoryPath(group.id)]);
      if (sub) crumbs.push([sub.name, categoryPath(sub.id)]);
      crumbs.push([item.name, servicePath(item)]);
      if (city) crumbs.push([city, path]);
      graph.push({
        "@type": "Service",
        name: city ? `${item.name} در ${city}` : item.name,
        serviceType: item.name,
        description,
        url: origin + path,
        ...(city ? { areaServed: { "@type": "City", name: city } } : {}),
      });
    }
  } else if (type === "category" || type === "search") {
    const group = categories.find(
      (category) =>
        category.id === target.category ||
        category.subcategories?.some(({ id }) => id === target.category),
    );
    const category =
      group?.subcategories?.find(({ id }) => id === target.category) || group;
    const entries = services.filter((service) =>
      matchesCategory(service, category?.id || "all"),
    );
    title =
      type === "search"
        ? "جست‌وجوی خدمات"
        : category?.id !== "all" && category
          ? category.name
          : "دسته‌بندی خدمات";
    description = `${title} در ${brand}. خدمت مورد نیازتان را از فهرست انتخاب کنید.`;
    canIndex =
      type === "category" &&
      !["q", "nearby", "page", "sort"].some((key) => query.has(key)) &&
      entries.length > 0;
    crumbs.push(["دسته‌بندی خدمات", "/category/"]);
    if (group?.id !== "all" && group)
      crumbs.push([group.name, categoryPath(group.id)]);
    if (category && category !== group) crumbs.push([category.name, path]);
    if (type === "category")
      graph.push({
        "@type": "CollectionPage",
        name: title,
        description,
        url: origin + path,
        mainEntity: {
          "@type": "ItemList",
          itemListElement: entries.slice(0, 24).map((service, index) => ({
            "@type": "ListItem",
            position: index + 1,
            name: service.name,
            url: origin + servicePath(service),
          })),
        },
      });
  } else if (type === "blog") {
    status = target.id && !post ? 404 : 200;
    canIndex = status === 200;
    title = post?.title || `مجله ${brand}`;
    description =
      post?.excerpt || "راهنمای کاربردی نظافت، تعمیرات و نگهداری خانه.";
    crumbs.push([`مجله ${brand}`, "/blog/"]);
    if (post) {
      crumbs.push([post.title, path]);
      graph.push({
        "@type": "BlogPosting",
        headline: post.title,
        description,
        datePublished: post.publishedAt,
        mainEntityOfPage: origin + path,
        inLanguage: "fa-IR",
      });
    }
  } else if (Object.hasOwn(publicInfo, type)) {
    title = publicInfo[type];
    canIndex = true;
    crumbs.push([title, path]);
  } else if (type === "pros") {
    status = publicProfile ? 200 : 404;
    title = publicProfile?.name || "پروفایل متخصص";
  } else {
    title =
      {
        request: "ثبت درخواست",
        panel: "پنل مشتری",
        pro: "پنل متخصص",
        login: "ورود",
        register: "ثبت‌نام",
        admin: "پنل کارکنان",
        guide: "راهنمای خدمات",
        support: "پشتیبانی",
      }[type] || (status === 404 ? "صفحه پیدا نشد" : "حساب کاربری");
  }

  if (status === 404) title = "صفحه پیدا نشد";
  if (crumbs.length > 1)
    graph.push({
      "@type": "BreadcrumbList",
      itemListElement: crumbs.map(([name, link], index) => ({
        "@type": "ListItem",
        position: index + 1,
        name,
        item: origin + link,
      })),
    });
  return {
    title: type === "home" ? title : `${title} | ${brand}`,
    siteName: brand,
    description,
    canonical: origin + path,
    robots:
      indexable && canIndex && status === 200
        ? "index,follow"
        : type === "admin" || type === "support" || status === 404
          ? "noindex,nofollow"
          : "noindex,follow",
    status,
    schema: { "@context": "https://schema.org", "@graph": graph },
    image: `${origin}/images/home-services-v2/marketplace-social-preview.webp`,
  };
}
