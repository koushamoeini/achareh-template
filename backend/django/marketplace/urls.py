from django.urls import path
from blog.discussion import discussion
from blog.views import manage_posts, public_posts

from catalog_api.views import manage_services, services
from catalog_api.public_catalog import catalog_route, published_catalog
from saved_services.views import saved_service, saved_services

urlpatterns = [
    path("api/blog", public_posts),
    path("api/blog/<slug:slug>", public_posts),
    path("api/blog/<slug:slug>/discussion", discussion),
    path("api/admin/blog", manage_posts),
    path("api/admin/blog/<slug:slug>", manage_posts),
    path("api/services", services),
    path("api/catalog", published_catalog),
    path("api/catalog/routes/<slug:slug>", catalog_route),
    path("api/admin/services", manage_services),
    path("api/admin/services/<slug:service_id>", manage_services),
    path("api/saved-services", saved_services),
    path("api/saved-services/<slug:service_id>", saved_service),
]
