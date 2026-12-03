import { useLang } from "../i18n/LangContext";
import { TabBar } from "../components/TabBar";
import { DisclaimerFooter } from "../components/DisclaimerFooter";
import { LearnIcon } from "../components/Icons";

export function Learn() {
  const { t } = useLang();

  return (
    <>
      <div className="app-shell">
        <h1>{t("learn.title")}</h1>
        <div className="card empty-state">
          <LearnIcon size={44} />
          <p style={{ fontWeight: 600, color: "#3a3c46", margin: "8px 0 4px" }}>
            {t("learn.empty")}
          </p>
          <p className="muted" style={{ margin: 0 }}>
            {t("learn.emptySub")}
          </p>
        </div>
        <DisclaimerFooter />
      </div>
      <TabBar />
    </>
  );
}
