import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime, formatMoney } from "./format.js";

describe("format", () => {
  it("formats money in PKR with two decimals", () => {
    expect(formatMoney("2617240")).toBe("PKR 2,617,240.00");
    expect(formatMoney(0.5)).toBe("PKR 0.50");
  });
  it("shows a dash for missing or invalid values", () => {
    expect(formatMoney(null)).toBe("-");
    expect(formatMoney("abc")).toBe("-");
    expect(formatDate(null)).toBe("-");
    expect(formatDate("not-a-date")).toBe("-");
  });
  it("formats dates", () => {
    expect(formatDate("2026-12-31")).toBe("2026-12-31");
    expect(formatDateTime("2026-12-31T10:30:00Z")).toBe("2026-12-31 10:30");
  });
});
