import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { mockApi, renderApp, respond, signIn } from "../test/helpers.jsx";

const quotation = {
  id: 9, number: "Q-00009", tender: 5, tender_title: "IT equipment", issuer: "Federal Institute", status: "PENDING_APPROVAL",
  status_label: "Waiting for director approval", total: "1850000.00", decision_note: "", order_id: null,
  items: [{ id: 1, description: "Laptop", quantity: 10, unit_price: "185000.00", line_total: "1850000.00", product: 7 }],
};

describe("QuotationDetail approval step", () => {
  it("shows the server's rule when the director rejects without a reason", async () => {
    mockApi({
      ...signIn({ role: "DIRECTOR", name: "Dawood Director" }),
      "GET /api/quotations/9/": quotation,
      "POST /api/quotations/9/reject/": respond(400, { error: "Please give a reason when rejecting a quotation." }),
    });
    renderApp("/quotations/9");
    fireEvent.click(await screen.findByRole("button", { name: "Reject" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Please give a reason when rejecting a quotation.");
  });

  it("lets the director approve with a note", async () => {
    const calls = mockApi({
      ...signIn({ role: "DIRECTOR", name: "Dawood Director" }),
      "GET /api/quotations/9/": quotation,
      "POST /api/quotations/9/approve/": { ...quotation, status: "APPROVED" },
    });
    renderApp("/quotations/9");
    fireEvent.change(await screen.findByLabelText(/Note/), { target: { value: "Margins fine" } });
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    await screen.findByText("PKR 1,850,000.00", { selector: "strong" });
    expect(calls.find((c) => c.method === "POST").body).toEqual({ note: "Margins fine" });
  });

  it("hides approval buttons from the salesman", async () => {
    mockApi({ ...signIn({ role: "SALES", name: "Sara Sales" }), "GET /api/quotations/9/": quotation });
    renderApp("/quotations/9");
    expect(await screen.findByText("Waiting for the director's decision.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
  });
});
