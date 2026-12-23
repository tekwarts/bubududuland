import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { Check, ChevronRight, Gift, Heart, Info, Minus, Plus, RotateCcw, Star, Truck } from "lucide-react";
import { maxQuantity, useCart } from "../context/CartContext";
import { useCatalog } from "../context/CatalogContext";
import { useLocale } from "../context/LocaleContext";
import { deliveryDays, handlingDays, useSiteSettings } from "../context/useSiteSettings";
import { collectionForCategory } from "../config/collections";
import ProductCard from "../components/ProductCard";
import { altFor, Picture } from "../utils/images";
import { useSeo } from "../utils/seo";
import { withVariant } from "../utils/variantPricing";
import NotFoundPage from "./NotFoundPage";

/** /products/<slug>: the full product page (replaces the old popup). */
export default function ProductPage() {
  const { slug } = useParams();
  const { products, loading } = useCatalog();
  const product = products.find((p) => p.slug === slug);

  if (!product) return loading ? <div className="pp-loading" aria-busy="true" /> : <NotFoundPage />;
  return <ProductDetail key={product.id} product={product} products={products} />;
}

function ProductDetail({ product, products }) {
  const { addItem, setIsOpen, savedIds, toggleSaved } = useCart();
  const { t, priceLabel, localize, categoryName, formatPrice, language } = useLocale();
  const site = useSiteSettings();
  const [params, setParams] = useSearchParams();
  const copy = localize(product);

  const fromUrl = product.variants.find((v) => v.id === params.get("variant"));
  const [selected, setSelected] = useState(fromUrl || product.variants[0]);
  const [quantity, setQuantity] = useState(1);
  const gallery = product.images?.length ? product.images : [product.image_url];
  const [mainSrc, setMainSrc] = useState(selected?.image_url || gallery[0]);

  useEffect(() => {
    if (fromUrl && fromUrl.id !== selected?.id) {
      setSelected(fromUrl);
      if (fromUrl.image_url) setMainSrc(fromUrl.image_url);
    }
  }, [fromUrl]); // eslint-disable-line react-hooks/exhaustive-deps

  const collection = collectionForCategory(product.category);
  const priced = withVariant(product, selected);
  const inStock = selected?.in_stock !== false && selected?.stock !== 0;
  const maxQty = Math.max(1, maxQuantity(selected));
  const isSaved = savedIds.includes(product.id);
  const paragraphs = copy.description.split(/\n{2,}/).filter(Boolean);
  const details = [
    ["modal.materials", copy.details.materials],
    ["modal.dimensions", copy.details.dimensions],
    ["modal.care", copy.details.care],
  ].filter(([, value]) => value);
  const related = useMemo(
    () => products.filter((p) => p.id !== product.id && p.category === product.category).slice(0, 4),
    [products, product]
  );
  const mainIndex = Math.max(0, gallery.indexOf(mainSrc));

  useSeo({
    title: product.seo_title || product.name,
    description: product.seo_description || `${product.name}. ${product.subtitle || ""}`.slice(0, 155),
    path: `/products/${product.slug}`,
  });

  const pick = (variant) => {
    setSelected(variant);
    if (variant.image_url) setMainSrc(variant.image_url);
    setQuantity((q) => Math.min(q, Math.max(1, maxQuantity(variant))));
    const next = new URLSearchParams(params);
    next.set("variant", variant.id);
    setParams(next, { replace: true, preventScrollReset: true });
  };

  const add = () => {
    addItem(product, selected, quantity);
    setIsOpen(true);
  };

  return (
    <main className="pp-page container">
      <nav className="pp-crumbs" aria-label="Breadcrumb">
        <ol>
          <li><Link to="/">Home</Link></li>
          {collection && (
            <li>
              <ChevronRight size={14} aria-hidden="true" />
              <Link to={`/collections/${collection.slug}`}>{categoryName(product.category)}</Link>
            </li>
          )}
          <li aria-current="page">
            <ChevronRight size={14} aria-hidden="true" />
            <span>{copy.name}</span>
          </li>
        </ol>
      </nav>

      <div className="pp-grid">
        <div className="pp-media">
          <div className="pp-stage">
            <Picture
              product={product}
              src={mainSrc}
              alt={altFor(product, mainSrc, mainIndex, language, copy.name)}
              sizes="(max-width: 900px) 100vw, 560px"
              eager
            />
          </div>
          {gallery.length > 1 && (
            <div className="pp-thumbs" role="list" aria-label={copy.name}>
              {gallery.map((src, i) => (
                <button
                  key={src}
                  type="button"
                  role="listitem"
                  className={src === mainSrc ? "active" : ""}
                  aria-label={t("modal.photo", { n: i + 1 })}
                  aria-current={src === mainSrc}
                  onClick={() => setMainSrc(src)}
                >
                  <img src={product.image_meta?.[src]?.webp_600 || src} alt={altFor(product, src, i, language, copy.name)} loading="lazy" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="pp-info">
          <div className="pm-meta">
            <span className="pm-chip">{categoryName(product.category)}</span>
            {product.reviews_count > 0 && product.rating != null && (
              <span className="pm-rating">
                <Star size={14} fill="#ffb703" color="#ffb703" /> {product.rating.toFixed(1)} ({product.reviews_count})
              </span>
            )}
          </div>
          <h1 className="pp-title">{copy.name}</h1>
          <div className="pm-price-row">
            <span className="pm-price">{priceLabel(priced)}</span>
            {priced.compare_at_cents > priced.price_cents && <s className="price-was">{priceLabel(priced, 1, "compare")}</s>}
            {site.show_low_stock && inStock && selected?.stock != null && selected.stock <= site.low_stock_threshold && (
              <span className="low-stock">{t("card.onlyLeft", { count: selected.stock })}</span>
            )}
            <button
              type="button"
              className={`pm-save ${isSaved ? "saved" : ""}`}
              onClick={() => toggleSaved(product)}
              aria-pressed={isSaved}
              aria-label={isSaved ? t("modal.saved") : t("modal.save")}
            >
              <Heart size={16} fill={isSaved ? "currentColor" : "none"} />
            </button>
          </div>
          {copy.subtitle && <p className="pp-subtitle">{copy.subtitle}</p>}

          {product.variants.length > 1 && (
            <div className="pm-variants">
              <div className="pm-label">{t("modal.edition", { label: selected?.label })}</div>
              <div className="pp-variant-list">
                {product.variants.map((variant) => {
                  const soldOut = variant.in_stock === false || variant.stock === 0;
                  return (
                    <button
                      key={variant.id}
                      type="button"
                      aria-pressed={selected?.id === variant.id}
                      className={`pm-variant ${selected?.id === variant.id ? "active" : ""} ${soldOut ? "soldout" : ""}`}
                      onClick={() => pick(variant)}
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
            <button type="button" className="btn-primary pm-add" onClick={add} disabled={!inStock}>
              <Check size={18} />
              <span>{inStock ? t("modal.addToBag", { price: priceLabel(priced, quantity) }) : t("card.soldOut")}</span>
            </button>
          </div>

          <ul className="pm-trust">
            <li><Truck size={15} /> {t("pp.delivery", { prep: handlingDays(site), days: deliveryDays(site) })}</li>
            <li><RotateCcw size={15} /> <a href="/pages/returns">{t("modal.short.returns")}</a></li>
            <li><Gift size={15} /> {t("modal.short.gift")}</li>
            <li><Truck size={15} /> {t("modal.short.shipping", { amount: formatPrice(site.free_shipping_threshold_cents) })}</li>
          </ul>

          <section className="pp-section">
            <h2>{t("modal.about")}</h2>
            {paragraphs.map((para, i) => (
              <p key={i}>{para}</p>
            ))}
            {details.length > 0 && (
              <dl className="pm-details">
                {details.map(([key, value]) => (
                  <div key={key}>
                    <dt>{t(key)}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </section>
          {/\bdudu\b/i.test(product.name) && (
            <p className="pm-note">
              <Info size={13} /> {t("modal.yierNote")}
            </p>
          )}
        </div>
      </div>

      {related.length > 0 && (
        <section className="pp-related">
          <h2 className="section-title">{t("pp.related")}</h2>
          <div className="product-grid">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
