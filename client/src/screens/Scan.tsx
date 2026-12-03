import { useLang } from "../i18n/LangContext";
import { TabBar } from "../components/TabBar";
import { DisclaimerFooter } from "../components/DisclaimerFooter";
import { Mascot } from "../components/Mascot";

export function Scan() {
  const { t } = useLang();

  return (
    <>
      <div className="app-shell app-shell--plain">
        <div className="mascot-spot">
          <Mascot size={110} expression="neutral" />
        </div>
        <div className="card" style={{ textAlign: "center" }}>
          <h1 style={{ fontSize: "1.3rem" }}>{t("scan.title")}</h1>
          <p className="muted" style={{ margin: "10px 0 0" }}>
            {t("scan.placeholderTitle")}
          </p>
          <p className="muted" style={{ margin: "6px 0 0" }}>
            {t("scan.placeholderBody")}
          </p>
        </div>
        <DisclaimerFooter />
      </div>
      <TabBar />
    </>
  );
}
