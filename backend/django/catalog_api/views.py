import json
import re
from uuid import uuid4

from django.conf import settings
from django.db import transaction
from django.http import JsonResponse
from django.utils import timezone
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_http_methods, require_safe

from marketplace.legacy_session import SessionServiceUnavailable, user_from_session

from .models import CityService, Service, ServiceCatalog, ServiceSlugHistory, Subcategory
from .public_catalog import canonical_catalog


@never_cache
@require_safe
def services(request):
    catalog = ServiceCatalog.objects.filter(pk=1).first()
    if catalog is None:
        return JsonResponse({"error": "Service catalog has not been imported."}, status=503)
    payload = catalog.payload
    active = [service for service in payload["services"] if service.get("active", True)]
    counts = {}
    for service in active:
        # Older snapshots include services without a category or subcategory.
        if "category" in service and "subcategory" in service:
            key = (service["category"], service["subcategory"])
            counts[key] = counts.get(key, 0) + 1
    for category in payload["categories"]:
        for sub in category.get("subcategories", []):
            sub["count"] = counts.get((category["id"], sub["id"]), 0)
    return JsonResponse({**payload, "cities": ["تهران"], "services": active}, json_dumps_params={"ensure_ascii": False})


def failure(message, status):
    return JsonResponse({"error": message}, status=status)


def validated_pricing(data, key):
    value = data.get(key)
    if value is None:
        return None
    if not isinstance(value, dict):
        raise ValueError
    lower, upper = value.get("min"), value.get("max")
    if (type(lower) is not int or type(upper) is not int or not 1 <= lower <= upper <= 1_000_000_000):
        raise ValueError
    return {"min": lower, "max": upper}


@never_cache
@require_http_methods(["GET", "POST", "PUT"])
def manage_services(request, service_id=None):
    try:
        user = user_from_session(request)
    except SessionServiceUnavailable:
        return failure("سرویس ورود در دسترس نیست.", 503)
    if not user:
        return failure("ابتدا وارد حساب شوید.", 401)
    if not user.get("admin"):
        return failure("دسترسی مدیریت لازم است.", 403)
    if request.method == "GET" and service_id is None:
        catalog = ServiceCatalog.objects.filter(pk=1).first()
        if catalog is None:
            return failure("فهرست خدمات در دسترس نیست.", 503)
        return JsonResponse(canonical_catalog(catalog.payload, include_inactive=True))
    if (
        request.headers.get("Origin") not in settings.SAVED_SERVICES_ORIGINS
        or request.headers.get("Sec-Fetch-Site") == "cross-site"
        or request.content_type != "application/json"
    ):
        return failure("درخواست معتبر نیست.", 403)
    if not ((request.method == "POST" and service_id is None) or
            (request.method == "PUT" and service_id is not None)):
        return failure("مسیر درخواست معتبر نیست.", 405)
    try:
        data = json.loads(request.body)
    except (ValueError, UnicodeError):
        return failure("اطلاعات خدمت معتبر نیست.", 400)
    if not isinstance(data, dict):
        return failure("اطلاعات خدمت معتبر نیست.", 400)
    name = data.get("name")
    summary = data.get("summary", "")
    active = data.get("active", True)
    if (
        not isinstance(name, str) or not 2 <= len(name.strip()) <= 120
        or not isinstance(summary, str) or len(summary) > 500
        or not isinstance(active, bool)
        or any(not isinstance(data.get(field, False), bool)
               for field in ("general_indexable", "city_indexable"))
    ):
        return failure("نام، توضیح و وضعیت خدمت را بررسی کنید.", 400)
    try:
        prices = {key: validated_pricing(data, key) for key in ("public_price", "tehran_price") if key in data}
    except ValueError:
        return failure("ابتدا و انتهای بازهٔ قیمت را به تومان وارد کنید.", 400)
    with transaction.atomic():
        catalog = ServiceCatalog.objects.select_for_update().filter(pk=1).first()
        if catalog is None:
            return failure("فهرست خدمات در دسترس نیست.", 503)
        rows = catalog.payload["services"]
        row = next((item for item in rows if item["id"] == service_id), None)
        route = Service.objects.filter(pk=service_id).first() if service_id else None
        if service_id and (row is None or route is None):
            return failure("خدمت پیدا نشد.", 404)
        slug = data.get("slug", route.slug if route else "")
        area = route.service_area if route else data.get("service_area", Service.Area.LOCAL)
        if not isinstance(slug, str) or not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", slug) or len(slug) > 100:
            return failure("آدرس خدمت باید از حروف کوچک لاتین، اعداد و خط تیره تشکیل شود.", 400)
        if area not in Service.Area.values:
            return failure("نوع خدمت را انتخاب کنید.", 400)
        if route is None or slug != route.slug:
            if (Service.objects.filter(slug=slug).exists() or Service.objects.filter(pk=slug).exists()
                    or ServiceSlugHistory.objects.filter(pk=slug).exists()):
                return failure("این آدرس قبلاً برای خدمتی ثبت شده است.", 409)
        subgroup_slug = data.get("subcategory", route.subcategory_id if route else "")
        if not isinstance(subgroup_slug, str):
            return failure("زیرگروه خدمت معتبر نیست.", 400)
        sub = Subcategory.objects.filter(pk=subgroup_slug).first()
        if sub is None or sub.category_id != data.get("category", sub.category_id):
            return failure("گروه و زیرگروه خدمت را انتخاب کنید.", 400)
        if row is None:
            row = {
                "id": f"service-{uuid4().hex}",
                "category": sub.category_id, "subcategory": sub.slug,
                "icon": sub.icon, "image": None, "price": None,
                "rating": None, "reviews": None, "unit": "درخواست",
                "duration": "با هماهنگی", "includes": [], "excludes": [],
                "pricingPending": True,
            }
            rows.append(row)
            route = Service(id=row["id"], service_area=area)
        elif route.slug != slug:
            ServiceSlugHistory.objects.get_or_create(slug=route.slug, defaults={"service": route})
        route.slug = slug
        route.subcategory = sub
        route.is_active = active
        route.general_indexable = data.get("general_indexable", route.general_indexable)
        route.save()
        if area == Service.Area.LOCAL and "city_indexable" in data:
            CityService.objects.update_or_create(
                service=route, city_id="tehran", defaults={"city_indexable": data["city_indexable"]},
            )
        row.update(name=name.strip(), summary=summary.strip(), active=active, launch_edited=True)
        for field, price in prices.items():
            previous = row.get(field) or {}
            if price and any(previous.get(key) != value for key, value in price.items()):
                row[field] = {**price, "updated_at": timezone.now().date().isoformat()}
            elif price is None:
                row.pop(field, None)
        catalog.save(update_fields=["payload"])
        published = next(item for item in canonical_catalog(catalog.payload, include_inactive=True)["services"]
                         if item["id"] == row["id"])
    return JsonResponse(published, status=200 if service_id else 201)
