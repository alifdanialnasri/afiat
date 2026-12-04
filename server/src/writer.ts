/**
 * Analysis writer (build-spec section 6): one ilmu-glm-5.3-flash call
 * (reasoning_effort "low", JSON mode) that receives the structured
 * facts and the ALREADY-DECIDED verdict and writes the human-facing
 * text in the requested language. It must never contradict the
 * verdict. Output is validated (schema, lengths, banned phrases); on
 * any failure the deterministic fallback built from seed plain_en /
 * plain_ms and rule reasons is used, so a result ALWAYS works.
 */

import { callFlash } from "./ilmu.js";
import { safeParseJson } from "./normalize.js";
import type { RulesResult } from "./rules.js";

export type Lang = "en" | "ms";

export type WriterOutput = {
  headline: string;
  reasons: string[]; // up to 3
  whyForYou: Record<string, string>; // ingredient name -> one sentence
  ifYouStillBuy: string[];
  tips: string[];
};

const BANNED_PATTERNS = [
  /\bcure[sd]?\b/i,
  /\bdiagnos\w*/i,
  /\bguaranteed?\b/i,
  /\b100% safe\b/i,
  /\b\d+\s*mg\b/i,
  /\bmilligrams?\b/i,
];

const WRITER_PROMPT = `You write the plain-language result for a label-checking app. You receive
structured facts and the verdict ALREADY DECIDED by rules. Your text must not contradict the verdict.
Rules: simple words for non-experts; use "may"/"can", never "will"; never diagnose or promise safety;
no medicine advice, no doses; say "not enough information" for unknowns.
IMPORTANT: the headline and reasons must come ONLY from what drove the verdict (the flagged
ingredients and matched profile chips). Allergens detected that the user did NOT select as a
sensitivity are information only - NEVER mention them in the headline or reasons. For an "ok"
verdict keep the headline short and calm.
If the mode is skincare/body care, "if_you_still_buy" is: patch test on the inner forearm for 48 hours,
start small, watch for redness/itching/swelling, stop and ask a doctor or pharmacist if it happens.
If the mode is food, "if_you_still_buy" is: avoid / ask first / check with your doctor.
Write in lang "en" or "ms". If ms, write natural Malaysian Malay, not machine-literal, and use
ONLY this glossary for these terms (never invent alternatives like "pengekang"):
preservative = pengawet, fragrance = pewangi, allergen = alergen, allergy = alahan,
irritate = merengsakan, sensitive skin = kulit sensitif, eczema-prone = cenderung ekzema,
moisturiser = pelembap, sunscreen = pelindung matahari, ingredient = bahan, label = label,
formaldehyde = formaldehid, patch test = ujian tampalan, doctor = doktor,
pharmacist = ahli farmasi, avoid = elakkan, caution = berhati-hati.
Allergen names in Malay: wheat = gandum, gluten = gluten, milk = susu, egg = telur,
soy = soya, peanut = kacang tanah, tree nuts = kacang pokok, fish = ikan,
shellfish = kerang-kerangan, sesame = bijan, sulfites = sulfit. Never leave an
allergen name in English when writing Malay.
Prefer simple spoken Malaysian Malay.
Return JSON only: {"headline":"...","reasons":["up to 3 short reasons"],
"why_for_you":{"ingredient name":"one plain sentence"},
"if_you_still_buy":["..."],"tips":["..."]}`;

export type WriterInput = {
  lang: Lang;
  mode: string;
  verdict: string;
  rules: RulesResult;
  allergenLines: string[];
  /** the user's custom (user-typed) sensitivity names */
  profile?: { custom?: { name: string; group: string }[] };
  /** allergen keys detected but NOT selected by the user's chips -
   *  the headline/reasons must never mention these */
  informationalAllergens?: string[];
};

/** Validate a parsed writer response. */
export function validateWriterOutput(parsed: unknown): WriterOutput | null {
  if (!parsed || typeof parsed !== "object") return null;
  const p = parsed as Record<string, unknown>;

  const headline = typeof p.headline === "string" ? p.headline.trim() : "";
  if (!headline || headline.length > 120) return null;

  const reasons = Array.isArray(p.reasons)
    ? p.reasons.filter((r): r is string => typeof r === "string" && r.trim().length > 0).slice(0, 3)
    : [];
  if (p.reasons !== undefined && !Array.isArray(p.reasons)) return null;

  const why = p.why_for_you;
  if (why !== undefined && typeof why !== "object") return null;
  const whyForYou: Record<string, string> = {};
  if (why) {
    for (const [k, v] of Object.entries(why as Record<string, unknown>)) {
      if (typeof v !== "string" || !v.trim() || v.length > 300) return null;
      whyForYou[k] = v.trim();
    }
  }

  const list = (value: unknown): string[] | null => {
    if (value === undefined) return [];
    if (!Array.isArray(value)) return null;
    const out = value.filter(
      (s): s is string => typeof s === "string" && s.trim().length > 0 && s.length <= 300
    );
    if (out.length !== (value as unknown[]).length) return null;
    return out.slice(0, 8);
  };
  const ifYouStillBuy = list(p.if_you_still_buy);
  const tips = list(p.tips);
  if (ifYouStillBuy === null || tips === null) return null;

  // banned words anywhere in the output
  const allText = [headline, ...reasons, ...Object.values(whyForYou), ...ifYouStillBuy, ...tips].join(" ");
  for (const pattern of BANNED_PATTERNS) {
    if (pattern.test(allText)) return null;
  }

  return { headline, reasons, whyForYou, ifYouStillBuy, tips };
}

/**
 * A2 validator: the headline must not mention an allergen the user
 * did not select (informational allergens). Also applies to
 * reasons, which must come only from verdict drivers.
 */
export function headlineMentionsUnselectedAllergen(
  output: WriterOutput,
  unselected: string[]
): boolean {
  if (!unselected.length) return false;
  const text = `${output.headline} ${output.reasons.join(" ")}`.toLowerCase();
  for (const key of unselected) {
    // word-boundary match, handles multi-word keys
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/_/g, " ");
    const re = new RegExp(`(^|[^a-z])${escaped}([^a-z]|$)`, "i");
    if (re.test(text)) return true;
  }
  return false;
}

/** Known BM mistranslation markers (e.g. "bahan pengekang"). */
const BM_BAD_TERMS = [/\bpengekang\b/i, /\bpengawat\b/i];

/**
 * BM glossary validator: Malay output must not contain known
 * mistranslations like "pengekang"/"pengawat" (correct: "pengawet").
 */
export function bmOutputHasBadTerms(output: WriterOutput, lang: Lang): boolean {
  if (lang !== "ms") return false;
  const allText = [
    output.headline,
    ...output.reasons,
    ...Object.values(output.whyForYou),
    ...output.ifYouStillBuy,
    ...output.tips,
  ].join(" ");
  return BM_BAD_TERMS.some((re) => re.test(allText));
}

/** Deterministic fallback: seed plain text + rule reasons. */
export function fallbackWriter(input: WriterInput): WriterOutput {
  const { lang, mode, verdict, rules } = input;
  const ms = lang === "ms";

  const verdictHeadline =
    verdict === "avoid"
      ? ms
        ? "Lebih baik dielak"
        : "Better avoid"
      : verdict === "caution"
        ? ms
          ? "Guna berhati-hati"
          : "Use caution"
        : ms
          ? "Nampak selamat untuk anda"
          : "Looks OK for you";

  // top 3 distinct reasons from flagged ingredients + allergen lines
  const seen = new Set<string>();
  const reasons: string[] = [];
  for (const ing of rules.ingredients) {
    if (ing.status === "avoid" || ing.status === "caution") {
      const text = ms ? ing.reason_ms : ing.reason;
      if (text && !seen.has(text)) {
        seen.add(text);
        reasons.push(text);
      }
      if (reasons.length >= 3) break;
    }
  }
  if (reasons.length < 3) {
    for (const note of rules.notes) {
      if (note.code === "may_contain" || note.code === "raw_text_possible") {
        reasons.push(ms ? note.text_ms : note.text_en);
        if (reasons.length >= 3) break;
      }
    }
  }

  // per-ingredient why_for_you from rule reasons or seed plain text.
  // Unknown ingredients get NO text here: the result screen groups
  // them under a "Not enough information" heading that already says
  // it, so repeating the sentence per ingredient was noise.
  const whyForYou: Record<string, string> = {};
  for (const ing of rules.ingredients) {
    if (ing.status !== "avoid" && ing.status !== "caution") continue;
    whyForYou[ing.name] = ms ? ing.reason_ms : ing.reason;
  }

  const ifYouStillBuy =
    mode === "food"
      ? ms
        ? [
            "Jika anda masih mahu membeli: elak sepenuhnya jika alahan teruk.",
            "Tanya doktor atau ahli farmasi terlebih dahulu.",
            "Mula dengan jumlah kecil dan perhatikan sebarang reaksi.",
          ]
        : [
            "If you still want to buy it: avoid completely if your allergy is severe.",
            "Ask your doctor or pharmacist first.",
            "Start with a small amount and watch for any reaction.",
          ]
      : ms
        ? [
            "Buat ujian tampalan pada lengan dalaman selama 48 jam.",
            "Mula dengan jumlah kecil.",
            "Perhatikan kemerahan, gatal atau bengkak.",
            "Berhenti dan rujuk doktor atau ahli farmasi jika ia berlaku.",
          ]
        : [
            "Patch test on the inner forearm for 48 hours.",
            "Start with a small amount.",
            "Watch for redness, itching or swelling.",
            "Stop and ask a doctor or pharmacist if it happens.",
          ];

  const tips = ms
    ? ["Gunakan seperti biasa dan hentikan jika kulit atau badan anda bertindak balas."]
    : ["Use as usual and stop if your skin or body reacts."];

  return { headline: verdictHeadline, reasons, whyForYou, ifYouStillBuy, tips };
}

/**
 * Run the writer: AI first, validated; fallback on any failure or
 * timeout (20 s). The verdict in `input` is authoritative.
 */
export async function writeAnalysis(
  input: WriterInput,
  config: { apiKey: string; baseUrl?: string; flashModel: string },
  call: (
    config: { apiKey: string; baseUrl?: string; flashModel: string },
    prompt: string
  ) => Promise<string> = (cfg, prompt) =>
    callFlash(
      { apiKey: cfg.apiKey, baseUrl: cfg.baseUrl, flashModel: cfg.flashModel } as Parameters<typeof callFlash>[0],
      prompt
    )
): Promise<WriterOutput & { usedFallback: boolean }> {
  // no key configured: go straight to the deterministic fallback
  if (!config.apiKey) {
    return { ...fallbackWriter(input), usedFallback: true };
  }

  const facts = {
    lang: input.lang,
    mode: input.mode,
    verdict: input.verdict,
    allergen_lines: input.allergenLines,
    custom_sensitivities: (input.profile?.custom ?? []).map((c) => c.name),
    ingredients: input.rules.ingredients.map((i) => ({
      name: i.name,
      status: i.status,
      tags: i.tags,
      rule_reason: input.lang === "ms" ? i.reason_ms : i.reason,
      good_sign: i.goodSign ?? false,
    })),
    notes: input.rules.notes.map((n) => ({
      code: n.code,
      text: input.lang === "ms" ? n.text_ms : n.text_en,
    })),
  };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    const response = await Promise.race([
      call(
        {
          apiKey: config.apiKey,
          baseUrl: config.baseUrl,
          flashModel: config.flashModel,
        },
        `${WRITER_PROMPT}\n\nFacts: ${JSON.stringify(facts)}`
      ),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("writer timeout")), 10_000)
      ),
    ]);
    clearTimeout(timer);

    const parsed = safeParseJson<Record<string, unknown>>(response);
    const valid = validateWriterOutput(parsed);
    // A2: reject a headline/reasons that mention an allergen the user
    // did not select (informational only)
    // BM glossary: reject mistranslated terms (e.g. "pengekang")
    if (
      valid &&
      !headlineMentionsUnselectedAllergen(valid, input.informationalAllergens ?? []) &&
      !bmOutputHasBadTerms(valid, input.lang)
    ) {
      return { ...valid, usedFallback: false };
    }
  } catch {
    // fall through
  }

  return { ...fallbackWriter(input), usedFallback: true };
}
