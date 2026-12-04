import { describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { useBreakpoint, breakpointFor } from "../src/hooks/useBreakpoint";
import { useReducedMotion, prefersReducedMotion } from "../src/hooks/useReducedMotion";

function mockMatchMedia(
  width: number,
  reduced = false
): { matches: Record<string, boolean>; cleanup: () => void } {
  const state: Record<string, boolean> = {
    "(min-width: 1024px)": width >= 1024,
    "(min-width: 640px)": width >= 640,
    "(prefers-reduced-motion: reduce)": reduced,
  };
  const listeners: ((e: { matches: boolean }) => void)[] = [];

  const impl = (query: string) => ({
    matches: state[query] ?? false,
    media: query,
    addEventListener: (_: string, fn: (e: { matches: boolean }) => void) =>
      listeners.push(fn),
    removeEventListener: () => {},
    addListener: (fn: (e: { matches: boolean }) => void) => listeners.push(fn),
    removeListener: () => {},
  });
  const spy = vi.spyOn(window, "matchMedia").mockImplementation(impl as unknown as typeof window.matchMedia);

  return {
    matches: state,
    cleanup: () => spy.mockRestore(),
  };
}

describe("breakpointFor (pure)", () => {
  it("classifies widths", () => {
    expect(breakpointFor(375)).toBe("phone");
    expect(breakpointFor(639)).toBe("phone");
    expect(breakpointFor(640)).toBe("tablet");
    expect(breakpointFor(768)).toBe("tablet");
    expect(breakpointFor(1023)).toBe("tablet");
    expect(breakpointFor(1024)).toBe("desktop");
    expect(breakpointFor(1920)).toBe("desktop");
  });
});

describe("useBreakpoint", () => {
  it("reflects the current width", () => {
    const m = mockMatchMedia(375);
    const { result } = renderHook(() => useBreakpoint());
    expect(result.current).toBe("phone");
    m.cleanup();
  });

  it("reflects desktop width", () => {
    const m = mockMatchMedia(1280);
    const { result } = renderHook(() => useBreakpoint());
    expect(result.current).toBe("desktop");
    m.cleanup();
  });
});

describe("prefersReducedMotion", () => {
  it("defaults to true without matchMedia", () => {
    const original = window.matchMedia;
    // @ts-expect-error simulating an environment without matchMedia
    delete window.matchMedia;
    expect(prefersReducedMotion()).toBe(true);
    window.matchMedia = original;
  });

  it("reads the media query", () => {
    const m = mockMatchMedia(1280, true);
    expect(prefersReducedMotion()).toBe(true);
    m.cleanup();
  });

  it("false when not reduced", () => {
    const m = mockMatchMedia(1280, false);
    expect(prefersReducedMotion()).toBe(false);
    m.cleanup();
  });
});

describe("useReducedMotion", () => {
  it("tracks the query value", () => {
    const m = mockMatchMedia(768, true);
    const { result } = renderHook(() => useReducedMotion());
    expect(result.current).toBe(true);
    m.cleanup();
  });
});
