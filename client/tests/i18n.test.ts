import { describe, expect, it } from "vitest";
import { dictionaries, translate, detectLang, greetingKey } from "../src/i18n";

describe("i18n dictionaries", () => {
  it("en and ms have identical key sets", () => {
    expect(Object.keys(dictionaries.ms).sort()).toEqual(
      Object.keys(dictionaries.en).sort()
    );
  });

  it("no empty values in either language", () => {
    for (const strings of Object.values(dictionaries)) {
      for (const value of Object.values(strings)) {
        expect(value.trim().length).toBeGreaterThan(0);
      }
    }
  });
});

describe("translate()", () => {
  it("translates known keys in both languages", () => {
    expect(translate("en", "home.scanLabel")).toBe("Scan a label");
    expect(translate("ms", "home.scanLabel")).toBe("Imej label");
  });

  it("falls back to English when a key is missing in ms", () => {
    const { ms } = dictionaries;
    const saved = ms["tabs.home"];
    delete ms["tabs.home"];
    try {
      expect(translate("ms", "tabs.home")).toBe("Home");
    } finally {
      if (saved !== undefined) ms["tabs.home"] = saved;
    }
  });

  it("returns the key itself when unknown everywhere", () => {
    expect(translate("en", "no.such.key")).toBe("no.such.key");
  });

  it("interpolates {count}", () => {
    expect(translate("en", "sensitivities.count", { count: 3 })).toBe(
      "3 selected"
    );
    expect(translate("ms", "sensitivities.count", { count: 3 })).toBe(
      "3 dipilih"
    );
  });
});

describe("detectLang()", () => {
  it("maps ms variants to ms", () => {
    expect(detectLang("ms")).toBe("ms");
    expect(detectLang("ms-MY")).toBe("ms");
    expect(detectLang("ms_Latn")).toBe("ms");
  });

  it("defaults everything else to en", () => {
    expect(detectLang("en-GB")).toBe("en");
    expect(detectLang("id-ID")).toBe("en");
    expect(detectLang(undefined)).toBe("en");
  });
});

describe("greetingKey()", () => {
  const at = (hour: number) => new Date(2026, 0, 1, hour, 0, 0);

  it("maps hour ranges to greeting keys", () => {
    expect(greetingKey(at(7))).toBe("greeting.morning");
    expect(greetingKey(at(13))).toBe("greeting.afternoon");
    expect(greetingKey(at(19))).toBe("greeting.evening");
    expect(greetingKey(at(2))).toBe("greeting.night");
  });
});
