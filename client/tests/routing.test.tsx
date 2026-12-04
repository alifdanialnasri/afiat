import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { App } from "../src/App";
import { LangProvider } from "../src/i18n/LangContext";
import { ScanProvider } from "../src/scanContext";
import { setOnboarded, deleteAllData } from "../src/storage";

/**
 * Every app route must render without React Router's "Unexpected
 * Application Error" boundary screen - regression test for the
 * createBrowserRouter "/"-only wrapper bug.
 */

const ROUTES = ["/", "/home", "/scan", "/review", "/history", "/learn", "/profile", "/sensitivities", "/nonsense"];

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ScanProvider>
        <LangProvider>
          <App />
        </LangProvider>
      </ScanProvider>
    </MemoryRouter>
  );
}

describe("app routing", () => {

  it("renders every route without the router error boundary", () => {
    for (const route of ROUTES) {
      deleteAllData();
      setOnboarded(true);
      const { unmount } = renderAt(route);
      expect(document.body.textContent).not.toMatch(/Unexpected Application Error/i);
      expect(screen.queryByText(/404 Not Found/i)).toBeNull();
      unmount();
    }
  });

  it("renders Home, Scan and Profile with real content", () => {
    deleteAllData();
    setOnboarded(true);

    for (const [route, heading] of [
      ["/home", "Scan a label"],
      ["/scan", "Fill the frame"],
      ["/profile", "Delete all my data"],
    ] as const) {
      const { unmount } = renderAt(route);
      expect(screen.getByText(new RegExp(heading, "i"))).toBeTruthy();
      unmount();
    }
  });
});
