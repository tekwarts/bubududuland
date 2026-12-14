import { StrictMode, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

const AdminApp = lazy(() => import("./admin/AdminApp"));
const path = window.location.pathname.replace(/\/+$/, "");
const isAdmin = path === "/admin";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    {isAdmin ? (
      <Suspense fallback={null}>
        <AdminApp />
      </Suspense>
    ) : (
      <App page={{ "/account": "account", "/privacy": "privacy", "/terms": "terms" }[path] || "shop"} />
    )}
  </StrictMode>
);
