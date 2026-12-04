import { useRef, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useLang } from "../i18n/LangContext";
import { AppShell } from "../components/AppShell";
import { DisclaimerFooter } from "../components/DisclaimerFooter";
import {
  AlertIcon,
  InfoIcon,
  ArrowUpIcon,
  PlusIcon,
  CloseIcon,
  ScanIcon,
  ChevronDownIcon,
  CameraIcon,
} from "../components/Icons";
import { useScan } from "../scanContext";
import { raiseScanMissingNotice } from "../scanMissing";
import { useBreakpoint } from "../hooks/useBreakpoint";
import { callAnalyze, needsRetakeGate } from "../types";
import { getProfile } from "../storage";
import { getHistorySettings, addHistory, toHistoryEntry } from "../history";
import type { AnalyzeResponse, IngredientItem } from "../types";

type AnalysePhase =
  | { kind: "idle" }
  | { kind: "analysing"; step: 0 | 1 }
  | { kind: "error" };

export function Review() {
  const { t, lang } = useLang();
  const navigate = useNavigate();
  const bp = useBreakpoint();
  const { state, setState, reset } = useScan();

  const [items, setItems] = useState<IngredientItem[]>(
    state.extract?.ingredients ?? []
  );
  const [checked, setChecked] = useState(false);
  const [newItem, setNewItem] = useState("");
  const [photoOpen, setPhotoOpen] = useState(false);
  const [lastAdded, setLastAdded] = useState(-1);
  const [phase, setPhase] = useState<AnalysePhase>({ kind: "idle" });
  const [gateDismissed, setGateDismissed] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const extract = state.extract;

  // No extract result (e.g. direct navigation or refresh): the scan
  // state is intentionally in-memory only, so redirect to /scan
  // declaratively - never navigate() during render, never a blank
  // page. All hooks run before this return.
  if (!extract) {
    raiseScanMissingNotice();
    return <Navigate to="/scan" replace />;
  }

  const update = (next: IngredientItem[], addedIndex = -1) => {
    setItems(next);
    setLastAdded(addedIndex);
    setState({ ...state, edited: true, confirmedIngredients: next });
  };

  const editItem = (index: number, name: string) => {
    const next = [...items];
    next[index] = { ...next[index], name };
    setItems(next);
    setState({ ...state, edited: true, confirmedIngredients: next });
  };

  const removeItem = (index: number) => {
    update(items.filter((_, i) => i !== index));
  };

  const moveUp = (index: number) => {
    if (index === 0) return;
    const next = [...items];
    [next[index - 1], next[index]] = [next[index], next[index - 1]];
    update(next);
  };

  const addItem = () => {
    const name = newItem.trim().replace(/\.+$/, "");
    if (!name) return;
    update([...items, { name }], items.length);
    setNewItem("");
  };

  const warnings = extract.warnings;
  const statements = extract.label_statements;

  const applyAnalysis = (response: AnalyzeResponse) => {
    setState({
      ...state,
      confirmedIngredients: items,
      confirmed: true,
      analysis: response,
    });
    // auto-history (Profile setting, default on)
    if (getHistorySettings().autoSave) {
      addHistory(
        toHistoryEntry(response, {
          mode: extract.mode,
          chips: getProfile(),
          lang,
        })
      );
    }
    navigate("/result");
  };

  const analyse = async () => {
    const controller = new AbortController();
    abortRef.current = controller;
    setPhase({ kind: "analysing", step: 0 });
    const advance = setTimeout(
      () => setPhase((p) => (p.kind === "analysing" ? { ...p, step: 1 } : p)),
      3000
    );
    try {
      const response = await callAnalyze(
        {
          mode: extract.mode,
          lang,
          profile: getProfile(),
          ingredients: items.map((i) => i.name),
          edited: state.edited,
          legibility: extract.legibility,
          warnings,
          rawText: extract.raw_text,
          labelStatements: statements,
        },
        controller.signal
      );
      clearTimeout(advance);
      setPhase((p) => (p.kind === "analysing" ? { ...p, step: 1 } : p));
      await new Promise((r) => setTimeout(r, 300));
      applyAnalysis(response);
    } catch (err) {
      clearTimeout(advance);
      if ((err as Error).name === "AbortError") {
        setPhase({ kind: "idle" });
        return;
      }
      setPhase({ kind: "error" });
    } finally {
      abortRef.current = null;
    }
  };

  const retake = () => {
    abortRef.current?.abort();
    reset();
    navigate("/scan");
  };

  const showGate =
    needsRetakeGate(extract.legibility, warnings) && !gateDismissed;

  const photoPanel = state.photoUrl ? (
    <div className="card">
      <div className="stack" style={{ gap: "12px" }}>
        {bp === "phone" ? (
          <button
            type="button"
            className="photo-toggle"
            aria-expanded={photoOpen}
            onClick={() => setPhotoOpen((o) => !o)}
          >
            <span>{t("review.showPhoto")}</span>
            <ChevronDownIcon size={20} />
          </button>
        ) : (
          <p className="section-label" style={{ margin: 0 }}>
            {t("review.yourPhoto")}
          </p>
        )}
        {(bp !== "phone" || photoOpen) && (
          <div className="preview-frame">
            <img src={state.photoUrl} alt={t("scan.previewAlt")} />
            {state.photoSize && (
              <span className="preview-size-chip">
                {state.photoSize.width} × {state.photoSize.height}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  ) : null;

  const listPanel = (
    <>
      {extract.message && (
        <div className="warning-banner" role="status">
          <AlertIcon size={22} />
          <span>{t("review.readAgain")}</span>
        </div>
      )}

      {warnings.includes("low_resolution") && extract.legibility === "clear" && (
        <div className="info-note" role="status">
          <InfoIcon size={20} />
          <span>{t("review.note.lowResolution")}</span>
        </div>
      )}
      {warnings.includes("low_resolution") && extract.legibility !== "clear" && (
        <div className="warning-banner" role="status">
          <AlertIcon size={22} />
          <span>{t("review.warning.lowResolution")}</span>
        </div>
      )}
      {warnings.includes("partial_legibility") && (
        <div className="warning-banner" role="status">
          <AlertIcon size={22} />
          <span>{t("review.warning.partialLegibility")}</span>
        </div>
      )}
      {warnings.includes("readers_disagree") && (
        <div className="warning-banner" role="status">
          <AlertIcon size={22} />
          <span>{t("review.warning.readersDisagree")}</span>
        </div>
      )}

      <div className="card" style={{ padding: "8px 8px 12px" }}>
        {items.length === 0 && (
          <p className="empty-state" style={{ padding: "16px 8px" }}>
            {t("review.emptyList")}
          </p>
        )}
        {items.map((item, i) => (
          <div
            className={`review-item${i === lastAdded ? " review-item--new" : ""}`}
            key={`${item.name}-${i}`}
            style={{ animationDelay: lastAdded === -1 ? `${Math.min(i * 45, 400)}ms` : undefined }}
          >
            <input
              className="ingredient-edit"
              type="text"
              value={item.name}
              aria-label={item.name}
              onChange={(e) => editItem(i, e.target.value)}
            />
            {item.flags?.includes("check") && (
              <span className="badge-check">
                <AlertIcon size={13} />
                {t("review.checkThis")}
              </span>
            )}
            <button
              type="button"
              className="icon-btn"
              aria-label={t("review.moveUp")}
              onClick={() => moveUp(i)}
              disabled={i === 0}
            >
              <ArrowUpIcon size={18} />
            </button>
            <button
              type="button"
              className="icon-btn icon-btn--danger"
              aria-label={t("review.removeItem")}
              onClick={() => removeItem(i)}
            >
              <CloseIcon size={18} />
            </button>
          </div>
        ))}

        <div className="review-item">
          <input
            className="ingredient-edit"
            type="text"
            placeholder={t("review.addIngredient")}
            value={newItem}
            onChange={(e) => setNewItem(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") addItem();
            }}
          />
          <button
            type="button"
            className="icon-btn"
            aria-label={t("review.add")}
            onClick={addItem}
            disabled={!newItem.trim()}
          >
            <PlusIcon size={20} />
          </button>
        </div>
      </div>

      {(statements.contains || statements.may_contain) && (
        <div className="stack" style={{ gap: "10px" }}>
          {statements.contains && (
            <div className="label-quote">
              <strong>
                {t("review.printedOnLabel")} · {t("review.contains")}
              </strong>
              {statements.contains}
            </div>
          )}
          {statements.may_contain && (
            <div className="label-quote">
              <strong>
                {t("review.printedOnLabel")} · {t("review.mayContain")}
              </strong>
              {statements.may_contain}
            </div>
          )}
        </div>
      )}

      <label className="confirm-row card" style={{ cursor: "pointer", alignItems: "center" }}>
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => setChecked(e.target.checked)}
        />
        <span style={{ fontWeight: 600, fontSize: "0.95rem" }}>
          {t("review.confirmCheck")}
        </span>
      </label>

      {phase.kind === "idle" && (
        <>
          <button
            type="button"
            className="btn btn--primary btn--block"
            disabled={!checked || items.length === 0}
            onClick={() => void analyse()}
          >
            {t("review.analyse")}
          </button>

          <button type="button" className="btn btn--secondary btn--block" onClick={retake}>
            <ScanIcon size={18} />
            {t("review.scanAgain")}
          </button>
        </>
      )}

      {phase.kind === "analysing" && (
        <div className="card" role="status" aria-live="polite">
          <div className="stack" style={{ gap: "12px" }}>
            <div className="step-row step-row--active">
              <span className="step-dot step-dot--active" />
              <span>
                {phase.step === 0
                  ? t("review.progress.checking", { count: items.length })
                  : t("review.progress.checkingDone")}
              </span>
            </div>
            <div className={`step-row ${phase.step >= 1 ? "step-row--active" : ""}`}>
              <span className={`step-dot${phase.step >= 1 ? " step-dot--active" : ""}`} />
              <span>{t("review.progress.writing")}</span>
            </div>
            <div className="progress-track" role="progressbar" aria-valuenow={phase.step === 0 ? 50 : 90} aria-valuemin={0} aria-valuemax={100}>
              <div className="progress-bar" style={{ width: `${phase.step === 0 ? 50 : 90}%` }} />
            </div>
            <button
              type="button"
              className="btn btn--secondary btn--block"
              onClick={() => {
                abortRef.current?.abort();
                setPhase({ kind: "idle" });
              }}
            >
              <CloseIcon size={18} />
              {t("scan.cancel")}
            </button>
          </div>
        </div>
      )}

      {phase.kind === "error" && (
        <div className="card" style={{ border: "1.5px solid #c76a6a" }} role="alert">
          <div style={{ display: "flex", gap: "12px", alignItems: "flex-start" }}>
            <span style={{ color: "#9b3737", flexShrink: 0 }}>
              <AlertIcon size={26} />
            </span>
            <div className="stack" style={{ gap: "10px", flex: 1 }}>
              <p style={{ margin: 0, fontWeight: 600 }}>{t("review.analyseError")}</p>
              <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="btn btn--primary btn--small"
                  onClick={() => void analyse()}
                >
                  {t("review.retry")}
                </button>
                <button
                  type="button"
                  className="btn btn--secondary btn--small"
                  onClick={retake}
                >
                  {t("review.scanAgain")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );

  // B2 retake gate: bad reads get a prominent card before the editor
  const gateCard = showGate ? (
    <div className="card retake-gate rise-in" role="alert">
      <div className="stack" style={{ gap: "12px" }}>
        <div style={{ display: "flex", gap: "12px", alignItems: "flex-start" }}>
          <span style={{ color: "#8a6216", flexShrink: 0 }}>
            <AlertIcon size={28} />
          </span>
          <p style={{ margin: 0, fontWeight: 600 }}>{t("review.gate.title")}</p>
        </div>
        <p className="muted" style={{ margin: 0 }}>
          {t("review.gate.body")}
        </p>
        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
          <button type="button" className="btn btn--primary btn--small" onClick={retake}>
            <CameraIcon size={18} />
            {t("review.gate.retake")}
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--small"
            onClick={() => setGateDismissed(true)}
          >
            {t("review.gate.checkMyself")}
          </button>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <AppShell>
      <div className="app-shell">
        <h1 className="rise-in">{t("review.title")}</h1>
        <p className="muted rise-in" style={{ margin: 0 }}>
          {t("review.intro")} · {t("review.itemsCount", { count: items.length })}
        </p>

        {gateCard}

        {!showGate && (
          <>
            {bp === "desktop" ? (
              <div className="review-2col">
                <div className="review-photo-panel">{photoPanel}</div>
                <div className="stack" style={{ gap: "14px" }}>
                  {listPanel}
                </div>
              </div>
            ) : (
              <div className="stack" style={{ gap: "14px" }}>
                {photoPanel}
                {listPanel}
              </div>
            )}
          </>
        )}

        <DisclaimerFooter />
      </div>
    </AppShell>
  );
}
