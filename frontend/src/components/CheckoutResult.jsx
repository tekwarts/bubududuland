import { useEffect, useState } from "react";
import { CheckCircle2, Info, X } from "lucide-react";
import { accountApi, fetchCheckoutSession } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { useLocale } from "../context/LocaleContext";
import GoogleSignInButton from "./GoogleSignInButton";

/** After checkout: guests can sign in to keep this order; members get a link to their history. */
function SaveOrderPrompt({ sessionId }) {
  const { user } = useAuth();
  const { t } = useLocale();
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [wasGuest] = useState(() => !user);

  useEffect(() => {
    if (!user || !wasGuest || saved) return;
    accountApi
      .claimOrder(sessionId)
      .then(() => setSaved(true))
      .catch((err) => setError(err.message));
  }, [user, wasGuest, saved, sessionId]);

  if (user) {
    return (
      <div className="save-order-prompt">
        {saved && <p className="save-order-ok">{t("checkout.orderSaved")}</p>}
        {error && <p className="google-signin-error">{error}</p>}
        <a href="/account" className="save-order-link">{t("checkout.viewHistory")}</a>
      </div>
    );
  }
  return (
    <div className="save-order-prompt">
      <strong>{t("checkout.saveOrderTitle")}</strong>
      <p className="account-muted">{t("checkout.saveOrderDesc")}</p>
      <GoogleSignInButton />
    </div>
  );
}

export default function CheckoutResult() {
  const { clearCart } = useCart();
  const { t, formatAmount } = useLocale();
  const [status, setStatus] = useState(null); // "success" | "cancelled" | null
  const [order, setOrder] = useState(null);
  const [error, setError] = useState("");
  const [sessionId, setSessionId] = useState(null);
  // Orders are charged in USD or in an exact local currency (EUR, JPY, …).
  const money = (amount) => formatAmount(amount, order?.currency || "usd");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const checkout = params.get("checkout");
    const sessionId = params.get("session_id");

    if (checkout === "cancelled") {
      setStatus("cancelled");
      return;
    }

    if (checkout === "success" && sessionId) {
      setStatus("success");
      setSessionId(sessionId);
      clearCart();
      fetchCheckoutSession(sessionId)
        .then((data) => setOrder(data))
        .catch((err) => setError(err.message));
    }
  }, [clearCart]);

  const dismiss = () => {
    setStatus(null);
    setOrder(null);
    window.history.replaceState({}, "", "/");
  };

  useEffect(() => {
    if (status !== "success") return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") dismiss();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [status]);

  if (!status) return null;

  if (status === "cancelled") {
    return (
      <div className="container" style={{ marginTop: 20 }}>
        <div
          style={{
            background: "#fff5f5",
            border: "1.5px solid #ffc9c9",
            borderRadius: 16,
            padding: "14px 18px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Info size={18} color="#e03131" />
            <span>{t("checkout.cancelled")}</span>
          </div>
          <button type="button" onClick={dismiss} aria-label="Dismiss message" style={{ border: "none", background: "transparent" }}>
            <X size={18} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="backdrop" onClick={dismiss} role="dialog" aria-modal="true" aria-label="Order Confirmation">
      <div className="modal-card" style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Close confirmation"
          className="modal-close-btn"
        >
          <X size={17} />
        </button>

        <div style={{ textAlign: "center", marginBottom: 20 }}>
          <CheckCircle2 size={46} color="#2b9348" style={{ margin: "0 auto 10px" }} />
          <h2 style={{ fontSize: "1.7rem" }}>{t("checkout.yay")}</h2>
          <p style={{ color: "var(--cocoa-light)", margin: "6px 0 0" }}>{t("checkout.packing")}</p>
        </div>

        {order && order.status !== "paid" && (
          <p className="admin-warning" style={{ justifyContent: "center" }}>{t("checkout.processing")}</p>
        )}
        {error && <p style={{ color: "#d62828", textAlign: "center" }}>{error}</p>}

        {order && (
          <div style={{ background: "var(--bg-soft)", borderRadius: 16, padding: 18, border: "1px solid var(--border)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem", color: "var(--cocoa-light)", marginBottom: 12 }}>
              <span>{t("checkout.session")}: <strong>{order.session_id}</strong></span>
              <span>{t("checkout.mode")}: <strong>{order.mode.toUpperCase()}</strong></span>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 12 }}>
              {order.items.map((item, idx) => (
                <div key={idx} style={{ display: "flex", justifyContent: "space-between", fontSize: "0.92rem" }}>
                  <span>
                    {item.quantity}× {item.name} ({item.variant_label})
                  </span>
                  <strong>{money(item.line_total_cents)}</strong>
                </div>
              ))}
            </div>

            {order.gift_note && (
              <div className="postcard-preview" style={{ marginBottom: 12 }}>
                <img src="/images/heart-stars.png" alt="" />
                <div>
                  <div className="postcard-label">{t("checkout.postcard")}</div>
                  <div className="postcard-text">&ldquo;{order.gift_note}&rdquo;</div>
                </div>
              </div>
            )}

            <div style={{ borderTop: "1px solid var(--border)", paddingTop: 10, display: "flex", flexDirection: "column", gap: 4, fontSize: "0.88rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>{t("cart.subtotal")}</span>
                <span>{money(order.subtotal_cents)}</span>
              </div>
              {order.discount_cents > 0 && (
                <div style={{ display: "flex", justifyContent: "space-between", color: "#2b9348", fontWeight: 700 }}>
                  <span>{t("checkout.savings")}</span>
                  <span>-{money(order.discount_cents)}</span>
                </div>
              )}
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>{t("cart.shipping")}</span>
                <span>{order.shipping_cents === 0 ? t("cart.free") : money(order.shipping_cents)}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 800, fontSize: "1.08rem", marginTop: 4 }}>
                <span>{t("checkout.totalPaid")}</span>
                <span>{money(order.total_cents)}</span>
              </div>
            </div>
          </div>
        )}

        {order && sessionId && <SaveOrderPrompt sessionId={sessionId} />}

        <button type="button" className="btn-primary" style={{ width: "100%", marginTop: 18 }} onClick={dismiss}>
          {t("checkout.continue")}
        </button>
      </div>
    </div>
  );
}
