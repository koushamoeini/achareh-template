import { NextResponse } from "next/server";
import { siteHref } from "../shared/site-routes";
import { previewOrigins } from "../shared/preview-origins";

const { django } = previewOrigins();

export async function proxy(request) {
  const { pathname, search } = request.nextUrl;
  const before = pathname + search;
  const key = pathname.match(
    /^\/(?:services?|request|booking)\/([a-z0-9-]+)(?:\/|$)/,
  )?.[1];
  let catalog;
  if (key) {
    try {
      const response = await fetch(
        new URL(`/api/catalog/routes/${key}`, django),
        {
          signal: AbortSignal.timeout(1500),
        },
      );
      if (response.ok) {
        const { activeCities, ...service } = await response.json();
        catalog = { services: [{ ...service, aliases: [key] }], activeCities };
      }
    } catch {
      // The bundled launch catalog supplies redirects during an API restart.
    }
  }
  const after = siteHref(before, catalog);
  if (after !== before)
    return NextResponse.redirect(new URL(after, request.url), 301);
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!api(?:/|$)|_next(?:/|$)|assets(?:/|$)|images(?:/|$)|fonts(?:/|$)|.*\\.[^/]+$).*)",
  ],
};
