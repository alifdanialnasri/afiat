/** Shared API types (build-spec section 3). */

export type Legibility = "clear" | "partial" | "poor";
export type ExtractMode = "skincare" | "bodycare" | "food" | "unknown";

export type IngredientItem = {
  name: string;
  flags?: string[];
  note?: string;
};

export type LabelStatements = {
  contains: string | null;
  may_contain: string | null;
};

export type ExtractResponse = {
  mode: ExtractMode;
  legibility: Legibility;
  ingredients: IngredientItem[];
  label_statements: LabelStatements;
  warnings: string[];
  unreadable?: string;
  message?: string;
  /** Reader B's cleaned verbatim transcription, may be empty. Never logged. */
  raw_text?: string;
};

export type ReaderAResponse = {
  product_type: ExtractMode;
  legibility: Legibility;
  ingredients: string[];
  contains_statement: string | null;
  may_contain_statement: string | null;
  unreadable: string | null;
  /** true when the photo cuts the list off (it starts or continues out of frame) */
  cut_off?: boolean;
};
