import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/context.js";
import Icon from "../components/Icon.jsx";
import { Card, EmptyRow, ErrorBanner, Loading, Modal, PageHeader, SearchInput, StatusBadge } from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { formatDate } from "../lib/format.js";
import { useAction, useLoad } from "../lib/hooks.js";
import { can } from "../lib/permissions.js";
import { filterRows } from "../lib/search.js";

export default function Tenders() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data, error, loading } = useLoad(() => api.get("/tenders/"));
  const { error: formError, busy, run } = useAction();
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState("");
  const rows = filterRows(data, query, ["reference", "title", "issuer", "status_label"]);

  async function submit(event) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    for (const [key, value] of [...fd.entries()]) {
      if (value === "" || (value instanceof File && !value.name)) fd.delete(key); // skip empty optional fields
    }
    const created = await run(() => api.upload("/tenders/", fd));
    if (created) navigate(`/tenders/${created.id}`);
  }

  return (
    <>
      <PageHeader
        title="Tenders"
        subtitle="Upload a tender, let the system extract the items, then confirm them before quoting."
        actions={
          can(user, "sales") && (
            <button type="button" onClick={() => setCreating(true)}>
              <Icon name="plus" size={16} />
              Upload tender
            </button>
          )
        }
      />
      <Card flush>
        <div className="toolbar">
          <SearchInput value={query} onChange={setQuery} placeholder="Search tenders" />
          <span className="toolbar-count">{rows.length} shown</span>
        </div>
        <Loading loading={loading} error={error}>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Reference</th>
                  <th>Title</th>
                  <th>Issuer</th>
                  <th>Deadline</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {(data || []).length === 0 && <EmptyRow colSpan={5}>No tenders yet.</EmptyRow>}
                {(data || []).length > 0 && rows.length === 0 && <EmptyRow colSpan={5}>No tenders match your search.</EmptyRow>}
                {rows.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <Link className="cell-link" to={`/tenders/${t.id}`}>
                        {t.reference}
                      </Link>
                    </td>
                    <td>{t.title}</td>
                    <td>{t.issuer}</td>
                    <td>{formatDate(t.deadline)}</td>
                    <td>
                      <StatusBadge status={t.status} label={t.status_label} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Loading>
      </Card>

      {creating && (
        <Modal title="Upload a tender" onClose={() => setCreating(false)}>
          <form onSubmit={submit}>
            <div className="form-grid">
              <label>
                Tender reference
                <input name="reference" required maxLength={80} placeholder="e.g. ICT-2026-014" autoFocus />
              </label>
              <label>
                Title
                <input name="title" required maxLength={200} placeholder="e.g. Supply of IT equipment" />
              </label>
              <label className="span-2">
                Issuer (the customer)
                <input name="issuer" required maxLength={200} placeholder="e.g. Federal Institute of Technology" />
              </label>
              <label className="span-2">
                Tender text (paste it, or upload a .txt file below)
                <textarea name="raw_text" rows={6} placeholder={"10 x Dell Latitude 5440 Laptop\nNetwork switches - 4 units"} />
              </label>
              <label className="span-2">
                Document (.pdf stored, .txt is also analysed)
                <input name="document" type="file" accept=".pdf,.txt" />
              </label>
            </div>
            <ErrorBanner message={formError} />
            <div className="modal-foot">
              <button type="button" className="secondary" onClick={() => setCreating(false)}>
                Cancel
              </button>
              <button type="submit" disabled={busy}>
                {busy ? "Uploading..." : "Upload tender"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
