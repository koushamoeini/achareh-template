import { categoryPath } from "../../../shared/service-routes";
import { siteHref } from "../../../shared/site-routes";

export const fa = (value) => new Intl.NumberFormat("fa-IR").format(value);
export const money = (value) => `${fa(value)} تومان`;
export const normalize = (value) =>
  value
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\u200c\s]+/g, " ")
    .trim();
export const digits = (value) =>
  value.replace(/[۰-۹٠-٩]/g, (c) =>
    "۰۱۲۳۴۵۶۷۸۹".includes(c)
      ? "۰۱۲۳۴۵۶۷۸۹".indexOf(c)
      : "٠١٢٣٤٥٦٧٨٩".indexOf(c),
  );
export const dayLabel = (date) =>
  new Date(`${date}T12:00:00`).toLocaleDateString("fa-IR", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
export const today = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Tehran" });
export function readSaved(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}
export function writeSaved(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
export function saveOrder(order) {
  const saved = readSaved("khaneyar-orders", []);
  return writeSaved("khaneyar-orders", [
    { id: order.id },
    ...saved.filter((x) => x.id !== order.id),
  ]);
}
export const savedToken = (id) =>
  readSaved("khaneyar-orders", []).find((x) => x.id === id)?.token;
export async function api(path, { token, ...options } = {}) {
  const mutation = ["POST", "PATCH", "PUT", "DELETE"].includes(
    options.method?.toUpperCase(),
  );
  if (mutation && typeof window !== "undefined")
    window.dispatchEvent(new CustomEvent("app-action", { detail: 1 }));
  try {
    const response = await fetch(`/api${path}`, {
      credentials: "same-origin",
      ...options,
      ...(["POST", "PATCH", "PUT", "DELETE"].includes(
        options.method?.toUpperCase(),
      ) && options.body == null
        ? { body: "{}" }
        : {}),
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });
    const connectionError = "ارتباط برقرار نشد. دوباره تلاش کنید.";
    const result = await response.json().catch((error) => {
      if (error instanceof SyntaxError) throw new Error(connectionError);
      throw error;
    });
    if (!response.ok) {
      if (response.status === 401 && mutation && !path.startsWith("/auth/") &&
          !/^\/(?:admin|staff)\b/.test(path) && typeof window !== "undefined") {
        const { pathname, search } = window.location;
        if (pathname !== "/account" || !new URLSearchParams(search).has("mode")) {
          navigate(signupPath(pathname + search));
        }
      }
      throw new Error(result?.error || connectionError);
    }
    return result;
  } finally {
    if (mutation && typeof window !== "undefined")
      window.dispatchEvent(new CustomEvent("app-action", { detail: -1 }));
  }
}
export function navigate(path) {
  window.history.pushState({}, "", siteHref(path));
  window.dispatchEvent(new PopStateEvent("popstate"));
}
export function signupPath(next) {
  const params = new URLSearchParams({ next: siteHref(next) });
  return `/register/?${params}`;
}
export function catalogLink(category = "all", query = "", nearby = false) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (nearby) params.set("nearby", "1");
  if ((query || nearby) && category !== "all") params.set("category", category);
  return (query || nearby ? "/search/" : categoryPath(category)) + (params.size ? `?${params}` : "");
}
