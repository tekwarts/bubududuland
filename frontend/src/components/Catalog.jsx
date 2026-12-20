import { useCallback, useMemo, useState } from "react";
import { useCart } from "../context/CartContext";
import { useCatalog } from "../context/CatalogContext";
import { useLocale } from "../context/LocaleContext";
import { variantFor } from "../utils/characters";
import { withVariant } from "../utils/variantPricing";
import MoodFilterBar from "./MoodFilterBar";
import ProductCard from "./ProductCard";

const EMPTY = { category: "All", character: "All", priceMax: null, q: "", sort: "featured" };

/** Filter state for a product grid (home catalog, collection pages). */
export function useCatalogFilters(initial = {}) {
  const [filters, setFilters] = useState({ ...EMPTY, ...initial });
  const set = useCallback((key, value) => setFilters((f) => ({ ...f, [key]: value })), []);
  const reset = useCallback(() => setFilters({ ...EMPTY, ...initial }), []); // eslint-disable-line react-hooks/exhaustive-deps
  return { filters, setFilters, set, reset };
}

function matchesQuery(p, needle) {
  const fields = [p.name, p.subtitle, p.description, p.category, ...Object.values(p.translations || {}).flatMap((t) => [t.name, t.description])];
  return fields.some((f) => (f || "").toLowerCase().includes(needle));
}

/** Product grid with the filter bar. ``baseFilter`` narrows the products (collection pages). */
export default function Catalog({ id = "catalog", title, subtitle, baseFilter, state, savedOnly = false, onToggleSavedOnly, headingLevel = 2 }) {
  const { products, categories, loading, error } = useCatalog();
  const { savedIds } = useCart();
  const { t } = useLocale();
  const { filters, set, reset } = state;
  const Heading = `h${headingLevel}`;

  const visible = useMemo(() => {
    const savedSet = new Set(savedIds);
    const needle = filters.q.trim().toLowerCase();
    let list = products
      .filter((p) => !baseFilter || baseFilter(p))
      .filter((p) => filters.category === "All" || p.category === filters.category)
      .filter((p) => !needle || matchesQuery(p, needle))
      .filter((p) => !savedOnly || savedSet.has(p.id));
    if (filters.sort === "price_asc") list = [...list].sort((a, b) => a.price_cents - b.price_cents);
    if (filters.sort === "price_desc") list = [...list].sort((a, b) => b.price_cents - a.price_cents);
    return list
      .map((p) => ({ product: p, variant: variantFor(p, filters.character) }))
      .filter(({ variant }) => filters.character === "All" || variant)
      .filter(({ product, variant }) => filters.priceMax == null || withVariant(product, variant).price_cents <= filters.priceMax);
  }, [products, baseFilter, filters, savedOnly, savedIds]);

  return (
    <section id={id} className="catalog-section">
      <div className="container">
        <div className="section-header">
          <div>
            <Heading className="section-title">{title}</Heading>
            {subtitle && <p className="section-subtitle">{subtitle}</p>}
          </div>
          <div className="showing-count">{t("catalog.showing", { count: visible.length })}</div>
        </div>

        <MoodFilterBar
          categories={baseFilter ? [] : categories}
          selectedCategory={filters.category}
          onSelectCategory={(v) => set("category", v)}
          selectedCharacter={filters.character}
          onSelectCharacter={(v) => set("character", v)}
          priceMax={filters.priceMax}
          onTogglePriceMax={() => set("priceMax", filters.priceMax == null ? 3000 : null)}
          searchQuery={filters.q}
          onSearchChange={(v) => set("q", v)}
          sortBy={filters.sort}
          onSortChange={(v) => set("sort", v)}
          savedOnly={savedOnly}
          onToggleSavedOnly={onToggleSavedOnly}
          savedCount={savedIds.length}
          onResetAll={reset}
        />

        {error && <div className="catalog-error">{t("catalog.error", { error })}</div>}

        {loading ? (
          <div className="product-grid" aria-busy="true">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div key={idx} className="skeleton-card" />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <div className="catalog-empty">
            <p>{savedOnly ? t("catalog.noSaved") : t("catalog.noMatch")}</p>
            <button type="button" className="btn-secondary" onClick={reset}>
              {t("catalog.reset")}
            </button>
          </div>
        ) : (
          <div className="product-grid">
            {visible.map(({ product, variant }, i) => (
              <ProductCard key={`${product.id}-${variant?.id || "all"}`} product={product} preferredVariant={variant} eager={i < 2} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
