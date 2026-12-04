import { describe, expect, it } from "vitest";
import { sanitiseCustomName, customNameOf, CUSTOM_PREFIX } from "../src/sensitivities";

/**
 * Custom sensitivity helper tests: name sanitisation and id parsing.
 */

describe("sanitiseCustomName", () => {
  it("trims and collapses whitespace, allows plain words", () => {
    expect(sanitiseCustomName("  Lavender   oil ")).toBe("Lavender oil");
    expect(sanitiseCustomName("Propolis")).toBe("Propolis");
  });

  it("caps at 40 characters", () => {
    expect(sanitiseCustomName("a".repeat(60))?.length).toBe(40);
  });

  it("rejects too-short input", () => {
    expect(sanitiseCustomName("a")).toBeNull();
    expect(sanitiseCustomName("   ")).toBeNull();
  });

  it("rejects links, emails and long digit runs", () => {
    expect(sanitiseCustomName("see https://spam.example")).toBeNull();
    expect(sanitiseCustomName("mail me@example.com")).toBeNull();
    expect(sanitiseCustomName("0123456789")).toBeNull();
    expect(sanitiseCustomName("has <tags>")).toBeNull();
  });
});

describe("customNameOf", () => {
  it("extracts the name from a custom id", () => {
    expect(customNameOf(`${CUSTOM_PREFIX}Lavender oil`)).toBe("Lavender oil");
    expect(customNameOf("eczema_prone")).toBeNull();
  });
});
