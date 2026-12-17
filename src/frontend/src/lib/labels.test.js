import { describe, expect, it } from "vitest";
import { firstName, greeting, humanize, initials, roleLabel } from "./labels.js";

describe("labels", () => {
  it("shows friendly role names and falls back to the raw code", () => {
    expect(roleLabel("SALES")).toBe("Salesman");
    expect(roleLabel("DIRECTOR")).toBe("Director");
    expect(roleLabel("SOMETHING_NEW")).toBe("SOMETHING_NEW");
  });
  it("builds initials and first names from a full name", () => {
    expect(initials("Sara Sales")).toBe("SS");
    expect(initials("Cher")).toBe("CH");
    expect(initials("")).toBe("?");
    expect(firstName("Dawood Director")).toBe("Dawood");
    expect(firstName("")).toBe("there");
  });
  it("turns codes into readable text", () => {
    expect(humanize("bank_transfer")).toBe("Bank transfer");
    expect(humanize("")).toBe("-");
  });
  it("greets by time of day", () => {
    expect(greeting(new Date(2026, 0, 1, 9))).toBe("Good morning");
    expect(greeting(new Date(2026, 0, 1, 14))).toBe("Good afternoon");
    expect(greeting(new Date(2026, 0, 1, 20))).toBe("Good evening");
  });
});
