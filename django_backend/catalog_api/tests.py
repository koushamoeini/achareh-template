from django.test import TestCase

from .models import ServiceCatalog


class ServiceCatalogContractTests(TestCase):
    def test_existing_api_shape_is_preserved(self):
        payload = {
            "categories": [{"id": "install", "name": "تأسیسات"}],
            "services": [{"id": "plumbing", "name": "لوله‌کشی", "price": None}],
            "cities": ["تهران"],
            "timeSlots": ["09:00"],
        }
        ServiceCatalog.objects.create(pk=1, payload=payload)

        response = self.client.get("/api/services")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), payload)
        self.assertIn("no-store", response.headers["Cache-Control"])

    def test_missing_import_is_reported_as_unavailable(self):
        self.assertEqual(self.client.get("/api/services").status_code, 503)
