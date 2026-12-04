/**
 * Sensitivity presets (docs/build-spec.md section 2) plus
 * user-defined custom sensitivities.
 *
 * Presets are fixed ids mapped to server-side rules. Custom entries
 * live ONLY on the device (afiat.profile.custom), carry a
 * user-typed name, and are matched by the server against ingredient
 * names/aliases word-wise (never medical certainty - the result
 * wording stays "may contain").
 */

export type SkinSensitivity =
  | "eczema_prone"
  | "fragrance_sensitive"
  | "acne_prone"
  | "rosacea"
  | "contact_allergy_preservatives"
  | "sensitive_skin"
  | `custom:${string}`;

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
  | "low_sodium"
  | `custom:${string}`;

export type CustomSensitivity = {
  /** the free-text name the user typed, trimmed, 2-40 chars */
  name: string;
  /** "skin" | "food" - which group the user added it to */
  group: "skin" | "food";
};

export type SensitivityProfile = {
  skin: SkinSensitivity[];
  food: FoodSensitivity[];
  /** custom definitions, stored on the device only */
  custom: CustomSensitivity[];
};

export const SKIN_SENSITIVITIES: string[] = [
  "eczema_prone",
  "fragrance_sensitive",
  "acne_prone",
  "rosacea",
  "contact_allergy_preservatives",
  "sensitive_skin",
];

export const FOOD_SENSITIVITIES: string[] = [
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

export const CUSTOM_PREFIX = "custom:";

/** Display name for any sensitivity id (presets via i18n, custom verbatim). */
export function customNameOf(id: string): string | null {
  return id.startsWith(CUSTOM_PREFIX) ? id.slice(CUSTOM_PREFIX.length) : null;
}

/** Sanitise a user-typed custom sensitivity name. */
export function sanitiseCustomName(input: string): string | null {
  const name = input.replace(/\s+/g, " ").trim().slice(0, 40);
  if (name.length < 2) return null;
  // keep it a plain word/phrase: no links, emails, digits-only, punctuation runs
  if (/[<>@]|https?:|www\.|\d{4,}/i.test(name)) return null;
  return name;
}

/** Demo persona for judges and the demo video (docs/concept.md). */
export const DEMO_PROFILE: SensitivityProfile = {
  skin: ["eczema_prone", "fragrance_sensitive"],
  food: ["peanut"],
  custom: [],
};
