import { useState } from "react";
import { Link } from "react-router-dom";
import { Card, EmptyRow, Loading, PageHeader, SearchInput, StatusBadge } from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { formatMoney } from "../lib/format.js";
import { useLoad } from "../lib/hooks.js";
import { filterRows } from "../lib/search.js";

export default function Invoices() {
  const { data, error, loading } = useLoad(() => api.get("/invoices/"));
  const [query, setQuery] = useState("");
  const rows = filterRows(data, query, ["number", "issuer", "status_label", "fbr_status_label"]);
  return (
    <>
      <PageHeader title="Invoices" subtitle="Track FBR submission and payments for every invoice." />
      <Card flush>
        <div className="toolbar">
          <SearchInput value={query} onChange={setQuery} placeholder="Search invoices" />
          <span className="toolbar-count">{rows.length} shown</span>
        </div>
        <Loading loading={loading} error={error}>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Invoice</th>
                  <th>Customer</th>
                  <th className="num">Total</th>
                  <th className="num">Outstanding</th>
                  <th>Payment</th>
                  <th>FBR</th>
                </tr>
              </thead>
              <tbody>
                {(data || []).length === 0 && <EmptyRow colSpan={6}>No invoices yet.</EmptyRow>}
                {(data || []).length > 0 && rows.length === 0 && <EmptyRow colSpan={6}>No invoices match your search.</EmptyRow>}
                {rows.map((i) => (
                  <tr key={i.id}>
                    <td>
                      <Link className="cell-link" to={`/invoices/${i.id}`}>
                        {i.number}
                      </Link>
                    </td>
                    <td>{i.issuer}</td>
                    <td className="num">{formatMoney(i.total)}</td>
                    <td className="num">{formatMoney(i.outstanding)}</td>
                    <td>
                      <StatusBadge status={i.status} label={i.status_label} />
                    </td>
                    <td>
                      <StatusBadge status={i.fbr_status} label={i.fbr_status_label} />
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
