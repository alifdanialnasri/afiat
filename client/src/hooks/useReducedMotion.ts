import { useEffect, useState } from "react";

/**
 * True when the user asks for reduced motion. Static on the server or
 * where matchMedia is unavailable (defaults to true: less motion is
 * always the safe fallback).
 */
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return true;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(prefersReducedMotion);

  useEffect(() => {
    if (!window.matchMedia) return;
    const q = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(q.matches);
    update();
    q.addEventListener("change", update);
    return () => q.removeEventListener("change", update);
  }, []);

  return reduced;
}

/**
 * True when the tab is hidden (drifting background blobs pause).
 */
export function usePageHidden(): boolean {
  const [hidden, setHidden] = useState(
    typeof document === "undefined" ? false : document.hidden
  );

  useEffect(() => {
    const update = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  return hidden;
}
