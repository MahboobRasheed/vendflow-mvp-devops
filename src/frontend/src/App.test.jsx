import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { mockApi, renderApp, respond, signIn } from "./test/helpers.jsx";

describe("App", () => {
  it("shows the login page and the version footer to anonymous visitors", async () => {
    mockApi({});
    renderApp("/");
    expect(await screen.findByRole("button", { name: "Sign in" })).toBeTruthy();
    expect(screen.getByText(/^App Version: /)).toBeTruthy(); // the live-verification protocol looks for this text
  });

  it("shows the server's message for a wrong password", async () => {
    mockApi({ "POST /api/auth/login/": respond(401, { error: "Invalid username or password." }) });
    renderApp("/login");
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "sales" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "wrong" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Invalid username or password.");
  });

  it("signs in and lands on the dashboard", async () => {
    const summary = {
      tenders: { ANALYZED: 2 }, quotations: {}, orders: { OPEN: 1 }, pending_approvals: 3, open_purchase_requirements: 1,
      invoiced_total: "2617240.00", receivables_total: "1617240.00", low_stock: [{ sku: "SW-1", name: "Switch", stock_qty: 3 }],
    };
    mockApi({
      "POST /api/auth/login/": { token: "t", user: { id: 1, username: "sales", full_name: "Sara Sales", role: "SALES" } },
      "GET /api/dashboard/": summary,
    });
    renderApp("/login");
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "sales" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "pass-12345" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("heading", { name: "Dashboard" })).toBeTruthy();
    expect(await screen.findByText("PKR 1,617,240.00")).toBeTruthy();
    expect(screen.getByText(/Switch/)).toBeTruthy();
    expect(localStorage.getItem("vendflow_token")).toBe("t");
  });

  it("restores a saved session", async () => {
    mockApi({ ...signIn({ role: "DIRECTOR", name: "Dawood Director" }), "GET /api/quotations/": [] });
    renderApp("/quotations");
    expect(await screen.findByText("No quotations yet. Verify a tender and generate one.")).toBeTruthy();
    expect(screen.getByText("Dawood Director")).toBeTruthy();
  });
});
