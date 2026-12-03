# Afiat concept

## Flow

Profile -> Scan label -> Review ingredients -> Analysis -> Verdict and tips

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
| Checked | Irritants, allergens, sensitisers, helpful ingredients | Allergens, sugar/sodium/fat vs conditions, additives, gluten, halal-doubtful ingredients |
| Conditions | Eczema, pityriasis alba, acne, rosacea, fragrance allergy | Diabetes, hypertension, allergies, coeliac, pregnancy |

## Knowledge approach

1. Ingredient knowledge base, filled from trusted sources (CIR, EU CosIng,
   DermNet, PubMed, Codex, Malaysian MOH/JAKIM) and cached after first lookup.
2. Profile matching: rules for known conflicts plus AI reasoning for the rest.
3. Plain-language output in the user's language, citing sources, saying
   "not enough information" instead of guessing.

## Principles

- Not a doctor: "may", never "will". Disclaimer on every result.
- Honest about gaps: "fragrance", "flavour" and unknown concentrations are
  flagged as unknown, not safe.
- The user can edit the extracted list and the profile at any time.
- Collect the minimum health data, send no personal identifiers to the AI.

## Out of scope

Medicine and drug interactions (shown as "coming soon"), barcode database,
shop prices.

## Open decisions

- ILMUcode API access and image (vision) support
- Hosting (target: afiat.alifdanialnasri.com via Cloudflare Tunnel)
- Firebase project ID
