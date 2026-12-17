// Case-insensitive "contains" filter used by the list-page search boxes.
export function filterRows(rows, query, keys) {
  const needle = String(query || "").trim().toLowerCase();
  if (!needle) return rows || [];
  return (rows || []).filter((row) => keys.some((key) => String(row[key] ?? "").toLowerCase().includes(needle)));
}
