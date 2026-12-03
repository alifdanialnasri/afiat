# Prompts to give ILMUcode

Start a fresh ILMUcode session per step. Use `ilmu-glm-5.3` for steps 1, 3, 4 and
`ilmu-glm-5.3-flash` for small fixes. After each step run it, then commit.

Every prompt begins with:

> Read README.md, docs/concept.md, docs/build-spec.md and docs/ui-design.md in this repo first. They
> are the source of truth. Follow the hard constraints in section 0. Never put the
> ILMU API key in code; read `ILMU_API_KEY` from the environment and add a
> `.env.example`.

## Step 1: scaffold and shell

Build the Vite + React + TypeScript PWA and the Express server skeleton from
section 1. Add EN/BM i18n with a language toggle, the Home screen, the "My
sensitivities" screen with chips and the "Try demo profile" button (profile saved
in localStorage only), Settings with "Delete all my data", the disclaimer
footer, and `GET /api/health`. Make it installable (manifest, service worker).
Mobile-first, clean, accessible (contrast, tap targets, not colour-only status).

## Step 2: scan and extract

Implement the Scan screen (guidance, client-side size check, downscale to 1600 px
JPEG 0.85) and `POST /api/extract` and `POST /api/extract-text` exactly as in
sections 3 and 4: two readers in parallel, normalisation, disagreement flags,
warnings, no body logging, rate limiting, one retry on 429/5xx. Build the Review
screen with editable list, "check this" badges, banners, and the "I checked this
against the label" gate. Add unit tests for the normaliser using the typo and
"(and)" cases from section 4.3.

## Step 3: rules and analysis

Implement the allergen detector (4.4), the rules engine and verdict (section 5),
the knowledge-base loader with alias and fuzzy matching, the unknown-ingredient
card generation with caching (section 6), `POST /api/analyze`, and the Result
screen. The verdict is decided by code; the model only writes explanations in the
chosen language and must not contradict it. Add tests for the verdict logic and
allergen detection using the acceptance table in section 10.

## Step 4: knowledge base and polish

Load `server/data/ingredients.json` from the reviewed seed file provided in
`docs/`. Show curated source links, mark unreviewed entries as "AI explanation, not
verified". Add History (device only), first-run privacy notice, error and empty
states, loading progress ("Reading label...", "Checking N ingredients..."), and
BM translations for every string.

## Step 5: deploy

Add a production build, a `npm start` that serves the built frontend from the
Express server on `PORT`, a systemd user service file template, and a README
section for running on the VPS. Deployment itself is done by the owner.

## Step 6: fixes from real use

Paste the problems found in the real-user session and fix them one by one.
