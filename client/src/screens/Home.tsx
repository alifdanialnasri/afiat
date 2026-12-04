import { useNavigate } from "react-router-dom";
import { useLang } from "../i18n/LangContext";
import { greetingKey } from "../i18n";
import { AppShell } from "../components/AppShell";
import { DisclaimerFooter } from "../components/DisclaimerFooter";
import { LanguageToggle } from "../components/LanguageToggle";
import { Lockup } from "../components/Lockup";
import { Reveal } from "../components/Reveal";
import { Mascot } from "../components/Mascot";
import {
  ClockIcon,
  HeartIcon,
  ShieldCheckIcon,
  LearnIcon,
  PillIcon,
  DropletIcon,
  HandIcon,
  AppleIcon,
  ScanIcon,
} from "../components/Icons";
import { getMode, setMode } from "../storage";
import { useBreakpoint } from "../hooks/useBreakpoint";

const MODES = [
  { id: "skincare", labelKey: "mode.skincare", Icon: DropletIcon, tile: "tile--mint" },
  { id: "bodycare", labelKey: "mode.bodycare", Icon: HandIcon, tile: "tile--peach" },
  { id: "food", labelKey: "mode.food", Icon: AppleIcon, tile: "tile--pink" },
] as const;

const pastelCards = [
  { to: "/history", tint: "tint-blue", Icon: ClockIcon, titleKey: "home.recentScans", subKey: "home.recentScansSub" },
  { to: "/sensitivities", tint: "tint-pink", Icon: HeartIcon, titleKey: "home.mySensitivities", subKey: "home.mySensitivitiesSub" },
  { to: "/history", tint: "tint-green", Icon: ShieldCheckIcon, titleKey: "home.safePicks", subKey: "home.safePicksSub" },
  { to: "/learn", tint: "tint-peach", Icon: LearnIcon, titleKey: "home.learn", subKey: "home.learnSub" },
];

export function Home() {
  const { t, lang } = useLang();
  const navigate = useNavigate();
  const bp = useBreakpoint();
  const isDesktop = bp === "desktop";

  const dateLabel = new Date().toLocaleDateString(
    lang === "ms" ? "ms-MY" : "en-GB",
    { weekday: "long", day: "numeric", month: "long" }
  );

  const activeMode = getMode();
  const pickMode = (mode: string) => {
    setMode(mode);
    navigate("/home");
  };

  const modeBlock = (
    <div className={`mode-grid${isDesktop ? " mode-grid--big" : ""} stagger`}>
      {MODES.map(({ id, labelKey, Icon, tile }) => (
        <button
          key={id}
          type="button"
          className={`mode-choice${activeMode === id ? " mode-choice--on" : ""}${isDesktop ? " mode-choice--big" : ""}`}
          aria-pressed={activeMode === id}
          onClick={() => pickMode(id)}
        >
          <span className={`mode-tile ${tile}`}>
            <Icon size={24} />
          </span>
          <span>{t(labelKey)}</span>
        </button>
      ))}
    </div>
  );

  const scanBlock = (
    <>
      <button
        type="button"
        className="btn btn--primary btn--block"
        onClick={() => navigate("/scan")}
      >
        <ScanIcon size={24} />
        {t("home.scanLabel")}
      </button>
      <p className="emergency-line">
        {t("home.emergency")} <strong>{t("home.call999")}</strong>
      </p>
    </>
  );

  const cardsGrid = (
    <div className="pastel-grid stack" style={{ gap: "12px" }}>
      {pastelCards.map(({ to, tint, Icon, titleKey, subKey }) => (
        <button
          key={titleKey}
          type="button"
          className={`card card--tinted ${tint}`}
          onClick={() => navigate(to)}
        >
          <span className="icon-badge">
            <Icon size={24} />
          </span>
          <span>
            <span className="card-title">{t(titleKey)}</span>
            <span className="card-sub" style={{ display: "block" }}>{t(subKey)}</span>
          </span>
        </button>
      ))}
      <div className="card--disabled" aria-disabled="true">
        <span className="icon-badge">
          <PillIcon size={24} />
        </span>
        <span>
          <span className="card-title">{t("home.medicine")}</span>
          <span className="card-sub" style={{ display: "block" }}>{t("home.medicineSub")}</span>
        </span>
      </div>
    </div>
  );

  return (
    <AppShell>
      <div className="app-shell">
        {/* Greeting row: lockup + toggle (phone/tablet only - the
            desktop sidebar holds the toggle), greeting + date below */}
        <div className="screen-head">
          <div>
            {!isDesktop && (
              <div className="greeting-row">
                <Lockup height={30} />
                <div style={{ marginLeft: "auto" }}>
                  <LanguageToggle />
                </div>
              </div>
            )}
            <h1 style={{ marginTop: isDesktop ? 0 : "10px" }}>
              {t(greetingKey())}
            </h1>
            <p className="muted" style={{ margin: "4px 0 0" }}>{dateLabel}</p>
          </div>
        </div>

        {isDesktop ? (
          <div className="layout-2col">
            <div className="stack">
              <div className="card home-hero">
                <div className="hero-head">
                  <Mascot size={110} expression="happy" idle />
                  <div>
                    <h2>{t("home.whatChecking")}</h2>
                    <p className="muted" style={{ margin: "6px 0 0" }}>
                      {t("home.heroSub")}
                    </p>
                  </div>
                </div>
                {modeBlock}
                {scanBlock}
              </div>
            </div>
            <Reveal>{cardsGrid}</Reveal>
          </div>
        ) : (
          <>
            <div className="card home-hero home-hero--phone">
              <div className="hero-head">
                <Mascot size={84} expression="happy" idle />
                <div>
                  <h2 style={{ fontSize: "1.15rem" }}>{t("home.whatChecking")}</h2>
                  <p className="muted" style={{ margin: "4px 0 0" }}>
                    {t("home.heroSub")}
                  </p>
                </div>
              </div>
            </div>
            {modeBlock}
            {scanBlock}
            <Reveal>{cardsGrid}</Reveal>
          </>
        )}

        <DisclaimerFooter />
      </div>
    </AppShell>
  );
}
