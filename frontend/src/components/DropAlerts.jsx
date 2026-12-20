import { useState } from "react";
import { BellRing, Check } from "lucide-react";
import { subscribeDropAlerts } from "../api/client";
import { useLocale } from "../context/LocaleContext";

/** Email sign-up for new series, restocks and offers. */
export default function DropAlerts() {
  const { t, language } = useLocale();
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState("idle"); // idle | sending | done | error
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setStatus("sending");
    try {
      await subscribeDropAlerts(email, language, "drop_alerts");
      setStatus("done");
    } catch (err) {
      setError(err.message);
      setStatus("error");
    }
  };

  return (
    <section id="alerts" className="drop-alerts">
      <div className="container drop-alerts-inner pb-washi">
        <span className="pb-washi-tape left" aria-hidden="true" />
        <span className="pb-washi-tape right" aria-hidden="true" />
        <div>
          <h2 className="drop-alerts-title">
            <BellRing size={22} /> {t("alerts.title")} 💌
          </h2>
          <p className="drop-alerts-desc">{t("alerts.desc")}</p>
        </div>
        {status === "done" ? (
          <p className="drop-alerts-done" role="status">
            <Check size={18} /> {t("alerts.done")}
          </p>
        ) : (
          <form className="drop-alerts-form" onSubmit={submit}>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t("alerts.placeholder")}
              aria-label={t("alerts.placeholder")}
            />
            <button type="submit" className="btn-primary" disabled={status === "sending"}>
              {t("alerts.cta")}
            </button>
            {status === "error" && <span className="drop-alerts-error" role="alert">{error}</span>}
          </form>
        )}
      </div>
    </section>
  );
}
