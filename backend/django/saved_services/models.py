from django.db import models


class SavedService(models.Model):
    account_id = models.CharField(max_length=64)
    service_id = models.CharField(max_length=180)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["account_id", "service_id"], name="one_save_per_account_service"),
        ]
