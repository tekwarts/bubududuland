import { useEffect, useState } from "react";
import { AlertTriangle, ChevronRight } from "lucide-react";
import { adminApi } from "../api/client";
import { FilterChips, PageHead, STATUS_LABEL, SearchInput, fmtDate, formatOrderAmount, revenueText } from "./shared";

const orderNumber = (o) => o.session_id.slice(-12); // what customers see in their confirmation email
const orderState = (o) => (o.status === "paid" ? (o.fulfilment ? "shipped" : "to_ship") : o.status);
const ORDER_STATES = { ...STATUS_LABEL, to_ship: "To ship", shipped: "Shipped" };
const ORDER_TONE = { to_ship: "warn", shipped: "ok", failed: "danger" };
const RETURN_STATES = { new: "New", approved: "Approved", received: "Received", refunded: "Refunded", declined: "Declined" };
const RETURN_TONE = { new: "warn", received: "warn", approved: "ok", refunded: "ok" };
const EMAIL_RESULT = {
  sent: "Customer emailed",
  failed: "The email failed. Please try again.",
  off: "Not emailed: email sending isn't set up on this site.",
  no_address: "Not emailed: there is no customer email address.",
};

/** Paid orders to ship, new return requests, and returned parcels waiting for a refund. */
export const needsAction = (orders, returns) =>
  orders.filter((o) => orderState(o) === "to_ship").length +
  returns.filter((r) => r.status === "new" || r.status === "received").length;

function addressLines(shipping) {
  const a = shipping?.address || {};
  const city = [a.postal_code, a.city, a.state].filter(Boolean).join(" ");
  return [shipping?.name, a.line1, a.line2, city, a.country].filter(Boolean);
}

function EmailResult({ doc }) {
  if (!doc.email_status) return null;
  return (
    <p className={doc.email_status === "sent" ? "admin-hint" : "admin-inline-error"} role="status">
      {EMAIL_RESULT[doc.email_status]}
      {doc.email_status === "sent" && ` ${fmtDate(doc.emailed_at, true)}`}
    </p>
  );
}

/** Runs a save, keeps the button disabled meanwhile and shows what went wrong. */
function useSave(onAuthError) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async (fn) => {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (err) {
      if (err.status === 401 || err.status === 403) onAuthError();
      else setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

function Field({ label, children }) {
  return (
    <label className="admin-act-field">
      <span>{label}</span>
      {children}
    </label>
  );
}

function ShipForm({ order, token, onOrder, onNotice, onAuthError }) {
  const f = order.fulfilment;
  const [form, setForm] = useState({
    carrier: f?.carrier || "",
    tracking_number: f?.tracking_number || "",
    tracking_url: f?.tracking_url || "",
  });
  const { busy, error, run } = useSave(onAuthError);
  const bind = (key) => ({ value: form[key], onChange: (e) => setForm((v) => ({ ...v, [key]: e.target.value })) });
  const save = (notify) =>
    run(async () => {
      const saved = await adminApi.shipOrder(token, order.session_id, { ...form, notify });
      onOrder(order.session_id, saved);
      onNotice(notify ? EMAIL_RESULT[saved.email_status] : "Saved. The customer was not emailed.");
    });

  return (
    <form
      className="admin-act"
      onSubmit={(e) => {
        e.preventDefault();
        save(true);
      }}
    >
      <h3>{f ? `Shipped ${fmtDate(f.shipped_at)}` : "Ship this order"}</h3>
      <div className="admin-act-grid">
        <Field label="Carrier (optional)"><input type="text" maxLength={60} {...bind("carrier")} /></Field>
        <Field label="Tracking number"><input type="text" maxLength={60} {...bind("tracking_number")} /></Field>
        <Field label="Tracking link (optional)">
          <input type="url" maxLength={500} placeholder="https://" {...bind("tracking_url")} />
        </Field>
      </div>
      {f && <EmailResult doc={f} />}
      {error && <p className="admin-inline-error" role="alert">{error}</p>}
      <div className="admin-act-buttons">
        <button type="submit" className="admin-btn primary" disabled={busy || !form.tracking_number.trim()}>
          {f?.email_status === "sent" ? "Save and email again" : "Save and email customer"}
        </button>
        <button type="button" className="admin-btn" disabled={busy} onClick={() => save(false)}>
          {f ? "Save without emailing" : "Mark as shipped without emailing"}
        </button>
      </div>
    </form>
  );
}

function OrderRow({ order: o, ...actions }) {
  const state = orderState(o);
  return (
    <details className="admin-order">
      <summary>
        <div className="admin-td-text">
          <strong>{o.customer_email || "Guest"}</strong>
          <span className="admin-td-meta">
            {fmtDate(o.created_at, true)} · {o.items.reduce((n, i) => n + i.quantity, 0)} items · {orderNumber(o)}
            {o.mode === "demo" ? " · Demo" : ""}
          </span>
        </div>
        <span className="admin-mini-amount">{formatOrderAmount(o.total_cents, o.currency)}</span>
        <span className={`admin-badge ${ORDER_TONE[state] || "muted"}`}>{ORDER_STATES[state] || state}</span>
        <ChevronRight size={16} className="admin-order-chevron" aria-hidden="true" />
      </summary>
      <div className="admin-order-body">
        {o.items.map((i, idx) => (
          <div key={idx} className="admin-order-line">
            <span>{i.quantity}× {i.name} <em>({i.variant_label})</em></span>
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
        <div className="admin-order-address">
          <strong>Ship to</strong>
          {addressLines(o.shipping).join("\n") || "No address on this order"}
        </div>
        <div className="admin-hint">Session {o.session_id}</div>
        {o.status === "paid" && <ShipForm order={o} {...actions} />}
      </div>
    </details>
  );
}

function ReturnActions({ request: r, token, addressReady, onReturn, onNotice, onAuthError }) {
  const [note, setNote] = useState("");
  const [ourFault, setOurFault] = useState(false);
  const [amount, setAmount] = useState("");
  const { busy, error, run } = useSave(onAuthError);
  const act = (action, extra = {}) =>
    run(async () => {
      const saved = await adminApi.returnAction(token, r.id, { action, note, ...extra });
      onReturn(saved);
      setNote("");
      onNotice(action === "receive" ? "Marked as received." : EMAIL_RESULT[saved.email_status]);
    });
  const refund = () => {
    if (window.confirm(`Have you already refunded ${r.email} in Stripe? This only emails the customer. It doesn't move any money.`))
      act("refund", { amount });
  };
  const resend = () =>
    run(async () => {
      const saved = await adminApi.resendReturnEmail(token, r.id);
      onReturn(saved);
      onNotice(EMAIL_RESULT[saved.email_status]);
    });
  const open = r.status !== "refunded";

  return (
    <div className="admin-act">
      <EmailResult doc={r} />
      {open && (
        <>
          <Field label="Note to the customer">
            <textarea rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          {(r.status === "new" || r.status === "declined") && (
            <label className="admin-act-check">
              <input type="checkbox" checked={ourFault} onChange={(e) => setOurFault(e.target.checked)} />
              Our mistake (damaged, faulty or wrong item): we pay the return postage. Explain how in the note.
            </label>
          )}
          {r.status !== "declined" && (
            <Field label="Amount refunded (shown in the refund email, optional)">
              <input type="text" maxLength={40} value={amount} onChange={(e) => setAmount(e.target.value)} />
            </Field>
          )}
        </>
      )}
      {error && <p className="admin-inline-error" role="alert">{error}</p>}
      <div className="admin-act-buttons">
        {(r.status === "new" || r.status === "declined") && (
          <button
            type="button"
            className="admin-btn primary"
            disabled={busy || !addressReady}
            title={addressReady ? undefined : "Add the return address first"}
            onClick={() => act("approve", { our_fault: ourFault })}
          >
            Approve and email the address
          </button>
        )}
        {r.status === "new" && (
          <button type="button" className="admin-btn" disabled={busy || !note.trim()} onClick={() => act("decline")}>
            Decline and email the note
          </button>
        )}
        {r.status === "approved" && (
          <button type="button" className="admin-btn primary" disabled={busy} onClick={() => act("receive")}>
            Parcel received
          </button>
        )}
        {["new", "approved", "received"].includes(r.status) && (
          <button
            type="button"
            className={`admin-btn ${r.status === "received" ? "primary" : ""}`}
            disabled={busy}
            onClick={refund}
          >
            {r.status === "received" ? "Refunded: email customer" : "Refunded without a return"}
          </button>
        )}
        {["approved", "declined", "refunded"].includes(r.status) && (
          <button type="button" className="admin-btn" disabled={busy} onClick={resend}>Send last email again</button>
        )}
      </div>
      {open && (
        <p className="admin-hint">
          Refunds are made in{" "}
          <a href="https://dashboard.stripe.com/payments" target="_blank" rel="noreferrer">Stripe</a> first, then marked here.
        </p>
      )}
    </div>
  );
}

function ReturnRow({ request: r, order, ...actions }) {
  return (
    <details className="admin-order">
      <summary>
        <div className="admin-td-text">
          <strong>{r.name}</strong>
          <span className="admin-td-meta">{fmtDate(r.created_at, true)} · {r.id} · {r.email}</span>
        </div>
        <span className="admin-mini-amount">{order ? formatOrderAmount(order.total_cents, order.currency) : ""}</span>
        <span className={`admin-badge ${RETURN_TONE[r.status] || "muted"}`}>{RETURN_STATES[r.status] || r.status}</span>
        <ChevronRight size={16} className="admin-order-chevron" aria-hidden="true" />
      </summary>
      <div className="admin-order-body">
        {!r.order_matched && (
          <p className="admin-inline-error">
            <AlertTriangle size={14} aria-hidden="true" /> No order found with this number and email. Check it before you approve.
          </p>
        )}
        <div className="admin-order-line"><span>Order number</span><span>{r.order_number}</span></div>
        <div className="admin-order-line"><span>Items</span><span>{r.items || "Whole order"}</span></div>
        {r.reason && <div className="admin-order-address"><strong>Reason</strong>{r.reason}</div>}
        {order && (
          <div className="admin-order-address">
            <strong>Order from {fmtDate(order.created_at)}</strong>
            {order.items.map((i) => `${i.quantity}× ${i.name} (${i.variant_label})`).join("\n")}
            {`\nShipping paid: ${formatOrderAmount(order.shipping_cents, order.currency)}`}
            {`\n${order.fulfilment ? `Shipped ${fmtDate(order.fulfilment.shipped_at)}` : "Not shipped yet"}`}
          </div>
        )}
        {r.note && <div className="admin-order-address"><strong>Our last note</strong>{r.note}</div>}
        {r.refund_amount && <div className="admin-order-line"><span>Refunded</span><span>{r.refund_amount}</span></div>}
        <ReturnActions request={r} {...actions} />
      </div>
    </details>
  );
}

function ReturnAddress({ token, address, onSaved, onAuthError }) {
  const [text, setText] = useState(address);
  const { busy, error, run } = useSave(onAuthError);
  return (
    <details className="admin-order admin-return-address" open={!address}>
      <summary>
        <div className="admin-td-text">
          <strong>Return address</strong>
          <span className="admin-td-meta">Only emailed to a customer once you approve a return. Never shown on the site.</span>
        </div>
        <span />
        <span className={`admin-badge ${address ? "ok" : "warn"}`}>{address ? "Saved" : "Missing"}</span>
        <ChevronRight size={16} className="admin-order-chevron" aria-hidden="true" />
      </summary>
      <form
        className="admin-act"
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => onSaved((await adminApi.saveReturnAddress(token, text)).text));
        }}
      >
        <Field label="Name, street, city, province, postcode, country">
          <textarea rows={5} maxLength={400} value={text} onChange={(e) => setText(e.target.value)} required />
        </Field>
        {error && <p className="admin-inline-error" role="alert">{error}</p>}
        <div className="admin-act-buttons">
          <button type="submit" className="admin-btn primary" disabled={busy || text.trim() === address}>Save address</button>
        </div>
      </form>
    </details>
  );
}

const matches = (q, ...values) => !q || values.some((v) => (v || "").toLowerCase().includes(q));

export default function OrdersPage({ token, orders, returns, error, onOrder, onReturn, onNotice, onAuthError }) {
  const [tab, setTab] = useState("orders");
  const [state, setState] = useState("all");
  const [query, setQuery] = useState("");
  const [address, setAddress] = useState(null); // null while loading

  useEffect(() => {
    adminApi.getReturnAddress(token).then((a) => setAddress(a.text), () => setAddress(""));
  }, [token]);

  if (error) return <div className="admin-error">{error}</div>;
  if (!orders || !returns) return <p className="admin-empty">Loading orders…</p>;

  const q = query.trim().toLowerCase().replace(/^#/, "");
  const isOrders = tab === "orders";
  const all = isOrders ? orders : returns;
  const stateOf = isOrders ? orderState : (r) => r.status;
  const labels = isOrders
    ? ["to_ship", "shipped", "unpaid", "expired", "failed"].map((s) => [s, ORDER_STATES[s]])
    : Object.entries(RETURN_STATES);
  const shown = all.filter(
    (x) =>
      (state === "all" || stateOf(x) === state) &&
      (isOrders
        ? matches(q, x.customer_email || "guest", x.session_id, x.shipping?.name, x.fulfilment?.tracking_number, ...x.items.map((i) => i.name))
        : matches(q, x.email, x.name, x.id, x.order_number))
  );
  const byId = Object.fromEntries(orders.map((o) => [o.session_id, o]));
  const actions = { token, onNotice, onAuthError };
  const newReturns = returns.filter((r) => r.status === "new").length;

  return (
    <>
      <PageHead
        title="Orders & returns"
        subtitle={`${revenueText(orders)} revenue from the latest ${orders.length} checkouts, before refunds`}
      />
      <div className="admin-lang-tabs admin-order-tabs">
        {[["orders", `Orders (${orders.length})`], ["returns", `Returns (${returns.length})${newReturns ? `, ${newReturns} new` : ""}`]].map(
          ([id, label]) => (
            <button
              key={id}
              type="button"
              className={tab === id ? "active" : ""}
              aria-pressed={tab === id}
              onClick={() => {
                setTab(id);
                setState("all");
              }}
            >
              {label}
            </button>
          )
        )}
      </div>
      {!isOrders && address !== null && (
        <div className="admin-table admin-return-address-box">
          <ReturnAddress
            key={address}
            token={token}
            address={address}
            onAuthError={onAuthError}
            onSaved={(text) => {
              setAddress(text);
              onNotice("Return address saved.");
            }}
          />
        </div>
      )}
      <div className="admin-toolbar">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder={isOrders ? "Search email, order, item, tracking…" : "Search email, order or reference…"}
          label={isOrders ? "Search orders" : "Search returns"}
        />
      </div>
      <FilterChips
        label="Filter by status"
        value={state}
        onChange={setState}
        options={[
          { value: "all", label: "All", count: all.length },
          ...labels.map(([s, label]) => ({ value: s, label, count: all.filter((x) => stateOf(x) === s).length })),
        ]}
      />
      {shown.length === 0 ? (
        <div className="admin-empty-state">
          <p>
            {all.length
              ? "Nothing matches these filters."
              : isOrders
                ? "No orders yet. They appear here as soon as shoppers check out."
                : "No return requests yet. They come from the form on the Returns page."}
          </p>
        </div>
      ) : (
        <div className="admin-table">
          {isOrders
            ? shown.map((o) => <OrderRow key={o.session_id} order={o} onOrder={onOrder} {...actions} />)
            : shown.map((r) => (
                <ReturnRow
                  key={r.id}
                  request={r}
                  order={byId[r.order_id]}
                  addressReady={Boolean(address)}
                  onReturn={onReturn}
                  {...actions}
                />
              ))}
        </div>
      )}
    </>
  );
}
