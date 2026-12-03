import { useLang } from "../i18n/LangContext";

export function DisclaimerFooter() {
  const { t } = useLang();
  return (
    <p className="footnote" role="note">
      {t("disclaimer.notMedical")}
    </p>
  );
}
