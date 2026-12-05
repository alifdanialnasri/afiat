# Information resources

Reference sources used to **read and then write** the ingredient explanations in
`server/data/` and `docs/seed/`. Updated 5 Dec 2026.

**Rules for every source**

- Read the page, then write the explanation **in our own words** and link back. Do not
  copy text. Most of these sites do not allow copying; short quotes with a link are fine.
- Curated ingredient entries may link only to the sites in sections 1 to 6.
- The app never fetches these sites or APIs while running. Nothing a user scans or
  chooses is ever sent to them. They are used offline, by people, when drafting data.
- Credit third-party data in the README (hackathon T&Cs 9.4). Open data such as Open
  Food Facts and Open Beauty Facts is licensed under ODbL, so credit it if any of it is used.

## 1. General health (conditions, symptoms, treatments)

| Site | Use |
|---|---|
| MedlinePlus (medlineplus.gov) | Plain-English pages for most conditions and medicines |
| NHS (nhs.uk/conditions) | Simple condition pages, "when to see a doctor" guidance |
| Mayo Clinic (mayoclinic.org) | Detailed causes, symptoms, treatment |
| WHO (who.int) | Global health facts and fact sheets |
| CDC (cdc.gov) | Infections, vaccines, prevention |
| MyHEALTH Malaysia (myhealth.gov.my) | Ministry of Health guidance, English and Malay. Useful for BM wording. The domain did not resolve when checked on 5 Dec 2026, so it is not linked in the app until the correct address is confirmed |

## 2. Skincare and body care chemicals

| Site | Use |
|---|---|
| EU CosIng | Official function and legal limits of each cosmetic ingredient (no API, search the site or download the dataset) |
| Cosmetic Ingredient Review (cir-safety.org) | Expert safety reports |
| PubChem (pubchem.ncbi.nlm.nih.gov) | Chemical identity, synonyms, hazards |
| INCIDecoder (incidecoder.com) | Plain explanation of ingredients. Read for understanding only, do not copy |

## 3. Skin conditions

| Site | Use |
|---|---|
| DermNet (dermnetnz.org) | Dermatologist-written pages on skin conditions and allergens |
| American Academy of Dermatology (aad.org) | Skin care guidance per condition |
| National Eczema Association (nationaleczema.org) | Ingredients to avoid with eczema |

## 4. Food, additives and allergens

| Site | Use |
|---|---|
| EFSA (efsa.europa.eu), FDA additive listings (fda.gov), WHO/Codex | Additive safety limits and approvals |
| Open Food Facts (world.openfoodfacts.org) | Packaged food, additive and allergen taxonomies (ODbL) |

## 5. Nutrition and supplements

| Site | Use |
|---|---|
| NIH Office of Dietary Supplements (ods.od.nih.gov) | Fact sheets per vitamin, mineral, supplement |
| Examine (examine.com) | Research summaries. Part of it needs a paid account, so do not rely on it for in-app links |

## 6. Research and Malaysian context

| Site | Use |
|---|---|
| PubMed (pubmed.ncbi.nlm.nih.gov), Cochrane Library (cochranelibrary.com) | "What the evidence says" notes. For eczema, search "atopic dermatitis" |
| NPRA Malaysia (npra.gov.my) | Check that a product is registered in Malaysia, local regulatory context |

## 7. Medicines (not used in the product yet)

Medicine checks are "coming soon". These are references for that future work only. They
must not be used for any verdict or text today.

| Site | Use |
|---|---|
| NHS Medicines A to Z (nhs.uk/medicines), MedlinePlus Drugs (medlineplus.gov/druginformation.html) | Plain-language medicine pages |
| DailyMed (dailymed.nlm.nih.gov) | Official US drug labels with exact doses |
| Drugs.com | Drug pages and interaction checker. Copyrighted, no copying or scraping |

Search tip: US sites use "acetaminophen" where Malaysia and the UK say "paracetamol".

## APIs (tested 5 Dec 2026, no key sent)

The app does not call any of these. If one is used later, check its rate limits and terms
first, and never send user data to it. Test results are only about whether the example URL answered.

| API | Gives | Result |
|---|---|---|
| openFDA | US drug labels, reports, recalls | 200 |
| RxNav (RxNorm) | Drug names, ingredients, brand and generic | 200 |
| DailyMed | Official drug labels | 200 |
| MedlinePlus Web Service | Health topic summaries | 200 |
| NLM Clinical Tables | Condition names, ICD-10 codes, autocomplete | 200 |
| WHO GHO | Health statistics by country | 200 |
| PubChem PUG REST | Chemical properties, hazards, synonyms | 200 |
| Open Beauty Facts | Cosmetic products and ingredient lists | 200 |
| Open Food Facts | Food products, nutrients, ingredients | 200 |
| PubMed E-utilities | Search medical papers | 200 |
| Europe PMC | Papers, many with free full text | 502 then 503 (unavailable when tested, may be temporary) |
| ClinicalTrials.gov v2 | Trials by condition or drug (own research only, not for in-app links) | 200 |

Need registration, not used: WHO ICD-11 API, USDA FoodData Central, NHS Website Content API.
