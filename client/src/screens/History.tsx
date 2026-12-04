import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLang } from "../i18n/LangContext";
import { AppShell } from "../components/AppShell";
import { DisclaimerFooter } from "../components/DisclaimerFooter";
import { Mascot } from "../components/Mascot";
import {
  CheckCircleIcon,
  AlertIcon,
  StopIcon,
  ClockIcon,
  CloseIcon,
  TrashIcon,
} from "../components/Icons";
import {
  getHistory,
  deleteHistoryEntry,
  clearHistory,
  type HistoryEntry,
} from "../history";

const VERDICT_META = {
  ok: { key: "result.status.ok", Icon: CheckCircleIcon, cls: "chip-status--ok" },
  caution: { key: "result.status.caution", Icon: AlertIcon, cls: "chip-status--caution" },
  avoid: { key: "result.status.avoid", Icon: StopIcon, cls: "chip-status--avoid" },
} as const;

export function History() {
  const { t, lang } = useLang();
  const navigate = useNavigate();
  const [entries, setEntries] = useState<HistoryEntry[]>(() => getHistory());
  const [modeFilter, setModeFilter] = useState<"all" | "skincare" | "food">("all");
  const [verdictFilter, setVerdictFilter] = useState<"all" | "ok" | "caution" | "avoid">("all");

  const filtered = entries.filter((e) => {
    if (modeFilter !== "all" && e.mode !== modeFilter && !(modeFilter === "skincare" && e.mode === "bodycare")) {
      return false;
    }
    if (verdictFilter !== "all" && e.verdict !== verdictFilter) return false;
    return true;
  });

  const removeOne = (id: string) => {
    setEntries(deleteHistoryEntry(id));
  };

  const clearAll = () => {
    if (window.confirm(t("history.clearConfirm"))) {
      clearHistory();
      setEntries([]);
    }
  };

  const dateLabel = (iso: string) =>
    new Date(iso).toLocaleDateString(lang === "ms" ? "ms-MY" : "en-GB", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });

  return (
    <AppShell>
      <div className="app-shell">
        <h1 className="rise-in">{t("history.title")}</h1>

        {entries.length === 0 ? (
          <div className="card empty-state rise-in">
            <div className="mascot-spot empty-illustration" style={{ padding: 0 }}>
              <Mascot size={92} expression="neutral" />
            </div>
            <p style={{ fontWeight: 600, color: "#3a3c46", margin: "12px 0 4px" }}>
              {t("history.empty")}
            </p>
            <p className="muted" style={{ margin: 0 }}>{t("history.emptySub")}</p>
          </div>
        ) : (
          <>
            <div className="history-filter rise-in" role="group" aria-label={t("history.filter.mode")}>
              {(["all", "skincare", "food"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={modeFilter === m}
                  onClick={() => setModeFilter(m)}
                >
                  {t(m === "all" ? "history.filter.all" : m === "skincare" ? "history.filter.skincare" : "history.filter.food")}
                </button>
              ))}
            </div>
            <div className="history-filter rise-in" role="group" aria-label={t("history.filter.verdict")}>
              {(["all", "ok", "caution", "avoid"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={verdictFilter === v}
                  onClick={() => setVerdictFilter(v)}
                >
                  {v === "all"
                    ? t("history.filter.all")
                    : t(`result.status.${v}`)}
                </button>
              ))}
            </div>

            <div className="card stack rise-in" style={{ gap: "4px", padding: "8px" }}>
              {filtered.length === 0 && (
                <p className="empty-state" style={{ padding: "16px 8px" }}>
                  {t("history.filterEmpty")}
                </p>
              )}
              {filtered.map((entry) => {
                const meta = VERDICT_META[entry.verdict];
                return (
                  <div
                    key={entry.id}
                    className="history-row rise-in"
                    style={{ position: "relative" }}
                  >
                    <button
                      type="button"
                      style={{ display: "flex", alignItems: "center", gap: 12, flex: 1, minWidth: 0, background: "none", border: "none", cursor: "pointer", font: "inherit", padding: 0, textAlign: "left" }}
                      onClick={() => navigate(`/result/${entry.id}`)}
                    >
                      <span className="icon-badge">
                        <ClockIcon size={22} />
                      </span>
                      <span className="history-row-main">
                        <span className="history-row-title">
                          {entry.productName || t(`history.mode.${entry.mode}`)}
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
                    <button
                      type="button"
                      className="icon-btn icon-btn--danger"
                      aria-label={t("history.deleteOne")}
                      onClick={() => removeOne(entry.id)}
                    >
                      <CloseIcon size={18} />
                    </button>
                  </div>
                );
              })}
            </div>

            <button type="button" className="btn btn--secondary rise-in" onClick={clearAll}>
              <TrashIcon size={18} />
              {t("history.clearAll")}
            </button>
          </>
        )}

        <DisclaimerFooter />
      </div>
    </AppShell>
  );
}
