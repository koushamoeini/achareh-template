import { categoryPath } from "../../../shared/service-routes";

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
    const result = await response.json();
    if (!response.ok)
      throw new Error(result.error || "ارتباط برقرار نشد. دوباره تلاش کنید.");
    return result;
  } finally {
    if (mutation && typeof window !== "undefined")
      window.dispatchEvent(new CustomEvent("app-action", { detail: -1 }));
  }
}
export function navigate(path) {
  window.history.pushState({}, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
}
export function catalogLink(category = "all", query = "", nearby = false) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (nearby) params.set("nearby", "1");
  return categoryPath(category) + (params.size ? `?${params}` : "");
}
