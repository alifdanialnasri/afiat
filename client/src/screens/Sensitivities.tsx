import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLang } from "../i18n/LangContext";
import { Chip } from "../components/Chip";
import { TabBar } from "../components/TabBar";
import { DisclaimerFooter } from "../components/DisclaimerFooter";
import {
  SKIN_SENSITIVITIES,
  FOOD_SENSITIVITIES,
  DEMO_PROFILE,
  type SensitivityProfile,
} from "../sensitivities";
import { getProfile, setProfile } from "../storage";

export function Sensitivities() {
  const { t } = useLang();
  const navigate = useNavigate();
  const [profile, setProfileState] = useState<SensitivityProfile>(() => getProfile());

  const toggleSkin = (id: (typeof SKIN_SENSITIVITIES)[number]) => {
    const next = profile.skin.includes(id)
      ? profile.skin.filter((s) => s !== id)
      : [...profile.skin, id];
    const nextProfile = { ...profile, skin: next };
    setProfileState(nextProfile);
    setProfile(nextProfile);
  };

  const toggleFood = (id: (typeof FOOD_SENSITIVITIES)[number]) => {
    const next = profile.food.includes(id)
      ? profile.food.filter((f) => f !== id)
      : [...profile.food, id];
    const nextProfile = { ...profile, food: next };
    setProfileState(nextProfile);
    setProfile(nextProfile);
  };

  const tryDemo = () => {
    setProfileState(DEMO_PROFILE);
    setProfile(DEMO_PROFILE);
  };

  const count = profile.skin.length + profile.food.length;

  return (
    <>
      <div className="app-shell">
        <div className="screen-head">
          <h1>{t("sensitivities.title")}</h1>
        </div>
        <p className="muted" style={{ margin: 0 }}>
          {t("sensitivities.intro")} · {t("sensitivities.count", { count })}
        </p>

        <section aria-labelledby="skin-section">
          <h2 id="skin-section" className="section-label" style={{ marginBottom: "10px" }}>
            {t("sensitivities.skin")}
          </h2>
          <div className="card">
            <div className="chip-row">
              {SKIN_SENSITIVITIES.map((id) => (
                <Chip
                  key={id}
                  label={t(`chip.${id}`)}
                  on={profile.skin.includes(id)}
                  onClick={() => toggleSkin(id)}
                />
              ))}
            </div>
          </div>
        </section>

        <section aria-labelledby="food-section">
          <h2 id="food-section" className="section-label" style={{ marginBottom: "10px" }}>
            {t("sensitivities.food")}
          </h2>
          <div className="card">
            <div className="chip-row">
              {FOOD_SENSITIVITIES.map((id) => (
                <Chip
                  key={id}
                  label={t(`chip.${id}`)}
                  on={profile.food.includes(id)}
                  onClick={() => toggleFood(id)}
                />
              ))}
            </div>
          </div>
        </section>

        <button type="button" className="btn btn--secondary" onClick={tryDemo}>
          {t("sensitivities.demo")}
        </button>

        <p className="footnote" style={{ paddingTop: 0 }}>
          {t("sensitivities.storedOnly")}
        </p>

        <button
          type="button"
          className="btn btn--primary btn--block"
          onClick={() => navigate("/home")}
        >
          {t("sensitivities.done")}
        </button>

        <DisclaimerFooter />
      </div>

      <TabBar />
    </>
  );
}
