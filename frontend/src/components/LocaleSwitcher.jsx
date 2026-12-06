import { useEffect, useRef, useState } from "react";
import { Globe } from "lucide-react";
import { useLocale } from "../context/LocaleContext";
import { LANGUAGES } from "../i18n/translations";

export default function LocaleSwitcher() {
  const { language, setLanguage, currency, setCurrency, currencies, detected, t } = useLocale();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const current = LANGUAGES.find((l) => l.code === language) || LANGUAGES[0];

  return (
    <div className="locale-switcher" ref={ref}>
      <button
        type="button"
        className="locale-btn"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        title={`${t("locale.language")} / ${t("locale.currency")}`}
      >
        <Globe size={15} />
        <span>{current.code.toUpperCase()}</span>
        <span className="locale-btn-sep">·</span>
        <span>{currency}</span>
      </button>

      {open && (
        <div className="locale-popover" role="dialog" aria-label={t("locale.language")}>
          <div className="locale-section-label">{t("locale.language")}</div>
          <div className="locale-lang-grid">
            {LANGUAGES.map((l) => (
              <button
                key={l.code}
                type="button"
                className={`pill-btn ${l.code === language ? "active" : ""}`}
                aria-pressed={l.code === language}
                onClick={() => setLanguage(l.code)}
              >
                <span aria-hidden="true">{l.flag}</span> {l.label}
              </button>
            ))}
          </div>

          <label className="locale-section-label" htmlFor="currency-select">
            {t("locale.currency")}
          </label>
          <select
            id="currency-select"
            className="locale-select"
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
          >
            {currencies.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          {detected && (
            <p className="locale-note">{t("locale.detected", { country: detected.country })}</p>
          )}
          {currency !== "USD" && (
            <p className="locale-note">{t("locale.estimate", { currency })}</p>
          )}
        </div>
      )}
    </div>
  );
}
