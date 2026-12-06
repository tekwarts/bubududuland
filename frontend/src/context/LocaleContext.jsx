import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { fetchLocale } from "../api/client";
import { LANGUAGES, TRANSLATIONS } from "../i18n/translations";

const LocaleContext = createContext(null);
const PREF_KEY = "bubududuland_locale_v1";

// Used until /api/locale answers (and if the backend is unreachable).
const DEFAULT_RATES = { USD: 1 };
const SUPPORTED_LANGS = LANGUAGES.map((l) => l.code);
const INTL_LOCALE = { en: "en-US", de: "de-DE", fr: "fr-FR", es: "es-ES" };
// Currencies conventionally shown without minor units.
const ZERO_DECIMAL = new Set(["JPY", "KRW", "TWD"]);

function readPrefs() {
  try {
    const parsed = JSON.parse(localStorage.getItem(PREF_KEY) || "{}");
    return typeof parsed === "object" && parsed ? parsed : {};
  } catch {
    return {};
  }
}

function writePrefs(prefs) {
  try {
    localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
  } catch {
    // storage unavailable — preferences just won't persist
  }
}

function browserLanguage() {
  const code = (navigator.language || "en").slice(0, 2).toLowerCase();
  return SUPPORTED_LANGS.includes(code) ? code : "en";
}

export function interpolate(template, vars) {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_, key) => (key in vars ? String(vars[key]) : `{${key}}`));
}

export function LocaleProvider({ children }) {
  const prefs = useMemo(readPrefs, []);
  const [language, setLanguageState] = useState(
    SUPPORTED_LANGS.includes(prefs.language) ? prefs.language : browserLanguage()
  );
  const [currency, setCurrencyState] = useState(prefs.currency || "USD");
  const [rates, setRates] = useState(DEFAULT_RATES);
  const [detected, setDetected] = useState(null);

  useEffect(() => {
    let active = true;
    fetchLocale()
      .then((info) => {
        if (!active) return;
        setRates(info.rates || DEFAULT_RATES);
        setDetected(info);
        // Only auto-apply detection when the visitor hasn't chosen manually.
        const stored = readPrefs();
        if (!stored.currency && info.rates?.[info.currency]) setCurrencyState(info.currency);
        if (!stored.language && SUPPORTED_LANGS.includes(info.language)) setLanguageState(info.language);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const setLanguage = useCallback((code) => {
    setLanguageState(code);
    writePrefs({ ...readPrefs(), language: code });
  }, []);

  const setCurrency = useCallback((code) => {
    setCurrencyState(code);
    writePrefs({ ...readPrefs(), currency: code });
  }, []);

  const t = useCallback(
    (key, vars) => {
      const template = TRANSLATIONS[language]?.[key] ?? TRANSLATIONS.en[key] ?? key;
      return interpolate(template, vars);
    },
    [language]
  );

  const activeCurrency = rates[currency] ? currency : "USD";
  const intlLocale = INTL_LOCALE[language] || "en-US";

  const formatMoney = useCallback(
    (amount, code) => {
      const digits = ZERO_DECIMAL.has(code) ? 0 : 2;
      try {
        return new Intl.NumberFormat(intlLocale, {
          style: "currency",
          currency: code,
          minimumFractionDigits: digits,
          maximumFractionDigits: digits,
        }).format(amount);
      } catch {
        return `${code} ${amount.toFixed(digits)}`;
      }
    },
    [intlLocale]
  );

  /** Format a USD-cents amount in the visitor's display currency. */
  const formatPrice = useCallback(
    (usdCents) => formatMoney((Number(usdCents || 0) / 100) * (rates[activeCurrency] || 1), activeCurrency),
    [formatMoney, rates, activeCurrency]
  );

  /** Format a USD-cents amount in USD (what Stripe actually charges). */
  const formatUsdLocal = useCallback(
    (usdCents) => formatMoney(Number(usdCents || 0) / 100, "USD"),
    [formatMoney]
  );

  /** Product copy in the current language, falling back to the default text. */
  const localize = useCallback(
    (product) => {
      if (!product) return product;
      const tr = product.translations?.[language] || {};
      return {
        name: tr.name || product.name,
        subtitle: tr.subtitle || product.subtitle,
        description: tr.description || product.description,
      };
    },
    [language]
  );

  const landName = useCallback((land) => t(`land.${land}`), [t]);
  const moodName = useCallback((mood) => t(`mood.${mood}`), [t]);
  const categoryName = useCallback(
    (cat) => {
      const key = `cat.${cat}`;
      const val = t(key);
      return val === key ? cat : val;
    },
    [t]
  );

  const value = useMemo(
    () => ({
      language,
      setLanguage,
      currency: activeCurrency,
      setCurrency,
      currencies: Object.keys(rates),
      rates,
      detected,
      isUsd: activeCurrency === "USD",
      t,
      formatPrice,
      formatUsd: formatUsdLocal,
      localize,
      landName,
      moodName,
      categoryName,
    }),
    [
      language, setLanguage, activeCurrency, setCurrency, rates, detected, t,
      formatPrice, formatUsdLocal, localize, landName, moodName, categoryName,
    ]
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error("useLocale must be used within LocaleProvider");
  return ctx;
}
