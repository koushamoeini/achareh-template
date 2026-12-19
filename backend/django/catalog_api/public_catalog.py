from collections import defaultdict
from functools import lru_cache
import json
from pathlib import Path

from django.http import JsonResponse
from django.views.decorators.cache import cache_control
from django.views.decorators.http import require_safe

from .models import City, CityService, Service, ServiceCatalog, ServiceSlugHistory


@lru_cache(maxsize=1)
def launch_manifest():
    source = Path(__file__).resolve().parents[3] / "shared/catalog/launch-catalog.json"
    return json.loads(source.read_text(encoding="utf-8-sig"))


def service_metadata(service):
    return {
        "id": service.id,
        "slug": service.slug,
        "category": service.subcategory.category_id,
        "subcategory": service.subcategory_id,
        "service_area": service.service_area,
        "active": service.is_active,
        "general_indexable": service.general_indexable,
        "updated_at": service.updated_at.isoformat(),
    }


def canonical_catalog(snapshot, include_inactive=False):
    manifest = launch_manifest()
    details = {row["id"]: row for row in snapshot["services"]}
    names = {row["id"]: row["name"] for row in manifest["services"]}
    active_cities = dict(City.objects.filter(is_active=True).values_list("slug", "name"))
    city_pages = defaultdict(dict)
    for page in CityService.objects.filter(city_id__in=active_cities):
        city_pages[page.service_id][page.city_id] = {
            "indexable": page.city_indexable,
            "updated_at": page.updated_at.isoformat(),
        }
    counts = defaultdict(int)
    rows = []
    routes = {route.id: route for route in Service.objects.select_related("subcategory")}
    service_order = [*names, *(key for key in details if key not in names)]
    for key in service_order:
        route = routes.get(key)
        if not route or key not in details:
            continue
        detail = details[key]
        active = route.is_active and detail.get("active", True)
        if not (active or include_inactive):
            continue
        if active:
            counts[route.subcategory_id] += 1
        pages = city_pages[key]
        rows.append({
            **detail, **service_metadata(route), "active": active,
            "name": detail["name"] if detail.get("launch_edited") else names.get(key, detail["name"]),
            "city_indexable": pages.get("tehran", {}).get("indexable", False),
            "city_pages": pages,
        })
    all_category = next((group for group in snapshot["categories"] if group["id"] == "all"), None)
    categories = [all_category] if all_category else []
    for group in manifest["categories"]:
        categories.append({
            **group,
            "subcategories": [{**sub, "count": counts[sub["id"]]} for sub in group["subcategories"]],
        })
    return {
        **snapshot, "categories": categories, "services": rows, "cities": list(active_cities.values()),
        "activeCities": active_cities, "catalogVersion": "launch",
    }


@require_safe
@cache_control(public=True, max_age=30)
def published_catalog(request):
    snapshot = ServiceCatalog.objects.filter(pk=1).first()
    if not snapshot:
        return JsonResponse({"error": "Service catalog has not been imported."}, status=503)
    return JsonResponse(canonical_catalog(snapshot.payload), json_dumps_params={"ensure_ascii": False})


@require_safe
@cache_control(public=True, max_age=30)
def catalog_route(request, slug):
    service = Service.objects.filter(slug=slug).first() or Service.objects.filter(pk=slug).first()
    if service is None:
        previous = ServiceSlugHistory.objects.select_related("service").filter(pk=slug).first()
        service = previous.service if previous else None
    if service is None:
        return JsonResponse({}, status=404)
    return JsonResponse({
        "id": service.id, "slug": service.slug, "service_area": service.service_area,
        "active": service.is_active,
        "activeCities": dict(City.objects.filter(is_active=True).values_list("slug", "name")),
    })
