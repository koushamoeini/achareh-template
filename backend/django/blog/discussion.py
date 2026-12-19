import json
from datetime import timedelta
from uuid import UUID, uuid4

from django.conf import settings
from django.core.paginator import Paginator
from django.db import transaction
from django.db.models import Avg, Count, Prefetch
from django.http import JsonResponse
from django.utils import timezone
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_http_methods

from marketplace.legacy_session import SessionServiceUnavailable, StaffAccount, account_from_session

from .models import Post, PostComment, PostRating
from .views import failure


VISITOR_COOKIE = "khaneyar_blog_visitor"


def comment_data(comment):
    return {
        "id": comment.id,
        "name": comment.name,
        "body": comment.body,
        "createdAt": comment.created_at,
    }


def existing_rating(post, visitor, account):
    own = post.ratings.filter(account=account).first() if account else None
    return own or post.ratings.filter(visitor=visitor, account__isnull=True).first()


def ratings_for(post, visitor, account):
    rating = existing_rating(post, visitor, account)
    return {
        **post.ratings.aggregate(average=Avg("value"), count=Count("id")),
        "mine": rating.value if rating else None,
    }


@never_cache
@require_http_methods(["GET", "POST", "PUT"])
def discussion(request, slug):
    post = Post.objects.filter(slug=slug, published=True).first()
    if post is None:
        return failure("مقاله پیدا نشد.", 404)

    try:
        visitor = UUID(request.COOKIES.get(VISITOR_COOKIE, ""))
        new_visitor = False
    except ValueError:
        visitor = uuid4()
        new_visitor = True

    account = None
    if request.method != "POST":
        try:
            account = account_from_session(request)
        except StaffAccount:
            pass
        except SessionServiceUnavailable:
            if request.method == "PUT":
                return failure("سرویس ورود در دسترس نیست.", 503)

    if request.method == "GET":
        roots = post.comments.filter(parent__isnull=True).order_by("-created_at", "-id")
        roots = roots.prefetch_related(
            Prefetch("replies", queryset=PostComment.objects.order_by("created_at", "id"))
        )
        try:
            page_number = max(1, int(request.GET.get("page", 1)))
        except ValueError:
            return failure("شماره صفحه معتبر نیست.", 400)
        page = Paginator(roots, 15).get_page(page_number)
        response = JsonResponse({
            "ratings": ratings_for(post, visitor, account),
            "canRate": bool(account),
            "commentCount": post.comments.count(),
            "comments": [
                {**comment_data(comment), "replies": [comment_data(reply) for reply in comment.replies.all()]}
                for comment in page
            ],
            "nextPage": page.next_page_number() if page.has_next() else None,
        })
    else:
        if (
            request.headers.get("Origin") not in settings.SAVED_SERVICES_ORIGINS
            or request.headers.get("Sec-Fetch-Site") == "cross-site"
            or request.content_type != "application/json"
        ):
            return failure("درخواست معتبر نیست.", 403)
        if len(request.body) > 16000:
            return failure("متن بیش از حد طولانی است.", 413)
        try:
            data = json.loads(request.body)
        except (ValueError, UnicodeError):
            return failure("اطلاعات ارسالی معتبر نیست.", 400)
        if not isinstance(data, dict):
            return failure("اطلاعات ارسالی معتبر نیست.", 400)
        response = rate(post, visitor, account, data) if request.method == "PUT" else add_comment(post, visitor, data)

    if new_visitor and response.status_code < 400:
        response.set_cookie(
            VISITOR_COOKIE,
            str(visitor),
            max_age=365 * 24 * 60 * 60,
            httponly=True,
            secure=request.is_secure() or request.headers.get("X-Forwarded-Proto") == "https",
            samesite="Lax",
        )
    return response


def rate(post, visitor, account, data):
    if not account:
        return failure("برای امتیازدهی وارد حساب شوید.", 401)
    value = data.get("value")
    if type(value) is not int or not 1 <= value <= 5:
        return failure("امتیاز باید بین ۱ تا ۵ باشد.", 400)
    with transaction.atomic():
        post = Post.objects.select_for_update().get(pk=post.pk)
        previous = existing_rating(post, visitor, account)
        if previous:
            if previous.account is None:
                previous.account = account
                previous.save(update_fields=["account"])
            return JsonResponse({
                "error": "امتیاز شما قبلاً ثبت شده است.",
                "ratings": ratings_for(post, visitor, account),
            }, status=409)
        PostRating.objects.create(post=post, visitor=uuid4(), account=account, value=value)
    return JsonResponse({"ratings": ratings_for(post, visitor, account)})


def add_comment(post, visitor, data):
    name = data.get("name", "")
    body = data.get("body")
    if (
        not isinstance(name, str) or len(name.strip()) > 60
        or not isinstance(body, str) or not 1 <= len(body.strip()) <= 1500
    ):
        return failure("نام یا متن نظر را بررسی کنید.", 400)
    parent = None
    parent_id = data.get("parentId")
    if parent_id is not None:
        if type(parent_id) is not int or not 1 <= parent_id < 2**63:
            return failure("شناسهٔ نظر معتبر نیست.", 400)
        parent = post.comments.filter(id=parent_id, parent__isnull=True).first()
        if parent is None:
            return failure("نظر موردنظر پیدا نشد.", 404)
    if PostComment.objects.filter(
        visitor=visitor, created_at__gte=timezone.now() - timedelta(hours=1)
    ).count() >= 20:
        return failure("تعداد نظرهای اخیر زیاد است. کمی بعد دوباره تلاش کنید.", 429)
    comment = post.comments.create(
        visitor=visitor, parent=parent, name=name.strip() or "مهمان", body=body.strip()
    )
    return JsonResponse({"comment": comment_data(comment)}, status=201)
