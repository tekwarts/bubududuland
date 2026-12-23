// Where we ship: one shared file (config/shipping.json) read by the bag and the backend.
// The backend (app/shipping.py) makes the final decision before any payment starts.
import rules from "../../../config/shipping.json";

export const US_STATES = rules.us_states;
export const STATE_REQUIRED = rules.state_required;

/** Country codes -> [{ code, name }] in the shopper's language, sorted by name. */
export function countryOptions(codes, language) {
  let names = null;
  try {
    names = new Intl.DisplayNames([language], { type: "region" });
  } catch {
    // very old browser: show codes
  }
  return codes
    .map((code) => ({ code, name: names?.of(code) || code }))
    .sort((a, b) => a.name.localeCompare(b.name, language));
}
