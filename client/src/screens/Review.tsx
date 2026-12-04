import { useEffect, useRef, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useLang } from "../i18n/LangContext";
import { AppShell } from "../components/AppShell";
import { DisclaimerFooter } from "../components/DisclaimerFooter";
import {
  AlertIcon,
  InfoIcon,
  CheckCircleIcon,
  CloseIcon,
  ScanIcon,
  ChevronDownIcon,
  CameraIcon,
  PencilIcon,
  SearchIcon,
} from "../components/Icons";
import { useScan } from "../scanContext";
import { raiseScanMissingNotice } from "../scanMissing";
import { useBreakpoint } from "../hooks/useBreakpoint";
import { useReducedMotion } from "../hooks/useReducedMotion";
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
  const reduced = useReducedMotion();
  const { state, setState, reset } = useScan();

  const [items, setItems] = useState<IngredientItem[]>(
    state.extract?.ingredients ?? []
  );
  const [checked, setChecked] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [phase, setPhase] = useState<AnalysePhase>({ kind: "idle" });
  const [gateDismissed, setGateDismissed] = useState(false);
  // editing state: index being inline-edited
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editValue, setEditValue] = useState("");
  const [filter, setFilter] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const modalRef = useRef<HTMLDivElement>(null);

  const extract = state.extract;

  // No extract result (e.g. direct navigation or refresh): the scan
  // state is intentionally in-memory only, so redirect to /scan
  // declaratively - never navigate() during render, never a blank
  // page. All hooks run before this return.
  if (!extract) {
    raiseScanMissingNotice();
    return <Navigate to="/scan" replace />;
  }

  const warnings = extract.warnings;
  const statements = extract.label_statements;

  // ---- analysis ----
  const applyAnalysis = (response: AnalyzeResponse) => {
    setState({
      ...state,
      confirmedIngredients: items,
      confirmed: true,
      analysis: response,
    });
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

  // ---- row editing ----
  const startEdit = (index: number) => {
    setEditingIndex(index);
    setEditValue(items[index].name);
  };

  const commitEdit = () => {
    if (editingIndex === null) return;
    const name = editValue.trim().replace(/\.+$/, "");
    if (name) {
      const next = [...items];
      next[editingIndex] = { ...next[editingIndex], name };
      setItems(next);
      setState({ ...state, edited: true, confirmedIngredients: next });
    }
    setEditingIndex(null);
  };

  const removeItem = (index: number) => {
    const next = items.filter((_, i) => i !== index);
    setItems(next);
    setState({ ...state, edited: true, confirmedIngredients: next });
    setEditingIndex(null);
  };

  const addItem = (name: string) => {
    const clean = name.trim().replace(/\.+$/, "");
    if (!clean) return;
    const next = [...items, { name: clean }];
    setItems(next);
    setState({ ...state, edited: true, confirmedIngredients: next });
  };

  // ---- focus trap for the analysis modal ----
  useEffect(() => {
    if (phase.kind !== "analysing") return;
    const modal = modalRef.current;
    if (!modal) return;
    const focusables = modal.querySelectorAll<HTMLElement>("button, [tabindex]:not([tabindex='-1'])");
    (focusables[0] ?? modal).focus();

    const trap = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || !focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    modal.addEventListener("keydown", trap);
    return () => modal.removeEventListener("keydown", trap);
  }, [phase.kind]);

  // ---- badge: only when warranted ----
  const badgeWarranted =
    warnings.includes("readers_disagree") ||
    (warnings.includes("low_resolution") && extract.legibility !== "clear") ||
    warnings.includes("partial_legibility");

  // ---- filtering ----
  const visibleItems =
    filter.trim().length > 0
      ? items
          .map((item, index) => ({ item, index }))
          .filter(({ item }) =>
            item.name.toLowerCase().includes(filter.trim().toLowerCase())
          )
      : items.map((item, index) => ({ item, index }));
  const showFilter = items.length > 15;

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

  // ---- ingredient list card (compact numbered rows) ----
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

      <div className={`card ingredient-card${!state.photoUrl ? " ingredient-card--centred" : ""}`}>
        {/* header: count chip + helper */}
        <div className="ingredient-card-head">
          <span className="count-chip">
            {t("review.itemsCount", { count: items.length })}
          </span>
          <span className="muted ingredient-card-helper">
            {t("review.checkAgainstLabel")}
          </span>
        </div>

        {showFilter && (
          <div className="ingredient-filter">
            <SearchIcon size={16} />
            <input
              type="text"
              value={filter}
              placeholder={t("review.filterPlaceholder")}
              onChange={(e) => setFilter(e.target.value)}
              aria-label={t("review.filterPlaceholder")}
            />
          </div>
        )}

        <ol className="ingredient-rows">
          {visibleItems.map(({ item, index }) => (
            <li key={`${item.name}-${index}`} className="ingredient-row">
              {editingIndex === index ? (
                <input
                  className="ingredient-edit-input"
                  type="text"
                  value={editValue}
                  autoFocus
                  aria-label={t("review.editAria", { name: item.name })}
                  onChange={(e) => setEditValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") commitEdit();
                    if (e.key === "Escape") setEditingIndex(null);
                  }}
                  onBlur={commitEdit}
                />
              ) : (
                <button
                  type="button"
                  className="ingredient-row-main"
                  onClick={() => startEdit(index)}
                  aria-label={t("review.editAria", { name: item.name })}
                >
                  <span className="ingredient-index">{index + 1}</span>
                  <span className="ingredient-name">{item.name}</span>
                  {badgeWarranted && item.flags?.includes("check") && (
                    <span className="check-dot" title={t("review.checkThis")}>
                      <span className="check-dot-inner" />
                      <span className="check-dot-label">{t("review.checkShort")}</span>
                    </span>
                  )}
                  <span className="ingredient-row-actions">
                    <PencilIcon size={14} />
                  </span>
                </button>
              )}
              {editingIndex === index && (
                <button
                  type="button"
                  className="icon-btn icon-btn--danger"
                  aria-label={t("review.removeItem")}
                  onClick={() => removeItem(index)}
                >
                  <CloseIcon size={16} />
                </button>
              )}
            </li>
          ))}
          {visibleItems.length === 0 && filter && (
            <li className="ingredient-row empty-state" style={{ padding: "12px 8px" }}>
              {t("review.filterEmpty")}
            </li>
          )}
        </ol>

        {/* add ingredient row */}
        <AddIngredientRow onAdd={addItem} t={t} />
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

      {/* confirm card */}
      <button
        type="button"
        className={`confirm-card${checked ? " confirm-card--checked" : ""}`}
        onClick={() => setChecked((c) => !c)}
        aria-pressed={checked}
      >
        <span className="big-checkbox" aria-hidden="true">
          {checked && <CheckCircleIcon size={18} />}
        </span>
        <span className="confirm-card-text">
          <span className="confirm-card-label">{t("review.confirmCheck")}</span>
          <span className="confirm-card-helper">{t("review.confirmHelper")}</span>
        </span>
      </button>

      <button
        type="button"
        className="btn btn--primary btn--block"
        disabled={!checked || items.length === 0}
        onClick={() => void analyse()}
      >
        {t("review.analyse")}
      </button>
      {!checked && items.length > 0 && (
        <p className="muted" style={{ margin: 0, textAlign: "center", fontSize: "0.82rem" }}>
          {t("review.tickToContinue")}
        </p>
      )}

      <button type="button" className="btn btn--secondary btn--block" onClick={retake}>
        <ScanIcon size={18} />
        {t("review.scanAgain")}
      </button>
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

  // analysis modal overlay (B1): centred, focus-trapped, aria-live
  const analyseModal =
    phase.kind === "analysing" ? (
      <div
        className="modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label={t("review.analysingTitle")}
      >
        <div className={`modal-card${reduced ? "" : " rise-in"}`} ref={modalRef} tabIndex={-1}>
          <div className="stack" style={{ gap: "14px" }} aria-live="polite">
            <p className="section-label" style={{ margin: 0 }}>
              {t("review.analysingTitle")}
            </p>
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
      </div>
    ) : null;

  return (
    <AppShell>
      <div className={`app-shell${!state.photoUrl ? " app-shell--centred" : ""}`}>
        <h1 className="rise-in">{t("review.title")}</h1>

        {gateCard}

        {!showGate && (
          <>
            {state.photoUrl && bp === "desktop" ? (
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

        <DisclaimerFooter />
      </div>

      {analyseModal}
    </AppShell>
  );
}

function AddIngredientRow({
  onAdd,
  t,
}: {
  onAdd: (name: string) => void;
  t: (k: string) => string;
}) {
  const [value, setValue] = useState("");
  const add = () => {
    if (value.trim().length < 2) return;
    onAdd(value);
    setValue("");
  };
  return (
    <div className="ingredient-row ingredient-row--add">
      <span className="ingredient-index">+</span>
      <input
        type="text"
        value={value}
        placeholder={t("review.addIngredient")}
        maxLength={80}
        aria-label={t("review.addIngredient")}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") add();
        }}
        onBlur={add}
      />
    </div>
  );
}
