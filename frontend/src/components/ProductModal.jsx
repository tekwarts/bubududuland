import { useEffect, useState } from "react";
import { Check, Gift, Heart, Image as ImageIcon, Info, Minus, Package, Plus, RotateCcw, Star, Truck, X } from "lucide-react";
import { useSiteSettings } from "../context/useSiteSettings";
import { maxQuantity, useCart } from "../context/CartContext";
import { useLocale } from "../context/LocaleContext";
import ProductVisual from "./ProductVisual";
import { withVariant } from "../utils/variantPricing";

export default function ProductModal({ product, initialVariant, onClose }) {
  const { addItem, setIsOpen, savedIds, toggleSaved } = useCart();
  const { t, priceLabel, localize, categoryName, formatPrice } = useLocale();
  const site = useSiteSettings();
  const [selectedVariant, setSelectedVariant] = useState(
    initialVariant || product?.variants?.[0]
  );
  const [quantity, setQuantity] = useState(1);
  const [viewMode, setViewMode] = useState("mockup"); // "mockup" | "art"
  const [imageIdx, setImageIdx] = useState(0);
  // A picked variant's own photo, shown until the shopper taps a thumbnail.
  const [variantSrc, setVariantSrc] = useState(null);
  const [moreInfo, setMoreInfo] = useState(false);

  useEffect(() => {
    if (product) {
      setSelectedVariant(initialVariant || product.variants[0]);
      setQuantity(1);
      setViewMode("mockup");
      setImageIdx(0);
      setVariantSrc((initialVariant || product.variants[0])?.image_url || null);
      setMoreInfo(false);
    }
  }, [product, initialVariant]);

  useEffect(() => {
    if (!product) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prev;
    };
  }, [product, onClose]);

  if (!product) return null;

  const priced = withVariant(product, selectedVariant);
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

  const mainSrc = variantSrc && isPhoto ? variantSrc : gallery[imageIdx];
  const paragraphs = copy.description.split(/\n{2,}/).filter(Boolean);

  return (
    <div className="backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label={copy.name}>
      <div className="modal-card pm-card" onClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={onClose} aria-label={t("modal.close")} className="modal-close-btn pm-close">
          <X size={18} />
        </button>

        <div className="pm-grid">
          {/* ---------- photos ---------- */}
          <div className="pm-media">
            <div className="pm-stage">
              {isPhoto ? (
                <img src={mainSrc} alt={copy.name} />
              ) : viewMode === "mockup" ? (
                <ProductVisual product={product} colorHex={selectedVariant?.color_hex} size={260} />
              ) : (
                <img src={product.image_url} alt="" />
              )}
              <span className="pm-ears" aria-hidden="true" />
            </div>
            {gallery.length > 1 && (
              <div className="pm-thumbs" role="tablist" aria-label={copy.name}>
                {gallery.map((src, i) => (
                  <button
                    key={src}
                    type="button"
                    role="tab"
                    aria-selected={!variantSrc && i === imageIdx}
                    aria-label={t("modal.photo", { n: i + 1 })}
                    className={!variantSrc && i === imageIdx ? "active" : ""}
                    onClick={() => {
                      setImageIdx(i);
                      setVariantSrc(null);
                    }}
                  >
                    <img src={src} alt="" loading="lazy" />
                  </button>
                ))}
              </div>
            )}
            {!isPhoto && (
              <div className="pm-thumbs">
                <button type="button" className={viewMode === "mockup" ? "active" : ""} onClick={() => setViewMode("mockup")} aria-label={t("modal.preview")}>
                  <Package size={16} />
                </button>
                <button type="button" className={viewMode === "art" ? "active" : ""} onClick={() => setViewMode("art")} aria-label={t("modal.artSeal")}>
                  <ImageIcon size={16} />
                </button>
              </div>
            )}
          </div>

          {/* ---------- info: everything fits without scrolling ---------- */}
          <div className="pm-info">
            <div className="pm-meta">
              <span className="pm-chip">{categoryName(product.category)}</span>
              {product.reviews_count > 0 && product.rating != null && (
                <span className="pm-rating">
                  <Star size={14} fill="#ffb703" color="#ffb703" /> {product.rating.toFixed(1)} ({product.reviews_count})
                </span>
              )}
            </div>

            <h2 className="pm-title">{copy.name}</h2>

            <div className="pm-price-row">
              <span className="pm-price">{priceLabel(priced)}</span>
              {priced.compare_at_cents > priced.price_cents && (
                <s className="price-was">{priceLabel(priced, 1, "compare")}</s>
              )}
              {site.show_low_stock && inStock && selectedVariant?.stock != null && selectedVariant.stock <= site.low_stock_threshold && (
                <span className="low-stock">{t("card.onlyLeft", { count: selectedVariant.stock })}</span>
              )}
              <button
                type="button"
                className={`pm-save ${isSaved ? "saved" : ""}`}
                onClick={() => toggleSaved(product)}
                aria-pressed={isSaved}
                aria-label={isSaved ? t("modal.saved") : t("modal.save")}
                title={isSaved ? t("modal.saved") : t("modal.save")}
              >
                <Heart size={16} fill={isSaved ? "currentColor" : "none"} />
              </button>
            </div>

            <div className={`pm-desc ${moreInfo ? "open" : ""}`}>
              {paragraphs.map((para, i) => (
                <p key={i}>{para}</p>
              ))}
              {moreInfo && details.length > 0 && (
                <dl className="pm-details">
                  {details.map(([key, value]) => (
                    <div key={key}>
                      <dt>{t(key)}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
            {(paragraphs.join(" ").length > 150 || details.length > 0) && (
              <button type="button" className="pm-more" onClick={() => setMoreInfo((v) => !v)} aria-expanded={moreInfo}>
                {moreInfo ? t("modal.less") : t("modal.more")}
              </button>
            )}

            {product.variants.length > 1 && (
              <div className="pm-variants">
                <div className="pm-label">{t("modal.edition", { label: selectedVariant?.label })}</div>
                <div className="pm-variant-list">
                  {product.variants.map((variant) => {
                    const soldOut = variant.in_stock === false || variant.stock === 0;
                    return (
                      <button
                        key={variant.id}
                        type="button"
                        aria-pressed={selectedVariant?.id === variant.id}
                        className={`pm-variant ${selectedVariant?.id === variant.id ? "active" : ""} ${soldOut ? "soldout" : ""}`}
                        onClick={() => {
                          setSelectedVariant(variant);
                          if (variant.image_url) setVariantSrc(variant.image_url);
                          setQuantity((q) => Math.min(q, Math.max(1, maxQuantity(variant))));
                        }}
                        title={variant.label}
                      >
                        <span className="pm-dot" style={{ background: variant.color_hex }} />
                        {variant.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="pm-buy">
              <div className="qty-stepper">
                <button type="button" onClick={() => setQuantity((q) => Math.max(1, q - 1))} aria-label={t("cart.decrease")}>
                  <Minus size={16} />
                </button>
                <span className="pm-qty">{quantity}</span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                  disabled={quantity >= maxQty}
                  aria-label={t("cart.increase")}
                >
                  <Plus size={16} />
                </button>
              </div>
              <button type="button" className="btn-primary pm-add" onClick={handleAdd} disabled={!inStock}>
                <Check size={18} />
                <span>{inStock ? t("modal.addToBag", { price: priceLabel(priced, quantity) }) : t("card.soldOut")}</span>
              </button>
            </div>

            <ul className="pm-trust">
              <li><RotateCcw size={15} /> {t("modal.short.returns")}</li>
              <li><Truck size={15} /> {t("modal.short.shipping", { amount: formatPrice(site.free_shipping_threshold_cents) })}</li>
              <li><Gift size={15} /> {t("modal.short.gift")}</li>
            </ul>
            {/\bdudu\b/i.test(product.name) && (
              <p className="pm-note">
                <Info size={13} /> {t("modal.yierNote")}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
