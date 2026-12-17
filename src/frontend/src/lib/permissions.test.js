import { describe, expect, it } from "vitest";
import { can } from "./permissions.js";

describe("can", () => {
  it("matches the server's role rules", () => {
    expect(can({ role: "SALES" }, "sales")).toBe(true);
    expect(can({ role: "SALES" }, "approve")).toBe(false);
    expect(can({ role: "DIRECTOR" }, "approve")).toBe(true);
    expect(can({ role: "INVENTORY" }, "inventory")).toBe(true);
    expect(can({ role: "ACCOUNTS" }, "accounts")).toBe(true);
    expect(can({ role: "ACCOUNTS" }, "inventory")).toBe(false);
  });
  it("lets the administrator do everything and anonymous users nothing", () => {
    expect(can({ role: "ADMIN" }, "approve")).toBe(true);
    expect(can(null, "sales")).toBe(false);
  });
});
