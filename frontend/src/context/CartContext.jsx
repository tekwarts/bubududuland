import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { accountApi } from "../api/client";
import { PARK_ZONES } from "../data/parkZones";
import { useOptionalAuth } from "./AuthContext";
import { useLocale } from "./LocaleContext";
import { withVariant } from "../utils/variantPricing";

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

/** Most a shopper can put in the bag: 20, or fewer if stock is tracked. */
export function maxQuantity(variant) {
  return variant?.stock == null ? 20 : Math.max(0, Math.min(20, variant.stock));
}

export function CartProvider({ children }) {
  const { t, localize, exactCurrency, pricing, formatAmount, formatPrice } = useLocale();
  const initial = useMemo(loadStoredCart, []);
  const [items, setItems] = useState(initial.items);
  const [isOpen, setIsOpen] = useState(false);
  const [giftNote, setGiftNote] = useState(initial.giftNote);
  const [promoCode, setPromoCode] = useState(initial.promoCode);
  const [promoDiscountPct, setPromoDiscountPct] = useState(initial.promoDiscountPct);
  const [savedIds, setSavedIds] = useState(loadSavedIds);
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);
  const { user } = useOptionalAuth();
  // Which signed-in user the saved list has been merged with (null = not yet).
  const [savedSyncedFor, setSavedSyncedFor] = useState(null);
  const savedIdsRef = useRef(savedIds);
  savedIdsRef.current = savedIds;

  // On sign-in: merge this device's saved keepsakes into the account, then adopt the union.
  useEffect(() => {
    if (!user) {
      setSavedSyncedFor(null);
      return undefined;
    }
    let active = true;
    accountApi
      .saveSaved(savedIdsRef.current, "merge")
      .then((res) => {
        if (!active) return;
        setSavedIds(res.product_ids);
        setSavedSyncedFor(user.id);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user]);

  // After that, every heart/unheart is pushed to the account (debounced).
  useEffect(() => {
    if (!user || savedSyncedFor !== user.id) return undefined;
    const timer = setTimeout(() => {
      accountApi.saveSaved(savedIds, "replace").catch(() => {});
    }, 600);
    return () => clearTimeout(timer);
  }, [savedIds, user, savedSyncedFor]);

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
      const cap = maxQuantity(variant);
      setItems((prev) => {
        const idx = prev.findIndex(
          (entry) => entry.product.id === product.id && entry.variant.id === variant.id
        );
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = { ...next[idx], quantity: Math.min(cap, next[idx].quantity + quantity) };
          return next;
        }
        return [...prev, { product, variant, quantity: Math.min(cap, quantity) }];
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
          ? { ...entry, quantity: Math.min(maxQuantity(entry.variant), quantity) }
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
        if (!product || !variant) return [];
        const quantity = Math.min(entry.quantity, maxQuantity(variant));
        return quantity > 0 ? [{ ...entry, product, variant, quantity }] : [];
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

  // Mirrors backend app/pricing.py: charge in the visitor's currency only when
  // every item has an exact local price for it, otherwise charge USD.
  const chargeCurrency =
    exactCurrency && items.length > 0 && items.every((e) => e.product.prices?.[exactCurrency] != null)
      ? exactCurrency
      : "USD";

  const unitAmount = useCallback(
    (product, variant) => {
      const priced = withVariant(product, variant);
      return chargeCurrency === "USD" ? priced.price_cents : priced.prices[chargeCurrency];
    },
    [chargeCurrency]
  );

  /** Format an amount in the bag's charge currency (USD amounts show converted). */
  const formatCharge = useCallback(
    (amount) => (chargeCurrency === "USD" ? formatPrice(amount) : formatAmount(amount, chargeCurrency)),
    [chargeCurrency, formatAmount, formatPrice]
  );

  const totals = useMemo(() => {
    const itemCount = items.reduce((sum, entry) => sum + entry.quantity, 0);
    const subtotalCents = items.reduce((sum, entry) => sum + unitAmount(entry.product, entry.variant) * entry.quantity, 0);
    const subtotalUsdCents = items.reduce((sum, entry) => sum + withVariant(entry.product, entry.variant).price_cents * entry.quantity, 0);
    const discountCents = Math.floor((subtotalCents * promoDiscountPct) / 100);
    const afterDiscount = Math.max(0, subtotalCents - discountCents);
    const afterDiscountUsd = Math.max(0, subtotalUsdCents - Math.floor((subtotalUsdCents * promoDiscountPct) / 100));
    const freeShippingThreshold = pricing.freeShippingUsdCents;
    const freeShipping = afterDiscountUsd === 0 || afterDiscountUsd >= freeShippingThreshold;
    const shippingCents = freeShipping ? 0 : pricing.shippingFees[chargeCurrency] ?? 499;
    const totalCents = afterDiscount + shippingCents;
    const freeShippingProgress = Math.min(100, Math.round((afterDiscountUsd / freeShippingThreshold) * 100));
    // Remaining is in USD cents; shown converted via formatPrice.
    const remainingForFreeShipping = Math.max(0, freeShippingThreshold - afterDiscountUsd);

    return {
      itemCount,
      subtotalCents,
      subtotalUsdCents,
      discountCents,
      shippingCents,
      totalCents,
      freeShippingProgress,
      remainingForFreeShipping,
    };
  }, [items, promoDiscountPct, unitAmount, pricing, chargeCurrency]);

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
        chargeCurrency,
        unitAmount,
        formatCharge,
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
