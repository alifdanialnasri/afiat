import { NavLink, useNavigate } from "react-router-dom";
import { useLang } from "../i18n/LangContext";
import { HomeIcon, HistoryIcon, ScanIcon, LearnIcon, ProfileIcon } from "./Icons";

export function TabBar() {
  const { t } = useLang();
  const navigate = useNavigate();

  return (
    <nav className="tabbar" aria-label={t("app.name")}>
      <NavLink to="/home" className="tab">
        <HomeIcon />
        <span>{t("tabs.home")}</span>
      </NavLink>
      <NavLink to="/history" className="tab">
        <HistoryIcon />
        <span>{t("tabs.history")}</span>
      </NavLink>
      <button
        type="button"
        className="tab-scan"
        aria-label={t("tabs.scan")}
        onClick={() => navigate("/scan")}
      >
        <ScanIcon size={26} />
      </button>
      <NavLink to="/learn" className="tab">
        <LearnIcon />
        <span>{t("tabs.learn")}</span>
      </NavLink>
      <NavLink to="/profile" className="tab">
        <ProfileIcon />
        <span>{t("tabs.profile")}</span>
      </NavLink>
    </nav>
  );
}
