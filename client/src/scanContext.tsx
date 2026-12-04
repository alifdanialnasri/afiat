import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { AnalyzeResponse, ExtractResponse, IngredientItem } from "./types";

/**
 * In-memory scan state passed between Scan -> Review -> Result.
 * Deliberately NOT persisted: label photos and ingredient text are
 * health-adjacent data that must never land in localStorage/IndexedDB.
 * `photoUrl` is an object URL of the ORIGINAL photo (never the upload
 * copy) revoked when the scan is reset or the provider unmounts.
 *
 * The analysis response lives here too; only the trimmed HistoryEntry
 * (see history.ts) is ever persisted.
 */

export type ScanState = {
  /** response from /api/extract or /api/extract-text */
  extract: ExtractResponse | null;
  /** true when the user edited the list on the review screen */
  edited: boolean;
  /** confirmed list ready for analysis (Step 3) */
  confirmedIngredients: IngredientItem[];
  /** legibility confirmed by the user via the checkbox */
  confirmed: boolean;
  /** object URL of the original photo, memory only */
  photoUrl: string | null;
  /** original photo dimensions for the size chip */
  photoSize: { width: number; height: number } | null;
  /** /api/analyze response once available */
  analysis: AnalyzeResponse | null;
};

const EMPTY: ScanState = {
  extract: null,
  edited: false,
  confirmedIngredients: [],
  confirmed: false,
  photoUrl: null,
  photoSize: null,
  analysis: null,
};

const ScanContext = createContext<{
  state: ScanState;
  setState: (next: ScanState) => void;
  reset: () => void;
} | null>(null);

export function ScanProvider({ children }: { children: ReactNode }) {
  const [state, setStateRaw] = useState<ScanState>(EMPTY);
  const prevPhoto = useRef<string | null>(null);

  const setState = (next: ScanState) => {
    if (prevPhoto.current && next.photoUrl !== prevPhoto.current) {
      URL.revokeObjectURL(prevPhoto.current);
    }
    prevPhoto.current = next.photoUrl;
    setStateRaw(next);
  };

  const reset = () => setState(EMPTY);

  // final cleanup on unmount
  useEffect(
    () => () => {
      if (prevPhoto.current) URL.revokeObjectURL(prevPhoto.current);
    },
    []
  );

  return (
    <ScanContext.Provider value={{ state, setState, reset }}>
      {children}
    </ScanContext.Provider>
  );
}

export function useScan() {
  const ctx = useContext(ScanContext);
  if (!ctx) throw new Error("useScan must be used inside ScanProvider");
  return ctx;
}
