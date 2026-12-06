import { Gift, Sparkles } from "lucide-react";
import { useCart } from "../context/CartContext";
import { useLocale } from "../context/LocaleContext";
import ProductMockup from "./ProductMockup";

export default function BundleBanner({ giftBoxProduct }) {
  const { addItem, setIsOpen } = useCart();
  const { t, formatPrice } = useLocale();

  if (!giftBoxProduct) return null;

  const handleAddBundle = () => {
    addItem(giftBoxProduct, giftBoxProduct.variants[0], 1);
    setIsOpen(true);
  };

  return (
    <section id="bundle" className="bundle-section">
      <div className="container">
        <div className="bundle-card">
          <div>
            <div className="hero-pill" style={{ marginBottom: 12 }}>
              <Sparkles size={14} />
              <span>
                {t("bundle.pill", {
                  amount: formatPrice(Math.max(0, (giftBoxProduct.compare_at_cents || 0) - giftBoxProduct.price_cents)),
                })}
              </span>
            </div>
            <h2 style={{ fontSize: "2rem", marginBottom: 12 }}>
              {t("bundle.title")}
            </h2>
            <p style={{ color: "var(--cocoa-light)", lineHeight: 1.6, marginTop: 0, marginBottom: 20 }}>
              {t("bundle.desc")}
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 16 }}>
              <button type="button" className="btn-primary" onClick={handleAddBundle}>
                <Gift size={18} />
                <span>{t("bundle.add", { price: formatPrice(giftBoxProduct.price_cents) })}</span>
              </button>
              {giftBoxProduct.compare_at_cents && (
                <span style={{ fontWeight: 700, color: "var(--cocoa-light)", textDecoration: "line-through" }}>
                  {t("bundle.value", { price: formatPrice(giftBoxProduct.compare_at_cents) })}
                </span>
              )}
            </div>
          </div>

          <div className="bundle-art">
            <ProductMockup type="giftbox" colorHex="#FF758F" size={190} />
            <img
              src="/images/heart-stars.png"
              alt="Bubu and Dudu Keepsake Seal"
              className="bundle-mascot-sticker"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
