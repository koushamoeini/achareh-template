# خانه‌یار | Khaneyar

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

- Sticky search header with normalized Persian/Arabic search, desktop category mega menu, keyboard navigation, city selection and mobile bottom navigation.
- Six categories and sixteen services; catalog filtering, sorting, locally saved services, individual service pages, included/excluded work and price breakdowns.
- Three-step reservation: quantity, Persian date labels, arrival window, address, contact details, discount code and cost review.
- Server-calculated prices and `KHANE10` discount: 10%, capped at 100,000 toman. The fixed 50,000 toman reservation deposit is part of the total, not an extra fee.
- **Actual Zarinpal sandbox integration**: payment request, gateway redirect, server verification, receipt reference, retry after failure/cancellation and idempotent callbacks.
- Private order retrieval using a per-order bearer token; unpaid order cancellation with confirmation; printable sandbox receipts.
- Help, service guides, terms and privacy pages; reduced-motion support and visible keyboard focus.

## Zarinpal sandbox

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
npm run build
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
| App shell and hash routes            | `src/main.jsx`                                      |
| Search and mega menu                 | `src/Header.jsx`                                    |
| Home, catalog and service details    | `src/Home.jsx`, `src/Catalog.jsx`, `src/Detail.jsx` |
| Reservation, orders and receipts     | `src/Checkout.jsx`, `src/Orders.jsx`                |
| Help, articles and policies          | `src/Info.jsx`                                      |
| Shared UI, formatting and API client | `src/ui.jsx`, `src/lib.js`                          |
| Catalog and pricing                  | `server/catalog.js`, `server/pricing.js`            |
| SQLite API and migrations            | `server/app.js`                                     |
| Zarinpal sandbox adapter             | `server/zarinpal.js`                                |

Hash routes allow refresh and direct linking without a hosting rewrite. Payment callbacks use a real server route and redirect back to the app. A partial unique index prevents multiple pending payments for the same booking. Request timeouts, write throttling, parameterized SQL, hashed order tokens and no-store API responses are included.

### API

| Endpoint                          | Purpose                                                                 |
| --------------------------------- | ----------------------------------------------------------------------- |
| `GET /api/services`               | Catalog, cities and arrival windows                                     |
| `POST /api/quote`                 | Calculate `{service, quantity, coupon}` server-side                     |
| `POST /api/bookings`              | Create an order; returns `{id, token, ...pricing}`                      |
| `GET /api/bookings/:id`           | Read an order with `Authorization: Bearer <token>`                      |
| `POST /api/bookings/:id/payments` | Request/resume a Zarinpal sandbox session; bearer token required        |
| `POST /api/bookings/:id/cancel`   | Cancel an unpaid order without an active payment; bearer token required |
| `GET /api/payments/callback`      | Receive `Authority` and `Status`, verify with the gateway and redirect  |

Bookings accept `{service, city, name, phone, address, date, slot, quantity, coupon}`. Client-supplied amounts are ignored. Private order data is never exposed through a public list or an order ID alone.

## Persistence and scope

SQLite persists to `data/bookings.sqlite`, excluded from Git. Existing base booking tables are retained; new order-details/payment tables are added automatically. Orders from the first template version have no access token and are not recoverable through the new private-orders UI.

Browser storage holds saved services, selected city and private order references. No card details are collected. There is no phone login, SMS, cross-device recovery, real provider assignment, real money movement or refund API. Paid reservations cannot be cancelled through the unpaid-cancellation action. Use fictional personal data. This is a portfolio application, not an operating service business; prices, ratings and capacity are illustrative. Node's built-in SQLite API emits an experimental warning.

## Design and credits

A compact marketplace layout with service-first navigation, terracotta accents, ordinary Persian copy, useful campaign banners and locally bundled photography. The design avoids oversized slogans and floating testimonial widgets.

- Photos: [Unsplash](https://unsplash.com); source identifiers in `public/images/SOURCES.md`.
- Icons: [Lucide](https://lucide.dev), ISC license.
- Typeface: [Vazirmatn](https://github.com/rastikerdar/vazirmatn), locally bundled variable WOFF2 with a Tahoma fallback. The SIL Open Font License is included at `public/fonts/OFL.txt`. No external font request is needed.
- Payment references: [official sandbox documentation](https://www.zarinpal.com/docs/paymentGateway/sandBox), [connection and verification](https://www.zarinpal.com/docs/paymentGateway/connectToGateway), [error codes](https://www.zarinpal.com/docs/paymentGateway/errorList).
