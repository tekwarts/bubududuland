import { Check, Compass, Gift, Heart, MapPin, ShieldCheck, Ticket, Truck } from "lucide-react";
import { useCart } from "../context/CartContext";
import { PARK_ZONES, ZONE_BY_ID } from "../data/parkZones";

export default function Hero({ theme, onChangeTheme, onSelectLand }) {
  const { distinctLands } = useCart();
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
            <span>Welcome Visitor • 5-Land Grand Tour</span>
          </div>
          <h1 className="hero-title">
            Tour Bubu &amp; Dudu&apos;s <span>Souvenir Village</span>
          </h1>
          <p className="hero-desc">
            Stroll through five whimsical lands — including the new{" "}
            <strong>Scooter Boardwalk</strong> — stamp your visitor passport, and bring home
            authentic keepsakes wrapped in pastel tissue.
          </p>

          <div className="hero-actions">
            <a href="#catalog" className="btn-primary">
              <Compass size={18} />
              <span>Explore 25 Park Souvenirs</span>
            </a>
            <a href="#bundle" className="btn-secondary">
              <Gift size={18} />
              <span>Grand Tour Gift Trunk</span>
            </a>
          </div>

          <div className="hero-trust">
            <span className="hero-trust-item">
              <Truck size={16} /> Free Pastel Parcel $50+
            </span>
            <span className="hero-trust-item">
              <ShieldCheck size={16} /> Stripe Secure Checkout
            </span>
            <span className="hero-trust-item">
              <Heart size={16} /> Stamp 5 Lands = 20% Off
            </span>
          </div>
        </div>

        <div className="showcase-card">
          <div className="showcase-header">
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <MapPin size={14} />
              INTERACTIVE VILLAGE TRAIL — PICK A LAND
            </span>
            <span className="showcase-mood-pill">{current.mood} Mood</span>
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
                    title={`${z.land} (${z.mood} Mood)`}
                  >
                    <span className="map-pin-dot" style={{ borderColor: z.swatch }}>
                      <img src={z.image} alt="" />
                      {isStamped && (
                        <span className="map-pin-check" aria-label="Stamped">
                          <Check size={10} strokeWidth={3} />
                        </span>
                      )}
                    </span>
                    <span className="map-pin-label">{z.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="active-zone-bar">
            <img src={current.image} alt={current.land} className="active-zone-thumb" />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 800, fontSize: "0.95rem", color: "var(--cocoa)" }}>
                {current.land}
              </div>
              <p style={{ margin: "2px 0 0", fontSize: "0.83rem", color: "var(--cocoa-light)", lineHeight: 1.38 }}>
                {current.caption}
              </p>
            </div>
            <button
              type="button"
              className="pill-btn active"
              style={{ whiteSpace: "nowrap" }}
              onClick={() => handleVisitZone(current)}
            >
              Browse Shop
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
                <img src={z.image} alt={z.land} />
                <span>{z.shortLabel}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
