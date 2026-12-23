import { useMemo } from "react";
import { STATE_REQUIRED, US_STATES, countryOptions } from "../config/shipping";
import { useLocale } from "../context/LocaleContext";
import { useSiteSettings } from "../context/useSiteSettings";

export const EMPTY_ADDRESS = { name: "", line1: "", line2: "", city: "", state: "", postal_code: "", country: "" };

/** Shipping address, asked for in the bag so we can check it before payment. */
export default function ShippingAddressForm({ value, onChange }) {
  const { t, language } = useLocale();
  const site = useSiteSettings();
  const countries = useMemo(() => countryOptions(site.shipping_countries, language), [site.shipping_countries, language]);
  const isUs = value.country === "US";
  const dutiesIncluded = site.duties_included_countries[value.country] ?? site.duties_included_default;
  const set = (key) => (e) => onChange({ ...value, [key]: e.target.value });

  const field = (key, autoComplete, { required = true, maxLength = 100, label = t(`ship.${key}`) } = {}) => (
    <label className={`ship-field ship-${key}`}>
      <span>{label}</span>
      <input
        type="text"
        name={`ship-${key}`}
        autoComplete={`shipping ${autoComplete}`}
        value={value[key]}
        onChange={set(key)}
        required={required}
        maxLength={maxLength}
      />
    </label>
  );

  return (
    <fieldset className="ship-form">
      <legend>{t("ship.title")}</legend>
      <label className="ship-field ship-country">
        <span>{t("ship.country")}</span>
        <select
          name="ship-country"
          autoComplete="shipping country"
          value={value.country}
          onChange={(e) => onChange({ ...value, country: e.target.value, state: "" })}
          required
        >
          <option value="">{t("ship.choose")}</option>
          {countries.map((c) => (
            <option key={c.code} value={c.code}>{c.name}</option>
          ))}
        </select>
      </label>
      {field("name", "name")}
      {field("line1", "address-line1", { maxLength: 200 })}
      {field("line2", "address-line2", { required: false, maxLength: 200 })}
      {field("city", "address-level2")}
      {isUs ? (
        <label className="ship-field ship-state">
          <span>{t("ship.state")}</span>
          <select name="ship-state" autoComplete="shipping address-level1" value={value.state} onChange={set("state")} required>
            <option value="">{t("ship.choose")}</option>
            {Object.entries(US_STATES).map(([code, name]) => (
              <option key={code} value={code}>{name}</option>
            ))}
          </select>
        </label>
      ) : (
        field("state", "address-level1", {
          required: STATE_REQUIRED.includes(value.country),
          maxLength: 60,
          label: STATE_REQUIRED.includes(value.country) ? t("ship.state") : t("ship.stateOptional"),
        })
      )}
      {field("postal_code", "postal-code", { maxLength: 16 })}
      <p className="ship-note">
        {isUs ? t("ship.usNote") : t("ship.note")} {value.country && t(dutiesIncluded ? "ship.dutiesPaid" : "ship.duties")} <a href="/pages/shipping" target="_blank" rel="noreferrer">{t("ship.more")}</a>
      </p>
    </fieldset>
  );
}
