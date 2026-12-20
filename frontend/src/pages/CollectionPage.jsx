import { Link, useParams } from "react-router";
import { ChevronRight } from "lucide-react";
import Catalog, { useCatalogFilters } from "../components/Catalog";
import { collectionBySlug, inCollection } from "../config/collections";
import { useLocale } from "../context/LocaleContext";
import { useSeo } from "../utils/seo";
import NotFoundPage from "./NotFoundPage";

/** /collections/<slug>: one category (or Pairs / Under $30) with the usual filters. */
export default function CollectionPage({ savedOnly, onToggleSavedOnly }) {
  const { slug } = useParams();
  const collection = collectionBySlug(slug);
  if (!collection) return <NotFoundPage />;
  return <CollectionView key={slug} collection={collection} savedOnly={savedOnly} onToggleSavedOnly={onToggleSavedOnly} />;
}

function CollectionView({ collection, savedOnly, onToggleSavedOnly }) {
  const { t } = useLocale();
  const state = useCatalogFilters();
  const title = t(`collection.${collection.slug}`) !== `collection.${collection.slug}` ? t(`collection.${collection.slug}`) : collection.title;
  useSeo({ title: collection.title, description: collection.description, path: `/collections/${collection.slug}` });
  return (
    <main className="collection-page">
      <nav className="pp-crumbs container" aria-label="Breadcrumb">
        <ol>
          <li><Link to="/">Home</Link></li>
          <li aria-current="page">
            <ChevronRight size={14} aria-hidden="true" />
            <span>{title}</span>
          </li>
        </ol>
      </nav>
      <Catalog
        id="catalog"
        title={title}
        subtitle={collection.description}
        baseFilter={(p) => inCollection(p, collection)}
        state={state}
        savedOnly={savedOnly}
        onToggleSavedOnly={onToggleSavedOnly}
        headingLevel={1}
      />
    </main>
  );
}
