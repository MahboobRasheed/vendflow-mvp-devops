import { Link } from "react-router-dom";
import { useAuth } from "../auth/context.js";
import Icon from "../components/Icon.jsx";
import { Card, Loading, PageHeader, StatusBadge } from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { formatMoney } from "../lib/format.js";
import { useLoad } from "../lib/hooks.js";
import { firstName, greeting } from "../lib/labels.js";

const num = (value) => Number(value) || 0;

const TENDER_ROWS = [
  ["UPLOADED", "Uploaded", "neutral"],
  ["ANALYZED", "Needs verification", "warn"],
  ["VERIFIED", "Verified", "ok"],
  ["QUOTED", "Quotation created", "info"],
];

const QUOTATION_ROWS = [
  ["DRAFT", "Draft", "neutral"],
  ["PENDING_APPROVAL", "Director review", "warn"],
  ["APPROVED", "Customer response", "info"],
  ["ACCEPTED", "Accepted", "ok"],
  ["ORDERED", "Converted to order", "ok"],
  ["REJECTED", "Rejected by director", "bad"],
  ["CUSTOMER_REJECTED", "Declined by customer", "bad"],
];

function Kpi({ icon, tone = "", label, value, to, money = false }) {
  return (
    <Link to={to} className="kpi">
      <span className={`kpi-icon ${tone}`}>
        <Icon name={icon} size={20} />
      </span>
      <span>
        <span className={money ? "kpi-value money" : "kpi-value"}>{value}</span>
        <span className="kpi-label">{label}</span>
      </span>
    </Link>
  );
}

function Pipeline({ title, counts, rows }) {
  const total = rows.reduce((sum, [key]) => sum + num(counts?.[key]), 0);
  return (
    <Card title={title} actions={<span className="card-meta">{total} total</span>}>
      {total === 0 ? (
        <p className="empty-note">Nothing here yet.</p>
      ) : (
        <div className="bars">
          {rows.map(([key, label, tone]) => {
            const count = num(counts?.[key]);
            return (
              <div className="bar-row" key={key}>
                <div className="bar-top">
                  <span>{label}</span>
                  <b>{count}</b>
                </div>
                <div className={`bar ${tone}`}>
                  <span style={{ width: `${Math.round((count / total) * 100)}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

// What is waiting on this person, by role. Only items with something to do are listed.
function queueFor(role, d) {
  const admin = role === "ADMIN";
  const items = [];
  if (admin || role === "SALES") {
    items.push(["Tenders to verify", num(d.tenders?.ANALYZED), "/tenders"]);
    items.push(["Draft quotations to finish", num(d.quotations?.DRAFT), "/quotations"]);
    items.push(["Customer responses to record", num(d.quotations?.APPROVED), "/quotations"]);
    items.push(["Accepted quotations ready to order", num(d.quotations?.ACCEPTED), "/quotations"]);
  }
  if (admin || role === "DIRECTOR") items.push(["Quotations awaiting your approval", num(d.pending_approvals), "/quotations"]);
  if (admin || role === "INVENTORY") {
    items.push(["Orders to deliver", num(d.orders?.OPEN), "/orders"]);
    items.push(["Purchase requirements to receive", num(d.open_purchase_requirements), "/stock"]);
  }
  if (admin || role === "ACCOUNTS") items.push(["Delivered orders to invoice", num(d.orders?.DELIVERED), "/orders"]);
  return items.filter(([, count]) => count > 0);
}

export default function Dashboard() {
  const { user } = useAuth();
  const { data, error, loading } = useLoad(() => api.get("/dashboard/"));
  const queue = data ? queueFor(user.role, data) : [];
  return (
    <>
      <PageHeader title="Dashboard" subtitle={`${greeting()}, ${firstName(user.full_name)}. Here's where the tender-to-cash pipeline stands.`} />
      <Loading loading={loading} error={error}>
        {data && (
          <>
            <div className="kpis">
              <Kpi icon="tenders" label="Tenders awaiting verification" value={data.tenders.ANALYZED} to="/tenders" />
              <Kpi icon="clock" tone="warn" label="Quotations awaiting approval" value={data.pending_approvals} to="/quotations" />
              <Kpi icon="orders" label="Open orders" value={data.orders.OPEN} to="/orders" />
              <Kpi icon="stock" tone="warn" label="Open purchase requirements" value={data.open_purchase_requirements} to="/stock" />
              <Kpi icon="invoices" tone="ok" label="Invoiced" value={formatMoney(data.invoiced_total)} to="/invoices" money />
              <Kpi icon="trend" tone="warn" label="Receivables (unpaid)" value={formatMoney(data.receivables_total)} to="/invoices" money />
            </div>

            <div className="cols-2">
              <Pipeline title="Quotation pipeline" counts={data.quotations} rows={QUOTATION_ROWS} />
              <Pipeline title="Tender pipeline" counts={data.tenders} rows={TENDER_ROWS} />
            </div>

            <div className="cols-2">
              <Card title="Your queue">
                {queue.length === 0 ? (
                  <p className="empty-note">You're all caught up. Nothing is waiting on you.</p>
                ) : (
                  <ul className="queue">
                    {queue.map(([label, count, to]) => (
                      <li key={label}>
                        <Link to={to}>
                          <span>{label}</span>
                          <span className="count">{count}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
              <Card title="Low stock (5 or fewer)" actions={data.low_stock.length > 0 && <StatusBadge status="OPEN" label={`${data.low_stock.length} to watch`} />}>
                {data.low_stock.length === 0 ? (
                  <p className="empty-note">Nothing is running low.</p>
                ) : (
                  <ul className="stock-list">
                    {data.low_stock.map((p) => (
                      <li key={p.sku}>
                        <span>
                          <span className="ls-name">{p.name}</span>
                          <span className="mono">{p.sku}</span>
                        </span>
                        <span className="low">{p.stock_qty} left</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>

            <Card title="Workflow">
              <ol className="flow">
                <li>Upload tender</li>
                <li>AI analysis</li>
                <li>Human verification</li>
                <li>Quotation</li>
                <li>Director approval</li>
                <li>Customer decision</li>
                <li>Sales order</li>
                <li>Inventory & purchasing</li>
                <li>Delivery</li>
                <li>Invoice</li>
                <li>FBR submission</li>
                <li>Payments</li>
              </ol>
            </Card>
          </>
        )}
      </Loading>
    </>
  );
}
