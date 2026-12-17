import { describe, expect, it } from "vitest";
import { statusTone } from "./status.js";

describe("statusTone", () => {
  it("groups statuses into colour families", () => {
    expect(statusTone("PAID")).toBe("ok");
    expect(statusTone("PENDING_APPROVAL")).toBe("warn");
    expect(statusTone("CUSTOMER_REJECTED")).toBe("bad");
    expect(statusTone("APPROVED")).toBe("info");
    expect(statusTone("DRAFT")).toBe("neutral");
    expect(statusTone(undefined)).toBe("neutral");
  });
});
