import { useLang } from "../i18n/LangContext";
import { AppShell } from "../components/AppShell";
import { DisclaimerFooter } from "../components/DisclaimerFooter";
import { SOURCE_GROUPS } from "../sources";

export function Sources() {
  const { t } = useLang();

  return (
    <AppShell>
      <div className="app-shell">
        <h1 className="rise-in">{t("sources.title")}</h1>
        <p className="muted rise-in" style={{ margin: 0 }}>
          {t("sources.intro")}
        </p>

        {SOURCE_GROUPS.map((group) => (
          <section className="card stack rise-in" style={{ gap: "8px" }} key={group.key}>
            <h2 className="section-label" style={{ margin: 0 }}>
              {t(`sources.group.${group.key}`)}
            </h2>
            <ul className="source-list">
              {group.items.map((item) => (
                <li key={item.url}>
                  <a href={item.url} target="_blank" rel="noopener noreferrer">
                    {item.name}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ))}

        <section className="card stack rise-in" style={{ gap: "8px" }}>
          <h2 className="section-label" style={{ margin: 0 }}>
            {t("sources.credits.title")}
          </h2>
          <ul className="source-list">
            <li>{t("sources.credits.models")}</li>
            <li>{t("sources.credits.off")}</li>
            <li>{t("sources.credits.fonts")}</li>
          </ul>
        </section>

        <DisclaimerFooter />
      </div>
    </AppShell>
  );
}
