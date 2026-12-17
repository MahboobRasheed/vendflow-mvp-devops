from django.urls import path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter(trailing_slash=True)
router.register("products", views.ProductViewSet)
router.register("tenders", views.TenderViewSet)
router.register("quotations", views.QuotationViewSet)
router.register("orders", views.SalesOrderViewSet, basename="salesorder")
router.register("purchase-requirements", views.PurchaseRequirementViewSet)
router.register("invoices", views.InvoiceViewSet)

urlpatterns = [path("dashboard/", views.dashboard), *router.urls]
