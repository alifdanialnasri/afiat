/**
 * Device-only storage helpers. Everything Afiat persists lives in
 * localStorage under "afiat." prefixed keys; nothing leaves the device.
 */

import type { Lang } from "./i18n";
import type { SensitivityProfile } from "./sensitivities";

const PREFIX = "afiat.";

export const STORAGE_KEYS = {
  lang: `${PREFIX}lang`,
  onboarded: `${PREFIX}onboarded`,
  profile: `${PREFIX}profile`,
  mode: `${PREFIX}mode`,
} as const;

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // storage unavailable (private mode) - the app still works, just
    // does not persist
  }
}

export function getLang(): Lang | null {
  const value = read(STORAGE_KEYS.lang);
  return value === "en" || value === "ms" ? value : null;
}

export function setLang(lang: Lang): void {
  write(STORAGE_KEYS.lang, lang);
}

export function isOnboarded(): boolean {
  return read(STORAGE_KEYS.onboarded) === "true";
}

export function setOnboarded(value: boolean): void {
  write(STORAGE_KEYS.onboarded, String(value));
}

export function getProfile(): SensitivityProfile {
  const value = read(STORAGE_KEYS.profile);
  if (!value) return { skin: [], food: [], custom: [] };
  try {
    const parsed = JSON.parse(value) as SensitivityProfile;
    const customs = Array.isArray(parsed.custom)
      ? parsed.custom
          .filter(
            (c) =>
              c &&
              typeof c.name === "string" &&
              (c.group === "skin" || c.group === "food")
          )
          .map((c) => ({ name: String(c.name).slice(0, 40), group: c.group }))
      : [];
    return {
      skin: Array.isArray(parsed.skin) ? parsed.skin : [],
      food: Array.isArray(parsed.food) ? parsed.food : [],
      custom: customs,
    };
  } catch {
    return { skin: [], food: [], custom: [] };
  }
}

export function setProfile(profile: SensitivityProfile): void {
  write(STORAGE_KEYS.profile, JSON.stringify(profile));
}

export function getMode(): string | null {
  return read(STORAGE_KEYS.mode);
}

export function setMode(mode: string): void {
  write(STORAGE_KEYS.mode, mode);
}

/** Remove every afiat.* key from localStorage ("Delete all my data"). */
export function deleteAllData(): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (key?.startsWith(PREFIX)) keys.push(key);
    }
    for (const key of keys) window.localStorage.removeItem(key);
  } catch {
    // nothing to clear
  }
}
