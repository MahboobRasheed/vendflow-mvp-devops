import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../auth/context.js";
import { Card, ErrorBanner, Loading, PageHeader, Stepper, StatusBadge } from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { formatDateTime, formatMoney } from "../lib/format.js";
import { useAction, useLoad } from "../lib/hooks.js";
import { can } from "../lib/permissions.js";

const STEPS = ["Draft", "Director approval", "Sent to customer", "Customer decision", "Order created"];
const CURRENT = { DRAFT: 0, PENDING_APPROVAL: 1, APPROVED: 2, REJECTED: 1, ACCEPTED: 3, CUSTOMER_REJECTED: 3, ORDERED: 4 };

export default function QuotationDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data: q, error, loading, reload } = useLoad(() => api.get(`/quotations/${id}/`), id);
  const { error: actionError, busy, run } = useAction();
  const [prices, setPrices] = useState({});
  const [note, setNote] = useState("");

  const sales = can(user, "sales");
  const director = can(user, "approve");
  const priceOf = (item) => prices[item.id] ?? item.unit_price;

  async function act(path, body) {
    if (await run(() => api.post(`/quotations/${id}/${path}/`, body))) {
      setNote("");
      reload();
    }
  }

  async function savePrices() {
    const items = q.items.map((i) => ({ description: i.description, quantity: i.quantity, unit_price: priceOf(i) || "0", product: i.product }));
    if (await run(() => api.put(`/quotations/${id}/items/`, { items }))) {
      setPrices({});
      reload();
    }
  }

  async function makeOrder() {
    const order = await run(() => api.post(`/quotations/${id}/create-order/`));
    if (order) navigate(`/orders/${order.id}`);
  }

  return (
    <Loading loading={loading} error={error}>
      {q && (
        <>
          <PageHeader
            back={{ to: "/quotations", label: "Quotations" }}
            title={`Quotation ${q.number}`}
            subtitle={`${q.tender_title} for ${q.issuer}`}
            actions={<StatusBadge status={q.status} label={q.status_label} />}
          />
          <Card>
            <Stepper steps={STEPS} current={CURRENT[q.status] ?? 0} complete={q.status === "ORDERED"} failed={q.status === "REJECTED" || q.status === "CUSTOMER_REJECTED"} />
          </Card>
          <Card flush title="Items">
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Item</th>
                    <th className="num">Qty</th>
                    <th className="num">Unit price</th>
                    <th className="num">Line total</th>
                  </tr>
                </thead>
                <tbody>
                  {q.items.map((item) => (
                    <tr key={item.id}>
                      <td>{item.description}</td>
                      <td className="num">{item.quantity}</td>
                      <td className="num">
                        {q.status === "DRAFT" && sales ? (
                          <input type="number" min="0" step="0.01" value={priceOf(item)} onChange={(e) => setPrices({ ...prices, [item.id]: e.target.value })} />
                        ) : (
                          formatMoney(item.unit_price)
                        )}
                      </td>
                      <td className="num">{formatMoney(item.line_total)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={3}>
                      <strong>Total</strong>
                    </td>
                    <td className="num">
                      <strong>{formatMoney(q.total)}</strong>
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </Card>

          <Card title="Decision and next step">
            {q.decision_note && (
              <p>
                <strong>Director's note:</strong> {q.decision_note} <small>({formatDateTime(q.decided_at)})</small>
              </p>
            )}
            {q.customer_note && (
              <p>
                <strong>Customer's note:</strong> {q.customer_note}
              </p>
            )}
            <ErrorBanner message={actionError} />

            {q.status === "DRAFT" && sales && (
              <div className="actions-row">
                <button className="secondary" onClick={savePrices} disabled={busy}>
                  Save prices
                </button>
                <button onClick={() => act("submit")} disabled={busy}>
                  Send to director for approval
                </button>
              </div>
            )}
            {q.status === "PENDING_APPROVAL" && director && (
              <div className="form-stack">
                <label>
                  Note (required when rejecting)
                  <input value={note} onChange={(e) => setNote(e.target.value)} />
                </label>
                <div className="actions-row" style={{ marginTop: 0 }}>
                  <button onClick={() => act("approve", { note })} disabled={busy}>
                    Approve
                  </button>
                  <button className="danger" onClick={() => act("reject", { note })} disabled={busy}>
                    Reject
                  </button>
                </div>
              </div>
            )}
            {q.status === "PENDING_APPROVAL" && !director && <p className="notice">Waiting for the director's decision.</p>}
            {q.status === "APPROVED" && sales && (
              <div className="form-stack">
                <p className="muted">Approved and sent to the customer. Record their answer:</p>
                <label>
                  Customer note
                  <input value={note} onChange={(e) => setNote(e.target.value)} />
                </label>
                <div className="actions-row" style={{ marginTop: 0 }}>
                  <button onClick={() => act("customer-decision", { decision: "ACCEPTED", note })} disabled={busy}>
                    Customer accepted
                  </button>
                  <button className="danger" onClick={() => act("customer-decision", { decision: "REJECTED", note })} disabled={busy}>
                    Customer rejected
                  </button>
                </div>
              </div>
            )}
            {q.status === "ACCEPTED" && sales && (
              <div className="actions-row">
                <button onClick={makeOrder} disabled={busy}>
                  Create sales order
                </button>
              </div>
            )}
            {q.order_id && (
              <p className="actions-row">
                <Link to={`/orders/${q.order_id}`}>Open the sales order</Link>
              </p>
            )}
          </Card>
        </>
      )}
    </Loading>
  );
}
