import { Fragment, useMemo } from "react";
import en from "../../../config/pages/en.json";
import de from "../../../config/pages/de.json";
import fr from "../../../config/pages/fr.json";
import es from "../../../config/pages/es.json";
import { BRAND_NAME, CONTACT_EMAIL, OPERATOR } from "../config/site";
import { countryOptions } from "../config/shipping";
import { interpolate, useLocale } from "../context/LocaleContext";
import { deliveryDays, handlingDays, useSiteSettings } from "../context/useSiteSettings";

// Shipping, returns, FAQ, about, contact. The text is in config/pages/<language>.json
// (the backend renders the English one for crawlers); numbers come from the shop settings.
export const CONTENT = { en, de, fr, es };

/** Plain text with **bold**, [label](/path), a clickable contact email and highlighted TODOs. */
export function Rich({ text, vars }) {
  const parts = interpolate(text, vars).split(/(\*\*.+?\*\*|\[[^\]]+\]\(\/[^)\s]*\)|\[TODO:[^\]]*\])/g);
  return parts.map((part, i) => {
    const link = part.match(/^\[([^\]]+)\]\((\/[^)]*)\)$/);
    if (link) return <a key={i} href={link[2]}>{link[1]}</a>;
    if (part.startsWith("[TODO:")) return <mark key={i}>{part}</mark>;
    if (part.startsWith("**")) return <strong key={i}>{part.slice(2, -2)}</strong>;
    return part.split(CONTACT_EMAIL).map((bit, j) => (
      <Fragment key={`${i}-${j}`}>
        {j > 0 && <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>}
        {bit}
      </Fragment>
    ));
  });
}

function dutiesText(common, site, countries) {
  if (site.duties_included_default) return common.duties_on;
  const paid = countries.filter((c) => site.duties_included_countries[c.code]).map((c) => c.name);
  return paid.length ? interpolate(common.duties_some, { countries: paid.join(", ") }) : common.duties_off;
}

/** The current language's texts, the values to fill in, and the countries we ship to. */
export function useSiteContent() {
  const { language, t, pricing } = useLocale();
  const site = useSiteSettings();
  const copy = CONTENT[language] || en;
  const countries = useMemo(() => countryOptions(site.shipping_countries, language), [site.shipping_countries, language]);
  const vars = {
    handling: handlingDays(site),
    transit: deliveryDays(site),
    days: site.return_days,
    count: countries.length,
    free: `US$${site.free_shipping_threshold_cents / 100}`,
    fee: `US$${((pricing.shippingFees.USD ?? 499) / 100).toFixed(2)}`,
    email: CONTACT_EMAIL,
    tagline: t("brand.tagline"),
    brand: BRAND_NAME,
    legal: OPERATOR.legal_name,
    address: OPERATOR.address_line,
    registration: OPERATOR.registration,
    duties: dutiesText(copy.common, site, countries),
  };
  return { copy, vars, countries };
}
