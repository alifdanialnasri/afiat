import { useNavigate } from "react-router-dom";
import { useLang } from "../i18n/LangContext";
import { TabBar } from "../components/TabBar";
import { DisclaimerFooter } from "../components/DisclaimerFooter";
import { Mascot } from "../components/Mascot";
import { ScanIcon } from "../components/Icons";
import { useScan } from "../scanContext";

/** Step 2 placeholder: the real analysis lands in Step 3. */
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
    <>
      <div className="app-shell">
        <h1>{t("result.title")}</h1>

        <div className="card" style={{ textAlign: "center" }}>
          <div className="mascot-spot" style={{ padding: "4px 0" }}>
            <Mascot size={90} expression="neutral" />
          </div>
          <p style={{ fontWeight: 600, margin: "0 0 12px" }}>
            {t("result.placeholder")}
          </p>
        </div>

        <div className="card">
          <h2 style={{ fontSize: "1.05rem", marginBottom: "10px" }}>
            {t("result.confirmedList")} · {t("review.itemsCount", { count: confirmed.length })}
          </h2>
          <ul className="chip-row" style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {confirmed.map((item, i) => (
              <li key={`${item.name}-${i}`} className="chip chip--on" style={{ cursor: "default" }}>
                {item.name}
              </li>
            ))}
          </ul>
        </div>

        <button
          type="button"
          className="btn btn--primary btn--block"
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
      <TabBar />
    </>
  );
}
