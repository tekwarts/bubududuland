import { Heart, ShoppingBag, Store, UserRound } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { useLocale } from "../context/LocaleContext";

/**
 * Phone-only bottom navigation (hidden above 640px by CSS): the shop's main actions
 * within thumb reach, like a shopping app. The header keeps the logo and language.
 */
export default function MobileTabBar({ page, savedOnly, onToggleSavedOnly }) {
  const { setIsOpen, totals, savedIds } = useCart();
  const { user } = useAuth();
  const { t } = useLocale();
  const onShop = page === "shop";

  const goShop = (e) => {
    if (!onShop) return; // plain link back to the shop
    e.preventDefault();
    if (savedOnly) onToggleSavedOnly();
    document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" });
  };

  const goSaved = (e) => {
    if (onShop) {
      e.preventDefault();
      onToggleSavedOnly();
      document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" });
    } else if (page === "account") {
      e.preventDefault();
      document.getElementById("saved")?.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <nav className="mobile-tabbar" aria-label={t("nav.mobileTabs")}>
      <a href="/#catalog" className={`tab ${onShop && !savedOnly ? "active" : ""}`} onClick={goShop}>
        <Store size={21} aria-hidden="true" />
        <span>{t("nav.souvenirs")}</span>
      </a>
      <a
        href="/account#saved"
        className={`tab ${onShop && savedOnly ? "active" : ""}`}
        onClick={goSaved}
        aria-pressed={onShop ? savedOnly : undefined}
      >
        <span className="tab-icon">
          <Heart size={21} aria-hidden="true" fill={savedIds.length ? "currentColor" : "none"} />
          {savedIds.length > 0 && <span className="tab-badge soft">{savedIds.length}</span>}
        </span>
        <span>{t("nav.savedShort")}</span>
      </a>
      <a href="/account" className={`tab ${page === "account" ? "active" : ""}`}>
        {user?.picture ? (
          <img src={user.picture} alt={user.name || user.email} className="tab-avatar" referrerPolicy="no-referrer" />
        ) : (
          <UserRound size={21} aria-hidden="true" />
        )}
        <span>{user ? t("nav.account") : t("nav.signIn")}</span>
      </a>
      <button type="button" className="tab" onClick={() => setIsOpen(true)} aria-label={t("nav.openBag")}>
        <span className="tab-icon">
          <ShoppingBag size={21} aria-hidden="true" />
          {totals.itemCount > 0 && <span className="tab-badge">{totals.itemCount}</span>}
        </span>
        <span>{t("nav.bag")}</span>
      </button>
    </nav>
  );
}
