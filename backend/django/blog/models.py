from django.db import models


class Post(models.Model):
    slug = models.SlugField(max_length=48, unique=True)
    title = models.CharField(max_length=140)
    category = models.CharField(max_length=60, blank=True)
    excerpt = models.CharField(max_length=300)
    body = models.TextField()
    cover = models.CharField(max_length=20, blank=True)
    published = models.BooleanField(default=False)
    published_at = models.DateTimeField(null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)
