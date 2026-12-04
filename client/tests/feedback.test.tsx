import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { Feedback } from "../src/screens/Feedback";
import { LangProvider } from "../src/i18n/LangContext";
import { ScanProvider } from "../src/scanContext";
import { relativeTime, validateLocally } from "../src/feedback";
import { getPostedCount, incrementPostedCount } from "../src/feedback";

/**
 * Feedback page tests: rating input, form validation, card rendering,
 * empty and error states (EN and BM), and the privacy guarantee that
 * the submit payload never contains profile or history data.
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

function mockFetch(items: unknown[] = [], opts?: { fail?: boolean }) {
  const capture: { lastPayload?: unknown } = {};
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (opts?.fail) {
      return {
        ok: false,
        status: 500,
        json: async () => ({ error: "down" }),
      } as Response;
    }
    if (url.startsWith("/api/feedback?")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          items,
          stats: items.length
            ? { count: items.length, average: 4 }
            : { count: 0, average: 0 },
          nextCursor: undefined,
          configured: true,
        }),
      } as Response;
    }
    if (url === "/api/feedback" && init?.method === "POST") {
      // capture the payload for the privacy assertion
      capture.lastPayload = JSON.parse(String(init.body));
      return {
        ok: true,
        status: 201,
        json: async () => ({
          id: "new1",
          nickname: "Anonymous",
          rating: 5,
          category: "idea",
          message: "posted",
          lang: "en",
          createdAt: new Date().toISOString(),
        }),
      } as Response;
    }
    return { ok: true, status: 200, json: async () => ({}) } as Response;
  });
  (fetchMock as unknown as { capture: typeof capture }).capture = capture;
  return fetchMock;
}

function itemFixture(i: number) {
  return {
    id: `item${i}`,
    nickname: i % 2 === 0 ? "Alia" : "Anonymous",
    rating: 5,
    category: "idea",
    message: `Feedback message number ${i} about the app.`,
    lang: "en",
    createdAt: new Date(Date.now() - (i + 1) * 86400000).toISOString(),
  };
}

beforeEach(() => {
  Object.defineProperty(globalThis, "window", {
    value: { localStorage: new FakeLocalStorage(), matchMedia: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }) },
    configurable: true,
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function renderFeedback(lang = "en") {
  window.localStorage.setItem("afiat.lang", lang);
  return render(
    <MemoryRouter initialEntries={["/feedback"]}>
      <ScanProvider>
        <LangProvider>
          <Routes>
            <Route path="/feedback" element={<Feedback />} />
          </Routes>
        </LangProvider>
      </ScanProvider>
    </MemoryRouter>
  );
}

describe("relativeTime", () => {
  const now = new Date("2026-12-04T12:00:00Z");

  it("formats EN with plural", () => {
    expect(relativeTime(new Date("2026-12-02T12:00:00Z").toISOString(), "en", now)).toBe("2 days ago");
    expect(relativeTime(new Date("2026-12-04T11:30:00Z").toISOString(), "en", now)).toBe("30 minutes ago");
  });

  it("formats BM naturally", () => {
    expect(relativeTime(new Date("2026-12-02T12:00:00Z").toISOString(), "ms", now)).toBe("2 hari lalu");
    expect(relativeTime(new Date("2026-12-04T11:00:00Z").toISOString(), "ms", now)).toBe("1 jam lalu");
  });
});

describe("validateLocally", () => {
  it("rejects short messages and bad ratings", () => {
    expect(validateLocally({ message: "hi", rating: 4 })).toEqual({
      ok: false,
      key: "fb.error.message_too_short",
    });
    expect(validateLocally({ message: "long enough message", rating: 0 })).toEqual({
      ok: false,
      key: "fb.error.rating",
    });
  });

  it("accepts a valid form", () => {
    expect(validateLocally({ message: "a perfectly good message", rating: 5 })).toEqual({ ok: true });
  });
});

describe("Feedback page (EN)", () => {
  it("shows the empty state when nothing posted", async () => {
    vi.stubGlobal("fetch", mockFetch([]));
    renderFeedback();
    expect(await screen.findByText(/Be the first to leave feedback/i)).toBeTruthy();
    // stats hidden when count is 0
    expect(screen.queryByText(/from \d+ people/i)).toBeNull();
  });

  it("renders cards with stars, category, nickname and relative time", async () => {
    vi.stubGlobal("fetch", mockFetch([itemFixture(0), itemFixture(1)]));
    renderFeedback();
    expect(await screen.findByText("Feedback message number 0 about the app.")).toBeTruthy();
    expect(screen.getByText("Feedback message number 1 about the app.")).toBeTruthy();
    expect(screen.getByText(/Alia · 1 day ago/)).toBeTruthy();
    expect(screen.getAllByText(/Anonymous/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/from 2 people/i)).toBeTruthy();
    expect(screen.getByText("4.0")).toBeTruthy();
  });

  it("star rating is an accessible radio group and drives the form", async () => {
    vi.stubGlobal("fetch", mockFetch([]));
    renderFeedback();
    const radios = screen.getAllByRole("radio");
    expect(radios).toHaveLength(5);

    fireEvent.click(radios[3]); // 4 stars
    expect(radios[3].getAttribute("aria-checked")).toBe("true");

    // pick a category
    fireEvent.click(screen.getByRole("button", { name: "Idea" }));

    // type a message
    const textarea = screen.getByPlaceholderText(/Tell us what you think/i);
    fireEvent.change(textarea, { target: { value: "The scan flow is really smooth." } });

    // submit enabled now
    const submit = screen.getByRole("button", { name: /Share feedback/i });
    expect(submit.hasAttribute("disabled")).toBe(false);
  });

  it("rejects an incomplete form locally (no rating -> error, submit disabled)", async () => {
    vi.stubGlobal("fetch", mockFetch([]));
    renderFeedback();
    fireEvent.click(screen.getByRole("button", { name: "Bug" }));
    const textarea = screen.getByPlaceholderText(/Tell us what you think/i);
    fireEvent.change(textarea, { target: { value: "Something crashed when scanning." } });
    const submit = screen.getByRole("button", { name: /Share feedback/i });
    expect(submit.hasAttribute("disabled")).toBe(true); // no rating yet
  });

  it("submit payload contains ONLY form fields (no profile/history)", async () => {
    const fetchMock = mockFetch([]);
    // plant fake profile/history data on the device
    window.localStorage.setItem("afiat.profile", JSON.stringify({ skin: ["eczema_prone"], food: [] }));
    window.localStorage.setItem("afiat.history", JSON.stringify([{ id: "h_secret" }]));

    vi.stubGlobal("fetch", fetchMock);
    renderFeedback();

    // wait for the initial empty list before filling the form
    await screen.findByText(/Be the first/i);
    fireEvent.click(screen.getAllByRole("radio")[4]); // 5 stars
    fireEvent.click(screen.getByRole("button", { name: "Idea" }));
    fireEvent.change(screen.getByPlaceholderText(/Tell us what you think/i), {
      target: { value: "The new scan flow is wonderful." },
    });
    fireEvent.click(screen.getByRole("button", { name: /Share feedback/i }));

    await vi.waitFor(() => {
      const payload = (fetchMock as unknown as { capture: { lastPayload?: Record<string, unknown> } }).capture.lastPayload;
      expect(payload).toBeTruthy();
      expect(Object.keys(payload ?? {}).sort()).toEqual(["category", "lang", "message", "rating"]);
      expect(JSON.stringify(payload)).not.toContain("eczema");
      expect(JSON.stringify(payload)).not.toContain("h_secret");
      expect(JSON.stringify(payload)).not.toContain("profile");
      expect(JSON.stringify(payload)).not.toContain("history");
    });

    // thank-you state
    expect(await screen.findByText(/Thank you!/i)).toBeTruthy();
    // optimistic card inserted
    expect(await screen.findByText("posted")).toBeTruthy();
  });

  it("shows a friendly error state with Retry when loading fails", async () => {
    vi.stubGlobal("fetch", mockFetch([], { fail: true }));
    renderFeedback();
    expect(await screen.findByText(/We couldn't load the feedback/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Retry/i })).toBeTruthy();
  });

  it("shows the public notice", async () => {
    vi.stubGlobal("fetch", mockFetch([]));
    renderFeedback();
    expect(
      await screen.findByText(/This is public. Please don't share health or personal details/i)
    ).toBeTruthy();
  });
});

describe("Feedback page (BM)", () => {
  it("renders BM title and empty state", async () => {
    vi.stubGlobal("fetch", mockFetch([]));
    renderFeedback("ms");
    expect((await screen.findAllByText(/Maklum balas/)).length).toBeGreaterThan(0);
    expect((await screen.findAllByText(/Maklum balas/)).length).toBeGreaterThan(0);
    expect(await screen.findByText(/Jadilah yang pertama/i)).toBeTruthy();
  });

  it("renders BM public notice", async () => {
    vi.stubGlobal("fetch", mockFetch([]));
    renderFeedback("ms");
    expect(
      await screen.findByText(/Jangan kongsi maklumat kesihatan atau peribadi/i)
    ).toBeTruthy();
  });
});

describe("posted count storage", () => {
  it("counts posts in afiat.feedbackPosted", () => {
    expect(getPostedCount()).toBe(0);
    incrementPostedCount();
    incrementPostedCount();
    expect(getPostedCount()).toBe(2);
  });
});
