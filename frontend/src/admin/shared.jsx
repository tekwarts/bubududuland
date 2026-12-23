import { Search, X } from "lucide-react";

// Small pieces used by several admin pages.

// Must match backend app/currencies.py
export const LOCAL_CURRENCIES = [
  { code: "EUR", symbol: "€", zeroDecimal: false },
  { code: "GBP", symbol: "£", zeroDecimal: false },
  { code: "JPY", symbol: "¥", zeroDecimal: true },
  { code: "CAD", symbol: "CA$", zeroDecimal: false },
  { code: "AUD", symbol: "A$", zeroDecimal: false },
];
export const CURRENCY_DIVISOR = Object.fromEntries(LOCAL_CURRENCIES.map((c) => [c.code, c.zeroDecimal ? 1 : 100]));

export function formatOrderAmount(amount, currency = "usd") {
  const code = currency.toUpperCase();
  const divisor = CURRENCY_DIVISOR[code] ?? 100;
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: code }).format(amount / divisor);
  } catch {
    return `${code} ${(amount / divisor).toFixed(2)}`;
  }
}

export const STATUS_LABEL = { paid: "Paid", unpaid: "Awaiting payment", expired: "Expired", failed: "Failed" };

export function FilterChips({ options, value, onChange, label }) {
  return (
    <div className="admin-chips" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className={`admin-chip ${value === o.value ? "active" : ""} ${o.tone || ""}`}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
          {o.count != null && <span className="admin-chip-count">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function PageHead({ title, subtitle, children }) {
  return (
    <div className="admin-page-head">
      <div>
        <h1 className="admin-page-title">{title}</h1>
        {subtitle && <p className="admin-page-sub">{subtitle}</p>}
      </div>
      {children && <div className="admin-page-actions">{children}</div>}
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder, label }) {
  return (
    <div className="admin-search">
      <Search size={16} aria-hidden="true" />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={label} />
      {value && (
        <button type="button" onClick={() => onChange("")} aria-label="Clear search">
          <X size={14} />
        </button>
      )}
    </div>
  );
}

export function revenueText(orders) {
  const byCurrency = orders
    .filter((o) => o.status === "paid")
    .reduce((acc, o) => {
      const code = (o.currency || "usd").toUpperCase();
      acc[code] = (acc[code] || 0) + o.total_cents;
      return acc;
    }, {});
  return (
    Object.entries(byCurrency)
      .map(([code, amount]) => formatOrderAmount(amount, code))
      .join(" + ") || formatOrderAmount(0)
  );
}

export const fmtDate = (ts, withTime = false) =>
  ts ? (withTime ? new Date(ts * 1000).toLocaleString() : new Date(ts * 1000).toLocaleDateString()) : "—";
