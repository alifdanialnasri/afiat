import { useEffect, useState } from "react";
import { useReducedMotion, usePageHidden } from "../hooks/useReducedMotion";

/**
 * Pre-blurred colour blobs drifting slowly behind the content.
 * Pauses on hidden tabs and reduced motion; transform-only animation.
 */
export function BackgroundBlobs() {
  const reduced = useReducedMotion();
  const hidden = usePageHidden();
  const [mounted, setMounted] = useState(false);

  // avoid a hydration flash: blobs appear after first paint
  useEffect(() => setMounted(true), []);

  if (!mounted || reduced) return null;

  return (
    <div className={`blob-field${hidden ? " blob-field--paused" : ""}`} aria-hidden="true">
      <div className="blob blob--mint" />
      <div className="blob blob--lilac" />
      <div className="blob blob--pink" />
    </div>
  );
}
