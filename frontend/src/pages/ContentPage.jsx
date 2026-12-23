import { useParams } from "react-router";
import { Rich, useSiteContent } from "../components/SiteContent";
import { ContactForm, ReturnForm } from "../components/SupportForms";
import { interpolate } from "../context/LocaleContext";
import { useSeo } from "../utils/seo";
import NotFoundPage from "./NotFoundPage";

function Block({ block, vars, copy, countries }) {
  const [kind, arg] = block;
  const rich = (text) => <Rich text={text} vars={vars} />;
  switch (kind) {
    case "h":
      return <h2>{rich(arg)}</h2>;
    case "lead":
      return <p className="content-lead">{rich(arg)}</p>;
    case "p":
      return <p>{rich(arg)}</p>;
    case "ul":
    case "ol": {
      const List = kind;
      return <List>{arg.map((item, i) => <li key={i}>{rich(item)}</li>)}</List>;
    }
    case "qa":
      return (
        <div className="content-faq">
          {arg.map(([q, a]) => (
            <details key={q}>
              <summary>{q}</summary>
              <p>{rich(a)}</p>
            </details>
          ))}
        </div>
      );
    case "countries":
      return <ul className="content-countries">{countries.map((c) => <li key={c.code}>{c.name}</li>)}</ul>;
    case "duties":
      return <p>{rich("{duties}")}</p>;
    case "operator":
      return <p>{rich(copy.common.operator)}</p>;
    case "form":
      return arg === "returns" ? <ReturnForm labels={copy.forms} /> : <ContactForm labels={copy.forms} />;
    default:
      return null;
  }
}

export default function ContentPage() {
  const { slug } = useParams();
  const { copy, vars, countries } = useSiteContent();
  const page = Object.hasOwn(copy.pages, slug) ? copy.pages[slug] : null;
  useSeo(page ? { title: page.title, description: interpolate(page.description, vars), path: `/pages/${slug}` } : {});
  if (!page) return <NotFoundPage />;

  return (
    <main className="container account-page">
      <article className="account-card legal-page content-page">
        <h1 className="account-title">{page.title}</h1>
        {page.blocks.map((block, i) => (
          <Block key={`${slug}-${i}`} block={block} vars={vars} copy={copy} countries={countries} />
        ))}
      </article>
    </main>
  );
}
