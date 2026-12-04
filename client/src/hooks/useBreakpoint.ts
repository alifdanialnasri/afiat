import { useEffect, useState } from "react";

export type Breakpoint = "phone" | "tablet" | "desktop";

export const BREAKPOINTS: Record<Breakpoint, number> = {
  phone: 640,
  tablet: 1024,
  desktop: Infinity,
};

/** Which named layout applies at a viewport width? */
export function breakpointFor(width: number): Breakpoint {
  if (width < 640) return "phone";
  if (width < 1024) return "tablet";
  return "desktop";
}

/**
 * Tracks the viewport breakpoint via matchMedia. Falls back to a
 * static read when matchMedia is unavailable (SSR, old browsers).
 */
export function useBreakpoint(): Breakpoint {
  const [bp, setBp] = useState<Breakpoint>(() =>
    typeof window === "undefined" || !window.matchMedia
      ? "phone"
      : breakpointFor(window.innerWidth)
  );

  useEffect(() => {
    if (!window.matchMedia) return;
    const queries = [
      { q: window.matchMedia("(min-width: 1024px)"), bp: "desktop" as Breakpoint },
      { q: window.matchMedia("(min-width: 640px)"), bp: "tablet" as Breakpoint },
    ];
    const update = () => {
      if (queries[0].q.matches) setBp("desktop");
      else if (queries[1].q.matches) setBp("tablet");
      else setBp("phone");
    };
    update();
    for (const { q } of queries) {
      q.addEventListener("change", update);
    }
    return () => {
      for (const { q } of queries) {
        q.removeEventListener("change", update);
      }
    };
  }, []);

  return bp;
}
