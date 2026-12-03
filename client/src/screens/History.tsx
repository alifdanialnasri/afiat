import { useLang } from "../i18n/LangContext";
import { TabBar } from "../components/TabBar";
import { DisclaimerFooter } from "../components/DisclaimerFooter";
import { Mascot } from "../components/Mascot";

export function History() {
  const { t } = useLang();

  return (
    <>
      <div className="app-shell">
        <h1>{t("history.title")}</h1>
        <div className="card empty-state">
          <div className="mascot-spot" style={{ padding: 0 }}>
            <Mascot size={90} expression="neutral" />
          </div>
          <p style={{ fontWeight: 600, color: "#3a3c46", margin: "0 0 4px" }}>
            {t("history.empty")}
          </p>
          <p className="muted" style={{ margin: 0 }}>
            {t("history.emptySub")}
          </p>
        </div>
        <DisclaimerFooter />
      </div>
      <TabBar />
    </>
  );
}
