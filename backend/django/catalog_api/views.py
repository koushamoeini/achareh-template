import json
from uuid import uuid4

from django.conf import settings
from django.db import transaction
from django.http import JsonResponse
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_http_methods, require_safe

from marketplace.legacy_session import SessionServiceUnavailable, user_from_session

from .models import ServiceCatalog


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
        key = (service["category"], service["subcategory"])
        counts[key] = counts.get(key, 0) + 1
    for category in payload["categories"]:
        for sub in category.get("subcategories", []):
            sub["count"] = counts.get((category["id"], sub["id"]), 0)
    return JsonResponse({**payload, "services": active}, json_dumps_params={"ensure_ascii": False})


def failure(message, status):
    return JsonResponse({"error": message}, status=status)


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
        return JsonResponse(catalog.payload)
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
    ):
        return failure("نام، توضیح و وضعیت خدمت را بررسی کنید.", 400)
    with transaction.atomic():
        catalog = ServiceCatalog.objects.select_for_update().filter(pk=1).first()
        if catalog is None:
            return failure("فهرست خدمات در دسترس نیست.", 503)
        rows = catalog.payload["services"]
        row = next((item for item in rows if item["id"] == service_id), None)
        if service_id and row is None:
            return failure("خدمت پیدا نشد.", 404)
        if row is None:
            category = next((item for item in catalog.payload["categories"]
                             if item["id"] == data.get("category")), {})
            sub = next((item for item in category.get("subcategories", [])
                        if item["id"] == data.get("subcategory")), None)
            if sub is None:
                return failure("گروه و زیرگروه خدمت را انتخاب کنید.", 400)
            row = {
                "id": f"service-{uuid4().hex}",
                "category": category["id"], "subcategory": sub["id"],
                "icon": sub["icon"], "image": None, "price": None,
                "rating": None, "reviews": None, "unit": "درخواست",
                "duration": "با هماهنگی", "includes": [], "excludes": [],
                "pricingPending": True,
            }
            rows.append(row)
        row.update(name=name.strip(), summary=summary.strip(), active=active)
        catalog.save(update_fields=["payload"])
    return JsonResponse(row, status=200 if service_id else 201)
