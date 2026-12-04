import { useNavigate } from "react-router-dom";
import { useLang } from "../i18n/LangContext";
import { Lockup } from "../components/Lockup";
import { Mascot } from "../components/Mascot";
import { setOnboarded } from "../storage";

export function Onboarding() {
  const { t } = useLang();
  const navigate = useNavigate();

  const getStarted = () => {
    setOnboarded(true);
    navigate("/sensitivities");
  };

  return (
    <div className="app-shell app-shell--plain">
      <div className="mascot-spot rise-in">
        <Lockup height={72} />
        <Mascot size={110} expression="happy" idle />
      </div>

      <div className="stack" style={{ textAlign: "center", alignItems: "center" }}>
        <h1>{t("onboarding.title")}</h1>
        <p style={{ fontSize: "1.1rem", margin: 0 }}>{t("onboarding.subtitle")}</p>

        <div className="card" style={{ textAlign: "start", width: "100%" }}>
          <h2 style={{ fontSize: "1.05rem" }}>{t("onboarding.privacyTitle")}</h2>
          <p className="muted" style={{ margin: "8px 0 0" }}>
            {t("onboarding.privacyBody")}
          </p>
        </div>

        <button type="button" className="btn btn--primary btn--block" onClick={getStarted}>
          {t("onboarding.getStarted")}
        </button>
      </div>

      <p className="footnote">{t("disclaimer.notMedical")}</p>
    </div>
  );
}
