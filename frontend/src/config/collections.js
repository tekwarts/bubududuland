// Collection pages (/collections/<slug>): one shared definition with the backend.
import collections from "../../../config/collections.json";

export const COLLECTIONS = collections;

export const collectionBySlug = (slug) => collections.find((c) => c.slug === slug) || null;

export const isPairProduct = (p) => p.variants.some((v) => v.pair_of?.length);

export function inCollection(p, c) {
  if (c.category) return p.category === c.category;
  if (c.pairs) return isPairProduct(p);
  if (c.max_price_cents) return p.price_cents <= c.max_price_cents;
  return false;
}

export const collectionForCategory = (category) => collections.find((c) => c.category === category) || null;
