import { useEffect, useRef, useState } from "react";
import { Lock, Minus, Plus, ShoppingBag, Sparkles, Stamp, Tag, Trash2, X } from "lucide-react";
import { createCheckoutSession, validatePromoCode } from "../api/client";
import { maxQuantity, useCart } from "../context/CartContext";
import { useLocale } from "../context/LocaleContext";
import { PARK_ZONES } from "../data/parkZones";
import { useSiteSettings } from "../context/useSiteSettings";
import ProductVisual from "./ProductVisual";
import ShippingAddressForm, { EMPTY_ADDRESS } from "./ShippingAddressForm";

// Kept for this browser tab only, so coming back from the payment page doesn't lose it.
const ADDRESS_KEY = "bubududuland_ship_to";

function readAddress() {
  try {
    return { ...EMPTY_ADDRESS, ...JSON.parse(sessionStorage.getItem(ADDRESS_KEY) || "{}") };
  } catch {
    return EMPTY_ADDRESS;
  }
}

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
    chargeCurrency,
    unitAmount,
    formatCharge,
  } = useCart();
  const { t, formatPrice, formatUsd, isUsd, currency, localize, landName, detected } = useLocale();
  const site = useSiteSettings();
  const [address, setAddress] = useState(readAddress);
  const addressForm = useRef(null);

  const [promoInput, setPromoInput] = useState(promoCode);
  const [promoStatus, setPromoStatus] = useState("");
  const [promoError, setPromoError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");

  useEffect(() => {
    setPromoInput(promoCode);
    if (promoCode && promoDiscountPct > 0) {
      setPromoStatus(t("cart.promoApplied", { code: promoCode, pct: promoDiscountPct }));
      setPromoError("");
    } else {
      setPromoStatus("");
    }
  }, [promoCode, promoDiscountPct, t]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, setIsOpen]);

  // Start with the visitor's own country when we ship there.
  useEffect(() => {
    const country = detected?.country;
    if (country && site.shipping_countries.includes(country)) {
      setAddress((a) => (a.country ? a : { ...a, country }));
    }
  }, [detected, site.shipping_countries]);

  const changeAddress = (next) => {
    setAddress(next);
    setCheckoutError("");
    try {
      sessionStorage.setItem(ADDRESS_KEY, JSON.stringify(next));
    } catch {
      // storage unavailable: the address just won't survive a reload
    }
  };

  if (!isOpen) return null;

  const applyCode = async (rawCode) => {
    const trimmed = rawCode.trim().toUpperCase();
    setPromoError("");
    setPromoStatus("");
    if (!trimmed) return;
    try {
      const res = await validatePromoCode(trimmed, totals.subtotalUsdCents, distinctLands.size);
      setPromoCode(res.code);
      setPromoDiscountPct(res.percent_off);
      setPromoInput(res.code);
      setPromoStatus(t("cart.promoApplied", { code: res.code, pct: res.percent_off }));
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
    if (addressForm.current && !addressForm.current.reportValidity()) return;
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
        currency: chargeCurrency,
        shipping_address: address,
      };
      const session = await createCheckoutSession(payload);
      window.location.href = session.checkout_url;
    } catch (err) {
      setCheckoutError(err.code ? t(`ship.error.${err.code}`) : err.message || "Unable to start checkout.");
      setSubmitting(false);
    }
  };

  // Only the earned Passport reward is offered as a one-tap code; others are typed in.
  const quickCodes = passportComplete ? [{ code: "GRANDTOUR20", label: "GRANDTOUR20 (20%)" }] : [];

  return (
    <div className="drawer-backdrop" onClick={() => setIsOpen(false)}>
      <aside
        className="drawer-panel"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t("nav.bag")}
      >
        <div className="drawer-header">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <ShoppingBag size={20} />
            <h3 style={{ fontSize: "1.25rem" }}>{t("cart.title", { count: totals.itemCount })}</h3>
          </div>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            aria-label={t("cart.close")}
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
                ? t("cart.freeShipUnlocked")
                : t("cart.freeShipMore", { amount: formatPrice(totals.remainingForFreeShipping) })}
            </div>
            <div className="ship-track">
              <div className="ship-fill" style={{ width: `${totals.freeShippingProgress}%` }} />
              <span
                className="ship-runner"
                style={{ left: `${totals.freeShippingProgress}%` }}
                aria-hidden="true"
              >
                🐾
              </span>
            </div>

            <div className="drawer-passport-mini">
              <Stamp size={14} />
              <span>
                {t("cart.passport", { count: distinctLands.size, total: PARK_ZONES.length })}
                {passportComplete ? t("cart.passportDone") : t("cart.passportHint")}
              </span>
            </div>
          </div>

          {items.length === 0 ? (
            <div style={{ textAlign: "center", padding: "40px 16px", color: "var(--cocoa-light)" }}>
              <img
                src="/images/scooter-boardwalk.png"
                alt=""
                className="empty-bag-mascot"
              />
              <p style={{ fontWeight: 700, margin: "0 0 6px", color: "var(--cocoa)" }}>{t("cart.empty")}</p>
              <p style={{ fontSize: "0.9rem", margin: 0 }}>{t("cart.emptyHint")}</p>
            </div>
          ) : (
            <>
              {items.map((entry) => (
                <div
                  key={`${entry.product.id}-${entry.variant.id}`}
                  className="drawer-item-card"
                >
                  <div className="drawer-item-thumb">
                    <ProductVisual product={entry.product} colorHex={entry.variant.color_hex} size={58} src={entry.variant.image_url || undefined} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                      <strong style={{ fontSize: "0.95rem" }}>{localize(entry.product).name}</strong>
                      <button
                        type="button"
                        onClick={() => removeItem(entry.product.id, entry.variant.id)}
                        aria-label={t("cart.removeItem", { name: localize(entry.product).name })}
                        style={{ border: "none", background: "transparent", color: "#a68c7d", padding: 2 }}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                    <div style={{ fontSize: "0.8rem", color: "var(--cocoa-light)", marginBottom: 8 }}>
                      {entry.variant.label} • {landName(entry.product.land)}
                    </div>

                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <div className="qty-stepper-sm">
                        <button
                          type="button"
                          onClick={() => updateQuantity(entry.product.id, entry.variant.id, entry.quantity - 1)}
                          aria-label={t("cart.decrease")}
                        >
                          <Minus size={13} />
                        </button>
                        <span style={{ fontWeight: 800, fontSize: "0.85rem" }}>{entry.quantity}</span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(entry.product.id, entry.variant.id, entry.quantity + 1)}
                          disabled={entry.quantity >= maxQuantity(entry.variant)}
                          title={entry.quantity >= maxQuantity(entry.variant) ? t("cart.maxReached") : undefined}
                          aria-label={t("cart.increase")}
                        >
                          <Plus size={13} />
                        </button>
                      </div>
                      <strong style={{ fontSize: "0.95rem" }}>
                        {formatCharge(unitAmount(entry.product, entry.variant) * entry.quantity)}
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
                    {t("cart.noteLabel")}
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
                  placeholder={t("cart.notePlaceholder")}
                  className="gift-note-input"
                />
                {giftNote.trim() && (
                  <div className="postcard-preview">
                    <img src="/images/heart-stars.png" alt="Bubu and Dudu with hearts and stars" />
                    <div>
                      <div className="postcard-label">{t("cart.notePreview")}</div>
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
                      placeholder={t("cart.promoPlaceholder")}
                      aria-label={t("cart.promoPlaceholder")}
                    />
                  </div>
                  <button type="submit" className="pill-btn active">
                    {t("cart.apply")}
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
                      {t("cart.remove")}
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

              <form ref={addressForm} onSubmit={(e) => { e.preventDefault(); handleCheckout(); }}>
                <ShippingAddressForm value={address} onChange={changeAddress} />
              </form>
            </>
          )}
        </div>

        {items.length > 0 && (
          <div className="drawer-footer">
            <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: "0.9rem", marginBottom: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>{t("cart.subtotal")}</span>
                <span>{formatCharge(totals.subtotalCents)}</span>
              </div>
              {totals.discountCents > 0 && (
                <div style={{ display: "flex", justifyContent: "space-between", color: "#2b9348", fontWeight: 700 }}>
                  <span>{t("cart.discount", { code: promoCode, pct: promoDiscountPct })}</span>
                  <span>-{formatCharge(totals.discountCents)}</span>
                </div>
              )}
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>{t("cart.shipping")}</span>
                <span>{totals.shippingCents === 0 ? t("cart.free") : formatCharge(totals.shippingCents)}</span>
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
                <span>{t("cart.total")}</span>
                <span>{formatCharge(totals.totalCents)}</span>
              </div>
              {chargeCurrency !== "USD" && (
                <div className="usd-note">{t("cart.chargedLocal", { currency: chargeCurrency })}</div>
              )}
              {!isUsd && chargeCurrency === "USD" && (
                <div className="usd-note">
                  {t("cart.chargedUsd", { usd: formatUsd(totals.totalCents), currency })}
                </div>
              )}
            </div>

            {checkoutError && (
              <div role="alert" style={{ color: "#d62828", fontSize: "0.84rem", fontWeight: 700, marginBottom: 10 }}>
                {checkoutError}
              </div>
            )}

            {checkoutMode === "unavailable" && (
              <div className="usd-note" style={{ textAlign: "center", marginBottom: 8 }}>
                {t("cart.unavailable")}
              </div>
            )}
            <button
              type="button"
              className="btn-primary"
              style={{ width: "100%" }}
              disabled={submitting || checkoutMode === "unavailable"}
              onClick={handleCheckout}
            >
              <Lock size={17} />
              <span>
                {submitting
                  ? t("cart.creating")
                  : checkoutMode === "stripe"
                  ? t("cart.checkoutStripe")
                  : t("cart.checkoutDemo")}
              </span>
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
