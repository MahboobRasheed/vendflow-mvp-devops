import { beforeEach, describe, expect, it } from "vitest";
import { ApiError, api, extractMessage, getToken, setToken } from "./api.js";
import { mockApi, respond } from "../test/helpers.jsx";

describe("extractMessage", () => {
  it("understands the API's error shapes", () => {
    expect(extractMessage({ error: "Not allowed" }, 409)).toBe("Not allowed");
    expect(extractMessage({ detail: "Invalid token." }, 401)).toBe("Invalid token.");
    expect(extractMessage({ title: ["This field is required."] }, 400)).toBe("title: This field is required.");
    expect(extractMessage(null, 500)).toBe("Request failed (500)");
  });
});

describe("api client", () => {
  beforeEach(() => localStorage.clear());

  it("sends the token and JSON body", async () => {
    setToken("abc");
    const calls = mockApi({ "POST /api/things/": { ok: true } });
    await api.post("/things/", { a: 1 });
    expect(calls[0].headers.Authorization).toBe("Token abc");
    expect(calls[0].body).toEqual({ a: 1 });
  });

  it("raises an ApiError carrying the server's message", async () => {
    mockApi({ "GET /api/x/": respond(409, { error: "Cannot do that" }) });
    let caught = null;
    try {
      await api.get("/x/");
    } catch (e) {
      caught = e;
    }
    expect(caught instanceof ApiError).toBe(true);
    expect(caught.message).toBe("Cannot do that");
    expect(caught.status).toBe(409);
  });

  it("forgets the token when the server answers 401", async () => {
    setToken("old");
    mockApi({ "GET /api/me/": respond(401, { detail: "Invalid token." }) });
    let loggedOut = false;
    window.addEventListener("vendflow:logout", () => (loggedOut = true), { once: true });
    try {
      await api.get("/me/");
    } catch (_) {
      /* expected */
    }
    expect(getToken()).toBeNull();
    expect(loggedOut).toBe(true);
  });
});
