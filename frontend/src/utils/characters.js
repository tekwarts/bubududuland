/**
 * "Shop by character": Bubu (brown bear), Dudu (white panda bear) or the matching Pair.
 * Products don't carry a character field; we read it from the variant labels
 * ("Rose Bubu", "Pair: Dudu + Bubu", "Balloon pair (2)"...).
 */
export const CHARACTERS = ["All", "Bubu", "Dudu", "Pair"];

const PAIR_RE = /\bpair\b|\+|full set|set of 4|together/i;

export function variantCharacter(variant) {
  const label = variant?.label || "";
  if (PAIR_RE.test(label)) return "Pair";
  const bubu = /\bbubu\b/i.test(label);
  const dudu = /\bdudu\b/i.test(label);
  if (bubu && !dudu) return "Bubu";
  if (dudu && !bubu) return "Dudu";
  return null;
}

/** The first in-stock variant for a character (falls back to any match), or null. */
export function variantFor(product, character) {
  if (!product || character === "All") return null;
  const matches = product.variants.filter((v) => variantCharacter(v) === character);
  return matches.find((v) => v.in_stock !== false && v.stock !== 0) || matches[0] || null;
}

export const hasPair = (product) => product.variants.some((v) => variantCharacter(v) === "Pair");
