import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { mockApi, renderApp, signIn } from "../test/helpers.jsx";

const tender = {
  id: 5, reference: "ICT-2026-014", title: "IT equipment", issuer: "Federal Institute", deadline: "2026-12-31", status: "ANALYZED",
  status_label: "AI analysis done - needs verification", eligibility_notes: "Valid NTN required", raw_text: "10 x Laptop", has_document: false,
  items: [{ id: 1, description: "Dell Latitude 5440 Laptop", quantity: 10, unit: "pcs", product: 7, product_name: "Dell Latitude 5440 Laptop" }],
};

describe("TenderDetail verification step", () => {
  it("lets the salesman correct a quantity and confirm", async () => {
    let verified = false; // the fake server's state changes once the verify call succeeds
    const calls = mockApi({
      ...signIn({ role: "SALES", name: "Sara Sales" }),
      "GET /api/tenders/5/": () => (verified ? { ...tender, status: "VERIFIED" } : tender),
      "POST /api/tenders/5/verify/": () => {
        verified = true;
        return { ...tender, status: "VERIFIED" };
      },
    });
    renderApp("/tenders/5");
    const quantity = await screen.findByDisplayValue("10");
    fireEvent.change(quantity, { target: { value: "12" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirm: the items are correct" }));
    await screen.findByText("Generate quotation");
    const post = calls.find((c) => c.method === "POST");
    expect(post.body.items[0].quantity).toBe(12);
    expect(post.body.items[0].product).toBe(7);
  });

  it("does not offer the verification button to a director", async () => {
    mockApi({ ...signIn({ role: "DIRECTOR", name: "Dawood Director" }), "GET /api/tenders/5/": tender });
    renderApp("/tenders/5");
    expect(await screen.findByText("Valid NTN required")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Confirm: the items are correct" })).toBeNull();
  });
});
