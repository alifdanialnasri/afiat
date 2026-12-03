import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLang } from "../i18n/LangContext";
import { TabBar } from "../components/TabBar";
import { DisclaimerFooter } from "../components/DisclaimerFooter";
import { LanguageToggle } from "../components/LanguageToggle";
import { ChevronRightIcon, TrashIcon, HeartIcon } from "../components/Icons";
import { deleteAllData } from "../storage";

export function Profile() {
  const { t } = useLang();
  const navigate = useNavigate();
  const [deleted, setDeleted] = useState(false);

  const deleteData = () => {
    if (window.confirm(t("profile.deleteConfirm"))) {
      deleteAllData();
      setDeleted(true);
    }
  };

  return (
    <>
      <div className="app-shell">
        <h1>{t("profile.title")}</h1>

        <div className="card">
          <h2 style={{ fontSize: "1.05rem" }}>{t("profile.aboutTitle")}</h2>
          <p className="muted" style={{ margin: "8px 0 0" }}>
            {t("profile.aboutBody")}
          </p>
        </div>

        <div className="card">
          <div className="row-between">
            <span style={{ fontWeight: 600 }}>{t("profile.language")}</span>
            <LanguageToggle />
          </div>
        </div>

        <button
          type="button"
          className="card card--tinted tint-pink"
          onClick={() => navigate("/sensitivities")}
        >
          <span className="icon-badge">
            <HeartIcon size={24} />
          </span>
          <span>
            <span className="card-title">{t("profile.sensitivities")}</span>
            <span className="card-sub" style={{ display: "block" }}>
              {t("profile.sensitivitiesSub")}
            </span>
          </span>
          <span style={{ marginLeft: "auto" }}>
            <ChevronRightIcon />
          </span>
        </button>

        {deleted ? (
          <p
            className="card card--plain"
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
          <button type="button" className="btn btn--danger btn--block" onClick={deleteData}>
            <TrashIcon size={20} />
            {t("profile.deleteAll")}
          </button>
        )}

        <DisclaimerFooter />
      </div>
      <TabBar />
    </>
  );
}
