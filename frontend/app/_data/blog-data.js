import { cache } from "react";
import { previewOrigins } from "../../../shared/preview-origins";

const { django } = previewOrigins();

export const getBlog = cache(async (slug = "") => {
  try {
    const response = await fetch(
      new URL(`/api/blog${slug ? `/${slug}` : ""}`, django),
      {
        cache: "no-store",
        signal: AbortSignal.timeout(2500),
      },
    );
    if (response.status === 404) return null;
    if (response.ok) return await response.json();
  } catch {
    // Keep the storefront available while the blog API is restarting.
  }
  return undefined;
});
