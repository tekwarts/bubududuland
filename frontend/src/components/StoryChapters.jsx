import { useLocale } from "../context/LocaleContext";

/**
 * "Their story, in chapters": a scrapbook wall of tilted polaroids held up
 * with washi tape and handwritten captions. Each chapter is a kind of moment
 * between Bubu & Dudu, and a collection to shop.
 */
export const CHAPTERS = [
  { key: "hugs", match: (p) => ["Plushies", "Plush Charms"].includes(p.category), filters: { category: "Plush Charms" } },
  { key: "surprises", match: (p) => p.category === "Blind Boxes", filters: { category: "Blind Boxes" } },
  { key: "adventures", match: (p) => p.category === "Bags & Apparel", filters: { category: "Bags & Apparel" } },
  { key: "home", match: (p) => p.category === "Home & Desk", filters: { category: "Home & Desk" } },
  { key: "little", match: (p) => p.price_cents <= 3000, filters: { priceMax: 3000 } },
  { key: "keepsakes", match: (p) => p.category === "Pins & Keychains", filters: { category: "Pins & Keychains" } },
];

const TILTS = [-2.2, 1.6, -1, 2.4, -1.8, 1.2];
const TAPES = ["#f7c8d5", "#fde9a9", "#cfe7d6", "#d8d4f5", "#ffd9c2", "#f7c8d5"];

export default function StoryChapters({ products, onShop }) {
  const { t, formatPrice } = useLocale();
  const used = new Set();
  const cards = CHAPTERS.map((ch) => {
    const items = products.filter(ch.match);
    const cover = items.find((p) => !used.has(p.id)) || items[0];
    if (cover) used.add(cover.id);
    return { ...ch, cover, count: items.length };
  }).filter((c) => c.cover);

  return (
    <section id="gifts" className="pb-section pb-scrapbook">
      <div className="pb-page">
        <h2 className="pb-title pb-title-center">{t("chapters.title")} ♡</h2>
        <p className="pb-subtitle">{t("chapters.subtitle")}</p>
        <div className="pb-scrap-grid">
          {cards.map((c, i) => (
            <button
              key={c.key}
              type="button"
              className="pb-polaroid"
              style={{ "--tilt": `${TILTS[i % TILTS.length]}deg`, "--tape": TAPES[i % TAPES.length] }}
              onClick={() => onShop(c.filters)}
            >
              <span className="pb-tape" aria-hidden="true" />
              <span className="pb-polaroid-img">
                <img src={c.cover.images?.[1] || c.cover.image_url} alt={c.cover.name} loading="lazy" />
              </span>
              <span className="pb-polaroid-caption">
                <span className="pb-hand pb-polaroid-title">
                  {t(`chapters.${c.key}.title`, { amount: formatPrice(3000) })}
                </span>
                <span className="pb-polaroid-story">{t(`chapters.${c.key}.story`)}</span>
                <span className="pb-polaroid-cta">{t("chapters.shopN", { count: c.count })} →</span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
