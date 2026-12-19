import React, { useEffect, useState } from "react";
import Header from "./layout/Header";
import ActionProgress from "./layout/ActionProgress";
import Home from "./catalog/Home";
import Blog from "./catalog/Blog";
import Catalog from "./catalog/Catalog";
import Detail from "./catalog/Detail";
import Info from "./catalog/Info";
import Account from "./account/Account";
import StaffWorkspace from "./admin/StaffWorkspace";
import { SupportDesk, SiteNotice } from "./admin/Staff";
import { ProfessionalOrders } from "./orders/OrderHistory";
import { AuthProvider, useAuth } from "./account/Auth";
import { LocationProvider, useLocation } from "./location/Location";
import { Brand, Empty, Icon, Loading } from "./shared/ui";
import { api, fa, signupPath } from "./shared/lib";
import { useSavedServices } from "./catalog/useSavedServices";
import { seoFor } from "../../shared/seo";
import { findService, launchCatalog } from "../../shared/service-routes";
import { siteHref, siteRoute } from "../../shared/site-routes";
import "./styles/style.css";
import "./styles/theme.css";
import "./styles/marketplace.css";
import "./styles/header.css";
import "./styles/workspace.css";
import "./styles/dashboard.css";
import "./styles/pages.css";
import "./styles/dashboard-shell.css";
import "./styles/home-illustrations.css";
import "./styles/readability.css";
import "./styles/colorful.css";
import "./styles/specialty-illustrations.css";
import "./styles/interface-polish.css";
import "./styles/home-polish.css";
import "./styles/footer.css";
function AppShell({
  initialCatalog = null,
  initialBlog,
  initialRoute = "/",
  initialSiteUrl = "http://127.0.0.1:3001",
  initialIndexable = false,
  publicProfile,
  cityProfiles,
}) {
  const [catalog, setCatalog] = useState(initialCatalog),
    [error, setError] = useState(""),
    [route, setRoute] = useState(initialRoute);
  const { city } = useLocation();
  const { user, loading: authLoading } = useAuth();
  const staff = user?.admin || user?.support;
  const savedServices = useSavedServices(staff ? null : user?.id);
  const professional = user?.role === "professional";
  const resolved = siteRoute(route, catalog);
  const params = new URLSearchParams(resolved.query);
  const { type, id } = resolved;
  const page = ({
    home: undefined, category: "services", search: "services",
    panel: "account", pro: "professional", request: "account", cityService: "service",
    service: "service", login: params.get("role") === "professional" ? "professional" : "account",
    register: params.get("role") === "professional" ? "professional" : "account",
    faq: "help", missing: "not-found",
  })[type] ?? (type === "home" ? undefined : type);
  if (resolved.tab) params.set("tab", resolved.tab);
  if (type === "login" || type === "register") params.set("mode", type);
  if (type === "request" && resolved.path !== "/request/") {
    const service = resolved.service;
    if (service) params.set("service", service.id);
  }
  const supportPage = page === "support" && !id;
  const serviceHistory = professional ? "/orders" : "/account?tab=history";
  const legacyCustomerPath =
    page === "booking"
      ? `/account?tab=requests&service=${encodeURIComponent(id || "")}`
      : page === "payment-result" || (page === "orders" && !professional)
        ? serviceHistory
        : "";
  const guestSignup = !authLoading && !user && (
    page === "saved" || supportPage ||
    (page === "account" && ["requests", "conversations"].includes(params.get("tab")) &&
      !params.has("mode"))
  );
  useEffect(() => {
    if (!authLoading && legacyCustomerPath) {
      const destination = siteHref(legacyCustomerPath);
      window.history.replaceState({}, "", destination);
      setRoute(destination);
    }
  }, [authLoading, legacyCustomerPath]);
  useEffect(() => {
    if (guestSignup) {
      const destination = signupPath(route);
      window.history.replaceState({}, "", destination);
      setRoute(destination);
    }
  }, [guestSignup, route]);
  const dashboardPage = Boolean(
    user &&
    (supportPage ||
      (catalog && (professional ? page === "professional" : page === "account"))),
  );
  const load = () => {
    setError("");
    api("/services")
      .then((data) => setCatalog(launchCatalog(data)))
      .catch(() => setError("خدمات دریافت نشد. اتصال به سرور را بررسی کنید."));
  };
  useEffect(() => {
    if (!initialCatalog) load();
  }, []);
  useEffect(() => {
    const change = () => {
      setRoute(window.location.pathname + window.location.search);
      window.scrollTo({ top: 0, behavior: "instant" });
    };
    const click = (e) => {
      const a = e.target.closest?.("a");
      if (
        !a ||
        e.defaultPrevented ||
        e.button !== 0 ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey ||
        a.target ||
        a.hasAttribute("download")
      )
        return;
      const href = a.getAttribute("href");
      if (
        !href?.startsWith("/") ||
        href.startsWith("//") ||
        href.startsWith("/api/") ||
        href.startsWith("/assets/") ||
        /^\/(?:blog|pros)(?:[/?]|$)/.test(href) ||
        /^\/(?:blog|pros)(?:\/|$)/.test(window.location.pathname) ||
        /^\/services\/[^/]+\/[^/]+\//.test(href)
      )
        return;
      e.preventDefault();
      window.history.pushState({}, "", siteHref(href));
      change();
    };
    if (window.location.hash.startsWith("#/")) {
      window.history.replaceState({}, "", window.location.hash.slice(1));
      change();
    }
    window.addEventListener("popstate", change);
    document.addEventListener("click", click);
    return () => {
      window.removeEventListener("popstate", change);
      document.removeEventListener("click", click);
    };
  }, []);
  useEffect(() => {
    if (!catalog) return;
    const meta = seoFor(route, {
      siteUrl: initialSiteUrl,
      indexable: initialIndexable,
      catalog,
      post: page === "blog" && id ? initialBlog : null,
      publicProfile,
      cityProfiles,
    });
    document.title = meta.title;
    const setMeta = (name, content, property = false) => {
      let el = document.head.querySelector(
        `meta[${property ? "property" : "name"}="${name}"]`,
      );
      if (!el) {
        el = document.createElement("meta");
        el.setAttribute(property ? "property" : "name", name);
        document.head.append(el);
      }
      el.setAttribute("content", content);
    };
    setMeta("description", meta.description);
    setMeta("robots", meta.robots);
    setMeta("og:title", meta.title, true);
    setMeta("og:description", meta.description, true);
    setMeta("og:url", meta.canonical, true);
    setMeta("og:image", meta.image, true);
    setMeta("og:site_name", meta.siteName, true);
    setMeta("twitter:card", "summary_large_image");
    setMeta("twitter:title", meta.title);
    setMeta("twitter:description", meta.description);
    setMeta("twitter:image", meta.image);
    let canonical = document.head.querySelector('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.rel = "canonical";
      document.head.append(canonical);
    }
    canonical.href = meta.canonical;
    const structured = document.getElementById("structured-data");
    if (structured) structured.textContent = JSON.stringify(meta.schema);
  }, [route, initialSiteUrl, initialIndexable, catalog, initialBlog, page, id]);
  if (staff || page === "admin") return <StaffWorkspace route={route.split("?")[0].replace(/\/$/, "")} />;
  if (guestSignup || legacyCustomerPath) return <Loading />;
  const shared = {
    catalog,
    city,
    favorites: savedServices.ids,
    toggleFavorite: savedServices.toggle,
  };
  let content;
  if (error)
    content = (
      <div className="container">
        <Empty icon="AlertCircle" title={error}>
          <button className="button primary" onClick={load}>
            تلاش دوباره
          </button>
        </Empty>
      </div>
    );
  else if (!catalog) content = <Loading />;
  else if (!page) content = <Home {...shared} posts={initialBlog?.posts} />;
  else if (page === "blog") content = <Blog data={initialBlog} slug={id} />;
  else if (page === "saved" && !savedServices.ready && !savedServices.error) {
    content = <Loading />;
  } else if (page === "services" || page === "saved") {
    if (resolved.category) params.set("category", resolved.category);
    content = <Catalog {...shared} params={params} saved={page === "saved"} />;
  } else if (page === "service")
    content = (
      <Detail
        {...shared}
        service={findService(catalog.services, resolved.service?.id)}
        cityPage={type === "cityService" ? catalog.activeCities?.[resolved.city] : null}
        cityProfiles={cityProfiles}
      />
    );
  else if (page === "pros" && publicProfile)
    content = (
      <article className="container page-content info-page">
        {publicProfile.avatarUrl && <img className="specialist-avatar" src={publicProfile.avatarUrl} alt="" />}
        <h1>{publicProfile.name}</h1>
        <p>{publicProfile.city}</p>
        {publicProfile.bio && <p>{publicProfile.bio}</p>}
        {publicProfile.rating?.count > 0 && <p>
          امتیاز {fa(Number(publicProfile.rating.average.toFixed(1)))} از ۵ ({fa(publicProfile.rating.count)} نظر)
        </p>}
        <h2>تخصص‌ها</h2>
        <ul>{catalog.services.filter((service) => publicProfile.specialties.includes(service.id))
          .map((service) => <li key={service.id}><a href={siteHref(`/services/${service.slug}/`)}>{service.name}</a></li>)}</ul>
      </article>
    );
  else if (page === "orders" && authLoading) content = <Loading />;
  else if (page === "orders" && professional)
    content = <ProfessionalOrders key={user.id} userId={user.id} />;
  else if (page === "account" || page === "professional" || (supportPage && user)) {
    const role =
      page === "professional" || (supportPage && professional)
        ? "professional"
        : "customer";
    content = (
      <Account
        key={`${role}:${params.get("mode") || ""}`}
        role={role}
        params={supportPage ? new URLSearchParams({ tab: "support" }) : params}
        catalog={catalog}
      />
    );
  } else if (supportPage) content = <SupportDesk />;
  else
    content = (
      <Info
        page={page}
        id={id}
      />
    );
  return (
    <>
      <ActionProgress />
      <a
        href="#main-content"
        className="skip-link"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("main-content").focus();
        }}
      >
        رفتن به محتوای اصلی
      </a>
      {!dashboardPage && <Header catalog={catalog} route={route} />}
      {!page && <SiteNotice />}
      <main id="main-content" tabIndex={-1}>
        {savedServices.error && (page === "saved" || savedServices.mutationFailed) && (
          <p className="container error" role="alert">
            {savedServices.error}
          </p>
        )}
        {content}
      </main>
      {!dashboardPage && (
        <footer className="site-footer">
          <div className="container footer-grid">
            <div className="footer-about">
              <Brand />
              <p>
                خدمات منزل و تعمیرات را پیدا کنید و برای هماهنگی با متخصص درخواست بفرستید.
              </p>
              <span className="footer-demo">
                پروژه نمونه‌کار؛ خدمات و پرداخت آزمایشی
              </span>
              <div className="footer-social" aria-label="شبکه‌های اجتماعی">
                <h3>همراه ما باشید</h3>
                <div className="footer-social-list">
                  <span aria-label="بله، به‌زودی">
                    <Icon name="MessageCircle" size={18} /> بله
                  </span>
                  <span aria-label="اینستاگرام، به‌زودی">
                    <Icon name="Camera" size={18} /> اینستاگرام
                  </span>
                  <span aria-label="ایکس، به‌زودی">
                    <strong aria-hidden="true">𝕏</strong> ایکس
                  </span>
                </div>
                <small>لینک شبکه‌های اجتماعی به‌زودی اضافه می‌شود.</small>
              </div>
            </div>
            <div className="footer-links">
              <h3>درباره سایت</h3>
              <a href="/about/">درباره ما</a>
              <a href="/faq/">راهنمای سفارش</a>
              <a href="/blog/">مجله همه فن حریف</a>
              <a href="/contact/">تماس با ما</a>
            </div>
            <div className="footer-links">
              <h3>دسترسی سریع</h3>
              <a href="/category/">همه خدمات</a>
              <a href={serviceHistory}>{professional ? "سفارش‌های من" : "سوابق خدمات"}</a>
              {user && <a href="/saved">خدمات ذخیره‌شده</a>}
              <a href="/login/?role=professional">ورود متخصص</a>
              {user && <a href="/support">پشتیبانی</a>}
              {user?.admin && <a href="/admin">مدیریت سایت</a>}
              {(user?.admin || user?.support) && (
                <a href="/admin/support">صندوق پشتیبانی</a>
              )}
            </div>
            {professional && <div className="footer-payment">
              <h3>پرداخت آزمایشی</h3>
              <div>
                <span className="zarinpal-mark">Z</span>
                <strong>
                  زرین‌پال <small>Sandbox</small>
                </strong>
              </div>
              <p>
                بدون برداشت وجه واقعی.
                <br />
                اطلاعات کارت در همه فن حریف دریافت نمی‌شود.
              </p>
            </div>}
          </div>
          <div className="container footer-bottom">
            <nav aria-label="شرایط و حریم خصوصی">
              <a href="/terms/">شرایط استفاده</a>
              <a href="/privacy/">حریم خصوصی</a>
            </nav>
            <button
              type="button"
              className="button secondary back-top"
              onClick={() => window.scrollTo({
                top: 0,
                behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
              })}
            >
              <Icon name="ArrowUp" size={16} /> بازگشت به بالا
            </button>
          </div>
        </footer>
      )}
      {!dashboardPage && (
        <nav className="mobile-bottom-nav" aria-label="ناوبری موبایل">
          {[
            ["/", "House", "خانه"],
            ["/services", "LayoutGrid", "خدمات"],
            [serviceHistory, "ClipboardList", professional ? "سفارش‌ها" : "سوابق خدمات"],
            ...(user ? [["/saved", "Bookmark", "ذخیره‌ها"]] : []),
            [
              professional ? "/professional" : "/account",
              "UsersRound",
              professional ? "پنل متخصص" : "حساب من",
            ],
          ].map(([href, icon, label]) => (
            <a
              className={
                (href === "/" ? !page : resolved.path.startsWith(siteHref(href).split("?")[0])) ? "active" : ""
              }
              href={href}
              key={href}
            >
              <Icon name={icon} size={21} />
              <span>{label}</span>
            </a>
          ))}
        </nav>
      )}
    </>
  );
}
export default function App({ initialAuth, ...props }) {
  return (
    <AuthProvider initialAuth={initialAuth}>
      <LocationProvider>
        <AppShell {...props} />
      </LocationProvider>
    </AuthProvider>
  );
}
