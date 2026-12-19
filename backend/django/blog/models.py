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


class PostComment(models.Model):
    post = models.ForeignKey(Post, on_delete=models.CASCADE, related_name="comments")
    parent = models.ForeignKey(
        "self", on_delete=models.CASCADE, null=True, blank=True, related_name="replies"
    )
    visitor = models.UUIDField()
    name = models.CharField(max_length=60)
    body = models.CharField(max_length=1500)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [
            models.Index(fields=["post", "parent", "-created_at"]),
            models.Index(fields=["visitor", "-created_at"]),
        ]


class PostRating(models.Model):
    post = models.ForeignKey(Post, on_delete=models.CASCADE, related_name="ratings")
    visitor = models.UUIDField()
    account = models.UUIDField(null=True, blank=True)
    value = models.PositiveSmallIntegerField()

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["post", "visitor"], name="blog_rating_per_visitor"),
            models.UniqueConstraint(fields=["post", "account"], name="blog_rating_per_account"),
            models.CheckConstraint(
                condition=models.Q(value__gte=1, value__lte=5), name="blog_rating_range"
            ),
        ]
