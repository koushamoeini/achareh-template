import { services, categories } from "../server/catalog.js";
import { findService, servicePath } from "./service-routes.js";
import { serviceContent } from "./service-content.js";
const brand = "خانه‌یار";
export const plumbingCopy = [
  "تعمیر لوله‌کشی، رفع نشتی آب و تعمیر شیرآلات از کارهایی است که بهتر است بعد از مشخص‌شدن محل خرابی و نوع اتصال قیمت‌گذاری شود. در این خدمت، بررسی لوله‌های در دسترس، اتصالات زیر سینک، شیرآلات و نشتی‌های قابل مشاهده انجام می‌شود.",
  "برای ثبت درخواست لوله‌کش، محل نشتی، نوع ساختمان و دسترسی به لوله را در توضیحات سفارش بنویسید. اگر کار به تعویض قطعه، تخریب دیوار یا بازسازی نیاز داشته باشد، این موارد خارج از اجرت پایه هستند و باید پیش از شروع هماهنگ شوند.",
];
export const publicPaths = [
  "/",
  "/services",
  ...categories
    .filter((c) => c.id !== "all")
    .map((c) => `/services?category=${c.id}`),
  ...services
    .filter((s) => !s.pricingPending || serviceContent[s.id])
    .map((s) => servicePath(s.id)),
  "/help",
  "/about",
  "/terms",
  "/guide/clean",
  "/guide/sofa",
  "/guide/pricing",
];
export function seoFor(
  route,
  { siteUrl = "http://127.0.0.1:3001", indexable = false } = {},
) {
  const origin = new URL(siteUrl).origin,
    url = new URL(route, origin),
    path = url.pathname;
  const [page, id, extra] = path.split("/").filter(Boolean),
    item =
      page === "service"
        ? !extra && findService(services, id)
        : services.find((s) => s.id === id);
  let title = "خانه‌یار، خدمات منزل و تعمیرات ساختمان",
    description =
      "خدمات خانه‌یار را در دسته‌های نظافت منزل، تعمیر لوازم خانگی، نقاشی ساختمان و لوله‌کشی پیدا کنید. شرح کار و عوامل تعیین هزینه هر تخصص را بخوانید.",
    status = 200,
    privatePage = false,
    canonicalPath = path;
  let schema = [
    {
      "@type": "WebSite",
      "@id": `${origin}/#website`,
      url: origin + "/",
      name: brand,
      alternateName: ["خانه یار", "Khaneyar"],
      inLanguage: "fa-IR",
    },
  ];
  if (page === "service" && item) {
    const editorial = serviceContent[item.id];
    canonicalPath = servicePath(item.id);
    if (item.pricingPending && !editorial) privatePage = true;
    title =
      editorial?.title ??
      (item.id === "plumbing"
        ? "تعمیر لوله‌کشی و رفع نشتی آب؛ شرح خدمات و هزینه"
        : `${item.name}، ${item.pricingPending ? "آشنایی با تخصص" : "شرح خدمات و هزینه"}`);
    description =
      editorial?.description ??
      (item.pricingPending
        ? `با تخصص ${item.name} در دسته ${item.summary} آشنا شوید.`
        : `${item.summary}. شرح خدمت، هزینه پایه و شرایط ${item.name} را بررسی کنید.`);
    schema.push({
      "@type": "Service",
      name: item.name,
      serviceType: item.name,
      description,
      url: origin + canonicalPath,
      inLanguage: "fa-IR",
    });
    schema.push({
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: brand, item: origin + "/" },
        {
          "@type": "ListItem",
          position: 2,
          name: categories.find((c) => c.id === item.category)?.name || "خدمات",
          item: `${origin}/services?category=${item.category}`,
        },
        {
          "@type": "ListItem",
          position: 3,
          name: item.name,
          item: origin + canonicalPath,
        },
      ],
    });
  } else if (page === "services") {
    const category = categories.find(
      (c) => c.id === url.searchParams.get("category"),
    );
    title = category
      ? `${category.name}؛ فهرست خدمات و قیمت پایه`
      : "فهرست خدمات منزل و قیمت پایه";
    description = category
      ? `${category.name} در خانه‌یار. تخصص‌های این دسته را ببینید و درباره شرح کار و شرایط هر خدمت بخوانید.`
      : "دسته‌بندی خدمات خانه‌یار، از نظافت و تعمیرات خانه تا بازسازی و خدمات دیجیتال. تخصص مورد نیازتان را در فهرست پیدا کنید.";
    if (category && category.id !== "all")
      canonicalPath = `/services?category=${category.id}`;
    if (
      url.searchParams.has("q") ||
      url.searchParams.has("nearby") ||
      (url.searchParams.has("category") && !category)
    )
      privatePage = true;
  } else if (["help", "about", "terms"].includes(page)) {
    title = {
      help: "راهنمای سفارش و پرسش‌های متداول",
      about: "درباره خانه‌یار و خدمات منزل",
      terms: "شرایط استفاده و حریم خصوصی",
    }[page];
    description = `${title}؛ اطلاعات مربوط به خدمات، رزرو، پرداخت آزمایشی و حفاظت از اطلاعات سفارش در خانه‌یار.`;
  } else if (page === "guide" && ["clean", "sofa", "pricing"].includes(id)) {
    title = {
      clean: "برای نظافت منزل چند ساعت زمان لازم است؟",
      sofa: "قبل از مبل‌شویی در محل چه کارهایی انجام دهیم؟",
      pricing: "قیمت خدمات منزل؛ تفاوت قیمت پایه و پیش‌پرداخت",
    }[id];
    description = `${title} راهنمای انتخاب و آماده‌سازی خدمت در خانه‌یار.`;
    schema = [
      {
        "@type": "Article",
        headline: title,
        inLanguage: "fa-IR",
        mainEntityOfPage: origin + path,
      },
    ];
  } else if (
    [
      "orders",
      "saved",
      "payment-result",
      "account",
      "professional",
      "admin",
    ].includes(page) ||
    (page === "booking" && item)
  ) {
    title = page === "professional" ? "ورود و پنل متخصص" : "سفارش و رزرو خدمات";
    privatePage = true;
  } else if (page) {
    title = "صفحه پیدا نشد";
    description =
      "صفحه مورد نظر در خانه‌یار پیدا نشد. از فهرست خدمات استفاده کنید.";
    status = 404;
    privatePage = true;
  }
  return {
    title: path === "/" ? title : `${title} | ${brand}`,
    siteName: brand,
    description,
    canonical: origin + canonicalPath,
    robots:
      indexable && !privatePage && status === 200
        ? "index,follow"
        : "noindex,follow",
    status,
    schema: { "@context": "https://schema.org", "@graph": schema },
    image: `${origin}/images/${item?.image || "home-workshop"}.jpg`,
  };
}
