// Thin fetch wrapper. All calls go to /api on the same origin (Vite proxy in development, nginx in production).
const TOKEN_KEY = "vendflow_token";

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token) => localStorage.setItem(TOKEN_KEY, token);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

// Turns the API's error shapes ({"error": "..."}, DRF field errors, {"detail": "..."}) into one readable sentence.
export function extractMessage(data, status) {
  if (data && typeof data === "object") {
    if (typeof data.error === "string") return data.error;
    if (typeof data.detail === "string") return data.detail;
    const parts = Object.entries(data).map(([field, value]) => `${field}: ${Array.isArray(value) ? value.join(" ") : JSON.stringify(value)}`);
    if (parts.length) return parts.join("; ");
  }
  return `Request failed (${status})`;
}

export async function request(path, { method = "GET", body, formData } = {}) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Token ${token}`;
  let payload;
  if (formData) {
    payload = formData;
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const res = await fetch(`/api${path}`, { method, headers, body: payload });
  if (res.status === 204) return null;
  let data = null;
  try {
    data = await res.json();
  } catch (_) {
    /* empty or non-JSON body */
  }
  if (res.status === 401 && token) {
    clearToken(); // session expired: send the user back to the login page
    window.dispatchEvent(new Event("vendflow:logout"));
  }
  if (!res.ok) throw new ApiError(extractMessage(data, res.status), res.status);
  return data;
}

export const api = {
  get: (path) => request(path),
  post: (path, body = {}) => request(path, { method: "POST", body }),
  put: (path, body) => request(path, { method: "PUT", body }),
  upload: (path, formData) => request(path, { method: "POST", formData }),
};
