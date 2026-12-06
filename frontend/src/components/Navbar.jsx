import { Heart, ShoppingBag } from "lucide-react";
import { useCart } from "../context/CartContext";
import { useLocale } from "../context/LocaleContext";
import { PARK_ZONES, ZONE_BY_ID } from "../data/parkZones";
import LocaleSwitcher from "./LocaleSwitcher";

export default function Navbar({ theme, onChangeTheme, savedOnly, onToggleSavedOnly }) {
  const { setIsOpen, totals, savedIds } = useCart();
  const { t, formatPrice } = useLocale();
  const activeTheme = ZONE_BY_ID[theme] || PARK_ZONES[0];

  const handleSavedClick = () => {
    onToggleSavedOnly();
    document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <>
      <div className="announcement-bar">
        <span className="announce-heart" aria-hidden="true">♥</span>
        {t("announce", { amount: formatPrice(5000) })}
        <span className="announce-heart" aria-hidden="true">♥</span>
      </div>
      <header className="navbar">
        <div className="navbar-inner">
          <a href="#top" className="brand">
            <span className="brand-avatar-wrap">
              <img src={activeTheme.image} alt="Bubu and Dudu mascot" className="brand-avatar" />
            </span>
            <div>
              <div className="brand-title font-display">
                Bubu <span className="brand-amp">&amp;</span> Dudu Land
              </div>
              <div className="brand-sub">{t("brand.sub")}</div>
            </div>
          </a>

          <nav className="nav-links" aria-label="Main navigation">
            <a href="#catalog" className="nav-link">{t("nav.souvenirs")}</a>
            <a href="#bundle" className="nav-link">{t("nav.bundle")}</a>
            <a href="#story" className="nav-link">{t("nav.story")}</a>
          </nav>

          <div className="nav-actions">
            <div className="theme-pills" role="group" aria-label="Bubu and Dudu Park Theme">
              {PARK_ZONES.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  title={`${opt.themeLabel} (${t(`land.${opt.land}`)})`}
                  aria-label={t("nav.themeSwitch", { name: opt.themeLabel })}
                  aria-pressed={theme === opt.id}
                  className={`theme-dot-btn ${theme === opt.id ? "active" : ""}`}
                  onClick={() => onChangeTheme(opt.id)}
                >
                  <img src={opt.image} alt="" />
                </button>
              ))}
            </div>

            <LocaleSwitcher />

            <button
              type="button"
              className={`saved-nav-btn ${savedOnly ? "active" : ""}`}
              onClick={handleSavedClick}
              aria-pressed={savedOnly}
              aria-label={t("nav.saved", { count: savedIds.length })}
              title={t("nav.saved", { count: savedIds.length })}
            >
              <Heart size={16} fill={savedOnly || savedIds.length > 0 ? "currentColor" : "none"} />
              <span className="saved-count">{savedIds.length}</span>
            </button>

            <button
              type="button"
              className="cart-btn"
              onClick={() => setIsOpen(true)}
              aria-label={t("nav.openBag")}
            >
              <ShoppingBag size={18} />
              <span className="cart-btn-label">{t("nav.bag")}</span>
              <span className={`cart-badge ${totals.itemCount > 0 ? "has-items" : ""}`}>
                {totals.itemCount}
              </span>
            </button>
          </div>
        </div>

        {/* Mobile quick theme switcher */}
        <div className="mobile-theme-strip" role="group" aria-label="Mobile Park Theme Switcher">
          {PARK_ZONES.map((opt, idx) => (
            <button
              key={opt.id}
              type="button"
              className={`mobile-theme-chip ${theme === opt.id ? "active" : ""}`}
              onClick={() => onChangeTheme(opt.id)}
            >
              <img src={opt.image} alt="" />
              <span>{idx + 1}. {t(`zone.${opt.id}.short`)}</span>
            </button>
          ))}
        </div>
      </header>
    </>
  );
}
