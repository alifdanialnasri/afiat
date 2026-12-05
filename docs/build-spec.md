# Afiat build spec (v1)

Audience: ILMUcode (the coding tool that builds Afiat). Read `README.md` and
`docs/concept.md` first. This file is the source of truth for what to build.

## 0. Hard constraints (hackathon T&Cs)

- Live URL must work without login, so judges can use it. No accounts.
- Do NOT store health data server-side, and do not log request bodies. The
  profile lives on the device only and is sent per request for analysis.
- Do NOT collect religious info. "Halal-doubtful" is a universal info flag
  shown to everyone, never a profile setting.
- No secrets in the repo. `ILMU_API_KEY` comes from the environment (`.env`,
  gitignored, `.env.example` committed).
- Submissions in English or Bahasa Malaysia. UI is bilingual (EN / BM).
- Every result shows "Not medical advice".

## 1. Stack

- Frontend: Vite + React + TypeScript PWA (installable, camera via
  `<input type="file" accept="image/*" capture="environment">`, works on
  iPhone Safari and Android Chrome). Mobile-first. i18n via two JSON files.
- Backend: Node 20 + Express (one small server, also serves the built frontend).
  Stateless. Deployed on the VPS behind the Cloudflare Tunnel.
- AI: ILMU API, OpenAI-compatible, `https://api.ilmu.ai/v1`, Bearer key.
  Models: `ilmu-vision-v1.3`, `ilmu-glm-5.3-flash`, `ilmu-glm-5.3`.
  Non-streaming calls time out at about 110s. Set `reasoning_effort: "low"` on
  GLM models. Use `max_tokens` of 3000 to 4000 for label extraction.
- No database. Ingredient knowledge is a JSON file in the repo plus an
  in-memory/disk cache of AI-generated ingredient cards (ingredient facts
  only, never user data).

## 2. Screens (mobile first)

Visual design and layout come from `docs/ui-design.md` (pastel companion style,
bottom tab bar with a centre Scan button, tabbed result). Where the two differ,
the UI file wins for look and layout, this file wins for behaviour.

1. **Home**: big "Scan a label" button, "Paste ingredients instead", recent
   scans (device only), language toggle EN/BM, a greyed "Medicine check: coming
   soon" card.
2. **My sensitivities** (first run and editable): chips, no free text. Skincare:
   eczema-prone / very dry skin, fragrance sensitivity, acne-prone, rosacea,
   contact allergy to preservatives, sensitive skin (general). Food: peanut,
   tree nuts, milk, egg, wheat/gluten, soy, fish, shellfish, sesame, low sugar,
   low sodium. A "Try demo profile" button fills a sample persona.
   Show: "Stored only on this device."
3. **Scan**: guidance overlay ("Fill the frame with only the ingredient list,
   good light, no glare"). Client checks the image: if the short side is under
   400 px or file is tiny, warn "Photo is too small to read reliably, retake
   closer" and block until the user retakes or confirms "use anyway".
   Downscale the long side to 1600 px, JPEG 0.85, before upload.
4. **Review ingredients**: editable list (add, remove, edit, reorder). Banner if
   `legibility` is partial/poor or the two readers disagree. Disagreeing items
   get a "check this" badge. A checkbox "I checked this against the label" must
   be ticked before Analyse is enabled. Show the quoted "Contains / May
   contain" sentence only if one was read verbatim.
5. **Result**: see section 6.
6. **History** (device only) and **Settings** (language, clear all data).

## 3. API (all stateless, no body logging)

`POST /api/extract` body `{ image: "data:image/jpeg;base64,...", lang, imageMeta: { width, height } }`
(width/height are those of the ORIGINAL photo before downscaling, measured on the client; used for the `low_resolution` warning)
Runs two ILMU calls in parallel (section 4), reconciles, returns:
```json
{
  "mode": "skincare|bodycare|food|unknown",
  "legibility": "clear|partial|poor",
  "ingredients": [{"name":"Cetyl Alcohol","flags":["check"]}],
  "label_statements": {"contains":"CONTAINS: WHEAT.", "may_contain":null},
  "warnings": ["low_resolution","readers_disagree"],
  "unreadable": "..."
}
```
`POST /api/extract-text` body `{ text, lang }` for pasted ingredients: parse
only (flash, text), same response shape, `legibility: "clear"`.

`POST /api/analyze` body:
```json
{ "mode":"skincare","lang":"en|ms",
  "profile":{"skin":["eczema_prone","fragrance_sensitive"],"food":["peanut"]},
  "ingredients":["Water","Glyceryl Stearate","Fragrance"],
  "edited": true, "legibility":"clear" }
```
returns the result object in section 6. `GET /api/health` returns `{ok:true}`.

Server rules: JSON body limit 8 MB, per-IP rate limit (e.g. 20 req/min on
extract, 60/min on analyze), strict CORS (same origin), no logging of `image`,
`profile`, `ingredients`. Return friendly errors; on ILMU 429/5xx retry once.

## 4. Extraction pipeline

1. Run in parallel:
   - Reader A `ilmu-glm-5.3-flash` (low reasoning): image to structured JSON
     (prompt in 4.1). Authoritative for structure, flattening and legibility.
   - Reader B `ilmu-vision-v1.3`: image to a raw transcription of the
     ingredient text (prompt in 4.2). Used as a second opinion.
2. Normalise (code, not AI): see 4.3.
3. Compare normalised sets. Items in only one reader's output get the `check`
   flag. If overlap is under 60% add `readers_disagree`.
4. Set `warnings`: `low_resolution` if the image short side is under 400 px;
   `partial_legibility` if reader A says partial/poor.
5. If reader A returns `legibility: "poor"` or no ingredients, return an empty
   list with a clear message. Never fill in "typical" ingredients.

Test findings that drive this (ILMU models, 8 sample labels):
- Clear, rotated and hand-held photos read perfectly.
- A tiny 288x600 whole-tube photo was hallucinated by BOTH models. The vision
  model rated it "clear" and even listed ingredients the product says it does
  not contain. Never trust its self-reported confidence. Stricter prompts did
  not fix it, so the size gate and review step are required.
- The vision model invented "Contains/May contain" allergen statements on two
  food labels. Allergens must NOT come from model-filled fields (see 4.4).

### 4.1 Reader A prompt (flash, image)

```
Read this product label photo and transcribe it. Use only text you can actually
read. Return JSON only: {"product_type":"skincare|bodycare|food|unknown",
"legibility":"clear|partial|poor","ingredients":["..."],
"contains_statement":"verbatim text of a printed Contains/Allergen sentence or null",
"may_contain_statement":"verbatim text of a printed May contain sentence or null",
"unreadable":"what you could not read"}.
Include active and inactive ingredients. Flatten bracketed sub-ingredients into
separate items. Split "(and)" groups. Keep names as printed. Do not guess
unreadable words. Do not add typical ingredients. If you cannot read the list,
return an empty ingredients array and legibility "poor".
```

### 4.2 Reader B prompt (vision)

```
Transcribe the ingredient list exactly as printed, in order. Output plain text
only. If part is unreadable write [unreadable]. Do not guess.
```

### 4.3 Normalisation (code)

Strip code fences and parse JSON safely; drop items "and", "with", "contains
2% or less of"; remove "processed with alkali", "for freshness", "(color
added)" style qualifiers into an attached note; split on top-level commas and
"(and)"; trim trailing periods; dedupe case-insensitively keeping the first;
fix known typos by fuzzy match (Levenshtein) against the knowledge base names
and aliases (for example "Cetostearly alcohol" becomes "Cetostearyl Alcohol").
Treat "Aqua", "Water", "D.M. Water" as the same ingredient (aliases).

### 4.4 Allergens (code, deterministic)

Never ask a model for the allergen list. Detect allergens from the confirmed
ingredient list with a rule table (alias matching, case-insensitive):
wheat/gluten (wheat, wheat flour, enriched flour, barley, malt, rye, spelt,
semolina, cracker meal, modified wheat starch), soy (soy, soybean, soy
lecithin), milk (milk, cream, dried cream, whey, casein, lactose, butter,
ghee), egg (egg, albumen, lysozyme), peanut, tree nuts (almond, cashew, walnut,
hazelnut, pistachio, pecan, macadamia, coconut as "tree nut (varies)"),
fish, shellfish (prawn, shrimp, crab, lobster), sesame, gelatin (animal
source). "Natural flavor" and "Fragrance/Parfum" are unknowns: flag "may hide
allergens". Add the verbatim label statement separately, clearly labelled
"Printed on the label".

## 5. Rules engine (code decides the verdict, AI only explains)

Each knowledge-base ingredient has: `id`, `inci_name`, `aliases[]`,
`category`, `plain_en`, `plain_ms`, `tags[]`, `sources[]` (curated URLs).
Profile chips map to tags with a severity:

| Profile chip | Tag | Severity |
|---|---|---|
| eczema_prone, very dry skin | fragrance, essential_oil, denatured_alcohol, sulfate_surfactant, formaldehyde_releaser, isothiazolinone, harsh_exfoliant (AHA/BHA/retinoid), menthol_camphor, lanolin | caution (avoid for fragrance/essential oil/isothiazolinone when profile says contact allergy) |
| fragrance_sensitive | fragrance, essential_oil, fragrance_allergen (linalool, limonene, citronellol, etc.) | avoid |
| contact_allergy_preservatives | formaldehyde_releaser, isothiazolinone, paraben (if chosen) | avoid |
| acne_prone | high-comedogenic oils/esters (isopropyl myristate, coconut oil, etc.) | caution |
| rosacea / sensitive | denatured_alcohol, menthol_camphor, fragrance, harsh_exfoliant | caution |
| peanut, tree_nuts, milk, egg, wheat, soy, fish, shellfish, sesame | allergen (section 4.4) | avoid; "may contain" statement adds caution |
| low_sugar | sugar, corn syrup, HFCS, dextrose, fructose, glucose syrup, honey, maltodextrin, sweeteners listed first | caution |
| low_sodium | salt, sodium (non-functional forms), MSG, sodium nitrite | caution |

Universal info flags (shown to everyone, never need a profile): "may contain
animal-derived or halal-doubtful ingredients, check certification" for gelatin,
carmine (E120), lard/tallow, alcohol, L-cysteine; "unknown composition" for
fragrance/parfum and natural/artificial flavor; "contains known allergen
cross-reactants".

Helpful ingredient notes for eczema/dry skin (positive): ceramides, glycerin,
petrolatum, squalane, allantoin, panthenol, colloidal oatmeal, zinc oxide.
Treat as "good sign", never as a promise.

Verdict: any `avoid` hit gives **Better avoid**; else any `caution` hit or an
unknown-composition item that matches the profile gives **Use caution**; else
**Looks OK**. If the list was edited by the user, or legibility was partial, or
the photo was too small, append "based on the list you confirmed" and never
upgrade confidence. The AI must not change the verdict.

IMPORTANT: the tag assignments above are a starting point and must be verified
against the sources in section 7 before the demo. Do not present any rule as
medical fact. Wording is always "may", "can".

## 6. Analyze and result

`/api/analyze` does: normalise the confirmed list, look up each ingredient in
the knowledge base (exact, alias, fuzzy). For unknown ingredients call
`ilmu-glm-5.3` (low effort) once per batch to create a short card
`{plain_en, plain_ms, tags, uncertainty}` marked `source: "ai_generated"`
with NO invented URLs, then cache it (ingredient facts only). Apply the rules
engine, then call `ilmu-glm-5.3-flash` to write: per-ingredient plain-language
line tied to the user's profile, "what could happen if you buy it anyway", and
usage/consumption tips, in `lang`. The prompt gets the facts and the verdict
and must not contradict them.

Result JSON:
```json
{
  "verdict":"ok|caution|avoid",
  "headline":"...",
  "reasons":["top 1 to 3 reasons"],
  "ingredients":[{"name":"Fragrance","status":"avoid|caution|ok|unknown",
     "what_it_does":"plain language, no jargon","why_for_you":"...",
     "source":{"type":"curated|ai_generated","links":["..."]}}],
  "allergens":{"detected":["wheat","soy"],"label_statement":"CONTAINS: WHEAT."},
  "if_you_still_buy":["patch test on inner forearm for 48 hours", "..."],
  "tips":["..."],
  "notes":["List was edited by you","Photo was low quality"],
  "disclaimer":"Not medical advice. ..."
}
```
Render: colour-coded verdict banner (green/amber/red, with icon and text, not
colour alone), top reasons, ingredient list grouped by status (flagged first),
expandable details, "If you still want to buy" accordion, tips, disclaimer.
Label AI-generated entries "AI explanation, not verified".

Prompt rules for the writer model: use simple words for non-experts (no
chemistry jargon without a plain explanation), use "may/can", never diagnose or
promise safety, say "not enough information" for unknowns, never give dosage or
medicine advice, write in `lang` (`en` or `ms`; BM must be natural Malaysian
Malay, not machine-literal).

## 7. Knowledge base seed and approved sources

File `server/data/ingredients.json`. Seed the 150 to 250 most common skincare
and food ingredients, including all ingredients from the 8 sample labels. Claude
(the planning assistant) prepares the seed in `docs/` for human review; ILMUcode
loads and uses it. Entries not yet reviewed are tagged `reviewed:false` and shown
as "AI explanation, not verified". The app never browses the web live: facts are
written in advance from the sources below, in our own words, with a link back.

Approved sources (curated `sources` links may only point to these). The full, current
list with usage notes and tested APIs is in `docs/sources.md`; this table is the summary:

| Use | Source | Notes |
|---|---|---|
| Skincare safety | CIR (cir-safety.org), EU CosIng (ec.europa.eu/growth/tools-databases/cosing), DermNet (dermnetnz.org), AAD (aad.org), National Eczema Association (nationaleczema.org) | Primary for cosmetic ingredients and skin conditions. INCIDecoder (incidecoder.com) is for reading only, not for in-app links |
| Chemical identity, synonyms | PubChem (pubchem.ncbi.nlm.nih.gov) | Has a free REST API, good for names and CAS numbers |
| Food additives, E-numbers | EFSA (efsa.europa.eu), FDA additive listings (fda.gov), WHO/Codex | Official safety limits and approvals |
| Packaged food, additives, allergens | Open Food Facts (world.openfoodfacts.org) | Free API and ingredient/additive taxonomies. Open data licence (ODbL): credit it in the app and README |
| Supplements and herbal extracts | MedlinePlus (medlineplus.gov), NIH ODS (ods.od.nih.gov) | Public-domain US government text, plain language |
| General health context | MedlinePlus, NHS (nhs.uk/conditions), Mayo Clinic, WHO, CDC | Condition and symptom background |
| Research evidence | PubMed, Cochrane Library | For "what the evidence says" notes |
| Malaysia | MOH / NPRA (npra.gov.my) for cosmetics and products, MyHEALTH Malaysia (myhealth.gov.my) | Local regulatory context, and BM health wording |

Not used in the product: medicine dosing, drug interaction and medicine
databases (Drugs.com, NHS Medicines A to Z, MedlinePlus drug pages, DailyMed,
openFDA, RxNav). Medicine checks are out of scope ("coming soon"). The app
never calls any of these sites or APIs at runtime.

Rules for using sources:
- Write the explanations in our own words and link to the source. Do not copy
  text from Drugs.com, NHS or other copyrighted sites. Short quotes with a link
  are fine.
- Credit third-party data in the app footer and README (T&Cs 9.4), including
  Open Food Facts attribution.
- Prefer one or two strong sources per ingredient over a long link list.
- ClinicalTrials.gov, TRIP and Google Scholar are for our own research only, not
  for in-app links.

## 8. i18n

`src/i18n/en.json`, `src/i18n/ms.json`. All UI strings go through `t()`. Language
toggle persists on the device. Result text is generated in the chosen language.
Label reading is English-tested; BM label reading is untested and should be
described that way in the submission.

## 9. Privacy and safety UI

- First-run notice: what is stored (profile on this device only), what is sent
  (photo and chosen sensitivities, for this scan only), what is not kept.
- Settings has "Delete all my data".
- Disclaimer on every result and in the footer.
- Do not show the real user's personal profile in the demo. Use the demo
  persona.

## 10. Acceptance tests (use `samples/`, which is gitignored)

| Sample | Expectation |
|---|---|
| 1.jpg (skincare, clear) | 18 ingredients; "Fragrance" flagged for fragrance-sensitive profile; verdict caution/avoid |
| 2.jpeg (tiny tube) | MUST show low-resolution warning; must not silently produce a confident list; review step required |
| 3.jpeg | Contains DMDM hydantoin ("Dimethylol dimethyl hydantoin") flagged as formaldehyde releaser for eczema/contact-allergy profile |
| 4.jpeg (rotated) | 12 ingredients incl. Alcohol Denat. flagged for eczema-prone |
| 5.jpg | "(and)" groups split, no stray "and" items; no duplicates |
| 6.jpeg (food) | Wheat allergen detected; printed statement shown verbatim: "CONTAINS: Wheat." |
| 7.jpeg (blurry) | Reviewed warning shown; NO invented allergen statement |
| 8.jpg (long food) | Soy and wheat and milk (dried cream) and gelatin detected by rules; no invented "contains" statement |

Plus: extraction under about 12s, analyze under about 15s, works on iPhone Safari
and Android Chrome, installable, offline shell loads.

## 11. Build order (target: submit 7 Dec evening)

- Day 1 (4 Dec): scaffold, i18n, profile (device storage), scan and resize,
  `/api/extract`, review screen.
- Day 2 (5 Dec): rules engine, allergen detection, knowledge base seed, analyze,
  result screen.
- Day 3 (6 Dec): polish, PWA, deploy to VPS, real-user session with the user.
- Day 4 (7 Dec): fix issues from real use, record demo, write submission, final
  deploy check. 8 Dec morning is buffer only.

## 12. Submission checklist

- Live URL (works without login, stays up until 14 Dec; top 10 until finals).
- Public GitHub repo with real commits from 1 to 7 Dec, no secrets.
- 2-minute demo video: problem, scan, review, verdict, tips, EN/BM toggle.
- One line on who it is for, plus proof the real user used it (with her clear
  agreement, no personal health details shown).
- Credit third-party tools used (libraries, ILMU models, any other assistants).
