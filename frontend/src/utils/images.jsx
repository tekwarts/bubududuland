// Product photo helpers: descriptive alt text and WebP renditions (see backend app/images.py).

/** Admin-written alt, else "Product – variant", else "Product – photo N" (mirrors backend seo.alt_for). */
export function altFor(product, url, index = 0, lang = "en", name = product?.name) {
  const custom = product?.image_alts?.[url];
  if (custom?.[lang] || custom?.en) return custom[lang] || custom.en;
  const variant = product?.variants?.find((v) => v.image_url === url);
  if (variant) return `${name} – ${variant.label}`;
  return index === 0 ? name : `${name} – photo ${index + 1}`;
}

export const imageMeta = (product, url) => product?.image_meta?.[url] || {};

/** A <picture> with WebP sources (600 px for cards, full size otherwise) and the original as fallback. */
export function Picture({ product, src, alt, sizes = "(max-width: 640px) 50vw, 300px", eager = false, className, card = false }) {
  const meta = imageMeta(product, src);
  // Originals of 600 px or less only need one WebP; bigger ones get a 600 px card size too.
  const big = (meta.w || 0) > 600;
  const srcset = [big && meta.webp_600 && `${meta.webp_600} 600w`, meta.webp && `${meta.webp} ${meta.w || 1600}w`]
    .filter(Boolean)
    .join(", ");
  const img = (
    <img
      src={src}
      alt={alt}
      className={className}
      width={meta.w}
      height={meta.h}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      fetchPriority={eager ? "high" : undefined}
    />
  );
  if (!srcset) return img;
  return (
    <picture>
      <source type="image/webp" srcSet={card && big && meta.webp_600 ? `${meta.webp_600} 600w` : srcset} sizes={sizes} />
      {img}
    </picture>
  );
}
