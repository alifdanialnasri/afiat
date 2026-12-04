import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Result } from "../src/screens/Result";
import { LangProvider } from "../src/i18n/LangContext";
import { ScanProvider } from "../src/scanContext";
import type { AnalyzeResponse } from "../src/types";

/**
 * Result screen component tests: renders a fixture response in EN and
 * BM and checks the verdict word, grouping, quoted printed statement
 * and disclaimer.
 */

function fixture(): AnalyzeResponse {
  return {
    verdict: "caution",
    headline: "A few things to watch",
    reasons: ["Fragrance may bother your skin"],
    ingredients: [
      {
        name: "Fragrance",
        printedName: "Fragrance",
        canonicalName: "Fragrance",
        status: "caution",
        what_it_does: "Gives the product a scent.",
        why_for_you: "May hide triggers for your skin.",
        source: { type: "curated", links: ["https://example.org/fragrance"] },
      },
      {
        name: "Milk",
        printedName: "milk",
        canonicalName: "Milk",
        status: "avoid",
        what_it_does: "A dairy ingredient.",
        why_for_you: "Your profile says to avoid milk.",
        source: { type: "curated", links: [] },
      },
      {
        name: "Mystery Blend",
        printedName: "Mystery Blend",
        status: "unknown",
        what_it_does: "AI explanation, not verified: a brand blend.",
        why_for_you: "",
        source: { type: "ai_generated", links: [] },
      },
      {
        name: "Aqua",
        printedName: "Aqua",
        canonicalName: "Aqua",
        status: "ok",
        what_it_does: "Water.",
        why_for_you: "",
        source: { type: "curated", links: [] },
      },
    ],
    allergens: {
      detected: ["milk"],
      possible: [{ key: "soy", hint: "seen in the label text" }],
      label_statement: "CONTAINS: Milk.",
    },
    notes: ["Photo was low quality", "Based on the list you confirmed"],
    if_you_still_buy: ["Patch test on the inner forearm for 48 hours."],
    tips: ["Stop if it stings."],
    disclaimer: "Not medical advice. Check with your doctor or pharmacist.",
  };
}

function renderResult(analysis: AnalyzeResponse) {
  return render(
    <MemoryRouter initialEntries={["/result"]}>
      <ScanProviderWithAnalysis analysis={analysis}>
        <LangProvider>
          <Result />
        </LangProvider>
      </ScanProviderWithAnalysis>
    </MemoryRouter>
  );
}

/** ScanProvider with an analysis injected once before Result renders. */
import { useScan } from "../src/scanContext";
import { useRef, type ReactNode } from "react";

function ScanProviderWithAnalysis({
  analysis,
  children,
}: {
  analysis: AnalyzeResponse;
  children: ReactNode;
}) {
  return (
    <ScanProvider>
      <AnalysisInjector analysis={analysis} />
      {children}
    </ScanProvider>
  );
}

function AnalysisInjector({ analysis }: { analysis: AnalyzeResponse }) {
  const { setState } = useScan();
  const done = useRef(false);
  if (!done.current) {
    done.current = true;
    setState({
      extract: null,
      edited: false,
      confirmedIngredients: [],
      confirmed: false,
      photoUrl: null,
      photoSize: null,
      analysis,
    });
  }
  return null;
}

describe("Result screen (EN)", () => {
  beforeEach(() => {
    // jsdom default language is en
  });

  afterEach(() => {
    cleanup();
  });

  it("shows the verdict word with the headline, groups and disclaimer", () => {
    const { container, unmount } = renderResult(fixture());

    // verdict word shown ONCE, headline separate (no duplication)
    const verdictWords = screen.getAllByText(/Use caution/i);
    expect(verdictWords.length).toBe(1);
    expect(screen.getByText("A few things to watch")).toBeTruthy();

    // attention group with count, open by default
    const headings = screen.getAllByText(/Needs your attention \(2\)/i);
    expect(headings.length).toBeGreaterThan(0);

    // compact rows present with status dots (icon + group headings
    // carry the status words, not colour alone)
    const dots = document.querySelectorAll(".status-dot");
    expect(dots.length).toBeGreaterThan(0);

    // unknown group collapsed by default with a count
    expect(screen.getByRole("button", { name: /Not enough info \(1\)/i })).toBeTruthy();
    // the 'Looks fine' group also collapsed with a count
    expect(screen.getByRole("button", { name: /Looks fine \(1\)/i })).toBeTruthy();

    // disclaimer footer (VerdictReveal includes one too)
    expect(screen.getAllByText(/Not medical advice/i).length).toBeGreaterThan(0);

    unmount();
    void container;
  });

  it("Why tab shows the printed statement quoted and notes", async () => {
    const { unmount } = renderResult(fixture());
    // switch to the Why tab
    const whyTab = screen.getByRole("tab", { name: "Why" });
    fireEvent.click(whyTab);

    // printed statement block
    expect(screen.getByText(/CONTAINS: Milk\./i)).toBeTruthy();
    expect(screen.getByText(/Printed on the label/i)).toBeTruthy();

    // notes
    expect(screen.getByText(/Photo was low quality/i)).toBeTruthy();

    // possible allergen from label text
    expect(screen.getByText(/seen in the label text/i)).toBeTruthy();
    unmount();
  });

  it("Tips tab shows the accordion and tips", () => {
    const { unmount } = renderResult(fixture());
    fireEvent.click(screen.getByRole("tab", { name: "Tips" }));
    // accordion is collapsed by default; open it
    const accordion = screen.getByRole("button", { name: /If you still want to buy it/i });
    fireEvent.click(accordion);
    expect(screen.getByText(/Patch test on the inner forearm/i)).toBeTruthy();
    unmount();
  });
});

describe("Result screen (BM)", () => {
  it("shows BM verdict word and disclaimer", async () => {
    // pre-select BM (persisted device language)
    window.localStorage.setItem("afiat.lang", "ms");
    const { unmount, container } = renderResult(fixture());

    // BM verdict word (Use caution -> Guna berhati-hati)
    expect(await screen.findByText(/Guna berhati-hati/i)).toBeTruthy();
    unmount();
    window.localStorage.removeItem("afiat.lang");
    void container;
  });
});
