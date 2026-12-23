import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { useLocale } from "../context/LocaleContext";

const SupportChatPanel = lazy(() => import("./SupportChatPanel"));

/** Floating Dudu (Yier) button. The panel and its texts load on first use. */
export default function SupportChat() {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  const launcher = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      launcher.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="chat">
      {open && (
        <Suspense fallback={null}>
          <SupportChatPanel />
        </Suspense>
      )}
      <button
        ref={launcher}
        type="button"
        className="chat-launcher"
        aria-expanded={open}
        aria-label={open ? t("chat.close") : t("chat.open")}
        title={open ? t("chat.close") : t("chat.open")}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? <X size={24} aria-hidden="true" /> : <span className="chat-face" aria-hidden="true" />}
      </button>
    </div>
  );
}
