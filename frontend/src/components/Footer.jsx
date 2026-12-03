import { Heart, ShieldCheck } from "lucide-react";

export default function Footer() {
  return (
    <footer id="story" className="footer">
      <div className="container footer-inner">
        <div>
          <div className="font-display" style={{ fontSize: "1.3rem", marginBottom: 6 }}>
            Bubu &amp; Dudu Land
          </div>
          <p style={{ margin: 0, fontSize: "0.9rem", opacity: 0.85, maxWidth: 480 }}>
            Five whimsical souvenir lands — Cuddle Meadow, Piggyback Plaza, Paper Plane Skyport,
            Starlight Heart Pier &amp; Scooter Boardwalk — packed in recyclable keepsake tissue with a free postcard.
          </p>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: "0.86rem", opacity: 0.9 }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <ShieldCheck size={16} /> Powered by FastAPI &amp; Stripe Checkout
          </span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Heart size={16} /> Codes: BUBUDUDU10 (10%) • COUPLE15 (15%) • GRANDTOUR20 (20% with 5/5 Lands)
          </span>
        </div>
      </div>
    </footer>
  );
}
