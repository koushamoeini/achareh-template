from django.db import models


class ServiceCatalog(models.Model):
    payload = models.JSONField()
