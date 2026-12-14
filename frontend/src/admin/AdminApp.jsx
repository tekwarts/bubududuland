import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  ImagePlus,
  LogOut,
  Pencil,
  Plus,
  Receipt,
  Search,
  Store,
  Trash2,
  X,
} from "lucide-react";
import { accountApi, adminApi, adminGoogleSession, adminLogin } from "../api/client";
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
  return { id: null, label, color_hex: "#FFE5EC", in_stock: true, track: false, stock: "", stock_base: null };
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
        <label className="admin-field">
          <span>Password</span>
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
        <a href="/account?next=admin" className="btn-secondary admin-google-link">
          Sign in with Google (admin accounts)
        </a>
        <a href="/" className="admin-back-link">← Back to the shop</a>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------

function ProductForm({ token, initial, categories, onCancel, onSaved, onAuthError }) {
  const [form, setForm] = useState(initial);
  const [tab, setTab] = useState("en");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef(null);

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
      if (err.status === 401) onAuthError();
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
      const latest = await adminApi.getProduct(token, form.id);
      setForm(formFromProduct(latest));
      setConflict(false);
      setError("Loaded the latest version. Re-apply your changes and save again.");
    } catch (err) {
      setError(err.message);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    const payload = payloadFromForm(form);
    if (!payload.images.length) return setError("Please upload at least one product photo.");
    if (payload.price_cents == null || payload.price_cents < 50) return setError("Price must be at least $0.50.");
    if (payload.variants.some((v) => !v.label)) return setError("Every variant needs a label.");
    setSaving(true);
    try {
      const saved = form.id
        ? await adminApi.updateProduct(token, form.id, payload)
        : await adminApi.createProduct(token, payload);
      onSaved(saved, !form.id);
    } catch (err) {
      if (err.status === 401) onAuthError();
      setConflict(err.status === 409);
      setError(err.message);
      setSaving(false);
    }
  };

  const previewProduct = previewFromForm(form);

  return (
    <div className="backdrop" role="dialog" aria-modal="true" aria-label="Edit product">
      <form className="modal-card admin-form" onSubmit={submit}>
        <button type="button" className="modal-close-btn" onClick={onCancel} aria-label="Close">
          <X size={18} />
        </button>
        <h2>{form.id ? "Edit souvenir" : "Add a new souvenir"}</h2>

        <div className="admin-form-grid">
          {/* Image column */}
          <div>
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
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && fileRef.current?.click()}
            >
              {form.images.length ? (
                <ProductVisual
                  product={previewProduct}
                  colorHex={form.variants[0]?.color_hex}
                  size={190}
                />
              ) : (
                <div className="admin-dropzone-empty">
                  <ImagePlus size={34} />
                  <strong>Drop photos here</strong>
                  <span>or click to choose · up to {MAX_IMAGES} · big phone photos are resized for you</span>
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
              <p className="admin-hint">
                This item uses an illustrated mockup. Uploading a photo switches it to the photo.
              </p>
            )}

            <label className="admin-toggle">
              <input type="checkbox" checked={form.active} onChange={(e) => set("active", e.target.checked)} />
              <span>Visible in shop &amp; purchasable</span>
            </label>

            <div className="admin-preview" aria-hidden="true">
              <div className="admin-preview-label">Live preview</div>
              <LocaleProvider>
                <CartProvider>
                  <ProductCard
                    key={JSON.stringify(previewProduct.variants)}
                    product={previewProduct}
                    onOpenModal={() => {}}
                  />
                </CartProvider>
              </LocaleProvider>
            </div>
          </div>

          {/* Fields column */}
          <div className="admin-fields">
            <div className="admin-tabs" role="tablist" aria-label="Language">
              <button
                type="button"
                role="tab"
                aria-selected={tab === "en"}
                className={`pill-btn ${tab === "en" ? "active" : ""}`}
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
                  className={`pill-btn ${tab === l.code ? "active" : ""}`}
                  onClick={() => setTab(l.code)}
                >
                  {l.flag} {l.label}
                </button>
              ))}
            </div>

            {tab === "en" ? (
              <>
                <label className="admin-field">
                  <span>Name *</span>
                  <input required maxLength={140} value={form.name} onChange={(e) => set("name", e.target.value)} />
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
                  Optional. Shoppers browsing in {EXTRA_LANGS.find((l) => l.code === tab)?.label} see this
                  copy; empty fields fall back to English.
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
                    rows={3}
                    maxLength={2000}
                    placeholder={form.description}
                    value={form.translations[tab].description}
                    onChange={(e) => setTranslation(tab, "description", e.target.value)}
                  />
                </label>
              </>
            )}

            <div className="admin-row">
              <label className="admin-field">
                <span>Price (USD) *</span>
                <input
                  required
                  inputMode="decimal"
                  placeholder="24.00"
                  value={form.price}
                  onChange={(e) => set("price", e.target.value)}
                />
              </label>
              <label className="admin-field">
                <span>Compare-at price</span>
                <input
                  inputMode="decimal"
                  placeholder="optional"
                  value={form.compareAt}
                  onChange={(e) => set("compareAt", e.target.value)}
                />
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
            <p className="admin-hint">
              Shoppers elsewhere see the USD price converted (marked “≈”). If you set a local price, shoppers
              paying in that currency are charged exactly that amount, e.g. ¥2800 instead of ¥2743.
            </p>

            <div className="admin-row">
              <label className="admin-field">
                <span>Category *</span>
                <input
                  required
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

            <div className="admin-field">
              <span>Variants *</span>
              <div className="admin-variants">
                {form.variants.map((v, idx) => (
                  <div key={v.id || `new-${idx}`} className="admin-variant-row">
                    <input
                      type="color"
                      value={v.color_hex}
                      onChange={(e) => setVariant(idx, "color_hex", e.target.value)}
                      aria-label="Variant color"
                    />
                    <input
                      value={v.label}
                      maxLength={80}
                      placeholder="Label (e.g. Honey Brown)"
                      onChange={(e) => setVariant(idx, "label", e.target.value)}
                      aria-label="Variant label"
                    />
                    <label className="admin-mini-toggle" title="Available for sale">
                      <input
                        type="checkbox"
                        checked={v.in_stock}
                        onChange={(e) => setVariant(idx, "in_stock", e.target.checked)}
                      />
                      <span>On sale</span>
                    </label>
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
                        aria-label="Stock quantity"
                      />
                    )}
                    <button
                      type="button"
                      className="admin-icon-btn"
                      disabled={form.variants.length === 1}
                      onClick={() => set("variants", form.variants.filter((_, i) => i !== idx))}
                      aria-label="Remove variant"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
                {form.variants.length < 12 && (
                  <button
                    type="button"
                    className="pill-btn"
                    onClick={() =>
                      set("variants", [...form.variants, newVariant()])
                    }
                  >
                    <Plus size={14} /> Add variant
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {error && (
          <div className="admin-error">
            {error}
            {conflict && (
              <button type="button" className="pill-btn" style={{ marginLeft: 10 }} onClick={reloadLatest}>
                Load latest version
              </button>
            )}
          </div>
        )}

        <div className="admin-form-actions">
          <button type="button" className="btn-secondary" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={saving || uploading}>
            {saving ? "Saving…" : form.id ? "Save changes" : "Publish souvenir"}
          </button>
        </div>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------

const STATUS_LABEL = { paid: "Paid", unpaid: "Awaiting payment", expired: "Expired", failed: "Failed" };

function OrdersPanel({ token, onAuthError }) {
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    adminApi
      .listOrders(token)
      .then(setOrders)
      .catch((err) => {
        if (err.status === 401) onAuthError();
        else setError(err.message);
      });
  }, [token, onAuthError]);

  if (error) return <div className="admin-error">{error}</div>;
  if (!orders) return <p className="admin-hint">Loading orders…</p>;

  const paid = orders.filter((o) => o.status === "paid");
  const revenueByCurrency = paid.reduce((acc, o) => {
    const code = (o.currency || "usd").toUpperCase();
    acc[code] = (acc[code] || 0) + o.total_cents;
    return acc;
  }, {});
  const revenueText =
    Object.entries(revenueByCurrency)
      .map(([code, amount]) => formatOrderAmount(amount, code))
      .join(" + ") || formatOrderAmount(0);

  return (
    <>
      <div className="section-header">
        <div>
          <h2 className="section-title">Orders</h2>
          <p className="section-subtitle">
            {paid.length} paid · {revenueText} revenue (latest {orders.length} checkouts)
          </p>
        </div>
      </div>
      {orders.length === 0 ? (
        <p className="admin-hint">No orders yet. They appear here as soon as shoppers check out.</p>
      ) : (
        <div className="admin-list">
          {orders.map((o) => (
            <details key={o.session_id} className="admin-item admin-order">
              <summary>
                <div className="admin-item-info">
                  <strong>{o.customer_email || "Guest"}</strong>
                  <span>
                    {o.created_at ? new Date(o.created_at * 1000).toLocaleString() : "—"} ·{" "}
                    {o.items.reduce((n, i) => n + i.quantity, 0)} items · {o.mode === "demo" ? "Demo" : "Stripe"}
                  </span>
                </div>
                <div className="admin-item-price">{formatOrderAmount(o.total_cents, o.currency)}</div>
                <span className={`admin-status ${o.status === "paid" ? "on" : "off"}`}>
                  {STATUS_LABEL[o.status] || o.status}
                </span>
              </summary>
              <div className="admin-order-body">
                {o.items.map((i, idx) => (
                  <div key={idx}>
                    {i.quantity}× {i.name} ({i.variant_label}) — {formatOrderAmount(i.line_total_cents, o.currency)}
                  </div>
                ))}
                {o.promo_code && (
                  <div>
                    Promo: {o.promo_code} (−{formatOrderAmount(o.discount_cents, o.currency)})
                  </div>
                )}
                <div>Shipping: {formatOrderAmount(o.shipping_cents, o.currency)}</div>
                {o.gift_note && <div>Postcard: “{o.gift_note}”</div>}
                <div className="admin-hint">Session {o.session_id}</div>
              </div>
            </details>
          ))}
        </div>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------

export default function AdminApp() {
  const [token, setToken] = useState(readToken);
  const [defaultPw, setDefaultPw] = useState(false);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState(null);
  const [view, setView] = useState("products");
  const [notice, setNotice] = useState("");
  // Without a token, first check for a Google sign-in on an admin email.
  const [checkingGoogle, setCheckingGoogle] = useState(() => !readToken());

  useEffect(() => {
    document.title = "Admin — Bubu & Dudu Land";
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
  }, []);

  // The Sign out button also ends the Google session, so the admin really is signed out.
  const signOutEverywhere = useCallback(() => {
    accountApi.logout().catch(() => {});
    signOut();
  }, [signOut]);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      const [me, list] = await Promise.all([adminApi.me(token), adminApi.listProducts(token)]);
      setDefaultPw(me.using_default_password);
      setProducts(list);
    } catch (err) {
      if (err.status === 401) signOut();
      else setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token, signOut]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!notice) return undefined;
    const id = setTimeout(() => setNotice(""), 2800);
    return () => clearTimeout(id);
  }, [notice]);

  const categories = useMemo(() => [...new Set(products.map((p) => p.category))].sort(), [products]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) =>
      [p.name, p.category, p.land, p.slug].some((v) => v.toLowerCase().includes(q))
    );
  }, [products, query]);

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
      if (err.status === 401) signOut();
      else setError(err.message);
    }
  };

  const toggleActive = async (p) => {
    try {
      const saved = await adminApi.updateProduct(token, p.id, payloadFromForm({ ...formFromProduct(p), active: !p.active }));
      setProducts((prev) => prev.map((x) => (x.id === saved.id ? saved : x)));
    } catch (err) {
      if (err.status === 401) signOut();
      else setError(err.message);
    }
  };

  const remove = async (p) => {
    if (!window.confirm(`Delete “${p.name}” permanently? Shoppers will no longer be able to buy it.`)) return;
    try {
      await adminApi.deleteProduct(token, p.id);
      setProducts((prev) => prev.filter((x) => x.id !== p.id));
      setNotice(`Deleted “${p.name}”.`);
    } catch (err) {
      if (err.status === 401) signOut();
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

  return (
    <div className="admin-shell">
      <header className="admin-header">
        <div className="brand">
          <span className="brand-avatar-wrap">
            <img src="/images/cuddle-pile.png" alt="" className="brand-avatar" />
          </span>
          <div>
            <div className="brand-title font-display">Shopkeeper Desk</div>
            <div className="brand-sub">Bubu &amp; Dudu Land admin</div>
          </div>
        </div>
        <div className="nav-actions">
          <a href="/" className="btn-secondary admin-small-btn">
            <Store size={16} /> View shop
          </a>
          <button type="button" className="btn-secondary admin-small-btn" onClick={signOutEverywhere}>
            <LogOut size={16} /> Sign out
          </button>
        </div>
      </header>

      <main className="container admin-main">
        {defaultPw && (
          <div className="admin-warning">
            <AlertTriangle size={18} />
            <span>
              You&apos;re using the default dev password. Set <code>ADMIN_PASSWORD</code> in{" "}
              <code>backend/.env</code> before going live.
            </span>
          </div>
        )}

        <div className="admin-tabs admin-view-tabs" role="tablist" aria-label="Admin sections">
          <button
            type="button"
            role="tab"
            aria-selected={view === "products"}
            className={`pill-btn ${view === "products" ? "active" : ""}`}
            onClick={() => setView("products")}
          >
            <Store size={14} /> Souvenirs
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === "orders"}
            className={`pill-btn ${view === "orders" ? "active" : ""}`}
            onClick={() => setView("orders")}
          >
            <Receipt size={14} /> Orders
          </button>
        </div>

        {view === "orders" ? (
          <OrdersPanel token={token} onAuthError={signOut} />
        ) : (
        <>
        <div className="section-header">
          <div>
            <h2 className="section-title">Souvenirs</h2>
            <p className="section-subtitle">
              {products.length} items · {products.filter((p) => p.active).length} visible in the shop
            </p>
          </div>
          <div className="nav-actions">
            <div className="search-box">
              <Search size={16} color="#7a5c4b" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name, category, land…"
                aria-label="Search products"
              />
            </div>
            <button type="button" className="btn-primary" onClick={() => setEditing(emptyForm())}>
              <Plus size={18} /> Add souvenir
            </button>
          </div>
        </div>

        {error && <div className="admin-error">{error}</div>}

        {loading ? (
          <div className="product-grid">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="skeleton-card" />
            ))}
          </div>
        ) : (
          <div className="admin-list">
            {filtered.map((p) => (
              <div key={p.id} className={`admin-item ${p.active ? "" : "inactive"}`}>
                <div className="admin-item-thumb">
                  <ProductVisual product={p} colorHex={p.variants[0]?.color_hex} size={64} />
                </div>
                <div className="admin-item-info">
                  <strong>{p.name}</strong>
                  <span>
                    {p.category} · {p.land} · {p.variants.length} variant{p.variants.length === 1 ? "" : "s"}
                    {p.variants.some((v) => v.stock != null) &&
                      ` · ${p.variants.reduce((n, v) => n + (v.stock ?? 0), 0)} in stock`}
                    {p.images?.length > 1 && ` · ${p.images.length} photos`}
                    {Object.keys(p.translations || {}).length > 0 &&
                      ` · ${Object.keys(p.translations).map((c) => c.toUpperCase()).join("/")}`}
                  </span>
                </div>
                <div className="admin-item-price">${(p.price_cents / 100).toFixed(2)}</div>
                <span className={`admin-status ${p.active ? "on" : "off"}`}>{p.active ? "Live" : "Hidden"}</span>
                <div className="admin-item-actions">
                  <button
                    type="button"
                    className="admin-icon-btn"
                    onClick={() => toggleActive(p)}
                    title={p.active ? "Hide from shop" : "Show in shop"}
                    aria-label={p.active ? `Hide ${p.name}` : `Show ${p.name}`}
                  >
                    {p.active ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                  <button
                    type="button"
                    className="admin-icon-btn"
                    onClick={() => openEditor(p)}
                    aria-label={`Edit ${p.name}`}
                    title="Edit"
                  >
                    <Pencil size={16} />
                  </button>
                  <button
                    type="button"
                    className="admin-icon-btn danger"
                    onClick={() => remove(p)}
                    aria-label={`Delete ${p.name}`}
                    title="Delete"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ))}
            {filtered.length === 0 && <p className="admin-hint">No souvenirs match “{query}”.</p>}
          </div>
        )}
        </>
        )}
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
