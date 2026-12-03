# Next.js, Django and PostgreSQL migration

This branch is a preview. The current deployment remains on Vite, Express and SQLite. Next.js reuses the Persian React screens, CSS, image assets and SEO rules. Django implements the catalog endpoint on PostgreSQL. All other API calls go to Express until each workflow is ported and tested.

Run the existing API locally with `npm run dev`, then use `npm run dev:next` in another terminal. Open `http://127.0.0.1:3100`. Set `APP_BASE_URL=http://127.0.0.1:3100` for the preview API process if testing browser writes through Next, so the existing origin validation uses the visible host.

To try the Django catalog, create a separate PostgreSQL database and set `PGDATABASE`, `PGUSER`, `PGPASSWORD`, `PGHOST` and `PGPORT`. Install `django_backend/requirements.txt`, then run:

```powershell
curl.exe -fsS http://127.0.0.1:3001/api/services -o data/catalog-preview.json
python django_backend/manage.py migrate
python django_backend/manage.py import_catalog data/catalog-preview.json
python django_backend/manage.py runserver 127.0.0.1:8000
```

Set `KHANEYAR_CATALOG_ORIGIN=http://127.0.0.1:8000` before starting Next to route catalog requests to Django. Leave `SEO_INDEXABLE` unset for this preview.

Before any cutover, port the remaining authenticated APIs and compare their contracts against the existing tests. The SQLite transfer needs to preserve IDs and relationships, session and password compatibility, encrypted documents, and the wallet and payment history. Test the import against a restored copy before changing the production service. Compare the rendered UI at the same viewport widths and verify canonical URLs, redirects, 404s, sitemaps and private-page indexing rules.
