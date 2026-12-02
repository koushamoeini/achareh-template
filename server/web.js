import express from "express";
import compression from "compression";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { categories, services } from "./catalog.js";
import { cities, timeSlots } from "./pricing.js";
import { seoFor, publicPaths } from "../shared/seo.js";
const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const safeJSON = (value) =>
  JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
export function attachWeb(
  app,
  {
    render,
    dist = "dist",
    siteUrl = "http://127.0.0.1:3001",
    indexable = false,
    googleVerification = "",
  } = {},
) {
  const origin = new URL(siteUrl).origin;
  if (
    indexable &&
    (!origin.startsWith("https://") ||
      ["localhost", "127.0.0.1", "example.com"].includes(
        new URL(origin).hostname,
      ))
  )
    throw Error("Indexing requires a real HTTPS SITE_URL.");
  const template = readFileSync(resolve(dist, "index.html"), "utf8");
  const catalog = { categories, services, cities, timeSlots };
  const sitemap = indexable ? publicPaths(catalog) : [];
  if (googleVerification && !/^[A-Za-z0-9_-]{1,256}$/.test(googleVerification))
    throw new Error(
      "GOOGLE_SITE_VERIFICATION must contain only the verification token.",
    );
  app.use(compression());
  app.get("/robots.txt", (req, res) =>
    res
      .type("text/plain")
      .send(
        `User-agent: *\nAllow: /\nDisallow: /api/\n${indexable ? `Sitemap: ${origin}/sitemap.xml\n` : ""}`,
      ),
  );
  app.get("/sitemap.xml", (req, res) =>
    res
      .type("application/xml")
      .send(
        `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${sitemap.map((path) => `<url><loc>${escape(origin + path)}</loc></url>`).join("")}</urlset>`,
      ),
  );
  app.use(
    "/assets",
    express.static(resolve(dist, "assets"), {
      maxAge: "1y",
      immutable: true,
      index: false,
      dotfiles: "deny",
    }),
  );
  app.use(
    "/fonts",
    express.static(resolve(dist, "fonts"), {
      maxAge: "7d",
      index: false,
      dotfiles: "deny",
    }),
  );
  app.use(
    "/images",
    express.static(resolve(dist, "images"), {
      maxAge: "7d",
      index: false,
      dotfiles: "deny",
    }),
  );
  app.get("/index.html", (req, res) => res.redirect(301, "/"));
  app.get("/{*path}", (req, res, next) => {
    if (req.path.startsWith("//")) return res.sendStatus(400);
    if (
      req.path.startsWith("/assets/") ||
      req.path.startsWith("/fonts/") ||
      req.path.startsWith("/images/") ||
      req.path.includes("/.")
    )
      return res.sendStatus(404);
    if (req.path.length > 1 && req.path.endsWith("/"))
      return res.redirect(
        301,
        req.path.replace(/\/+$/, "") +
          (req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : ""),
      );
    const meta = seoFor(req.originalUrl, {
      siteUrl: origin,
      indexable,
      catalog,
    });
    if (
      meta.status === 200 &&
      (req.path === "/services" || req.path.startsWith("/services/"))
    ) {
      const pathname = new URL(meta.canonical).pathname;
      if (pathname !== req.path) {
        const params = new URL(req.originalUrl, origin).searchParams;
        params.delete("category");
        return res.redirect(301, pathname + (params.size ? `?${params}` : ""));
      }
    }
    if (meta.status === 200 && req.path.startsWith("/service/")) {
      const pathname = new URL(meta.canonical).pathname;
      if (pathname !== req.path) return res.redirect(301, pathname);
    }
    try {
      const nonce = res.locals.cspNonce;
      const head = `<title>${escape(meta.title)}</title><meta name="description" content="${escape(meta.description)}"><meta name="robots" content="${meta.robots}"><link rel="canonical" href="${escape(meta.canonical)}"><meta property="og:type" content="website"><meta property="og:site_name" content="${escape(meta.siteName)}"><meta property="og:locale" content="fa_IR"><meta property="og:title" content="${escape(meta.title)}"><meta property="og:description" content="${escape(meta.description)}"><meta property="og:url" content="${escape(meta.canonical)}"><meta property="og:image" content="${escape(meta.image)}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${escape(meta.title)}"><meta name="twitter:description" content="${escape(meta.description)}"><meta name="twitter:image" content="${escape(meta.image)}"><script id="structured-data" type="application/ld+json" nonce="${nonce}">${safeJSON(meta.schema)}</script>`;
      const verification =
        indexable && req.path === "/" && googleVerification
          ? `<meta name="google-site-verification" content="${escape(googleVerification)}">`
          : "";
      const body = render(req.originalUrl, catalog, {
        siteUrl: origin,
        indexable,
      });
      const boot = `<script id="initial-data" type="application/json" nonce="${nonce}">${safeJSON({ catalog, siteUrl: origin, indexable })}</script>`;
      const html = template
        .replace(/<title>[\s\S]*?<\/title>/, "")
        .replace(/<meta\s+name="description"[\s\S]*?>/, "")
        .replace(/<meta\s+name="robots"[\s\S]*?>/, "")
        .replace("</head>", head + verification + "</head>")
        .replace(
          '<div id="root"></div>',
          `<div id="root">${body}</div>${boot}`,
        );
      res
        .status(meta.status)
        .set(
          "Cache-Control",
          /^\/(admin|support)(\/|$)/.test(req.path)
            ? "private, no-store"
            : "no-cache",
        )
        .set("X-Robots-Tag", meta.robots)
        .type("html")
        .send(html);
    } catch (e) {
      next(e);
    }
  });
  app.use((err, req, res, next) =>
    res.status(500).type("text/plain").send("خطایی در نمایش صفحه رخ داد."),
  );
}
