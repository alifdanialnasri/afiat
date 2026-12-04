import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  getLang,
  setLang,
  isOnboarded,
  setOnboarded,
  getProfile,
  setProfile,
  deleteAllData,
} from "../src/storage";

class FakeLocalStorage {
  private store = new Map<string, string>();
  get length() {
    return this.store.size;
  }
  key(index: number) {
    return [...this.store.keys()][index] ?? null;
  }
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

// jsdom-free stub: storage.ts only needs the localStorage shape
beforeEach(() => {
  const fake = new FakeLocalStorage();
  Object.defineProperty(globalThis, "window", {
    value: { localStorage: fake },
    configurable: true,
  });
});

afterEach(() => {
  // @ts-expect-error test cleanup of stubbed global
  delete globalThis.window;
});

describe("storage", () => {
  it("lang round-trips", () => {
    expect(getLang()).toBeNull();
    setLang("ms");
    expect(getLang()).toBe("ms");
    setLang("en");
    expect(getLang()).toBe("en");
  });

  it("onboarding flag round-trips", () => {
    expect(isOnboarded()).toBe(false);
    setOnboarded(true);
    expect(isOnboarded()).toBe(true);
  });

  it("profile round-trips", () => {
    expect(getProfile()).toEqual({ skin: [], food: [], custom: [] });
    setProfile({ skin: ["eczema_prone"], food: ["peanut"], custom: [] });
    expect(getProfile()).toEqual({ skin: ["eczema_prone"], food: ["peanut"], custom: [] });
  });

  it("corrupt profile JSON falls back to empty", () => {
    window.localStorage.setItem("afiat.profile", "{not json");
    expect(getProfile()).toEqual({ skin: [], food: [], custom: [] });
  });

  it("custom sensitivities round-trip and are sanitised on read", () => {
    setProfile({
      skin: ["custom:Lavender oil"],
      food: [],
      custom: [{ name: "Lavender oil", group: "skin" }],
    });
    const profile = getProfile();
    expect(profile.custom).toEqual([{ name: "Lavender oil", group: "skin" }]);
    expect(profile.skin).toContain("custom:Lavender oil");
    // malformed entries are dropped, safe ones kept
    window.localStorage.setItem(
      "afiat.profile",
      JSON.stringify({
        skin: [],
        food: [],
        custom: [
          { name: "Ok name", group: "food" },
          { name: 42, group: "skin" },
          { name: "Bad group", group: "other" },
        ],
      })
    );
    expect(getProfile().custom).toEqual([{ name: "Ok name", group: "food" }]);
  });

  it("deleteAllData removes only afiat.* keys", () => {
    setLang("ms");
    setOnboarded(true);
    setProfile({ skin: ["rosacea"], food: [], custom: [] });
    window.localStorage.setItem("unrelated.key", "keep me");

    deleteAllData();

    expect(getLang()).toBeNull();
    expect(isOnboarded()).toBe(false);
    expect(getProfile()).toEqual({ skin: [], food: [], custom: [] });
    expect(window.localStorage.getItem("unrelated.key")).toBe("keep me");
  });
});
