import { useEffect, useRef } from "react";
import { useLocale } from "../context/LocaleContext";

/** Muted looping film that only plays while on screen. */
function LoopVideo({ src, poster }) {
  const ref = useRef(null);
  useEffect(() => {
    const v = ref.current;
    if (!v || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined;
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? v.play().catch(() => {}) : v.pause()), {
      threshold: 0.25,
    });
    io.observe(v);
    return () => io.disconnect();
  }, []);
  return <video ref={ref} src={src} poster={poster} muted loop playsInline preload="none" aria-hidden="true" />;
}
import { variantFor } from "../utils/characters";

/** A product photo of just this character (from a single-character variant), if any. */
function photoOf(products, character) {
  for (const p of products) {
    const v = variantFor(p, character);
    if (v?.image_url) return v.image_url;
  }
  return null;
}

export default function MeetCharacters({ products, onShop }) {
  const { t } = useLocale();
  const cards = [
    { key: "Dudu", img: photoOf(products, "Dudu"), tone: "dudu" },
    { key: "Bubu", img: photoOf(products, "Bubu"), tone: "bubu" },
  ];

  return (
    <section id="meet" className="meet">
      <div className="container">
        <div className="section-header">
          <div>
            <h2 className="section-title">{t("meet.title")}</h2>
            <p className="section-subtitle">{t("meet.subtitle")}</p>
          </div>
        </div>
        <div className="meet-grid">
          {cards.map(({ key, img, tone }) => (
            <article key={key} className={`meet-card meet-${tone}`}>
              <div className="meet-photo">{img && <img src={img} alt={key} loading="lazy" />}</div>
              <div className="meet-body">
                <span className="meet-kicker">{t(`meet.${key}.kicker`)}</span>
                <h3 className="meet-name">{key}</h3>
                <p className="meet-desc">{t(`meet.${key}.desc`)}</p>
                <ul className="meet-traits">
                  {[1, 2, 3].map((n) => (
                    <li key={n}>{t(`meet.${key}.trait${n}`)}</li>
                  ))}
                </ul>
                <button type="button" className="btn-secondary" onClick={() => onShop({ character: key })}>
                  {t("meet.shop", { name: key })}
                </button>
              </div>
            </article>
          ))}
          <div className="meet-together">
            <div className="meet-film">
              <LoopVideo src="/videos/town-day.mp4" poster="/videos/town-day.jpg" />
            </div>
            <p>{t("meet.together")}</p>
            <button type="button" className="btn-primary" onClick={() => onShop({ character: "Pair" })}>
              {t("meet.shopPairs")}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
