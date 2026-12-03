from django.urls import path

from catalog_api.views import services

urlpatterns = [path("api/services", services)]
