# Afiat UI direction

Reference: a soft, friendly "companion" app style (pastel gradient background,
white rounded cards, serif headings, a character illustration, dark pill
buttons, bottom tab bar). Take the look and feel, not the artwork: draw our own
original mascot and icons. Do not reuse the reference's characters or assets.

## Look and feel

- Background: soft mint to lilac gradient, calm and clean.
- Cards: white, 24 px radius, very soft shadow, generous padding.
- Headings: a serif display font (for example Fraunces or Playfair Display).
  Body: a clean sans (for example Inter or Plus Jakarta Sans). Use a Malay-
  friendly font with full diacritic support.
- Primary button: dark charcoal pill with white text and an icon.
- Tinted action cards in pastel pink, blue, peach and green, each with an icon.
- Mascot: one original, simple friendly character that changes expression with
  the verdict. Optional, can be a leaf/shield/droplet figure.
- Contrast: the reference uses light grey text that is hard to read. Keep body
  text at 4.5:1 or better, labels at 12 px or above, tap targets 44 px or more.
- Status is never colour alone: always icon plus word.

## Screens mapped to Afiat

| Reference screen | Afiat screen |
|---|---|
| Welcome ("personal mental health companion", Get started) | Onboarding: "Your personal ingredient companion. Know what's in it." Get started, then privacy note and sensitivities |
| Home: greeting, date, streak, "How are you feeling today?" | Home: "Selamat pagi / Good morning", date, chip "5 labels checked this week" (not a streak, no pressure), "What are you checking today?" with three icon choices: Skincare, Body care, Food |
| "Need immediate help?" dark button | Big dark pill "Scan a label". Below, a small line: "Severe allergic reaction? Call 999" |
| Four pastel cards (Mood Tracker, Mindful Master, Journal, Learning Hub) | Four cards: Recent scans, My sensitivities, Safe picks (saved products), Learn (ingredient glossary). Plus a greyed "Medicine check: coming soon" card |
| Bottom tabs: Home, Progress, Resources, Profile | Tabs: Home, History, [round Scan button in the centre], Learn, Profile |
| Your Progress (Week / Month tabs) | History with filter tabs: All / Skincare / Food, and verdict filter |
| Badges Earned grid | Ingredient chips on the result, coloured by status (flagged first), tap for details |
| Music player (progress bar, controls) | Scan progress card: photo thumbnail, progress bar and steps ("Reading label", "Checking 14 ingredients", "Writing your result"), cancel button |
| Profile | Profile: language EN/BM, My sensitivities chips, "Stored only on this device", demo profile, "Delete all my data" |

## Result screen layout

1. Hero card in the verdict tint with the mascot expression and the headline:
   Looks OK (green, check icon), Use caution (amber, alert icon), Better avoid
   (red, stop icon), plus the top 1 to 3 reasons in plain words.
2. Segmented tabs like the reference's Week / Month: **Ingredients | Why |
   Tips**.
   - Ingredients: flagged ones first as large chips and rows, with a one-line
     plain explanation. Expand for details and source links.
   - Why: how your sensitivities matched, allergens found, the printed
     "Contains" statement quoted exactly, notes (list edited, photo quality).
   - Tips: "If you still want to buy" accordion, usage or consumption tips.
3. Footer: "Not medical advice. Check with your doctor or pharmacist."
4. Actions: Save to Safe picks, Scan another.

## Scan and review screens

- Scan: camera guidance frame "Fill the frame with only the ingredient list".
  Warning card (amber) if the photo is too small.
- Review: ingredient rows as editable pills, amber "check this" badge, banner for
  partial legibility, a checkbox "I checked this against the label", dark pill
  "Analyse".

## Motion and states

Gentle fades and card slides, a small mascot animation on the result, skeleton
loaders on cards, friendly empty states ("No scans yet. Try your first label"),
friendly errors with a retry button. Respect reduced-motion settings.

## Language

Every string in EN and BM. Greeting by time of day: Selamat pagi, Selamat
tengah hari, Selamat petang, Selamat malam. Keep BM natural and short.
