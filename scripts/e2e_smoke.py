#!/usr/bin/env python3
"""End-to-end smoke test of the whole pitch workflow over HTTP (standard library only).

    python scripts/e2e_smoke.py http://localhost:8080 <DEMO_PASSWORD>

Signs in as each demo role and walks one tender through: analysis -> verification -> quotation -> director approval ->
customer decision -> sales order -> purchasing -> delivery -> invoice -> FBR -> payment. It CHANGES DATA (stock, new
records), so run it against local/CI stacks, not against a system you are about to demo."""
import json
import sys
import urllib.error
import urllib.request

TENDER_TEXT = """TENDER NOTICE
Tender No: SMOKE-001
Submission Deadline: 2026-12-31
1. 10 x Dell Latitude 5440 Laptop
- 4 units Cisco 24-port Network Switch
Bidders must be registered with FBR and hold a valid NTN certificate.
"""


class Client:
    def __init__(self, base, username, password):
        self.base = base.rstrip("/")
        self.token = None
        self.token = self.call("POST", "/api/auth/login/", {"username": username, "password": password})["token"]

    def call(self, method, path, body=None, expect=(200, 201)):
        headers = {"Content-Type": "application/json"}
        if self.token:
            headers["Authorization"] = f"Token {self.token}"
        req = urllib.request.Request(self.base + path, data=json.dumps(body).encode() if body is not None else None, method=method, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=20) as r:
                status, raw = r.status, r.read().decode()
        except urllib.error.HTTPError as e:
            status, raw = e.code, e.read().decode()
        if status not in expect:
            raise SystemExit(f"FAILED {method} {path}: HTTP {status} {raw[:300]}")
        return json.loads(raw) if raw else None


def step(message):
    print(f"  ok  {message}")


def main(base, password):
    health = json.load(urllib.request.urlopen(base.rstrip("/") + "/api/health/", timeout=20))
    assert health["status"] == "ok", health
    step(f"health ok, version {health['version']}")

    sales, director, inventory, accounts = (Client(base, u, password) for u in ("sales", "director", "inventory", "accounts"))
    step("signed in as sales, director, inventory, accounts")

    tender = sales.call("POST", "/api/tenders/", {"reference": "SMOKE-001", "title": "Smoke test tender", "issuer": "Smoke Institute", "raw_text": TENDER_TEXT})
    analyzed = sales.call("POST", f"/api/tenders/{tender['id']}/analyze/")
    assert [i["quantity"] for i in analyzed["items"]] == [10, 4], analyzed["items"]
    step("tender analysed: 2 items extracted")
    items = [{"description": i["description"], "quantity": i["quantity"], "product": i["product"]} for i in analyzed["items"]]
    sales.call("POST", f"/api/tenders/{tender['id']}/verify/", {"items": items})
    step("tender verified by a person")

    quotation = sales.call("POST", f"/api/tenders/{tender['id']}/generate-quotation/")
    sales.call("POST", f"/api/quotations/{quotation['id']}/submit/")
    director.call("POST", f"/api/quotations/{quotation['id']}/approve/", {"note": "smoke test"})
    sales.call("POST", f"/api/quotations/{quotation['id']}/customer-decision/", {"decision": "ACCEPTED"})
    step(f"quotation {quotation['number']} approved by the director and accepted by the customer")

    order = sales.call("POST", f"/api/quotations/{quotation['id']}/create-order/")
    for requirement in order["purchase_requirements"]:
        inventory.call("POST", f"/api/purchase-requirements/{requirement['id']}/receive/")
    step(f"order {order['number']} created; {len(order['purchase_requirements'])} purchase requirement(s) received")
    inventory.call("POST", f"/api/orders/{order['id']}/deliver/", {"note": "smoke test"})
    step("order delivered (stock deducted)")

    invoice = accounts.call("POST", f"/api/orders/{order['id']}/invoice/")
    fbr = accounts.call("POST", f"/api/invoices/{invoice['id']}/submit-fbr/")
    assert fbr["fbr_status"] == "SUBMITTED"
    paid = accounts.call("POST", f"/api/invoices/{invoice['id']}/payments/", {"amount": invoice["total"]})
    assert paid["status"] == "PAID", paid
    step(f"invoice {invoice['number']} submitted to FBR (mock) and fully paid")
    print("SMOKE TEST PASSED: the whole tender-to-cash workflow works")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    main(sys.argv[1], sys.argv[2])
