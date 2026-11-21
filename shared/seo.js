import { services, categories } from "../server/catalog.js";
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
  ...services.map((s) => `/service/${s.id}`),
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
  const [page, id] = path.split("/").filter(Boolean),
    item = services.find((s) => s.id === id);
  let title = "خدمات منزل؛ نظافت، تعمیرات و تأسیسات",
    description =
      "خدمات نظافت منزل، تعمیر لوله‌کشی، تعمیر لوازم و تأسیسات ساختمان؛ جزئیات خدمات و هزینه را ببینید و زمان مراجعه را انتخاب کنید.",
    status = 200,
    privatePage = false,
    canonicalPath = path;
  let schema = [
    {
      "@type": "WebSite",
      "@id": `${origin}/#website`,
      url: origin + "/",
      name: brand,
      inLanguage: "fa-IR",
    },
  ];
  if (page === "service" && item) {
    title =
      item.id === "plumbing"
        ? "تعمیر لوله‌کشی و رفع نشتی آب؛ شرح خدمات و هزینه"
        : `${item.name}؛ شرح خدمات و هزینه`;
    description = `${item.summary}. موارد شامل خدمت، هزینه پایه، زمان مراجعه و شرایط ${item.name} را بررسی و درخواست خود را ثبت کنید.`;
    schema.push({
      "@type": "Service",
      name: item.name,
      serviceType: item.name,
      description,
      url: origin + path,
      inLanguage: "fa-IR",
    });
    schema.push({
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: brand, item: origin + "/" },
        {
          "@type": "ListItem",
          position: 2,
          name: "خدمات",
          item: origin + "/services",
        },
        {
          "@type": "ListItem",
          position: 3,
          name: item.name,
          item: origin + path,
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
    description = `${title}؛ شرح هر خدمت، موارد خارج از قیمت و امکان انتخاب زمان مراجعه در خانه‌یار.`;
    if (category && category.id !== "all")
      canonicalPath = `/services?category=${category.id}`;
    if (url.searchParams.has("q")) privatePage = true;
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
    title: `${title} | ${brand}`,
    description,
    canonical: origin + canonicalPath,
    robots:
      indexable && !privatePage && status === 200
        ? "index,follow"
        : "noindex,follow",
    status,
    schema: { "@context": "https://schema.org", "@graph": schema },
    image: `${origin}/images/${item?.image || "hero"}.jpg`,
  };
}
