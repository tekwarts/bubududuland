import { useCallback, useEffect, useMemo, useState } from "react";
import { fetchCategories, fetchCheckoutConfig, fetchProducts } from "./api/client";
import CartDrawer from "./components/CartDrawer";
import CheckoutResult from "./components/CheckoutResult";
import Footer from "./components/Footer";
import Hero from "./components/Hero";
import { FavoritesSlider, TabbedProducts, TrustColumns } from "./components/ShopSections";
import MoodFilterBar from "./components/MoodFilterBar";
import Navbar from "./components/Navbar";
import ProductCard from "./components/ProductCard";
import ProductModal from "./components/ProductModal";
import MeetCharacters from "./components/MeetCharacters";
import StoryChapters from "./components/StoryChapters";
import CharacterQuiz from "./components/CharacterQuiz";
import DropAlerts from "./components/DropAlerts";
import { variantFor } from "./utils/characters";
import { withVariant } from "./utils/variantPricing";
import AccountPage from "./components/AccountPage";
import LegalPage from "./components/LegalPage";
import MobileTabBar from "./components/MobileTabBar";
import { AuthProvider } from "./context/AuthContext";
import { CartProvider, useCart } from "./context/CartContext";
import { LocaleProvider, useLocale } from "./context/LocaleContext";

function Storefront({ page }) {
  const { toast, savedIds, syncWithCatalog } = useCart();
  const { t } = useLocale();
  const [products, setProducts] = useState([]);
  const [allProducts, setAllProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [checkoutMode, setCheckoutMode] = useState("demo");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [selectedCharacter, setSelectedCharacter] = useState("All");
  const [priceMax, setPriceMax] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState("featured");
  const [savedOnly, setSavedOnly] = useState(false);
  const [theme, setTheme] = useState("cuddle");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modalState, setModalState] = useState({ product: null, variant: null });

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  useEffect(() => {
    fetchCategories().then(setCategories).catch(() => {});
    fetchCheckoutConfig()
      .then((cfg) => setCheckoutMode(cfg.mode))
      .catch(() => {});
    fetchProducts()
      .then((all) => {
        syncWithCatalog(all);
        setAllProducts(all);
      })
      .catch(() => {});
  }, [syncWithCatalog]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchProducts({
      category: selectedCategory,
      q: searchQuery,
      sort: sortBy,
    })
      .then((data) => {
        if (active) {
          setProducts(data);
          setError("");
        }
      })
      .catch((err) => {
        if (active) setError(err.message || "Failed to load souvenirs");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedCategory, searchQuery, sortBy]);

  // Character and price filters run in the browser: each card then shows the
  // matching variant (e.g. the Pair) with its own price and photo.
  const visibleProducts = useMemo(() => {
    const savedSet = new Set(savedIds);
    return products
      .filter((p) => !savedOnly || savedSet.has(p.id))
      .map((p) => ({ product: p, variant: variantFor(p, selectedCharacter) }))
      .filter(({ variant }) => selectedCharacter === "All" || variant)
      .filter(({ product, variant }) => priceMax == null || withVariant(product, variant).price_cents <= priceMax);
  }, [products, savedOnly, savedIds, selectedCharacter, priceMax]);

  /** Apply a ready-made filter (gift guides, hero buttons) and jump to the shop. */
  const shopWith = useCallback(({ category = "All", character = "All", priceMax: max = null } = {}) => {
    setSelectedCategory(category);
    setSelectedCharacter(character);
    setPriceMax(max);
    setSearchQuery("");
    setSavedOnly(false);
    document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" });
  }, []);

  const openModal = useCallback((p, v) => setModalState({ product: p, variant: v || null }), []);
  const newArrivals = useMemo(() => {
    const rank = (p) => (p.badge === "New" ? 0 : p.badge === "Limited" ? 1 : 2);
    return [...allProducts].sort((a, b) => rank(a) - rank(b)).slice(0, 10);
  }, [allProducts]);
  const bestsellers = useMemo(() => {
    const rank = (p) => (p.badge === "Bestseller" ? 0 : p.badge === "Fan Favorite" ? 1 : 2);
    return [...allProducts].sort((a, b) => rank(a) - rank(b) || b.price_cents - a.price_cents).slice(0, 10);
  }, [allProducts]);

  const resetAllFilters = useCallback(() => {
    setSelectedCategory("All");
    setSelectedCharacter("All");
    setPriceMax(null);
    setSearchQuery("");
    setSortBy("featured");
    setSavedOnly(false);
  }, []);

  return (
    <>
      <Navbar
        theme={theme}
        onChangeTheme={setTheme}
        savedOnly={savedOnly}
        onToggleSavedOnly={() => setSavedOnly((v) => !v)}
      />
      {page === "account" ? (
        <AccountPage onOpenModal={(p, v) => setModalState({ product: p, variant: v })} />
      ) : page === "privacy" || page === "terms" ? (
        <LegalPage kind={page} />
      ) : (
      <>
      <CheckoutResult />
      <Hero onShop={shopWith} />
      <FavoritesSlider products={allProducts} onShop={shopWith} />
      <TabbedProducts
        id="new"
        tabs={[
          { key: "new", title: t("section.new"), products: newArrivals },
          { key: "loved", title: t("section.bestsellers"), products: bestsellers },
          { key: "boxes", title: t("cat.Blind Boxes"), products: allProducts.filter((p) => p.category === "Blind Boxes"), filters: { category: "Blind Boxes" } },
        ]}
        onViewAll={shopWith}
        onOpenModal={openModal}
      />
      <StoryChapters products={allProducts} onShop={shopWith} onOpenProduct={(p) => openModal(p, null)} />
      <MeetCharacters products={allProducts} onShop={shopWith} />
      <CharacterQuiz products={allProducts} onShop={shopWith} onOpenProduct={(p) => openModal(p, null)} />

      <main id="catalog" className="catalog-section">
        <div className="container">
          <div className="section-header">
            <div>
              <h2 className="section-title">{t("catalog.title")}</h2>
              <p className="section-subtitle">{t("catalog.subtitle")}</p>
            </div>
            <div className="showing-count">
              {t("catalog.showing", { count: visibleProducts.length })}
            </div>
          </div>

          <MoodFilterBar
            categories={categories}
            selectedCategory={selectedCategory}
            onSelectCategory={setSelectedCategory}
            selectedCharacter={selectedCharacter}
            onSelectCharacter={setSelectedCharacter}
            priceMax={priceMax}
            onTogglePriceMax={() => setPriceMax((v) => (v == null ? 3000 : null))}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            sortBy={sortBy}
            onSortChange={setSortBy}
            savedOnly={savedOnly}
            onToggleSavedOnly={() => setSavedOnly((v) => !v)}
            savedCount={savedIds.length}
            onResetAll={resetAllFilters}
          />

          {error && (
            <div style={{ padding: 20, background: "#fff5f5", borderRadius: 14, color: "#c92a2a", marginBottom: 20 }}>
              {t("catalog.error", { error })}
            </div>
          )}

          {loading ? (
            <div className="product-grid" aria-busy="true" aria-label="Loading souvenirs">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div key={idx} className="skeleton-card" />
              ))}
            </div>
          ) : visibleProducts.length === 0 ? (
            <div style={{ textAlign: "center", padding: "48px 0", color: "var(--cocoa-light)" }}>
              <p style={{ fontWeight: 700, fontSize: "1.1rem", marginBottom: 14 }}>
                {savedOnly ? t("catalog.noSaved") : t("catalog.noMatch")}
              </p>
              <button
                type="button"
                className="btn-secondary"
                onClick={resetAllFilters}
              >
                {t("catalog.reset")}
              </button>
            </div>
          ) : (
            <div className="product-grid">
              {visibleProducts.map(({ product, variant }) => (
                <ProductCard
                  key={`${product.id}-${variant?.id || "all"}`}
                  product={product}
                  preferredVariant={variant}
                  onOpenModal={(p, v) => setModalState({ product: p, variant: v })}
                />
              ))}
            </div>
          )}
        </div>
      </main>

      <TrustColumns />
      <DropAlerts />
      </>
      )}
      <Footer />

      <ProductModal
        product={modalState.product}
        initialVariant={modalState.variant}
        onClose={() => setModalState({ product: null, variant: null })}
      />
      <CartDrawer checkoutMode={checkoutMode} />
      <MobileTabBar page={page} savedOnly={savedOnly} onToggleSavedOnly={() => setSavedOnly((v) => !v)} />

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </>
  );
}

export default function App({ page = "shop" }) {
  return (
    <LocaleProvider>
      <AuthProvider>
        <CartProvider>
          <Storefront page={page} />
        </CartProvider>
      </AuthProvider>
    </LocaleProvider>
  );
}
