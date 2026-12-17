from decimal import Decimal

from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import override_settings
from rest_framework.authtoken.models import Token
from rest_framework.test import APIClient, APITestCase

from apps.accounts.models import Role, User
from apps.workflow.extraction import analyze_tender_text
from apps.workflow.models import Product, PurchaseRequirement

TENDER_TEXT = """TENDER NOTICE
Tender No: ICT-2026-014
Submission Deadline: 2026-12-31
1. 10 x Dell Latitude 5440 Laptop
- 4 units Cisco 24-port Network Switch
Bidders must be registered with FBR and hold a valid NTN certificate.
"""


def make_user(username, role):
    return User.objects.create_user(username=username, password="pass-12345", role=role)


class Base(APITestCase):
    def setUp(self):
        self.users = {r: make_user(r.lower(), r) for r in Role.values}
        self.laptop = Product.objects.create(sku="LAP-DELL-5440", name="Dell Latitude 5440 Laptop", unit_price="185000.00", stock_qty=12)
        self.switch = Product.objects.create(sku="SW-CISCO-24", name="Cisco 24-port Network Switch", unit_price="92000.00", stock_qty=3)

    def as_role(self, role):
        client = APIClient()
        token, _ = Token.objects.get_or_create(user=self.users[role])
        client.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")
        return client

    def make_verified_tender(self):
        sales = self.as_role(Role.SALES)
        tender = sales.post("/api/tenders/", {"reference": "ICT-2026-014", "title": "IT equipment", "issuer": "Federal Institute", "raw_text": TENDER_TEXT}, format="json")
        self.assertEqual(tender.status_code, 201, tender.content)
        tid = tender.json()["id"]
        analyzed = sales.post(f"/api/tenders/{tid}/analyze/").json()
        verified = sales.post(f"/api/tenders/{tid}/verify/", {"items": [{"description": i["description"], "quantity": i["quantity"], "product": i["product"]} for i in analyzed["items"]]}, format="json")
        self.assertEqual(verified.status_code, 200, verified.content)
        return tid

    def make_approved_accepted_quotation(self):
        tid = self.make_verified_tender()
        sales, director = self.as_role(Role.SALES), self.as_role(Role.DIRECTOR)
        qid = sales.post(f"/api/tenders/{tid}/generate-quotation/").json()["id"]
        self.assertEqual(sales.post(f"/api/quotations/{qid}/submit/").status_code, 200)
        self.assertEqual(director.post(f"/api/quotations/{qid}/approve/", {"note": "ok"}, format="json").status_code, 200)
        self.assertEqual(sales.post(f"/api/quotations/{qid}/customer-decision/", {"decision": "ACCEPTED"}, format="json").status_code, 200)
        return qid


class EndToEndWorkflowTests(Base):
    def test_whole_pitch_workflow_from_tender_to_paid_fbr_invoice(self):
        sales, director = self.as_role(Role.SALES), self.as_role(Role.DIRECTOR)
        inventory, accounts = self.as_role(Role.INVENTORY), self.as_role(Role.ACCOUNTS)

        # 1-2 tender upload + AI-assisted analysis
        tender = sales.post("/api/tenders/", {"reference": "ICT-2026-014", "title": "IT equipment", "issuer": "Federal Institute", "raw_text": TENDER_TEXT}, format="json").json()
        analyzed = sales.post(f"/api/tenders/{tender['id']}/analyze/").json()
        self.assertEqual(analyzed["status"], "ANALYZED")
        self.assertEqual([(i["quantity"], i["product"]) for i in analyzed["items"]], [(10, self.laptop.id), (4, self.switch.id)])
        self.assertEqual(analyzed["deadline"], "2026-12-31")
        self.assertIn("NTN", analyzed["eligibility_notes"])

        # 3 human verification
        verified = sales.post(f"/api/tenders/{tender['id']}/verify/", {"items": [{"description": i["description"], "quantity": i["quantity"], "product": i["product"]} for i in analyzed["items"]]}, format="json").json()
        self.assertEqual(verified["status"], "VERIFIED")

        # 4 quotation generation, priced from the catalogue; total = 10*185000 + 4*92000
        quotation = sales.post(f"/api/tenders/{tender['id']}/generate-quotation/").json()
        self.assertEqual(quotation["number"], f"Q-{quotation['id']:05d}")
        self.assertEqual(Decimal(quotation["total"]), Decimal("2218000.00"))

        # 5 director approval, 6 customer decision
        self.assertEqual(sales.post(f"/api/quotations/{quotation['id']}/submit/").json()["status"], "PENDING_APPROVAL")
        self.assertEqual(director.post(f"/api/quotations/{quotation['id']}/approve/", {"note": "Margins fine"}, format="json").json()["status"], "APPROVED")
        self.assertEqual(sales.post(f"/api/quotations/{quotation['id']}/customer-decision/", {"decision": "ACCEPTED"}, format="json").json()["status"], "ACCEPTED")

        # 7 sales order; 8 purchasing is triggered because only 3 switches are in stock but 4 are needed
        order = sales.post(f"/api/quotations/{quotation['id']}/create-order/").json()
        self.assertEqual(order["status"], "OPEN")
        self.assertEqual([(r["product"], r["quantity_short"]) for r in order["purchase_requirements"]], [(self.switch.id, 1)])

        # 9 delivery is blocked until the missing stock is received
        blocked = inventory.post(f"/api/orders/{order['id']}/deliver/")
        self.assertEqual(blocked.status_code, 409)
        self.assertIn("Cisco", blocked.json()["error"])
        requirement = order["purchase_requirements"][0]
        self.assertEqual(inventory.post(f"/api/purchase-requirements/{requirement['id']}/receive/").json()["status"], "RECEIVED")
        delivered = inventory.post(f"/api/orders/{order['id']}/deliver/", {"note": "Handed over"}, format="json").json()
        self.assertEqual(delivered["status"], "DELIVERED")
        self.laptop.refresh_from_db()
        self.switch.refresh_from_db()
        self.assertEqual((self.laptop.stock_qty, self.switch.stock_qty), (2, 0))

        # 10 invoice with 18% sales tax, 11 FBR (mock), 12 payments and receivables
        invoice = accounts.post(f"/api/orders/{order['id']}/invoice/").json()
        self.assertEqual((Decimal(invoice["subtotal"]), Decimal(invoice["tax_amount"]), Decimal(invoice["total"])), (Decimal("2218000.00"), Decimal("399240.00"), Decimal("2617240.00")))
        fbr = accounts.post(f"/api/invoices/{invoice['id']}/submit-fbr/").json()
        self.assertEqual(fbr["fbr_status"], "SUBMITTED")
        self.assertTrue(fbr["fbr_reference"].startswith("MOCK-"))
        partial = accounts.post(f"/api/invoices/{invoice['id']}/payments/", {"amount": "1000000.00"}, format="json").json()
        self.assertEqual((partial["status"], Decimal(partial["outstanding"])), ("PARTIALLY_PAID", Decimal("1617240.00")))
        paid = accounts.post(f"/api/invoices/{invoice['id']}/payments/", {"amount": "1617240.00"}, format="json").json()
        self.assertEqual((paid["status"], Decimal(paid["outstanding"])), ("PAID", Decimal("0.00")))

        summary = director.get("/api/dashboard/").json()
        self.assertEqual(Decimal(summary["invoiced_total"]), Decimal("2617240.00"))
        self.assertEqual(Decimal(summary["receivables_total"]), Decimal("0"))
        self.assertEqual(summary["orders"]["INVOICED"], 1)


class PermissionTests(Base):
    def test_anonymous_requests_are_rejected(self):
        self.assertEqual(APIClient().get("/api/tenders/").status_code, 401)

    def test_roles_are_enforced_on_each_workflow_step(self):
        qid = None
        tid = self.make_verified_tender()
        sales, director, inventory, accounts = (self.as_role(r) for r in (Role.SALES, Role.DIRECTOR, Role.INVENTORY, Role.ACCOUNTS))
        self.assertEqual(director.post("/api/tenders/", {"reference": "x", "title": "x", "issuer": "x"}, format="json").status_code, 403)
        qid = sales.post(f"/api/tenders/{tid}/generate-quotation/").json()["id"]
        sales.post(f"/api/quotations/{qid}/submit/")
        self.assertEqual(sales.post(f"/api/quotations/{qid}/approve/").status_code, 403)          # only the director approves
        self.assertEqual(accounts.post(f"/api/quotations/{qid}/approve/").status_code, 403)
        self.assertEqual(director.post(f"/api/quotations/{qid}/approve/").status_code, 200)
        self.assertEqual(inventory.post(f"/api/tenders/{tid}/analyze/").status_code, 403)
        self.assertEqual(director.get("/api/quotations/").status_code, 200)                         # everyone can read

    def test_admin_can_perform_any_step(self):
        admin = self.as_role(Role.ADMIN)
        self.assertEqual(admin.post("/api/tenders/", {"reference": "A", "title": "A", "issuer": "A", "raw_text": TENDER_TEXT}, format="json").status_code, 201)

    def test_only_inventory_edits_products(self):
        payload = {"sku": "NEW-1", "name": "New", "unit_price": "10.00", "stock_qty": 1}
        self.assertEqual(self.as_role(Role.SALES).post("/api/products/", payload, format="json").status_code, 403)
        self.assertEqual(self.as_role(Role.INVENTORY).post("/api/products/", payload, format="json").status_code, 201)


class BusinessRuleTests(Base):
    def test_workflow_order_is_enforced(self):
        sales = self.as_role(Role.SALES)
        tid = sales.post("/api/tenders/", {"reference": "R", "title": "T", "issuer": "I", "raw_text": TENDER_TEXT}, format="json").json()["id"]
        self.assertEqual(sales.post(f"/api/tenders/{tid}/verify/", {"items": [{"description": "x", "quantity": 1}]}, format="json").status_code, 409)  # not analysed
        self.assertEqual(sales.post(f"/api/tenders/{tid}/generate-quotation/").status_code, 409)                                                       # not verified

    def test_analysis_needs_text(self):
        sales = self.as_role(Role.SALES)
        tid = sales.post("/api/tenders/", {"reference": "R", "title": "T", "issuer": "I"}, format="json").json()["id"]
        self.assertEqual(sales.post(f"/api/tenders/{tid}/analyze/").status_code, 400)

    def test_quotation_rules(self):
        tid = self.make_verified_tender()
        sales, director = self.as_role(Role.SALES), self.as_role(Role.DIRECTOR)
        qid = sales.post(f"/api/tenders/{tid}/generate-quotation/").json()["id"]
        self.assertEqual(sales.post(f"/api/tenders/{tid}/generate-quotation/").status_code, 409)       # one active quotation per tender
        zero = sales.put(f"/api/quotations/{qid}/items/", {"items": [{"description": "x", "quantity": 1, "unit_price": "0"}]}, format="json")
        self.assertEqual(zero.status_code, 200)
        self.assertEqual(sales.post(f"/api/quotations/{qid}/submit/").status_code, 409)               # price must be above zero
        sales.put(f"/api/quotations/{qid}/items/", {"items": [{"description": "x", "quantity": 2, "unit_price": "50.00"}]}, format="json")
        self.assertEqual(sales.post(f"/api/quotations/{qid}/submit/").status_code, 200)
        self.assertEqual(sales.put(f"/api/quotations/{qid}/items/", {"items": [{"description": "x", "quantity": 1, "unit_price": "1"}]}, format="json").status_code, 409)  # locked
        self.assertEqual(director.post(f"/api/quotations/{qid}/reject/", {"note": "  "}, format="json").status_code, 400)       # reason required
        self.assertEqual(director.post(f"/api/quotations/{qid}/reject/", {"note": "Too expensive"}, format="json").json()["status"], "REJECTED")
        self.assertEqual(sales.post(f"/api/tenders/{tid}/generate-quotation/").status_code, 201)     # a rejected quotation can be replaced

    def test_cannot_order_before_customer_accepts(self):
        tid = self.make_verified_tender()
        sales = self.as_role(Role.SALES)
        qid = sales.post(f"/api/tenders/{tid}/generate-quotation/").json()["id"]
        self.assertEqual(sales.post(f"/api/quotations/{qid}/create-order/").status_code, 409)
        self.assertEqual(sales.post(f"/api/quotations/{qid}/customer-decision/", {"decision": "ACCEPTED"}, format="json").status_code, 409)

    def test_invoice_payment_and_fbr_rules(self):
        qid = self.make_approved_accepted_quotation()
        sales, inventory, accounts = self.as_role(Role.SALES), self.as_role(Role.INVENTORY), self.as_role(Role.ACCOUNTS)
        order = sales.post(f"/api/quotations/{qid}/create-order/").json()
        self.assertEqual(accounts.post(f"/api/orders/{order['id']}/invoice/").status_code, 409)       # not delivered yet
        PurchaseRequirement.objects.filter(order_id=order["id"]).update(status="RECEIVED")
        Product.objects.filter(pk=self.switch.pk).update(stock_qty=10)
        inventory.post(f"/api/orders/{order['id']}/deliver/")
        invoice = accounts.post(f"/api/orders/{order['id']}/invoice/").json()
        self.assertEqual(accounts.post(f"/api/orders/{order['id']}/invoice/").status_code, 409)       # only one invoice per order
        self.assertEqual(accounts.post(f"/api/invoices/{invoice['id']}/payments/", {"amount": "99999999.00"}, format="json").status_code, 409)
        self.assertEqual(accounts.post(f"/api/invoices/{invoice['id']}/payments/", {"amount": "0"}, format="json").status_code, 400)
        self.assertEqual(accounts.post(f"/api/invoices/{invoice['id']}/submit-fbr/").status_code, 200)
        self.assertEqual(accounts.post(f"/api/invoices/{invoice['id']}/submit-fbr/").status_code, 409)  # already submitted
        with override_settings(FBR_MODE="live"):
            second = accounts.post(f"/api/orders/{order['id']}/invoice/")
            self.assertEqual(second.status_code, 409)

    def test_live_fbr_mode_is_not_implemented(self):
        from apps.workflow import services

        class Fake:
            fbr_status = "NOT_SUBMITTED"

        with override_settings(FBR_MODE="live"):
            with self.assertRaises(services.WorkflowError) as ctx:
                services.submit_to_fbr(Fake())
        self.assertEqual(ctx.exception.status_code, 501)


class UploadTests(Base):
    def test_txt_upload_feeds_the_analysis_and_can_be_downloaded(self):
        sales = self.as_role(Role.SALES)
        file = SimpleUploadedFile("tender.txt", TENDER_TEXT.encode(), content_type="text/plain")
        res = sales.post("/api/tenders/", {"reference": "U", "title": "Upload", "issuer": "I", "document": file}, format="multipart")
        self.assertEqual(res.status_code, 201, res.content)
        body = res.json()
        self.assertIn("Dell Latitude", body["raw_text"])
        self.assertTrue(body["has_document"])
        self.assertEqual(sales.post(f"/api/tenders/{body['id']}/analyze/").json()["status"], "ANALYZED")
        download = sales.get(f"/api/tenders/{body['id']}/document/")
        self.assertEqual(download.status_code, 200)
        self.assertIn(b"Dell Latitude", b"".join(download.streaming_content))

    def test_pdf_is_stored_and_other_types_are_rejected(self):
        sales = self.as_role(Role.SALES)
        ok = sales.post("/api/tenders/", {"reference": "P", "title": "Pdf", "issuer": "I", "document": SimpleUploadedFile("t.pdf", b"%PDF-1.4 fake", content_type="application/pdf")}, format="multipart")
        self.assertEqual(ok.status_code, 201)
        bad = sales.post("/api/tenders/", {"reference": "E", "title": "Exe", "issuer": "I", "document": SimpleUploadedFile("t.exe", b"MZ", content_type="application/octet-stream")}, format="multipart")
        self.assertEqual(bad.status_code, 400)


class ExtractionTests(APITestCase):
    def test_extracts_items_deadline_and_eligibility(self):
        result = analyze_tender_text(TENDER_TEXT)
        self.assertEqual([(i["quantity"], i["description"]) for i in result["items"]], [(10, "Dell Latitude 5440 Laptop"), (4, "Cisco 24-port Network Switch")])
        self.assertEqual(str(result["deadline"]), "2026-12-31")
        self.assertEqual(len(result["eligibility"]), 1)

    def test_trailing_quantity_and_empty_input(self):
        self.assertEqual(analyze_tender_text("Network switches - 4 units")["items"][0]["quantity"], 4)
        self.assertEqual(analyze_tender_text("")["items"], [])
        self.assertEqual(analyze_tender_text("Tender No: 123\nPhone: 051-1234567")["items"], [])


class SeedCommandTests(APITestCase):
    def test_seed_creates_one_user_per_role_and_requires_a_password(self):
        with self.assertRaises(Exception):
            call_command("seed_demo", password="short")
        call_command("seed_demo", password="a-long-demo-password")
        call_command("seed_demo", password="a-long-demo-password")   # idempotent
        self.assertEqual(sorted(User.objects.values_list("role", flat=True)), sorted(Role.values))
        self.assertEqual(Product.objects.count(), 5)
        self.assertTrue(User.objects.get(username="director").check_password("a-long-demo-password"))
