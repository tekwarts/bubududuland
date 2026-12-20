import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { fetchCheckoutConfig, fetchProducts } from "../api/client";
import { useCart } from "./CartContext";

/** The whole (small) catalog, fetched once per page load and shared by every route. */
const CatalogContext = createContext(null);

export function CatalogProvider({ children }) {
  const { syncWithCatalog } = useCart();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [checkoutMode, setCheckoutMode] = useState("demo");

  useEffect(() => {
    fetchCheckoutConfig()
      .then((cfg) => setCheckoutMode(cfg.mode))
      .catch(() => {});
    fetchProducts()
      .then((all) => {
        syncWithCatalog(all);
        setProducts(all);
        setError("");
      })
      .catch((err) => setError(err.message || "Failed to load products"))
      .finally(() => setLoading(false));
  }, [syncWithCatalog]);

  const categories = useMemo(() => [...new Set(products.map((p) => p.category))], [products]);
  const value = useMemo(
    () => ({ products, categories, loading, error, checkoutMode }),
    [products, categories, loading, error, checkoutMode]
  );
  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>;
}

export const useCatalog = () => useContext(CatalogContext);
