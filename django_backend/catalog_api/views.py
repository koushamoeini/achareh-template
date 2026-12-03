from django.http import JsonResponse
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_safe

from .models import ServiceCatalog


@never_cache
@require_safe
def services(request):
    catalog = ServiceCatalog.objects.filter(pk=1).first()
    if catalog is None:
        return JsonResponse({"error": "Service catalog has not been imported."}, status=503)
    return JsonResponse(catalog.payload, json_dumps_params={"ensure_ascii": False})
