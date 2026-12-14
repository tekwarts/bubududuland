import { Heart, ShieldCheck, ShoppingBag, UserRound } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { useLocale } from "../context/LocaleContext";
import { PARK_ZONES, ZONE_BY_ID } from "../data/parkZones";
import LocaleSwitcher from "./LocaleSwitcher";

export default function Navbar({ theme, onChangeTheme, savedOnly, onToggleSavedOnly }) {
  const { setIsOpen, totals, savedIds } = useCart();
  const { t, formatPrice } = useLocale();
  const { user } = useAuth();
  const activeTheme = ZONE_BY_ID[theme] || PARK_ZONES[0];
  const path = window.location.pathname.replace(/\/+$/, "");
  const onAccountPage = path === "/account";
  // Section links jump back to the shop when used from another page.
  const home = path && path !== "/" ? "/" : "";

  const handleSavedClick = () => {
    if (onAccountPage) {
      document.getElementById("saved")?.scrollIntoView({ behavior: "smooth" });
      return;
    }
    onToggleSavedOnly();
    document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <>
      <div className="announcement-bar">
        <span className="announce-heart" aria-hidden="true">♥</span>
        <span className="announce-text">{t("announce", { amount: formatPrice(5000) })}</span>
        <span className="announce-heart" aria-hidden="true">♥</span>
      </div>
      <header className="navbar">
        <div className="navbar-inner">
          <a href={home ? "/" : "#top"} className="brand">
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
            <a href={`${home}#catalog`} className="nav-link">{t("nav.souvenirs")}</a>
            <a href={`${home}#bundle`} className="nav-link">{t("nav.bundle")}</a>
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

            {user?.is_admin && (
              <a href="/admin" className="account-nav-btn" title={t("nav.admin")}>
                <ShieldCheck size={16} />
                <span className="account-nav-label">{t("nav.admin")}</span>
              </a>
            )}

            <a
              href="/account"
              className={`account-nav-btn ${onAccountPage ? "active" : ""}`}
              aria-label={user ? t("nav.account") : t("nav.signIn")}
              title={user ? t("nav.account") : t("nav.signIn")}
            >
              {user?.picture ? (
                <img src={user.picture} alt="" className="account-nav-avatar" referrerPolicy="no-referrer" />
              ) : (
                <UserRound size={17} />
              )}
              <span className="account-nav-label">
                {user ? (user.name || user.email).split(" ")[0] : t("nav.signIn")}
              </span>
            </a>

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
