from django.db import models


class ServiceCatalog(models.Model):
    payload = models.JSONField()


class Category(models.Model):
    slug = models.SlugField(max_length=100, primary_key=True)
    name = models.CharField(max_length=120)
    icon = models.CharField(max_length=40)


class Subcategory(models.Model):
    slug = models.SlugField(max_length=100, primary_key=True)
    category = models.ForeignKey(Category, on_delete=models.PROTECT)
    name = models.CharField(max_length=120)
    icon = models.CharField(max_length=40)


class Service(models.Model):
    class Area(models.TextChoices):
        LOCAL = "local"
        NATIONAL = "national"

    id = models.CharField(max_length=100, primary_key=True)
    slug = models.SlugField(max_length=100, unique=True)
    subcategory = models.ForeignKey(Subcategory, on_delete=models.PROTECT)
    service_area = models.CharField(max_length=8, choices=Area.choices)
    is_active = models.BooleanField(default=True)
    general_indexable = models.BooleanField(default=False)
    updated_at = models.DateTimeField(auto_now=True)


class City(models.Model):
    slug = models.SlugField(max_length=100, primary_key=True)
    name = models.CharField(max_length=100)
    is_active = models.BooleanField(default=False)


class CityService(models.Model):
    city = models.ForeignKey(City, on_delete=models.CASCADE)
    service = models.ForeignKey(Service, on_delete=models.CASCADE)
    city_indexable = models.BooleanField(default=False)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["city", "service"], name="unique_city_service")
        ]


class ServiceSlugHistory(models.Model):
    slug = models.SlugField(max_length=100, primary_key=True)
    service = models.ForeignKey(Service, on_delete=models.CASCADE)
