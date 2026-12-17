import { useState } from "react";
import { useAuth } from "../auth/context.js";
import Icon from "../components/Icon.jsx";
import { Card, EmptyRow, ErrorBanner, Loading, Modal, PageHeader, SearchInput, StatusBadge } from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { formatMoney } from "../lib/format.js";
import { useAction, useLoad } from "../lib/hooks.js";
import { can } from "../lib/permissions.js";
import { filterRows } from "../lib/search.js";

const EMPTY = { sku: "", name: "", unit_price: "", stock_qty: "0" };

export default function Stock() {
  const { user } = useAuth();
  const products = useLoad(() => api.get("/products/"));
  const requirements = useLoad(() => api.get("/purchase-requirements/"));
  const { error, busy, run } = useAction();
  const [form, setForm] = useState(EMPTY);
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState("");
  const inventory = can(user, "inventory");
  const rows = filterRows(products.data, query, ["sku", "name"]);

  async function addProduct(event) {
    event.preventDefault();
    const created = await run(() => api.post("/products/", { ...form, unit_price: form.unit_price || "0", stock_qty: Number(form.stock_qty || 0) }));
    if (created) {
      setForm(EMPTY);
      setAdding(false);
      products.reload();
    }
  }

  async function receive(id) {
    if (await run(() => api.post(`/purchase-requirements/${id}/receive/`))) {
      requirements.reload();
      products.reload();
    }
  }

  return (
    <>
      <PageHeader
        title="Stock & purchasing"
        subtitle="Keep the catalogue and stock levels current, and receive goods for orders that need purchasing."
        actions={
          inventory && (
            <button type="button" onClick={() => setAdding(true)}>
              <Icon name="plus" size={16} />
              Add product
            </button>
          )
        }
      />
      {!adding && <ErrorBanner message={error} />}
      <Card flush title="Purchase requirements (created automatically when an order needs more stock than we have)">
        <Loading loading={requirements.loading} error={requirements.error}>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Product</th>
                  <th className="num">Short by</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {(requirements.data || []).length === 0 && <EmptyRow colSpan={5}>Nothing to purchase.</EmptyRow>}
                {(requirements.data || []).map((r) => (
                  <tr key={r.id}>
                    <td className="cell-link">{r.order_number}</td>
                    <td>{r.product_name}</td>
                    <td className="num">{r.quantity_short}</td>
                    <td>
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="num">
                      {r.status === "OPEN" && inventory && (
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
        </Loading>
      </Card>

      <Card flush title="Product catalogue and stock">
        <div className="toolbar">
          <SearchInput value={query} onChange={setQuery} placeholder="Search products" />
          <span className="toolbar-count">{rows.length} shown</span>
        </div>
        <Loading loading={products.loading} error={products.error}>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Name</th>
                  <th className="num">Unit price</th>
                  <th className="num">In stock</th>
                </tr>
              </thead>
              <tbody>
                {(products.data || []).length > 0 && rows.length === 0 && <EmptyRow colSpan={4}>No products match your search.</EmptyRow>}
                {rows.map((p) => (
                  <tr key={p.id}>
                    <td className="mono">{p.sku}</td>
                    <td>{p.name}</td>
                    <td className="num">{formatMoney(p.unit_price)}</td>
                    <td className={p.stock_qty <= 5 ? "num low" : "num"}>{p.stock_qty}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Loading>
      </Card>

      {adding && (
        <Modal title="Add a product" onClose={() => setAdding(false)}>
          <form onSubmit={addProduct}>
            <div className="form-grid">
              <label>
                SKU
                <input placeholder="e.g. SW-CISCO-24" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} required autoFocus />
              </label>
              <label>
                Name
                <input placeholder="e.g. Cisco 24-port Network Switch" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
              </label>
              <label>
                Unit price (PKR)
                <input type="number" min="0" step="0.01" placeholder="0.00" value={form.unit_price} onChange={(e) => setForm({ ...form, unit_price: e.target.value })} />
              </label>
              <label>
                Opening stock
                <input type="number" min="0" placeholder="0" value={form.stock_qty} onChange={(e) => setForm({ ...form, stock_qty: e.target.value })} />
              </label>
            </div>
            <ErrorBanner message={error} />
            <div className="modal-foot">
              <button type="button" className="secondary" onClick={() => setAdding(false)}>
                Cancel
              </button>
              <button type="submit" disabled={busy}>
                Add product
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
