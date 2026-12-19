import os

SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY", "local-migration-preview-only")
DEBUG = False
ALLOWED_HOSTS = ["localhost", "127.0.0.1"]
ROOT_URLCONF = "marketplace.urls"
INSTALLED_APPS = ["catalog_api", "saved_services", "blog", "marketplace_storage"]
LEGACY_AUTH_ORIGIN = os.environ.get("LEGACY_AUTH_ORIGIN", "http://127.0.0.1:3001")
SAVED_SERVICES_ORIGINS = {
    origin.strip() for origin in os.environ.get(
        "SAVED_SERVICES_ORIGINS", "http://127.0.0.1:3100,http://127.0.0.1:5173"
    ).split(",") if origin.strip()
}
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": os.environ.get("PGDATABASE", "khaneyar_dev"),
        "USER": os.environ.get("PGUSER", "postgres"),
        "PASSWORD": os.environ.get("PGPASSWORD", ""),
        "HOST": os.environ.get("PGHOST", "127.0.0.1"),
        "PORT": os.environ.get("PGPORT", "5432"),
    }
}
