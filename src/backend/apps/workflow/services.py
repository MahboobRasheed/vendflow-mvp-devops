"""Business rules of the workflow. Views stay thin; every state change happens here, inside a transaction."""
import uuid
from decimal import ROUND_HALF_UP, Decimal

from django.conf import settings
from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from apps.core.metrics import METRICS

from .errors import WorkflowError
from .extraction import analyze_tender_text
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

MONEY = Decimal("0.01")


def money(value):
    return Decimal(value).quantize(MONEY, rounding=ROUND_HALF_UP)


# ------------------------------------------------------------------ tenders
def match_product(description):
    """Best-effort link between a tender line and a catalogue product (SKU or all words of the name appear)."""
    text = description.lower()
    for product in Product.objects.all():
        if product.sku.lower() in text:
            return product
        words = [w for w in product.name.lower().split() if len(w) > 1]
        if words and all(w in text for w in words):
            return product
    return None


@transaction.atomic
def analyze_tender(tender):
    if tender.status in (Tender.Status.VERIFIED, Tender.Status.QUOTED):
        raise WorkflowError("This tender is already verified; analysis can no longer be re-run.")
    if not tender.raw_text.strip():
        raise WorkflowError("Paste the tender text or upload a .txt file first: the MVP analyses text.", 400)
    result = analyze_tender_text(tender.raw_text)
    tender.items.all().delete()
    for item in result["items"]:
        TenderItem.objects.create(tender=tender, product=match_product(item["description"]), **item)
    if result["deadline"] and not tender.deadline:
        tender.deadline = result["deadline"]
    tender.eligibility_notes = "\n".join(result["eligibility"])
    tender.status = Tender.Status.ANALYZED
    tender.save()
    METRICS.event("tender_analyzed")
    return tender


@transaction.atomic
def verify_tender(tender, user, items, deadline=None, eligibility_notes=None):
    """Human checkpoint #1: a person confirms (and may correct) what the system extracted."""
    if tender.status != Tender.Status.ANALYZED:
        raise WorkflowError("Run the analysis first; only an analysed tender can be verified.")
    if not items:
        raise WorkflowError("A verified tender needs at least one item.", 400)
    tender.items.all().delete()
    for item in items:
        TenderItem.objects.create(
            tender=tender, description=item["description"], quantity=item["quantity"], unit=item.get("unit") or "pcs",
            product=item.get("product") or match_product(item["description"]),
        )
    if deadline is not None:
        tender.deadline = deadline
    if eligibility_notes is not None:
        tender.eligibility_notes = eligibility_notes
    tender.status = Tender.Status.VERIFIED
    tender.verified_by = user
    tender.verified_at = timezone.now()
    tender.save()
    METRICS.event("tender_verified")
    return tender


# --------------------------------------------------------------- quotations
@transaction.atomic
def generate_quotation(tender, user):
    if tender.status not in (Tender.Status.VERIFIED, Tender.Status.QUOTED):  # QUOTED: a rejected quotation may be replaced
        raise WorkflowError("Only a verified tender can be turned into a quotation.")
    if tender.quotations.exclude(status__in=[Quotation.Status.REJECTED, Quotation.Status.CUSTOMER_REJECTED]).exists():
        raise WorkflowError("This tender already has an active quotation.")
    quotation = Quotation.objects.create(tender=tender, created_by=user)
    for item in tender.items.select_related("product"):
        QuotationItem.objects.create(
            quotation=quotation, description=item.description, quantity=item.quantity, product=item.product,
            unit_price=item.product.unit_price if item.product else Decimal("0"),
        )
    tender.status = Tender.Status.QUOTED
    tender.save(update_fields=["status"])
    METRICS.event("quotation_created")
    return quotation


def _require(quotation, status, action):
    if quotation.status != status:
        raise WorkflowError(f"Cannot {action}: the quotation is '{quotation.get_status_display()}'.")


@transaction.atomic
def set_quotation_items(quotation, items):
    _require(quotation, Quotation.Status.DRAFT, "edit prices")
    if not items:
        raise WorkflowError("A quotation needs at least one item.", 400)
    quotation.items.all().delete()
    for item in items:
        QuotationItem.objects.create(
            quotation=quotation, description=item["description"], quantity=item["quantity"],
            unit_price=money(item["unit_price"]), product=item.get("product"),
        )
    return quotation


@transaction.atomic
def submit_quotation(quotation):
    _require(quotation, Quotation.Status.DRAFT, "submit")
    items = list(quotation.items.all())
    if not items or any(i.unit_price <= 0 for i in items):
        raise WorkflowError("Every item needs a unit price above zero before the quotation goes to the director.")
    quotation.status = Quotation.Status.PENDING_APPROVAL
    quotation.save(update_fields=["status"])
    return quotation


@transaction.atomic
def decide_quotation(quotation, user, approve, note=""):
    """Human checkpoint #2: the director approves or rejects before the quotation leaves the company."""
    _require(quotation, Quotation.Status.PENDING_APPROVAL, "decide")
    if not approve and not note.strip():
        raise WorkflowError("Please give a reason when rejecting a quotation.", 400)
    quotation.status = Quotation.Status.APPROVED if approve else Quotation.Status.REJECTED
    quotation.decided_by, quotation.decision_note, quotation.decided_at = user, note.strip(), timezone.now()
    quotation.save()
    METRICS.event("quotation_approved" if approve else "quotation_rejected")
    return quotation


@transaction.atomic
def record_customer_decision(quotation, accepted, note=""):
    _require(quotation, Quotation.Status.APPROVED, "record the customer's decision")
    quotation.status = Quotation.Status.ACCEPTED if accepted else Quotation.Status.CUSTOMER_REJECTED
    quotation.customer_note, quotation.customer_decided_at = note.strip(), timezone.now()
    quotation.save()
    METRICS.event("customer_accepted" if accepted else "customer_rejected")
    return quotation


# ------------------------------------------------------------ orders / stock
@transaction.atomic
def create_order(quotation, user):
    _require(quotation, Quotation.Status.ACCEPTED, "create a sales order")
    order = SalesOrder.objects.create(quotation=quotation, created_by=user)
    needed = {}
    for item in quotation.items.select_related("product"):
        OrderItem.objects.create(order=order, description=item.description, quantity=item.quantity, unit_price=item.unit_price, product=item.product)
        if item.product:
            needed[item.product_id] = needed.get(item.product_id, 0) + item.quantity
    for product in Product.objects.filter(pk__in=needed):
        short = needed[product.pk] - product.stock_qty
        if short > 0:  # step 8 of the workflow: purchasing is triggered by the order
            PurchaseRequirement.objects.create(order=order, product=product, quantity_short=short)
    quotation.status = Quotation.Status.ORDERED
    quotation.save(update_fields=["status"])
    METRICS.event("order_created")
    return order


@transaction.atomic
def receive_purchase(requirement):
    if requirement.status != PurchaseRequirement.Status.OPEN:
        raise WorkflowError("This purchase requirement is already received.")
    product = Product.objects.select_for_update().get(pk=requirement.product_id)
    product.stock_qty += requirement.quantity_short
    product.save(update_fields=["stock_qty"])
    requirement.status = PurchaseRequirement.Status.RECEIVED
    requirement.save(update_fields=["status"])
    return requirement


@transaction.atomic
def deliver_order(order, user, note=""):
    if order.status != SalesOrder.Status.OPEN:
        raise WorkflowError(f"Cannot deliver: the order is '{order.get_status_display()}'.")
    needed = {}
    for item in order.items.all():
        if item.product_id:
            needed[item.product_id] = needed.get(item.product_id, 0) + item.quantity
    products = {p.pk: p for p in Product.objects.select_for_update().filter(pk__in=needed)}
    shortages = [f"{products[pk].name}: need {qty}, in stock {products[pk].stock_qty}" for pk, qty in needed.items() if products[pk].stock_qty < qty]
    if shortages:
        raise WorkflowError("Not enough stock to deliver. " + "; ".join(shortages))
    for pk, qty in needed.items():
        products[pk].stock_qty -= qty
        products[pk].save(update_fields=["stock_qty"])
    Delivery.objects.create(order=order, delivered_by=user, note=note.strip())
    order.status = SalesOrder.Status.DELIVERED
    order.save(update_fields=["status"])
    METRICS.event("order_delivered")
    return order


# ------------------------------------------------------ invoices / FBR / pay
@transaction.atomic
def create_invoice(order, user):
    if order.status != SalesOrder.Status.DELIVERED:
        raise WorkflowError("Only a delivered order can be invoiced.")
    rate = Decimal(str(settings.SALES_TAX_RATE))
    subtotal = money(order.total)
    tax = money(subtotal * rate)
    invoice = Invoice.objects.create(order=order, subtotal=subtotal, tax_rate=rate, tax_amount=tax, total=subtotal + tax, created_by=user)
    order.status = SalesOrder.Status.INVOICED
    order.save(update_fields=["status"])
    METRICS.event("invoice_issued")
    return invoice


@transaction.atomic
def submit_to_fbr(invoice):
    """FBR digital invoicing. MVP: FBR_MODE=mock simulates the response; a live integration needs FBR credentials."""
    if invoice.fbr_status == Invoice.FbrStatus.SUBMITTED:
        raise WorkflowError("This invoice was already submitted to FBR.")
    if settings.FBR_MODE != "mock":
        raise WorkflowError("Live FBR integration is not part of the MVP (set FBR_MODE=mock).", 501)
    invoice.fbr_reference = f"MOCK-{uuid.uuid4().hex[:12].upper()}"
    invoice.fbr_status = Invoice.FbrStatus.SUBMITTED
    invoice.fbr_submitted_at = timezone.now()
    invoice.save()
    METRICS.event("fbr_submitted")
    return invoice


@transaction.atomic
def record_payment(invoice, user, amount, method="bank_transfer", reference=""):
    invoice = Invoice.objects.select_for_update().get(pk=invoice.pk)
    amount = money(amount)
    if amount <= 0:
        raise WorkflowError("Payment amount must be above zero.", 400)
    if amount > invoice.outstanding:
        raise WorkflowError(f"Payment exceeds the outstanding balance ({invoice.outstanding}).")
    Payment.objects.create(invoice=invoice, amount=amount, method=method, reference=reference, recorded_by=user)
    invoice.status = Invoice.Status.PAID if invoice.outstanding <= 0 else Invoice.Status.PARTIALLY_PAID
    invoice.save(update_fields=["status"])
    METRICS.event("payment_recorded")
    return invoice


# ---------------------------------------------------------------- dashboard
def dashboard_summary():
    open_invoices = Invoice.objects.exclude(status=Invoice.Status.PAID).prefetch_related("payments")
    return {
        "tenders": {s.value: Tender.objects.filter(status=s).count() for s in Tender.Status},
        "quotations": {s.value: Quotation.objects.filter(status=s).count() for s in Quotation.Status},
        "orders": {s.value: SalesOrder.objects.filter(status=s).count() for s in SalesOrder.Status},
        "pending_approvals": Quotation.objects.filter(status=Quotation.Status.PENDING_APPROVAL).count(),
        "open_purchase_requirements": PurchaseRequirement.objects.filter(status=PurchaseRequirement.Status.OPEN).count(),
        "invoiced_total": str(sum((i.total for i in Invoice.objects.all()), Decimal("0"))),
        "receivables_total": str(sum((i.outstanding for i in open_invoices), Decimal("0"))),
        "low_stock": list(Product.objects.filter(Q(stock_qty__lte=5)).values("sku", "name", "stock_qty")[:10]),
    }
