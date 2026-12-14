import ProductMockup from "./ProductMockup";

/** Admin-uploaded products ("photo") show their photo; seed products keep the drawn mockup. */
export default function ProductVisual({ product, colorHex, size, src }) {
  if (product.mockup_type === "photo") {
    return (
      <img
        src={src || product.images?.[0] || product.image_url}
        alt=""
        className="product-photo"
        style={{ width: size, height: size }}
        loading="lazy"
      />
    );
  }
  return <ProductMockup type={product.mockup_type} colorHex={colorHex} size={size} />;
}
