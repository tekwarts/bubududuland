import { useCallback, useEffect, useMemo, useState } from "react";
import { fetchCategories, fetchCheckoutConfig, fetchProducts } from "./api/client";
import BundleBanner from "./components/BundleBanner";
import CartDrawer from "./components/CartDrawer";
import CheckoutResult from "./components/CheckoutResult";
import Footer from "./components/Footer";
import Hero from "./components/Hero";
import MoodFilterBar from "./components/MoodFilterBar";
import Navbar from "./components/Navbar";
import ProductCard from "./components/ProductCard";
import ProductModal from "./components/ProductModal";
import VisitorPassport from "./components/VisitorPassport";
import { CartProvider, useCart } from "./context/CartContext";

function Storefront() {
  const { toast, savedIds } = useCart();
  const [products, setProducts] = useState([]);
  const [giftBoxProduct, setGiftBoxProduct] = useState(null);
  const [categories, setCategories] = useState([]);
  const [checkoutMode, setCheckoutMode] = useState("demo");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [selectedLand, setSelectedLand] = useState("All");
  const [selectedMood, setSelectedMood] = useState("All");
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
        const box = all.find((p) => p.slug === "couples-gift-box") || null;
        setGiftBoxProduct(box);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchProducts({
      category: selectedCategory,
      land: selectedLand,
      mood: selectedMood,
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
  }, [selectedCategory, selectedLand, selectedMood, searchQuery, sortBy]);

  const visibleProducts = useMemo(() => {
    if (!savedOnly) return products;
    const savedSet = new Set(savedIds);
    return products.filter((p) => savedSet.has(p.id));
  }, [products, savedOnly, savedIds]);

  const resetAllFilters = useCallback(() => {
    setSelectedCategory("All");
    setSelectedLand("All");
    setSelectedMood("All");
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
      <CheckoutResult />
      <Hero theme={theme} onChangeTheme={setTheme} onSelectLand={setSelectedLand} />

      <main id="catalog" className="catalog-section">
        <div className="container">
          <div className="section-header">
            <div>
              <h2 className="section-title">Park Souvenir Gift Shops</h2>
              <p className="section-subtitle">
                Browse keepsakes from all 5 lands of Bubu &amp; Dudu Land — every order ships in pastel gift wrapping.
              </p>
            </div>
            <div style={{ fontSize: "0.88rem", fontWeight: 700, color: "var(--cocoa-light)" }}>
              Showing {visibleProducts.length} souvenir{visibleProducts.length === 1 ? "" : "s"}
            </div>
          </div>

          <VisitorPassport onSelectLand={setSelectedLand} onSelectTheme={setTheme} />

          <MoodFilterBar
            categories={categories}
            selectedCategory={selectedCategory}
            onSelectCategory={setSelectedCategory}
            selectedLand={selectedLand}
            onSelectLand={setSelectedLand}
            selectedMood={selectedMood}
            onSelectMood={setSelectedMood}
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
              {error} — make sure the FastAPI backend is running on port 8000.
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
                {savedOnly
                  ? "No saved keepsakes match your current filters."
                  : "No souvenirs match that filter."}
              </p>
              <button
                type="button"
                className="btn-secondary"
                onClick={resetAllFilters}
              >
                Reset Park Filters
              </button>
            </div>
          ) : (
            <div className="product-grid">
              {visibleProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  onOpenModal={(p, v) => setModalState({ product: p, variant: v })}
                />
              ))}
            </div>
          )}
        </div>
      </main>

      <BundleBanner giftBoxProduct={giftBoxProduct} />
      <Footer />

      <ProductModal
        product={modalState.product}
        initialVariant={modalState.variant}
        onClose={() => setModalState({ product: null, variant: null })}
        onSelectLand={setSelectedLand}
      />
      <CartDrawer checkoutMode={checkoutMode} />

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <CartProvider>
      <Storefront />
    </CartProvider>
  );
}
