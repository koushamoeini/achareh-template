import React from "react";
import { notFound, permanentRedirect } from "next/navigation";
import { seoFor } from "../../../shared/seo";
import Marketplace from "../Marketplace";
import { getCatalog, indexable, origin } from "../catalog-data";
import { getInitialAuth } from "../session-data";
import { getBlog } from "../blog-data";

async function pageData({ params, searchParams }) {
  const { slug = [] } = await params;
  const query = new URLSearchParams();
  for (const [key, values] of Object.entries(await searchParams))
    for (const value of [values].flat()) query.append(key, value);
  const path = "/" + slug.map(encodeURIComponent).join("/");
  const route = path + (query.size ? `?${query}` : "");
  const blogRoute = slug[0] === "blog" && slug.length < 3;
  const [catalog, blog] = await Promise.all([
    getCatalog(),
    blogRoute || slug.length === 0 ? getBlog(blogRoute ? slug[1] : "") : undefined,
  ]);
  const post = blogRoute && slug[1] ? blog : null;
  return {
    path,
    route,
    query,
    catalog,
    blog,
    seo: seoFor(route, { siteUrl: origin, indexable, catalog, post }),
  };
}

export async function generateMetadata(props) {
  const { seo } = await pageData(props);
  const [index, follow] = seo.robots.split(",");
  return {
    title: seo.title,
    description: seo.description,
    alternates: { canonical: seo.canonical },
    robots: { index: index === "index", follow: follow === "follow" },
    openGraph: {
      title: seo.title,
      description: seo.description,
      url: seo.canonical,
      siteName: seo.siteName,
      locale: "fa_IR",
      images: [seo.image],
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: seo.title,
      description: seo.description,
      images: [seo.image],
    },
  };
}

export default async function Page(props) {
  const { path, route, query, catalog, seo, blog } = await pageData(props);
  if (seo.status === 404) notFound();
  const canonical = new URL(seo.canonical).pathname;
  if (canonical !== path && /^\/services?(\/|$)/.test(path)) {
    query.delete("category");
    permanentRedirect(
      canonical +
        (query.size && path.startsWith("/services") ? `?${query}` : ""),
    );
  }
  const initialAuth = await getInitialAuth();
  return (
    <>
      <script
        id="structured-data"
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(seo.schema).replaceAll("<", "\\u003c"),
        }}
      />
      <Marketplace
        initialBlog={blog}
        initialAuth={initialAuth}
        initialCatalog={catalog}
        initialRoute={route}
        initialSiteUrl={origin}
        initialIndexable={indexable}
      />
    </>
  );
}
