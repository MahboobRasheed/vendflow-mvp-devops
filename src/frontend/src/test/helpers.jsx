import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import App from "../App.jsx";

// Replaces fetch with a function that answers from `routes` ("METHOD /api/path" -> body or {status, body}).
export function mockApi(routes) {
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    const method = init.method || "GET";
    calls.push({ method, url, body: init.body ? JSON.parse(init.body) : null, headers: init.headers || {} });
    const hit = routes[`${method} ${url}`];
    if (hit === undefined) return new Response(JSON.stringify({ error: `no mock for ${method} ${url}` }), { status: 500 });
    const answer = typeof hit === "function" ? hit() : hit; // a function lets a test model server state that changes
    const { status = 200, body = null } = answer && answer.__response ? answer : { body: answer };
    return new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  };
  return calls;
}

export const respond = (status, body) => ({ __response: true, status, body });

export function signIn(user) {
  localStorage.setItem("vendflow_token", "test-token");
  return { "GET /api/auth/me/": { id: 1, username: user.role.toLowerCase(), full_name: user.name, role: user.role } };
}

export function renderApp(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}
