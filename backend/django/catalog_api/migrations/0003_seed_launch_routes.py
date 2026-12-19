import json
from pathlib import Path

from django.db import migrations


def seed_routes(apps, schema_editor):
    source = Path(__file__).resolve().parents[4] / "shared/catalog/launch-catalog.json"
    manifest = json.loads(source.read_text(encoding="utf-8-sig"))
    category = apps.get_model("catalog_api", "Category")
    subcategory = apps.get_model("catalog_api", "Subcategory")
    service = apps.get_model("catalog_api", "Service")
    history = apps.get_model("catalog_api", "ServiceSlugHistory")
    city = apps.get_model("catalog_api", "City")
    city.objects.create(slug="tehran", name="تهران", is_active=True)
    for group in manifest["categories"]:
        category.objects.create(slug=group["id"], name=group["name"], icon=group["icon"])
        subcategory.objects.bulk_create([
            subcategory(slug=sub["id"], category_id=group["id"], name=sub["name"], icon=sub["icon"])
            for sub in group["subcategories"]
        ])
    service.objects.bulk_create([
        service(
            id=row["id"], slug=row["slug"], subcategory_id=row["subcategory"],
            service_area=row["service_area"], is_active=row["active"],
        )
        for row in manifest["services"]
    ])
    current_slugs = {row["slug"] for row in manifest["services"]}
    history.objects.bulk_create([
        history(slug=row["id"], service_id=row["id"])
        for row in manifest["services"] if row["id"] not in current_slugs
    ])


class Migration(migrations.Migration):
    dependencies = [("catalog_api", "0002_service_url_registry")]
    operations = [migrations.RunPython(seed_routes, migrations.RunPython.noop)]
