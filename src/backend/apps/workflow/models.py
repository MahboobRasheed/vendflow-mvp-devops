"""Data model for the pitch's workflow:
Tender -> (AI) analysis -> human verification -> Quotation -> Director approval -> customer decision
-> Sales order -> inventory / purchasing -> Delivery -> Invoice -> FBR submission -> Payments."""
from decimal import Decimal

from django.conf import settings
from django.db import models


def _number(prefix, pk):
    return f"{prefix}-{pk:05d}"


class NumberedModel(models.Model):
    """Gives each record a human-friendly number (e.g. Q-00012) derived from its primary key."""

    number_prefix = "X"
    number = models.CharField(max_length=20, unique=True, null=True, blank=True, editable=False)

    class Meta:
        abstract = True

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        if not self.number:
            self.number = _number(self.number_prefix, self.pk)
            super().save(update_fields=["number"])


class Product(models.Model):
    sku = models.CharField(max_length=40, unique=True)
    name = models.CharField(max_length=200)
    unit_price = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0"))
    stock_qty = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return f"{self.sku} {self.name}"


class Tender(models.Model):
    class Status(models.TextChoices):
        UPLOADED = "UPLOADED", "Uploaded"
        ANALYZED = "ANALYZED", "AI analysis done - needs verification"
        VERIFIED = "VERIFIED", "Verified by a person"
        QUOTED = "QUOTED", "Quotation created"

    reference = models.CharField(max_length=80)
    title = models.CharField(max_length=200)
    issuer = models.CharField(max_length=200, help_text="The institution that issued the tender (the quotation's customer)")
    deadline = models.DateField(null=True, blank=True)
    eligibility_notes = models.TextField(blank=True)
    raw_text = models.TextField(blank=True)
    document = models.FileField(upload_to="tenders/", null=True, blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.UPLOADED)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="tenders")
    verified_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    verified_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-id"]


class TenderItem(models.Model):
    tender = models.ForeignKey(Tender, on_delete=models.CASCADE, related_name="items")
    description = models.CharField(max_length=300)
    quantity = models.PositiveIntegerField()
    unit = models.CharField(max_length=20, default="pcs")
    product = models.ForeignKey(Product, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["id"]


class Quotation(NumberedModel):
    number_prefix = "Q"

    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Draft"
        PENDING_APPROVAL = "PENDING_APPROVAL", "Waiting for director approval"
        APPROVED = "APPROVED", "Approved - sent to customer"
        REJECTED = "REJECTED", "Rejected by director"
        ACCEPTED = "ACCEPTED", "Accepted by customer"
        CUSTOMER_REJECTED = "CUSTOMER_REJECTED", "Rejected by customer"
        ORDERED = "ORDERED", "Converted to sales order"

    tender = models.ForeignKey(Tender, on_delete=models.PROTECT, related_name="quotations")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="quotations")
    decided_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    decision_note = models.TextField(blank=True)
    decided_at = models.DateTimeField(null=True, blank=True)
    customer_note = models.TextField(blank=True)
    customer_decided_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-id"]

    @property
    def total(self):
        return sum((i.quantity * i.unit_price for i in self.items.all()), Decimal("0"))


class QuotationItem(models.Model):
    quotation = models.ForeignKey(Quotation, on_delete=models.CASCADE, related_name="items")
    description = models.CharField(max_length=300)
    quantity = models.PositiveIntegerField()
    unit_price = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0"))
    product = models.ForeignKey(Product, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["id"]


class SalesOrder(NumberedModel):
    number_prefix = "SO"

    class Status(models.TextChoices):
        OPEN = "OPEN", "Open"
        DELIVERED = "DELIVERED", "Delivered"
        INVOICED = "INVOICED", "Invoiced"

    quotation = models.OneToOneField(Quotation, on_delete=models.PROTECT, related_name="order")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.OPEN)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-id"]

    @property
    def total(self):
        return sum((i.quantity * i.unit_price for i in self.items.all()), Decimal("0"))


class OrderItem(models.Model):
    order = models.ForeignKey(SalesOrder, on_delete=models.CASCADE, related_name="items")
    description = models.CharField(max_length=300)
    quantity = models.PositiveIntegerField()
    unit_price = models.DecimalField(max_digits=12, decimal_places=2)
    product = models.ForeignKey(Product, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["id"]


class PurchaseRequirement(models.Model):
    """Created automatically when an order needs more stock than is available."""

    class Status(models.TextChoices):
        OPEN = "OPEN", "Open - needs purchasing"
        RECEIVED = "RECEIVED", "Stock received"

    order = models.ForeignKey(SalesOrder, on_delete=models.CASCADE, related_name="purchase_requirements")
    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name="+")
    quantity_short = models.PositiveIntegerField()
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.OPEN)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-id"]


class Delivery(models.Model):
    order = models.OneToOneField(SalesOrder, on_delete=models.PROTECT, related_name="delivery")
    delivered_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+")
    note = models.CharField(max_length=300, blank=True)
    delivered_at = models.DateTimeField(auto_now_add=True)


class Invoice(NumberedModel):
    number_prefix = "INV"

    class Status(models.TextChoices):
        ISSUED = "ISSUED", "Issued - unpaid"
        PARTIALLY_PAID = "PARTIALLY_PAID", "Partially paid"
        PAID = "PAID", "Paid"

    class FbrStatus(models.TextChoices):
        NOT_SUBMITTED = "NOT_SUBMITTED", "Not submitted to FBR"
        SUBMITTED = "SUBMITTED", "Submitted to FBR"

    order = models.OneToOneField(SalesOrder, on_delete=models.PROTECT, related_name="invoice")
    subtotal = models.DecimalField(max_digits=14, decimal_places=2)
    tax_rate = models.DecimalField(max_digits=5, decimal_places=4)
    tax_amount = models.DecimalField(max_digits=14, decimal_places=2)
    total = models.DecimalField(max_digits=14, decimal_places=2)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.ISSUED)
    fbr_status = models.CharField(max_length=20, choices=FbrStatus.choices, default=FbrStatus.NOT_SUBMITTED)
    fbr_reference = models.CharField(max_length=60, blank=True)
    fbr_submitted_at = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-id"]

    @property
    def paid_amount(self):
        return sum((p.amount for p in self.payments.all()), Decimal("0"))

    @property
    def outstanding(self):
        return self.total - self.paid_amount


class Payment(models.Model):
    invoice = models.ForeignKey(Invoice, on_delete=models.CASCADE, related_name="payments")
    amount = models.DecimalField(max_digits=14, decimal_places=2)
    method = models.CharField(max_length=30, default="bank_transfer")
    reference = models.CharField(max_length=80, blank=True)
    recorded_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+")
    paid_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["id"]
