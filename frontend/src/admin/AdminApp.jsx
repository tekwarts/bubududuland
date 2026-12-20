import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Download,
  ImagePlus,
  LayoutDashboard,
  LogOut,
  Mail,
  Package,
  Pencil,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Store,
  Trash2,
  X,
} from "lucide-react";
import { MemoryRouter } from "react-router";
import { accountApi, adminApi, adminConfig, adminGoogleSession, adminLogin } from "../api/client";
import { PARK_ZONES } from "../data/parkZones";
import { LANGUAGES } from "../i18n/translations";
import ProductVisual from "../components/ProductVisual";
import ProductCard from "../components/ProductCard";
import { LocaleProvider } from "../context/LocaleContext";
import { CartProvider } from "../context/CartContext";
import { compressImage } from "./imageUpload";

const TOKEN_KEY = "bubududuland_admin_token";
const MOODS = ["Cozy", "Playful", "Adventure", "Sweet", "Breezy"];
const LANDS = PARK_ZONES.map((z) => z.land);
const EXTRA_LANGS = LANGUAGES.filter((l) => l.code !== "en");
const MAX_IMAGES = 8;
// Must match backend app/currencies.py
const LOCAL_CURRENCIES = [
  { code: "EUR", symbol: "€", zeroDecimal: false },
  { code: "GBP", symbol: "£", zeroDecimal: false },
  { code: "JPY", symbol: "¥", zeroDecimal: true },
  { code: "CAD", symbol: "CA$", zeroDecimal: false },
  { code: "AUD", symbol: "A$", zeroDecimal: false },
];
const CURRENCY_DIVISOR = Object.fromEntries(LOCAL_CURRENCIES.map((c) => [c.code, c.zeroDecimal ? 1 : 100]));

function formatOrderAmount(amount, currency = "usd") {
  const code = currency.toUpperCase();
  const divisor = CURRENCY_DIVISOR[code] ?? 100;
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: code }).format(amount / divisor);
  } catch {
    return `${code} ${(amount / divisor).toFixed(2)}`;
  }
}

function readToken() {
  try {
    return sessionStorage.getItem(TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

function storeToken(token) {
  try {
    if (token) sessionStorage.setItem(TOKEN_KEY, token);
    else sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    // session storage unavailable — admin stays signed in for this tab only
  }
}

const dollars = (cents) => (cents == null ? "" : (cents / 100).toFixed(2));
const toCents = (value) => {
  const n = Number.parseFloat(String(value).replace(",", "."));
  return Number.isFinite(n) ? Math.round(n * 100) : null;
};

function emptyForm() {
  return {
    id: null,
    name: "",
    slug: "",
    subtitle: "",
    description: "",
    category: "",
    mood: "Cozy",
    land: LANDS[0],
    price: "",
    compareAt: "",
    badge: "",
    images: [],
    mockup_type: "photo",
    rating: 5,
    reviews_count: 0,
    active: true,
    version: null,
    prices: Object.fromEntries(LOCAL_CURRENCIES.map((c) => [c.code, ""])),
    details: { materials: "", dimensions: "", care: "" },
    variants: [newVariant("Standard")],
    translations: Object.fromEntries(
      EXTRA_LANGS.map((l) => [l.code, { name: "", subtitle: "", description: "" }])
    ),
  };
}

function newVariant(label = "") {
  return { id: null, label, color_hex: "#FFE5EC", in_stock: true, track: false, stock: "", stock_base: null, price: "", image_url: null };
}

const fromMinor = (amount, code) =>
  amount == null ? "" : CURRENCY_DIVISOR[code] === 1 ? String(amount) : (amount / 100).toFixed(2);
const toMinor = (value, code) => {
  const n = Number.parseFloat(String(value).replace(",", "."));
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * (CURRENCY_DIVISOR[code] ?? 100));
};

function formFromProduct(p) {
  const base = emptyForm();
  return {
    ...base,
    id: p.id,
    name: p.name,
    slug: p.slug,
    subtitle: p.subtitle,
    description: p.description,
    category: p.category,
    mood: p.mood,
    land: p.land,
    price: dollars(p.price_cents),
    compareAt: dollars(p.compare_at_cents),
    badge: p.badge || "",
    images: p.images?.length ? [...p.images] : [p.image_url],
    mockup_type: p.mockup_type,
    rating: p.rating,
    reviews_count: p.reviews_count,
    active: p.active !== false,
    version: p.version ?? null,
    prices: Object.fromEntries(LOCAL_CURRENCIES.map((c) => [c.code, fromMinor(p.prices?.[c.code], c.code)])),
    details: { ...base.details, ...(p.details || {}) },
    variants: p.variants.map((v) => ({
      ...v,
      track: v.stock != null,
      stock: v.stock == null ? "" : String(v.stock),
      stock_base: v.stock ?? null,
      price: v.price_cents == null ? "" : dollars(v.price_cents),
      image_url: v.image_url || null,
    })),
    translations: Object.fromEntries(
      EXTRA_LANGS.map((l) => [l.code, { ...base.translations[l.code], ...(p.translations?.[l.code] || {}) }])
    ),
  };
}

function payloadFromForm(f) {
  return {
    name: f.name.trim(),
    slug: f.slug.trim() || null,
    subtitle: f.subtitle.trim(),
    description: f.description.trim(),
    category: f.category.trim(),
    mood: f.mood,
    land: f.land,
    price_cents: toCents(f.price),
    compare_at_cents: f.compareAt === "" ? null : toCents(f.compareAt),
    badge: f.badge.trim() || null,
    images: f.images,
    mockup_type: f.mockup_type,
    rating: Number(f.rating) || 0,
    reviews_count: Number(f.reviews_count) || 0,
    active: f.active,
    expected_version: f.version,
    prices: Object.fromEntries(
      LOCAL_CURRENCIES.map((c) => [c.code, toMinor(f.prices[c.code], c.code)]).filter(([, v]) => v != null)
    ),
    details: {
      materials: f.details.materials.trim(),
      dimensions: f.details.dimensions.trim(),
      care: f.details.care.trim(),
    },
    variants: f.variants.map((v) => {
      const stock = v.track ? Math.max(0, Number.parseInt(v.stock, 10) || 0) : null;
      return {
        ...(v.id ? { id: v.id } : {}),
        label: v.label.trim(),
        color_hex: v.color_hex.toUpperCase(),
        in_stock: v.in_stock,
        stock,
        // Lets the server apply only this edit, keeping sales made meanwhile.
        stock_base: v.track ? v.stock_base : null,
        // Optional: this variant's own price (blank = product price).
        price_cents: v.price === "" || v.price == null ? null : toCents(v.price),
        image_url: v.image_url || null,
      };
    }),
    translations: f.translations,
  };
}

/** Shape the in-progress form like an API product, for the live preview card. */
function previewFromForm(f) {
  const payload = payloadFromForm(f);
  return {
    ...payload,
    id: f.id || "preview",
    slug: payload.slug || "preview",
    name: payload.name || "Your souvenir name",
    category: payload.category || "Category",
    price_cents: payload.price_cents ?? 0,
    image_url: f.images[0] || "/images/cuddle-pile.png",
    images: f.images.length ? f.images : ["/images/cuddle-pile.png"],
    mockup_type: f.images.length ? f.mockup_type : "photo",
    variants: payload.variants.map((v, i) => ({ id: v.id || `preview-${i}`, ...v })),
    translations: {},
  };
}

// ---------------------------------------------------------------------------

function LoginScreen({ onLogin }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // Hosted sites only allow Google sign-in with an ADMIN_EMAILS account.
  const [passwordLogin, setPasswordLogin] = useState(false);
  useEffect(() => {
    adminConfig()
      .then((cfg) => setPasswordLogin(!!cfg.password_login))
      .catch(() => {});
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await adminLogin(password);
      onLogin(res.token, res.using_default_password);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="admin-login-wrap">
      <form className="admin-login-card" onSubmit={submit}>
        <img src="/images/cuddle-pile.png" alt="" className="admin-login-mascot" />
        <h1>Shopkeeper Sign-in</h1>
        <p>Bubu &amp; Dudu Land admin — manage the souvenirs visitors can buy.</p>
        {passwordLogin && (
          <>
            <label className="admin-field">
              <span>Password (local development)</span>
              <input
                type="password"
                value={password}
                autoFocus
                autoComplete="current-password"
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            {error && <div className="admin-error">{error}</div>}
            <button type="submit" className="btn-primary" disabled={busy || !password}>
              {busy ? "Signing in…" : "Sign in"}
            </button>
            <div className="admin-login-or"><span>or</span></div>
          </>
        )}
        <a href="/account?next=admin" className="btn-secondary admin-google-link">
          Sign in with Google (admin accounts)
        </a>
        <a href="/" className="admin-back-link">← Back to the shop</a>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Shared helpers for the dashboard

const LOW_STOCK = 5;
const VIEWS = ["overview", "products", "orders", "subscribers"];

const variantSoldOut = (v) => !v.in_stock || v.stock === 0;

/** Stock summary for a product: tracked total, and a state used for badges and filters. */
function stockInfo(p) {
  const tracked = p.variants.filter((v) => v.stock != null);
  const total = tracked.length ? tracked.reduce((n, v) => n + v.stock, 0) : null;
  const soldOutCount = p.variants.filter(variantSoldOut).length;
  let state = "ok";
  if (soldOutCount === p.variants.length) state = "soldout";
  else if (soldOutCount > 0 || tracked.some((v) => v.stock > 0 && v.stock <= LOW_STOCK)) state = "low";
  return { total, state, soldOutCount, untracked: tracked.length === 0 };
}

function StockBadge({ product }) {
  const { total, state, soldOutCount, untracked } = stockInfo(product);
  if (state === "soldout") return <span className="admin-badge danger">Sold out</span>;
  const label = untracked ? "Not counted" : `${total} left`;
  if (state === "low") {
    const why = soldOutCount ? `${soldOutCount} variant${soldOutCount === 1 ? "" : "s"} out` : "Low";
    return (
      <span className="admin-badge warn" title={label}>
        {why}
        {!untracked && ` · ${total}`}
      </span>
    );
  }
  return <span className={`admin-badge ${untracked ? "muted" : "ok"}`}>{label}</span>;
}

function Switch({ checked, onChange, label, hideLabel = false, disabled = false }) {
  return (
    <label className={`admin-switch ${hideLabel ? "icon-only" : ""}`} title={hideLabel ? label : undefined}>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        aria-label={hideLabel ? label : undefined}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="admin-switch-track" aria-hidden="true" />
      {!hideLabel && <span className="admin-switch-label">{label}</span>}
    </label>
  );
}

function FilterChips({ options, value, onChange, label }) {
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

function PageHead({ title, subtitle, children }) {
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

function SearchInput({ value, onChange, placeholder, label }) {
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

function revenueText(orders) {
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

const fmtDate = (ts, withTime = false) =>
  ts ? (withTime ? new Date(ts * 1000).toLocaleString() : new Date(ts * 1000).toLocaleDateString()) : "—";

// ---------------------------------------------------------------------------
// Product editor (side sheet)

function SheetSection({ title, hint, children }) {
  return (
    <section className="admin-sheet-section">
      <div className="admin-sheet-section-head">
        <h3>{title}</h3>
        {hint && <p>{hint}</p>}
      </div>
      {children}
    </section>
  );
}

function ProductForm({ token, initial, categories, onCancel, onSaved, onAuthError }) {
  const [form, setForm] = useState(initial);
  const [baseline, setBaseline] = useState(() => JSON.stringify(initial));
  const [tab, setTab] = useState("en");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef(null);
  const formRef = useRef(null);
  const firstFieldRef = useRef(null);

  const dirty = JSON.stringify(form) !== baseline;

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const setVariant = (idx, key, value) =>
    setForm((f) => ({
      ...f,
      variants: f.variants.map((v, i) => (i === idx ? { ...v, [key]: value } : v)),
    }));
  const setTranslation = (lang, key, value) =>
    setForm((f) => ({
      ...f,
      translations: { ...f.translations, [lang]: { ...f.translations[lang], [key]: value } },
    }));
  const setDetail = (key, value) => setForm((f) => ({ ...f, details: { ...f.details, [key]: value } }));
  const setLocalPrice = (code, value) => setForm((f) => ({ ...f, prices: { ...f.prices, [code]: value } }));

  const requestClose = useCallback(() => {
    if (saving) return;
    if (dirty && !window.confirm("Discard your unsaved changes?")) return;
    onCancel();
  }, [dirty, saving, onCancel]);

  // Esc closes, Cmd/Ctrl+S saves; lock page scroll behind the sheet.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        requestClose();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        formRef.current?.requestSubmit();
      }
    };
    // Capture phase on window runs first, so extensions/widgets that swallow keys can't block it.
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [requestClose]);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    firstFieldRef.current?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const handleFiles = async (fileList) => {
    const files = Array.from(fileList || []).slice(0, MAX_IMAGES - form.images.length);
    if (!files.length) {
      if (fileList?.length) setError(`Up to ${MAX_IMAGES} photos per souvenir.`);
      return;
    }
    setUploading(true);
    setError("");
    try {
      for (const file of files) {
        const ready = await compressImage(file);
        const { url } = await adminApi.uploadImage(token, ready);
        setForm((f) => ({ ...f, images: [...f.images, url].slice(0, MAX_IMAGES), mockup_type: "photo" }));
      }
    } catch (err) {
      if (err.status === 401 || err.status === 403) onAuthError();
      setError(err.message);
    } finally {
      setUploading(false);
    }
  };

  const moveImage = (idx, delta) =>
    setForm((f) => {
      const images = [...f.images];
      const [img] = images.splice(idx, 1);
      images.splice(idx + delta, 0, img);
      return { ...f, images };
    });
  const removeImage = (idx) => setForm((f) => ({ ...f, images: f.images.filter((_, i) => i !== idx) }));

  const reloadLatest = async () => {
    try {
      const latest = formFromProduct(await adminApi.getProduct(token, form.id));
      setForm(latest);
      setBaseline(JSON.stringify(latest));
      setConflict(false);
      setError("Loaded the latest version. Re-apply your changes and save again.");
    } catch (err) {
      setError(err.message);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (saving || uploading) return;
    setError("");
    const payload = payloadFromForm(form);
    if (!payload.name) {
      setTab("en");
      return setError("Give the souvenir a name.");
    }
    if (!payload.images.length) return setError("Please upload at least one product photo.");
    if (payload.price_cents == null || payload.price_cents < 50) return setError("Price must be at least $0.50.");
    if (!payload.category) return setError("Pick or type a category.");
    if (payload.variants.some((v) => !v.label)) return setError("Every variant needs a label.");
    if (payload.variants.some((v) => v.price_cents != null && v.price_cents < 50))
      return setError("Variant prices must be at least $0.50.");
    setSaving(true);
    try {
      const saved = form.id
        ? await adminApi.updateProduct(token, form.id, payload)
        : await adminApi.createProduct(token, payload);
      onSaved(saved, !form.id);
    } catch (err) {
      if (err.status === 401 || err.status === 403) onAuthError();
      setConflict(err.status === 409);
      setError(err.message);
      setSaving(false);
    }
  };

  const previewProduct = previewFromForm(form);
  const translated = (code) => Object.values(form.translations[code] || {}).some((v) => v.trim());

  return (
    <div
      className="admin-sheet-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <form
        ref={formRef}
        className="admin-sheet"
        onSubmit={submit}
        noValidate
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-sheet-title"
      >
        <header className="admin-sheet-head">
          <div className="admin-sheet-titles">
            <span className="admin-eyebrow">{form.id ? "Edit souvenir" : "New souvenir"}</span>
            <h2 id="admin-sheet-title">{form.name.trim() || "Untitled souvenir"}</h2>
          </div>
          <Switch checked={form.active} onChange={(v) => set("active", v)} label={form.active ? "Live" : "Hidden"} />
          <button type="button" className="admin-icon-btn" onClick={requestClose} aria-label="Close editor">
            <X size={18} />
          </button>
        </header>

        <div className="admin-sheet-body">
          <div className="admin-sheet-main">
            <SheetSection title="Story & details" hint="What shoppers read on the product page.">
              <div className="admin-lang-tabs" role="tablist" aria-label="Language">
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === "en"}
                  className={tab === "en" ? "active" : ""}
                  onClick={() => setTab("en")}
                >
                  🇺🇸 English
                </button>
                {EXTRA_LANGS.map((l) => (
                  <button
                    key={l.code}
                    type="button"
                    role="tab"
                    aria-selected={tab === l.code}
                    className={tab === l.code ? "active" : ""}
                    onClick={() => setTab(l.code)}
                    title={translated(l.code) ? "Has translated copy" : "Falls back to English"}
                  >
                    {l.flag} {l.label}
                    <span className={`admin-dot ${translated(l.code) ? "on" : ""}`} aria-hidden="true" />
                  </button>
                ))}
              </div>

              {tab === "en" ? (
                <>
                  <label className="admin-field">
                    <span>Name *</span>
                    <input
                      ref={firstFieldRef}
                      maxLength={140}
                      value={form.name}
                      onChange={(e) => set("name", e.target.value)}
                    />
                  </label>
                  <label className="admin-field">
                    <span>Subtitle</span>
                    <input maxLength={200} value={form.subtitle} onChange={(e) => set("subtitle", e.target.value)} />
                  </label>
                  <label className="admin-field">
                    <span>About this souvenir</span>
                    <textarea
                      rows={4}
                      maxLength={2000}
                      placeholder="The story, what makes it special… Leave a blank line between paragraphs."
                      value={form.description}
                      onChange={(e) => set("description", e.target.value)}
                    />
                  </label>
                  <div className="admin-row">
                    <label className="admin-field">
                      <span>Materials</span>
                      <input
                        maxLength={300}
                        placeholder="e.g. Super-soft minky plush"
                        value={form.details.materials}
                        onChange={(e) => setDetail("materials", e.target.value)}
                      />
                    </label>
                    <label className="admin-field">
                      <span>Size</span>
                      <input
                        maxLength={200}
                        placeholder="e.g. 20 × 15 cm"
                        value={form.details.dimensions}
                        onChange={(e) => setDetail("dimensions", e.target.value)}
                      />
                    </label>
                  </div>
                  <label className="admin-field">
                    <span>Care</span>
                    <input
                      maxLength={300}
                      placeholder="e.g. Hand wash cold, air dry"
                      value={form.details.care}
                      onChange={(e) => setDetail("care", e.target.value)}
                    />
                  </label>
                </>
              ) : (
                <>
                  <p className="admin-hint">
                    Optional. Shoppers browsing in {EXTRA_LANGS.find((l) => l.code === tab)?.label} see this copy;
                    empty fields fall back to English.
                  </p>
                  <label className="admin-field">
                    <span>Name</span>
                    <input
                      maxLength={140}
                      placeholder={form.name}
                      value={form.translations[tab].name}
                      onChange={(e) => setTranslation(tab, "name", e.target.value)}
                    />
                  </label>
                  <label className="admin-field">
                    <span>Subtitle</span>
                    <input
                      maxLength={200}
                      placeholder={form.subtitle}
                      value={form.translations[tab].subtitle}
                      onChange={(e) => setTranslation(tab, "subtitle", e.target.value)}
                    />
                  </label>
                  <label className="admin-field">
                    <span>Description</span>
                    <textarea
                      rows={4}
                      maxLength={2000}
                      placeholder={form.description}
                      value={form.translations[tab].description}
                      onChange={(e) => setTranslation(tab, "description", e.target.value)}
                    />
                  </label>
                </>
              )}
            </SheetSection>

            <SheetSection
              title="Pricing"
              hint="Other shoppers see the USD price converted (marked “≈”). A local price is charged exactly, e.g. ¥2800 instead of ¥2743."
            >
              <div className="admin-row">
                <label className="admin-field">
                  <span>Price (USD) *</span>
                  <div className="admin-affix">
                    <span>$</span>
                    <input
                      inputMode="decimal"
                      placeholder="24.00"
                      value={form.price}
                      onChange={(e) => set("price", e.target.value)}
                    />
                  </div>
                </label>
                <label className="admin-field">
                  <span>Compare-at price</span>
                  <div className="admin-affix">
                    <span>$</span>
                    <input
                      inputMode="decimal"
                      placeholder="optional"
                      value={form.compareAt}
                      onChange={(e) => set("compareAt", e.target.value)}
                    />
                  </div>
                </label>
              </div>
              <div className="admin-field">
                <span>Exact local prices (optional)</span>
                <div className="admin-local-prices">
                  {LOCAL_CURRENCIES.map((c) => (
                    <label key={c.code}>
                      <small>
                        {c.symbol} {c.code}
                      </small>
                      <input
                        inputMode={c.zeroDecimal ? "numeric" : "decimal"}
                        placeholder="auto"
                        value={form.prices[c.code]}
                        onChange={(e) => setLocalPrice(c.code, e.target.value)}
                        aria-label={`${c.code} price`}
                      />
                    </label>
                  ))}
                </div>
              </div>
            </SheetSection>

            <SheetSection title="Organization" hint="Where it appears in the shop.">
              <div className="admin-row">
                <label className="admin-field">
                  <span>Category *</span>
                  <input
                    list="admin-categories"
                    maxLength={40}
                    value={form.category}
                    onChange={(e) => set("category", e.target.value)}
                  />
                  <datalist id="admin-categories">
                    {categories.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </label>
                <label className="admin-field">
                  <span>Badge</span>
                  <input
                    maxLength={40}
                    placeholder="e.g. New Arrival"
                    value={form.badge}
                    onChange={(e) => set("badge", e.target.value)}
                  />
                </label>
              </div>
              <div className="admin-row">
                <label className="admin-field">
                  <span>Park land</span>
                  <select value={form.land} onChange={(e) => set("land", e.target.value)}>
                    {LANDS.map((l) => (
                      <option key={l}>{l}</option>
                    ))}
                  </select>
                </label>
                <label className="admin-field">
                  <span>Mood</span>
                  <select value={form.mood} onChange={(e) => set("mood", e.target.value)}>
                    {MOODS.map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                </label>
              </div>
            </SheetSection>

            <SheetSection
              title="Variants & stock"
              hint="Leave a variant's price blank to use the product price. Turn on “Count” to sell out automatically at 0."
            >
              <div className="admin-variants">
                <div className="admin-variant-head" aria-hidden="true">
                  <span>Color</span>
                  <span>Label</span>
                  <span>Price</span>
                  <span>On sale</span>
                  <span>Stock</span>
                  <span />
                </div>
                {form.variants.map((v, idx) => (
                  <div key={v.id || `new-${idx}`} className="admin-variant-row">
                    <input
                      type="color"
                      value={v.color_hex}
                      onChange={(e) => setVariant(idx, "color_hex", e.target.value)}
                      aria-label={`Variant ${idx + 1} color`}
                    />
                    <input
                      value={v.label}
                      maxLength={80}
                      placeholder="Label (e.g. Honey Brown)"
                      onChange={(e) => setVariant(idx, "label", e.target.value)}
                      aria-label={`Variant ${idx + 1} label`}
                    />
                    <input
                      className="admin-variant-price"
                      inputMode="decimal"
                      value={v.price ?? ""}
                      placeholder={form.price ? `$${form.price}` : "$ price"}
                      onChange={(e) => setVariant(idx, "price", e.target.value)}
                      aria-label={`Variant ${idx + 1} price`}
                    />
                    <Switch
                      checked={v.in_stock}
                      onChange={(val) => setVariant(idx, "in_stock", val)}
                      label="On sale"
                    />
                    <div className="admin-variant-stock">
                      <label className="admin-mini-toggle" title="Count stock; sells out automatically at 0">
                        <input
                          type="checkbox"
                          checked={v.track}
                          onChange={(e) => setVariant(idx, "track", e.target.checked)}
                        />
                        <span>Count</span>
                      </label>
                      {v.track && (
                        <input
                          className="admin-stock-input"
                          type="number"
                          min={0}
                          max={1000000}
                          value={v.stock}
                          placeholder="Qty"
                          onChange={(e) => setVariant(idx, "stock", e.target.value)}
                          aria-label={`Variant ${idx + 1} stock quantity`}
                        />
                      )}
                    </div>
                    <button
                      type="button"
                      className="admin-icon-btn"
                      disabled={form.variants.length === 1}
                      onClick={() => set("variants", form.variants.filter((_, i) => i !== idx))}
                      aria-label={`Remove variant ${idx + 1}`}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
                {form.variants.length < 12 && (
                  <button
                    type="button"
                    className="admin-ghost-btn"
                    onClick={() => set("variants", [...form.variants, newVariant()])}
                  >
                    <Plus size={14} /> Add variant
                  </button>
                )}
              </div>
            </SheetSection>
          </div>

          <aside className="admin-sheet-aside">
            <SheetSection title="Photos" hint={`First photo is the cover · up to ${MAX_IMAGES}`}>
              <div
                className={`admin-dropzone ${dragOver ? "over" : ""}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  handleFiles(e.dataTransfer.files);
                }}
                onClick={() => fileRef.current?.click()}
                role="button"
                tabIndex={0}
                aria-label="Upload photos"
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && fileRef.current?.click()}
              >
                {form.images.length ? (
                  <ProductVisual product={previewProduct} colorHex={form.variants[0]?.color_hex} size={180} />
                ) : (
                  <div className="admin-dropzone-empty">
                    <ImagePlus size={30} />
                    <strong>Drop photos here</strong>
                    <span>or click to choose · big phone photos are resized for you</span>
                  </div>
                )}
                {uploading && <div className="admin-dropzone-busy">Uploading…</div>}
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                multiple
                hidden
                onChange={(e) => {
                  handleFiles(e.target.files);
                  e.target.value = "";
                }}
              />
              {form.images.length > 0 && (
                <div className="admin-gallery" aria-label="Product photos">
                  {form.images.map((src, idx) => (
                    <div key={src} className={`admin-gallery-item ${idx === 0 ? "cover" : ""}`}>
                      <img src={src} alt={`Photo ${idx + 1}`} />
                      {idx === 0 && <span className="admin-gallery-tag">Cover</span>}
                      <div className="admin-gallery-actions">
                        <button type="button" disabled={idx === 0} onClick={() => moveImage(idx, -1)} aria-label="Move left">
                          <ChevronLeft size={14} />
                        </button>
                        <button type="button" onClick={() => removeImage(idx)} aria-label={`Remove photo ${idx + 1}`}>
                          <Trash2 size={13} />
                        </button>
                        <button
                          type="button"
                          disabled={idx === form.images.length - 1}
                          onClick={() => moveImage(idx, 1)}
                          aria-label="Move right"
                        >
                          <ChevronRight size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                  {form.images.length < MAX_IMAGES && (
                    <button
                      type="button"
                      className="admin-gallery-add"
                      onClick={() => fileRef.current?.click()}
                      aria-label="Add photos"
                    >
                      <Plus size={20} />
                    </button>
                  )}
                </div>
              )}
              {form.mockup_type !== "photo" && (
                <p className="admin-hint">This item uses an illustrated mockup. Uploading a photo switches it to the photo.</p>
              )}
            </SheetSection>

            <SheetSection title="Shop card preview">
              <div className="admin-preview" aria-hidden="true">
                <LocaleProvider>
                  <CartProvider>
                    <MemoryRouter>
                      <ProductCard key={JSON.stringify(previewProduct.variants)} product={previewProduct} />
                    </MemoryRouter>
                  </CartProvider>
                </LocaleProvider>
              </div>
            </SheetSection>
          </aside>
        </div>

        <footer className="admin-sheet-foot">
          <div className="admin-sheet-status" aria-live="polite">
            {error ? (
              <span className="admin-inline-error">
                <AlertTriangle size={15} /> {error}
                {conflict && (
                  <button type="button" className="admin-ghost-btn" onClick={reloadLatest}>
                    Load latest version
                  </button>
                )}
              </span>
            ) : dirty ? (
              <span className="admin-unsaved">● Unsaved changes</span>
            ) : (
              <span className="admin-muted">{form.id ? "No changes" : "Fill in the details to publish"}</span>
            )}
          </div>
          <button type="button" className="admin-btn" onClick={requestClose}>
            Cancel
          </button>
          <button type="submit" className="admin-btn primary" disabled={saving || uploading}>
            {saving ? "Saving…" : form.id ? "Save changes" : "Publish souvenir"}
            <kbd>⌘S</kbd>
          </button>
        </footer>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Overview

function OverviewPanel({ products, orders, subs, onOpenProduct, go }) {
  const live = products.filter((p) => p.active).length;
  const paid = (orders || []).filter((o) => o.status === "paid");
  const weekAgo = Date.now() / 1000 - 7 * 86400;
  const paidThisWeek = paid.filter((o) => o.created_at >= weekAgo).length;

  const attention = products
    .map((p) => ({ p, s: stockInfo(p) }))
    .filter(({ p, s }) => s.state !== "ok" || !p.active)
    .sort((a, b) => {
      const rank = (x) => (x.s.state === "soldout" ? 0 : x.s.state === "low" ? 1 : 2);
      return rank(a) - rank(b);
    });

  const kpis = [
    { label: "Paid revenue", value: orders ? revenueText(orders) : "…", sub: `${paid.length} paid orders`, to: "orders" },
    { label: "Paid this week", value: orders ? paidThisWeek : "…", sub: "last 7 days", to: "orders" },
    { label: "Live souvenirs", value: `${live}`, sub: `of ${products.length} in catalog`, to: "products" },
    { label: "Drop-alert sign-ups", value: subs ? subs.length : "…", sub: "email list", to: "subscribers" },
  ];

  return (
    <>
      <PageHead title="Overview" subtitle="What's happening in the shop today." />
      <div className="admin-kpis">
        {kpis.map((k) => (
          <button key={k.label} type="button" className="admin-kpi" onClick={() => go(k.to)}>
            <span className="admin-kpi-label">{k.label}</span>
            <strong className="admin-kpi-value">{k.value}</strong>
            <span className="admin-kpi-sub">{k.sub}</span>
          </button>
        ))}
      </div>

      <div className="admin-overview-grid">
        <section className="admin-card">
          <div className="admin-card-head">
            <h2>Needs attention</h2>
            <span className="admin-chip-count">{attention.length}</span>
          </div>
          {attention.length === 0 ? (
            <p className="admin-empty">All souvenirs are live and in stock. 🎉</p>
          ) : (
            <ul className="admin-attention">
              {attention.slice(0, 8).map(({ p, s }) => (
                <li key={p.id}>
                  <button type="button" onClick={() => onOpenProduct(p)}>
                    <span className="admin-thumb sm">
                      <img src={p.images?.[0] || p.image_url} alt="" />
                    </span>
                    <span className="admin-attention-name">{p.name}</span>
                    {s.state !== "ok" ? <StockBadge product={p} /> : <span className="admin-badge muted">Hidden</span>}
                    <ChevronRight size={16} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {attention.length > 8 && (
            <button type="button" className="admin-link-btn" onClick={() => go("products", "attention")}>
              View all {attention.length}
            </button>
          )}
        </section>

        <section className="admin-card">
          <div className="admin-card-head">
            <h2>Recent orders</h2>
            <button type="button" className="admin-link-btn" onClick={() => go("orders")}>
              All orders
            </button>
          </div>
          {!orders ? (
            <p className="admin-empty">Loading…</p>
          ) : orders.length === 0 ? (
            <p className="admin-empty">No orders yet. They appear here as soon as shoppers check out.</p>
          ) : (
            <ul className="admin-mini-orders">
              {orders.slice(0, 6).map((o) => (
                <li key={o.session_id}>
                  <div>
                    <strong>{o.customer_email || "Guest"}</strong>
                    <span>{fmtDate(o.created_at, true)}</span>
                  </div>
                  <span className="admin-mini-amount">{formatOrderAmount(o.total_cents, o.currency)}</span>
                  <span className={`admin-badge ${o.status === "paid" ? "ok" : "muted"}`}>
                    {STATUS_LABEL[o.status] || o.status}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Souvenirs

const SORTS = {
  name: { label: "Name A–Z", fn: (a, b) => a.name.localeCompare(b.name) },
  price_desc: { label: "Price: high → low", fn: (a, b) => b.price_cents - a.price_cents },
  price_asc: { label: "Price: low → high", fn: (a, b) => a.price_cents - b.price_cents },
  stock: {
    label: "Stock: lowest first",
    fn: (a, b) => (stockInfo(a).total ?? Infinity) - (stockInfo(b).total ?? Infinity),
  },
};

function ProductsPanel({ products, loading, initialFilter, onAdd, onOpen, onToggle, onDelete, busyIds }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState(initialFilter || "all");
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState("");

  useEffect(() => {
    if (initialFilter) setStatus(initialFilter);
  }, [initialFilter]);

  const categories = useMemo(() => [...new Set(products.map((p) => p.category))].sort(), [products]);

  const matchStatus = (p, s) => {
    const st = stockInfo(p).state;
    if (s === "live") return p.active;
    if (s === "hidden") return !p.active;
    if (s === "low") return st === "low";
    if (s === "soldout") return st === "soldout";
    if (s === "attention") return st !== "ok" || !p.active;
    return true;
  };

  const counts = useMemo(() => {
    const c = {};
    for (const s of ["all", "live", "hidden", "low", "soldout"]) c[s] = products.filter((p) => matchStatus(p, s)).length;
    return c;
  }, [products]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = products.filter(
      (p) =>
        matchStatus(p, status) &&
        (!category || p.category === category) &&
        (!q || [p.name, p.category, p.land, p.slug].some((v) => v.toLowerCase().includes(q)))
    );
    if (sort) list = [...list].sort(SORTS[sort].fn);
    return list;
  }, [products, query, status, category, sort]);

  const statusOptions = [
    { value: "all", label: "All", count: counts.all },
    { value: "live", label: "Live", count: counts.live },
    { value: "hidden", label: "Hidden", count: counts.hidden },
    { value: "low", label: "Low stock", count: counts.low, tone: counts.low ? "warn" : "" },
    { value: "soldout", label: "Sold out", count: counts.soldout, tone: counts.soldout ? "danger" : "" },
  ];
  if (status === "attention") statusOptions.push({ value: "attention", label: "Needs attention" });

  const filtersActive = query || status !== "all" || category;

  return (
    <>
      <PageHead
        title="Souvenirs"
        subtitle={`${products.length} items · ${counts.live} live in the shop`}
      >
        <button type="button" className="admin-btn primary" onClick={onAdd}>
          <Plus size={16} /> Add souvenir
        </button>
      </PageHead>

      <div className="admin-toolbar">
        <SearchInput value={query} onChange={setQuery} placeholder="Search name, category, land…" label="Search souvenirs" />
        <select className="admin-select" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category">
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select className="admin-select" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
          <option value="">Sort: catalog order</option>
          {Object.entries(SORTS).map(([k, s]) => (
            <option key={k} value={k}>
              {s.label}
            </option>
          ))}
        </select>
      </div>
      <FilterChips options={statusOptions} value={status} onChange={setStatus} label="Filter by status" />

      {loading ? (
        <div className="admin-table">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="admin-row-skeleton" />
          ))}
        </div>
      ) : (
        <div className="admin-table" role="table" aria-label="Souvenirs">
          <div className="admin-tr admin-th" role="row">
            <span role="columnheader">Souvenir</span>
            <span role="columnheader">Price</span>
            <span role="columnheader">Stock</span>
            <span role="columnheader">Live</span>
            <span role="columnheader" className="sr-only">
              Actions
            </span>
          </div>
          {filtered.map((p) => (
            <div key={p.id} className={`admin-tr ${p.active ? "" : "inactive"}`} role="row">
              <div className="admin-td-main" role="cell">
                <span className="admin-thumb">
                  <img src={p.images?.[0] || p.image_url} alt="" loading="lazy" />
                </span>
                <div className="admin-td-text">
                  <button type="button" className="admin-name-btn" onClick={() => onOpen(p)}>
                    {p.name}
                  </button>
                  <span className="admin-td-meta">
                    {p.category} · {p.land} · {p.variants.length} variant{p.variants.length === 1 ? "" : "s"}
                    {Object.keys(p.translations || {}).length > 0 &&
                      ` · ${Object.keys(p.translations).map((c) => c.toUpperCase()).join("/")}`}
                  </span>
                  <span className="admin-td-mobile">
                    ${(p.price_cents / 100).toFixed(2)} · <StockBadge product={p} />
                  </span>
                </div>
              </div>
              <div className="admin-td-price" role="cell">
                ${(p.price_cents / 100).toFixed(2)}
                {p.compare_at_cents ? <s>${(p.compare_at_cents / 100).toFixed(2)}</s> : null}
              </div>
              <div className="admin-td-stock" role="cell">
                <StockBadge product={p} />
              </div>
              <div role="cell">
                <Switch
                  checked={p.active}
                  disabled={busyIds.has(p.id)}
                  onChange={() => onToggle(p)}
                  label={p.active ? `${p.name} is live — hide from shop` : `${p.name} is hidden — show in shop`}
                  hideLabel
                />
              </div>
              <div className="admin-td-actions" role="cell">
                <button type="button" className="admin-icon-btn" onClick={() => onOpen(p)} aria-label={`Edit ${p.name}`} title="Edit">
                  <Pencil size={16} />
                </button>
                <button
                  type="button"
                  className="admin-icon-btn danger"
                  onClick={() => onDelete(p)}
                  aria-label={`Delete ${p.name}`}
                  title="Delete"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          ))}
          {filtered.length === 0 && (
            <div className="admin-empty-state">
              <p>No souvenirs match these filters.</p>
              {filtersActive && (
                <button
                  type="button"
                  className="admin-ghost-btn"
                  onClick={() => {
                    setQuery("");
                    setStatus("all");
                    setCategory("");
                  }}
                >
                  Clear filters
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Orders & subscribers

const STATUS_LABEL = { paid: "Paid", unpaid: "Awaiting payment", expired: "Expired", failed: "Failed" };

function OrdersPanel({ orders, error }) {
  const [status, setStatus] = useState("all");
  const [query, setQuery] = useState("");

  if (error) return <div className="admin-error">{error}</div>;
  if (!orders) return <p className="admin-empty">Loading orders…</p>;

  const count = (s) => orders.filter((o) => o.status === s).length;
  const q = query.trim().toLowerCase();
  const filtered = orders.filter(
    (o) =>
      (status === "all" || o.status === status) &&
      (!q ||
        (o.customer_email || "guest").toLowerCase().includes(q) ||
        o.items.some((i) => i.name.toLowerCase().includes(q)))
  );

  return (
    <>
      <PageHead
        title="Orders"
        subtitle={`${count("paid")} paid · ${revenueText(orders)} revenue (latest ${orders.length} checkouts)`}
      />
      <div className="admin-toolbar">
        <SearchInput value={query} onChange={setQuery} placeholder="Search email or item…" label="Search orders" />
      </div>
      <FilterChips
        label="Filter by order status"
        value={status}
        onChange={setStatus}
        options={[
          { value: "all", label: "All", count: orders.length },
          ...Object.keys(STATUS_LABEL).map((s) => ({ value: s, label: STATUS_LABEL[s], count: count(s) })),
        ]}
      />
      {filtered.length === 0 ? (
        <div className="admin-empty-state">
          <p>{orders.length ? "No orders match these filters." : "No orders yet. They appear here as soon as shoppers check out."}</p>
        </div>
      ) : (
        <div className="admin-table">
          {filtered.map((o) => (
            <details key={o.session_id} className="admin-order">
              <summary>
                <div className="admin-td-text">
                  <strong>{o.customer_email || "Guest"}</strong>
                  <span className="admin-td-meta">
                    {fmtDate(o.created_at, true)} · {o.items.reduce((n, i) => n + i.quantity, 0)} items ·{" "}
                    {o.mode === "demo" ? "Demo" : "Stripe"}
                  </span>
                </div>
                <span className="admin-mini-amount">{formatOrderAmount(o.total_cents, o.currency)}</span>
                <span className={`admin-badge ${o.status === "paid" ? "ok" : o.status === "failed" ? "danger" : "muted"}`}>
                  {STATUS_LABEL[o.status] || o.status}
                </span>
                <ChevronRight size={16} className="admin-order-chevron" aria-hidden="true" />
              </summary>
              <div className="admin-order-body">
                {o.items.map((i, idx) => (
                  <div key={idx} className="admin-order-line">
                    <span>
                      {i.quantity}× {i.name} <em>({i.variant_label})</em>
                    </span>
                    <span>{formatOrderAmount(i.line_total_cents, o.currency)}</span>
                  </div>
                ))}
                {o.promo_code && (
                  <div className="admin-order-line">
                    <span>Promo {o.promo_code}</span>
                    <span>−{formatOrderAmount(o.discount_cents, o.currency)}</span>
                  </div>
                )}
                <div className="admin-order-line">
                  <span>Shipping</span>
                  <span>{formatOrderAmount(o.shipping_cents, o.currency)}</span>
                </div>
                {o.gift_note && <div className="admin-order-note">Postcard: “{o.gift_note}”</div>}
                <div className="admin-hint">Session {o.session_id}</div>
              </div>
            </details>
          ))}
        </div>
      )}
    </>
  );
}

function SubscribersPanel({ subs, error }) {
  const [query, setQuery] = useState("");
  if (error) return <div className="admin-error">{error}</div>;
  if (!subs) return <p className="admin-empty">Loading sign-ups…</p>;

  const q = query.trim().toLowerCase();
  const filtered = q ? subs.filter((s) => s.email.toLowerCase().includes(q)) : subs;

  const downloadCsv = () => {
    const rows = [
      ["email", "language", "signed_up"],
      ...subs.map((s) => [s.email, s.language || "", s.created_at ? new Date(s.created_at * 1000).toISOString() : ""]),
    ];
    const blob = new Blob([rows.map((r) => r.join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "drop-alert-subscribers.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <>
      <PageHead
        title="Drop alerts"
        subtitle={`${subs.length} email sign-up${subs.length === 1 ? "" : "s"} for new drops and offers`}
      >
        {subs.length > 0 && (
          <button type="button" className="admin-btn" onClick={downloadCsv}>
            <Download size={16} /> Download CSV
          </button>
        )}
      </PageHead>
      {subs.length === 0 ? (
        <div className="admin-empty-state">
          <p>No sign-ups yet. Shoppers join from the “Never miss a drop” box on the shop.</p>
        </div>
      ) : (
        <>
          <div className="admin-toolbar">
            <SearchInput value={query} onChange={setQuery} placeholder="Search email…" label="Search sign-ups" />
          </div>
          <div className="admin-table">
            {filtered.map((s) => (
              <div key={s.email} className="admin-sub-row">
                <strong>{s.email}</strong>
                <span className="admin-badge muted">{(s.language || "—").toUpperCase()}</span>
                <span className="admin-td-meta">{fmtDate(s.created_at)}</span>
              </div>
            ))}
            {filtered.length === 0 && <div className="admin-empty-state"><p>No sign-ups match “{query}”.</p></div>}
          </div>
        </>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------

function readView() {
  const v = window.location.hash.replace(/^#\/?/, "").split("?")[0];
  return VIEWS.includes(v) ? v : "overview";
}

export default function AdminApp() {
  const [token, setToken] = useState(readToken);
  const [defaultPw, setDefaultPw] = useState(false);
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState(null);
  const [subs, setSubs] = useState(null);
  const [ordersError, setOrdersError] = useState("");
  const [subsError, setSubsError] = useState("");
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(null);
  const [view, setView] = useState(readView);
  const [productFilter, setProductFilter] = useState(null);
  const [busyIds, setBusyIds] = useState(() => new Set());
  const [notice, setNotice] = useState("");
  // Without a token, first check for a Google sign-in on an admin email.
  const [checkingGoogle, setCheckingGoogle] = useState(() => !readToken());

  useEffect(() => {
    document.title = "Admin — Bubu & Dudu Land";
    document.body.classList.add("admin-body");
    const onHash = () => setView(readView());
    window.addEventListener("hashchange", onHash);
    return () => {
      document.body.classList.remove("admin-body");
      window.removeEventListener("hashchange", onHash);
    };
  }, []);

  const go = useCallback((next, filter = null) => {
    setProductFilter(filter);
    if (readView() !== next) window.location.hash = `/${next}`;
    setView(next);
    window.scrollTo({ top: 0 });
  }, []);

  useEffect(() => {
    if (token || !checkingGoogle) return;
    adminGoogleSession()
      .then((res) => {
        storeToken(res.token);
        setDefaultPw(false);
        setToken(res.token);
      })
      .catch(() => {})
      .finally(() => setCheckingGoogle(false));
  }, [token, checkingGoogle]);

  // Session expired: drop the token (a Google admin is let back in on the next visit).
  const signOut = useCallback(() => {
    storeToken("");
    setToken("");
    setProducts([]);
    setOrders(null);
    setSubs(null);
  }, []);

  // The Sign out button also ends the Google session, so the admin really is signed out.
  const signOutEverywhere = useCallback(() => {
    accountApi.logout().catch(() => {});
    signOut();
  }, [signOut]);

  const load = useCallback(
    async (isRefresh = false) => {
      if (!token) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError("");
      const onErr = (setter) => (err) => {
        if (err.status === 401 || err.status === 403) signOut();
        else setter(err.message);
      };
      // Orders and sign-ups load alongside the catalog but never block it.
      adminApi.listOrders(token).then((o) => {
        setOrders(o);
        setOrdersError("");
      }, onErr(setOrdersError));
      adminApi.listSubscribers(token).then((s) => {
        setSubs(s);
        setSubsError("");
      }, onErr(setSubsError));
      try {
        const [me, list] = await Promise.all([adminApi.me(token), adminApi.listProducts(token)]);
        setDefaultPw(me.using_default_password);
        setProducts(list);
      } catch (err) {
        onErr(setError)(err);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token, signOut]
  );

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!notice) return undefined;
    const id = setTimeout(() => setNotice(""), 2800);
    return () => clearTimeout(id);
  }, [notice]);

  const categories = useMemo(() => [...new Set(products.map((p) => p.category))].sort(), [products]);
  const attentionCount = useMemo(
    () => products.filter((p) => !p.active || stockInfo(p).state !== "ok").length,
    [products]
  );

  const handleSaved = (saved, isNew) => {
    setProducts((prev) => (isNew ? [saved, ...prev] : prev.map((p) => (p.id === saved.id ? saved : p))));
    setEditing(null);
    setNotice(isNew ? `“${saved.name}” is now in the shop!` : `Saved “${saved.name}”.`);
  };

  // Open the editor on the freshest copy (live stock, latest version).
  const openEditor = async (p) => {
    try {
      setEditing(formFromProduct(await adminApi.getProduct(token, p.id)));
    } catch (err) {
      if (err.status === 401 || err.status === 403) signOut();
      else setError(err.message);
    }
  };

  const toggleActive = async (p) => {
    setBusyIds((s) => new Set(s).add(p.id));
    try {
      const saved = await adminApi.updateProduct(token, p.id, payloadFromForm({ ...formFromProduct(p), active: !p.active }));
      setProducts((prev) => prev.map((x) => (x.id === saved.id ? saved : x)));
      setNotice(saved.active ? `“${saved.name}” is live.` : `“${saved.name}” is hidden from the shop.`);
    } catch (err) {
      if (err.status === 401 || err.status === 403) signOut();
      else setError(err.message);
    } finally {
      setBusyIds((s) => {
        const n = new Set(s);
        n.delete(p.id);
        return n;
      });
    }
  };

  const remove = async (p) => {
    if (!window.confirm(`Delete “${p.name}” permanently? Shoppers will no longer be able to buy it.`)) return;
    try {
      await adminApi.deleteProduct(token, p.id);
      setProducts((prev) => prev.filter((x) => x.id !== p.id));
      setNotice(`Deleted “${p.name}”.`);
    } catch (err) {
      if (err.status === 401 || err.status === 403) signOut();
      else setError(err.message);
    }
  };

  if (!token && checkingGoogle) {
    return <div className="admin-login-wrap" aria-busy="true" />;
  }

  if (!token) {
    return (
      <LoginScreen
        onLogin={(tok, usingDefault) => {
          storeToken(tok);
          setDefaultPw(usingDefault);
          setToken(tok);
        }}
      />
    );
  }

  const nav = [
    { id: "overview", label: "Overview", icon: LayoutDashboard, badge: attentionCount || null, tone: "warn" },
    { id: "products", label: "Souvenirs", icon: Package, badge: products.length || null },
    { id: "orders", label: "Orders", icon: Receipt, badge: orders?.length ?? null },
    { id: "subscribers", label: "Drop alerts", icon: Mail, badge: subs?.length ?? null },
  ];

  return (
    <div className="admin-layout">
      <aside className="admin-sidebar">
        <div className="admin-brand">
          <img src="/images/cuddle-pile.png" alt="" />
          <div>
            <strong>Shopkeeper Desk</strong>
            <span>Bubu &amp; Dudu Land</span>
          </div>
        </div>
        <nav className="admin-nav" aria-label="Admin sections">
          {nav.map((n) => (
            <a
              key={n.id}
              href={`#/${n.id}`}
              className={view === n.id ? "active" : ""}
              aria-current={view === n.id ? "page" : undefined}
              onClick={(e) => {
                e.preventDefault();
                go(n.id);
              }}
            >
              <n.icon size={18} aria-hidden="true" />
              <span>{n.label}</span>
              {n.badge != null && <span className={`admin-nav-badge ${n.tone || ""}`}>{n.badge}</span>}
            </a>
          ))}
        </nav>
        <div className="admin-sidebar-foot">
          <button
            type="button"
            className="admin-side-btn"
            onClick={() => load(true)}
            disabled={refreshing || loading}
            aria-label="Refresh data"
          >
            <RefreshCw size={16} className={refreshing ? "spin" : ""} aria-hidden="true" />
            <span>Refresh</span>
          </button>
          <a href="/" className="admin-side-btn">
            <Store size={16} aria-hidden="true" />
            <span>View shop</span>
          </a>
          <button type="button" className="admin-side-btn" onClick={signOutEverywhere}>
            <LogOut size={16} aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <main className="admin-content">
        {defaultPw && (
          <div className="admin-warning" role="note">
            <AlertTriangle size={16} />
            <span>
              Using the default dev password. Set <code>ADMIN_PASSWORD</code> in <code>backend/.env</code> before going
              live.
            </span>
          </div>
        )}
        {error && view !== "orders" && view !== "subscribers" && <div className="admin-error">{error}</div>}

        {view === "overview" && (
          <OverviewPanel products={products} orders={orders} subs={subs} onOpenProduct={openEditor} go={go} />
        )}
        {view === "products" && (
          <ProductsPanel
            products={products}
            loading={loading}
            initialFilter={productFilter}
            busyIds={busyIds}
            onAdd={() => setEditing(emptyForm())}
            onOpen={openEditor}
            onToggle={toggleActive}
            onDelete={remove}
          />
        )}
        {view === "orders" && <OrdersPanel orders={orders} error={ordersError} />}
        {view === "subscribers" && <SubscribersPanel subs={subs} error={subsError} />}
      </main>

      {editing && (
        <ProductForm
          token={token}
          initial={editing}
          categories={categories}
          onCancel={() => setEditing(null)}
          onSaved={handleSaved}
          onAuthError={signOut}
        />
      )}

      {notice && (
        <div className="toast" role="status" aria-live="polite">
          {notice}
        </div>
      )}
    </div>
  );
}
