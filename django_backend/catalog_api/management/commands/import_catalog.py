import json
from pathlib import Path

from django.core.management.base import BaseCommand, CommandError

from catalog_api.models import ServiceCatalog


class Command(BaseCommand):
    help = "Import the existing marketplace catalog without changing its API shape."

    def add_arguments(self, parser):
        parser.add_argument("snapshot", type=Path)

    def handle(self, *args, **options):
        payload = json.loads(options["snapshot"].read_text(encoding="utf-8-sig"))
        keys = ("categories", "services", "cities", "timeSlots")
        if not isinstance(payload, dict) or any(
            not isinstance(payload.get(key), list) or not payload[key] for key in keys
        ):
            raise CommandError("The snapshot does not match the catalog API.")
        ServiceCatalog.objects.update_or_create(pk=1, defaults={"payload": payload})
        self.stdout.write(self.style.SUCCESS(f"Imported {len(payload['services'])} services."))
