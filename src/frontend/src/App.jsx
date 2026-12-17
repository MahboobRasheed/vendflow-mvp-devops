import { Navigate, Route, Routes } from "react-router-dom";
import AuthProvider from "./auth/AuthProvider.jsx";
import { useAuth } from "./auth/context.js";
import Layout from "./components/Layout.jsx";
import VersionFooter from "./components/VersionFooter.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import InvoiceDetail from "./pages/InvoiceDetail.jsx";
import Invoices from "./pages/Invoices.jsx";
import Login from "./pages/Login.jsx";
import OrderDetail from "./pages/OrderDetail.jsx";
import Orders from "./pages/Orders.jsx";
import QuotationDetail from "./pages/QuotationDetail.jsx";
import Quotations from "./pages/Quotations.jsx";
import Stock from "./pages/Stock.jsx";
import TenderDetail from "./pages/TenderDetail.jsx";
import Tenders from "./pages/Tenders.jsx";

function RequireAuth({ children }) {
  const { user, loading } = useAuth();
  if (loading)
    return (
      <div className="page-loading" role="status">
        <span className="spinner" aria-hidden="true" />
      </div>
    );
  return user ? children : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route
          element={
            <RequireAuth>
              <Layout />
            </RequireAuth>
          }
        >
          <Route index element={<Dashboard />} />
          <Route path="tenders" element={<Tenders />} />
          <Route path="tenders/:id" element={<TenderDetail />} />
          <Route path="quotations" element={<Quotations />} />
          <Route path="quotations/:id" element={<QuotationDetail />} />
          <Route path="orders" element={<Orders />} />
          <Route path="orders/:id" element={<OrderDetail />} />
          <Route path="stock" element={<Stock />} />
          <Route path="invoices" element={<Invoices />} />
          <Route path="invoices/:id" element={<InvoiceDetail />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <VersionFooter />
    </AuthProvider>
  );
}
