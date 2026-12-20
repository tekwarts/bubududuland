import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronDown, LogOut, Package, RotateCcw, ShieldCheck, ShoppingBag, Sparkles, Stamp } from "lucide-react";
import { accountApi, fetchProducts } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { maxQuantity, useCart } from "../context/CartContext";
import { useLocale } from "../context/LocaleContext";
import { PARK_ZONES } from "../data/parkZones";
import GoogleSignInButton from "./GoogleSignInButton";
import ProductCard from "./ProductCard";

const TIER_ORDER = ["visitor", "explorer", "sweetheart", "grand_tourer"];

function isBuyable(variant) {
  return variant && variant.in_stock !== false && variant.stock !== 0;
}

/**
 * "Picked for you": products that would stamp a land the shopper hasn't collected
 * yet come first (one per land), then items from categories they already love.
 * Already-bought and saved items are left out (saved ones have their own section).
 */
export function recommend(catalog, stats, savedIds, limit = 4) {
  const bought = new Set(stats?.purchased_product_ids || []);
  const lands = new Set(stats?.lands_collected || []);
  const cats = new Set(stats?.categories_bought || []);
  const saved = new Set(savedIds);
  const scored = catalog
    .filter((p) => !bought.has(p.id) && !saved.has(p.id) && p.variants.some(isBuyable))
    .map((p) => {
      let score = p.badge ? 1 : 0;
      let reason = null;
      if (!lands.has(p.land)) {
        score += 4;
        reason = { key: lands.size ? "account.reason.land" : "account.reason.start", land: p.land };
      } else if (cats.has(p.category)) {
        score += 2;
        reason = { key: "account.reason.pairs" };
      }
      return { product: p, score, reason };
    })
    .sort((a, b) => b.score - a.score || (b.product.rating || 0) - (a.product.rating || 0));

  const picks = [];
  const landsPicked = new Set();
  for (const entry of scored) {
    if (picks.length >= limit) break;
    if (entry.reason?.land && landsPicked.has(entry.product.land)) continue;
    if (entry.reason?.land) landsPicked.add(entry.product.land);
    picks.push(entry);
  }
  for (const entry of scored) {
    if (picks.length >= limit) break;
    if (!picks.includes(entry)) picks.push(entry);
  }
  return picks;
}

// Admins who sign in from here (or arrive via /account?next=admin) go to the admin page.
function goToAdminIfAdmin(user) {
  if (user?.is_admin) window.location.href = "/admin";
}

function SignedOut() {
  const { t } = useLocale();
  const perks = ["account.perk.history", "account.perk.reorder", "account.perk.saved", "account.perk.passport"];
  return (
    <section className="account-card account-welcome">
      <img src="/images/heart-stars.png" alt="Bubu and Dudu with hearts and stars" className="account-welcome-art" />
      <h1 className="account-title">{t("account.welcomeTitle")}</h1>
      <p className="account-muted">{t("account.welcomeDesc")}</p>
      <ul className="account-perks">
        {perks.map((key) => (
          <li key={key}>
            <Sparkles size={15} aria-hidden="true" /> {t(key)}
          </li>
        ))}
      </ul>
      <GoogleSignInButton onSignedIn={goToAdminIfAdmin} />
      <p className="account-fineprint">{t("account.guestOrdersNote")}</p>
    </section>
  );
}

function TierCard({ summary, onSignOut }) {
  const { t, language } = useLocale();
  const { user, tier, stats, member_since: memberSince } = summary;
  const level = TIER_ORDER.indexOf(tier.id);
  const span = tier.next_min_orders ? tier.next_min_orders - tier.min_orders : 1;
  const progress = tier.next_id ? Math.round(((stats.paid_orders - tier.min_orders) / span) * 100) : 100;
  const since = new Intl.DateTimeFormat(language, { month: "long", year: "numeric" }).format(
    new Date(memberSince * 1000)
  );
  const firstName = (user.name || user.email).split(" ")[0];

  return (
    <section className="account-card account-profile">
      <div className="account-profile-head">
        {user.picture ? (
          <img src={user.picture} alt={user.name || user.email} className="account-avatar" referrerPolicy="no-referrer" />
        ) : (
          <span className="account-avatar account-avatar-fallback">{firstName.slice(0, 1).toUpperCase()}</span>
        )}
        <div className="account-profile-text">
          <h1 className="account-title">{t("account.hello", { name: firstName })}</h1>
          <p className="account-muted">
            {user.email} · {t("account.memberSince", { date: since })}
          </p>
        </div>
        {user.is_admin && (
          <a href="/admin" className="btn-primary account-admin-btn">
            <ShieldCheck size={15} /> {t("account.openAdmin")}
          </a>
        )}
        <button type="button" className="account-signout" onClick={onSignOut}>
          <LogOut size={15} /> {t("account.signOut")}
        </button>
      </div>

      <div className="account-tier">
        <div className="account-tier-badges" aria-hidden="true">
          {TIER_ORDER.map((id, idx) => (
            <span key={id} className={`tier-dot ${idx <= level ? "on" : ""}`} />
          ))}
        </div>
        <div className="account-tier-row">
          <span className="tier-pill">{t(`tier.${tier.id}`)}</span>
          <span className="account-muted">
            {tier.next_id
              ? t("account.tierNext", { count: tier.orders_to_next, tier: t(`tier.${tier.next_id}`) })
              : t("account.tierTop")}
          </span>
        </div>
        <div
          className="tier-progress"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
          aria-label={t("account.tierProgress")}
        >
          <span style={{ width: `${Math.max(4, progress)}%` }} />
        </div>
      </div>

      <dl className="account-stats">
        <div>
          <dt>{t("account.stat.orders")}</dt>
          <dd>{stats.paid_orders}</dd>
        </div>
        <div>
          <dt>{t("account.stat.keepsakes")}</dt>
          <dd>{stats.items_bought}</dd>
        </div>
        <div>
          <dt>{t("account.stat.lands")}</dt>
          <dd>
            {stats.lands_collected.length}/{PARK_ZONES.length}
          </dd>
        </div>
      </dl>
    </section>
  );
}

function PassportStamps({ collected }) {
  const { t, landName } = useLocale();
  const have = new Set(collected);
  const missing = PARK_ZONES.length - have.size;
  return (
    <section className="account-card">
      <h2 className="account-h2">
        <Stamp size={18} aria-hidden="true" /> {t("account.passportTitle")}
      </h2>
      <p className="account-muted">
        {missing === 0 ? t("account.passportDone") : t("account.passportLeft", { count: missing })}
      </p>
      <ul className="life-stamps">
        {PARK_ZONES.map((zone) => {
          const on = have.has(zone.land);
          return (
            <li key={zone.id} className={`life-stamp ${on ? "on" : ""}`}>
              <img src={zone.image} alt={zone.land} />
              <span>{landName(zone.land)}</span>
              <small>{on ? t("account.stamped") : t("account.notYet")}</small>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function OrderCard({ order, catalogById, onBuyAgain }) {
  const { t, language, formatAmount } = useLocale();
  const [open, setOpen] = useState(false);
  const money = (amount) => formatAmount(amount, order.currency || "usd");
  const date = order.created_at
    ? new Intl.DateTimeFormat(language, { dateStyle: "medium" }).format(new Date(order.created_at * 1000))
    : "";
  const count = order.items.reduce((sum, i) => sum + i.quantity, 0);
  const reorderable = order.items.some((line) => {
    const product = catalogById.get(line.product_id);
    return isBuyable(product?.variants.find((v) => v.id === line.variant_id));
  });
  const statusKey = { paid: "paid", unpaid: "processing", failed: "failed" }[order.status] || "processing";

  return (
    <li className="order-card">
      <div className="order-head">
        <div className="order-thumbs" aria-hidden="true">
          {order.items.slice(0, 3).map((line, idx) => (
            <img key={idx} src={line.image_url} alt={`${line.name} – ${line.variant_label}`} />
          ))}
        </div>
        <div className="order-meta">
          <strong>{date}</strong>
          <span className="account-muted">
            {t("account.orderItems", { count })} · {money(order.total_cents)}
          </span>
        </div>
        <span className={`order-status ${statusKey}`}>{t(`account.status.${statusKey}`)}</span>
      </div>

      <div className="order-actions">
        {order.status === "paid" && (
          <button
            type="button"
            className="btn-primary order-buy-again"
            onClick={() => onBuyAgain(order.items)}
            disabled={!reorderable}
            title={reorderable ? undefined : t("account.unavailable")}
          >
            <RotateCcw size={15} /> {t("account.buyAgain")}
          </button>
        )}
        <button
          type="button"
          className="order-toggle"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
        >
          {open ? t("account.hideDetails") : t("account.details")}
          <ChevronDown size={15} className={open ? "flip" : ""} />
        </button>
      </div>

      {open && (
        <div className="order-details">
          {order.items.map((line, idx) => {
            const product = catalogById.get(line.product_id);
            const buyable = isBuyable(product?.variants.find((v) => v.id === line.variant_id));
            return (
              <div key={idx} className="order-line">
                <span>
                  {line.quantity}× {line.name} <span className="account-muted">({line.variant_label})</span>
                </span>
                <span className="order-line-right">
                  {money(line.line_total_cents)}
                  {order.status === "paid" && buyable && (
                    <button type="button" className="order-line-again" onClick={() => onBuyAgain([line])}>
                      {t("account.addAgain")}
                    </button>
                  )}
                </span>
              </div>
            );
          })}
          <div className="order-totals">
            {order.discount_cents > 0 && (
              <span>
                {t("checkout.savings")}: −{money(order.discount_cents)}
                {order.promo_code ? ` (${order.promo_code})` : ""}
              </span>
            )}
            <span>
              {t("cart.shipping")}: {order.shipping_cents === 0 ? t("cart.free") : money(order.shipping_cents)}
            </span>
            <strong>
              {t("checkout.totalPaid")}: {money(order.total_cents)}
            </strong>
          </div>
          {order.gift_note && <p className="order-note">“{order.gift_note}”</p>}
          <p className="account-fineprint">
            {t("checkout.session")}: {order.session_id}
          </p>
        </div>
      )}
    </li>
  );
}

export default function AccountPage() {
  const { user, ready, signOut } = useAuth();
  const { addItem, setIsOpen, savedIds, showToast } = useCart();
  const { t, landName } = useLocale();
  const [summary, setSummary] = useState(null);
  const [catalog, setCatalog] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchProducts().then(setCatalog).catch(() => {});
  }, []);

  // Came from the admin login ("Sign in with Google") and already signed in as an admin.
  useEffect(() => {
    if (user?.is_admin && new URLSearchParams(window.location.search).get("next") === "admin") {
      window.location.href = "/admin";
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setSummary(null);
      return undefined;
    }
    let active = true;
    setError("");
    accountApi
      .summary()
      .then((data) => active && setSummary(data))
      .catch((err) => active && setError(err.message));
    return () => {
      active = false;
    };
  }, [user]);

  const catalogById = useMemo(() => new Map(catalog.map((p) => [p.id, p])), [catalog]);
  const picks = useMemo(
    () => (summary ? recommend(catalog, summary.stats, savedIds) : []),
    [catalog, summary, savedIds]
  );
  const savedProducts = useMemo(
    () => savedIds.map((id) => catalogById.get(id)).filter(Boolean),
    [savedIds, catalogById]
  );

  const buyAgain = useCallback(
    (lines) => {
      let added = 0;
      let skipped = 0;
      for (const line of lines) {
        const product = catalogById.get(line.product_id);
        const variant = product?.variants.find((v) => v.id === line.variant_id);
        if (!isBuyable(variant)) {
          skipped += 1;
          continue;
        }
        addItem(product, variant, Math.min(line.quantity, maxQuantity(variant)));
        added += 1;
      }
      if (added) {
        showToast(skipped ? t("account.reorderedSome", { skipped }) : t("account.reordered"));
        setIsOpen(true);
      } else {
        showToast(t("account.unavailable"));
      }
    },
    [catalogById, addItem, setIsOpen, showToast, t]
  );

  if (!ready) {
    return <div className="container account-page"><div className="skeleton-card account-skeleton" /></div>;
  }

  if (!user) {
    return (
      <div className="container account-page">
        <SignedOut />
      </div>
    );
  }

  return (
    <div className="container account-page">
      {error && <p className="google-signin-error" role="alert">{error}</p>}
      {!summary && !error && <div className="skeleton-card account-skeleton" />}
      {summary && (
        <>
          <TierCard summary={summary} onSignOut={signOut} />
          <PassportStamps collected={summary.stats.lands_collected} />

          {picks.length > 0 && (
            <section className="account-section">
              <h2 className="account-h2">
                <Sparkles size={18} aria-hidden="true" /> {t("account.picksTitle")}
              </h2>
              <div className="product-grid account-grid">
                {picks.map(({ product, reason }) => (
                  <div key={product.id} className="pick-wrap">
                    {reason && (
                      <span className="pick-reason">
                        {t(reason.key, { land: reason.land ? landName(reason.land) : "" })}
                      </span>
                    )}
                    <ProductCard product={product} />
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="account-card">
            <h2 className="account-h2">
              <Package size={18} aria-hidden="true" /> {t("account.ordersTitle")}
            </h2>
            {summary.orders.length === 0 ? (
              <div className="account-empty">
                <p className="account-muted">{t("account.noOrders")}</p>
                <a className="btn-primary" href="/#catalog">
                  <ShoppingBag size={16} /> {t("account.startShopping")}
                </a>
              </div>
            ) : (
              <ul className="order-list">
                {summary.orders.map((order) => (
                  <OrderCard
                    key={order.session_id}
                    order={order}
                    catalogById={catalogById}
                    onBuyAgain={buyAgain}
                  />
                ))}
              </ul>
            )}
          </section>

          <section className="account-section" id="saved">
            <h2 className="account-h2">{t("account.savedTitle", { count: savedProducts.length })}</h2>
            {savedProducts.length === 0 ? (
              <p className="account-muted">{t("account.noSaved")}</p>
            ) : (
              <div className="product-grid account-grid">
                {savedProducts.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
