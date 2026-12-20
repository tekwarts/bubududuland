import { useEffect, useRef, useState } from "react";
import { ChevronDown, Pause, Play } from "lucide-react";
import { useLocale } from "../context/LocaleContext";

/** Background films, played in turn; each carries its own headline. */
const CLIPS = [
  { key: "sunset", src: "/videos/sunset-hug.mp4", poster: "/videos/sunset-hug.jpg", filters: { character: "Pair" } },
  { key: "town", src: "/videos/town-day.mp4", poster: "/videos/town-day.jpg", filters: {} },
];

const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * Full-screen video banner: Bubu & Dudu films play muted in the background
 * (crossfading between clips), with a boutique content box on top.
 * The first screen *is* the animation — shoppers can scroll straight past it.
 */
export default function Hero({ onShop }) {
  const { t, formatPrice } = useLocale();
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(() => !reducedMotion());
  const videos = useRef([]);

  // Play the active clip from the start; pause the others.
  useEffect(() => {
    videos.current.forEach((v, i) => {
      if (!v) return;
      if (i === active && playing) {
        v.currentTime = 0;
        v.play().catch(() => setPlaying(false)); // autoplay blocked: show poster + play button
      } else if (i !== active) {
        v.pause();
      }
    });
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = () => {
    const v = videos.current[active];
    if (!v) return;
    if (playing) {
      v.pause();
      setPlaying(false);
    } else {
      v.play().then(() => setPlaying(true)).catch(() => {});
    }
  };

  const next = () => setActive((i) => (i + 1) % CLIPS.length);
  const clip = CLIPS[active];

  return (
    <section id="top" className="vh-hero" aria-label={t("hero.aria")}>
      <div className="vh-media" aria-hidden="true">
        {CLIPS.map((c, i) => (
          <video
            key={c.key}
            ref={(el) => (videos.current[i] = el)}
            className={i === active ? "active" : ""}
            src={c.src}
            poster={c.poster}
            muted
            playsInline
            preload={i === 0 ? "auto" : "metadata"}
            autoPlay={i === 0 && playing}
            onEnded={next}
          />
        ))}
        <span className="vh-shade" />
      </div>

      <div className="vh-content">
        <div className="vh-box" key={clip.key}>
          <p className="pb-eyebrow">{t(`hero.${clip.key}.eyebrow`)}</p>
          <h1 className="vh-title">
            {t(`hero.${clip.key}.title`)} <span className="pb-hand">{t(`hero.${clip.key}.hand`)}</span>
          </h1>
          <p className="vh-desc">{t(`hero.${clip.key}.desc`)}</p>
          <div className="pb-banner-actions">
            <button type="button" className="pb-btn" onClick={() => onShop(clip.filters)}>
              {t(`hero.${clip.key}.cta`)}
            </button>
            <button type="button" className="pb-btn pb-btn-outline vh-outline" onClick={() => onShop({})}>
              {t("hero.shopAll")}
            </button>
          </div>
          <p className="vh-trust">{t("hero.trustLine", { amount: formatPrice(5000) })}</p>
        </div>
      </div>

      <div className="vh-controls">
        <div className="vh-clips">
          {CLIPS.map((c, i) => (
            <button
              key={c.key}
              type="button"
              className={i === active ? "active" : ""}
              aria-label={t(`hero.${c.key}.eyebrow`)}
              aria-current={i === active}
              onClick={() => setActive(i)}
            />
          ))}
        </div>
        <button type="button" className="vh-play" onClick={toggle} aria-label={playing ? t("hero.pause") : t("hero.play")}>
          {playing ? <Pause size={16} /> : <Play size={16} />}
        </button>
      </div>

      <a href="#favorites" className="vh-scroll" aria-label={t("hero.scroll")}>
        <ChevronDown size={22} />
      </a>
    </section>
  );
}
