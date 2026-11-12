# خانه‌یار | Khaneyar

A Persian, right-to-left home services marketplace portfolio template inspired by the service discovery patterns of Achareh and Sanjagh. Original branding and layout; no affiliation with either company.

## Run locally

Requires **Node.js 24+** and npm.

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:5173. Vite proxies `/api` to Express on port 3001.

```sh
npm test
npm run build
npm start
```

The production site and API run together at http://127.0.0.1:3001. Set `PORT` to override the port. The server binds to loopback by default.

## Features

- Persian content, RTL layout, responsive service cards and category navigation.
- Service search, category filtering, city selection, keyboard accessible native booking dialog, FAQ disclosures.
- Booking API with server-side validation and parameterized SQLite writes. Mobile numbers accept Persian digits in the UI.
- SQLite data persists in `data/bookings.sqlite`, which is excluded from Git.
- Reduced-motion support, visible keyboard focus, labeled form inputs, lazy-loaded service photography.

## Architecture

`src/main.jsx` implements the React interface. `src/style.css` contains responsive styling. `server/catalog.js` is the demonstration catalog. `server/app.js` creates the API and schema; `server/index.js` serves the production bundle. Tests use an isolated temporary database and verify validation, persistence and the absence of a public booking list.

### API

- `GET /api/services`: service and category catalog.
- `POST /api/bookings`: `{service, city, name, phone, address, date}`; returns `{id, status}` with HTTP 201. Invalid input returns HTTP 400.

Bookings deliberately have no public read endpoint because they contain personal information. The confirmation provides a reference code, not a provider dispatch or an appointment guarantee. The tracking menu explains that limitation. Use fictional personal data for demonstrations.

## Scope

This is a job portfolio template, not an operational marketplace. Prices, review counts and ratings are demonstration data. Provider assignment, authentication, payments, SMS and customer support integrations are not implemented. Before public production use, add authentication, abuse controls, a privacy policy and a booking management workflow. Node's built-in SQLite API currently emits an experimental warning.

## Design and assets

Warm off-white, forest green and muted amber, Vazirmatn typography, editorial photography, thin borders and restrained motion. The layout prioritizes finding a service rather than generic promotional sections.

- Photography: locally stored downloads from [Unsplash](https://unsplash.com), source photo IDs in `public/images/SOURCES.md`.
- Icons: [Lucide](https://lucide.dev), ISC license.
- Typeface: [Vazirmatn](https://github.com/rastikerdar/vazirmatn), SIL Open Font License, loaded through Google Fonts with a Tahoma fallback.

Images are bundled locally; only the web font needs an external request. No API keys or environment secrets are required.
