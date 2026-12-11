# Next.js, Django and PostgreSQL migration

This branch is a preview. The current deployment remains on Vite, Express and SQLite. Next.js reuses the Persian React screens, CSS, image assets and SEO rules. Django implements the catalog and account-scoped saved services on PostgreSQL. Other API calls go to Express until each workflow is ported and tested.

| Area | Source | Current boundary |
| --- | --- | --- |
| Page delivery and metadata | `app/` | Next.js routes and server rendering |
| Screen components and styles | `rontend/src/` | Shared with the current Vite release until visual parity is verified |
| SEO and API origin configuration | `shared/` | Shared SEO rules and one configuration source for Next server fetches and browser API rewrites |
| Catalog | `backend/django/catalog_api/` | Django catalog response backed by PostgreSQL |
| Saved services | `backend/django/saved_services/` | PostgreSQL rows keyed to the account resolved through the legacy session API |
| Blog and editorial management | `backend/django/blog/` | Drafts and published articles stored in PostgreSQL |
| Accounts, documents, requests, messages, wallet and payments | `server/` | Existing Express and SQLite implementation, still required |

Use the [clean-coding skill](../.agents/skills/clean-coding/SKILL.md) for workflow ports. A migrated feature belongs to its own Django app when it has separate rules and data ownership. Keep the compatibility proxy in Next at the routing boundary until Django has equivalent endpoints.

```text
frontend/
  app/          Next routes, metadata and API routing
  public/       Images, fonts and other static assets
  src/
    account/    Sign-in and dashboard screens
    admin/      Staff and advertising screens
    catalog/    Homepage, catalog and service details
    layout/     Navigation, theme and shared page controls
    location/   Address picker and map
    orders/     Reservation and order history
    work/       Requests, chat and specialist tools
    shared/     Frontend UI and API helpers
    styles/     Shared CSS, loaded in the existing order
    tests/      Frontend behavior tests
    legacy/     Vite entry points
backend/
  django/       Django settings, catalog app and migrations
server/         Express compatibility backend for unmigrated workflows
shared/         Contracts and rules used across the JavaScript stacks
```

Run the existing API locally with `npm run dev`, then use `npm run dev:next` in another terminal. Open `http://127.0.0.1:3100`. Set `APP_BASE_URL=http://127.0.0.1:3100` for the preview API process if testing browser writes through Next, so the existing origin validation uses the visible host.

To try the Django catalog, create a separate PostgreSQL database and set `PGDATABASE`, `PGUSER`, `PGPASSWORD`, `PGHOST` and `PGPORT`. Install `backend/django/requirements.txt`, then run:

```powershell
curl.exe -fsS http://127.0.0.1:3001/api/services -o data/catalog-preview.json
python backend/django/manage.py migrate
python backend/django/manage.py import_catalog data/catalog-preview.json
python backend/django/manage.py runserver 127.0.0.1:8000
```

Set `KHANEYAR_CATALOG_ORIGIN=http://127.0.0.1:8000` before starting Next and Express. Next renders the PostgreSQL catalog, and Express validates new work requests and specialties against the same active services. Leave `SEO_INDEXABLE` unset for this preview. Import a catalog snapshot only during setup or an intentional replacement, because it replaces catalog edits.

The staff workspace uses `/admin` for management and `/admin/support` for tickets. Service management lives at `/admin/services`; deploy its `/api/admin/services` API to Django alongside the catalog and saved-services routes. Archiving a service hides it from new requests without removing its ID or existing work.

Before any cutover, port the remaining authenticated APIs and compare their contracts against the existing tests. The SQLite transfer needs to preserve IDs and relationships, session and password compatibility, encrypted documents, and the wallet and payment history. Test the import against a restored copy before changing the production service. Compare the rendered UI at the same viewport widths and verify canonical URLs, redirects, 404s, sitemaps and private-page indexing rules.
