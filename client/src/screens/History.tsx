import { useLang } from "../i18n/LangContext";
import { AppShell } from "../components/AppShell";
import { DisclaimerFooter } from "../components/DisclaimerFooter";
import { Mascot } from "../components/Mascot";

export function History() {
  const { t } = useLang();

  return (
    <AppShell>
      <div className="app-shell">
        <h1 className="rise-in">{t("history.title")}</h1>
        <div className="card empty-state rise-in">
          <div className="mascot-spot empty-illustration" style={{ padding: 0 }}>
            <Mascot size={92} expression="neutral" />
          </div>
          <p style={{ fontWeight: 600, color: "#3a3c46", margin: "12px 0 4px" }}>
            {t("history.empty")}
          </p>
          <p className="muted" style={{ margin: 0 }}>
            {t("history.emptySub")}
          </p>
        </div>
        <DisclaimerFooter />
      </div>
    </AppShell>
  );
}
