import { describe, expect, it } from "vitest";
import { filterRows } from "./search.js";

const rows = [
  { number: "Q-1", issuer: "Federal Institute" },
  { number: "Q-2", issuer: "City Hospital" },
];

describe("filterRows", () => {
  it("returns everything for an empty query", () => {
    expect(filterRows(rows, "  ", ["number"])).toHaveLength(2);
  });
  it("matches any listed field, ignoring case", () => {
    expect(filterRows(rows, "hospital", ["number", "issuer"])).toEqual([rows[1]]);
    expect(filterRows(rows, "q-1", ["number"])).toEqual([rows[0]]);
  });
  it("copes with missing data", () => {
    expect(filterRows(null, "x", ["number"])).toEqual([]);
  });
});
