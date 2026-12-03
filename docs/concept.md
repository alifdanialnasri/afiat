# Afiat concept

## Flow

Sensitivities (on device) -> Scan label -> Review ingredients -> Analysis ->
Verdict and tips

## Result screen

- Verdict: Looks OK / Use caution / Better avoid, with the top reasons
- Ingredient list: colour tag, one-sentence plain-language explanation, why it
  matters for this user
- If you still want to buy: what could happen, how to lower the risk
- Tips: how to use (skincare, body care) or consume (food)
- Sources: a link per ingredient

## One engine, three modes

| | Skincare / body care | Food |
|---|---|---|
| Checked | Irritants, allergens, sensitisers, helpful ingredients | Allergens, sugar/sodium/fat, additives, gluten, halal-doubtful ingredients |
| Example sensitivities | Eczema-prone skin, fragrance sensitivity, acne-prone | Nut allergy, gluten, low sugar, low sodium |

Skincare is built first. Food is a stretch goal.

## Data and privacy (hackathon T&Cs section 16.2)

The organisers confirmed that a user-entered profile kept on the device and
sent transiently for analysis is acceptable.

- Profile lives on the device only (IndexedDB / localStorage). No accounts.
- The server stores no health data and logs no profile contents.
- Profile is chosen from generic sensitivity chips, no free-text medical history.
- A demo profile is provided for judges and for the demo video.
- Firebase Auth is dropped: there is nothing to sync, and judges must be able to
  use the app without logging in.

## Knowledge approach

1. Ingredient knowledge base, seeded from trusted sources (CIR, EU CosIng,
   DermNet, PubMed, Codex, Malaysian MOH/JAKIM) and cached after first lookup.
2. Profile matching: rules for known conflicts plus AI reasoning for the rest.
3. Plain-language output in the user's language, citing sources, saying
   "not enough information" instead of guessing.

## ILMU models

- `ilmu-vision-v1.3`: read the label photo (OCR). `ilmu-glm-5.3-flash` can also
  read images and will be compared.
- `ilmu-glm-5.3`: analysis, verdict, explanations (low reasoning effort).
- `ilmu-glm-5.3-flash`: cleanup, EN/BM translation, formatting.
- `bge-m3`: multilingual ingredient matching (BM/EN synonyms).
- API: OpenAI-compatible, `https://api.ilmu.ai/v1`, 60 requests per minute per
  model. A thin backend keeps the API key secret and rate-limits public use.

## Principles

- Not a doctor: "may", never "will". Disclaimer on every result.
- Honest about gaps: "fragrance", "flavour" and unknown concentrations are
  flagged as unknown, not safe.
- The user can edit the extracted list and the sensitivities at any time.
- Collect nothing the build does not need.

## Out of scope

Medicine and drug interactions (shown as "coming soon"), barcode database,
shop prices, accounts and cross-device sync.

## Open decisions

- Hosting (target: afiat.alifdanialnasri.com via Cloudflare Tunnel)
- Whether food mode makes it into the submission
