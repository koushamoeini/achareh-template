import { cache } from "react";
import { previewOrigins } from "../../../shared/preview-origins";

const { backend } = previewOrigins();

export const getPublicProfessionalData = cache(async (path) => {
  try {
    const response = await fetch(new URL(`/api/public/${path}`, backend), {
      cache: "no-store",
      signal: AbortSignal.timeout(1800),
    });
    if (response.ok) return response.json();
  } catch {
    // An unavailable directory does not qualify a city page for indexing.
  }
  return null;
});
