import { useState } from "react";
import { Link } from "react-router-dom";
import { Card, EmptyRow, Loading, PageHeader, SearchInput, StatusBadge } from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { formatMoney } from "../lib/format.js";
import { useLoad } from "../lib/hooks.js";
import { filterRows } from "../lib/search.js";

export default function Quotations() {
  const { data, error, loading } = useLoad(() => api.get("/quotations/"));
  const [query, setQuery] = useState("");
  const rows = filterRows(data, query, ["number", "tender_title", "issuer", "status_label"]);
  return (
    <>
      <PageHeader title="Quotations" subtitle="Draft, approve and track every quotation from the first price to the customer's decision." />
      <Card flush>
        <div className="toolbar">
          <SearchInput value={query} onChange={setQuery} placeholder="Search quotations" />
          <span className="toolbar-count">{rows.length} shown</span>
        </div>
        <Loading loading={loading} error={error}>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Number</th>
                  <th>Tender</th>
                  <th>Customer</th>
                  <th className="num">Total</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {(data || []).length === 0 && <EmptyRow colSpan={5}>No quotations yet. Verify a tender and generate one.</EmptyRow>}
                {(data || []).length > 0 && rows.length === 0 && <EmptyRow colSpan={5}>No quotations match your search.</EmptyRow>}
                {rows.map((q) => (
                  <tr key={q.id}>
                    <td>
                      <Link className="cell-link" to={`/quotations/${q.id}`}>
                        {q.number}
                      </Link>
                    </td>
                    <td>{q.tender_title}</td>
                    <td>{q.issuer}</td>
                    <td className="num">{formatMoney(q.total)}</td>
                    <td>
                      <StatusBadge status={q.status} label={q.status_label} />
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
