// Human-friendly labels used by the interface. The role codes themselves come from the API.
export const ROLE_LABELS = {
  ADMIN: "Administrator",
  SALES: "Salesman",
  DIRECTOR: "Director",
  INVENTORY: "Inventory & Procurement",
  ACCOUNTS: "Accounts",
};

export const roleLabel = (role) => ROLE_LABELS[role] || role || "";

export function initials(name) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function firstName(name) {
  return String(name || "").trim().split(/\s+/)[0] || "there";
}

export function greeting(date = new Date()) {
  const hour = date.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

// "bank_transfer" -> "Bank transfer"
export function humanize(code) {
  const text = String(code || "").replace(/_/g, " ").trim().toLowerCase();
  return text ? text[0].toUpperCase() + text.slice(1) : "-";
}
