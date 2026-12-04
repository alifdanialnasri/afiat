import { useNavigate } from "react-router-dom";
import { useLang } from "../i18n/LangContext";
import { AppShell } from "../components/AppShell";
import { DisclaimerFooter } from "../components/DisclaimerFooter";
import { Mascot } from "../components/Mascot";
import {
  CheckCircleIcon,
  AlertIcon,
  ClockIcon,
} from "../components/Icons";
import { getSafePicks } from "../history";
import type { HistoryEntry } from "../history";

const VERDICT_META: Record<"ok" | "caution", { key: string; Icon: typeof CheckCircleIcon; cls: string }> = {
  ok: { key: "result.status.ok", Icon: CheckCircleIcon, cls: "chip-status--ok" },
  caution: { key: "result.status.caution", Icon: AlertIcon, cls: "chip-status--caution" },
};

/** Safe picks: saved products with verdict ok or caution, by mode. */
export function SafePicks() {
  const { t, lang } = useLang();
  const navigate = useNavigate();
  const picks = getSafePicks();

  const groups: Record<string, HistoryEntry[]> = {};
  for (const p of picks) {
    const mode = p.mode === "food" ? "food" : "skincare";
    (groups[mode] ??= []).push(p);
  }

  const dateLabel = (iso: string) =>
    new Date(iso).toLocaleDateString(lang === "ms" ? "ms-MY" : "en-GB", {
      day: "numeric",
      month: "short",
    });

  return (
    <AppShell>
      <div className="app-shell">
        <h1 className="rise-in">{t("picks.title")}</h1>

        {picks.length === 0 ? (
          <div className="card empty-state rise-in">
            <div className="mascot-spot empty-illustration" style={{ padding: 0 }}>
              <Mascot size={92} expression="neutral" />
            </div>
            <p style={{ fontWeight: 600, color: "#3a3c46", margin: "12px 0 4px" }}>
              {t("picks.empty")}
            </p>
            <p className="muted" style={{ margin: 0 }}>{t("picks.emptySub")}</p>
          </div>
        ) : (
          (["skincare", "food"] as const).map((mode) =>
            groups[mode]?.length ? (
              <section key={mode}>
                <h2 className="section-label">
                  {t(mode === "food" ? "mode.food" : "mode.skincare")}
                </h2>
                <div className="card stack rise-in" style={{ gap: "4px", padding: "8px", marginTop: "8px" }}>
                  {groups[mode].map((entry) => {
                    const meta = VERDICT_META[entry.verdict as "ok" | "caution"];
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        className="history-row"
                        onClick={() => navigate(`/result/${entry.id}`)}
                      >
                        <span className="icon-badge">
                          <ClockIcon size={22} />
                        </span>
                        <span className="history-row-main">
                          <span className="history-row-title">
                            {entry.productName || t("picks.unnamed")}
                          </span>
                          <span className="history-row-date" style={{ display: "block" }}>
                            {dateLabel(entry.date)}
                          </span>
                        </span>
                        <span className={`chip-status ${meta.cls}`}>
                          <meta.Icon size={14} />
                          {t(meta.key)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            ) : null
          )
        )}

        <DisclaimerFooter />
      </div>
    </AppShell>
  );
}
