import { useEffect, useState } from "react";
import { Check, Heart, Image as ImageIcon, MapPin, Minus, Package, Plus, Star, X } from "lucide-react";
import { maxQuantity, useCart } from "../context/CartContext";
import { useLocale } from "../context/LocaleContext";
import ProductVisual from "./ProductVisual";

export default function ProductModal({ product, initialVariant, onClose, onSelectLand }) {
  const { addItem, setIsOpen, savedIds, toggleSaved } = useCart();
  const { t, priceLabel, localize, landName, moodName, categoryName } = useLocale();
  const [selectedVariant, setSelectedVariant] = useState(
    initialVariant || product?.variants?.[0]
  );
  const [quantity, setQuantity] = useState(1);
  const [viewMode, setViewMode] = useState("mockup"); // "mockup" | "art"
  const [imageIdx, setImageIdx] = useState(0);

  useEffect(() => {
    if (product) {
      setSelectedVariant(initialVariant || product.variants[0]);
      setQuantity(1);
      setViewMode("mockup");
      setImageIdx(0);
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
  const copy = localize(product);
  const isPhoto = product.mockup_type === "photo";
  const inStock = selectedVariant?.in_stock !== false && selectedVariant?.stock !== 0;
  const maxQty = Math.max(1, maxQuantity(selectedVariant));
  const gallery = isPhoto ? product.images?.length ? product.images : [product.image_url] : [];
  const details = [
    ["modal.materials", copy.details.materials],
    ["modal.dimensions", copy.details.dimensions],
    ["modal.care", copy.details.care],
  ].filter(([, value]) => value);

  const handleAdd = () => {
    addItem(product, selectedVariant, quantity);
    onClose();
    setIsOpen(true);
  };

  return (
    <div className="backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label={copy.name}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("modal.close")}
          className="modal-close-btn"
        >
          <X size={18} />
        </button>

        <div className="modal-grid">
          <div>
            <div className="modal-media-stage">
              {viewMode === "mockup" || isPhoto ? (
                <ProductVisual
                  product={product}
                  colorHex={selectedVariant?.color_hex}
                  size={260}
                  src={gallery[imageIdx]}
                />
              ) : (
                <img
                  src={product.image_url}
                  alt={`${product.land} Bubu and Dudu illustration`}
                  style={{ width: 220, height: 220, objectFit: "contain", borderRadius: 20 }}
                />
              )}
            </div>

            {gallery.length > 1 && (
              <div className="modal-thumbs" role="tablist" aria-label={copy.name}>
                {gallery.map((src, i) => (
                  <button
                    key={src}
                    type="button"
                    role="tab"
                    aria-selected={i === imageIdx}
                    aria-label={t("modal.photo", { n: i + 1 })}
                    className={`modal-thumb ${i === imageIdx ? "active" : ""}`}
                    onClick={() => setImageIdx(i)}
                  >
                    <img src={src} alt="" loading="lazy" />
                  </button>
                ))}
              </div>
            )}

            {!isPhoto && (
            <div className="modal-view-tabs" role="tablist" aria-label="Product preview mode">
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === "mockup"}
                className={`pill-btn ${viewMode === "mockup" ? "active" : ""}`}
                onClick={() => setViewMode("mockup")}
              >
                <Package size={14} />
                <span>{t("modal.preview")}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === "art"}
                className={`pill-btn ${viewMode === "art" ? "active" : ""}`}
                onClick={() => setViewMode("art")}
              >
                <ImageIcon size={14} />
                <span>{t("modal.artSeal")}</span>
              </button>
            </div>
            )}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
              <span className="pill-btn" style={{ padding: "4px 10px", fontSize: "0.75rem" }}>
                {categoryName(product.category)}
              </span>
              <span className="pill-btn" style={{ padding: "4px 10px", fontSize: "0.75rem", background: "var(--bg-blush)" }}>
                {t("hero.moodPill", { mood: moodName(product.mood) })}
              </span>
              <button
                type="button"
                className="pill-btn"
                style={{ padding: "4px 10px", fontSize: "0.75rem", display: "inline-flex", alignItems: "center", gap: 4 }}
                onClick={() => {
                  onSelectLand?.(product.land);
                  onClose();
                }}
                title={t("modal.filterLand", { land: landName(product.land) })}
              >
                <MapPin size={12} />
                <span>{landName(product.land)}</span>
              </button>
            </div>

            <h2 style={{ fontSize: "1.65rem" }}>{copy.name}</h2>

            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "0.9rem", fontWeight: 700 }}>
                <Star size={15} fill="#ffb703" color="#ffb703" />
                <span>{product.rating.toFixed(1)}</span>
                <span style={{ color: "var(--cocoa-light)" }}>{t("modal.reviews", { count: product.reviews_count })}</span>
              </div>

              <button
                type="button"
                className={`wishlist-inline-btn ${isSaved ? "saved" : ""}`}
                onClick={() => toggleSaved(product)}
                aria-pressed={isSaved}
              >
                <Heart size={14} fill={isSaved ? "currentColor" : "none"} />
                <span>{isSaved ? t("modal.saved") : t("modal.save")}</span>
              </button>
            </div>

            <div className="price-wrap">
              <span className="price-now" style={{ fontSize: "1.45rem" }}>{priceLabel(product)}</span>
              {product.compare_at_cents > product.price_cents && (
                <span className="price-was">{priceLabel(product, 1, "compare")}</span>
              )}
              {inStock && selectedVariant?.stock != null && selectedVariant.stock <= 5 && (
                <span className="low-stock">{t("card.onlyLeft", { count: selectedVariant.stock })}</span>
              )}
            </div>

            <div className="modal-description">
              {copy.description
                .split(/\n{2,}/)
                .filter(Boolean)
                .map((para, i) => (
                  <p key={i}>{para}</p>
                ))}
            </div>

            {details.length > 0 && (
              <dl className="modal-details" aria-label={t("modal.about")}>
                {details.map(([key, value]) => (
                  <div key={key}>
                    <dt>{t(key)}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            )}

            <div>
              <div style={{ fontSize: "0.84rem", fontWeight: 800, marginBottom: 8 }}>
                {t("modal.edition", { label: selectedVariant?.label })}
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {product.variants.map((variant) => (
                  <button
                    key={variant.id}
                    type="button"
                    aria-pressed={selectedVariant?.id === variant.id}
                    className={`pill-btn ${selectedVariant?.id === variant.id ? "active" : ""}`}
                    onClick={() => {
                      setSelectedVariant(variant);
                      setQuantity((q) => Math.min(q, Math.max(1, maxQuantity(variant))));
                    }}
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
                  aria-label={t("cart.decrease")}
                >
                  <Minus size={16} />
                </button>
                <span style={{ fontWeight: 800, minWidth: 18, textAlign: "center" }}>{quantity}</span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                  disabled={quantity >= maxQty}
                  aria-label={t("cart.increase")}
                >
                  <Plus size={16} />
                </button>
              </div>

              <button type="button" className="btn-primary" style={{ flex: 1 }} onClick={handleAdd} disabled={!inStock}>
                <Check size={18} />
                <span>
                  {inStock
                    ? t("modal.addToBag", { price: priceLabel(product, quantity) })
                    : t("card.soldOut")}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
