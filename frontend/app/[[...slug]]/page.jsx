import React from "react";
import { notFound, redirect } from "next/navigation";
import { seoFor } from "../../../shared/seo";
import { siteRoute } from "../../../shared/site-routes";
import Marketplace from "../Marketplace";
import { getCatalog, indexable, origin } from "../_data/catalog-data";
import { getInitialAuth } from "../_data/session-data";
import { getBlog } from "../_data/blog-data";
import { getPublicProfessionalData } from "../_data/professional-data";

async function pageData({ params, searchParams }) {
  const { slug = [] } = await params;
  const query = new URLSearchParams();
  for (const [key, values] of Object.entries(await searchParams))
    for (const value of [values].flat()) query.append(key, value);
  const path = slug.length
    ? "/" + slug.map(encodeURIComponent).join("/") + "/"
    : "/";
  const route = path + (query.size ? `?${query}` : "");
  const blogRoute = slug[0] === "blog" && slug.length < 3;
  const [catalog, blog, articleIndex] = await Promise.all([
    getCatalog(),
    blogRoute || slug.length === 0
      ? getBlog(blogRoute ? slug[1] : "")
      : undefined,
    blogRoute && slug[1] ? getBlog() : undefined,
  ]);
  const post = blogRoute && slug[1] ? blog : null;
  const related = post
    ? (articleIndex?.posts || [])
        .filter((item) => item.slug !== post.slug)
        .sort(
          (a, b) =>
            Number(b.category === post.category) -
            Number(a.category === post.category),
        )
        .slice(0, 3)
    : [];
  const target = siteRoute(route, catalog);
  const [professionals, publicProfile] = await Promise.all([
    target.type === "cityService" && target.city === "tehran"
      ? getPublicProfessionalData(`services/${target.service.id}/profiles`)
      : null,
    target.type === "pros"
      ? getPublicProfessionalData(`profiles/${target.id}`)
      : null,
  ]);
  const cityProfiles = professionals?.profiles || [];
  return {
    path,
    route,
    query,
    catalog,
    blog: post ? { ...post, related } : blog,
    publicProfile,
    cityProfiles,
    seo: seoFor(route, {
      siteUrl: origin,
      indexable,
      catalog,
      post,
      publicProfile,
      cityProfiles,
    }),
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
  const { route, catalog, seo, blog, publicProfile, cityProfiles } =
    await pageData(props);
  if (seo.status === 404) notFound();
  const initialAuth = await getInitialAuth();
  if (
    initialAuth &&
    !initialAuth.user &&
    siteRoute(route, catalog).type === "request"
  ) {
    redirect(`/register/?${new URLSearchParams({ next: route })}`);
  }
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
        publicProfile={publicProfile}
        cityProfiles={cityProfiles}
      />
    </>
  );
}
