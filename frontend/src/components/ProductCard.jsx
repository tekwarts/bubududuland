import { useState } from "react";
import { Heart, Plus, Star } from "lucide-react";
import { useCart } from "../context/CartContext";
import { useLocale } from "../context/LocaleContext";
import ProductVisual from "./ProductVisual";

export default function ProductCard({ product, onOpenModal }) {
  const { addItem, savedIds, toggleSaved } = useCart();
  const [selectedVariant, setSelectedVariant] = useState(product.variants[0]);
  const { t, priceLabel, localize, landName, moodName, categoryName } = useLocale();
  const copy = localize(product);
  const isSaved = savedIds.includes(product.id);
  const inStock = selectedVariant.in_stock !== false && selectedVariant.stock !== 0;
  const lowStock = inStock && selectedVariant.stock != null && selectedVariant.stock <= 5;

  return (
    <article className="product-card">
      <span className="card-ear left" aria-hidden="true" />
      <span className="card-ear right" aria-hidden="true" />
      <div className="product-media">
        {product.badge && <span className="product-badge">{product.badge}</span>}
        <span className="mood-tag">{landName(product.land)}</span>

        <button
          type="button"
          className={`wishlist-btn ${isSaved ? "saved" : ""}`}
          onClick={() => toggleSaved(product)}
          aria-pressed={isSaved}
          aria-label={isSaved ? t("card.saved") : t("card.save")}
          title={isSaved ? t("card.saved") : t("card.save")}
        >
          <Heart size={15} fill={isSaved ? "currentColor" : "none"} />
        </button>

        <button
          type="button"
          className="product-media-trigger"
          onClick={() => onOpenModal(product, selectedVariant)}
          aria-label={t("card.view", { name: copy.name })}
        >
          <ProductVisual product={product} colorHex={selectedVariant.color_hex} size={172} />
        </button>

        {product.mockup_type !== "photo" && (
          <img
            src={product.image_url}
            alt=""
            className="land-emblem-seal"
            title={landName(product.land)}
          />
        )}
      </div>

      <div className="product-body">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span className="product-cat">
            {categoryName(product.category)} • {moodName(product.mood)}
          </span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: "0.8rem", fontWeight: 700 }}>
            <Star size={13} fill="#ffb703" color="#ffb703" />
            {product.rating.toFixed(1)} ({product.reviews_count})
          </span>
        </div>

        <h3 className="product-title">
          <button
            type="button"
            className="product-title-btn"
            onClick={() => onOpenModal(product, selectedVariant)}
          >
            {copy.name}
          </button>
        </h3>
        <p className="product-sub" style={{ margin: 0 }}>{copy.subtitle}</p>

        <div className="swatch-row" aria-label="Variants">
          {product.variants.map((variant) => (
            <button
              key={variant.id}
              type="button"
              title={variant.label}
              aria-label={variant.label}
              aria-pressed={selectedVariant.id === variant.id}
              className={`swatch-btn ${selectedVariant.id === variant.id ? "active" : ""}`}
              style={{ backgroundColor: variant.color_hex }}
              onClick={() => setSelectedVariant(variant)}
            />
          ))}
          <span style={{ fontSize: "0.78rem", color: "var(--cocoa-light)", marginLeft: 4 }}>
            {selectedVariant.label}
          </span>
        </div>

        <div className="product-footer">
          <div className="price-wrap">
            <span className="price-now">{priceLabel(product)}</span>
            {product.compare_at_cents > product.price_cents && (
              <span className="price-was">{priceLabel(product, 1, "compare")}</span>
            )}
            {lowStock && <span className="low-stock">{t("card.onlyLeft", { count: selectedVariant.stock })}</span>}
          </div>

          <button
            type="button"
            className="add-btn"
            onClick={() => addItem(product, selectedVariant, 1)}
            disabled={!inStock}
          >
            <Plus size={15} />
            <span>{inStock ? t("card.add") : t("card.soldOut")}</span>
          </button>
        </div>
      </div>
    </article>
  );
}
