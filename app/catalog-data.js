import { cache } from "react";

export const origin = new URL(process.env.SITE_URL || "http://127.0.0.1:3100")
  .origin;
export const indexable = process.env.SEO_INDEXABLE === "true";
export const getCatalog = cache(async () => {
  const api =
    process.env.KHANEYAR_CATALOG_ORIGIN ||
    process.env.KHANEYAR_API_ORIGIN ||
    "http://127.0.0.1:3001";
  const response = await fetch(new URL("/api/services", api), {
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Could not load the service catalog.");
  return response.json();
});
