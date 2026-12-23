import { Heart, Mail, ShieldCheck } from "lucide-react";
import { BRAND_NAME, CONTACT_EMAIL, OPERATOR } from "../config/site";
import { useLocale } from "../context/LocaleContext";

export default function Footer() {
  const { t } = useLocale();
  return (
    <footer id="story" className="footer">
      <div className="footer-scallop" aria-hidden="true" />
      <div className="container footer-inner">
        <div>
          <div className="font-display footer-brand">
            <img src="/images/cuddle-pile.png" alt="Bubu and Dudu cuddling" className="footer-mascot" />
            {BRAND_NAME}
          </div>
          <p style={{ margin: 0, fontSize: "0.9rem", opacity: 0.85, maxWidth: 480 }}>{t("footer.desc")}</p>
          <p style={{ margin: "8px 0 0", fontSize: "0.82rem", opacity: 0.75, maxWidth: 480 }}>{t("footer.names")}</p>
          <p className="footer-operator">
            {t("footer.operator", { brand: BRAND_NAME, legal: OPERATOR.legal_name, address: OPERATOR.address_line })}
          </p>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: "0.86rem", opacity: 0.9 }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <ShieldCheck size={16} /> {t("footer.powered")}
          </span>
          <a href={`mailto:${CONTACT_EMAIL}`} className="footer-link" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Mail size={16} /> {CONTACT_EMAIL}
          </a>
          <nav className="footer-pages" aria-label={t("footer.help")}>
            {["shipping", "returns", "faq", "about", "contact"].map((slug) => (
              <a key={slug} href={`/pages/${slug}`} className="footer-link">{t(`footer.${slug}`)}</a>
            ))}
            <a href="/privacy" className="footer-link">{t("footer.privacy")}</a>
            <a href="/terms" className="footer-link">{t("footer.terms")}</a>
          </nav>
          <span className="footer-love">
            {t("footer.love")} <Heart size={13} fill="currentColor" />
          </span>
        </div>
      </div>
    </footer>
  );
}
