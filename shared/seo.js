import {
  categoryIdForSlug,
  categoryPath,
  catalogCategories,
  catalogPageSize,
  matchesCategory,
  findService,
  servicePath,
} from "./service-routes.js";
const brand = "خانه‌یار";
export const plumbingCopy = [
  "تعمیر لوله‌کشی، رفع نشتی آب و تعمیر شیرآلات از کارهایی است که بهتر است بعد از مشخص‌شدن محل خرابی و نوع اتصال قیمت‌گذاری شود. در این خدمت، بررسی لوله‌های در دسترس، اتصالات زیر سینک، شیرآلات و نشتی‌های قابل مشاهده انجام می‌شود.",
  "برای ثبت درخواست لوله‌کش، محل نشتی، نوع ساختمان و دسترسی به لوله را در توضیحات سفارش بنویسید. اگر کار به تعویض قطعه، تخریب دیوار یا بازسازی نیاز داشته باشد، این موارد خارج از اجرت پایه هستند و باید پیش از شروع هماهنگ شوند.",
];
export const serviceGuidance = {
  "decor-61a95b9e73":
    "برای درخواست نقاشی ساختمان، متراژ تقریبی، تعداد اتاق‌ها و بخش‌هایی را که باید رنگ شوند مشخص کنید. اگر دیوار نم، ترک یا رنگ پوسته‌شده دارد، عکس آن را ضمیمه کنید تا متخصص بتواند درباره زیرسازی و نوع رنگ راهنمایی کند. برای سقف، در و چهارچوب هم جداگانه بنویسید که آیا به رنگ نیاز دارند.",
  "repair-6550e66903":
    "در درخواست تعمیر یخچال، برند، مدل و نشانه خرابی را بنویسید. مثلاً مشخص کنید که فقط یخچال گرم شده یا فریزر هم سرد نمی‌کند، صدای غیرعادی می‌شنوید یا روی نمایشگر کد خطا می‌بینید. عکس برچسب مدل یا کد خطا به متخصص کمک می‌کند پیش از مراجعه درباره قطعه و مراحل بررسی راهنمایی کند.",
  "decor-ee3c2a7e15":
    "پتینه کاری برای ایجاد جلوه‌های بافت‌دار یا چندرنگ روی دیوار و سطوح داخلی استفاده می‌شود. در درخواست، جنس و وضعیت سطح، اندازه تقریبی و رنگ یا بافت دلخواه را بنویسید. تصویر طرح دلخواه و عکس سطح فعلی به متخصص کمک می‌کند نمونه نزدیک به سلیقه شما پیشنهاد دهد.",
};
const hasSearchContent = (service) =>
  !service.pricingPending || Object.hasOwn(serviceGuidance, service.id);
export const publicPaths = ({ categories, services }) => [
  "/",
  "/services",
  ...catalogCategories(categories)
    .filter((c) => c.id !== "all" && c.count !== 0)
    .map((c) => categoryPath(c.id)),
  ...services.filter(hasSearchContent).map((s) => servicePath(s.id)),
  "/help",
  "/about",
  "/blog",
  "/terms",
  "/guide/clean",
  "/guide/sofa",
  "/guide/pricing",
];
export function seoFor(
  route,
  { siteUrl = "http://127.0.0.1:3001", indexable = false, catalog, post } = {},
) {
  const { categories, services } = catalog;
  const taxonomy = catalogCategories(categories);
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
      "در خانه‌یار خدمات نظافت، تعمیر لوازم خانگی، لوله‌کشی، تأسیسات، بازسازی و خدمات دیجیتال را پیدا کنید و شرح هر تخصص را بخوانید.",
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
  if (page === "blog" && !extra && (!id || post)) {
    title = post?.title || "مجله خانه‌یار";
    description = post?.excerpt || "راهنماهای کاربردی نظافت، تعمیرات و نگهداری خانه.";
    if (post) schema.push({
      "@type": "BlogPosting",
      headline: post.title,
      description: post.excerpt,
      datePublished: post.publishedAt,
      mainEntityOfPage: origin + path,
      inLanguage: "fa-IR",
    });
  } else if (page === "service" && item) {
    canonicalPath = servicePath(item.id);
    if (!hasSearchContent(item)) privatePage = true;
    title =
      item.id === "plumbing"
        ? "تعمیر لوله‌کشی و رفع نشتی آب؛ ثبت درخواست متخصص"
        : `${item.name}، ثبت درخواست و گفتگو با متخصص`;
    description = `درخواست ${item.name} را ثبت کنید، شرح مسئله را بنویسید و با متخصص‌های این حوزه گفتگو کنید.`;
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
          item: origin + categoryPath(item.category),
        },
        {
          "@type": "ListItem",
          position: 3,
          name: item.name,
          item: origin + canonicalPath,
        },
      ],
    });
  } else if (
    page === "services" &&
    !extra &&
    (!id || categoryIdForSlug(categories, id))
  ) {
    const categoryKey = id
      ? categoryIdForSlug(categories, id)
      : categoryIdForSlug(categories, url.searchParams.get("category"));
    const category = taxonomy.find(
      (c) => c.id === categoryKey && c.id !== "all",
    );
    const entries = category
      ? services.filter((s) => matchesCategory(s, category.id))
      : services;
    const rawPage = url.searchParams.get("page");
    const pageNumber = Number(rawPage);
    const validPage =
      rawPage === null ||
      (/^[1-9]\d*$/.test(rawPage) &&
        Number.isSafeInteger(pageNumber) &&
        pageNumber <= Math.max(1, Math.ceil(entries.length / catalogPageSize)));
    title = category
      ? `${category.name}، فهرست تخصص‌ها`
      : "فهرست خدمات منزل و تعمیرات";
    description =
      category && entries.length
        ? `${category.name} در خانه‌یار، شامل ${entries
            .slice(0, 3)
            .map((s) => s.name)
            .join("، ")}. شرح تخصص‌ها و شرایط ارائه هر خدمت را ببینید.`
        : "دسته‌بندی خدمات خانه‌یار، از نظافت و تعمیرات خانه تا بازسازی و خدمات دیجیتال. تخصص مورد نیازتان را در فهرست پیدا کنید.";
    const filtered =
      url.searchParams.has("q") || url.searchParams.has("nearby");
    const paginated = !filtered && validPage && pageNumber > 1;
    canonicalPath =
      categoryPath(category?.id) + (paginated ? `?page=${pageNumber}` : "");
    if (paginated) {
      title += ` · صفحه ${pageNumber.toLocaleString("fa-IR")}`;
      description += ` صفحه ${pageNumber.toLocaleString("fa-IR")} فهرست خدمات.`;
    }
    if (
      filtered ||
      !validPage ||
      category?.count === 0 ||
      (!id &&
        Boolean(
          url.searchParams.get("category") &&
          url.searchParams.get("category") !== "all" &&
          !category,
        ))
    )
      privatePage = true;
    if (!privatePage)
      schema.push({
        "@type": "CollectionPage",
        name: title,
        description,
        inLanguage: "fa-IR",
        url: origin + canonicalPath,
        mainEntity: {
          "@type": "ItemList",
          itemListElement: entries
            .slice(
              paginated ? (pageNumber - 1) * catalogPageSize : 0,
              (paginated ? pageNumber : 1) * catalogPageSize,
            )
            .map((item, index) => ({
              "@type": "ListItem",
              position:
                (paginated ? (pageNumber - 1) * catalogPageSize : 0) +
                index +
                1,
              name: item.name,
              url: origin + servicePath(item.id),
            })),
        },
      });
  } else if (!id && ["help", "about", "terms"].includes(page)) {
    title = {
      help: "راهنمای سفارش و پرسش‌های متداول",
      about: "درباره خانه‌یار و خدمات منزل",
      terms: "شرایط استفاده و حریم خصوصی",
    }[page];
    description = `${title}؛ اطلاعات مربوط به خدمات، رزرو، پرداخت آزمایشی و حفاظت از اطلاعات سفارش در خانه‌یار.`;
  } else if (
    page === "guide" &&
    !extra &&
    ["clean", "sofa", "pricing"].includes(id)
  ) {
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
    ["orders", "saved", "payment-result", "account", "professional"].includes(
      page,
    ) ||
    (page === "support" && !id) ||
    (page === "admin" &&
      !extra &&
      (!id || ["support", "ads", "orders", "users", "services", "blog"].includes(id))) ||
    (page === "booking" && item)
  ) {
    title =
      {
        professional: "ورود و پنل متخصص",
        admin: "پنل کارکنان",
        support: "پشتیبانی",
      }[page] ?? "سفارش و رزرو خدمات";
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
        : page === "admin" || page === "support"
          ? "noindex,nofollow"
          : "noindex,follow",
    status,
    schema: { "@context": "https://schema.org", "@graph": schema },
    image: item?.image
      ? `${origin}/images/${item.image}.jpg`
      : `${origin}/images/illustrations/social-preview-v1.jpg`,
  };
}
