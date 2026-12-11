from unittest.mock import patch

from django.test import TestCase

from catalog_api.models import ServiceCatalog


class SavedServicesTests(TestCase):
    endpoint = "/api/saved-services"
    origin = "http://127.0.0.1:3100"

    def setUp(self):
        ServiceCatalog.objects.create(pk=1, payload={"services": [{"id": "plumbing"}]})

    def test_guest_cannot_read_or_save(self):
        self.assertEqual(self.client.get(self.endpoint).status_code, 401)
        self.assertEqual(self.client.put(
            self.endpoint + "/plumbing", {}, content_type="application/json", HTTP_ORIGIN=self.origin,
        ).status_code, 401)

    @patch("saved_services.views.account_from_session")
    def test_saves_are_idempotent_and_isolated_between_accounts(self, session):
        url = self.endpoint + "/plumbing"
        session.return_value = "first-user"
        for _ in range(2):
            self.assertEqual(self.client.put(url, {}, content_type="application/json", HTTP_ORIGIN=self.origin).status_code, 200)
        self.assertEqual(self.client.get(self.endpoint).json(), {"ids": ["plumbing"]})
        session.return_value = "second-user"
        self.assertEqual(self.client.get(self.endpoint).json(), {"ids": []})
        self.assertEqual(self.client.delete(url, {}, content_type="application/json", HTTP_ORIGIN=self.origin).status_code, 200)
        session.return_value = "first-user"
        self.assertEqual(self.client.get(self.endpoint).json(), {"ids": ["plumbing"]})
        self.assertEqual(self.client.delete(url, {}, content_type="application/json", HTTP_ORIGIN=self.origin).status_code, 200)
        self.assertEqual(self.client.get(self.endpoint).json(), {"ids": []})

    @patch("saved_services.views.account_from_session", return_value="first-user")
    def test_cross_origin_mutations_and_invalid_service_ids_are_rejected(self, session):
        self.assertEqual(self.client.put(
            self.endpoint + "/plumbing", {}, content_type="application/json", HTTP_ORIGIN="https://invalid.example",
        ).status_code, 403)
        self.assertEqual(self.client.put(
            self.endpoint + "/unknown", {}, content_type="application/json", HTTP_ORIGIN=self.origin,
        ).status_code, 404)
