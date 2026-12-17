import { useState } from "react";
import { Link } from "react-router-dom";
import { Card, EmptyRow, Loading, PageHeader, SearchInput, StatusBadge } from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { formatMoney } from "../lib/format.js";
import { useLoad } from "../lib/hooks.js";
import { filterRows } from "../lib/search.js";

export default function Orders() {
  const { data, error, loading } = useLoad(() => api.get("/orders/"));
  const [query, setQuery] = useState("");
  const rows = filterRows(data, query, ["number", "quotation_number", "issuer", "status_label"]);
  return (
    <>
      <PageHeader title="Sales orders" subtitle="Accepted quotations become orders: check stock, deliver, then invoice." />
      <Card flush>
        <div className="toolbar">
          <SearchInput value={query} onChange={setQuery} placeholder="Search orders" />
          <span className="toolbar-count">{rows.length} shown</span>
        </div>
        <Loading loading={loading} error={error}>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Quotation</th>
                  <th>Customer</th>
                  <th className="num">Total</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {(data || []).length === 0 && <EmptyRow colSpan={5}>No orders yet.</EmptyRow>}
                {(data || []).length > 0 && rows.length === 0 && <EmptyRow colSpan={5}>No orders match your search.</EmptyRow>}
                {rows.map((o) => (
                  <tr key={o.id}>
                    <td>
                      <Link className="cell-link" to={`/orders/${o.id}`}>
                        {o.number}
                      </Link>
                    </td>
                    <td>{o.quotation_number}</td>
                    <td>{o.issuer}</td>
                    <td className="num">{formatMoney(o.total)}</td>
                    <td>
                      <StatusBadge status={o.status} label={o.status_label} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Loading>
      </Card>
    </>
  );
}
