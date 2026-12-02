import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createApp } from "./app.js";
import { categories, services } from "./catalog.js";
import { seoFor } from "../shared/seo.js";
import servicePhotos from "./service-photos.json" with { type: "json" };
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
    catalog: { categories, services },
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
    "/services",
    "/services/building?page=2",
    "/service/plumbing",
    "/guide/clean",
  ]) {
    const page = await request(path);
    assert.equal(page.status, 200, path);
    const html = await page.text();
    assert.equal((html.match(/<h1(?:\s|>)/g) || []).length, 1, path);
    assert.ok(
      html.includes(`<link rel="canonical" href="${base + path}">`),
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
      assert.match(html, /\/images\/home-services-v2\/hero-finished-v3\.webp/);
      assert.doesNotMatch(
        html,
        /\/images\/home-services-v2\/hero-clean-v2\.webp/,
      );
    }
  }
  assert.equal(
    (await request("/services/building?page=999")).headers.get("x-robots-tag"),
    "noindex,follow",
  );
  assert.equal((await request("/help/missing")).status, 404);
});
test("production HTML contains plumbing content, clean links, canonical and honest JSON-LD without JavaScript", async (t) => {
  const request = await setup(t);
  const r = await request("/service/plumbing");
  assert.equal(r.status, 200);
  const html = await r.text();
  assert.match(html, /<title>تعمیر لوله‌کشی و رفع نشتی آب/);
  assert.match(html, /تعمیر اتصالات قابل دسترس/);
  assert.match(html, /تعمیر لوله‌کشی، رفع نشتی آب/);
  assert.match(html, /href="\/account\?tab=requests&amp;service=plumbing"/);
  assert.doesNotMatch(html, /href="#\//);
  assert.match(
    html,
    /<link rel="canonical" href="https:\/\/kmoeini.ir\/service\/plumbing"/,
  );
  assert.equal((html.match(/name="description"/g) || []).length, 1);
  assert.equal((html.match(/name="robots"/g) || []).length, 1);
  assert.match(html, /name="robots" content="index,follow"/);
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
  const html = await (await request("/service/plumbing")).text();
  assert.match(html, /illustration-a10/);
  assert.match(
    html,
    /property="og:image" content="https:\/\/kmoeini\.ir\/images\/services\/plumbing\.jpg"/,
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
  const html = await (await request("/services")).text();
  assert.match(html, /catalog-specialty-\d\d-v1\.webp/);
  assert.match(html, /loading="lazy"/);
});
test("sitemap uses the fixed domain, excludes private routes; unknown routes really return 404", async (t) => {
  const request = await setup(t);
  const sitemap = await (await request("/sitemap.xml")).text();
  assert.match(sitemap, /https:\/\/kmoeini.ir\/service\/plumbing/);
  assert.match(sitemap, /\/service\/decor-61a95b9e73/);
  assert.doesNotMatch(sitemap, /\/(admin|support)</);
  for (const path of ["/admin", "/admin/support", "/support"]) {
    const response = await request(path);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("x-robots-tag"), "noindex,nofollow");
    assert.match(response.headers.get("cache-control"), /no-store/);
  }
  assert.doesNotMatch(sitemap, /\/orders|\/booking\/|\/payment-result|\/saved/);
  assert.equal(
    [
      ...sitemap.matchAll(
        /<loc>https:\/\/kmoeini.ir\/services\/[a-z-]+<\/loc>/g,
      ),
    ].length,
    87,
  );
  assert.doesNotMatch(sitemap, /category=/);
  assert.equal((await request("/does-not-exist")).status, 404);
  assert.equal((await request("/service/unknown")).status, 404);
  assert.equal((await request("/.env")).status, 404);
  assert.equal((await request("/data/bookings.sqlite")).status, 404);
  assert.equal((await request("/service/plumbing/")).status, 301);
  const robots = await (await request("/robots.txt")).text();
  assert.match(robots, /Sitemap: https:\/\/kmoeini.ir\/sitemap.xml/);
});
test("all service categories use canonical paths and old filter links keep their search", async (t) => {
  const request = await setup(t);
  for (const [path, service] of [
    ["building-systems", "plumbing"],
    ["cleaning", "home-clean"],
    ["appliance-repair", "washer"],
  ]) {
    const r = await request("/services/" + path);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get("X-Robots-Tag"), "index,follow");
    const html = await r.text();
    assert.ok(
      html.includes(
        'rel="canonical" href="https://kmoeini.ir/services/' + path + '"',
      ),
    );
    assert.ok(html.includes('href="/service/' + service + '"'));
    assert.match(html, /"@type":"CollectionPage"/);
  }
  const legacy = await request("/services?category=install&q=pipe&nearby=1");
  assert.equal(legacy.status, 301);
  assert.equal(
    legacy.headers.get("location"),
    "/services/plumbing?q=pipe&nearby=1",
  );
  const filtered = await request(legacy.headers.get("location"));
  assert.equal(filtered.headers.get("X-Robots-Tag"), "noindex,follow");
  assert.equal((await request("/services/missing")).status, 404);
  const removed = await request("/service/building-painting");
  assert.equal(removed.headers.get("location"), "/service/decor-61a95b9e73");
  assert.equal(
    (await request("/service/decor-61a95b9e73")).headers.get("X-Robots-Tag"),
    "index,follow",
  );
  const home = await (await request("/")).text();
  assert.match(home, /property="og:site_name"/);
  assert.match(home, /rel="icon"[^>]+khaneyar-mark/);
  assert.match(home, /href="\/service\/plumbing"/);
  assert.match(
    home,
    /href="\/services\/automotive"[^>]*>[\s\S]*?<strong>تعمیرات خودرو<\/strong>/,
  );
  const automotive = await request("/services/automotive");
  assert.equal(automotive.status, 200);
  const automotivePage = await automotive.text();
  assert.match(automotivePage, /<h1>تعمیرات خودرو<\/h1>/);
  assert.match(
    automotivePage,
    /<link rel="canonical" href="https:\/\/kmoeini\.ir\/services\/automotive"/,
  );
});
test("the Word catalog paginates service cards and keeps empty subcategories navigable", async (t) => {
  const request = await setup(t);
  const first = await (await request("/services/building")).text();
  const second = await (await request("/services/building?page=2")).text();
  assert.equal((first.match(/class="service-card"/g) || []).length, 24);
  assert.equal((second.match(/class="service-card"/g) || []).length, 24);
  assert.match(first, /href="\/services\/building\?page=2"/);
  assert.match(first, /href="\/services\/painting"/);
  const empty = await request("/services/tutoring");
  assert.equal(empty.status, 200);
  assert.equal(empty.headers.get("X-Robots-Tag"), "noindex,follow");
  assert.match(await empty.text(), /فهرست خدمات این زیرگروه در حال تکمیل است/);
});
test("staging, search and private pages cannot be indexed; query strings cannot inject scripts", async (t) => {
  const request = await setup(t);
  for (const path of [
    "/orders",
    "/admin",
    "/saved",
    "/booking/plumbing",
    "/payment-result",
    "/services?q=plumbing",
  ]) {
    const r = await request(path);
    assert.match(r.headers.get("x-robots-tag"), /noindex/);
  }
  const injection = await (
    await request(
      "/services?q=" + encodeURIComponent("</h1><script>alert(1)</script>"),
    )
  ).text();
  assert.doesNotMatch(injection, /<script>alert\(1\)<\/script>/);
  const preview = await setup(t, false);
  assert.match(
    (await preview("/service/plumbing")).headers.get("x-robots-tag"),
    /noindex/,
  );
  assert.doesNotMatch(await (await preview("/sitemap.xml")).text(), /<loc>/);
});
