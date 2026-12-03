import { cache } from "react";
import { previewOrigins } from "../../shared/preview-origins";

const { catalog, site } = previewOrigins();
export const origin = site;
export const indexable = process.env.SEO_INDEXABLE === "true";
export const getCatalog = cache(async () => {
  const response = await fetch(new URL("/api/services", catalog), {
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Could not load the service catalog.");
  return response.json();
});
