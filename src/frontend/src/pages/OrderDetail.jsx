import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../auth/context.js";
import { Card, ErrorBanner, Loading, PageHeader, Stepper, StatusBadge } from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { formatDateTime, formatMoney } from "../lib/format.js";
import { useAction, useLoad } from "../lib/hooks.js";
import { can } from "../lib/permissions.js";

const STEPS = ["Order placed", "Delivery", "Invoice"];
const CURRENT = { OPEN: 1, DELIVERED: 2, INVOICED: 2 };

export default function OrderDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data: order, error, loading, reload } = useLoad(() => api.get(`/orders/${id}/`), id);
  const { error: actionError, busy, run } = useAction();
  const [note, setNote] = useState("");

  async function receive(requirementId) {
    if (await run(() => api.post(`/purchase-requirements/${requirementId}/receive/`))) reload();
  }

  async function deliver() {
    if (await run(() => api.post(`/orders/${id}/deliver/`, { note }))) reload();
  }

  async function invoice() {
    const created = await run(() => api.post(`/orders/${id}/invoice/`));
    if (created) navigate(`/invoices/${created.id}`);
  }

  return (
    <Loading loading={loading} error={error}>
      {order && (
        <>
          <PageHeader
            back={{ to: "/orders", label: "Orders" }}
            title={`Order ${order.number}`}
            subtitle={`For ${order.issuer} (quotation ${order.quotation_number})`}
            actions={<StatusBadge status={order.status} label={order.status_label} />}
          />
          <Card>
            <Stepper steps={STEPS} current={CURRENT[order.status] ?? 0} complete={order.status === "INVOICED"} />
          </Card>
          <Card flush title="Items">
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Item</th>
                    <th className="num">Qty</th>
                    <th className="num">Unit price</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((i) => (
                    <tr key={i.id}>
                      <td>{i.description}</td>
                      <td className="num">{i.quantity}</td>
                      <td className="num">{formatMoney(i.unit_price)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={2}>
                      <strong>Total</strong>
                    </td>
                    <td className="num">
                      <strong>{formatMoney(order.total)}</strong>
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </Card>

          {order.purchase_requirements.length > 0 && (
            <Card flush title="Purchasing: stock is short for this order">
              <div className="table-wrap">
                <table>
                  <tbody>
                    {order.purchase_requirements.map((r) => (
                      <tr key={r.id}>
                        <td>
                          {r.product_name}: buy {r.quantity_short}
                        </td>
                        <td>
                          <StatusBadge status={r.status} />
                        </td>
                        <td className="num">
                          {r.status === "OPEN" && can(user, "inventory") && (
                            <button className="secondary" onClick={() => receive(r.id)} disabled={busy}>
                              Mark stock received
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          <Card title="Delivery and invoice">
            <ErrorBanner message={actionError} />
            {order.status === "OPEN" && can(user, "inventory") && (
              <div className="form-stack">
                <label>
                  Delivery note
                  <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
                </label>
                <div className="actions-row" style={{ marginTop: 0 }}>
                  <button onClick={deliver} disabled={busy}>
                    Deliver (deducts stock)
                  </button>
                </div>
              </div>
            )}
            {order.status === "OPEN" && !can(user, "inventory") && <p className="notice">Waiting for delivery by Inventory.</p>}
            {order.delivery && (
              <p>
                Delivered {formatDateTime(order.delivery.delivered_at)}. {order.delivery.note}
              </p>
            )}
            {order.status === "DELIVERED" && can(user, "accounts") && (
              <div className="actions-row">
                <button onClick={invoice} disabled={busy}>
                  Create invoice (with sales tax)
                </button>
              </div>
            )}
            {order.invoice_id && (
              <p className="actions-row">
                <Link to={`/invoices/${order.invoice_id}`}>Open the invoice</Link>
              </p>
            )}
          </Card>
        </>
      )}
    </Loading>
  );
}
