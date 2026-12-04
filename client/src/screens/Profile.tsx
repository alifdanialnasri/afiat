import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLang } from "../i18n/LangContext";
import { AppShell } from "../components/AppShell";
import { DisclaimerFooter } from "../components/DisclaimerFooter";
import { LanguageToggle } from "../components/LanguageToggle";
import { ChevronRightIcon, TrashIcon, HeartIcon } from "../components/Icons";
import { deleteAllData, getProfile } from "../storage";
import { useBreakpoint } from "../hooks/useBreakpoint";
import { getHistorySettings, setHistorySettings } from "../history";

export function Profile() {
  const { t } = useLang();
  const navigate = useNavigate();
  const bp = useBreakpoint();
  const [deleted, setDeleted] = useState(false);
  const [autoSave, setAutoSave] = useState(() => getHistorySettings().autoSave);

  const deleteData = () => {
    if (window.confirm(t("profile.deleteConfirm"))) {
      deleteAllData();
      setDeleted(true);
    }
  };

  const toggleAutoSave = () => {
    const next = { autoSave: !autoSave };
    setHistorySettings(next);
    setAutoSave(next.autoSave);
  };

  const cards = (
    <div className={bp === "desktop" ? "stack stack--settings" : "stack"}>
      <div className="card rise-in">
        <h2 style={{ fontSize: "1.05rem" }}>{t("profile.aboutTitle")}</h2>
        <p className="muted" style={{ margin: "8px 0 0" }}>
          {t("profile.aboutBody")}
        </p>
      </div>

      <div className="card rise-in">
        <div className="row-between">
          <span style={{ fontWeight: 600 }}>{t("profile.language")}</span>
          <LanguageToggle />
        </div>
      </div>

      <div className="card rise-in">
        <label className="confirm-row" style={{ cursor: "pointer", alignItems: "center" }}>
          <input
            type="checkbox"
            checked={autoSave}
            onChange={toggleAutoSave}
          />
          <span style={{ fontWeight: 600, fontSize: "0.95rem" }}>
            {t("profile.autoSave")}
          </span>
        </label>
      </div>

      <button
        type="button"
        className="card card--tinted tint-pink rise-in"
        onClick={() => navigate("/sensitivities")}
      >
        <span className="icon-badge">
          <HeartIcon size={24} />
        </span>
        <span>
          <span className="card-title">{t("profile.sensitivities")}</span>
          <span className="card-sub" style={{ display: "block" }}>
            {t("profile.sensitivitiesSub")}
            {getProfile().custom.length > 0
              ? " · " + t("profile.customCount", { count: getProfile().custom.length })
              : ""}
          </span>
        </span>
        <span style={{ marginLeft: "auto" }}>
          <ChevronRightIcon />
        </span>
      </button>

      {deleted ? (
        <p
          className="card card--plain rise-in"
          style={{
            margin: 0,
            textAlign: "center",
            background: "#e7f4e6",
            borderRadius: 24,
            padding: "14px 20px",
            fontSize: "0.9rem",
          }}
          role="status"
        >
          {t("profile.deleted")}
        </p>
      ) : (
        <button type="button" className="btn btn--danger btn--block rise-in" onClick={deleteData}>
          <TrashIcon size={20} />
          {t("profile.deleteAll")}
        </button>
      )}

      <DisclaimerFooter />
    </div>
  );

  return (
    <AppShell>
      <div className="app-shell">
        <h1 className="rise-in">{t("profile.title")}</h1>
        {cards}
      </div>
    </AppShell>
  );
}
