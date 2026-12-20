import { Link } from "react-router";
import { useCatalog } from "../context/CatalogContext";
import { useLocale } from "../context/LocaleContext";
import ProductCard from "../components/ProductCard";
import { useSeo } from "../utils/seo";

/** Friendly 404 (the server already answered with HTTP 404). */
export default function NotFoundPage() {
  const { products } = useCatalog();
  const { t } = useLocale();
  useSeo({ title: t("notfound.title"), noindex: true });
  const picks = products.filter((p) => p.variants.some((v) => v.in_stock !== false && v.stock !== 0)).slice(0, 8);
  return (
    <main className="pp-page container notfound">
      <img src="/images/heart-stars.png" alt="" width="140" height="140" />
      <h1 className="section-title">{t("notfound.title")}</h1>
      <p>{t("notfound.desc")}</p>
      <Link to="/" className="pb-btn">{t("notfound.home")}</Link>
      {picks.length > 0 && (
        <section className="pp-related">
          <h2 className="section-title">{t("notfound.picks")}</h2>
          <div className="product-grid">
            {picks.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
