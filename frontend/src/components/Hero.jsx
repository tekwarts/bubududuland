import { Check, Compass, Gift, Heart, MapPin, ShieldCheck, Ticket, Truck } from "lucide-react";
import { useCart } from "../context/CartContext";
import { useLocale } from "../context/LocaleContext";
import { PARK_ZONES, ZONE_BY_ID } from "../data/parkZones";

export default function Hero({ theme, onChangeTheme, onSelectLand, productCount }) {
  const { distinctLands } = useCart();
  const { t, formatPrice, landName, moodName } = useLocale();
  const current = ZONE_BY_ID[theme] || PARK_ZONES[0];

  const handleVisitZone = (zone) => {
    onChangeTheme(zone.id);
    onSelectLand(zone.land);
    document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <section id="top" className="hero">
      <div className="container hero-grid">
        <div>
          <div className="hero-pill">
            <Ticket size={15} />
            <span>{t("hero.pill")}</span>
          </div>
          <h1 className="hero-title">
            {t("hero.title1")} <span>{t("hero.title2")}</span>
          </h1>
          <p className="hero-desc">{t("hero.desc")}</p>

          <div className="hero-actions">
            <a href="#catalog" className="btn-primary">
              <Compass size={18} />
              <span>{t("hero.explore", { count: productCount || 25 })}</span>
            </a>
            <a href="#bundle" className="btn-secondary">
              <Gift size={18} />
              <span>{t("hero.giftTrunk")}</span>
            </a>
          </div>

          <div className="hero-trust">
            <span className="hero-trust-item">
              <Truck size={16} /> {t("hero.trust.shipping", { amount: formatPrice(5000) })}
            </span>
            <span className="hero-trust-item">
              <ShieldCheck size={16} /> {t("hero.trust.secure")}
            </span>
            <span className="hero-trust-item">
              <Heart size={16} /> {t("hero.trust.passport")}
            </span>
          </div>
        </div>

        <div className="showcase-card">
          <div className="mascot-peek" aria-hidden="true">
            <img src={current.image} alt="" />
            <span className="speech-bubble">{t("hero.bubble")}</span>
          </div>
          <div className="showcase-header">
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <MapPin size={14} />
              {t("hero.trail")}
            </span>
            <span className="showcase-mood-pill">{t("hero.moodPill", { mood: moodName(current.mood) })}</span>
          </div>

          {/* Interactive 5-Land Village Map + Active Illustration */}
          <div className="showcase-stage">
            <svg
              className="village-trail-svg"
              viewBox="0 0 480 150"
              aria-hidden="true"
              preserveAspectRatio="none"
            >
              <path
                d="M 64 108 Q 108 52, 152 54 T 256 88 T 342 46 T 416 112"
                fill="none"
                stroke="rgba(74, 48, 34, 0.22)"
                strokeWidth="4"
                strokeDasharray="8 7"
                strokeLinecap="round"
              />
            </svg>

            <div className="village-map-nodes" role="tablist" aria-label="Park Lands">
              {PARK_ZONES.map((z) => {
                const isActive = z.id === current.id;
                const isStamped = distinctLands.has(z.land);
                return (
                  <button
                    key={z.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    className={`map-pin-btn ${isActive ? "active" : ""} ${isStamped ? "stamped" : ""}`}
                    style={{
                      left: `${(z.mapX / 480) * 100}%`,
                      top: `${(z.mapY / 150) * 100}%`,
                    }}
                    onClick={() => onChangeTheme(z.id)}
                    title={`${landName(z.land)} (${moodName(z.mood)})`}
                  >
                    <span className="map-pin-dot" style={{ borderColor: z.swatch }}>
                      <img src={z.image} alt="" />
                      {isStamped && (
                        <span className="map-pin-check" aria-label="Stamped">
                          <Check size={10} strokeWidth={3} />
                        </span>
                      )}
                    </span>
                    <span className="map-pin-label">{t(`zone.${z.id}.short`)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="active-zone-bar">
            <img src={current.image} alt={landName(current.land)} className="active-zone-thumb" />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 800, fontSize: "0.95rem", color: "var(--cocoa)" }}>
                {landName(current.land)}
              </div>
              <p style={{ margin: "2px 0 0", fontSize: "0.83rem", color: "var(--cocoa-light)", lineHeight: 1.38 }}>
                {t(`zone.${current.id}.caption`)}
              </p>
            </div>
            <button
              type="button"
              className="pill-btn active"
              style={{ whiteSpace: "nowrap" }}
              onClick={() => handleVisitZone(current)}
            >
              {t("hero.browseShop")}
            </button>
          </div>

          <div className="showcase-thumbs">
            {PARK_ZONES.map((z) => (
              <button
                key={z.id}
                type="button"
                className={`showcase-thumb ${z.id === current.id ? "active" : ""}`}
                onClick={() => onChangeTheme(z.id)}
              >
                <img src={z.image} alt={landName(z.land)} />
                <span>{t(`zone.${z.id}.short`)}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
