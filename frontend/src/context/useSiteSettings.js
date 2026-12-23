import { useEffect, useState } from "react";
import shippingRules from "../../../config/shipping.json";

// Shop settings from /api/site (shipping countries, delivery window, low-stock display…).
// Fetched once per page load and shared by every component.
export const DEFAULT_SITE_SETTINGS = {
  shipping_countries: shippingRules.countries,
  shipping_countries_provisional: false,
  handling_days_min: 3,
  handling_days_max: 7,
  delivery_days_min: 10,
  delivery_days_max: 20,
  free_shipping_threshold_cents: 5000,
  duties_included_default: false,
  duties_included_countries: { US: true },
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

/** Business days to pack: "3–7" */
export const handlingDays = (s) => `${s.handling_days_min}–${s.handling_days_max}`;

/** Days in transit: "10–20" */
export const deliveryDays = (s) => `${s.delivery_days_min}–${s.delivery_days_max}`;

/** The dated notice (e.g. Valentine's cut-off) until the end of its last day in Toronto, else null. */
export function activeAnnouncement(s, language, now = new Date()) {
  const a = s.announcement;
  if (!a?.enabled) return null;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto" }).format(now); // YYYY-MM-DD
  if (a.deadline && today > a.deadline) return null;
  return a.text?.[language] || a.text?.en || null;
}
