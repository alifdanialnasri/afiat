import { useState } from "react";
import { useNavigate } from "react-router-dom";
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
} from "../components/Icons";
import { useScan } from "../scanContext";
import { useBreakpoint } from "../hooks/useBreakpoint";
import type { IngredientItem } from "../types";

export function Review() {
  const { t } = useLang();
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

  // No extract result (e.g. direct navigation): back to scan.
  if (!state.extract) {
    navigate("/scan", { replace: true });
    return null;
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

  const warnings = state.extract.warnings;
  const statements = state.extract.label_statements;

  const analyse = () => {
    setState({ ...state, confirmedIngredients: items, confirmed: true });
    navigate("/result");
  };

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
      {state.extract.message && (
        <div className="warning-banner" role="status">
          <AlertIcon size={22} />
          <span>{t("review.readAgain")}</span>
        </div>
      )}

      {warnings.includes("low_resolution") && state.extract.legibility === "clear" && (
        <div className="info-note" role="status">
          <InfoIcon size={20} />
          <span>{t("review.note.lowResolution")}</span>
        </div>
      )}
      {warnings.includes("low_resolution") && state.extract.legibility !== "clear" && (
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

      <button
        type="button"
        className="btn btn--primary btn--block"
        disabled={!checked || items.length === 0}
        onClick={analyse}
      >
        {t("review.analyse")}
      </button>

      <button
        type="button"
        className="btn btn--secondary btn--block"
        onClick={() => {
          reset();
          navigate("/scan");
        }}
      >
        <ScanIcon size={18} />
        {t("review.scanAgain")}
      </button>
    </>
  );

  return (
    <AppShell>
      <div className="app-shell">
        <h1 className="rise-in">{t("review.title")}</h1>
        <p className="muted rise-in" style={{ margin: 0 }}>
          {t("review.intro")} · {t("review.itemsCount", { count: items.length })}
        </p>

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

        <DisclaimerFooter />
      </div>
    </AppShell>
  );
}
