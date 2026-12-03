import en from "./en.json";
import ms from "./ms.json";

export type Lang = "en" | "ms";

export const dictionaries: Record<Lang, Record<string, string>> = {
  en,
  ms,
};

/**
 * Translate a dotted key in the active language, falling back to English,
 * then to the key itself. Supports a single {name} placeholder for
 * interpolation, e.g. t("sensitivities.count", { count: 3 }).
 */
export function translate(
  lang: Lang,
  key: string,
  vars?: Record<string, string | number>
): string {
  let text = dictionaries[lang][key] ?? dictionaries.en[key] ?? key;
  if (vars) {
    for (const [name, value] of Object.entries(vars)) {
      text = text.replace(`{${name}}`, String(value));
    }
  }
  return text;
}

/** Curried t() bound to a language, for use outside React components. */
export function tFor(lang: Lang) {
  return (key: string, vars?: Record<string, string | number>) =>
    translate(lang, key, vars);
}

export function detectLang(navigatorLanguage: string | undefined): Lang {
  return navigatorLanguage?.toLowerCase().startsWith("ms") ? "ms" : "en";
}

/** Time-of-day greeting key (06-11 morning, 12-16 afternoon, 17-22 evening, else night). */
export function greetingKey(date = new Date()): string {
  const h = date.getHours();
  if (h >= 6 && h < 12) return "greeting.morning";
  if (h >= 12 && h < 17) return "greeting.afternoon";
  if (h >= 17 && h < 23) return "greeting.evening";
  return "greeting.night";
}
