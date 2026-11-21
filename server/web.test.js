import { test } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "./app.js";
import { attachWeb } from "./web.js";
import { render } from "../dist/server/entry-server.js";
async function setup(t, indexable = true) {
  const { app, db } = createApp(":memory:");
  attachWeb(app, { render, siteUrl: "https://kmoeini.ir", indexable });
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
test("production HTML contains plumbing content, clean links, canonical and honest JSON-LD without JavaScript", async (t) => {
  const request = await setup(t);
  const r = await request("/service/plumbing");
  assert.equal(r.status, 200);
  const html = await r.text();
  assert.match(html, /<title>تعمیر لوله‌کشی و رفع نشتی آب/);
  assert.match(html, /تعمیر اتصالات قابل دسترس/);
  assert.match(html, /تعمیر لوله‌کشی، رفع نشتی آب/);
  assert.match(html, /href="\/booking\/plumbing"/);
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
  assert.ok(html.includes('src="/assets/theme-init-v2.js"'));
  assert.ok(
    html.indexOf("/assets/theme-init-v2.js") < html.indexOf('rel="stylesheet"'),
  );
  assert.ok(html.includes("theme-toggle"));
  const bootstrap = await request("/assets/theme-init-v2.js");
  assert.equal(bootstrap.status, 200);
  assert.match(bootstrap.headers.get("content-type"), /javascript/);
  assert.match(await bootstrap.text(), /khaneyar-theme/);
  assert.doesNotMatch(
    response.headers.get("content-security-policy"),
    /unsafe-inline|unsafe-eval/,
  );
});
test("sitemap uses the fixed domain, excludes private routes; unknown routes really return 404", async (t) => {
  const request = await setup(t);
  const sitemap = await (await request("/sitemap.xml")).text();
  assert.match(sitemap, /https:\/\/kmoeini.ir\/service\/plumbing/);
  assert.doesNotMatch(sitemap, /\/orders|\/booking\/|\/payment-result|\/saved/);
  assert.ok(sitemap.includes("category="));
  assert.equal((await request("/does-not-exist")).status, 404);
  assert.equal((await request("/service/unknown")).status, 404);
  assert.equal((await request("/.env")).status, 404);
  assert.equal((await request("/data/bookings.sqlite")).status, 404);
  assert.equal((await request("/service/plumbing/")).status, 301);
  const robots = await (await request("/robots.txt")).text();
  assert.match(robots, /Sitemap: https:\/\/kmoeini.ir\/sitemap.xml/);
});
test("building painting is discoverable through the home page, with a single canonical and useful server-rendered content", async (t) => {
  const request = await setup(t);
  const landing = await request("/service/building-painting");
  assert.equal(landing.status, 200);
  assert.equal(landing.headers.get("X-Robots-Tag"), "index,follow");
  const html = await landing.text();
  assert.match(html, /<title>نقاشی ساختمان، رنگ دیوار و سقف و برآورد هزینه/);
  assert.match(html, /رنگ اکریلیک یا روغنی/);
  assert.match(
    html,
    /<link rel="canonical" href="https:\/\/kmoeini.ir\/service\/building-painting"/,
  );
  const legacy = await request("/service/decor-61a95b9e73");
  assert.equal(legacy.status, 301);
  assert.equal(legacy.headers.get("location"), "/service/building-painting");
  assert.equal(
    (await request("/service/building-painting/unknown")).status,
    404,
  );
  const home = await (await request("/")).text();
  assert.match(home, /href="\/service\/building-painting">نقاشی ساختمان<\/a>/);
  assert.match(home, /property="og:site_name" content="خانه‌یار"/);
  assert.match(home, /rel="icon"[^>]+khaneyar-mark/);
  const sitemap = await (await request("/sitemap.xml")).text();
  assert.match(sitemap, /\/service\/building-painting<\/loc>/);
  assert.doesNotMatch(
    sitemap,
    /\/service\/decor-61a95b9e73|\/service\/decor-84c218b843/,
  );
  assert.equal(
    (await request("/service/decor-84c218b843")).headers.get("X-Robots-Tag"),
    "noindex,follow",
  );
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
