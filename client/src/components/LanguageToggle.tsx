import { useLang } from "../i18n/LangContext";
import type { Lang } from "../i18n";

export function LanguageToggle() {
  const { lang, setLang, t } = useLang();

  const options: { value: Lang; labelKey: string }[] = [
    { value: "en", labelKey: "lang.en" },
    { value: "ms", labelKey: "lang.ms" },
  ];

  return (
    <div
      className="lang-toggle"
      role="group"
      aria-label={t("profile.language")}
      data-active={lang}
    >
      <span className="lang-thumb" aria-hidden="true" />
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          aria-pressed={lang === opt.value}
          onClick={() => setLang(opt.value)}
        >
          {t(opt.labelKey)}
        </button>
      ))}
    </div>
  );
}
