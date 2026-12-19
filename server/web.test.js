import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createApp } from "./app.js";
import { categories, services } from "./catalog/catalog.js";
import { seoFor } from "../shared/seo.js";
import { launchCatalog } from "../shared/service-routes.js";
import servicePhotos from "./catalog/service-photos.json" with { type: "json" };
import { attachWeb } from "./web.js";
import { render } from "../dist/server/entry-server.js";
async function setup(t, indexable = true, googleVerification) {
  const { app, db } = createApp(":memory:");
  attachWeb(app, {
    render,
    siteUrl: "https://kmoeini.ir",
    indexable,
    googleVerification,
  });
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.on("listening", r));
  t.after(async () => {
    await new Promise((r) => server.close(r));
    db.close();
  });
  return (path) =>
    fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      redirect: "manual",
    });
}
test("public crawl entry points render canonical metadata and valid internal links", async (t) => {
  const request = await setup(t, true, "demo_verification-token");
  const base = "https://kmoeini.ir";
  const options = {
    siteUrl: base,
    indexable: true,
    catalog: launchCatalog({ categories, services }),
  };
  const sitemap = await (await request("/sitemap.xml")).text();
  for (const [, location] of sitemap.matchAll(/<loc>(.*?)<\/loc>/g)) {
    const meta = seoFor(location, options);
    assert.equal(meta.status, 200, location);
    assert.equal(meta.robots, "index,follow", location);
    assert.equal(meta.canonical, location);
  }
  for (const path of [
    "/",
    "/category/",
    "/category/building/?page=2",
    "/services/faucet-installation-repair/",
    "/faq/",
  ]) {
    const page = await request(path);
    assert.equal(page.status, 200, path);
    const html = await page.text();
    assert.equal((html.match(/<h1(?:\s|>)/g) || []).length, 1, path);
    assert.ok(
      html.includes(`<link rel="canonical" href="${base + path.split("?")[0]}">`),
      path,
    );
    assert.equal(
      html.includes(
        'name="google-site-verification" content="demo_verification-token"',
      ),
      path === "/",
    );
    for (const [, href] of html.matchAll(
      /<a\b[^>]*\bhref="(\/(?!\/)[^"]*)"/g,
    )) {
      const link = href.replaceAll("&amp;", "&");
      assert.equal(seoFor(link, options).status, 200, `${path} → ${link}`);
    }
    if (path === "/") {
      const hero = "/images/home-services-v2/blue-orange-hero-repair.webp";
      assert.ok(html.includes(`<img src="${hero}"`));
      const image = await request(hero);
      assert.equal(image.status, 200);
      assert.match(image.headers.get("content-type"), /image\/webp/);
      assert.doesNotMatch(
        html,
        /\/images\/home-services-v2\/blue-orange-hero-(cleaning|painting|computer)\.webp/,
      );
    }
  }
  assert.equal(
    (await request("/category/building/?page=999")).headers.get("x-robots-tag"),
    "noindex,follow",
  );
  assert.equal((await request("/help/missing")).status, 404);
});
test("production HTML contains plumbing content, clean links, canonical and honest JSON-LD without JavaScript", async (t) => {
  const request = await setup(t);
  const r = await request("/services/faucet-installation-repair/");
  assert.equal(r.status, 200);
  const html = await r.text();
  assert.match(html, /<title>قیمت و راهنمای نصب و تعمیر شیر آلات/);
  assert.match(html, /هزینه تعمیر لوله‌کشی/);
  assert.match(html, /نصب و تعمیر شیر آلات/);
  assert.match(html, /href="\/request\/faucet-installation-repair\/"/);
  assert.doesNotMatch(html, /href="#\//);
  assert.match(
    html,
    /<link rel="canonical" href="https:\/\/kmoeini.ir\/services\/faucet-installation-repair\/"/,
  );
  assert.equal((html.match(/name="description"/g) || []).length, 1);
  assert.equal((html.match(/name="robots"/g) || []).length, 1);
  assert.match(html, /name="robots" content="noindex,follow"/);
  const schema = JSON.parse(
    html.match(/id="structured-data"[^>]*>([\s\S]*?)<\/script>/)[1],
  );
  assert.ok(schema["@graph"].some((x) => x["@type"] === "Service"));
  assert.doesNotMatch(JSON.stringify(schema), /aggregateRating|LocalBusiness/);
  const nonce = r.headers
    .get("content-security-policy")
    .match(/'nonce-([^']+)'/)[1];
  assert.ok(html.includes(`nonce="${nonce}"`));
  assert.match(html, /id="initial-data"/);
});
test("theme bootstrap is served under the existing strict CSP before styles", async (t) => {
  const request = await setup(t);
  const response = await request("/");
  const html = await response.text();
  assert.ok(html.includes('src="/assets/theme-init-v3.js"'));
  assert.ok(
    html.indexOf("/assets/theme-init-v3.js") < html.indexOf('rel="stylesheet"'),
  );
  assert.ok(html.includes("theme-toggle"));
  const bootstrap = await request("/assets/theme-init-v3.js");
  assert.equal(bootstrap.status, 200);
  assert.match(bootstrap.headers.get("content-type"), /javascript/);
  assert.match(await bootstrap.text(), /khaneyar-theme/);
  assert.doesNotMatch(
    response.headers.get("content-security-policy"),
    /unsafe-inline|unsafe-eval/,
  );
});
test("each retained catalog photo serves its own credited JPEG", async (t) => {
  const request = await setup(t);
  const sources = new Set();
  const files = new Set();
  for (const { id, image } of services) {
    if (!image) continue;
    const photo = servicePhotos[id];
    assert.ok(photo?.source, `Missing photo source for ${id}`);
    assert.ok(!sources.has(photo.source), `Repeated photo source for ${id}`);
    sources.add(photo.source);
    assert.equal(image, `services/${id}`);
    const response = await request(`/images/${image}.jpg`);
    assert.equal(response.status, 200, id);
    assert.equal(response.headers.get("content-type"), "image/jpeg", id);
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.equal(bytes.readUInt16BE(), 0xffd8, id);
    const digest = createHash("sha256").update(bytes).digest("hex");
    assert.ok(!files.has(digest), `Repeated photo content for ${id}`);
    files.add(digest);
  }
  assert.equal(files.size, 107);
  const html = await (await request("/services/faucet-installation-repair/")).text();
  assert.match(html, /illustration-a10/);
  assert.match(
    html,
    /property="og:image" content="https:\/\/kmoeini\.ir\/images\/home-services-v2\/marketplace-social-preview\.webp"/,
  );
});
test("all specialty artwork sheets are compressed, cacheable and served as WebP", async (t) => {
  const request = await setup(t);
  const hashes = new Set();
  for (let i = 0; i < 53; i++) {
    const path = `/images/illustrations/catalog-specialty-${String(i).padStart(2, "0")}-v1.webp`;
    const response = await request(path);
    assert.equal(response.status, 200, path);
    assert.match(response.headers.get("content-type"), /image\/webp/);
    assert.match(response.headers.get("cache-control"), /max-age=604800/);
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.ok(bytes.length < 400000, path);
    assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
    hashes.add(createHash("sha256").update(bytes).digest("hex"));
  }
  assert.equal(hashes.size, 53);
  const html = await (await request("/category/")).text();
  assert.match(html, /catalog-specialty-\d\d-v1\.webp/);
  assert.match(html, /loading="lazy"/);
});
test("sitemap uses the fixed domain, excludes private routes; unknown routes really return 404", async (t) => {
  const request = await setup(t);
  const sitemap = await (await request("/sitemap.xml")).text();
  assert.match(sitemap, /https:\/\/kmoeini.ir\/category\/facilities\//);
  assert.doesNotMatch(sitemap, /\/services\//);
  assert.doesNotMatch(sitemap, /\/(admin|support)</);
  for (const path of ["/admin/", "/admin/support/", "/support/"]) {
    const response = await request(path);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("x-robots-tag"), "noindex,nofollow");
    assert.match(response.headers.get("cache-control"), /no-store/);
  }
  assert.doesNotMatch(sitemap, /\/orders|\/booking\/|\/payment-result|\/saved/);
  assert.doesNotMatch(sitemap, /category=/);
  assert.equal((await request("/does-not-exist")).status, 404);
  assert.equal((await request("/service/unknown")).status, 404);
  assert.equal((await request("/.env")).status, 404);
  assert.equal((await request("/data/bookings.sqlite")).status, 404);
  assert.equal((await request("/service/plumbing/")).status, 301);
  const robots = await (await request("/robots.txt")).text();
  assert.match(robots, /Sitemap: https:\/\/kmoeini.ir\/sitemap.xml/);
});
test("the launch URL map separates categories, services, cities and search", async (t) => {
  const request = await setup(t);
  for (const [before, after] of [
    ["/services/building-systems", "/category/facilities/building-facilities/"],
    ["/service/plumbing", "/services/faucet-installation-repair/"],
    ["/service/building-painting", "/services/building-painting/"],
    ["/services/logo-design/tehran/", "/services/logo-design/"],
    ["/services/refrigerator-repair", "/services/refrigerator-repair/"],
  ]) {
    const response = await request(before);
    assert.equal(response.status, 301, before);
    assert.equal(response.headers.get("location"), after);
    assert.equal((await request(after)).status, 200);
  }
  for (const path of [
    "/services/refrigerator-repair/karaj/",
    "/services/ambulance-service/",
    "/category/repair/house-painting/",
  ]) assert.equal((await request(path)).status, 404, path);

  const search = await request("/services?category=install&q=pipe&nearby=1");
  assert.equal(search.status, 301);
  const target = new URL(search.headers.get("location"), "https://kmoeini.ir");
  assert.equal(target.pathname, "/search/");
  assert.equal(target.searchParams.get("q"), "pipe");
  assert.equal(target.searchParams.get("category"), "install");
  assert.equal((await request(target.pathname + target.search)).headers.get("x-robots-tag"), "noindex,follow");
  const home = await (await request("/")).text();
  assert.match(home, /rel="icon"[^>]+hame-fan-harif-mark/);
  assert.match(home, /همه فن حریف/);
});
test("the launch catalog paginates one canonical category and removes retired categories", async (t) => {
  const request = await setup(t);
  const first = await (await request("/category/building/")).text();
  const second = await (await request("/category/building/?page=2")).text();
  assert.equal((first.match(/class="service-card"/g) || []).length, 24);
  assert.equal((second.match(/class="service-card"/g) || []).length, 24);
  assert.match(first, /href="\/category\/building\/\?page=2"/);
  assert.match(first, /href="\/category\/building\/house-painting\/"/);
  assert.equal((await request("/services/tutoring")).status, 404);
});
test("staging, search and private pages cannot be indexed; query strings cannot inject scripts", async (t) => {
  const request = await setup(t);
  for (const path of [
    "/orders/",
    "/admin/",
    "/saved/",
    "/request/faucet-installation-repair/",
    "/payment-result/",
    "/search/?q=plumbing",
  ]) {
    const r = await request(path);
    assert.match(r.headers.get("x-robots-tag"), /noindex/);
  }
  const injection = await (
    await request(
      "/search/?q=" + encodeURIComponent("</h1><script>alert(1)</script>"),
    )
  ).text();
  assert.doesNotMatch(injection, /<script>alert\(1\)<\/script>/);
  const preview = await setup(t, false);
  assert.match(
    (await preview("/services/faucet-installation-repair/")).headers.get("x-robots-tag"),
    /noindex/,
  );
  assert.doesNotMatch(await (await preview("/sitemap.xml")).text(), /<loc>/);
});
