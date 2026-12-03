import { useEffect, useState } from "react";
import { Check, Heart, Image as ImageIcon, MapPin, Minus, Package, Plus, Star, X } from "lucide-react";
import { useCart } from "../context/CartContext";
import { formatUsd } from "../utils/format";
import ProductMockup from "./ProductMockup";

export default function ProductModal({ product, initialVariant, onClose, onSelectLand }) {
  const { addItem, setIsOpen, savedIds, toggleSaved } = useCart();
  const [selectedVariant, setSelectedVariant] = useState(
    initialVariant || product?.variants?.[0]
  );
  const [quantity, setQuantity] = useState(1);
  const [viewMode, setViewMode] = useState("mockup"); // "mockup" | "art"

  useEffect(() => {
    if (product) {
      setSelectedVariant(initialVariant || product.variants[0]);
      setQuantity(1);
      setViewMode("mockup");
    }
  }, [product, initialVariant]);

  useEffect(() => {
    if (!product) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [product, onClose]);

  if (!product) return null;

  const isSaved = savedIds.includes(product.id);

  const handleAdd = () => {
    addItem(product, selectedVariant, quantity);
    onClose();
    setIsOpen(true);
  };

  return (
    <div className="backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label={product.name}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close product details"
          className="modal-close-btn"
        >
          <X size={18} />
        </button>

        <div className="modal-grid">
          <div>
            <div className="modal-media-stage">
              {viewMode === "mockup" ? (
                <ProductMockup
                  type={product.mockup_type}
                  colorHex={selectedVariant?.color_hex}
                  size={220}
                />
              ) : (
                <img
                  src={product.image_url}
                  alt={`${product.land} Bubu and Dudu illustration`}
                  style={{ width: 220, height: 220, objectFit: "contain", borderRadius: 20 }}
                />
              )}
            </div>

            <div className="modal-view-tabs" role="tablist" aria-label="Product preview mode">
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === "mockup"}
                className={`pill-btn ${viewMode === "mockup" ? "active" : ""}`}
                onClick={() => setViewMode("mockup")}
              >
                <Package size={14} />
                <span>Souvenir Preview</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === "art"}
                className={`pill-btn ${viewMode === "art" ? "active" : ""}`}
                onClick={() => setViewMode("art")}
              >
                <ImageIcon size={14} />
                <span>Land Art Seal</span>
              </button>
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
              <span className="pill-btn" style={{ padding: "4px 10px", fontSize: "0.75rem" }}>
                {product.category}
              </span>
              <span className="pill-btn" style={{ padding: "4px 10px", fontSize: "0.75rem", background: "var(--bg-blush)" }}>
                {product.mood} Mood
              </span>
              <button
                type="button"
                className="pill-btn"
                style={{ padding: "4px 10px", fontSize: "0.75rem", display: "inline-flex", alignItems: "center", gap: 4 }}
                onClick={() => {
                  onSelectLand?.(product.land);
                  onClose();
                }}
                title={`Filter shop to ${product.land}`}
              >
                <MapPin size={12} />
                <span>{product.land}</span>
              </button>
            </div>

            <h2 style={{ fontSize: "1.65rem" }}>{product.name}</h2>

            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "0.9rem", fontWeight: 700 }}>
                <Star size={15} fill="#ffb703" color="#ffb703" />
                <span>{product.rating.toFixed(1)}</span>
                <span style={{ color: "var(--cocoa-light)" }}>({product.reviews_count} fan reviews)</span>
              </div>

              <button
                type="button"
                className={`wishlist-inline-btn ${isSaved ? "saved" : ""}`}
                onClick={() => toggleSaved(product)}
                aria-pressed={isSaved}
              >
                <Heart size={14} fill={isSaved ? "currentColor" : "none"} />
                <span>{isSaved ? "Saved" : "Save"}</span>
              </button>
            </div>

            <div className="price-wrap">
              <span className="price-now" style={{ fontSize: "1.45rem" }}>{formatUsd(product.price_cents)}</span>
              {product.compare_at_cents && (
                <span className="price-was">{formatUsd(product.compare_at_cents)}</span>
              )}
            </div>

            <p style={{ margin: 0, color: "var(--cocoa-light)", lineHeight: 1.55 }}>
              {product.description}
            </p>

            <div>
              <div style={{ fontSize: "0.84rem", fontWeight: 800, marginBottom: 8 }}>
                Edition: {selectedVariant?.label}
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {product.variants.map((variant) => (
                  <button
                    key={variant.id}
                    type="button"
                    aria-pressed={selectedVariant?.id === variant.id}
                    className={`pill-btn ${selectedVariant?.id === variant.id ? "active" : ""}`}
                    onClick={() => setSelectedVariant(variant)}
                    style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
                  >
                    <span
                      style={{
                        width: 12,
                        height: 12,
                        borderRadius: "50%",
                        background: variant.color_hex,
                        border: "1px solid rgba(0,0,0,0.2)",
                      }}
                    />
                    {variant.label}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 14, marginTop: 8 }}>
              <div className="qty-stepper">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                >
                  <Minus size={16} />
                </button>
                <span style={{ fontWeight: 800, minWidth: 18, textAlign: "center" }}>{quantity}</span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                  aria-label="Increase quantity"
                >
                  <Plus size={16} />
                </button>
              </div>

              <button type="button" className="btn-primary" style={{ flex: 1 }} onClick={handleAdd}>
                <Check size={18} />
                <span>Add to Bag — {formatUsd(product.price_cents * quantity)}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
