import { Heart, ShieldCheck } from "lucide-react";
import { useLocale } from "../context/LocaleContext";

export default function Footer() {
  const { t } = useLocale();
  return (
    <footer id="story" className="footer">
      <div className="footer-scallop" aria-hidden="true" />
      <div className="container footer-inner">
        <div>
          <div className="font-display footer-brand">
            <img src="/images/cuddle-pile.png" alt="" className="footer-mascot" />
            Bubu &amp; Dudu Land
          </div>
          <p style={{ margin: 0, fontSize: "0.9rem", opacity: 0.85, maxWidth: 480 }}>{t("footer.desc")}</p>
          <p style={{ margin: "8px 0 0", fontSize: "0.82rem", opacity: 0.75, maxWidth: 480 }}>{t("footer.names")}</p>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: "0.86rem", opacity: 0.9 }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <ShieldCheck size={16} /> {t("footer.powered")}
          </span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Heart size={16} /> {t("footer.codes")}
          </span>
          <span style={{ display: "inline-flex", gap: 14 }}>
            <a href="/privacy" className="footer-link">Privacy</a>
            <a href="/terms" className="footer-link">Terms</a>
          </span>
          <span className="footer-love">
            {t("footer.love")} <Heart size={13} fill="currentColor" />
          </span>
        </div>
      </div>
    </footer>
  );
}
