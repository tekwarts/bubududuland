import { useEffect, useRef, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useLocale } from "../context/LocaleContext";

const GIS_SRC = "https://accounts.google.com/gsi/client";
let gisPromise = null;
let initializedFor = null;
// GIS keeps one callback per page; route it to whichever button is mounted.
let credentialHandler = null;

function loadGis() {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (!gisPromise) {
    gisPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = GIS_SRC;
      script.async = true;
      script.onload = resolve;
      script.onerror = () => {
        gisPromise = null;
        reject(new Error("Could not load Google sign-in."));
      };
      document.head.appendChild(script);
    });
  }
  return gisPromise;
}

/** "Sign in with Google" (Google Identity Services, popup flow) with a local dev fallback. */
export default function GoogleSignInButton({ onSignedIn, width = 260 }) {
  const { config, signInWithGoogle, devSignIn } = useAuth();
  const { t, language } = useLocale();
  const containerRef = useRef(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const clientId = config.google_client_id;

  useEffect(() => {
    credentialHandler = async (response) => {
      setError("");
      setBusy(true);
      try {
        const user = await signInWithGoogle(response.credential);
        onSignedIn?.(user);
      } catch (err) {
        setError(err.message || t("account.signInFailed"));
      } finally {
        setBusy(false);
      }
    };
  }, [signInWithGoogle, onSignedIn, t]);

  useEffect(() => {
    if (!clientId) return undefined;
    let active = true;
    loadGis()
      .then(() => {
        if (!active || !containerRef.current) return;
        const gid = window.google.accounts.id;
        if (initializedFor !== clientId) {
          gid.initialize({
            client_id: clientId,
            callback: (response) => credentialHandler?.(response),
            ux_mode: "popup",
            auto_select: false,
            itp_support: true,
          });
          initializedFor = clientId;
        }
        containerRef.current.innerHTML = "";
        gid.renderButton(containerRef.current, {
          type: "standard",
          theme: "outline",
          size: "large",
          shape: "pill",
          text: "continue_with",
          logo_alignment: "left",
          width,
          locale: language,
        });
      })
      .catch((err) => active && setError(err.message));
    return () => {
      active = false;
    };
  }, [clientId, language, width]);

  const handleDev = async () => {
    setBusy(true);
    try {
      const user = await devSignIn("dev.shopper@example.com", "Dev Shopper");
      onSignedIn?.(user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="google-signin" aria-busy={busy}>
      {clientId && <div ref={containerRef} className="google-signin-slot" />}
      {!clientId && config.dev_login && (
        <button type="button" className="btn-secondary" onClick={handleDev} disabled={busy}>
          {t("account.devSignIn")}
        </button>
      )}
      {!clientId && !config.dev_login && (
        <p className="google-signin-note">{t("account.signInUnavailable")}</p>
      )}
      {error && <p className="google-signin-error" role="alert">{error}</p>}
    </div>
  );
}
