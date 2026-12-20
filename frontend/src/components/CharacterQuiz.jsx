import { useNavigate } from "react-router";
import { useMemo, useState } from "react";
import { RotateCcw, Share2, Sparkles } from "lucide-react";
import { useLocale } from "../context/LocaleContext";
import { hasPair } from "../utils/characters";

// Each answer leans Dudu (dramatic, playful, clingy) or Bubu (calm, steady, caring).
const QUESTIONS = [1, 2, 3, 4, 5];

export default function CharacterQuiz({ products, onShop }) {
  const navigate = useNavigate();
  const { t, localize, priceLabel } = useLocale();
  const [step, setStep] = useState(0); // 0 = intro, 1..5 = questions, 6 = result
  const [dudu, setDudu] = useState(0);
  const [copied, setCopied] = useState(false);

  const result = dudu >= 3 ? "Dudu" : "Bubu";
  const partner = result === "Dudu" ? "Bubu" : "Dudu";
  const pick = useMemo(
    () => products.find(hasPair),
    [products],
  );

  const answer = (isDudu) => {
    if (isDudu) setDudu((n) => n + 1);
    setStep((s) => s + 1);
  };
  const restart = () => {
    setDudu(0);
    setStep(1);
    setCopied(false);
  };

  const share = async () => {
    const text = t("quiz.shareText", { me: result, you: partner });
    const url = `${window.location.origin}/#quiz`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Bubu & Dudu Land", text, url });
        return;
      }
      await navigator.clipboard.writeText(`${text} ${url}`);
      setCopied(true);
    } catch {
      // share sheet dismissed
    }
  };

  return (
    <section id="quiz" className="quiz">
      <div className="container">
        <div className={`quiz-card ${step === 6 ? `quiz-result-${result.toLowerCase()}` : ""}`}>
          {step === 0 && (
            <div className="quiz-intro">
              <span className="quiz-kicker">
                <Sparkles size={14} /> {t("quiz.kicker")}
              </span>
              <h2 className="quiz-title">{t("quiz.title")}</h2>
              <p className="quiz-desc">{t("quiz.desc")}</p>
              <button type="button" className="btn-primary" onClick={() => setStep(1)}>
                {t("quiz.start")}
              </button>
            </div>
          )}

          {step >= 1 && step <= 5 && (
            <div className="quiz-question" key={step}>
              <div className="quiz-progress" aria-hidden="true">
                {QUESTIONS.map((n) => (
                  <span key={n} className={n <= step ? "done" : ""} />
                ))}
              </div>
              <p className="quiz-count">{t("quiz.count", { n: step, total: QUESTIONS.length })}</p>
              <h3 className="quiz-q">{t(`quiz.q${step}`)}</h3>
              <div className="quiz-answers">
                <button type="button" className="quiz-answer" onClick={() => answer(true)}>
                  {t(`quiz.q${step}.a`)}
                </button>
                <button type="button" className="quiz-answer" onClick={() => answer(false)}>
                  {t(`quiz.q${step}.b`)}
                </button>
              </div>
            </div>
          )}

          {step === 6 && (
            <div className="quiz-result" aria-live="polite">
              <p className="quiz-kicker">{t("quiz.resultKicker")}</p>
              <h3 className="quiz-title">{t("quiz.result", { me: result })}</h3>
              <p className="quiz-desc">{t(`quiz.result.${result}`)}</p>
              <p className="quiz-partner">{t("quiz.partner", { you: partner })}</p>
              {pick && (
                <button type="button" className="quiz-pick" onClick={() => navigate(`/products/${pick.slug}`)}>
                  <img src={pick.image_url} alt={pick.name} />
                  <span>
                    <small>{t("quiz.pickLabel")}</small>
                    <strong>{localize(pick).name}</strong>
                    <em>{priceLabel(pick)}</em>
                  </span>
                </button>
              )}
              <div className="quiz-actions">
                <button type="button" className="btn-primary" onClick={() => onShop({ character: "Pair" })}>
                  {t("quiz.shopPairs")}
                </button>
                <button type="button" className="btn-secondary" onClick={share}>
                  <Share2 size={16} /> {copied ? t("quiz.copied") : t("quiz.share")}
                </button>
                <button type="button" className="quiz-retry" onClick={restart}>
                  <RotateCcw size={14} /> {t("quiz.retry")}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
