// Mirrors the server's role rules (the API is the real authority; this only hides buttons a person could not use).
const RULES = {
  sales: ["SALES"],
  approve: ["DIRECTOR"],
  inventory: ["INVENTORY"],
  accounts: ["ACCOUNTS"],
};

export function can(user, action) {
  if (!user) return false;
  return user.role === "ADMIN" || (RULES[action] || []).includes(user.role);
}
