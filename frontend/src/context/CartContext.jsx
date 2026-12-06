import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { PARK_ZONES } from "../data/parkZones";
import { useLocale } from "./LocaleContext";

const CartContext = createContext(null);
const STORAGE_KEY = "bubududuland_cart_v2";
const SAVED_KEY = "bubududuland_saved_v1";

function loadStoredCart() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        items: Array.isArray(parsed.items) ? parsed.items : [],
        giftNote: typeof parsed.giftNote === "string" ? parsed.giftNote : "",
        promoCode: typeof parsed.promoCode === "string" ? parsed.promoCode : "",
        promoDiscountPct: Number(parsed.promoDiscountPct) || 0,
      };
    }
    // Migrate v1 cart if present
    const legacy = localStorage.getItem("bubududuland_cart_v1");
    if (legacy) {
      return { items: JSON.parse(legacy) || [], giftNote: "", promoCode: "", promoDiscountPct: 0 };
    }
  } catch {
    // ignore corrupted localStorage
  }
  return { items: [], giftNote: "", promoCode: "", promoDiscountPct: 0 };
}

function loadSavedIds() {
  try {
    const raw = localStorage.getItem(SAVED_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function CartProvider({ children }) {
  const { t, localize } = useLocale();
  const initial = useMemo(loadStoredCart, []);
  const [items, setItems] = useState(initial.items);
  const [isOpen, setIsOpen] = useState(false);
  const [giftNote, setGiftNote] = useState(initial.giftNote);
  const [promoCode, setPromoCode] = useState(initial.promoCode);
  const [promoDiscountPct, setPromoDiscountPct] = useState(initial.promoDiscountPct);
  const [savedIds, setSavedIds] = useState(loadSavedIds);
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ items, giftNote, promoCode, promoDiscountPct })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [items, giftNote, promoCode, promoDiscountPct]);

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_KEY, JSON.stringify(savedIds));
    } catch {
      // ignore storage quota errors
    }
  }, [savedIds]);

  const showToast = useCallback((message) => {
    setToast(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 2600);
  }, []);

  const distinctLands = useMemo(() => {
    const lands = new Set();
    items.forEach((entry) => {
      if (entry.product?.land) lands.add(entry.product.land);
    });
    return lands;
  }, [items]);

  const passportComplete = distinctLands.size >= PARK_ZONES.length;

  // Keep GRANDTOUR20 consistent with bag contents
  useEffect(() => {
    if (promoCode === "GRANDTOUR20" && !passportComplete) {
      setPromoCode("");
      setPromoDiscountPct(0);
      showToast(t("toast.grandRemoved"));
    }
  }, [promoCode, passportComplete, showToast, t]);

  const addItem = useCallback(
    (product, variant, quantity = 1) => {
      setItems((prev) => {
        const idx = prev.findIndex(
          (entry) => entry.product.id === product.id && entry.variant.id === variant.id
        );
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = { ...next[idx], quantity: Math.min(20, next[idx].quantity + quantity) };
          return next;
        }
        return [...prev, { product, variant, quantity }];
      });
      showToast(t("toast.added", { name: localize(product).name }));
    },
    [showToast, t, localize]
  );

  const updateQuantity = useCallback((productId, variantId, quantity) => {
    if (quantity <= 0) {
      setItems((prev) =>
        prev.filter((entry) => !(entry.product.id === productId && entry.variant.id === variantId))
      );
      return;
    }
    setItems((prev) =>
      prev.map((entry) =>
        entry.product.id === productId && entry.variant.id === variantId
          ? { ...entry, quantity: Math.min(20, quantity) }
          : entry
      )
    );
  }, []);

  const removeItem = useCallback((productId, variantId) => {
    setItems((prev) =>
      prev.filter((entry) => !(entry.product.id === productId && entry.variant.id === variantId))
    );
  }, []);

  // Refresh saved cart lines with the live catalog (admin may have changed
  // prices, variants, or removed an item since the cart was saved).
  const syncWithCatalog = useCallback((catalog) => {
    const byId = new Map(catalog.map((p) => [p.id, p]));
    setItems((prev) =>
      prev.flatMap((entry) => {
        const product = byId.get(entry.product.id);
        const variant = product?.variants.find((v) => v.id === entry.variant.id);
        return product && variant ? [{ ...entry, product, variant }] : [];
      })
    );
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
    setGiftNote("");
    setPromoCode("");
    setPromoDiscountPct(0);
  }, []);

  const clearPromo = useCallback(() => {
    setPromoCode("");
    setPromoDiscountPct(0);
  }, []);

  const toggleSaved = useCallback(
    (product) => {
      const exists = savedIds.includes(product.id);
      setSavedIds((prev) =>
        prev.includes(product.id) ? prev.filter((id) => id !== product.id) : [...prev, product.id]
      );
      const name = localize(product).name;
      showToast(exists ? t("toast.unsaved", { name }) : t("toast.saved", { name }));
    },
    [savedIds, showToast, t, localize]
  );

  const totals = useMemo(() => {
    const itemCount = items.reduce((sum, entry) => sum + entry.quantity, 0);
    const subtotalCents = items.reduce(
      (sum, entry) => sum + entry.product.price_cents * entry.quantity,
      0
    );
    const discountCents = Math.floor((subtotalCents * promoDiscountPct) / 100);
    const afterDiscount = Math.max(0, subtotalCents - discountCents);
    const freeShippingThreshold = 5000;
    const shippingCents = afterDiscount === 0 || afterDiscount >= freeShippingThreshold ? 0 : 499;
    const totalCents = afterDiscount + shippingCents;
    const freeShippingProgress = Math.min(
      100,
      Math.round((afterDiscount / freeShippingThreshold) * 100)
    );
    const remainingForFreeShipping = Math.max(0, freeShippingThreshold - afterDiscount);

    return {
      itemCount,
      subtotalCents,
      discountCents,
      shippingCents,
      totalCents,
      freeShippingProgress,
      remainingForFreeShipping,
    };
  }, [items, promoDiscountPct]);

  return (
    <CartContext.Provider
      value={{
        items,
        isOpen,
        setIsOpen,
        giftNote,
        setGiftNote,
        promoCode,
        setPromoCode,
        promoDiscountPct,
        setPromoDiscountPct,
        clearPromo,
        savedIds,
        toggleSaved,
        distinctLands,
        passportComplete,
        toast,
        showToast,
        addItem,
        updateQuantity,
        removeItem,
        clearCart,
        syncWithCatalog,
        totals,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}
