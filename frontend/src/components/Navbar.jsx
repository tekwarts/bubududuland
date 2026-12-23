import { Heart, ShieldCheck, ShoppingBag, UserRound } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { BRAND_NAME } from "../config/site";
import { useLocale } from "../context/LocaleContext";
import { activeAnnouncement, useSiteSettings } from "../context/useSiteSettings";
import LocaleSwitcher from "./LocaleSwitcher";

export default function Navbar({ savedOnly, onToggleSavedOnly }) {
  const { setIsOpen, totals, savedIds } = useCart();
  const { t, formatPrice, language } = useLocale();
  const notice = activeAnnouncement(useSiteSettings(), language);
  const { user } = useAuth();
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
      <div className="announcement-bar pb-ticker" aria-label={[notice, t("announce", { amount: formatPrice(5000) })].filter(Boolean).join(" • ")}>
        <div className="pb-ticker-track" aria-hidden="true">
          {[0, 1].map((copy) => (
            <span key={copy} className="pb-ticker-group">
              {notice && <span>{notice}</span>}
              <span>{t("ticker.1", { amount: formatPrice(5000) })}</span>
              <span>{t("ticker.2")}</span>
              <span>{t("ticker.3")}</span>
              <span>{t("ticker.4")}</span>
            </span>
          ))}
        </div>
      </div>
      <header className="navbar">
        <div className="navbar-inner">
          <a href={home ? "/" : "#top"} className="brand">
            <span className="brand-avatar-wrap">
              <img src="/images/cuddle-pile.png" alt="Bubu and Dudu" className="brand-avatar" />
            </span>
            <div>
              <div className="brand-title font-display">
                {BRAND_NAME.split(" & ")[0]} <span className="brand-amp">&amp;</span> {BRAND_NAME.split(" & ")[1]}
              </div>
              <div className="brand-sub">{t("brand.tagline")}</div>
            </div>
          </a>

          <nav className="nav-links" aria-label="Main navigation">
            <a href={`${home}#catalog`} className="nav-link">{t("nav.all")}</a>
            <a href={`${home}#favorites`} className="nav-link">{t("nav.characters")}</a>
            <a href={`${home}#new`} className="nav-link">{t("nav.new")}</a>
            <a href={`${home}#gifts`} className="nav-link">{t("nav.gifts")}</a>
            <a href={`${home}#quiz`} className="nav-link">{t("nav.quiz")}</a>
          </nav>

          <div className="nav-actions">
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
                <img src={user.picture} alt={user.name || user.email} className="account-nav-avatar" referrerPolicy="no-referrer" />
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

      </header>
    </>
  );
}
