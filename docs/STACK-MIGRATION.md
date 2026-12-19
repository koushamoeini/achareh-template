# Next.js, Django and PostgreSQL migration

Next.js renders the storefront. Django manages the PostgreSQL schema and serves catalog, blog and saved-service APIs. The remaining Express endpoints retain their API contracts and can use the same PostgreSQL database through the `marketplace` schema.

| Area | Source | Current boundary |
| --- | --- | --- |
| Page delivery and metadata | `frontend/app/` | Next.js routes and server rendering |
| Screen components and styles | `rontend/src/` | Shared with the current Vite release until visual parity is verified |
| SEO and API origin configuration | `shared/` | Shared SEO rules and one configuration source for Next server fetches and browser API rewrites |
| Catalog | `backend/django/catalog_api/` | Django catalog response backed by PostgreSQL |
| Saved services | `backend/django/saved_services/` | PostgreSQL rows keyed to the account resolved through the legacy session API |
| Blog and editorial management | `backend/django/blog/` | Drafts and published articles stored in PostgreSQL |
| Accounts, documents, requests, messages, wallet and payments | `server/`, `backend/django/marketplace_storage/` | Express compatibility handlers and PostgreSQL tables managed by Django |

Use the [clean-coding skill](../.agents/skills/clean-coding/SKILL.md) for workflow ports. A migrated feature belongs to its own Django app when it has separate rules and data ownership. Keep the compatibility proxy in Next at the routing boundary until Django has equivalent endpoints.

```text
frontend/
  app/          Next routes and metadata
    _data/      Server-side catalog, blog and session reads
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
server/
  accounts/     Sessions, identity and dashboard summaries
  catalog/      Legacy catalog, pricing and source data
  payments/     Specialist wallet and payment gateway
  staff/        Staff tools and advertising
  work/         Requests, conversations, specialists and addresses
shared/
  catalog/      Launch taxonomy and service slug manifest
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

The staff workspace uses `/admin/` for management, `/admin/support/` for tickets and `/admin/services/` for the catalog. Staff can edit a service's slug, category, price ranges and independent indexing flags. Archiving preserves the service ID and existing work. The original catalog API remains available for legacy clients. Next reads the published registry from `/api/catalog`.

Specialist identity review uses `/admin/identity/` for support and admin. Express stores encrypted files under `data/private-identity/` and keeps file references and review decisions in the marketplace database. Include the private directory and identity key in a coordinated restore. The upstream upload allowance for `PUT /api/professional/identity/video` is 5 MB and for `PUT /api/professional/documents/*` is 900 KB.

The launch manifest records the 545 workbook rows and the Word taxonomy. The Django migration adds catalog routes to PostgreSQL using the existing IDs. Category pages live under `/category/`. General service pages use `/services/{service}/` and keep the same slug regardless of category. Local services have a page for each active city, starting with `/services/{service}/tehran/`. Django records prior service slugs for 301 redirects.

Each service starts with both indexing flags off. Approve a page's content in service management before exposing it to search. City pages also need a listed, active specialist. Set `SEO_INDEXABLE=true` only with the production `SITE_URL` configured for canonical and sitemap URLs.

## Consolidate marketplace storage

1. Set the same PostgreSQL connection for Django and Express. Run `python backend/django/manage.py migrate`.
2. Rehearse on an isolated PostgreSQL database with a SQLite backup. Stop the SQLite writer for the final copy and retain PostgreSQL and SQLite backups along with the encryption key and private media.
3. Run `python backend/django/manage.py import_marketplace_sqlite /path/to/snapshot.sqlite` against the empty marketplace schema in the production database. The command checks foreign keys, copies rows with their original IDs, verifies each table against the snapshot, and records the completed import. It refuses to overwrite an imported schema.
4. Start Express with `MARKETPLACE_STORAGE=postgres` and the same `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER` and `PGPASSWORD` as Django. One Express process owns the marketplace writer connection. Use a fresh PostgreSQL backup to recover once the PostgreSQL writer has accepted new traffic.

Use `MARKETPLACE_TEST_POSTGRES=1 npm run test:api` with a disposable PostgreSQL test database to test the compatibility handlers in temporary schemas. SQLite remains available for migration input and compatibility fixtures.
