import type { ReactNode } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useLang } from "../i18n/LangContext";
import { useBreakpoint } from "../hooks/useBreakpoint";
import { Lockup } from "./Lockup";
import { LanguageToggle } from "./LanguageToggle";
import {
  HomeIcon,
  HistoryIcon,
  ScanIcon,
  LearnIcon,
  FeedbackIcon,
  ProfileIcon,
} from "./Icons";
import { TabBar } from "./TabBar";

/**
 * Responsive app shell: bottom tab bar + safe-area padding on
 * phone/tablet, sticky left sidebar (no tab bar) on desktop >= 1024px.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const bp = useBreakpoint();

  return (
    <div className={bp === "desktop" ? "app-frame app-frame--desktop" : "app-frame"}>
      {bp === "desktop" ? (
        <>
          <Sidebar />
          <main className="app-main">{children}</main>
        </>
      ) : (
        <main className="app-main">
          {children}
          <TabBar />
        </main>
      )}
    </div>
  );
}

function Sidebar() {
  const { t } = useLang();
  const navigate = useNavigate();

  const nav = [
    { to: "/home", labelKey: "tabs.home", Icon: HomeIcon },
    { to: "/history", labelKey: "tabs.history", Icon: HistoryIcon },
    { to: "/learn", labelKey: "tabs.learn", Icon: LearnIcon },
    { to: "/feedback", labelKey: "tabs.feedback", Icon: FeedbackIcon },
    { to: "/profile", labelKey: "tabs.profile", Icon: ProfileIcon },
  ];

  return (
    <aside className="sidebar" aria-label={t("app.name")}>
      <div className="sidebar-top">
        <NavLink to="/home" aria-label={t("app.name")} className="sidebar-logo">
          <Lockup height={38} />
        </NavLink>
        <button
          type="button"
          className="btn btn--primary sidebar-scan"
          onClick={() => navigate("/scan")}
        >
          <ScanIcon size={22} />
          {t("home.scanLabel")}
        </button>
        <nav className="sidebar-nav">
          {nav.map(({ to, labelKey, Icon }) => (
            <NavLink key={to} to={to} className="sidebar-item">
              <Icon size={20} />
              <span>{t(labelKey)}</span>
            </NavLink>
          ))}
        </nav>
      </div>
      <div className="sidebar-bottom">
        <LanguageToggle />
        <p className="sidebar-note">{t("disclaimer.notMedical")}</p>
      </div>
    </aside>
  );
}
