from django.http import FileResponse, Http404
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action, api_view
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response

from apps.core.metrics import METRICS

from . import services
from .models import Invoice, Product, PurchaseRequirement, Quotation, SalesOrder, Tender
from .serializers import (
    CustomerDecisionInput,
    DecisionInput,
    DeliveryInput,
    InvoiceSerializer,
    PaymentInput,
    ProductSerializer,
    PurchaseRequirementSerializer,
    QuotationItemsInput,
    QuotationSerializer,
    SalesOrderSerializer,
    TenderSerializer,
    VerifyInput,
)

SALES = {"SALES"}
DIRECTOR = {"DIRECTOR"}
INVENTORY = {"INVENTORY"}
ACCOUNTS = {"ACCOUNTS"}


def _data(serializer_class, request):
    s = serializer_class(data=request.data)
    s.is_valid(raise_exception=True)
    return s.validated_data


class ReadOnlyViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    pass


class ProductViewSet(viewsets.ModelViewSet):
    queryset = Product.objects.all()
    serializer_class = ProductSerializer
    default_write_roles = INVENTORY


class TenderViewSet(mixins.CreateModelMixin, ReadOnlyViewSet):
    queryset = Tender.objects.prefetch_related("items__product").select_related("created_by")
    serializer_class = TenderSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    default_write_roles = SALES

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)
        METRICS.event("tender_created")

    @action(detail=True, methods=["post"])
    def analyze(self, request, pk=None):
        return Response(TenderSerializer(services.analyze_tender(self.get_object())).data)

    @action(detail=True, methods=["post"])
    def verify(self, request, pk=None):
        data = _data(VerifyInput, request)
        tender = services.verify_tender(self.get_object(), request.user, data["items"], data.get("deadline"), data.get("eligibility_notes"))
        return Response(TenderSerializer(tender).data)

    @action(detail=True, methods=["post"], url_path="generate-quotation")
    def generate_quotation(self, request, pk=None):
        quotation = services.generate_quotation(self.get_object(), request.user)
        return Response(QuotationSerializer(quotation).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["get"])
    def document(self, request, pk=None):
        tender = self.get_object()
        if not tender.document:
            raise Http404()
        return FileResponse(tender.document.open("rb"), as_attachment=True, filename=tender.document.name.split("/")[-1])


class QuotationViewSet(ReadOnlyViewSet):
    queryset = Quotation.objects.prefetch_related("items").select_related("tender")
    serializer_class = QuotationSerializer
    action_roles = {"items": SALES, "submit": SALES, "approve": DIRECTOR, "reject": DIRECTOR, "customer_decision": SALES, "create_order": SALES}

    @action(detail=True, methods=["put"])
    def items(self, request, pk=None):
        data = _data(QuotationItemsInput, request)
        return Response(QuotationSerializer(services.set_quotation_items(self.get_object(), data["items"])).data)

    @action(detail=True, methods=["post"])
    def submit(self, request, pk=None):
        return Response(QuotationSerializer(services.submit_quotation(self.get_object())).data)

    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        note = _data(DecisionInput, request)["note"]
        return Response(QuotationSerializer(services.decide_quotation(self.get_object(), request.user, True, note)).data)

    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        note = _data(DecisionInput, request)["note"]
        return Response(QuotationSerializer(services.decide_quotation(self.get_object(), request.user, False, note)).data)

    @action(detail=True, methods=["post"], url_path="customer-decision")
    def customer_decision(self, request, pk=None):
        data = _data(CustomerDecisionInput, request)
        return Response(QuotationSerializer(services.record_customer_decision(self.get_object(), data["decision"] == "ACCEPTED", data["note"])).data)

    @action(detail=True, methods=["post"], url_path="create-order")
    def create_order(self, request, pk=None):
        order = services.create_order(self.get_object(), request.user)
        return Response(SalesOrderSerializer(order).data, status=status.HTTP_201_CREATED)


class SalesOrderViewSet(ReadOnlyViewSet):
    queryset = SalesOrder.objects.prefetch_related("items", "purchase_requirements__product").select_related("quotation__tender")
    serializer_class = SalesOrderSerializer
    action_roles = {"deliver": INVENTORY, "invoice": ACCOUNTS}

    @action(detail=True, methods=["post"])
    def deliver(self, request, pk=None):
        note = _data(DeliveryInput, request)["note"]
        return Response(SalesOrderSerializer(services.deliver_order(self.get_object(), request.user, note)).data)

    @action(detail=True, methods=["post"])
    def invoice(self, request, pk=None):
        invoice = services.create_invoice(self.get_object(), request.user)
        return Response(InvoiceSerializer(invoice).data, status=status.HTTP_201_CREATED)


class PurchaseRequirementViewSet(ReadOnlyViewSet):
    queryset = PurchaseRequirement.objects.select_related("product", "order")
    serializer_class = PurchaseRequirementSerializer
    action_roles = {"receive": INVENTORY}

    @action(detail=True, methods=["post"])
    def receive(self, request, pk=None):
        return Response(PurchaseRequirementSerializer(services.receive_purchase(self.get_object())).data)


class InvoiceViewSet(ReadOnlyViewSet):
    queryset = Invoice.objects.prefetch_related("payments").select_related("order__quotation__tender")
    serializer_class = InvoiceSerializer
    action_roles = {"submit_fbr": ACCOUNTS, "payments": ACCOUNTS}

    @action(detail=True, methods=["post"], url_path="submit-fbr")
    def submit_fbr(self, request, pk=None):
        return Response(InvoiceSerializer(services.submit_to_fbr(self.get_object())).data)

    @action(detail=True, methods=["post"])
    def payments(self, request, pk=None):
        data = _data(PaymentInput, request)
        invoice = services.record_payment(self.get_object(), request.user, data["amount"], data["method"], data["reference"])
        return Response(InvoiceSerializer(invoice).data, status=status.HTTP_201_CREATED)


@api_view(["GET"])
def dashboard(request):
    return Response(services.dashboard_summary())
