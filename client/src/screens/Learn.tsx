import { useLang } from "../i18n/LangContext";
import { AppShell } from "../components/AppShell";
import { DisclaimerFooter } from "../components/DisclaimerFooter";
import { Mascot } from "../components/Mascot";

export function Learn() {
  const { t } = useLang();

  return (
    <AppShell>
      <div className="app-shell">
        <h1 className="rise-in">{t("learn.title")}</h1>
        <div className="card empty-state rise-in">
          <div className="empty-illustration">
            <Mascot size={70} expression="happy" />
          </div>
          <p style={{ fontWeight: 600, color: "#3a3c46", margin: "12px 0 4px" }}>
            {t("learn.empty")}
          </p>
          <p className="muted" style={{ margin: 0 }}>
            {t("learn.emptySub")}
          </p>
        </div>
        <DisclaimerFooter />
      </div>
    </AppShell>
  );
}
