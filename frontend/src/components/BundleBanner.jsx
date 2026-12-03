import { Gift, Sparkles } from "lucide-react";
import { useCart } from "../context/CartContext";
import { formatUsd } from "../utils/format";
import ProductMockup from "./ProductMockup";

export default function BundleBanner({ giftBoxProduct }) {
  const { addItem, setIsOpen } = useCart();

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
              <span>Best Value Gift • Save $15</span>
            </div>
            <h2 style={{ fontSize: "2rem", marginBottom: 12 }}>
              The Couple&apos;s Souvenir Gift Trunk
            </h2>
            <p style={{ color: "var(--cocoa-light)", lineHeight: 1.6, marginTop: 0, marginBottom: 20 }}>
              Surprise your favorite person (or treat yourself!) with our curated pastel keepsake trunk:
              <strong> Starlight Cocoa Mug</strong>, <strong>Cuddle Mochi Plush Pillow</strong>,
              <strong> 6-Piece Vinyl Sticker Sheet</strong>, and a foil-stamped park map card.
              Automatically unlocks <strong>Free Express Shipping</strong>!
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 16 }}>
              <button type="button" className="btn-primary" onClick={handleAddBundle}>
                <Gift size={18} />
                <span>Add Gift Trunk — {formatUsd(giftBoxProduct.price_cents)}</span>
              </button>
              {giftBoxProduct.compare_at_cents && (
                <span style={{ fontWeight: 700, color: "var(--cocoa-light)", textDecoration: "line-through" }}>
                  {formatUsd(giftBoxProduct.compare_at_cents)} value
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
