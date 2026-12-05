import { sourceLabel } from "../sources";
import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useLang } from "../i18n/LangContext";
import { AppShell } from "../components/AppShell";
import { VerdictReveal } from "../components/VerdictReveal";
import {
  ChevronDownIcon,
  ChevronRightIcon,
  ScanIcon,
  HeartIcon,
} from "../components/Icons";
import { useScan } from "../scanContext";
import { raiseScanMissingNotice } from "../scanMissing";
import { allergenName } from "../allergenNames";
import { useBreakpoint } from "../hooks/useBreakpoint";
import { groupIngredients, type AnalyzedIngredient } from "../types";
import { getProfile } from "../storage";
import { markSaved, toHistoryEntry, addHistory } from "../history";
import type { HistoryEntry } from "../history";

type Tab = "ingredients" | "why" | "tips";

/**
 * Result screen. Live mode reads state.analysis (in-memory); read-only
 * mode reopens a saved history entry.
 */
export function Result({ entry }: { entry?: HistoryEntry }) {
  const { t, lang } = useLang();
  const navigate = useNavigate();
  const bp = useBreakpoint();
  const { state, reset } = useScan();

  // read-only mode from a history entry
  const fromHistory = entry ? historyToResponse(entry) : null;
  const live = state.analysis;
  const response = live ?? fromHistory;
  const isReadOnly = Boolean(fromHistory);

  const [tab, setTab] = useState<Tab>("ingredients");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [fineOpen, setFineOpen] = useState(false);
  const [unknownOpen, setUnknownOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [productName, setProductName] = useState(entry?.productName ?? "");
  const [saved, setSaved] = useState(Boolean(entry?.saved));
  const [accordionOpen, setAccordionOpen] = useState(false);

  // No analysis (e.g. direct navigation or refresh): the scan state is
  // intentionally in-memory only, so redirect to /scan declaratively -
  // never navigate() during render, never a blank page. All hooks run
  // before this return. (Read-only history entries render normally.)
  if (!response) {
    raiseScanMissingNotice();
    return <Navigate to="/scan" replace />;
  }

  const groups = groupIngredients(response.ingredients);
  const historyEntryId = entry?.id;

  const saveProduct = () => {
    if (live) {
      const newEntry = toHistoryEntry(live, {
        mode: state.extract?.mode ?? "skincare",
        chips: getProfile(),
        lang,
        productName: productName.trim() || undefined,
      });
      newEntry.saved = true;
      // the auto-history entry for this scan is the newest one; mark it
      const existing = addHistory(newEntry);
      void existing;
      setSaved(true);
    } else if (historyEntryId) {
      markSaved(historyEntryId, productName.trim() || undefined);
      setSaved(true);
    }
    setSaveOpen(false);
  };

  const scanAnother = () => {
    reset();
    navigate("/scan");
  };

  const tabs: { id: Tab; labelKey: string }[] = [
    { id: "ingredients", labelKey: "result.tab.ingredients" },
    { id: "why", labelKey: "result.tab.why" },
    { id: "tips", labelKey: "result.tab.tips" },
  ];

  const heroCard = (
    <div aria-live="polite">
      <VerdictReveal
        verdict={response.verdict}
        headline={response.headline}
        reasons={response.reasons}
      />
      {!isReadOnly && (
        <div className="stack" style={{ gap: "12px", marginTop: "16px" }}>
          {saved ? (
            <div className="info-note" role="status">
              <HeartIcon size={20} />
              <span>{t("result.savedNote")}</span>
            </div>
          ) : saveOpen ? (
            <div className="card stack" style={{ gap: "10px" }}>
              <label className="stack" style={{ gap: "6px" }}>
                <span className="section-label" style={{ margin: 0 }}>
                  {t("result.productName")}
                </span>
                <input
                  className="ingredient-edit"
                  type="text"
                  value={productName}
                  placeholder={t("result.productNamePlaceholder")}
                  onChange={(e) => setProductName(e.target.value)}
                  maxLength={80}
                />
              </label>
              <div style={{ display: "flex", gap: "10px" }}>
                <button type="button" className="btn btn--primary btn--small" onClick={saveProduct}>
                  {t("result.saveConfirm")}
                </button>
                <button
                  type="button"
                  className="btn btn--secondary btn--small"
                  onClick={() => setSaveOpen(false)}
                >
                  {t("result.saveCancel")}
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              className="btn btn--secondary btn--block"
              onClick={() => setSaveOpen(true)}
            >
              <HeartIcon size={18} />
              {t("result.saveProduct")}
            </button>
          )}
          <button type="button" className="btn btn--primary btn--block" onClick={scanAnother}>
            <ScanIcon size={20} />
            {t("result.scanAnother")}
          </button>
        </div>
      )}
      {isReadOnly && (
        <button type="button" className="btn btn--secondary btn--block" style={{ marginTop: 16 }} onClick={scanAnother}>
          <ScanIcon size={20} />
          {t("result.scanAnother")}
        </button>
      )}
    </div>
  );

  const content = (
    <div className="card stack" style={{ gap: "0" }}>
      <div className="result-tabs" role="tablist" aria-label={t("result.title")}>
        {tabs.map(({ id, labelKey }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={`result-tab${tab === id ? " result-tab--on" : ""}`}
            onClick={() => setTab(id)}
          >
            {t(labelKey)}
          </button>
        ))}
      </div>

      <div className="result-tab-body" role="tabpanel">
        {tab === "ingredients" && (
          <IngredientList
            groups={groups}
            expanded={expanded}
            setExpanded={setExpanded}
            fineOpen={fineOpen}
            setFineOpen={setFineOpen}
            unknownOpen={unknownOpen}
            setUnknownOpen={setUnknownOpen}
            t={t}
          />
        )}
        {tab === "why" && <WhyTab response={response} t={t} lang={lang} />}
        {tab === "tips" && <TipsTab response={response} t={t} open={accordionOpen} setOpen={setAccordionOpen} />}
      </div>
    </div>
  );

  return (
    <AppShell>
      <div className="app-shell">
        <h1 className="rise-in">{t("result.title")}</h1>

        {bp === "desktop" ? (
          <div className="layout-2col layout-2col--result">
            <div className="result-hero-panel">{heroCard}</div>
            {content}
          </div>
        ) : (
          <>
            {heroCard}
            {content}
          </>
        )}

        <p className="footnote" role="note">
          {response.disclaimer}
        </p>
      </div>
    </AppShell>
  );
}

// ---------- Ingredients tab ----------


function IngredientRow({
  ing,
  expanded,
  onToggle,
  t,
  hideNoInfo,
}: {
  ing: AnalyzedIngredient;
  expanded: boolean;
  onToggle: () => void;
  t: (k: string) => string;
  hideNoInfo?: boolean;
}) {
  const summary =
    ing.what_it_does || (hideNoInfo ? "" : t("result.noInfo"));
  return (
    <div className={`result-row${expanded ? " result-row--open" : ""}`}>
      <button
        type="button"
        className="result-row-head"
        aria-expanded={expanded}
        onClick={onToggle}
      >
        <span className="status-dot status-dot--${ing.status}" aria-hidden="true" />
        <span className="result-row-name">{ing.canonicalName ?? ing.printedName}</span>
        {expanded ? <ChevronDownIcon size={18} /> : <ChevronRightIcon size={18} />}
      </button>

      {!expanded && (
        <p className="result-row-line">
          {summary}
          {ing.why_for_you && (
            <span className="result-row-why"> {ing.why_for_you}</span>
          )}
        </p>
      )}

      {expanded && (
        <div className="result-row-detail stack" style={{ gap: "8px" }}>
          {summary && <p style={{ margin: 0 }}>{summary}</p>}
          {ing.why_for_you && (
            <p className="result-row-why" style={{ margin: 0 }}>
              {ing.why_for_you}
            </p>
          )}
          {ing.good_sign && (
            <span className="good-sign">
              <HeartIcon size={14} />
              {t("result.goodSign")}
            </span>
          )}
          {ing.note && <p className="result-note" style={{ margin: 0 }}>{ing.note}</p>}
          {ing.source.type === "ai_generated" ? (
            <p className="ai-note">{t("result.aiNote")}</p>
          ) : (
            ing.source.links.length > 0 && (
              <div className="source-links stack" style={{ gap: "4px" }}>
                <span className="section-label" style={{ margin: 0 }}>
                  {t("result.sources")}
                </span>
                {ing.source.links.map((url) => (
                  <a key={url} href={url} target="_blank" rel="noopener noreferrer">
                    {sourceLabel(url)}
                  </a>
                ))}
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
}

function IngredientList({
  groups,
  expanded,
  setExpanded,
  fineOpen,
  setFineOpen,
  unknownOpen,
  setUnknownOpen,
  t,
}: {
  groups: ReturnType<typeof groupIngredients>;
  expanded: string | null;
  setExpanded: (name: string | null) => void;
  fineOpen: boolean;
  setFineOpen: (open: boolean) => void;
  unknownOpen: boolean;
  setUnknownOpen: (open: boolean) => void;
  t: (k: string) => string;
}) {
  // paginate very long "Looks fine" groups: first 30 + expand-all
  const FINE_PAGE = 30;
  const visibleFine = fineOpen ? groups.fine : groups.fine.slice(0, FINE_PAGE);

  return (
    <div className="stack" style={{ gap: "16px" }}>
      {groups.attention.length > 0 && (
        <section>
          <GroupHeading label={t("result.group.attention")} count={groups.attention.length} />
          <div className="stack" style={{ gap: "8px", marginTop: "8px" }}>
            {groups.attention.map((ing) => (
              <IngredientRow
                key={ing.printedName}
                ing={ing}
                expanded={expanded === ing.printedName}
                onToggle={() =>
                  setExpanded(expanded === ing.printedName ? null : ing.printedName)
                }
                t={t}
              />
            ))}
          </div>
        </section>
      )}

      {groups.fine.length > 0 && (
        <section>
          <button
            type="button"
            className="fine-toggle"
            aria-expanded={fineOpen}
            onClick={() => setFineOpen(!fineOpen)}
          >
            <span className="group-heading">
              <span className="status-dot status-dot--ok" aria-hidden="true" />
              {t("result.group.fine")} ({groups.fine.length})
            </span>
            <ChevronDownIcon size={18} />
          </button>
          {fineOpen && (
            <div className="stack" style={{ gap: "8px", marginTop: "8px" }}>
              {visibleFine.map((ing) => (
                <IngredientRow
                  key={ing.printedName}
                  ing={ing}
                  expanded={expanded === ing.printedName}
                  onToggle={() =>
                    setExpanded(expanded === ing.printedName ? null : ing.printedName)
                  }
                  t={t}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {groups.unknown.length > 0 && (
        <section>
          <button
            type="button"
            className="fine-toggle"
            aria-expanded={unknownOpen}
            onClick={() => setUnknownOpen(!unknownOpen)}
          >
            <span className="group-heading">
              <span className="status-dot status-dot--unknown" aria-hidden="true" />
              {t("result.group.unknown")} ({groups.unknown.length})
            </span>
            <ChevronDownIcon size={18} />
          </button>
          {unknownOpen && (
            <div className="stack" style={{ gap: "8px", marginTop: "8px" }}>
              <p className="muted" style={{ margin: 0, fontSize: "0.82rem" }}>
                {t("result.group.unknownNote")}
              </p>
              {groups.unknown.map((ing) => (
                <IngredientRow
                  key={ing.printedName}
                  ing={ing}
                  expanded={expanded === ing.printedName}
                  onToggle={() =>
                    setExpanded(expanded === ing.printedName ? null : ing.printedName)
                  }
                  t={t}
                  hideNoInfo
                />
              ))}
            </div>
          )}
        </section>
      )}

      {groups.attention.length === 0 &&
        groups.unknown.length === 0 &&
        groups.fine.length === 0 && (
          <p className="empty-state">{t("result.emptyList")}</p>
        )}
    </div>
  );
}

function GroupHeading({ label, count }: { label: string; count: number }) {
  return (
    <h2 className="group-heading group-heading--static">
      <span className="status-dot status-dot--caution" aria-hidden="true" />
      {label} ({count})
    </h2>
  );
}

// ---------- Why tab ----------

function WhyTab({
  response,
  t,
  lang,
}: {
  response: ReturnType<typeof historyToResponse> | import("../types").AnalyzeResponse;
  t: (k: string) => string;
  lang: string;
}) {
  const allergenLang = lang === "ms" ? "ms" : "en";
  return (
    <div className="stack" style={{ gap: "16px" }}>
      <section>
        <h2 className="section-label">{t("result.why.title")}</h2>
        <div className="stack" style={{ gap: "8px", marginTop: "8px" }}>
          {response.reasons.length === 0 && (
            <p className="muted" style={{ margin: 0 }}>
              {t("result.why.noMatches")}
            </p>
          )}
          {response.reasons.map((r) => (
            <p key={r} style={{ margin: 0 }}>
              {r}
            </p>
          ))}
        </div>
      </section>

      {response.allergens.detected.length > 0 && (
        <section>
          <h2 className="section-label">{t("result.allergens.detected")}</h2>
          <div className="chip-row" style={{ marginTop: "8px" }}>
            {response.allergens.detected.map((key) => (
              <span key={key} className="chip" style={{ cursor: "default" }}>
                {allergenName(key, allergenLang)}
              </span>
            ))}
          </div>
        </section>
      )}

      {response.allergens.possible.length > 0 && (
        <section>
          <h2 className="section-label">{t("result.allergens.possible")}</h2>
          <div className="stack" style={{ gap: "6px", marginTop: "8px" }}>
            {response.allergens.possible.map((p) => (
              <p key={p.key} className="muted" style={{ margin: 0 }}>
                {allergenName(p.key, allergenLang)}: {t("result.allergens.seenInText")}
              </p>
            ))}
          </div>
        </section>
      )}

      {response.allergens.label_statement && (
        <section>
          <div className="label-quote">
            <strong>{t("review.printedOnLabel")}</strong>
            {response.allergens.label_statement}
          </div>
        </section>
      )}

      {response.notes.length > 0 && (
        <section>
          <h2 className="section-label">{t("result.notes")}</h2>
          <ul className="stack" style={{ gap: "6px", marginTop: "8px", paddingLeft: "18px", margin: "8px 0 0 18px" }}>
            {response.notes.map((n) => (
              <li key={n} className="muted" style={{ margin: 0 }}>
                {n}
              </li>
            ))}
          </ul>
        </section>
      )}
      {/* lang is referenced so BM/EN re-render on toggle */}
      <span hidden>{lang}</span>
    </div>
  );
}

// ---------- Tips tab ----------

function TipsTab({
  response,
  t,
  open,
  setOpen,
}: {
  response: ReturnType<typeof historyToResponse> | import("../types").AnalyzeResponse;
  t: (k: string) => string;
  open: boolean;
  setOpen: (open: boolean) => void;
}) {
  return (
    <div className="stack" style={{ gap: "16px" }}>
      {response.if_you_still_buy.length > 0 && (
        <section>
          <button
            type="button"
            className="fine-toggle"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            <span style={{ fontWeight: 600 }}>{t("result.stillBuy")}</span>
            <ChevronDownIcon size={18} />
          </button>
          {open && (
            <ul className="stack" style={{ gap: "6px", marginTop: "8px", paddingLeft: "18px", margin: "8px 0 0 18px" }}>
              {response.if_you_still_buy.map((s) => (
                <li key={s} style={{ margin: 0 }}>
                  {s}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {response.tips.length > 0 && (
        <section>
          <h2 className="section-label">{t("result.tips")}</h2>
          <ul className="stack" style={{ gap: "6px", marginTop: "8px", paddingLeft: "18px", margin: "8px 0 0 18px" }}>
            {response.tips.map((tip) => (
              <li key={tip} style={{ margin: 0 }}>
                {tip}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** Convert a saved history entry back to a read-only result shape. */
function historyToResponse(entry: HistoryEntry): import("../types").AnalyzeResponse {
  return {
    verdict: entry.verdict,
    headline: entry.headline,
    reasons: entry.reasons,
    ingredients: entry.ingredients.map((i) => ({
      name: i.name,
      printedName: i.name,
      canonicalName: i.name,
      status: i.status,
      what_it_does: i.text,
      why_for_you: "",
      source: { type: "curated", links: [] },
    })),
    allergens: entry.allergens,
    notes: [],
    if_you_still_buy: [],
    tips: [],
    disclaimer: entry.lang === "ms"
      ? "Bukan nasihat perubatan. Rujuk doktor atau ahli farmasi anda sebelum mengubah apa yang anda guna atau makan."
      : "Not medical advice. Check with your doctor or pharmacist before changing what you use or eat.",
  };
}
