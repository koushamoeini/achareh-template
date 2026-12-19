from unittest.mock import patch

from django.test import TestCase, override_settings

from .models import Service, ServiceCatalog, ServiceSlugHistory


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

    def test_mixed_snapshot_counts_only_active_grouped_services(self):
        legacy = {"id": "legacy", "category": "install"}
        active = {"id": "plumbing", "category": "install", "subcategory": "pipes"}
        archived = {**active, "id": "old", "active": False}
        payload = {
            "categories": [{"id": "install", "subcategories": [
                {"id": "pipes", "count": 2}, {"id": "other", "count": 1},
            ]}],
            "services": [legacy, active, archived],
        }
        ServiceCatalog.objects.create(pk=1, payload=payload)

        data = self.client.get("/api/services").json()

        self.assertEqual(data["services"], [legacy, active])
        self.assertEqual(data["categories"][0]["subcategories"], [
            {"id": "pipes", "count": 1}, {"id": "other", "count": 0},
        ])
        self.assertEqual(ServiceCatalog.objects.get(pk=1).payload, payload)

    def test_missing_import_is_reported_as_unavailable(self):
        self.assertEqual(self.client.get("/api/services").status_code, 503)


class LaunchCatalogTests(TestCase):
    def setUp(self):
        ServiceCatalog.objects.create(pk=1, payload={
            "categories": [{"id": "all", "name": "همه خدمات"}],
            "services": [
                {"id": "plumbing", "name": "نام قبلی", "active": True},
                {"id": Service.objects.get(slug="ambulance-service").id, "name": "آمبولانس"},
            ],
            "cities": ["تهران"],
            "timeSlots": [],
        })

    def test_launch_registry_and_legacy_lookup(self):
        self.assertEqual(Service.objects.count(), 545)
        self.assertEqual(Service.objects.filter(service_area="national").count(), 63)
        public = self.client.get("/api/catalog").json()
        self.assertEqual(len(public["categories"]), 10)
        self.assertEqual(sum(len(group.get("subcategories", [])) for group in public["categories"]), 70)
        self.assertEqual(public["activeCities"], {"tehran": "تهران"})
        self.assertEqual([row["id"] for row in public["services"]], ["plumbing"])
        self.assertEqual(public["services"][0]["slug"], "faucet-installation-repair")
        self.assertFalse(public["services"][0]["general_indexable"])
        self.assertEqual(self.client.get("/api/catalog/routes/plumbing").json()["slug"], "faucet-installation-repair")

    @override_settings(SAVED_SERVICES_ORIGINS=["http://127.0.0.1:3100"])
    @patch("catalog_api.views.user_from_session", return_value={"admin": True})
    def test_admin_slug_change_preserves_id_and_reserves_previous_slug(self, session):
        response = self.client.put(
            "/api/admin/services/plumbing",
            {"name": "تعمیر شیرآلات", "slug": "edited-faucet-repair", "general_indexable": True},
            content_type="application/json",
            HTTP_ORIGIN="http://127.0.0.1:3100",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["id"], "plumbing")
        self.assertEqual(ServiceSlugHistory.objects.get(pk="faucet-installation-repair").service_id, "plumbing")
        self.assertEqual(self.client.get("/api/catalog/routes/faucet-installation-repair").json()["slug"], "edited-faucet-repair")
        self.assertTrue(self.client.get("/api/catalog").json()["services"][0]["general_indexable"])
