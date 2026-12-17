import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../auth/context.js";
import { Card, ErrorBanner, Loading, PageHeader, Stepper, StatusBadge } from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { formatDate } from "../lib/format.js";
import { useAction, useLoad } from "../lib/hooks.js";
import { can } from "../lib/permissions.js";

const STEPS = ["Uploaded", "AI analysis", "Human verification", "Quotation"];
const CURRENT = { UPLOADED: 1, ANALYZED: 2, VERIFIED: 3, QUOTED: 3 };

export default function TenderDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data: tender, error, loading, reload } = useLoad(() => api.get(`/tenders/${id}/`), id);
  const { error: actionError, busy, run } = useAction();
  const [draft, setDraft] = useState(null); // the person's edits while verifying; null = show what the system extracted

  const rows = draft ?? tender?.items ?? [];
  const sales = can(user, "sales");

  function change(index, field, value) {
    setDraft(rows.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
  }

  async function analyze() {
    if (await run(() => api.post(`/tenders/${id}/analyze/`))) {
      setDraft(null);
      reload();
    }
  }

  async function verify() {
    const items = rows.map((r) => ({ description: r.description, quantity: Number(r.quantity), unit: r.unit || "pcs", product: r.product || null }));
    if (await run(() => api.post(`/tenders/${id}/verify/`, { items }))) {
      setDraft(null);
      reload();
    }
  }

  async function generate() {
    const quotation = await run(() => api.post(`/tenders/${id}/generate-quotation/`));
    if (quotation) navigate(`/quotations/${quotation.id}`);
  }

  return (
    <Loading loading={loading} error={error}>
      {tender && (
        <>
          <PageHeader
            back={{ to: "/tenders", label: "Tenders" }}
            title={`${tender.reference}: ${tender.title}`}
            actions={<StatusBadge status={tender.status} label={tender.status_label} />}
          />
          <Card>
            <Stepper steps={STEPS} current={CURRENT[tender.status] ?? 0} complete={tender.status === "QUOTED"} />
          </Card>
          <Card title="Tender details">
            <dl className="meta">
              <div>
                <dt>Issuer</dt>
                <dd>{tender.issuer}</dd>
              </div>
              <div>
                <dt>Deadline</dt>
                <dd>{formatDate(tender.deadline)}</dd>
              </div>
            </dl>
            {tender.has_document && <p className="notice">A document is stored with this tender.</p>}
            {tender.eligibility_notes && (
              <>
                <h3>Eligibility conditions found</h3>
                <pre>{tender.eligibility_notes}</pre>
              </>
            )}
            <details>
              <summary>Tender text</summary>
              <pre>{tender.raw_text || "(no text)"}</pre>
            </details>
            <ErrorBanner message={actionError} />
            {sales && (tender.status === "UPLOADED" || tender.status === "ANALYZED") && (
              <div className="actions-row">
                <button className={tender.status === "ANALYZED" ? "secondary" : undefined} onClick={analyze} disabled={busy}>
                  {tender.status === "UPLOADED" ? "2. Run AI analysis" : "Re-run analysis"}
                </button>
              </div>
            )}
          </Card>

          {tender.items.length > 0 && (
            <Card flush title={tender.status === "ANALYZED" ? "3. Verify the extracted items (a person must confirm)" : "Items"}>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Description</th>
                      <th className="num">Qty</th>
                      <th>Unit</th>
                      <th>Catalogue match</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row, i) => (
                      <tr key={row.id ?? i}>
                        <td>
                          {tender.status === "ANALYZED" && sales ? (
                            <input value={row.description} onChange={(e) => change(i, "description", e.target.value)} />
                          ) : (
                            row.description
                          )}
                        </td>
                        <td className="num">
                          {tender.status === "ANALYZED" && sales ? (
                            <input type="number" min="1" value={row.quantity} onChange={(e) => change(i, "quantity", e.target.value)} />
                          ) : (
                            row.quantity
                          )}
                        </td>
                        <td>{row.unit}</td>
                        <td>{row.product_name || <span className="muted">no match</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {sales && tender.status === "ANALYZED" && (
                <div className="card-body">
                  <button onClick={verify} disabled={busy}>
                    Confirm: the items are correct
                  </button>
                </div>
              )}
            </Card>
          )}

          {sales && (tender.status === "VERIFIED" || tender.status === "QUOTED") && (
            <Card title="4. Quotation">
              <div className="actions-row" style={{ marginTop: 0 }}>
                <button onClick={generate} disabled={busy}>
                  Generate quotation
                </button>
                <Link to="/quotations">See all quotations</Link>
              </div>
            </Card>
          )}
        </>
      )}
    </Loading>
  );
}
