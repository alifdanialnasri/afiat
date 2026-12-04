import { useCallback, useEffect, useRef, useState } from "react";
import { useLang } from "../i18n/LangContext";
import { AppShell } from "../components/AppShell";
import { DisclaimerFooter } from "../components/DisclaimerFooter";
import { Mascot } from "../components/Mascot";
import {
  CheckCircleIcon,
  AlertIcon,
  ChevronDownIcon,
  HeartIcon,
} from "../components/Icons";
import {
  fetchFeedback,
  postFeedback,
  reportFeedback,
  getPostedCount,
  incrementPostedCount,
  relativeTime,
  validateLocally,
  type FeedbackItem,
} from "../feedback";
import { useBreakpoint } from "../hooks/useBreakpoint";

const CATEGORIES = ["skincare", "food", "bug", "idea", "other"] as const;

type LoadPhase =
  | { kind: "loading" }
  | { kind: "ready"; items: FeedbackItem[]; nextCursor?: string }
  | { kind: "error" };

type SubmitPhase =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "done" }
  | { kind: "rejected"; key: string };

const STAR_SVG = (filled: boolean) => (
  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
    <path
      d="M12 2.5 L15 8.5 L21.5 9.5 L16.8 14 L17.9 20.5 L12 17.3 L6.1 20.5 L7.2 14 L2.5 9.5 L9 8.5 Z"
      fill={filled ? "#e0a53c" : "#dcd7e8"}
      stroke={filled ? "#c08a24" : "#cfcadf"}
      strokeWidth="1"
    />
  </svg>
);

export function Feedback() {
  const { t, lang } = useLang();
  const bp = useBreakpoint();
  const abortRef = useRef<AbortController | null>(null);

  // list state
  const [load, setLoad] = useState<LoadPhase>({ kind: "loading" });
  const [stats, setStats] = useState<{ count: number; average: number } | null>(null);
  const [configured, setConfigured] = useState(true);

  // form state
  const [rating, setRating] = useState(0);
  const [category, setCategory] = useState<string>("");
  const [message, setMessage] = useState("");
  const [nickname, setNickname] = useState("");
  const [submitPhase, setSubmitPhase] = useState<SubmitPhase>({ kind: "idle" });
  const [localError, setLocalError] = useState<string | null>(null);

  // report state
  const [reportConfirmId, setReportConfirmId] = useState<string | null>(null);
  const [reportDone, setReportDone] = useState(false);

  // device-side gentle limit
  const [postedCount, setPostedCount] = useState(0);

  useEffect(() => {
    setPostedCount(getPostedCount());
    const load1 = async () => {
      try {
        const data = await fetchFeedback(20);
        setLoad({ kind: "ready", items: data.items, nextCursor: data.nextCursor });
        setStats(data.stats);
        setConfigured(data.configured !== false);
      } catch {
        setLoad({ kind: "error" });
      }
    };
    void load1();
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const loadMore = useCallback(async () => {
    if (load.kind !== "ready" || !load.nextCursor) return;
    try {
      const data = await fetchFeedback(20, load.nextCursor);
      setLoad({
        kind: "ready",
        items: [...load.items, ...data.items],
        nextCursor: data.nextCursor,
      });
    } catch {
      // keep current items on load-more failure
    }
  }, [load]);

  const submit = async () => {
    setLocalError(null);
    const local = validateLocally({ message, rating });
    if (!local.ok) {
      setLocalError(t(local.key));
      return;
    }
    if (!CATEGORIES.includes(category as (typeof CATEGORIES)[number])) {
      setLocalError(t("fb.error.category"));
      return;
    }

    setSubmitPhase({ kind: "sending" });
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const item = await postFeedback(
        {
          rating,
          category,
          message,
          lang,
          nickname: nickname.trim() || undefined,
        },
        controller.signal
      );
      incrementPostedCount();
      setPostedCount(getPostedCount());
      setSubmitPhase({ kind: "done" });
      // optimistic insert at the top
      if (load.kind === "ready") {
        setLoad({ kind: "ready", items: [item, ...load.items], nextCursor: load.nextCursor });
      } else {
        setLoad({ kind: "ready", items: [item] });
      }
      setStats((s) =>
        s
          ? { count: s.count + 1, average: Math.round(((s.average * s.count + rating) / (s.count + 1)) * 10) / 10 }
          : { count: 1, average: rating }
      );
      // reset the form
      setRating(0);
      setCategory("");
      setMessage("");
      setNickname("");
      setTimeout(() => setSubmitPhase({ kind: "idle" }), 4000);
    } catch (err) {
      const reason = (err as { reason?: string }).reason;
      if (reason) {
        setSubmitPhase({ kind: "rejected", key: `fb.error.${reason}` });
      } else {
        setSubmitPhase({ kind: "rejected", key: "fb.error.network" });
      }
    } finally {
      abortRef.current = null;
    }
  };

  const doReport = async (id: string) => {
    setReportConfirmId(null);
    try {
      await reportFeedback(id);
      setReportDone(true);
      setTimeout(() => setReportDone(false), 3000);
    } catch {
      // silent: the report is best-effort
    }
  };

  const messageLen = message.replace(/\s+/g, " ").trim().length;
  const canSubmit =
    submitPhase.kind !== "sending" && rating > 0 && category !== "" && messageLen >= 10;

  const cardsGridClass =
    bp === "desktop"
      ? "feedback-grid feedback-grid--3"
      : bp === "tablet"
        ? "feedback-grid feedback-grid--2"
        : "feedback-grid";

  return (
    <AppShell>
      <div className="app-shell">
        <h1 className="rise-in">{t("fb.title")}</h1>

        {stats && stats.count > 0 && (
          <div className="feedback-stats card rise-in">
            <span className="feedback-stars" aria-hidden="true">
              {STAR_SVG(true)}
            </span>
            <span style={{ fontWeight: 700, fontSize: "1.2rem" }}>
              {stats.average.toFixed(1)}
            </span>
            <span className="muted">
              {t("fb.stats.from", { count: stats.count })}
            </span>
          </div>
        )}

        {submitPhase.kind === "done" ? (
          <div className="info-note rise-in" role="status">
            <CheckCircleIcon size={20} />
            <span>{t("fb.thanks")}</span>
          </div>
        ) : (
          <div className="card rise-in">
            <form
              className="stack"
              style={{ gap: "14px" }}
              onSubmit={(e) => {
                e.preventDefault();
                void submit();
              }}
            >
              {/* honeypot: hidden from users and screen readers */}
              <input
                type="text"
                name="website"
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                style={{ position: "absolute", left: "-9999px", height: 0, width: 0, opacity: 0 }}
              />

              {/* star rating as an accessible radio group */}
              <fieldset style={{ border: "none", padding: 0, margin: 0 }}>
                <legend className="section-label" style={{ marginBottom: "6px" }}>
                  {t("fb.rating")}
                </legend>
                <div role="radiogroup" aria-label={t("fb.rating")} className="star-row">
                  {[1, 2, 3, 4, 5].map((value) => (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={rating === value}
                      aria-label={t("fb.starLabel", { count: value })}
                      className="star-btn"
                      onClick={() => setRating(value)}
                    >
                      {STAR_SVG(value <= rating)}
                    </button>
                  ))}
                </div>
              </fieldset>

              {/* category chips */}
              <fieldset style={{ border: "none", padding: 0, margin: 0 }}>
                <legend className="section-label" style={{ marginBottom: "6px" }}>
                  {t("fb.category")}
                </legend>
                <div className="chip-row">
                  {CATEGORIES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`chip${category === c ? " chip--on" : ""}`}
                      aria-pressed={category === c}
                      onClick={() => setCategory(c)}
                    >
                      {t(`fb.cat.${c}`)}
                    </button>
                  ))}
                </div>
              </fieldset>

              {/* message + counter */}
              <label className="stack" style={{ gap: "6px" }}>
                <span className="section-label" style={{ margin: 0 }}>
                  {t("fb.message")}
                </span>
                <textarea
                  className="paste-area"
                  rows={4}
                  maxLength={280}
                  value={message}
                  placeholder={t("fb.messagePlaceholder")}
                  onChange={(e) => setMessage(e.target.value)}
                  aria-describedby="fb-counter"
                />
                <span
                  id="fb-counter"
                  className="muted"
                  style={{ fontSize: "0.78rem", textAlign: "right" }}
                >
                  {messageLen}/280
                </span>
              </label>

              {/* optional nickname */}
              <label className="stack" style={{ gap: "6px" }}>
                <span className="section-label" style={{ margin: 0 }}>
                  {t("fb.nickname")}
                </span>
                <input
                  className="ingredient-edit"
                  type="text"
                  maxLength={24}
                  value={nickname}
                  placeholder={t("fb.nicknamePlaceholder")}
                  onChange={(e) => setNickname(e.target.value)}
                />
              </label>

              <p className="warning-banner" style={{ marginBottom: 0 }}>
                <AlertIcon size={18} />
                <span>{t("fb.publicNotice")}</span>
              </p>

              {localError && (
                <p className="feedback-error" role="alert">
                  {localError}
                </p>
              )}
              {submitPhase.kind === "rejected" && (
                <p className="feedback-error" role="alert">
                  {t(submitPhase.key) !== submitPhase.key
                    ? t(submitPhase.key)
                    : (submitPhase.key === "fb.error.network"
                        ? t("fb.error.network")
                        : t("fb.error.default"))}
                </p>
              )}

              {postedCount >= 3 && (
                <p className="muted" style={{ margin: 0, fontSize: "0.85rem" }}>
                  {t("fb.gentleLimit")}
                </p>
              )}

              <button
                type="submit"
                className="btn btn--primary btn--block"
                disabled={!canSubmit}
              >
                <HeartIcon size={18} />
                {submitPhase.kind === "sending" ? t("fb.sending") : t("fb.submit")}
              </button>
            </form>
          </div>
        )}

        {reportDone && (
          <div className="info-note rise-in" role="status">
            <CheckCircleIcon size={20} />
            <span>{t("fb.reportThanks")}</span>
          </div>
        )}

        {/* cards grid */}
        {load.kind === "loading" && (
          <div className="stack" style={{ gap: "12px" }}>
            {[0, 1, 2].map((i) => (
              <div key={i} className="skeleton" style={{ height: 120 }} />
            ))}
          </div>
        )}

        {load.kind === "error" && (
          <div className="card empty-state" role="alert">
            <div className="mascot-spot empty-illustration" style={{ padding: 0 }}>
              <Mascot size={80} expression="concerned" />
            </div>
            <p style={{ fontWeight: 600, margin: "10px 0 6px" }}>{t("fb.loadError")}</p>
            <button
              type="button"
              className="btn btn--secondary btn--small"
              onClick={() => {
                setLoad({ kind: "loading" });
                fetchFeedback(20)
                  .then((data) => {
                    setLoad({ kind: "ready", items: data.items, nextCursor: data.nextCursor });
                    setStats(data.stats);
                    setConfigured(data.configured !== false);
                  })
                  .catch(() => setLoad({ kind: "error" }));
              }}
            >
              {t("review.retry")}
            </button>
          </div>
        )}

        {load.kind === "ready" && (
          <>
            {!configured && (
              <p className="muted" style={{ margin: 0, fontSize: "0.85rem" }}>
                {t("fb.notConfigured")}
              </p>
            )}
            {load.items.length === 0 ? (
              <div className="card empty-state rise-in">
                <div className="mascot-spot empty-illustration" style={{ padding: 0 }}>
                  <Mascot size={90} expression="neutral" />
                </div>
                <p style={{ fontWeight: 600, color: "#3a3c46", margin: "10px 0 4px" }}>
                  {t("fb.empty")}
                </p>
                <p className="muted" style={{ margin: 0 }}>{t("fb.emptySub")}</p>
              </div>
            ) : (
              <div className={cardsGridClass}>
                {load.items.map((item) => (
                  <FeedbackCard
                    key={item.id}
                    item={item}
                    lang={lang === "ms" ? "ms" : "en"}
                    t={t}
                    reportConfirm={reportConfirmId === item.id}
                    onReport={() => setReportConfirmId(item.id)}
                    onReportCancel={() => setReportConfirmId(null)}
                    onReportConfirm={() => void doReport(item.id)}
                  />
                ))}
              </div>
            )}

            {load.nextCursor && (
              <button
                type="button"
                className="btn btn--secondary btn--block"
                onClick={() => void loadMore()}
              >
                <ChevronDownIcon size={18} />
                {t("fb.loadMore")}
              </button>
            )}
          </>
        )}

        <DisclaimerFooter />
      </div>
    </AppShell>
  );
}

function FeedbackCard({
  item,
  lang,
  t,
  reportConfirm,
  onReport,
  onReportCancel,
  onReportConfirm,
}: {
  item: FeedbackItem;
  lang: "en" | "ms";
  t: (k: string, vars?: Record<string, string | number>) => string;
  reportConfirm: boolean;
  onReport: () => void;
  onReportCancel: () => void;
  onReportConfirm: () => void;
}) {
  return (
    <div className="card feedback-card rise-in">
      <div className="stack" style={{ gap: "8px" }}>
        <div className="row-between">
          <span className="feedback-stars" aria-label={t("fb.card.rating", { count: item.rating })}>
            {[1, 2, 3, 4, 5].map((n) => (
              <span key={n}>{STAR_SVG(n <= item.rating)}</span>
            ))}
          </span>
          <span className="chip-status chip-status--unknown">
            {t(`fb.cat.${item.category}`) !== `fb.cat.${item.category}`
              ? t(`fb.cat.${item.category}`)
              : item.category}
          </span>
        </div>

        <p style={{ margin: 0, overflowWrap: "break-word" }}>{item.message}</p>

        <div className="row-between">
          <span className="muted" style={{ fontSize: "0.82rem" }}>
            {item.nickname || t("fb.anonymous")} · {relativeTime(item.createdAt, lang)}
          </span>
          {reportConfirm ? (
            <span className="row" style={{ gap: "6px" }}>
              <button
                type="button"
                className="btn btn--danger btn--small"
                style={{ padding: "6px 12px", minHeight: 36 }}
                onClick={onReportConfirm}
              >
                {t("fb.reportConfirm")}
              </button>
              <button
                type="button"
                className="btn btn--secondary btn--small"
                style={{ padding: "6px 12px", minHeight: 36 }}
                onClick={onReportCancel}
              >
                {t("fb.cancel")}
              </button>
            </span>
          ) : (
            <button
              type="button"
              className="feedback-report"
              onClick={onReport}
              aria-label={t("fb.report")}
            >
              {t("fb.report")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
