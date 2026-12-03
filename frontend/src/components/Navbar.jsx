import { Heart, ShoppingBag } from "lucide-react";
import { useCart } from "../context/CartContext";
import { PARK_ZONES, ZONE_BY_ID } from "../data/parkZones";

export default function Navbar({ theme, onChangeTheme, savedOnly, onToggleSavedOnly }) {
  const { setIsOpen, totals, savedIds } = useCart();
  const activeTheme = ZONE_BY_ID[theme] || PARK_ZONES[0];

  const handleSavedClick = () => {
    onToggleSavedOnly();
    document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <>
      <div className="announcement-bar">
        Free Pastel Parcel Shipping over $50 • Stamp all 5 Lands for{" "}
        <strong>GRANDTOUR20</strong> (20% off) or try <strong>BUBUDUDU10</strong> /{" "}
        <strong>COUPLE15</strong>!
      </div>
      <header className="navbar">
        <div className="navbar-inner">
          <a href="#top" className="brand">
            <img
              src={activeTheme.image}
              alt="Bubu and Dudu mascot"
              className="brand-avatar"
            />
            <div>
              <div className="brand-title font-display">Bubu &amp; Dudu Land</div>
              <div className="brand-sub">5-Land Souvenir Village</div>
            </div>
          </a>

          <nav className="nav-links" aria-label="Main navigation">
            <a href="#catalog" className="nav-link">Souvenirs</a>
            <a href="#bundle" className="nav-link">Couple&apos;s Gift Trunk</a>
            <a href="#story" className="nav-link">Our Story</a>
          </nav>

          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div className="theme-pills" role="group" aria-label="Bubu and Dudu Park Theme">
              {PARK_ZONES.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  title={`Theme: ${opt.themeLabel} (${opt.land})`}
                  aria-label={`Switch theme to ${opt.themeLabel}`}
                  aria-pressed={theme === opt.id}
                  className={`theme-dot-btn ${theme === opt.id ? "active" : ""}`}
                  onClick={() => onChangeTheme(opt.id)}
                >
                  <img src={opt.image} alt={opt.themeLabel} />
                </button>
              ))}
            </div>

            <button
              type="button"
              className={`saved-nav-btn ${savedOnly ? "active" : ""}`}
              onClick={handleSavedClick}
              aria-pressed={savedOnly}
              aria-label={`Saved keepsakes (${savedIds.length})`}
              title="Filter to saved keepsakes"
            >
              <Heart size={16} fill={savedOnly || savedIds.length > 0 ? "currentColor" : "none"} />
              <span className="saved-count">{savedIds.length}</span>
            </button>

            <button
              type="button"
              className="cart-btn"
              onClick={() => setIsOpen(true)}
              aria-label="Open shopping bag"
            >
              <ShoppingBag size={18} />
              <span>Bag</span>
              <span className="cart-badge">{totals.itemCount}</span>
            </button>
          </div>
        </div>

        {/* Mobile quick theme switcher */}
        <div className="mobile-theme-strip" role="group" aria-label="Mobile Park Theme Switcher">
          {PARK_ZONES.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`mobile-theme-chip ${theme === opt.id ? "active" : ""}`}
              onClick={() => onChangeTheme(opt.id)}
            >
              <img src={opt.image} alt="" />
              <span>{opt.shortLabel}</span>
            </button>
          ))}
        </div>
      </header>
    </>
  );
}
