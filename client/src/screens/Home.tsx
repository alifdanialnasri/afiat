import { useNavigate } from "react-router-dom";
import { useLang } from "../i18n/LangContext";
import { greetingKey } from "../i18n";
import { TabBar } from "../components/TabBar";
import { DisclaimerFooter } from "../components/DisclaimerFooter";
import { LanguageToggle } from "../components/LanguageToggle";
import { Lockup } from "../components/Lockup";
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

const MODES = [
  { id: "skincare", labelKey: "mode.skincare", Icon: DropletIcon },
  { id: "bodycare", labelKey: "mode.bodycare", Icon: HandIcon },
  { id: "food", labelKey: "mode.food", Icon: AppleIcon },
] as const;

export function Home() {
  const { t, lang } = useLang();
  const navigate = useNavigate();

  const dateLabel = new Date().toLocaleDateString(
    lang === "ms" ? "ms-MY" : "en-GB",
    { weekday: "long", day: "numeric", month: "long" }
  );

  const activeMode = getMode();

  const pickMode = (mode: string) => {
    setMode(mode);
    navigate("/home");
  };

  const pastelCards = [
    {
      to: "/history",
      tint: "tint-blue",
      Icon: ClockIcon,
      titleKey: "home.recentScans",
      subKey: "home.recentScansSub",
    },
    {
      to: "/sensitivities",
      tint: "tint-pink",
      Icon: HeartIcon,
      titleKey: "home.mySensitivities",
      subKey: "home.mySensitivitiesSub",
    },
    {
      to: "/history",
      tint: "tint-green",
      Icon: ShieldCheckIcon,
      titleKey: "home.safePicks",
      subKey: "home.safePicksSub",
    },
    {
      to: "/learn",
      tint: "tint-peach",
      Icon: LearnIcon,
      titleKey: "home.learn",
      subKey: "home.learnSub",
    },
  ];

  return (
    <>
      <div className="app-shell">
        <div className="screen-head">
          <div>
            <Lockup height={34} />
            <h1 style={{ marginTop: "10px" }}>
              {t(greetingKey())}
            </h1>
            <p className="muted" style={{ margin: "4px 0 0" }}>{dateLabel}</p>
          </div>
          <LanguageToggle />
        </div>

        <section aria-labelledby="what-checking">
          <h2 id="what-checking" className="section-label" style={{ marginBottom: "10px" }}>
            {t("home.whatChecking")}
          </h2>
          <div className="mode-grid">
            {MODES.map(({ id, labelKey, Icon }) => (
              <button
                key={id}
                type="button"
                className={`mode-choice${activeMode === id ? " mode-choice--on" : ""}`}
                aria-pressed={activeMode === id}
                onClick={() => pickMode(id)}
              >
                <Icon size={26} />
                <span>{t(labelKey)}</span>
              </button>
            ))}
          </div>
        </section>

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

        <div className="stack" style={{ gap: "12px" }}>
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

        <DisclaimerFooter />
      </div>

      <TabBar />
    </>
  );
}
