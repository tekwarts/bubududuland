import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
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
import { adminApi, adminLogin } from "../api/client";
import { PARK_ZONES } from "../data/parkZones";
import { LANGUAGES } from "../i18n/translations";
import ProductVisual from "../components/ProductVisual";

const TOKEN_KEY = "bubududuland_admin_token";
const MOODS = ["Cozy", "Playful", "Adventure", "Sweet", "Breezy"];
const LANDS = PARK_ZONES.map((z) => z.land);
const EXTRA_LANGS = LANGUAGES.filter((l) => l.code !== "en");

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
    image_url: "",
    mockup_type: "photo",
    rating: 5,
    reviews_count: 0,
    active: true,
    variants: [{ id: null, label: "Standard", color_hex: "#FFE5EC", in_stock: true }],
    translations: Object.fromEntries(
      EXTRA_LANGS.map((l) => [l.code, { name: "", subtitle: "", description: "" }])
    ),
  };
}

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
    image_url: p.image_url,
    mockup_type: p.mockup_type,
    rating: p.rating,
    reviews_count: p.reviews_count,
    active: p.active !== false,
    variants: p.variants.map((v) => ({ ...v })),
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
    image_url: f.image_url,
    mockup_type: f.mockup_type,
    rating: Number(f.rating) || 0,
    reviews_count: Number(f.reviews_count) || 0,
    active: f.active,
    variants: f.variants.map((v) => ({
      ...(v.id ? { id: v.id } : {}),
      label: v.label.trim(),
      color_hex: v.color_hex.toUpperCase(),
      in_stock: v.in_stock,
    })),
    translations: f.translations,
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

  const handleFile = async (file) => {
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      const { url } = await adminApi.uploadImage(token, file);
      setForm((f) => ({ ...f, image_url: url, mockup_type: "photo" }));
    } catch (err) {
      if (err.status === 401) onAuthError();
      setError(err.message);
    } finally {
      setUploading(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    const payload = payloadFromForm(form);
    if (!payload.image_url) return setError("Please upload a product photo.");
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
      setError(err.message);
      setSaving(false);
    }
  };

  const previewProduct = {
    ...form,
    mockup_type: form.mockup_type,
    image_url: form.image_url,
  };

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
                handleFile(e.dataTransfer.files?.[0]);
              }}
              onClick={() => fileRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && fileRef.current?.click()}
            >
              {form.image_url ? (
                <ProductVisual
                  product={previewProduct}
                  colorHex={form.variants[0]?.color_hex}
                  size={190}
                />
              ) : (
                <div className="admin-dropzone-empty">
                  <ImagePlus size={34} />
                  <strong>Drop a photo here</strong>
                  <span>or click to choose · PNG, JPG, WEBP, GIF · max 4 MB</span>
                </div>
              )}
              {uploading && <div className="admin-dropzone-busy">Uploading…</div>}
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              hidden
              onChange={(e) => {
                handleFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            {form.image_url && (
              <button type="button" className="pill-btn admin-replace-btn" onClick={() => fileRef.current?.click()}>
                <ImagePlus size={14} /> Replace photo
              </button>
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
                  <span>Description</span>
                  <textarea
                    rows={3}
                    maxLength={2000}
                    value={form.description}
                    onChange={(e) => set("description", e.target.value)}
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
            <p className="admin-hint">
              Prices are stored in USD; shoppers see them converted to their local currency.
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
                    <label className="admin-mini-toggle" title="In stock">
                      <input
                        type="checkbox"
                        checked={v.in_stock}
                        onChange={(e) => setVariant(idx, "in_stock", e.target.checked)}
                      />
                      <span>In stock</span>
                    </label>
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
                      set("variants", [
                        ...form.variants,
                        { id: null, label: "", color_hex: "#FFE5EC", in_stock: true },
                      ])
                    }
                  >
                    <Plus size={14} /> Add variant
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {error && <div className="admin-error">{error}</div>}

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
  const revenue = paid.reduce((sum, o) => sum + o.total_cents, 0);

  return (
    <>
      <div className="section-header">
        <div>
          <h2 className="section-title">Orders</h2>
          <p className="section-subtitle">
            {paid.length} paid · ${(revenue / 100).toFixed(2)} revenue (latest {orders.length} checkouts)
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
                <div className="admin-item-price">${(o.total_cents / 100).toFixed(2)}</div>
                <span className={`admin-status ${o.status === "paid" ? "on" : "off"}`}>
                  {STATUS_LABEL[o.status] || o.status}
                </span>
              </summary>
              <div className="admin-order-body">
                {o.items.map((i, idx) => (
                  <div key={idx}>
                    {i.quantity}× {i.name} ({i.variant_label}) — ${(i.line_total_cents / 100).toFixed(2)}
                  </div>
                ))}
                {o.promo_code && <div>Promo: {o.promo_code} (−${(o.discount_cents / 100).toFixed(2)})</div>}
                <div>Shipping: ${(o.shipping_cents / 100).toFixed(2)}</div>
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

  useEffect(() => {
    document.title = "Admin — Bubu & Dudu Land";
  }, []);

  const signOut = useCallback(() => {
    storeToken("");
    setToken("");
    setProducts([]);
  }, []);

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
          <button type="button" className="btn-secondary admin-small-btn" onClick={signOut}>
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
                    onClick={() => setEditing(formFromProduct(p))}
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
