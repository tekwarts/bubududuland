import { Heart } from "lucide-react";
import { useCart } from "../context/CartContext";
import { useLocale } from "../context/LocaleContext";
import { hasPair } from "../utils/characters";
import { withVariant } from "../utils/variantPricing";

/**
 * Boutique product card: square photo (second photo on hover), pill badge,
 * title + price, and a full-width button. Products with several editions
 * open the product page ("Choose options"); single-edition ones add directly.
 */
export default function ProductCard({ product, preferredVariant, onOpenModal }) {
  const { addItem, savedIds, toggleSaved } = useCart();
  const { t, priceLabel, localize } = useLocale();
  const variant = preferredVariant || product.variants[0];
  // A chosen edition shows its own price; otherwise the product's headline price.
  const priced = preferredVariant ? withVariant(product, preferredVariant) : product;
  const copy = localize(product);
  const isSaved = savedIds.includes(product.id);
  const anyInStock = product.variants.some((v) => v.in_stock !== false && v.stock !== 0);
  const multi = product.variants.length > 1;
  const onSale = priced.compare_at_cents > priced.price_cents;

  const primary = preferredVariant?.image_url || product.image_url;
  const hover = (product.images || []).find((src) => src !== primary);
  const open = () => onOpenModal(product, preferredVariant || null);

  return (
    <article className={`pb-card ${hover ? "has-hover" : ""}`}>
      <div className="pb-card-media">
        <button type="button" className="pb-card-img" onClick={open} aria-label={t("card.view", { name: copy.name })}>
          <img src={primary} alt={copy.name} loading="lazy" />
          {hover && <img src={hover} alt="" loading="lazy" className="pb-card-img-hover" />}
        </button>
        <div className="pb-badges">
          {!anyInStock && <span className="pb-badge pb-badge-dark">{t("card.soldOut")}</span>}
          {anyInStock && onSale && <span className="pb-badge pb-badge-sale">{t("card.sale")}</span>}
          {anyInStock && product.badge && <span className="pb-badge">{product.badge}</span>}
          {hasPair(product) && <span className="pb-badge pb-badge-soft">{t("card.pairTag")}</span>}
        </div>
        <button
          type="button"
          className={`pb-wish ${isSaved ? "saved" : ""}`}
          onClick={() => toggleSaved(product)}
          aria-pressed={isSaved}
          aria-label={isSaved ? t("card.saved") : t("card.save")}
        >
          <Heart size={16} fill={isSaved ? "currentColor" : "none"} />
        </button>
      </div>

      <div className="pb-card-body">
        <h3 className="pb-card-title">
          <button type="button" onClick={open}>
            {copy.name}
          </button>
        </h3>
        <p className="pb-card-price">
          {multi && !preferredVariant && <span className="pb-from">{t("card.from")} </span>}
          <span className={onSale ? "pb-price-sale" : ""}>{priceLabel(priced)}</span>
          {onSale && <s className="pb-price-was">{priceLabel(priced, 1, "compare")}</s>}
        </p>
        <button
          type="button"
          className="pb-btn pb-btn-outline pb-card-btn"
          disabled={!anyInStock}
          onClick={() => (multi ? open() : addItem(product, variant, 1))}
        >
          {!anyInStock ? t("card.soldOut") : multi ? t("card.chooseOptions") : t("card.addToCart")}
        </button>
      </div>
    </article>
  );
}
