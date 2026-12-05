/**
 * Rules engine (build-spec section 5): code decides the verdict, the
 * AI only explains. Every verdict comes from this module and is never
 * upgraded by AI output.
 *
 * Tag -> status mapping per profile chip, plus universal info flags
 * that show for any profile (even none), positive notes, and
 * low_sugar / low_sodium order heuristics.
 */

import type { KbEntry } from "./kb.js";
import type { AllergenKey, AllergenResult } from "./allergens.js";
import { CHIP_TO_ALLERGENS, mayContainMatches } from "./allergens.js";
import { allergenName } from "./allergenNames.js";

export type Verdict = "ok" | "caution" | "avoid";
export type IngredientStatus = "ok" | "caution" | "avoid" | "unknown";

export type CustomChip = {
  name: string;
  group: "skin" | "food";
};

export type ProfileChips = {
  skin: string[];
  food: string[];
  /** user-typed sensitivities (device-only), matched by name */
  custom?: CustomChip[];
};

export type RulesInput = {
  mode: string;
  profile: ProfileChips;
  /** resolved ingredients in label order, with statuses to fill */
  ingredients: { name: string; entry?: KbEntry; matchedAs?: string; corrected?: boolean }[];
  allergens: AllergenResult;
  labelStatements: { contains: string | null; may_contain: string | null };
  imageQuality: {
    legibility: "clear" | "partial" | "poor";
    warnings: string[];
    edited: boolean;
  };
};

export type RulesNote = {
  code: string;
  text_en: string;
  text_ms: string;
};

export type RulesIngredient = {
  name: string;
  status: IngredientStatus;
  /** canonical KB name when resolved */
  canonicalName?: string;
  matchedAs?: string;
  corrected?: boolean;
  tags: string[];
  /** why this status, in rule terms (deterministic fallback text) */
  reason: string;
  reason_ms: string;
  notes: RulesNote[];
  /** positive tags for "good sign" */
  goodSign?: boolean;
};

export type RulesResult = {
  verdict: Verdict;
  ingredients: RulesIngredient[];
  notes: RulesNote[];
  /** allergen keys that drove the verdict */
  avoidedAllergens: AllergenKey[];
  cautionedAllergens: AllergenKey[];
};

/** Skin chips that get the eczema/sensitive treatment. */
const ECZEMA_LIKE = new Set(["eczema_prone", "sensitive_skin"]);

const CAUTION_TAG_SETS: Record<string, string[]> = {
  eczema_sens: [
    "fragrance", "essential_oil", "denatured_alcohol", "sulfate_surfactant",
    "formaldehyde_releaser", "isothiazolinone", "harsh_exfoliant",
    "menthol_camphor", "lanolin", "irritant_possible", "stinging_possible",
    "drying_possible", "allergen_possible", "fragrance_allergen",
  ],
  fragrance_sens: [], // avoid set below
  contact_allergy: ["allergen_possible"],
  acne: ["comedogenic_high"],
  rosacea: [
    "denatured_alcohol", "menthol_camphor", "fragrance", "harsh_exfoliant",
    "stinging_possible",
  ],
};

const AVOID_TAG_SETS: Record<string, string[]> = {
  fragrance_sensitive: ["fragrance", "essential_oil", "fragrance_allergen"],
  contact_allergy_preservatives: [
    "formaldehyde_releaser", "isothiazolinone", "paraben",
  ],
};

/** Universal info tags shown to everyone. */
const UNIVERSAL_INFO_TAGS = [
  "origin_check", "alcohol_trace", "unknown_composition", "child_activity_warning",
];

/** Positive tags for eczema/dry skin. */
const POSITIVE_TAGS = ["barrier_support", "ceramide", "soothing"];

const UNIVERSAL_TEXTS: Record<string, { en: string; ms: string }> = {
  origin_check: {
    en: "Source not stated, check certification",
    ms: "Sumber tidak dinyatakan, semak pengesahan",
  },
  alcohol_trace: {
    en: "May contain traces of alcohol, source not stated, check certification",
    ms: "Mungkin mengandungi kesan alkohol, sumber tidak dinyatakan, semak pengesahan",
  },
  unknown_composition: {
    en: "What is inside is not stated on the label",
    ms: "Kandungan sebenar tidak dinyatakan pada label",
  },
  child_activity_warning: {
    en: "Some colourings in this food may affect children's activity",
    ms: "Sesetengah pewarna dalam makanan ini mungkin menjejaskan aktiviti kanak-kanak",
  },
};

export function runRules(input: RulesInput): RulesResult {
  const skin = new Set(input.profile.skin);
  const food = new Set(input.profile.food);
  const chips = [...input.profile.skin, ...input.profile.food];

  // allergen-driven statuses
  const allergenToIngredient = new Map<string, string[]>();
  for (const hit of input.allergens.detected) {
    for (const name of hit.ingredients) {
      const list = allergenToIngredient.get(name) ?? [];
      list.push(hit.key);
      allergenToIngredient.set(name, list);
    }
  }
  const detectedAllergenKeys = new Set(
    input.allergens.detected.map((d) => d.key)
  );

  const ingredients: RulesIngredient[] = input.ingredients.map((ing) => {
    const tags = ing.entry?.tags ?? [];
    const notes: RulesNote[] = [];
    let status: IngredientStatus = "ok";
    let reason = "";
    let reasonMs = "";
    let goodSign: boolean | undefined;

    // ---- universal info flags (any profile) ----
    for (const tag of tags) {
      if (UNIVERSAL_INFO_TAGS.includes(tag)) {
        const text = UNIVERSAL_TEXTS[tag];
        notes.push({ code: tag, text_en: text.en, text_ms: text.ms });
      }
    }

    // ---- profile allergen chips -> avoid / caution ----
    const ingAllergens = (allergenToIngredient.get(ing.name) ?? []) as AllergenKey[];
    for (const chip of chips) {
      const chipKeys: AllergenKey[] = CHIP_TO_ALLERGENS[chip] ?? [];
      if (ingAllergens.some((k) => chipKeys.includes(k))) {
        status = "avoid";
        const matched = ingAllergens.filter((k) => chipKeys.includes(k));
        reason = `Contains ${matched.map((k) => allergenName(k, "en")).join(", ")} which your profile says to avoid`;
        reasonMs = `Mengandungi ${matched.map((k) => allergenName(k, "ms")).join(", ")} yang profil anda kata perlu dielak`;
        break;
      }
    }

    // ---- tag-based profile rules ----
    if (status !== "avoid") {
      const has = (tag: string) => tags.includes(tag);

      // avoid sets
      let avoidHit: string | null = null;
      if (skin.has("fragrance_sensitive")) {
        avoidHit = AVOID_TAG_SETS.fragrance_sensitive.find(has) ?? null;
      }
      if (!avoidHit && skin.has("contact_allergy_preservatives")) {
        avoidHit = AVOID_TAG_SETS.contact_allergy_preservatives.find(has) ?? null;
      }
      if (avoidHit) {
        status = "avoid";
        reason = `May trigger your ${avoidHit.replace(/_/g, " ")} sensitivity`;
        reasonMs = `Mungkin mencetuskan sensitiviti ${avoidHit.replace(/_/g, " ")} anda`;
      } else {
        // caution sets
        let cautionHit: string | null = null;
        if (ECZEMA_LIKE.size && [...skin].some((s) => ECZEMA_LIKE.has(s))) {
          cautionHit = CAUTION_TAG_SETS.eczema_sens.find(has) ?? null;
        }
        if (!cautionHit && skin.has("acne_prone")) {
          cautionHit = CAUTION_TAG_SETS.acne.find(has) ?? null;
        }
        if (!cautionHit && skin.has("rosacea")) {
          cautionHit = CAUTION_TAG_SETS.rosacea.find(has) ?? null;
        }
        if (!cautionHit && skin.has("contact_allergy_preservatives")) {
          cautionHit = CAUTION_TAG_SETS.contact_allergy.find(has) ?? null;
        }
        if (cautionHit) {
          status = "caution";
          reason = `May bother ${cautionHit.replace(/_/g, " ")} for your skin profile`;
          reasonMs = `Mungkin mengganggu ${cautionHit.replace(/_/g, " ")} untuk profil kulit anda`;
        }
      }

      // ---- unknown composition is a caution only when it matches a
      // skin profile and the category is fragrance-like ----
      if (
        status === "ok" &&
        has("unknown_composition") &&
        tags.includes("fragrance") &&
        [...skin].some((s) => ECZEMA_LIKE.has(s) || s === "fragrance_sensitive")
      ) {
        status = "caution";
        reason = "Fragrance with unknown composition may hide triggers";
        reasonMs = "Wangian dengan komposisi tidak diketahui mungkin menyembunyi pencetus";
      }

      // ---- UV filters never drive the verdict (A1). chemical UV
      // filters with allergen_possible (avobenzone, octocrylene...)
      // are informational for eczema/sensitive profiles - a note, not
      // a caution - EXCEPT oxybenzone, which stays a caution. Sun
      //screen use is never discouraged. ----
      if (
        status === "caution" &&
        has("chemical_uv_filter") &&
        [...skin].some((s) => ECZEMA_LIKE.has(s))
      ) {
        const isOxybenzone =
          ing.entry?.id === "oxybenzone" ||
          /^(oxybenzone|benzophenone-?3)/i.test(ing.name);
        if (!isOxybenzone) {
          status = "ok";
          reason = "";
          reasonMs = "";
          notes.push({
            code: "uv_filter_info",
            text_en: "This UV filter can bother some sensitive skin, but sunscreen is still important",
            text_ms: "Penapis UV ini boleh mengganggu sesetengah kulit sensitif, tetapi tabir suria tetap penting",
          });
        }
      }
    }

    // ---- custom (user-typed) sensitivities: word-wise name match,
    // caution only - name matching is weaker than curated rules ----
    if (status === "ok" && input.profile.custom?.length) {
      const haystack = [
        ing.name,
        ing.entry?.name ?? "",
        ...(ing.entry?.aliases ?? []),
      ]
        .join(" ")
        .toLowerCase();
      for (const custom of input.profile.custom) {
        const needle = custom.name.toLowerCase().trim();
        if (!needle || needle.length < 2) continue;
        const wordRe = new RegExp(
          `(^|[^a-z0-9])${needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`
        );
        if (wordRe.test(haystack)) {
          status = "caution";
          reason = `May contain ${custom.name} which you asked to watch for`;
          reasonMs = `Mungkin mengandungi ${custom.name} yang anda minta diperhatikan`;
          notes.push({
            code: "custom_match",
            text_en: `Matched by name only, based on your custom entry "${custom.name}"`,
            text_ms: `Padanan nama sahaja, berdasarkan entri tersuai anda "${custom.name}"`,
          });
          break;
        }
      }
    }

    // ---- positive notes (good sign, never a promise) ----
    if ([...skin].some((s) => s === "eczema_prone" || s === "sensitive_skin")) {
      if (tags.some((t) => POSITIVE_TAGS.includes(t))) {
        goodSign = true;
      }
    }
    if (food.has("low_sugar") || food.has("low_sodium")) {
      // good-sign logic stays skin-focused
    }

    // unknown ingredient
    if (!ing.entry && status === "ok") {
      status = "unknown";
      reason = "Not enough information about this ingredient";
      reasonMs = "Maklumat tidak mencukupi tentang bahan ini";
    }

    // chemical UV filter: never discourage sunscreen; suggest mineral
    if (tags.includes("chemical_uv_filter") && status !== "ok") {
      notes.push({
        code: "mineral_option",
        text_en: "Sunscreen is still important - a mineral filter is an option if this one bothers you",
        text_ms: "Tabir suria tetap penting - penapis mineral satu pilihan jika ini mengganggu anda",
      });
    }

    return {
      name: ing.name,
      status,
      canonicalName: ing.entry?.name,
      matchedAs: ing.matchedAs,
      corrected: ing.corrected,
      tags,
      reason,
      reason_ms: reasonMs,
      notes,
      goodSign,
    };
  });

  // ---- low_sugar / low_sodium (order heuristics) ----
  const sugarPositions = ingredients
    .map((ing, i) => ({ ing, i }))
    .filter(({ ing }) => ing.tags.includes("sugar"));
  const sodiumPositions = ingredients
    .map((ing, i) => ({ ing, i }))
    .filter(({ ing }) => ing.tags.includes("sodium"));

  const notes: RulesNote[] = [];

  if (food.has("low_sugar") && sugarPositions.length) {
    const inFirst3 = sugarPositions.some(({ i }) => i < 3);
    const many = sugarPositions.length >= 3;
    if (inFirst3 || many) {
      for (const { ing } of sugarPositions) {
        if (ing.status === "ok") {
          ing.status = "caution";
          ing.reason = "Sugar is listed early or often, estimated from ingredient order";
          ing.reason_ms = "Gula tersenarai awal atau kerap, anggaran daripada susunan bahan";
        }
      }
      notes.push({
        code: "low_sugar_estimate",
        text_en: "Estimated from ingredient order, quantities are not on the label",
        text_ms: "Anggaran daripada susunan bahan, kuantiti tidak tertera pada label",
      });
    }
  }

  if (food.has("low_sodium") && sodiumPositions.length) {
    const inFirst5 = sodiumPositions.some(({ i }) => i < 5);
    const many = sodiumPositions.length >= 3;
    if (inFirst5 || many) {
      for (const { ing } of sodiumPositions) {
        if (ing.status === "ok") {
          ing.status = "caution";
          ing.reason = "Sodium source is listed early or often, estimated from ingredient order";
          ing.reason_ms = "Sumber natrium tersenarai awal atau kerap, anggaran daripada susunan bahan";
        }
      }
      notes.push({
        code: "low_sodium_estimate",
        text_en: "Estimated from ingredient order, quantities are not on the label",
        text_ms: "Anggaran daripada susunan bahan, kuantiti tidak tertera pada label",
      });
    }
  }

  // ---- may_contain matches -> caution ----
  const mayContainChips = chips.filter((chip) => CHIP_TO_ALLERGENS[chip]);
  const mayHits = mayContainMatches(input.labelStatements.may_contain, mayContainChips);
  const cautionedAllergens: AllergenKey[] = [];
  if (mayHits.length) {
    for (const key of mayHits) {
      if (!detectedAllergenKeys.has(key)) cautionedAllergens.push(key);
    }
    if (cautionedAllergens.length) {
      notes.push({
        code: "may_contain",
        text_en: `The label says "may contain" ${cautionedAllergens.map((k) => allergenName(k, "en")).join(", ")} which matches your profile`,
        text_ms: `Label menyatakan "mungkin mengandungi" ${cautionedAllergens.map((k) => allergenName(k, "ms")).join(", ")} yang sepadan dengan profil anda`,
      });
    }
  }

  // ---- rawText possible allergens -> caution ----
  for (const possible of input.allergens.possible) {
    const chipMatch = chips.some((chip) =>
      (CHIP_TO_ALLERGENS[chip] ?? []).includes(possible.key)
    );
    if (chipMatch) {
      if (!detectedAllergenKeys.has(possible.key) && !cautionedAllergens.includes(possible.key)) {
        cautionedAllergens.push(possible.key);
      }
      notes.push({
        code: "raw_text_possible",
        text_en: `${allergenName(possible.key, "en")} was ${possible.hint}`,
        text_ms: `${allergenName(possible.key, "ms")} dilihat dalam teks label tetapi tidak dalam senarai anda, semak label`,
      });
    }
  }

  // ---- verdict ----
  let verdict: Verdict = "ok";
  for (const ing of ingredients) {
    if (ing.status === "avoid") {
      verdict = "avoid";
      break;
    }
  }
  if (verdict === "ok") {
    if (ingredients.some((i) => i.status === "caution") || cautionedAllergens.length) {
      verdict = "caution";
    }
  }

  // ---- confidence notes (never raise confidence) ----
  const { legibility, warnings, edited } = input.imageQuality;
  if (legibility === "partial" || legibility === "poor") {
    notes.push({
      code: "partial_legibility",
      text_en: "Parts of the label were hard to read",
      text_ms: "Sebahagian label sukar dibaca",
    });
  }
  if (warnings.includes("low_resolution")) {
    notes.push({
      code: "low_resolution",
      text_en: "The photo was low quality",
      text_ms: "Gambar berkualiti rendah",
    });
  }
  if (warnings.includes("list_incomplete")) {
    notes.push({
      code: "list_incomplete",
      text_en: "Only part of the ingredient list was in the photo, so this check may miss something",
      text_ms: "Hanya sebahagian senarai bahan ada dalam gambar, jadi semakan ini mungkin terlepas sesuatu",
    });
  }
  if (edited) {
    notes.push({
      code: "edited_list",
      text_en: "List was edited by you",
      text_ms: "Senarai telah disunting oleh anda",
    });
  }
  if ((edited || legibility !== "clear" || warnings.includes("low_resolution")) && verdict === "ok") {
    notes.push({
      code: "based_on_confirmed",
      text_en: "Based on the list you confirmed",
      text_ms: "Berdasarkan senarai yang anda sahkan",
    });
  }

  const avoidedAllergens: AllergenKey[] = [...detectedAllergenKeys].filter((k) =>
    chips.some((chip) => (CHIP_TO_ALLERGENS[chip] ?? []).includes(k))
  );

  return {
    verdict,
    ingredients,
    notes,
    avoidedAllergens,
    cautionedAllergens,
  };
}
