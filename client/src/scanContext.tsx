import { createContext, useContext, useState, type ReactNode } from "react";
import type { ExtractResponse, IngredientItem } from "./types";

/**
 * In-memory scan state passed between Scan -> Review -> Result.
 * Deliberately NOT persisted: label photos and ingredient text are
 * health-adjacent data that must never land in localStorage/IndexedDB.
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
};

const EMPTY: ScanState = {
  extract: null,
  edited: false,
  confirmedIngredients: [],
  confirmed: false,
};

const ScanContext = createContext<{
  state: ScanState;
  setState: (next: ScanState) => void;
  reset: () => void;
} | null>(null);

export function ScanProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ScanState>(EMPTY);
  return (
    <ScanContext.Provider
      value={{ state, setState, reset: () => setState(EMPTY) }}
    >
      {children}
    </ScanContext.Provider>
  );
}

export function useScan() {
  const ctx = useContext(ScanContext);
  if (!ctx) throw new Error("useScan must be used inside ScanProvider");
  return ctx;
}
