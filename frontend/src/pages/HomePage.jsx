import { useCallback, useEffect, useMemo } from "react";
import { useLocation } from "react-router";
import CheckoutResult from "../components/CheckoutResult";
import Hero from "../components/Hero";
import { FavoritesSlider, TabbedProducts, TrustColumns } from "../components/ShopSections";
import StoryChapters from "../components/StoryChapters";
import MeetCharacters from "../components/MeetCharacters";
import CharacterQuiz from "../components/CharacterQuiz";
import DropAlerts from "../components/DropAlerts";
import Catalog, { useCatalogFilters } from "../components/Catalog";
import { useCatalog } from "../context/CatalogContext";
import { useLocale } from "../context/LocaleContext";
import { isPairProduct } from "../config/collections";
import { useSeo } from "../utils/seo";

export default function HomePage({ savedOnly, onToggleSavedOnly }) {
  const { t } = useLocale();
  const { products } = useCatalog();
  const state = useCatalogFilters();
  const { setFilters } = state;
  const location = useLocation();
  useSeo({ title: "Bubu & Dudu Land — Bubu & Dudu Plush, Blind Boxes & Gifts", path: "/" });

  // Old links like /#catalog keep working: scroll once the section exists.
  useEffect(() => {
    if (!location.hash) return undefined;
    let tries = 0;
    const timer = setInterval(() => {
      const el = document.getElementById(location.hash.slice(1));
      if (el || ++tries > 40) {
        clearInterval(timer);
        el?.scrollIntoView();
      }
    }, 100);
    return () => clearInterval(timer);
  }, [location.hash, location.key]);

  /** Apply a ready-made filter (gift guides, hero buttons) and jump to the shop. */
  const shopWith = useCallback(
    ({ category = "All", character = "All", priceMax = null } = {}) => {
      setFilters((f) => ({ ...f, category, character, priceMax, q: "" }));
      if (savedOnly) onToggleSavedOnly();
      document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" });
    },
    [setFilters, savedOnly, onToggleSavedOnly]
  );

  const newArrivals = useMemo(() => {
    const rank = (p) => (p.badge === "New" ? 0 : p.badge === "Limited" ? 1 : 2);
    return [...products].sort((a, b) => rank(a) - rank(b)).slice(0, 10);
  }, [products]);
  const pairProducts = useMemo(() => products.filter(isPairProduct).slice(0, 10), [products]);

  return (
    <>
      <CheckoutResult />
      <Hero onShop={shopWith} />
      <FavoritesSlider products={products} onShop={shopWith} />
      <TabbedProducts
        id="new"
        tabs={[
          { key: "new", title: t("section.new"), products: newArrivals },
          { key: "pairs", title: t("gifts.pairs.title"), products: pairProducts, filters: { character: "Pair" } },
          { key: "boxes", title: t("cat.Blind Boxes"), products: products.filter((p) => p.category === "Blind Boxes"), filters: { category: "Blind Boxes" } },
        ]}
        onViewAll={shopWith}
      />
      <StoryChapters products={products} onShop={shopWith} />
      <MeetCharacters products={products} onShop={shopWith} />
      <CharacterQuiz products={products} onShop={shopWith} />
      <Catalog
        title={t("catalog.title")}
        subtitle={t("catalog.subtitle")}
        state={state}
        savedOnly={savedOnly}
        onToggleSavedOnly={onToggleSavedOnly}
      />
      <TrustColumns />
      <DropAlerts />
    </>
  );
}
