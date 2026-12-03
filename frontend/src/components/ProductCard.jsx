import { useState } from "react";
import { Heart, Plus, Star } from "lucide-react";
import { useCart } from "../context/CartContext";
import { formatUsd } from "../utils/format";
import ProductMockup from "./ProductMockup";

export default function ProductCard({ product, onOpenModal }) {
  const { addItem, savedIds, toggleSaved } = useCart();
  const [selectedVariant, setSelectedVariant] = useState(product.variants[0]);
  const isSaved = savedIds.includes(product.id);

  return (
    <article className="product-card">
      <div className="product-media">
        {product.badge && <span className="product-badge">{product.badge}</span>}
        <span className="mood-tag">{product.land}</span>

        <button
          type="button"
          className={`wishlist-btn ${isSaved ? "saved" : ""}`}
          onClick={() => toggleSaved(product)}
          aria-pressed={isSaved}
          aria-label={isSaved ? `Remove ${product.name} from saved` : `Save ${product.name}`}
          title={isSaved ? "Saved to keepsakes" : "Save keepsake"}
        >
          <Heart size={15} fill={isSaved ? "currentColor" : "none"} />
        </button>

        <button
          type="button"
          className="product-media-trigger"
          onClick={() => onOpenModal(product, selectedVariant)}
          aria-label={`View details for ${product.name}`}
        >
          <ProductMockup
            type={product.mockup_type}
            colorHex={selectedVariant.color_hex}
            size={172}
          />
        </button>

        <img
          src={product.image_url}
          alt={`${product.land} illustration`}
          className="land-emblem-seal"
          title={`${product.land} Edition`}
        />
      </div>

      <div className="product-body">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span className="product-cat">
            {product.category} • {product.mood}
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
            {product.name}
          </button>
        </h3>
        <p className="product-sub" style={{ margin: 0 }}>{product.subtitle}</p>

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
            <span className="price-now">{formatUsd(product.price_cents)}</span>
            {product.compare_at_cents && (
              <span className="price-was">{formatUsd(product.compare_at_cents)}</span>
            )}
          </div>

          <button
            type="button"
            className="add-btn"
            onClick={() => addItem(product, selectedVariant, 1)}
          >
            <Plus size={15} />
            <span>Add</span>
          </button>
        </div>
      </div>
    </article>
  );
}
