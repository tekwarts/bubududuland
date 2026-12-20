/**
 * A product as priced for one variant. A variant may override the USD price
 * (e.g. a full blind-box set); local prices and the compare-at price then scale
 * by the same ratio. Mirrors backend app/pricing.py variant_prices().
 */
export function withVariant(product, variant) {
  if (!product) return product;
  const usd = variant?.price_cents || product.price_cents;
  if (!usd || usd === product.price_cents) return product;
  const ratio = usd / product.price_cents;
  const prices = Object.fromEntries(
    Object.entries(product.prices || {}).map(([code, amount]) => [code, Math.max(1, Math.round(amount * ratio))])
  );
  return {
    ...product,
    price_cents: usd,
    prices,
    compare_at_cents: product.compare_at_cents ? Math.round(product.compare_at_cents * ratio) : product.compare_at_cents,
  };
}
