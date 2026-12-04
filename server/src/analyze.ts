/**
 * /api/analyze orchestration (build-spec section 6): normalise the
 * confirmed list, look up each ingredient (exact/alias/fuzzy), fetch
 * AI cards for unknowns (cached, capped at 15), run the allergen
 * detector and rules engine, then the writer (AI with deterministic
 * fallback). The verdict comes from the rules engine only and is
 * never changed by AI output.
 */

import { buildIndex, domainForMode, loadDomain, lookup, type Domain } from "./kb.js";
import { detectAllergens, CHIP_TO_ALLERGENS } from "./allergens.js";
import { allergenName } from "./allergenNames.js";
import { runRules, type ProfileChips, type RulesInput } from "./rules.js";
import { getUnknownCards, cardToEntry } from "./cards.js";
import { writeAnalysis, type Lang } from "./writer.js";

export type AnalyzeRequest = {
  mode: string;
  lang: Lang;
  profile: ProfileChips;
  ingredients: string[];
  edited?: boolean;
  legibility?: "clear" | "partial" | "poor";
  warnings?: string[];
  rawText?: string;
  labelStatements?: { contains?: string | null; may_contain?: string | null };
};

export type AnalyzeResponse = {
  verdict: "ok" | "caution" | "avoid";
  headline: string;
  reasons: string[];
  ingredients: {
    name: string;
    /** name exactly as printed/confirmed by the user */
    printedName: string;
    /** title-cased KB name when matched, else undefined */
    canonicalName?: string;
    status: "ok" | "caution" | "avoid" | "unknown";
    what_it_does: string;
    why_for_you: string;
    source: { type: "curated" | "ai_generated"; links: string[] };
    matchedAs?: string;
    corrected?: boolean;
    note?: string;
    good_sign?: boolean;
  }[];
  allergens: {
    detected: string[];
    possible: { key: string; hint: string }[];
    label_statement: string | null;
  };
  notes: string[];
  if_you_still_buy: string[];
  tips: string[];
  disclaimer: string;
};

export type AnalyzeDeps = {
  /** full ILMU config (apiKey, baseUrl, model names) */
  aiConfig: {
    apiKey: string;
    baseUrl: string;
    flashModel: string;
    visionModel: string;
  };
  /** overridable for tests */
  fetchCards?: typeof getUnknownCards;
  write?: typeof writeAnalysis;
};

const indexCache = new Map<Domain, ReturnType<typeof buildIndex>>();

function indexFor(domain: Domain) {
  let index = indexCache.get(domain);
  if (!index) {
    index = buildIndex(loadDomain(domain));
    indexCache.set(domain, index);
  }
  return index;
}

const DISCLAIMER = {
  en: "Not medical advice. Check with your doctor or pharmacist before changing what you use or eat.",
  ms: "Bukan nasihat perubatan. Rujuk doktor atau ahli farmasi anda sebelum mengubah apa yang anda guna atau makan.",
};

export async function runAnalysis(
  request: AnalyzeRequest,
  deps: AnalyzeDeps
): Promise<AnalyzeResponse> {
  const domain = domainForMode(request.mode);
  const index = indexFor(domain);

  // 1. resolve ingredients
  const resolved = request.ingredients.map((name) => {
    const match = lookup(index, name);
    return {
      name,
      entry: match?.entry,
      matchedAs: match?.matchedAs,
      corrected: match?.corrected,
    };
  });

  // 2. AI cards for unknowns (cap 15, cached). Skipped entirely
  // without a key - the ingredient stays "unknown".
  const unknownNames = resolved.filter((r) => !r.entry).map((r) => r.name);
  let aiEntries = new Map<string, ReturnType<typeof cardToEntry>>();

  // 3. pre-compute allergen detection on the resolved KB entries so
  // the writer can run in parallel with the card fetch (A4): the
  // allergen set from the confirmed list does not depend on AI cards.
  const kbAllergens = detectAllergens({
    ingredients: resolved.map((r) => ({ name: r.name, entry: r.entry })),
    rawText: request.rawText,
  });

  // 4. rules engine on KB-resolved entries (AI cards add no allergens)
  const rulesInput: RulesInput = {
    mode: request.mode,
    profile: request.profile,
    ingredients: resolved,
    allergens: kbAllergens,
    labelStatements: {
      contains: request.labelStatements?.contains ?? null,
      may_contain: request.labelStatements?.may_contain ?? null,
    },
    imageQuality: {
      legibility: request.legibility ?? "clear",
      warnings: request.warnings ?? [],
      edited: Boolean(request.edited),
    },
  };
  const rules = runRules(rulesInput);

  // 5. run the card fetch and the writer in PARALLEL (A4). The writer
  // gets the structured facts + verdict now; card entries only enrich
  // what_it_does text afterwards. Allergen names in the facts use the
  // user's language so the BM writer output is Malay.
  const allergenLines = [
    ...kbAllergens.detected.map(
      (d) => `${allergenName(d.key, request.lang)}: ${d.ingredients.join(", ")}`
    ),
    ...kbAllergens.possible.map(
      (p) => `${allergenName(p.key, request.lang)} ${p.hint}`
    ),
    ...(request.labelStatements?.contains
      ? [`printed contains: ${request.labelStatements.contains}`]
      : []),
    ...(request.labelStatements?.may_contain
      ? [`printed may contain: ${request.labelStatements.may_contain}`]
      : []),
  ];

  // A2: allergens detected but not selected by the user's chips are
  // information only - the headline/reasons must never mention them
  const selectedKeys = new Set(
    [...request.profile.skin, ...request.profile.food].flatMap(
      (chip) => CHIP_TO_ALLERGENS[chip] ?? []
    )
  );
  const informationalAllergens = kbAllergens.detected
    .map((d) => d.key)
    .filter((k) => !selectedKeys.has(k));

  const writer = deps.write ?? writeAnalysis;
  const writePromise = writer(
    {
      lang: request.lang,
      mode: request.mode,
      verdict: rules.verdict,
      rules,
      allergenLines,
      profile: request.profile,
      informationalAllergens,
    },
    deps.aiConfig
  );

  const cardsPromise: Promise<void> = (async () => {
    if (unknownNames.length && deps.aiConfig.apiKey) {
      const fetchCards = deps.fetchCards ?? getUnknownCards;
      const { cards } = await fetchCards(unknownNames, deps.aiConfig);
      for (const [name, card] of cards) {
        aiEntries.set(name, cardToEntry(card, domain));
      }
    }
  })();

  const [written] = await Promise.all([writePromise, cardsPromise]);
  const withEntries = resolved.map((r) => ({
    ...r,
    entry: r.entry ?? aiEntries.get(r.name),
  }));

  // 6. assemble the response
  const ingredients = rules.ingredients.map((ing) => {
    const source = withEntries.find((r) => r.name === ing.name)?.entry;
    const isAiCard = source?.id.startsWith("ai_");
    return {
      name: ing.name,
      printedName: ing.name,
      canonicalName: ing.canonicalName ?? undefined,
      status: ing.status,
      what_it_does: request.lang === "ms" ? source?.plain_ms ?? "" : source?.plain_en ?? "",
      why_for_you: written.whyForYou[ing.name] ?? "",
      source: {
        type: (isAiCard ? "ai_generated" : "curated") as "ai_generated" | "curated",
        links: isAiCard
          ? []
          : (source?.sources ?? []).map((s) => s.url),
      },
      matchedAs: ing.matchedAs,
      corrected: ing.corrected,
      note: ing.notes
        .map((n) => (request.lang === "ms" ? n.text_ms : n.text_en))
        .join(" · ") || undefined,
      good_sign: ing.goodSign,
    };
  });

  return {
    verdict: rules.verdict,
    headline: written.headline,
    reasons: written.reasons,
    ingredients,
    allergens: {
      detected: kbAllergens.detected.map((d) => d.key),
      possible: kbAllergens.possible.map((p) => ({
        key: p.key,
        hint: allergenName(p.key, request.lang),
      })),
      label_statement:
        request.labelStatements?.contains ?? request.labelStatements?.may_contain ?? null,
    },
    notes: [
      ...rules.notes.map((n) => (request.lang === "ms" ? n.text_ms : n.text_en)),
      // surface the user's custom sensitivities in the notes
      ...(request.profile.custom?.length
        ? [
            request.lang === "ms"
              ? `Bahan tersuai anda dipantau: ${request.profile.custom.map((c) => c.name).join(", ")}`
              : `Watching your custom sensitivities: ${request.profile.custom.map((c) => c.name).join(", ")}`,
          ]
        : []),
    ],
    if_you_still_buy: written.ifYouStillBuy,
    tips: written.tips,
    disclaimer: DISCLAIMER[request.lang],
  };
}
