import { useEffect, useState } from "react";

// Shop settings from /api/site (shipping countries, delivery window, low-stock display…).
// Fetched once per page load and shared by every component.
export const DEFAULT_SITE_SETTINGS = {
  shipping_countries: [],
  shipping_countries_provisional: true,
  delivery_days_min: 10,
  delivery_days_max: 20,
  free_shipping_threshold_cents: 5000,
  duties_included_default: false,
  duties_included_countries: {},
  show_low_stock: false,
  low_stock_threshold: 5,
  return_days: 14,
  announcement: null,
};

let cached = null;
let pending = null;

function load() {
  if (!pending) {
    pending = fetch("/api/site")
      .then((r) => (r.ok ? r.json() : {}))
      .then((data) => (cached = { ...DEFAULT_SITE_SETTINGS, ...data }))
      .catch(() => (cached = DEFAULT_SITE_SETTINGS));
  }
  return pending;
}

export function useSiteSettings() {
  const [settings, setSettings] = useState(cached || DEFAULT_SITE_SETTINGS);
  useEffect(() => {
    let alive = true;
    load().then((s) => alive && setSettings(s));
    return () => {
      alive = false;
    };
  }, []);
  return settings;
}

/** "10–20" */
export const deliveryDays = (s) => `${s.delivery_days_min}–${s.delivery_days_max}`;

/** "Ships to N countries" once the list is final, otherwise "Ships internationally". */
export function shipsToLabel(s, t) {
  const n = s.shipping_countries?.length || 0;
  return !s.shipping_countries_provisional && n ? `Ships to ${n} countries` : t("trust.ships.intl");
}
