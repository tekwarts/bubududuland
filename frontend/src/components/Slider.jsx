import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

/**
 * Horizontal scroll-snap slider with arrows and a "1 / N" counter.
 * Children are the slides; the counter tracks the first visible one.
 */
export default function Slider({ children, label, className = "" }) {
  const track = useRef(null);
  const [index, setIndex] = useState(1);
  const count = Array.isArray(children) ? children.filter(Boolean).length : 1;

  const update = useCallback(() => {
    const el = track.current;
    if (!el || !el.firstElementChild) return;
    const w = el.firstElementChild.getBoundingClientRect().width || 1;
    setIndex(Math.min(count, Math.round(el.scrollLeft / w) + 1));
  }, [count]);

  useEffect(() => {
    const el = track.current;
    el?.addEventListener("scroll", update, { passive: true });
    return () => el?.removeEventListener("scroll", update);
  }, [update]);

  const move = (dir) => {
    const el = track.current;
    if (!el) return;
    el.scrollBy({ left: dir * el.clientWidth * 0.9, behavior: "smooth" });
  };

  return (
    <div className={`pb-slider ${className}`}>
      <div className="pb-slider-track" ref={track} role="list" aria-label={label}>
        {children}
      </div>
      {count > 1 && (
        <div className="pb-slider-nav">
          <button type="button" onClick={() => move(-1)} aria-label="Previous" disabled={index <= 1}>
            <ChevronLeft size={18} />
          </button>
          <span className="pb-slider-count">
            {index} / {count}
          </span>
          <button type="button" onClick={() => move(1)} aria-label="Next" disabled={index >= count}>
            <ChevronRight size={18} />
          </button>
        </div>
      )}
    </div>
  );
}
