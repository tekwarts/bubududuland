import { useState } from "react";
import { Gift, Lock, RotateCcw, Truck } from "lucide-react";
import { Link } from "react-router";
import { useLocale } from "../context/LocaleContext";
import { collectionForCategory } from "../config/collections";
import { deliveryDays, handlingDays, useSiteSettings } from "../context/useSiteSettings";
import { hasPair, variantFor } from "../utils/characters";
import ProductCard from "./ProductCard";
import Slider from "./Slider";

function photoForCharacter(products, character) {
  for (const p of products) {
    const v = variantFor(p, character);
    if (v?.image_url) return v.image_url;
  }
  return null;
}

/** "Find your favourites ♡": characters and categories as photo tiles. */
export function FavoritesSlider({ products, onShop }) {
  const { t, categoryName, formatPrice } = useLocale();
  const byCat = (c) => products.find((p) => p.category === c);
  const tiles = [
    { key: "bubu", label: "Bubu", img: photoForCharacter(products, "Bubu"), filters: { character: "Bubu" } },
    { key: "dudu", label: "Dudu", img: photoForCharacter(products, "Dudu"), filters: { character: "Dudu" } },
    { key: "pair", label: t("character.Pair"), img: products.find(hasPair)?.image_url, href: "/collections/pairs" },
    ...["Blind Boxes", "Plush Charms", "Plushies", "Bags & Apparel", "Home & Desk", "Pins & Keychains"].map((c) => ({
      key: c,
      label: categoryName(c),
      img: byCat(c)?.image_url,
      href: `/collections/${collectionForCategory(c)?.slug}`,
    })),
    {
      key: "under",
      label: t("filter.under", { amount: formatPrice(3000) }),
      img: products.find((p) => p.price_cents <= 3000)?.image_url,
      href: "/collections/under-30",
    },
  ].filter((tile) => tile.img);

  return (
    <section className="pb-section" id="favorites">
      <div className="pb-page">
        <h2 className="pb-title pb-title-center">{t("fav.title")} ♡</h2>
        <Slider label={t("fav.title")} className="pb-fav-slider pb-round">
          {tiles.map((tile) => {
            const inner = (
              <>
                <span className="pb-fav-img">
                  <img src={tile.img} alt={tile.label} loading="lazy" />
                </span>
                <span className="pb-fav-label">
                  {tile.label} <span aria-hidden="true">→</span>
                </span>
              </>
            );
            return tile.href ? (
              <Link key={tile.key} to={tile.href} role="listitem" className="pb-fav">
                {inner}
              </Link>
            ) : (
              <button key={tile.key} type="button" role="listitem" className="pb-fav" onClick={() => onShop(tile.filters)}>
                {inner}
              </button>
            );
          })}
        </Slider>
      </div>
    </section>
  );
}

/** A titled product carousel with "View all". */
export function ProductCarousel({ id, title, products, onViewAll }) {
  const { t } = useLocale();
  if (!products.length) return null;
  return (
    <section className="pb-section" id={id}>
      <div className="pb-page">
        <div className="pb-head">
          <h2 className="pb-title">{title} ♡</h2>
          <button type="button" className="pb-link" onClick={onViewAll}>
            {t("section.viewAll")}
          </button>
        </div>
        <Slider label={title} className="pb-product-slider">
          {products.map((p) => (
            <div key={p.id} role="listitem" className="pb-product-slide">
              <ProductCard product={p} />
            </div>
          ))}
        </Slider>
      </div>
    </section>
  );
}

/** Four reassurance columns, boutique "multicolumn" style. */
export function TrustColumns() {
  const { t, formatPrice } = useLocale();
  const site = useSiteSettings();
  const cols = [
    { icon: Truck, title: t("trust.ship.title"), desc: t("trust.ship.desc", { prep: handlingDays(site), days: deliveryDays(site), amount: formatPrice(site.free_shipping_threshold_cents) }) },
    { icon: RotateCcw, title: t("trust.returns.title"), desc: t("trust.returns.desc", { days: site.return_days }) },
    { icon: Gift, title: t("trust.gift.title"), desc: t("trust.gift.desc") },
    { icon: Lock, title: t("trust.secure.title"), desc: t("trust.secure.desc") },
  ];
  return (
    <section className="pb-section pb-trust">
      <div className="pb-page pb-trust-grid">
        {cols.map(({ icon: Icon, title, desc }) => (
          <div key={title} className="pb-trust-col">
            <Icon size={26} strokeWidth={1.5} />
            <h3>{title}</h3>
            <p>{desc}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

/** One product slider with tabs ("New arrivals" / "Most loved" / ...). */
export function TabbedProducts({ id, tabs, onViewAll }) {
  const { t } = useLocale();
  const ready = tabs.filter((tab) => tab.products.length);
  const [active, setActive] = useState(0);
  if (!ready.length) return null;
  const current = ready[Math.min(active, ready.length - 1)];
  return (
    <section className="pb-section" id={id}>
      <div className="pb-page">
        <div className="pb-tabs-head">
          <div className="pb-tabs" role="tablist">
            {ready.map((tab, i) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={tab === current}
                className={tab === current ? "active" : ""}
                onClick={() => setActive(i)}
              >
                {tab.title}
              </button>
            ))}
          </div>
          <button type="button" className="pb-link" onClick={() => onViewAll(current.filters || {})}>
            {t("section.viewAll")}
          </button>
        </div>
        <Slider key={current.key} label={current.title} className="pb-product-slider">
          {current.products.map((p) => (
            <div key={p.id} role="listitem" className="pb-product-slide">
              <ProductCard product={p} />
            </div>
          ))}
        </Slider>
      </div>
    </section>
  );
}
