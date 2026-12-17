import os

from django.conf import settings
from rest_framework import serializers

from .models import (
    Delivery,
    Invoice,
    OrderItem,
    Payment,
    Product,
    PurchaseRequirement,
    Quotation,
    QuotationItem,
    SalesOrder,
    Tender,
    TenderItem,
)

ALLOWED_DOC_EXTENSIONS = (".pdf", ".txt")


class ProductSerializer(serializers.ModelSerializer):
    class Meta:
        model = Product
        fields = ["id", "sku", "name", "unit_price", "stock_qty"]


# ---- inputs used by the human-verification and pricing steps ----
class TenderItemInput(serializers.Serializer):
    description = serializers.CharField(max_length=300)
    quantity = serializers.IntegerField(min_value=1, max_value=1_000_000)
    unit = serializers.CharField(max_length=20, required=False, default="pcs")
    product = serializers.PrimaryKeyRelatedField(queryset=Product.objects.all(), required=False, allow_null=True)


class VerifyInput(serializers.Serializer):
    items = TenderItemInput(many=True)
    deadline = serializers.DateField(required=False, allow_null=True)
    eligibility_notes = serializers.CharField(required=False, allow_blank=True)


class QuotationItemInput(serializers.Serializer):
    description = serializers.CharField(max_length=300)
    quantity = serializers.IntegerField(min_value=1, max_value=1_000_000)
    unit_price = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=0)
    product = serializers.PrimaryKeyRelatedField(queryset=Product.objects.all(), required=False, allow_null=True)


class QuotationItemsInput(serializers.Serializer):
    items = QuotationItemInput(many=True)


class DecisionInput(serializers.Serializer):
    note = serializers.CharField(required=False, allow_blank=True, default="")


class CustomerDecisionInput(serializers.Serializer):
    decision = serializers.ChoiceField(choices=["ACCEPTED", "REJECTED"])
    note = serializers.CharField(required=False, allow_blank=True, default="")


class DeliveryInput(serializers.Serializer):
    note = serializers.CharField(required=False, allow_blank=True, default="", max_length=300)


class PaymentInput(serializers.Serializer):
    amount = serializers.DecimalField(max_digits=14, decimal_places=2)
    method = serializers.CharField(max_length=30, required=False, default="bank_transfer")
    reference = serializers.CharField(max_length=80, required=False, allow_blank=True, default="")


# ---- outputs ----
class TenderItemSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", read_only=True, default=None)

    class Meta:
        model = TenderItem
        fields = ["id", "description", "quantity", "unit", "product", "product_name"]


class TenderSerializer(serializers.ModelSerializer):
    items = TenderItemSerializer(many=True, read_only=True)
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    has_document = serializers.SerializerMethodField()
    created_by_name = serializers.CharField(source="created_by.username", read_only=True)

    class Meta:
        model = Tender
        fields = ["id", "reference", "title", "issuer", "deadline", "eligibility_notes", "raw_text", "document", "has_document",
                  "status", "status_label", "items", "created_by_name", "verified_at", "created_at"]
        read_only_fields = ["status", "eligibility_notes", "verified_at", "created_at"]
        extra_kwargs = {"document": {"write_only": True, "required": False}}

    def get_has_document(self, obj):
        return bool(obj.document)

    def validate_document(self, file):
        if file is None:
            return file
        if not file.name.lower().endswith(ALLOWED_DOC_EXTENSIONS):
            raise serializers.ValidationError("Upload a .pdf or .txt file.")
        if file.size > settings.TENDER_MAX_UPLOAD_MB * 1024 * 1024:
            raise serializers.ValidationError(f"File is larger than {settings.TENDER_MAX_UPLOAD_MB} MB.")
        return file

    def create(self, validated_data):
        document = validated_data.get("document")
        if document and document.name.lower().endswith(".txt") and not validated_data.get("raw_text", "").strip():
            validated_data["raw_text"] = document.read(200_000).decode("utf-8", errors="ignore")  # .txt files feed the analysis
            document.seek(0)
        validated_data["document"] = validated_data.get("document")
        if validated_data["document"]:
            validated_data["document"].name = os.path.basename(validated_data["document"].name)
        return super().create(validated_data)


class QuotationItemSerializer(serializers.ModelSerializer):
    line_total = serializers.SerializerMethodField()

    class Meta:
        model = QuotationItem
        fields = ["id", "description", "quantity", "unit_price", "product", "line_total"]

    def get_line_total(self, obj):
        return str(obj.quantity * obj.unit_price)


class QuotationSerializer(serializers.ModelSerializer):
    items = QuotationItemSerializer(many=True, read_only=True)
    total = serializers.SerializerMethodField()
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    tender_title = serializers.CharField(source="tender.title", read_only=True)
    issuer = serializers.CharField(source="tender.issuer", read_only=True)
    order_id = serializers.SerializerMethodField()

    class Meta:
        model = Quotation
        fields = ["id", "number", "tender", "tender_title", "issuer", "status", "status_label", "items", "total", "decision_note",
                  "decided_at", "customer_note", "customer_decided_at", "order_id", "created_at"]

    def get_total(self, obj):
        return str(obj.total)

    def get_order_id(self, obj):
        order = getattr(obj, "order", None)
        return order.pk if order else None


class OrderItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = OrderItem
        fields = ["id", "description", "quantity", "unit_price", "product"]


class PurchaseRequirementSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", read_only=True)
    order_number = serializers.CharField(source="order.number", read_only=True)

    class Meta:
        model = PurchaseRequirement
        fields = ["id", "order", "order_number", "product", "product_name", "quantity_short", "status", "created_at"]


class DeliverySerializer(serializers.ModelSerializer):
    class Meta:
        model = Delivery
        fields = ["note", "delivered_at"]


class SalesOrderSerializer(serializers.ModelSerializer):
    items = OrderItemSerializer(many=True, read_only=True)
    total = serializers.SerializerMethodField()
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    quotation_number = serializers.CharField(source="quotation.number", read_only=True)
    issuer = serializers.CharField(source="quotation.tender.issuer", read_only=True)
    purchase_requirements = PurchaseRequirementSerializer(many=True, read_only=True)
    delivery = serializers.SerializerMethodField()
    invoice_id = serializers.SerializerMethodField()

    class Meta:
        model = SalesOrder
        fields = ["id", "number", "quotation", "quotation_number", "issuer", "status", "status_label", "items", "total",
                  "purchase_requirements", "delivery", "invoice_id", "created_at"]

    def get_total(self, obj):
        return str(obj.total)

    def get_delivery(self, obj):
        delivery = getattr(obj, "delivery", None)
        return DeliverySerializer(delivery).data if delivery else None

    def get_invoice_id(self, obj):
        invoice = getattr(obj, "invoice", None)
        return invoice.pk if invoice else None


class PaymentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Payment
        fields = ["id", "amount", "method", "reference", "paid_at"]


class InvoiceSerializer(serializers.ModelSerializer):
    payments = PaymentSerializer(many=True, read_only=True)
    paid_amount = serializers.SerializerMethodField()
    outstanding = serializers.SerializerMethodField()
    order_number = serializers.CharField(source="order.number", read_only=True)
    issuer = serializers.CharField(source="order.quotation.tender.issuer", read_only=True)
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    fbr_status_label = serializers.CharField(source="get_fbr_status_display", read_only=True)

    class Meta:
        model = Invoice
        fields = ["id", "number", "order", "order_number", "issuer", "subtotal", "tax_rate", "tax_amount", "total", "status", "status_label",
                  "fbr_status", "fbr_status_label", "fbr_reference", "fbr_submitted_at", "payments", "paid_amount", "outstanding", "created_at"]

    def get_paid_amount(self, obj):
        return str(obj.paid_amount)

    def get_outstanding(self, obj):
        return str(obj.outstanding)
