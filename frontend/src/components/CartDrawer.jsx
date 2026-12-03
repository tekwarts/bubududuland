import { useEffect, useState } from "react";
import { Lock, Minus, Plus, ShoppingBag, Sparkles, Stamp, Tag, Trash2, X } from "lucide-react";
import { createCheckoutSession, validatePromoCode } from "../api/client";
import { useCart } from "../context/CartContext";
import { PARK_ZONES } from "../data/parkZones";
import { formatUsd } from "../utils/format";
import ProductMockup from "./ProductMockup";

export default function CartDrawer({ checkoutMode }) {
  const {
    items,
    isOpen,
    setIsOpen,
    giftNote,
    setGiftNote,
    promoCode,
    setPromoCode,
    promoDiscountPct,
    setPromoDiscountPct,
    clearPromo,
    distinctLands,
    passportComplete,
    updateQuantity,
    removeItem,
    totals,
  } = useCart();

  const [promoInput, setPromoInput] = useState(promoCode);
  const [promoStatus, setPromoStatus] = useState("");
  const [promoError, setPromoError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");

  useEffect(() => {
    setPromoInput(promoCode);
    if (promoCode && promoDiscountPct > 0) {
      setPromoStatus(`${promoCode} applied (${promoDiscountPct}% off)`);
      setPromoError("");
    } else {
      setPromoStatus("");
    }
  }, [promoCode, promoDiscountPct]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, setIsOpen]);

  if (!isOpen) return null;

  const applyCode = async (rawCode) => {
    const trimmed = rawCode.trim().toUpperCase();
    setPromoError("");
    setPromoStatus("");
    if (!trimmed) return;
    try {
      const res = await validatePromoCode(trimmed, totals.subtotalCents, distinctLands.size);
      setPromoCode(res.code);
      setPromoDiscountPct(res.percent_off);
      setPromoInput(res.code);
      setPromoStatus(`${res.code} applied (${res.percent_off}% off)`);
    } catch (err) {
      setPromoCode("");
      setPromoDiscountPct(0);
      setPromoError(err.message);
    }
  };

  const handleApplyPromo = async (e) => {
    e.preventDefault();
    await applyCode(promoInput);
  };

  const handleCheckout = async () => {
    setCheckoutError("");
    setSubmitting(true);
    try {
      const payload = {
        items: items.map((entry) => ({
          product_id: entry.product.id,
          variant_id: entry.variant.id,
          quantity: entry.quantity,
        })),
        gift_note: giftNote.trim(),
        promo_code: promoCode,
      };
      const session = await createCheckoutSession(payload);
      window.location.href = session.checkout_url;
    } catch (err) {
      setCheckoutError(err.message || "Unable to start checkout.");
      setSubmitting(false);
    }
  };

  const quickCodes = [
    { code: "BUBUDUDU10", label: "BUBUDUDU10 (10%)" },
    { code: "COUPLE15", label: "COUPLE15 (15%)" },
    ...(passportComplete ? [{ code: "GRANDTOUR20", label: "GRANDTOUR20 (20%)" }] : []),
  ];

  return (
    <div className="drawer-backdrop" onClick={() => setIsOpen(false)}>
      <aside
        className="drawer-panel"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Shopping Bag"
      >
        <div className="drawer-header">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <ShoppingBag size={20} />
            <h3 style={{ fontSize: "1.25rem" }}>Your Bag ({totals.itemCount})</h3>
          </div>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            aria-label="Close bag"
            style={{ border: "none", background: "transparent", padding: 4, display: "flex" }}
          >
            <X size={20} />
          </button>
        </div>

        <div className="drawer-body">
          {/* Free shipping progress bar */}
          <div className="drawer-status-card">
            <div style={{ fontSize: "0.84rem", fontWeight: 700, marginBottom: 6 }}>
              {totals.remainingForFreeShipping === 0
                ? "Unlocked Free Bubu & Dudu Express Shipping!"
                : `Add ${formatUsd(totals.remainingForFreeShipping)} more for Free Express Shipping`}
            </div>
            <div style={{ height: 7, background: "#f0dfd2", borderRadius: 999, overflow: "hidden" }}>
              <div
                style={{
                  height: "100%",
                  width: `${totals.freeShippingProgress}%`,
                  background: "linear-gradient(90deg, #ff758f, #57cc99)",
                  transition: "width 0.25s ease",
                }}
              />
            </div>

            <div className="drawer-passport-mini">
              <Stamp size={14} />
              <span>
                Passport: <strong>{distinctLands.size}/{PARK_ZONES.length}</strong> Lands stamped
                {passportComplete ? " — 20% reward unlocked!" : " (5/5 unlocks 20% off)"}
              </span>
            </div>
          </div>

          {items.length === 0 ? (
            <div style={{ textAlign: "center", padding: "40px 16px", color: "var(--cocoa-light)" }}>
              <img
                src="/images/scooter-boardwalk.png"
                alt="Empty bag"
                style={{ width: 130, margin: "0 auto 14px", borderRadius: 16 }}
              />
              <p style={{ fontWeight: 700, margin: "0 0 6px", color: "var(--cocoa)" }}>Your souvenir bag is empty</p>
              <p style={{ fontSize: "0.9rem", margin: 0 }}>
                Pick a plush pillow, mug, or scooter backpack to start stamping your Passport!
              </p>
            </div>
          ) : (
            <>
              {items.map((entry) => (
                <div
                  key={`${entry.product.id}-${entry.variant.id}`}
                  className="drawer-item-card"
                >
                  <div className="drawer-item-thumb">
                    <ProductMockup
                      type={entry.product.mockup_type}
                      colorHex={entry.variant.color_hex}
                      size={58}
                    />
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                      <strong style={{ fontSize: "0.95rem" }}>{entry.product.name}</strong>
                      <button
                        type="button"
                        onClick={() => removeItem(entry.product.id, entry.variant.id)}
                        aria-label={`Remove ${entry.product.name}`}
                        style={{ border: "none", background: "transparent", color: "#a68c7d", padding: 2 }}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                    <div style={{ fontSize: "0.8rem", color: "var(--cocoa-light)", marginBottom: 8 }}>
                      {entry.variant.label} • {entry.product.land}
                    </div>

                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <div className="qty-stepper-sm">
                        <button
                          type="button"
                          onClick={() => updateQuantity(entry.product.id, entry.variant.id, entry.quantity - 1)}
                          aria-label="Decrease quantity"
                        >
                          <Minus size={13} />
                        </button>
                        <span style={{ fontWeight: 800, fontSize: "0.85rem" }}>{entry.quantity}</span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(entry.product.id, entry.variant.id, entry.quantity + 1)}
                          aria-label="Increase quantity"
                        >
                          <Plus size={13} />
                        </button>
                      </div>
                      <strong style={{ fontSize: "0.95rem" }}>
                        {formatUsd(entry.product.price_cents * entry.quantity)}
                      </strong>
                    </div>
                  </div>
                </div>
              ))}

              {/* Gift Note + Live Postcard Preview */}
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                  <label
                    htmlFor="gift-note"
                    style={{ fontSize: "0.84rem", fontWeight: 800 }}
                  >
                    Free Keepsake Postcard Note (optional)
                  </label>
                  <span style={{ fontSize: "0.75rem", color: "var(--cocoa-light)" }}>
                    {giftNote.length}/250
                  </span>
                </div>
                <textarea
                  id="gift-note"
                  rows={2}
                  maxLength={250}
                  value={giftNote}
                  onChange={(e) => setGiftNote(e.target.value)}
                  placeholder="Write a sweet message for Bubu or Dudu..."
                  className="gift-note-input"
                />
                {giftNote.trim() && (
                  <div className="postcard-preview">
                    <img src="/images/heart-stars.png" alt="" />
                    <div>
                      <div className="postcard-label">Live Postcard Preview</div>
                      <div className="postcard-text">&ldquo;{giftNote.trim()}&rdquo;</div>
                    </div>
                  </div>
                )}
              </div>

              {/* Promo Code */}
              <form onSubmit={handleApplyPromo}>
                <div style={{ display: "flex", gap: 8 }}>
                  <div className="promo-input-wrap">
                    <Tag size={15} color="#7a5c4b" />
                    <input
                      type="text"
                      value={promoInput}
                      onChange={(e) => setPromoInput(e.target.value)}
                      placeholder="Promo code (COUPLE15)"
                      aria-label="Promo code"
                    />
                  </div>
                  <button type="submit" className="pill-btn active">
                    Apply
                  </button>
                </div>

                <div className="quick-promo-row">
                  {quickCodes.map((q) => (
                    <button
                      key={q.code}
                      type="button"
                      className={`quick-promo-chip ${promoCode === q.code ? "active" : ""}`}
                      onClick={() => applyCode(q.code)}
                    >
                      {q.code === "GRANDTOUR20" && <Sparkles size={11} />}
                      <span>{q.label}</span>
                    </button>
                  ))}
                  {promoCode && (
                    <button
                      type="button"
                      className="quick-promo-chip remove"
                      onClick={() => {
                        clearPromo();
                        setPromoInput("");
                        setPromoStatus("");
                        setPromoError("");
                      }}
                    >
                      Remove
                    </button>
                  )}
                </div>

                {promoStatus && (
                  <div style={{ color: "#2b9348", fontSize: "0.8rem", fontWeight: 700, marginTop: 6 }}>
                    {promoStatus}
                  </div>
                )}
                {promoError && (
                  <div style={{ color: "#d62828", fontSize: "0.8rem", fontWeight: 700, marginTop: 6 }}>
                    {promoError}
                  </div>
                )}
              </form>
            </>
          )}
        </div>

        {items.length > 0 && (
          <div className="drawer-footer">
            <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: "0.9rem", marginBottom: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>Subtotal</span>
                <span>{formatUsd(totals.subtotalCents)}</span>
              </div>
              {totals.discountCents > 0 && (
                <div style={{ display: "flex", justifyContent: "space-between", color: "#2b9348", fontWeight: 700 }}>
                  <span>Discount ({promoCode} • {promoDiscountPct}%)</span>
                  <span>-{formatUsd(totals.discountCents)}</span>
                </div>
              )}
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>Shipping</span>
                <span>{totals.shippingCents === 0 ? "FREE" : formatUsd(totals.shippingCents)}</span>
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  fontWeight: 800,
                  fontSize: "1.08rem",
                  borderTop: "1px solid var(--border)",
                  paddingTop: 8,
                  marginTop: 4,
                }}
              >
                <span>Total</span>
                <span>{formatUsd(totals.totalCents)}</span>
              </div>
            </div>

            {checkoutError && (
              <div style={{ color: "#d62828", fontSize: "0.84rem", fontWeight: 700, marginBottom: 10 }}>
                {checkoutError}
              </div>
            )}

            <button
              type="button"
              className="btn-primary"
              style={{ width: "100%" }}
              disabled={submitting}
              onClick={handleCheckout}
            >
              <Lock size={17} />
              <span>
                {submitting
                  ? "Creating Checkout Session..."
                  : checkoutMode === "stripe"
                  ? "Checkout with Stripe"
                  : "Checkout (Stripe Demo Mode)"}
              </span>
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
