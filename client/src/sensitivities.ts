/**
 * Sensitivity chips from docs/build-spec.md section 2. Fixed ids only -
 * there is no free-text sensitivity input by design.
 */

export type SkinSensitivity =
  | "eczema_prone"
  | "fragrance_sensitive"
  | "acne_prone"
  | "rosacea"
  | "contact_allergy_preservatives"
  | "sensitive_skin";

export type FoodSensitivity =
  | "peanut"
  | "tree_nuts"
  | "milk"
  | "egg"
  | "wheat"
  | "soy"
  | "fish"
  | "shellfish"
  | "sesame"
  | "low_sugar"
  | "low_sodium";

export type SensitivityProfile = {
  skin: SkinSensitivity[];
  food: FoodSensitivity[];
};

export const SKIN_SENSITIVITIES: SkinSensitivity[] = [
  "eczema_prone",
  "fragrance_sensitive",
  "acne_prone",
  "rosacea",
  "contact_allergy_preservatives",
  "sensitive_skin",
];

export const FOOD_SENSITIVITIES: FoodSensitivity[] = [
  "peanut",
  "tree_nuts",
  "milk",
  "egg",
  "wheat",
  "soy",
  "fish",
  "shellfish",
  "sesame",
  "low_sugar",
  "low_sodium",
];

/** Demo persona for judges and the demo video (docs/concept.md). */
export const DEMO_PROFILE: SensitivityProfile = {
  skin: ["eczema_prone", "fragrance_sensitive"],
  food: ["peanut"],
};
