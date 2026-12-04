import { describe, expect, it, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { Review } from "../src/screens/Review";
import { Result } from "../src/screens/Result";
import { Scan } from "../src/screens/Scan";
import { LangProvider } from "../src/i18n/LangContext";
import { ScanProvider } from "../src/scanContext";

/**
 * Regression test: opening /review or /result with no in-memory scan
 * state (direct load or refresh) must redirect to /scan and show the
 * friendly one-time notice - never a blank page, never navigate()
 * during render.
 */

afterEach(() => {
  cleanup();
});

function renderAt(path: string, element: React.ReactNode) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ScanProvider>
        <LangProvider>
          <Routes>
            <Route path="/scan" element={<Scan />} />
            <Route path="/review" element={<Review />} />
            <Route path="/result" element={<Result />} />
            <Route path="*" element={element} />
          </Routes>
        </LangProvider>
      </ScanProvider>
    </MemoryRouter>
  );
}

describe("missing scan state redirect", () => {
  it("Review with empty state redirects to /scan and shows the notice", () => {
    renderAt("/review", <Review />);
    // the Scan screen rendered in place of Review
    expect(screen.getByRole("heading", { name: /scan|imbas/i })).toBeTruthy();
    expect(
      screen.getByText(/wasn't kept|tidak disimpan/i)
    ).toBeTruthy();
  });

  it("Result with empty state redirects to /scan and shows the notice", () => {
    renderAt("/result", <Result />);
    expect(screen.getByRole("heading", { name: /scan|imbas/i })).toBeTruthy();
    expect(
      screen.getByText(/wasn't kept|tidak disimpan/i)
    ).toBeTruthy();
  });

  it("the notice is one-time: a plain Scan visit shows no notice", () => {
    renderAt("/scan", <Scan />);
    expect(
      screen.queryByText(/wasn't kept|tidak disimpan/i)
    ).toBeNull();
  });
});
