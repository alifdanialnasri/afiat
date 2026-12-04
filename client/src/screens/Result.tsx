import { useNavigate } from "react-router-dom";
import { useLang } from "../i18n/LangContext";
import { AppShell } from "../components/AppShell";
import { DisclaimerFooter } from "../components/DisclaimerFooter";
import { ScanIcon } from "../components/Icons";
import { VerdictReveal } from "../components/VerdictReveal";
import { CountUp } from "../components/CountUp";
import { useScan } from "../scanContext";

/**
 * Step 2 placeholder: the real analysis lands in Step 3. The verdict
 * card is a DEMO of the reusable VerdictReveal/CountUp components the
 * result screen will use.
 */
export function Result() {
  const { t } = useLang();
  const navigate = useNavigate();
  const { state, reset } = useScan();

  if (!state.extract) {
    navigate("/scan", { replace: true });
    return null;
  }

  const confirmed = state.confirmedIngredients;

  return (
    <AppShell>
      <div className="app-shell">
        <h1 className="rise-in">{t("result.title")}</h1>

        <VerdictReveal
          verdict="caution"
          headline={t("result.demoHeadline")}
          reasons={[t("result.demoReason")]}
        >
          <p className="muted" style={{ margin: "10px 0 0" }}>
            {t("result.placeholder")}{" "}
            {confirmed.length > 0 && (
              <strong>
                <CountUp value={confirmed.length} />{" "}
                {t("review.itemsCount", { count: confirmed.length }).replace(
                  /^\d+\s*/,
                  ""
                )}
              </strong>
            )}
          </p>
        </VerdictReveal>

        <div className="card rise-in">
          <h2 style={{ fontSize: "1.05rem", marginBottom: "10px" }}>
            {t("result.confirmedList")}
          </h2>
          <ul className="chip-row stagger" style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {confirmed.map((item, i) => (
              <li key={`${item.name}-${i}`} className="chip chip--on" style={{ cursor: "default" }}>
                {item.name}
              </li>
            ))}
          </ul>
        </div>

        <button
          type="button"
          className="btn btn--primary btn--block rise-in"
          onClick={() => {
            reset();
            navigate("/scan");
          }}
        >
          <ScanIcon size={20} />
          {t("result.scanAnother")}
        </button>

        <DisclaimerFooter />
      </div>
    </AppShell>
  );
}
