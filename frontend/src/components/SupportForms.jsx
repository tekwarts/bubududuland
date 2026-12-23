import { useRef, useState } from "react";
import { sendContactMessage, sendReturnRequest } from "../api/client";
import { CONTACT_EMAIL } from "../config/site";
import { interpolate, useLocale } from "../context/LocaleContext";

/** Shared state: field values, the hidden anti-spam field and how long the form was open. */
function useSupportForm(initial, send) {
  const opened = useRef(Date.now());
  const [values, setValues] = useState({ ...initial, website: "" });
  const [status, setStatus] = useState("idle"); // idle | sending | error
  const [result, setResult] = useState(null);
  const bind = (key) => ({ name: key, value: values[key], onChange: (e) => setValues((v) => ({ ...v, [key]: e.target.value })) });
  const submit = async () => {
    setStatus("sending");
    try {
      setResult(await send({ ...values, elapsed_seconds: (Date.now() - opened.current) / 1000 }));
      setStatus("idle");
    } catch {
      setStatus("error");
    }
  };
  return { values, bind, submit, status, result };
}

/** Off-screen for people; bots that fill every field reveal themselves. */
function Honeypot({ bind }) {
  return (
    <div className="support-extra" aria-hidden="true">
      <label>Website <input type="text" tabIndex={-1} autoComplete="off" {...bind("website")} /></label>
    </div>
  );
}

function ErrorNote({ labels }) {
  return <p className="support-error" role="alert">{interpolate(labels.error, { email: CONTACT_EMAIL })}</p>;
}

/** Two steps, as EU withdrawal rules ask: fill in, then an explicit "confirm" button. */
export function ReturnForm({ labels }) {
  const { language } = useLocale();
  const [open, setOpen] = useState(false);
  const [review, setReview] = useState(false);
  const { values, bind, submit, status, result } = useSupportForm(
    { name: "", email: "", order_number: "", items: "", reason: "" },
    sendReturnRequest
  );

  if (result) {
    const date = new Date(result.created_at * 1000).toLocaleString(language);
    return (
      <div className="support-form support-done" role="status">
        <h3>{labels.returns_done}</h3>
        <p>{interpolate(labels.returns_done_text, { ref: result.id, date })}</p>
        <p>{result.email_sent ? interpolate(labels.email_yes, { to: values.email }) : labels.email_no}</p>
      </div>
    );
  }
  if (!open) {
    return (
      <button type="button" className="pb-btn support-open" onClick={() => setOpen(true)}>
        {labels.returns_open}
      </button>
    );
  }
  if (review) {
    const rows = [
      [labels.name, values.name],
      [labels.email, values.email],
      [labels.order, values.order_number],
      [labels.returns_items, values.items],
      [labels.reason, values.reason],
    ].filter(([, v]) => v.trim());
    return (
      <div className="support-form">
        <h3>{labels.returns_check}</h3>
        <dl>
          {rows.map(([k, v]) => (
            <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
          ))}
        </dl>
        {status === "error" && <ErrorNote labels={labels} />}
        <div className="support-actions">
          <button type="button" className="pb-btn" onClick={submit} disabled={status === "sending"}>
            {status === "sending" ? labels.sending : labels.returns_confirm}
          </button>
          <button type="button" className="pb-btn pb-btn-outline" onClick={() => setReview(false)}>{labels.back}</button>
        </div>
      </div>
    );
  }
  return (
    <form
      className="support-form"
      onSubmit={(e) => {
        e.preventDefault();
        setReview(true);
      }}
    >
      <h3>{labels.returns_title}</h3>
      <label>{labels.name}<input type="text" autoComplete="name" required maxLength={100} {...bind("name")} /></label>
      <label>{labels.email}<input type="email" autoComplete="email" required maxLength={254} {...bind("email")} /></label>
      <label>
        {labels.order}
        <input type="text" required minLength={4} maxLength={80} {...bind("order_number")} />
        <small>{labels.order_hint}</small>
      </label>
      <label>{labels.returns_items}<input type="text" maxLength={500} {...bind("items")} /></label>
      <label>{labels.reason}<textarea rows={3} maxLength={1000} {...bind("reason")} /></label>
      <Honeypot bind={bind} />
      <button type="submit" className="pb-btn">{labels.returns_next}</button>
    </form>
  );
}

export function ContactForm({ labels }) {
  const { values, bind, submit, status, result } = useSupportForm(
    { name: "", email: "", order_number: "", message: "" },
    sendContactMessage
  );
  if (result) {
    return (
      <div className="support-form support-done" role="status">
        <h3>{labels.contact_done}</h3>
        <p>{interpolate(labels.contact_done_text, { to: values.email })}</p>
      </div>
    );
  }
  return (
    <form
      className="support-form"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <h3>{labels.contact_title}</h3>
      <label>{labels.name}<input type="text" autoComplete="name" required maxLength={100} {...bind("name")} /></label>
      <label>{labels.email}<input type="email" autoComplete="email" required maxLength={254} {...bind("email")} /></label>
      <label>{labels.order_optional}<input type="text" maxLength={80} {...bind("order_number")} /></label>
      <label>{labels.message}<textarea rows={5} required minLength={2} maxLength={4000} {...bind("message")} /></label>
      <Honeypot bind={bind} />
      {status === "error" && <ErrorNote labels={labels} />}
      <button type="submit" className="pb-btn" disabled={status === "sending"}>
        {status === "sending" ? labels.sending : labels.contact_send}
      </button>
    </form>
  );
}
