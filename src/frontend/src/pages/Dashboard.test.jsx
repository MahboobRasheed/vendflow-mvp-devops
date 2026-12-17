import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { mockApi, renderApp, signIn } from "../test/helpers.jsx";

const summary = {
  tenders: { UPLOADED: 0, ANALYZED: 2, VERIFIED: 1, QUOTED: 0 },
  quotations: { DRAFT: 1, PENDING_APPROVAL: 3, APPROVED: 0, ACCEPTED: 1, REJECTED: 0 },
  orders: { OPEN: 4, DELIVERED: 2, INVOICED: 0 },
  pending_approvals: 3, open_purchase_requirements: 1, invoiced_total: "0", receivables_total: "0", low_stock: [],
};

describe("Dashboard queue", () => {
  it("shows a director only what needs their approval", async () => {
    mockApi({ ...signIn({ role: "DIRECTOR", name: "Dawood Director" }), "GET /api/dashboard/": summary });
    renderApp("/");
    expect(await screen.findByText("Quotations awaiting your approval")).toBeTruthy();
    expect(screen.queryByText("Tenders to verify")).toBeNull();
    expect(screen.queryByText("Orders to deliver")).toBeNull();
  });

  it("shows the salesman their own work", async () => {
    mockApi({ ...signIn({ role: "SALES", name: "Sara Sales" }), "GET /api/dashboard/": summary });
    renderApp("/");
    expect(await screen.findByText("Tenders to verify")).toBeTruthy();
    expect(screen.getByText("Accepted quotations ready to order")).toBeTruthy();
    expect(screen.queryByText("Quotations awaiting your approval")).toBeNull();
  });

  it("says so when nothing is waiting", async () => {
    mockApi({
      ...signIn({ role: "ACCOUNTS", name: "Amna Accounts" }),
      "GET /api/dashboard/": { ...summary, orders: { OPEN: 0, DELIVERED: 0, INVOICED: 0 } },
    });
    renderApp("/");
    expect(await screen.findByText("You're all caught up. Nothing is waiting on you.")).toBeTruthy();
  });
});
