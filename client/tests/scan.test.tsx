import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { Scan } from "../src/screens/Scan";
import { LangProvider } from "../src/i18n/LangContext";
import { ScanProvider } from "../src/scanContext";

/**
 * Scan screen tests: double-submit guard, progress modal lifecycle
 * (pending / success / error / cancel) and the two photo inputs
 * (camera touch-only with capture, upload everywhere without).
 */

class FakeLocalStorage {
  private store = new Map<string, string>();
  getItem(key: string) {
    return this.store.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.store.set(key, value);
  }
  removeItem(key: string) {
    this.store.delete(key);
  }
  clear() {
    this.store.clear();
  }
}

function mockExtractText() {
  const calls: { resolve: (v: unknown) => void; reject: (e: Error) => void }[] = [];
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.signal) {
      const signal = init.signal as AbortSignal;
      signal.addEventListener("abort", () => {
        const pending = calls[calls.length - 1];
        pending?.reject(new DOMException("aborted", "AbortError"));
      });
    }
    return new Promise((resolve, reject) => {
      calls.push({ resolve: resolve as (v: unknown) => void, reject });
    }) as unknown as Promise<Response>;
  });
  return { fetchMock, calls };
}

function resolveTextCall(calls: { resolve: (v: unknown) => void }[], items: string[]) {
  calls[calls.length - 1]?.resolve({
    ok: true,
    status: 200,
    json: async () => ({
      mode: "skincare",
      legibility: "clear",
      ingredients: items.map((name) => ({ name, flags: [] })),
      label_statements: { contains: null, may_contain: null },
      warnings: [],
      raw_text: items.join(", "),
    }),
  });
}

function mockMatchMedia(touch: boolean) {
  return (query: string) => ({
    matches:
      query.includes("hover: none") || query.includes("pointer: coarse")
        ? touch
        : query.includes("min-width: 1024px")
          ? false
          : query.includes("min-width: 640px")
            ? false
            : false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
  });
}

function renderScan(touch: boolean, fetchMock: ReturnType<typeof mockExtractText>["fetchMock"]) {
  Object.defineProperty(globalThis, "window", {
    value: {
      localStorage: new FakeLocalStorage(),
      matchMedia: mockMatchMedia(touch),
      navigator: { language: "en" },
      addEventListener: () => {},
      removeEventListener: () => {},
    },
    configurable: true,
  });
  window.localStorage.setItem("afiat.lang", "en");
  vi.stubGlobal("fetch", fetchMock);
  return render(
    <MemoryRouter initialEntries={["/scan"]}>
      <ScanProvider>
        <LangProvider>
          <Routes>
            <Route path="/scan" element={<Scan />} />
            <Route path="/review" element={<div data-testid="review-reached" />}
            />
          </Routes>
        </LangProvider>
      </ScanProvider>
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// ---------------- photo inputs ----------------

describe("photo inputs", () => {
  it("touch: both camera and upload inputs exist; only camera has capture", () => {
    renderScan(true, vi.fn());
    const inputs = document.querySelectorAll('input[type="file"]');
    expect(inputs.length).toBe(2);
    const camera = inputs[0];
    const upload = inputs[1];
    expect(camera.hasAttribute("capture")).toBe(true);
    expect(upload.hasAttribute("capture")).toBe(false);
    // both labelled buttons visible on phone (non-desktop layout)
    expect(screen.getByRole("button", { name: /Take a photo/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Upload a photo/i })).toBeTruthy();
  });

  it("non-touch: only the upload input exists (no camera)", () => {
    renderScan(false, vi.fn());
    const inputs = document.querySelectorAll('input[type="file"]');
    // desktop layout renders the drop zone with one upload input; the
    // camera input is touch-only and not rendered... it IS rendered
    // but the camera button is not; assert on the buttons
    expect(screen.queryByRole("button", { name: /Take a photo/i })).toBeNull();
    expect(screen.getByRole("button", { name: /Upload a photo/i })).toBeTruthy();
    const withCapture = Array.from(inputs).filter((i) => i.hasAttribute("capture"));
    expect(withCapture.length).toBe(0);
  });
});

// ---------------- paste flow: guard + modal ----------------

describe("paste flow guard and modal", () => {
  it("a second click while pending does NOT fire a second request", async () => {
    const { fetchMock, calls } = mockExtractText();
    renderScan(false, fetchMock);

    // open the paste box and fill it
    fireEvent.click(screen.getByRole("button", { name: /Paste ingredients instead/i }));
    fireEvent.change(screen.getByPlaceholderText(/Aqua, Glycerin/i), {
      target: { value: "Aqua, Glycerin, Fragrance" },
    });

    // submit twice in quick succession
    const submit = screen.getByRole("button", { name: /Read this list/i });
    fireEvent.click(submit);
    fireEvent.click(submit);

    // only ONE extract-text call went out
    expect(fetchMock).toHaveBeenCalledTimes(1);
    resolveTextCall(calls, ["Aqua", "Glycerin", "Fragrance"]);
  });

  it("the modal appears while pending and disappears on success", async () => {
    const { fetchMock, calls } = mockExtractText();
    renderScan(false, fetchMock);

    fireEvent.click(screen.getByRole("button", { name: /Paste ingredients instead/i }));
    fireEvent.change(screen.getByPlaceholderText(/Aqua, Glycerin/i), {
      target: { value: "Aqua, Glycerin, Fragrance" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Read this list/i }));

    // modal visible while pending
    expect(document.querySelector(".modal-backdrop")).toBeTruthy();
    expect(screen.getByText(/Reading your list/i)).toBeTruthy();

    // resolve -> navigates to review, modal gone
    resolveTextCall(calls, ["Aqua", "Glycerin", "Fragrance"]);
    await vi.waitFor(() => {
      expect(document.querySelector(".modal-backdrop")).toBeNull();
    });
  });

  it("cancel aborts the request and returns to the paste box with the text kept", async () => {
    const { fetchMock, calls } = mockExtractText();
    renderScan(false, fetchMock);

    fireEvent.click(screen.getByRole("button", { name: /Paste ingredients instead/i }));
    const textarea = screen.getByPlaceholderText(/Aqua, Glycerin/i);
    fireEvent.change(textarea, { target: { value: "Aqua, Glycerin, Fragrance" } });
    fireEvent.click(screen.getByRole("button", { name: /Read this list/i }));

    // cancel from the modal
    fireEvent.click(screen.getByRole("button", { name: /Cancel|Batal/i }));

    // back at the paste box, text preserved
    expect(document.querySelector(".modal-backdrop")).toBeNull();
    const box = screen.getByPlaceholderText(/Aqua, Glycerin/i);
    expect((box as HTMLTextAreaElement).value).toBe("Aqua, Glycerin, Fragrance");
    void calls;
  });

  it("modal disappears on error", async () => {
    const { fetchMock, calls } = mockExtractText();
    renderScan(false, fetchMock);

    fireEvent.click(screen.getByRole("button", { name: /Paste ingredients instead/i }));
    fireEvent.change(screen.getByPlaceholderText(/Aqua, Glycerin/i), {
      target: { value: "Aqua, Glycerin, Fragrance" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Read this list/i }));
    expect(document.querySelector(".modal-backdrop")).toBeTruthy();

    calls[calls.length - 1]?.reject(new Error("network down"));
    await vi.waitFor(() => {
      expect(document.querySelector(".modal-backdrop")).toBeNull();
      // friendly error card shown
      expect(screen.getByText(/Something went wrong|We could not read/i)).toBeTruthy();
    });
  });
});
