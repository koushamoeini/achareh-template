from django.conf import settings
from django.http import JsonResponse
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_http_methods

from catalog_api.models import ServiceCatalog
from marketplace.legacy_session import SessionServiceUnavailable, StaffAccount, account_from_session

from .models import SavedService


def error(message, status):
    return JsonResponse({"error": message}, status=status)


def verified_account(request):
    try:
        account_id = account_from_session(request)
    except StaffAccount:
        return None, error("این حساب فقط برای پنل کارکنان است.", 403)
    except SessionServiceUnavailable:
        return None, error("سرویس ورود در دسترس نیست.", 503)
    if not account_id:
        return None, error("ابتدا وارد حساب خود شوید.", 401)
    return account_id, None


@never_cache
@require_http_methods(["GET", "HEAD"])
def saved_services(request):
    account_id, failure = verified_account(request)
    if failure is not None:
        return failure
    ids = SavedService.objects.filter(account_id=account_id).order_by("id").values_list("service_id", flat=True)
    return JsonResponse({"ids": list(ids)})


@never_cache
@require_http_methods(["PUT", "DELETE"])
def saved_service(request, service_id):
    if (
        request.headers.get("Origin") not in settings.SAVED_SERVICES_ORIGINS
        or request.headers.get("Sec-Fetch-Site") == "cross-site"
        or request.content_type != "application/json"
    ):
        return error("درخواست معتبر نیست.", 403)
    account_id, failure = verified_account(request)
    if failure is not None:
        return failure
    if request.method == "DELETE":
        SavedService.objects.filter(account_id=account_id, service_id=service_id).delete()
    else:
        catalog = ServiceCatalog.objects.filter(pk=1).first()
        if catalog is None:
            return error("فهرست خدمات در دسترس نیست.", 503)
        if len(service_id) > 180 or not any(service["id"] == service_id and service.get("active", True) for service in catalog.payload["services"]):
            return error("خدمت پیدا نشد.", 404)
        SavedService.objects.get_or_create(account_id=account_id, service_id=service_id)
    return JsonResponse({"ok": True})
