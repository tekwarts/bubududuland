// Purely decorative Bubu & Dudu touches: drifting hearts and paw-print trails.
// Hidden from assistive tech and frozen when the visitor prefers reduced motion.

const HEARTS = [
  { left: "4%", delay: "0s", size: 16, dur: "14s" },
  { left: "14%", delay: "5s", size: 11, dur: "17s" },
  { left: "27%", delay: "9s", size: 14, dur: "15s" },
  { left: "48%", delay: "2s", size: 10, dur: "19s" },
  { left: "66%", delay: "7s", size: 15, dur: "16s" },
  { left: "81%", delay: "11s", size: 12, dur: "18s" },
  { left: "93%", delay: "4s", size: 17, dur: "14s" },
];

export default function CuteDecor() {
  return (
    <div className="cute-decor" aria-hidden="true">
      {HEARTS.map((h, i) => (
        <span
          key={i}
          className="float-heart"
          style={{ left: h.left, animationDelay: h.delay, animationDuration: h.dur, fontSize: h.size }}
        >
          ♥
        </span>
      ))}
    </div>
  );
}

export function PawPrint({ size = 22, className = "" }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} className={className} aria-hidden="true">
      <ellipse cx="16" cy="21" rx="7.5" ry="6.5" fill="currentColor" />
      <circle cx="7.5" cy="13" r="3.2" fill="currentColor" />
      <circle cx="12.5" cy="7.5" r="3.2" fill="currentColor" />
      <circle cx="19.5" cy="7.5" r="3.2" fill="currentColor" />
      <circle cx="24.5" cy="13" r="3.2" fill="currentColor" />
    </svg>
  );
}

export function PawDivider() {
  return (
    <div className="paw-divider" aria-hidden="true">
      {Array.from({ length: 9 }).map((_, i) => (
        <PawPrint key={i} size={20} className={i % 2 ? "paw-up" : "paw-down"} />
      ))}
    </div>
  );
}
