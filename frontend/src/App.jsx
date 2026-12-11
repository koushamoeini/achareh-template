import React, { useEffect, useState } from "react";
import Header from "./layout/Header";
import ThemeToggle from "./layout/ThemeToggle";
import ActionProgress from "./layout/ActionProgress";
import Home from "./catalog/Home";
import Blog from "./catalog/Blog";
import Catalog from "./catalog/Catalog";
import Detail from "./catalog/Detail";
import Checkout from "./orders/Checkout";
import Orders from "./orders/Orders";
import Info from "./catalog/Info";
import Account from "./account/Account";
import StaffWorkspace from "./admin/StaffWorkspace";
import { SupportDesk, SiteNotice } from "./admin/Staff";
import { ProfessionalOrders } from "./orders/OrderHistory";
import { AuthProvider, useAuth } from "./account/Auth";
import { LocationProvider, useLocation } from "./location/Location";
import { Brand, Empty, Icon, Loading } from "./shared/ui";
import { api, signupPath } from "./shared/lib";
import { useSavedServices } from "./catalog/useSavedServices";
import { seoFor } from "../../shared/seo";
import { categoryIdForSlug, findService } from "../../shared/service-routes";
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
function AppShell({
  initialCatalog = null,
  initialBlog,
  initialRoute = "/",
  initialSiteUrl = "http://127.0.0.1:3001",
  initialIndexable = false,
}) {
  const [catalog, setCatalog] = useState(initialCatalog),
    [error, setError] = useState(""),
    [route, setRoute] = useState(initialRoute);
  const { city, setCity } = useLocation();
  const { user, loading: authLoading } = useAuth();
  const staff = user?.admin || user?.support;
  const savedServices = useSavedServices(staff ? null : user?.id);
  const professional = user?.role === "professional";
  const [path, search = ""] = route.split("?"),
    params = new URLSearchParams(search),
    [page, id, extra] = path.split("/").filter(Boolean);
  const supportPage = page === "support" && !id;
  const guestSignup = !authLoading && !user && (
    ["booking", "orders", "saved"].includes(page) || supportPage ||
    (page === "account" && ["requests", "conversations"].includes(params.get("tab")) &&
      !params.has("mode"))
  );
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
      .then(setCatalog)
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
        /^\/blog(?:[/?]|$)/.test(href) ||
        /^\/blog(?:\/|$)/.test(window.location.pathname)
      )
        return;
      e.preventDefault();
      window.history.pushState({}, "", href);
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
  if (staff || page === "admin") return <StaffWorkspace route={route} />;
  if (guestSignup) return <Loading />;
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
    const category =
      page === "services" && id
        ? categoryIdForSlug(catalog.categories, id)
        : null;
    if (category) params.set("category", category);
    content =
      page === "services" && id && (!category || extra) ? (
        <Info page="not-found" />
      ) : (
        <Catalog {...shared} params={params} saved={page === "saved"} />
      );
  } else if (page === "service")
    content = (
      <Detail {...shared} service={findService(catalog.services, id)} />
    );
  else if (page === "booking")
    content = (
      <Checkout
        key={id}
        {...shared}
        setCity={setCity}
        service={catalog.services.find((s) => s.id === id)}
      />
    );
  else if (page === "orders" && authLoading) content = <Loading />;
  else if (page === "orders" && professional)
    content = <ProfessionalOrders key={user.id} userId={user.id} />;
  else if (page === "orders" || page === "payment-result")
    content = (
      <Orders
        key={`${route}:${user?.id || "guest"}`}
        params={params}
        result={page === "payment-result"}
      />
    );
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
        page={(page === "guide" ? extra : id) ? "not-found" : page}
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
          <div className="container footer-top">
            <Brand />
            <button
              className="button secondary back-top"
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            >
              بازگشت به بالا
              <Icon name="ArrowUp" size={16} />
            </button>
          </div>
          <div className="container footer-grid">
            <div className="footer-about">
              <h2>کارهای خانه، کمی ساده‌تر.</h2>
              <p>
                خدمت مورد نیازتان را پیدا کنید، هزینه و شرایط را ببینید و زمان
                مناسب‌تان را انتخاب کنید.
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
            <div>
              <h3>خانه‌یار</h3>
              <a href="/about">درباره ما</a>
              <a href="/help">راهنمای سفارش</a>
              <a href="/blog">مجله خانه‌یار</a>
              <a href="/terms">شرایط و حریم خصوصی</a>
            </div>
            <div>
              <h3>دسترسی سریع</h3>
              <a href="/services">همه خدمات</a>
              <a href="/orders">سفارش‌های من</a>
              {user && <a href="/saved">خدمات ذخیره‌شده</a>}
              <a href="/professional">ورود و ثبت‌نام متخصص</a>
              {user && <a href="/support">پشتیبانی</a>}
              {user?.admin && <a href="/admin">مدیریت سایت</a>}
              {(user?.admin || user?.support) && (
                <a href="/admin/support">صندوق پشتیبانی</a>
              )}
            </div>
            <div className="footer-payment">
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
                اطلاعات کارت در خانه‌یار دریافت نمی‌شود.
              </p>
            </div>
          </div>
          <div className="container footer-bottom">
            <span>خانه‌یار · نمونه‌کار مستقل بازار خدمات منزل</span>
            {!user && <ThemeToggle labeled />}
            <span>طراحی و توسعه برای وب فارسی</span>
          </div>
        </footer>
      )}
      {!dashboardPage && (
        <nav className="mobile-bottom-nav" aria-label="ناوبری موبایل">
          {[
            ["/", "House", "خانه"],
            ["/services", "LayoutGrid", "خدمات"],
            ["/orders", "ClipboardList", "سفارش‌ها"],
            ...(user ? [["/saved", "Bookmark", "ذخیره‌ها"]] : []),
            [
              professional ? "/professional" : "/account",
              "UsersRound",
              professional ? "پنل متخصص" : "حساب من",
            ],
          ].map(([href, icon, label]) => (
            <a
              className={
                (href === "/" ? !page : path.startsWith(href)) ? "active" : ""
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
