import { cache } from "react";
import { previewOrigins } from "../../../shared/preview-origins";
import { launchCatalog } from "../../../shared/service-routes";

const { catalog, django, site } = previewOrigins();
export const origin = site;
export const indexable = process.env.SEO_INDEXABLE === "true";
export const getCatalog = cache(async () => {
  try {
    const response = await fetch(new URL("/api/catalog", django), {
      cache: "no-store",
      signal: AbortSignal.timeout(2500),
    });
    if (response.ok) return await response.json();
  } catch {
    // The compatibility catalog remains available if Django is restarting.
  }
  const legacy = await fetch(new URL("/api/services", catalog), {
    cache: "no-store",
  });
  if (!legacy.ok) throw new Error("Could not load the service catalog.");
  return launchCatalog(await legacy.json());
});
