# همه فن حریف | Hame Fan Harif

An original Persian RTL home-services marketplace portfolio project. Inspired by familiar Iranian marketplace navigation, with independent branding and no affiliation with Achareh or Sanjagh.

## Run

Requires **Node.js 24+** and npm.

```sh
npm ci
npm run dev
```

Open **http://127.0.0.1:5173**. Vite proxies `/api` to Express on port 3001. Use this same origin throughout payment testing: `localhost` and `127.0.0.1` have separate browser storage.

```sh
npm run build
npm start
```

Production serves the bundle and API at **http://127.0.0.1:3001**. The server binds to loopback. Set `PORT` to change its port; use a reverse proxy for deployment.

## What works

All 646 catalog specialties have individual green-and-red illustrations. Existing homepage illustrations are retained; the rest are grouped into 53 compressed WebP sheets with a separate slot for each service. Catalog cards lazy-load and cache only the sheets they use; service detail and guide pages use the same visual language.

Customers can save named map-picked addresses, edit the reverse-geocoded description, and select one when publishing a service request. The request stores a snapshot of the selected address and derives its city on the server. Exact address details stay private from specialists until both participants accept; older requests without an address remain accessible.

Customer and specialist accounts now open on a dedicated responsive dashboard with grouped right navigation, real account summaries, recent requests and quick actions. Specialists submit their national ID at registration and upload both national-card and birth-certificate images before accessing work, specialties and their wallet. Both uploads unlock access immediately; manual approval is disabled. Receiving files does **not** claim that a person's identity has been independently verified. Uploaded files and national IDs remain encrypted and private.

The specialist **کیف پول** tab shows a persistent sandbox balance and the latest 50 payment attempts. Top-ups accept integer amounts from 10,000 to 5,000,000 toman and use the existing Zarinpal sandbox adapter. The stored amount and gateway verification control credits, each payment credits once, and failed/cancelled payments add nothing. Funds are for testing, with no withdrawals. Starting a new matching conversation costs 10,000 sandbox toman once, after an explicit confirmation. The dashboard counts refer to the request/chat marketplace; legacy reservation records remain in order history.

To manage homepage ads, register an ordinary customer account. From the app directory on the machine hosting the site's database, run `npm run admin -- grant <customer-mobile>`. Sign in with that account at `/admin`. Use `revoke` in place of `grant` to remove access. Campaigns can appear as a labelled homepage banner or a dismissible pop-up. New drafts start disabled. The newest saved eligible campaign takes each placement. A pop-up appears after a short delay, at most once per browser tab session per campaign.

- Sticky search header with normalized Persian/Arabic search, desktop category mega menu, keyboard navigation, city selection and mobile bottom navigation.
- Moon/sun theme control in the header, with saved light/dark preference and device-theme defaults. A first-party script applies the preference before styles paint; strict CSP remains enabled. Theme preference is stored only in browser localStorage, without account/address data.
- Customer workbook catalog: 19 specialty categories and 191 services; category filtering, search, sorting, saved services and individual detail pages.
- Three-step reservation: quantity, Persian date labels, arrival window, address, contact details, discount code and cost review.
- Server-calculated prices and `KHANE10` discount: 10%, capped at 100,000 toman. The fixed 50,000 toman reservation deposit is part of the total, not an extra fee.
- **Actual Zarinpal sandbox integration**: payment request, gateway redirect, server verification, receipt reference, retry after failure/cancellation and idempotent callbacks.
- Registration and password login using an Iranian mobile number; account-bound orders across devices, private HttpOnly sessions, password changes, unpaid-order cancellation and printable sandbox receipts.
- Shared header/account/checkout address picker: light vector map, mobile full-screen flow, editable street suggestion, required point/street/plaque, optional unit/postal code and persistent account defaults. Coverage categories use actual provider data, with an explicit city-catalog fallback when none exists.
- Help, service guides, terms and privacy pages; reduced-motion support and visible keyboard focus.

## Zarinpal sandbox

The customer specialties are imported from `customer files/4574316747930935043_2513751326103907.xlsx` using `python scripts/import-specialties.py`. The importer reads the source without modifying it, accounts for every non-empty cell, retains original cell references/names and fixes six obvious typos. Generated data lives in `server/catalog/customer-specialties.json`; the raw customer workbook is excluded from Git. The matching 14 original demo services retain their IDs and demonstration pricing from `server/catalog/demo-catalog.js`. New specialties have no fabricated prices/ratings; they show pending pricing, and booking/payment stays disabled until rates are configured. Existing demo prices are not customer-approved rates.

The catalog and persistent dark mode were deployed together on 2026-11-20 as `customer-dark-20261120-r1` at **https://achareh.kmoeini.ir**. Backup: `/opt/kmoeini-achareh/.deploy-backups/customer-dark-20261120-r1`. Only the existing application unit restarted; its environment/service/shared Nginx checksums, root resume page and neighboring PIDs were unchanged. The existing booking was retained. 48 automated checks passed (19 API, 25 component/theme, 4 production SSR), including saved/device theme preferences, blocked storage, pre-paint initialization and strict CSP delivery. Live HTTPS checks verified 191 specialties/19 categories, unpriced-service guards, theme assets/control, accounts, addresses and order access; exact generated QA records were removed afterward. A browser was unavailable for visual/device review.

No paid account or live merchant credential is required. As documented by Zarinpal, its sandbox accepts an arbitrary UUID. The project uses a fixed placeholder UUID by default and **only ever calls `sandbox.zarinpal.com`**. There is no live-payment mode or silent local simulator.

Optional settings: copy `.env.example` to `.env` and customize:

```dotenv
ZARINPAL_MERCHANT_ID=00000000-0000-4000-8000-000000000001
APP_BASE_URL=http://127.0.0.1:5173
```

`APP_BASE_URL` must be the browser origin, reachable by the browser when returning from Zarinpal. Defaults: port 5173 for `npm run dev`, port 3001 for `npm start`. On deployment set this to your public HTTPS origin; route `/api` to Express. Do not switch browser origins halfway through checkout.

### Try a payment

1. Open a service and choose **انتخاب زمان و ثبت سفارش**.
2. Choose quantity, day, arrival window and city. Enter fictional contact details, for example `09123456789` and a fictional address.
3. Optionally apply `KHANE10`, review the cost and accept the sandbox terms.
4. Click **پرداخت**. You are redirected to the actual Zarinpal sandbox, where its test flow is displayed. No card form is hosted by this project.
5. Return to the site. The server verifies the stored authority and amount before marking the order paid. The receipt and reference appear under **سفارش‌های من**.
6. Cancel at the gateway to test retry. The same order remains available; no duplicate booking is needed.

All application prices are in **toman**; the adapter multiplies by ten and explicitly sends **IRR** to request and verify. Callback `Status=OK` alone never grants a paid order. Verification codes 100 and 101 are accepted; the sandbox's HTTP 401 / error −51 is handled as unpaid. Network and configuration errors remain unverified and can be retried through the existing gateway session.

## Tests

```sh
npm test
npm run format:check
npm run test:production
```

`npm test` runs API/database tests and jsdom interaction tests. Coverage includes persistent orders, access boundaries, server-owned amounts, discount caps, failed/cancelled payments, repeated callbacks, gateway errors, currency conversion, mega-menu keyboard behavior, Arabic/Persian search, catalog sorting and retry without duplicate booking.

An explicit network check uses the real sandbox without completing a payment:

```sh
npm run test:sandbox
```

It creates an isolated in-memory order, requests a sandbox authority, confirms an unpaid verification does not grant payment, then tests retry and cancellation. Full hosted-gateway success is covered by deterministic API tests; completing the sandbox payment UI is a separate manual check. Automated component tests do not verify visual rendering or responsive layout in a real browser.

## Architecture

| Area                                 | Files                                               |
| ------------------------------------ | --------------------------------------------------- |
| App shell and History API routes     | `rontend/frontend/src/App.jsx`, `rontend/frontend/src/legacy/main.jsx`                       |
| Search and mega menu                 | `rontend/frontend/src/layout/Header.jsx`                                    |
| Home, catalog and service details    | `rontend/frontend/src/catalog/Home.jsx`, `rontend/frontend/src/catalog/Catalog.jsx`, `rontend/frontend/src/catalog/Detail.jsx` |
| Reservation, orders and receipts     | `rontend/frontend/src/orders/Checkout.jsx`, `rontend/frontend/src/orders/Orders.jsx`                |
| Help, articles and policies          | `rontend/frontend/src/catalog/Info.jsx`                                      |
| Shared UI, formatting and API client | `rontend/frontend/src/shared/ui.jsx`, `rontend/frontend/src/shared/lib.js`                          |
| Catalog and pricing                  | `server/catalog/catalog.js`, `server/catalog/pricing.js`            |
| SQLite API and migrations            | `server/app.js`                                     |
| Zarinpal sandbox adapter             | `server/payments/zarinpal.js`                                |

Production public pages are server-rendered and use real paths such as `/service/plumbing`. Express must serve the app, including deep links; a static `dist/` upload will not provide SSR or the booking API. Legacy hash links are migrated in the browser. Payment callbacks use a real server route and redirect back to the app. A partial unique index prevents multiple pending payments for the same booking. Request timeouts, write throttling, parameterized SQL, hashed order tokens and no-store API responses are included.

### API

| Endpoint                          | Purpose                                                                                                |
| --------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `GET /api/services`               | Catalog, cities and arrival windows                                                                    |
| `POST /api/quote`                 | Calculate `{service, quantity, coupon}` server-side                                                    |
| `POST /api/bookings`              | Create an order; returns `{id, ...pricing}` after account login                                        |
| `GET /api/bookings/:id`           | Read an order with the private session cookie or legacy bearer credential                              |
| `POST /api/bookings/:id/payments` | Request/resume a Zarinpal sandbox session; private session or legacy bearer credential required        |
| `POST /api/bookings/:id/cancel`   | Cancel an unpaid order without an active payment; private session or legacy bearer credential required |
| `GET /api/payments/callback`      | Receive `Authority` and `Status`, verify with the gateway and redirect                                 |

Bookings accept `{service, city, name, phone, address, date, slot, quantity, coupon}`. Client-supplied amounts are ignored. Private order data is never exposed through a public list or an order ID alone.

## Persistence and scope

SQLite persists to `data/bookings.sqlite`, excluded from Git. Existing base booking tables are retained; new order-details/payment tables are added automatically. Orders from the first template version have no access token and are not recoverable through the new private-orders UI.

Browser storage holds saved services, selected city and non-secret order references. New order credentials use 30-day HttpOnly session cookies, Secure and host-scoped in production. Legacy bearer tokens are migrated to sessions and removed from browser storage after a successful claim. No card details are collected. Mobile-number/password login and cross-device account access are implemented. SMS verification, forgotten-password recovery, real provider assignment, real money movement and refunds are not implemented. Paid reservations cannot be cancelled through the unpaid-cancellation action. Use fictional personal data. This is a portfolio application, not an operating service business; prices, ratings and capacity are illustrative. Node's built-in SQLite API emits an experimental warning.

## Design and credits

A compact marketplace layout with service-first navigation, terracotta accents, ordinary Persian copy, useful campaign banners and locally bundled photography. The design avoids oversized slogans and floating testimonial widgets.

- Photos: [Unsplash](https://unsplash.com); source identifiers in `rontend/public/images/SOURCES.md`.
- Icons: [Lucide](https://lucide.dev), ISC license.
- Typeface: [Vazirmatn](https://github.com/rastikerdar/vazirmatn), locally bundled variable WOFF2 with a Tahoma fallback. The SIL Open Font License is included at `rontend/public/fonts/OFL.txt`. No external font request is needed.
- Payment references: [official sandbox documentation](https://www.zarinpal.com/docs/paymentGateway/sandBox), [connection and verification](https://www.zarinpal.com/docs/paymentGateway/connectToGateway), [error codes](https://www.zarinpal.com/docs/paymentGateway/errorList).

## SEO and security

Production SSR, real service URLs, canonical links, Open Graph tags, Service/Breadcrumb JSON-LD, sitemap, robots rules, proper 404s and private-page noindex are implemented. Plumbing, building painting, refrigerator repair and patina pages have service-specific guidance. Set `SITE_URL` to the public origin and `SEO_INDEXABLE=true` on the production site. Preview deployments stay noindex.

## Staff access and tickets

Customers and specialists can open and follow tickets at `/support`. Staff reply and manage open and closed tickets at `/admin/support`. Admins use `/admin` for the homepage announcement, campaigns, order assignments and the support inbox.

Use a registered customer account dedicated to each staff member. From the running site's project directory, grant admin access with `npm run admin -- grant <mobile>` or support access with `npm run admin -- grant-support <mobile>`. Revoke access with `revoke` or `revoke-support`. These grants are checked on each API request.

Helmet, nonce-based CSP, same-origin JSON writes, request throttling, body limits, session isolation/expiry/logout and server-side payment verification are tested. These changes are hardening, not a security certification or ranking guarantee.

See the [SEO launch and reporting guide](docs/SEO-AND-SECURITY.md), [.env.production.example](.env.production.example) and [reverse-proxy example](deploy/nginx.conf.example). The marketplace is hosted at **https://achareh.kmoeini.ir**. The root domain hosts a separate site.

Additional endpoints: `GET /api/orders` lists only the current session?s orders; `POST /api/session/logout` revokes its access; `POST /api/bookings/:id/claim` migrates an authorized legacy order into the session. New bookings require a registered account and do not return a bearer credential. Legacy anonymous records remain stored and can be claimed only through their existing authorized browser.

For the current mobile/account/map release and exact deployed service, see [account and deployment update](docs/ACCOUNT-AND-MOBILE-UPDATE.md).

For unified address selection, map/geocoder providers, privacy, API details and genuine specialist coverage data, see [location experience](docs/LOCATION-EXPERIENCE.md).
