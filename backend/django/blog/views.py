import json
from uuid import uuid4

from django.conf import settings
from django.db import transaction
from django.http import JsonResponse
from django.utils import timezone
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_http_methods, require_safe

from marketplace.legacy_session import SessionServiceUnavailable, user_from_session

from .models import Post


def serialize(post, detail=False):
    data = {
        "slug": post.slug,
        "title": post.title,
        "category": post.category,
        "excerpt": post.excerpt,
        "cover": post.cover,
        "publishedAt": post.published_at,
    }
    if detail:
        data.update(body=post.body, published=post.published)
    return data


def failure(message, status):
    return JsonResponse({"error": message}, status=status)


@never_cache
@require_safe
def public_posts(request, slug=None):
    posts = Post.objects.filter(published=True).order_by("-published_at", "slug")
    if slug:
        post = posts.filter(slug=slug).first()
        return JsonResponse(serialize(post, detail=True)) if post else failure("مقاله پیدا نشد.", 404)
    return JsonResponse({"posts": [serialize(post) for post in posts.defer("body")]})


@never_cache
@require_http_methods(["GET", "POST", "PUT", "DELETE"])
def manage_posts(request, slug=None):
    try:
        user = user_from_session(request)
    except SessionServiceUnavailable:
        return failure("سرویس ورود در دسترس نیست.", 503)
    if not user:
        return failure("ابتدا وارد حساب شوید.", 401)
    if not user.get("admin"):
        return failure("دسترسی مدیریت لازم است.", 403)
    if request.method == "GET":
        if slug:
            post = Post.objects.filter(slug=slug).first()
            return JsonResponse(serialize(post, detail=True)) if post else failure("مقاله پیدا نشد.", 404)
        return JsonResponse({"posts": [
            {**serialize(post), "published": post.published}
            for post in Post.objects.order_by("-updated_at", "slug").defer("body")
        ]})
    if (
        request.headers.get("Origin") not in settings.SAVED_SERVICES_ORIGINS
        or request.headers.get("Sec-Fetch-Site") == "cross-site"
        or request.content_type != "application/json"
    ):
        return failure("درخواست معتبر نیست.", 403)
    if (request.method == "POST") == bool(slug):
        return failure("مسیر درخواست معتبر نیست.", 405)
    with transaction.atomic():
        post = Post.objects.select_for_update().filter(slug=slug).first() if slug else Post(slug=uuid4().hex)
        if post is None:
            return failure("مقاله پیدا نشد.", 404)
        if request.method == "DELETE":
            post.delete()
            return JsonResponse({"ok": True})
        try:
            data = json.loads(request.body)
        except (ValueError, UnicodeError):
            return failure("اطلاعات مقاله معتبر نیست.", 400)
        if not isinstance(data, dict):
            return failure("اطلاعات مقاله معتبر نیست.", 400)
        for field, minimum, maximum in (
            ("title", 2, 140), ("category", 0, 60), ("excerpt", 2, 300),
            ("body", 2, 40000), ("cover", 0, 20),
        ):
            value = data.get(field, "")
            if not isinstance(value, str) or not minimum <= len(value.strip()) <= maximum:
                return failure("عنوان، خلاصه و متن مقاله را بررسی کنید.", 400)
            setattr(post, field, value.strip())
        published = data.get("published", False)
        if not isinstance(published, bool) or post.cover not in {"", "cleaning", "sofa", "plumbing"}:
            return failure("وضعیت یا تصویر مقاله معتبر نیست.", 400)
        if published and not post.published:
            post.published_at = timezone.now()
        post.published = published
        post.save()
    return JsonResponse(serialize(post, detail=True), status=200 if slug else 201)
