import { Check, Sparkles, Stamp } from "lucide-react";
import { useState } from "react";
import { validatePromoCode } from "../api/client";
import { useCart } from "../context/CartContext";
import { PARK_ZONES } from "../data/parkZones";

export default function VisitorPassport({ onSelectLand, onSelectTheme }) {
  const {
    distinctLands,
    passportComplete,
    promoCode,
    setPromoCode,
    setPromoDiscountPct,
    totals,
    showToast,
  } = useCart();
  const [applying, setApplying] = useState(false);

  const count = distinctLands.size;
  const totalLands = PARK_ZONES.length;
  const missing = PARK_ZONES.filter((z) => !distinctLands.has(z.land));
  const rewardApplied = promoCode === "GRANDTOUR20";

  const handleApplyReward = async () => {
    if (!passportComplete || applying) return;
    setApplying(true);
    try {
      const res = await validatePromoCode("GRANDTOUR20", totals.subtotalCents, count);
      setPromoCode(res.code);
      setPromoDiscountPct(res.percent_off);
      showToast("GRANDTOUR20 applied — 20% off your Grand Tour!");
    } catch (err) {
      showToast(err.message || "Could not apply Passport reward");
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className={`passport-card ${passportComplete ? "complete" : ""}`}>
      <div className="passport-top">
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div className="passport-icon-badge">
            <Stamp size={20} />
          </div>
          <div>
            <div style={{ fontWeight: 800, fontSize: "0.98rem" }}>
              Visitor Souvenir Passport ({count}/{totalLands} Lands Stamped)
            </div>
            <div style={{ fontSize: "0.82rem", color: "var(--cocoa-light)" }}>
              {passportComplete
                ? "Grand Tour Complete! You unlocked 20% off with code GRANDTOUR20."
                : `Collect 1 souvenir from ${missing.map((m) => m.shortLabel.split(". ")[1]).join(", ")} to unlock 20% off!`}
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {passportComplete && (
            <button
              type="button"
              className={`passport-reward-btn ${rewardApplied ? "applied" : ""}`}
              onClick={handleApplyReward}
              disabled={rewardApplied || applying}
            >
              <Sparkles size={15} />
              <span>
                {rewardApplied
                  ? "GRANDTOUR20 Applied (20% Off)"
                  : applying
                  ? "Applying..."
                  : "Apply 20% Passport Reward"}
              </span>
            </button>
          )}
        </div>
      </div>

      <div className="passport-progress-track" aria-hidden="true">
        <div
          className="passport-progress-fill"
          style={{ width: `${Math.round((count / totalLands) * 100)}%` }}
        />
      </div>

      <div className="passport-stamps">
        {PARK_ZONES.map((zone) => {
          const stamped = distinctLands.has(zone.land);
          return (
            <button
              key={zone.land}
              type="button"
              onClick={() => {
                onSelectTheme(zone.id);
                onSelectLand(zone.land);
              }}
              className={`passport-stamp-btn ${stamped ? "stamped" : ""}`}
              title={`Filter catalog to ${zone.land}`}
            >
              <img src={zone.image} alt={zone.land} />
              <span>{zone.land}</span>
              {stamped && <Check size={14} />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
