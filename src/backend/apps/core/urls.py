from django.urls import path

from . import views

urlpatterns = [
    path("health/", views.health),
    path("debug/error/", views.debug_error),
]
