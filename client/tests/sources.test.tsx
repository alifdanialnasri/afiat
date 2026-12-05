import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { App } from "../src/App";
import { LangProvider } from "../src/i18n/LangContext";
import { ScanProvider } from "../src/scanContext";
import { SOURCE_GROUPS, sourceLabel } from "../src/sources";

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

describe("sources and credits", () => {
  it("renders the page with every source as an external link", () => {
    renderAt("/sources");
    expect(screen.getByRole("heading", { name: "Sources and credits" })).toBeTruthy();
    for (const group of SOURCE_GROUPS) {
      for (const item of group.items) {
        const link = screen.getByRole("link", { name: item.name }) as HTMLAnchorElement;
        expect(link.href).toBe(item.url);
        expect(link.rel).toContain("noopener");
      }
    }
    expect(screen.getByText(/Open Database Licence/)).toBeTruthy();
  });

  it("every source link is https and none are medicine databases", () => {
    const all = SOURCE_GROUPS.flatMap((g) => g.items);
    for (const item of all) expect(item.url.startsWith("https://")).toBe(true);
    expect(all.some((i) => /drugs\.com|dailymed|openfda|rxnav/i.test(i.url))).toBe(false);
  });

  it("labels result links with a readable name", () => {
    expect(sourceLabel("https://pubchem.ncbi.nlm.nih.gov/#query=Water")).toBe("PubChem");
    expect(sourceLabel("https://world.openfoodfacts.org/ingredients")).toBe("Open Food Facts");
    expect(sourceLabel("https://www.example.org/x")).toBe("example.org");
  });
});
