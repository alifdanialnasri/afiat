import { NavLink, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { useLang } from "../i18n/LangContext";
import { HomeIcon, HistoryIcon, ScanIcon, FeedbackIcon, ProfileIcon } from "./Icons";

export function TabBar() {
  const { t } = useLang();
  const navigate = useNavigate();
  // one-time pulse on the centre Scan button
  const [pulse, setPulse] = useState(false);

  useEffect(() => {
    const stored = sessionStorage.getItem("afiat.tab.pulsed");
    if (!stored) {
      sessionStorage.setItem("afiat.tab.pulsed", "1");
      setPulse(true);
    }
  }, []);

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
        className={`tab-scan${pulse ? " tab-scan--pulse" : ""}`}
        aria-label={t("tabs.scan")}
        onClick={() => navigate("/scan")}
      >
        <ScanIcon size={26} />
      </button>
      {/* Learn stays reachable from the Home card; the tab goes to Feedback */}
      <NavLink to="/feedback" className="tab">
        <FeedbackIcon />
        <span>{t("tabs.feedback")}</span>
      </NavLink>
      <NavLink to="/profile" className="tab">
        <ProfileIcon />
        <span>{t("tabs.profile")}</span>
      </NavLink>
    </nav>
  );
}
