import { useState } from "react";
import { useParams } from "react-router-dom";
import { useAuth } from "../auth/context.js";
import { Card, EmptyRow, ErrorBanner, Loading, PageHeader, Stepper, StatusBadge } from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { formatDateTime, formatMoney } from "../lib/format.js";
import { useAction, useLoad } from "../lib/hooks.js";
import { humanize } from "../lib/labels.js";
import { can } from "../lib/permissions.js";

const STEPS = ["Invoice issued", "Submitted to FBR", "Payment received"];

function progress(inv) {
  if (inv.fbr_status !== "SUBMITTED") return { current: 1, complete: false };
  if (inv.status !== "PAID") return { current: 2, complete: false };
  return { current: 2, complete: true };
}

export default function InvoiceDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const { data: inv, error, loading, reload } = useLoad(() => api.get(`/invoices/${id}/`), id);
  const { error: actionError, busy, run } = useAction();
  const [amount, setAmount] = useState("");
  const accounts = can(user, "accounts");

  async function submitFbr() {
    if (await run(() => api.post(`/invoices/${id}/submit-fbr/`))) reload();
  }

  async function pay(event) {
    event.preventDefault();
    if (await run(() => api.post(`/invoices/${id}/payments/`, { amount }))) {
      setAmount("");
      reload();
    }
  }

  return (
    <Loading loading={loading} error={error}>
      {inv && (
        <>
          <PageHeader
            back={{ to: "/invoices", label: "Invoices" }}
            title={`Invoice ${inv.number}`}
            subtitle={`${inv.issuer} (order ${inv.order_number})`}
            actions={<StatusBadge status={inv.status} label={inv.status_label} />}
          />
          <Card>
            <Stepper steps={STEPS} {...progress(inv)} />
          </Card>
          <div className="cols-2">
            <Card flush title="Amounts">
              <table className="summary-table">
                <tbody>
                  <tr>
                    <td>Subtotal</td>
                    <td>{formatMoney(inv.subtotal)}</td>
                  </tr>
                  <tr>
                    <td>Sales tax ({(Number(inv.tax_rate) * 100).toFixed(0)}%)</td>
                    <td>{formatMoney(inv.tax_amount)}</td>
                  </tr>
                  <tr className="total">
                    <td>
                      <strong>Total</strong>
                    </td>
                    <td>
                      <strong>{formatMoney(inv.total)}</strong>
                    </td>
                  </tr>
                  <tr>
                    <td>Paid</td>
                    <td>{formatMoney(inv.paid_amount)}</td>
                  </tr>
                  <tr>
                    <td>Outstanding</td>
                    <td>{formatMoney(inv.outstanding)}</td>
                  </tr>
                </tbody>
              </table>
            </Card>
            <Card title="FBR digital invoicing" actions={<StatusBadge status={inv.fbr_status} label={inv.fbr_status_label} />}>
              {inv.fbr_reference ? (
                <p>
                  FBR reference: <code>{inv.fbr_reference}</code> <small>(simulated in the MVP, {formatDateTime(inv.fbr_submitted_at)})</small>
                </p>
              ) : (
                <>
                  <p className="muted">This invoice has not been submitted to FBR yet.</p>
                  {accounts && (
                    <div className="actions-row">
                      <button onClick={submitFbr} disabled={busy}>
                        Submit to FBR
                      </button>
                    </div>
                  )}
                </>
              )}
            </Card>
          </div>
          <Card flush title="Payments">
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Method</th>
                    <th className="num">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {inv.payments.length === 0 && <EmptyRow colSpan={3}>No payments recorded.</EmptyRow>}
                  {inv.payments.map((p) => (
                    <tr key={p.id}>
                      <td>{formatDateTime(p.paid_at)}</td>
                      <td>{humanize(p.method)}</td>
                      <td className="num">{formatMoney(p.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="card-body">
              <ErrorBanner message={actionError} />
              {accounts && inv.status !== "PAID" && (
                <form onSubmit={pay} className="actions-row" style={{ marginTop: 0 }}>
                  <input style={{ maxWidth: 240, marginTop: 0 }} type="number" min="0.01" step="0.01" placeholder="Amount received" aria-label="Amount received" value={amount} onChange={(e) => setAmount(e.target.value)} required />
                  <button type="submit" disabled={busy}>
                    Record payment
                  </button>
                </form>
              )}
            </div>
          </Card>
        </>
      )}
    </Loading>
  );
}
