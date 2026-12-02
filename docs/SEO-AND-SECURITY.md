# SEO and security for achareh.kmoeini.ir

The marketplace runs at `https://achareh.kmoeini.ir`. The root domain hosts a separate site. Set `SITE_URL` to the marketplace origin and `SEO_INDEXABLE=true` only for the public deployment.

All 19 service categories have clean URLs under `/services/`, category-specific metadata, and server-rendered links to their specialties. The sitemap lists these category URLs across the entire catalog. Existing category query links redirect to the new paths and retain filters. Unpriced spreadsheet entries remain browsable from their category pages.

Google can read the homepage site name from `WebSite` structured data and find the square logo via the favicon link. Navigation and the catalog link to service categories so visitors and crawlers can find related specialties. [Google chooses sitelinks automatically](https://developers.google.com/search/docs/appearance/sitelinks). Titles and descriptions are suggestions for organic results. Open Graph and Twitter metadata are provided for link sharing.

## What the code now does

Public pages have real URLs and React server-rendered HTML in production. The plumbing page lives at **https://achareh.kmoeini.ir/service/plumbing** and targets the topic **تعمیر لوله‌کشی و رفع نشتی آب** with service scope, exclusions, price context and reservation links. The same content is served to visitors and crawlers.

Each public route has a specific title, description, absolute canonical URL, Open Graph tags and appropriate JSON-LD. The sitemap uses the configured origin instead of request Host headers. Service structured data does not include fabricated ratings, addresses, opening hours or provider claims. Unknown services return HTTP 404. Old hash links are migrated in the browser; every new internal link uses a real path.

Private orders, checkout, saved services, payment results and internal search results are noindex. API responses are no-store and noindex. Preview remains noindex by default. Canonicals use `SITE_URL`. `npm run dev` is a client development preview. Use the production server to inspect SSR and security headers.

## Launch on the domain

1. Confirm the public hostname, DNS and TLS. Use `https://achareh.kmoeini.ir` for the established subdomain deployment.
2. Run `npm ci`, `npm test`, and `npm run test:production`.
3. Use `.env.production.example` as the deployment environment. Keep actual secrets out of Git. Run `npm start` behind a reverse proxy; `deploy/nginx.conf.example` shows the required routing and redirects. Serve the application through Express, not as a static `dist/` upload, because the server renders service content and handles private orders/payments.
4. Verify the public origin serves `/services/plumbing` and `/service/plumbing` with full content in View Source. Check canonical, robots meta, HTTP status and security headers. Verify a signed-out visitor cannot read somebody else's orders.
5. Check `/sitemap.xml` for public canonical URLs. Verify the public site in Google Search Console and submit the sitemap. Ownership verification and submission require access to the Google/DNS account.
6. Inspect key URLs with Search Console's URL Inspection tool after deployment. Check mobile usability, real-user performance and crawl/indexing reports. Track impressions, clicks and enquiries, not just a one-off rank search.

No DNS, hosting, TLS certificate, Search Console property or live deployment is changed by this repository work.

## Search Console and recurring reports

1. Add the URL-prefix property `https://achareh.kmoeini.ir/` in [Google Search Console](https://search.google.com/search-console/). Choose **HTML tag** and set `GOOGLE_SITE_VERIFICATION` in the deployment environment to the tag's content value. Google must be able to read it in the public homepage source. Then click **Verify**. [Google's verification instructions](https://support.google.com/webmasters/answer/9008080)
2. Submit `https://achareh.kmoeini.ir/sitemap.xml` in **Sitemaps**. Inspect the homepage, an important category, a service page and a paginated catalog page in **URL Inspection**. Check their declared and Google-selected canonicals after crawling.
3. Check **Page indexing** for unexpected exclusions and 404s. Leave query filters and private pages excluded. In **Performance**, compare the last 28 days with the previous 28 days and export pages and queries with impressions, clicks, CTR and average position. Review **Core Web Vitals** for mobile and desktop. [Google's reporting guide](https://support.google.com/webmasters/answer/10267942)

## What is needed to compete for plumbing searches

Code cannot guarantee the first position. The current site is a portfolio with demonstration prices and no actual provider network. To compete as a business, replace sample data with verifiable service coverage, genuine prices, an identifiable provider, real contact details and actual work examples. Do not publish fake reviews or convert illustrative ratings into review schema.

Keep one useful, substantial page per distinct service. For plumbing, explain the work offered, what affects the quotation, what requires a site visit, actual service areas and how a customer gets help. Add real photos and case studies with permission. Answer customer questions in ordinary Persian. Use natural variants such as «تعمیر لوله‌کشی»، «رفع نشتی آب»، «تعمیر شیرآلات» and «لوله‌کش» where relevant; avoid repeated keyword lists.

Add city/area pages only when you genuinely serve that area and can supply distinct, useful information. Do not generate copies with swapped city names. Earn relevant local mentions and legitimate links; avoid purchased spam links. The default Tehran UI is a template preference, not proof of a real Tehran business. Confirm actual coverage before claiming local availability publicly.

## Security controls and boundaries

- Helmet supplies CSP, anti-framing, MIME-sniffing protection, restrictive referrer/permissions policies and production HSTS. SSR JSON and JSON-LD are escaped and have per-response nonces. Scripts, styles, fonts and images come from the same origin; `unsafe-inline` and `unsafe-eval` are not enabled for scripts.
- New bookings require a registered account with mobile number and password. Passwords are salted scrypt hashes. Opaque 30-day HttpOnly/SameSite=Lax sessions use Secure `__Host-` cookies in production; only their hashes are stored in SQLite. Account-bound orders require that account, even if an old bearer value is supplied. Legacy guest records can be claimed from their original authorized browser when signing in. New browser order credentials are not persisted in localStorage. See `ACCOUNT-AND-MOBILE-UPDATE.md` for account and map behavior.
- Writes require JSON and reject a foreign Origin or cross-site Fetch Metadata. No permissive CORS policy is enabled. Read access remains scoped to the owning session/order token. There is no public order list.
- Public API and sensitive paths are rate limited. SQL uses bound parameters, request bodies are capped at 12 KB, malformed input is rejected, and API errors do not expose stack traces. Price and deposit calculations remain server-owned. A browser payment-success flag cannot bypass gateway verification.
- The listener binds to loopback. Production requires an HTTPS browser origin. Only explicitly configured `TRUST_PROXY=loopback` trusts the local reverse proxy. Never set blanket `trust proxy=true` or expose the app port directly when trusting proxy headers. The sample proxy overwrites forwarded client headers.
- Server header/request timeouts, graceful shutdown, hashed session credentials and restricted new data-directory permissions are included. Store the SQLite database and backups outside the public document root and restrict access to the service account.

This is hardening plus automated regression testing, not a penetration test or a guarantee against compromise. The limiter uses process-local memory; multiple instances need a shared store and an edge rate limit. Large traffic also needs a database/storage plan. There is no SMS identity verification, account recovery, admin authentication, refund workflow, production payment mode, malware scanner or full business operation. Adding these features requires a separate design and security review.

Maintain supported Node/dependencies, run `npm audit`, limit host/service-account permissions, back up SQLite safely, monitor errors and abuse without logging personal data or credentials, and test restore/recovery. Protect deployment credentials and rotate them after a suspected leak. Data-at-rest encryption and retention/deletion operations are deployment/business responsibilities; the current database contains fictional test orders only when you enter fictional data.

## Verification

- `npm test`: API access controls, session isolation/expiry/logout, CSRF rejection, body limits, headers, throttling, currency conversion, payment verification/replay and UI interactions.
- `npm run test:production`: build both bundles, then test actual production SSR HTML, canonical tags, JSON-LD, sitemap, noindex rules, XSS escaping and HTTP 404 behavior.
- `npm run test:sandbox`: actual sandbox network request/verification/retry/cancellation; does not complete a charge.
- `npm run format:check` and `npm audit`: formatting and known dependency vulnerability checks.

Real-browser visual, hydration, accessibility and full sandbox-success flows should also be checked on the deployed HTTPS site. Component/server tests do not replace these checks.

References: [Google JavaScript SEO](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics), [URL structure](https://developers.google.com/search/docs/crawling-indexing/url-structure), [SEO starter guide](https://developers.google.com/search/docs/fundamentals/seo-starter-guide), [structured data policies](https://developers.google.com/search/docs/appearance/structured-data/sd-policies), [OWASP Node.js security](https://cheatsheetseries.owasp.org/cheatsheets/Nodejs_Security_Cheat_Sheet.html).
