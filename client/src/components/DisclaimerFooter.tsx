import { Link } from "react-router-dom";
import { useLang } from "../i18n/LangContext";

export function DisclaimerFooter() {
  const { t } = useLang();
  return (
    <p className="footnote" role="note">
      {t("disclaimer.notMedical")} · <Link to="/sources">{t("footer.sources")}</Link>
    </p>
  );
}
