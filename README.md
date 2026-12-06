# Afiat

> **Know what's in it.** *Tahu apa dalamnya.*

![Afiat cover](docs/brand/afiat-cover-1200x630.png)

Afiat is a bilingual (English and Bahasa Malaysia) web app that reads the ingredient
list on a **skincare, body care or food** label and tells you, in plain words, whether
the product looks OK **for you**. You choose your sensitivities, snap the label, check
the list the app read, and get a verdict with a simple explanation of every ingredient.

*Afiat* (عافية) means well-being and protection from harm.

**Hackathon project.** Built in one week for **ILMUcode: Jom Bina** (1 to 8 December
2026) by team **Nyctora**, using ILMUcode and the ILMU models. It is a working
prototype made for one real person, not a finished commercial product.

| | |
|---|---|
| **Live app** | https://afiat.alifdanialnasri.com |
| **Demo video** | [Watch the demo on YouTube (1:42)](https://www.youtube.com/watch?v=uuJOv0bDY8Q) ([copy in this repo](https://github.com/alifdanialnasri/afiat/blob/main/docs/demo/afiat-demo.mp4)) |
| **Code** | this repository |

---

## Who it is for

I built Afiat for someone close to me with sensitive, eczema-prone skin. Before buying
any skincare she photograph the ingredient list and look up every chemical name by
hand. It is slow, confusing without a chemistry background, and easy to get wrong.
People with food allergies or diet limits have the same problem with food labels.

## How it works

```
Pick sensitivities  ->  Scan label  ->  Review the list  ->  Analyse  ->  Verdict and tips
 (stored on device)    (photo/paste)    (you confirm it)    (code + AI)     (EN or BM)
```

1. **Choose your sensitivities** from a short list, for example eczema-prone skin,
   fragrance sensitivity, a peanut or wheat allergy, or low sugar, or type your own
   custom sensitivity. No sign-up.
2. **Scan** a photo of the ingredient list, upload one, or paste the ingredients.
3. **Review.** Two ILMU models read the photo in parallel. You see the extracted list,
   correct it, and tick that you checked it against the real label.
4. **Analyse.** A rules engine decides the verdict, an allergen detector checks the
   list, and an AI writer explains the result in simple language.
5. **Result.** A verdict (**Looks OK**, **Use caution** or **Better avoid**), why it
   matters for you, every ingredient explained, what to do if you still want to buy it,
   and usage tips. You can save it to your history on your device.

### Features

- Skincare, body care and food labels in one app
- English and Bahasa Malaysia interface and results
- Photo, upload or paste input, with a photo-size check and a retake prompt when a
  label cannot be read reliably
- Two readers cross-check each photo, and anything they disagree on is flagged
- A review step where you correct the list before anything is analysed
- A knowledge base of common skincare and food ingredients, with fuzzy matching for typos
- Allergen detection for wheat/gluten, milk, egg, soy, peanut, tree nuts, fish,
  shellfish, sesame and sulfites, plus the label's own "Contains / May contain" text
  quoted word for word
- Notes that apply to everyone, for example "source not stated, check certification"
- Custom sensitivities you type yourself, matched by the rules engine
- History and Safe picks stored only on your device
- A public Feedback page where anyone can leave a rated, moderated note
- Installable PWA, responsive layouts for phone and desktop

### Safety by design

- **Code decides the verdict, not the AI.** The verdict comes from a rules engine using
  your chosen sensitivities. The AI only writes the explanation, and its output is
  validated. If it fails or says something it should not, the app falls back to
  deterministic text written from the knowledge base, so a result always appears.
- **Allergens are never guessed by the AI.** They are detected by code from a fixed list.
- **Honest about gaps.** "Fragrance" and "natural flavour" hide their contents, labels do
  not list quantities, and sugar or salt warnings are estimated from ingredient order.
  The app says so instead of marking these as safe.
- **You confirm the list.** Photo reading can be wrong, so nothing is analysed until you
  tick that the list matches the label.

## Privacy

- Your sensitivities and history are stored **only on your own device**.
- There are **no accounts** and **no database of health information**. The only
  server-side data is the optional public Feedback page (see below), which never
  includes sensitivities, scans or anything health-related.
- A photo is used for one scan and is **never stored** by us. The scan result is not kept
  on the server. The photo is sent to the label-reading models (Gemini and ILMU) to read
  the text. It contains no profile data. Your sensitivities are never sent to Gemini, only
  to the ILMU model that writes the explanation.
- Your sensitivities are sent with each scan only to produce the analysis. Request bodies
  are never logged.
- The app does not collect names, emails or any identifiers.

## Tech stack

| Part | Technology |
|---|---|
| Client | React 19, TypeScript, Vite 6, React Router, installable PWA (vite-plugin-pwa) |
| Server | Node 22+, Express, TypeScript |
| AI | **Gemini** reads the label photo (main reader), with the ILMU models as fallback. ILMU API (OpenAI-compatible): `ilmu-vision-v1.3` is the second reader, `ilmu-glm-5.3-flash` is the fallback reader and writes the explanations, `ilmu-glm-5.3` writes ingredient cards for unknown ingredients |
| Data | JSON ingredient knowledge bases in `server/data/` (no database for scans) |
| Feedback | Firebase Firestore, accessed only by the server through the Admin SDK |
| Tests | Vitest (client and server) |

## Run it locally

**Prerequisites:** Node.js 22 or newer, and an ILMU API key from
<https://console.ilmu.ai/dashboard/keys>.

```bash
git clone https://github.com/alifdanialnasri/afiat.git
cd afiat
npm install
cp .env.example .env        # then put your key in ILMU_API_KEY
npm run dev                  # client on http://localhost:5173, API on :3000
```

Production-style run (the server serves the built app):

```bash
npm run build
npm start                    # http://localhost:3000
```

Tests:

```bash
npm test
```

### Configuration (`.env`)

| Variable | Purpose |
|---|---|
| `GEMINI_API_KEY` | Optional. Enables Gemini as the main label reader. Without it, ILMU reads labels. **Never commit it.** |
| `GEMINI_MODEL` | Optional. Default `gemini-3.5-flash` |
| `ILMU_API_KEY` | Your ILMU API key. **Never commit it.** Without it, analysis still works with built-in text but photo reading returns a friendly error. |
| `PORT` | Server port, default `3000` |
| `ILMU_MODEL_FLASH` | Optional. Default `ilmu-glm-5.3-flash` |
| `ILMU_MODEL_VISION` | Optional. Default `ilmu-vision-v1.3` |
| `FIREBASE_SERVICE_ACCOUNT_PATH` | Optional. Path to a Firebase service-account JSON **outside the repo**. Without it, feedback uses an in-memory store. |
| `ADMIN_TOKEN` | Optional. Enables the hide/delete moderation endpoints. |

### Try the pipeline from the command line

```bash
npm run try:extract -w server -- path/to/label.jpg      # read a photo
npm run try:analyze -w server -- list.txt demo           # analyse an ingredient list
```

Both read the key from `.env` and never print it.

## API

| Method and path | What it does |
|---|---|
| `GET /api/health` | Health check |
| `POST /api/extract` | Photo in, ingredient list, legibility and warnings out |
| `POST /api/extract-text` | Same, for pasted text |
| `POST /api/analyze` | Ingredient list plus sensitivities in, verdict and explanations out |
| `GET /api/feedback` | Public feedback cards and the average rating |
| `POST /api/feedback` | Submit feedback (validated, rate limited) |
| `POST /api/feedback/:id/report` | Report a card; 3 reports hide it |
| `POST /api/feedback/:id/hide`, `DELETE /api/feedback/:id` | Moderation, need the `X-Admin-Token` header |

## Project structure

```
client/   React PWA (screens, components, i18n, device storage)
server/   Express API (extraction, normaliser, rules, allergens, writer, knowledge base)
  data/   ingredient knowledge bases (skincare and food)
docs/     specs, UI direction, brand files and the prompts used to build the app
firestore.rules, firestore.indexes.json   Firestore rules (deny all clients) and index
```

## Known limitations

- **Very small or blurry photos can be misread.** In testing, a tiny low-resolution photo
  made both models invent a plausible but wrong list. That is why the size check, retake
  prompt and the review step exist. Always check the list against the label.
- Reading **Bahasa Malaysia labels** was not tested. The interface and results are in
  both languages, but label reading was tested on English labels only.
- The ingredient explanations are **general information drafted for this prototype and
  not yet reviewed by a clinician**. Use them as a starting point, not as advice.
- Feedback cards are public and moderated only automatically and by reports, so a
  harmful message could briefly appear before it is hidden.
- Verdicts depend on the sensitivities you choose. It does not check medicines or drug
  interactions (planned, out of scope for now).

## Built with ILMUcode, and who did what

This project was built for the **ILMUcode: Jom Bina** hackathon. The application code
was written with **ILMUcode**. **Claude (Anthropic)** assisted with planning, the build
specs and prompts in `docs/`, research on trusted ingredient sources, the draft ingredient
data in `docs/seed/`, the logo files in `docs/brand/`, and reviewing and testing the
result against sample labels. All of it is shared openly in this repository.

When the ILMUcode allowance ran out near the end of the week, the organisers confirmed
other AI tools may be used as long as at least 90% of the project comes from ILMUcode.
The only code written directly by Claude after that point is listed here:

- `7903ff5` Fix phone photos: stop applying EXIF rotation twice (`client/src/image.ts`)
- Gemini as the main label reader with ILMU fallback, and the partial-photo prompt
  (`server/src/ilmu.ts`, `server/src/extract.ts`, tests in `server/test/gemini.test.ts`)
- Fix: custom sensitivities were rejected by the server (`server/src/app.ts`, `server/test/custom.test.ts`)
- Fix: the skin and food custom-sensitivity boxes shared one text field
  (`client/src/screens/Sensitivities.tsx`, `client/tests/custom-inputs.test.tsx`)
- Fix: the selected Why / Tips tab turned pale on touch screens because `:hover` stuck after a tap
  (`client/src/theme.css`)
- Hardening before the public launch (`server/src/app.ts`, `server/src/rateLimit.ts`,
  `server/src/feedbackRoutes.ts`, tests in `server/test/hardening.test.ts`):
  security headers, per-route body limits (the earlier catch-all 8 MB parser overrode the
  1 MB and 8 KB limits), 413 and 400 instead of 500 for oversized or broken requests, and
  feedback limits that count only accepted posts (rejected posts get a 400 and no longer use
  up the hourly allowance, with a separate 40-attempts-an-hour cap)
- Sources and credits page, footer link and readable source labels
  (`client/src/sources.ts`, `client/src/screens/Sources.tsx`, `client/tests/sources.test.tsx`)

## Credits

- **ILMU** models and the ILMUcode platform by YTL AI Labs
- Fonts: **Fraunces** and **Inter** (SIL Open Font License), served via `@fontsource`
- Open-source libraries: React, Vite, React Router, Express, Vitest and others
- **Google Gemini** API for reading label photos
- Ingredient information was drafted with reference to public sources such as **CIR**,
  **EU CosIng**, **DermNet NZ**, **AAD**, **National Eczema Association**, **PubChem**,
  **MedlinePlus**, **NHS**, **WHO**, **EFSA**, **FDA**, **NIH ODS**, **MyHEALTH Malaysia**
  and **Open Food Facts**, written in our own words. No data from these sources is
  bundled and the app does not call them. The full list is in `docs/sources.md`.
- Logo and brand: an original mark drawn for this project (see `docs/brand/`)

## Real use

The demo video is a screen recording of a real scan on an iPhone: a real skincare product
(a d'Alba spray) was photographed with the camera, read by the two readers, checked and
analysed, then saved to the history on the phone. The result was **Use caution** because the
product contains fragrance. Nothing in that part was scripted. Only the short Bahasa Malaysia
clip is a scripted run on a second phone, and the video labels it as such.

_A quote from the person who used it can be added here with their agreement._

## Feedback

Anyone can leave public feedback (a star rating, a category and a short message) on the
Feedback page - no account needed. Messages are moderated automatically: links, emails,
phone numbers, identity numbers, profanity and spam-like input are rejected, and items
with 3 reports are hidden.

Feedback is stored in **Firebase Firestore**, which the **server only** accesses with the
Admin SDK - browsers never talk to Firebase, and Firestore rules deny all client access.
Documents contain only: nickname, rating, category, message, lang, createdAt, status -
never IPs, user agents or anything health-related. No request bodies are logged.

Server environment variables (in `.env`, never committed):

- `FIREBASE_SERVICE_ACCOUNT_PATH` - path to a service-account JSON file outside the repo
  (or `FIREBASE_SERVICE_ACCOUNT_JSON` with the JSON inline)
- `ADMIN_TOKEN` - token for the hide/delete moderation endpoints
  (`X-Admin-Token` header, compared in constant time)

Without these, feedback runs in an in-memory dev store and the page says so.

The Firestore rules (`firestore.rules`) and the index the list query needs
(`firestore.indexes.json`) are in the repo; deploy them with the Firebase CLI.

## Team

**Nyctora**: Alif Danial Nasri Nazrul Hisham (UniKL).

## Disclaimer

Afiat is **not medical advice**. Talk to your doctor or pharmacist before changing what
you use or eat. If you have a severe allergic reaction, call **999**.

## License

No open-source license has been chosen yet. The code is shared publicly for hackathon
judging.
