import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLang } from "../i18n/LangContext";
import { AppShell } from "../components/AppShell";
import { DisclaimerFooter } from "../components/DisclaimerFooter";
import { Chip } from "../components/Chip";
import {
  SKIN_SENSITIVITIES,
  FOOD_SENSITIVITIES,
  DEMO_PROFILE,
  type SensitivityProfile,
} from "../sensitivities";
import { getProfile, setProfile } from "../storage";
import { useBreakpoint } from "../hooks/useBreakpoint";

export function Sensitivities() {
  const { t } = useLang();
  const navigate = useNavigate();
  const bp = useBreakpoint();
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

  const skinCard = (
    <section aria-labelledby="skin-section" className="rise-in">
      <h2 id="skin-section" className="section-label" style={{ marginBottom: "10px" }}>
        {t("sensitivities.skin")}
      </h2>
      <div className="card">
        <div className="chip-row stagger">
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
  );

  const foodCard = (
    <section aria-labelledby="food-section" className="rise-in">
      <h2 id="food-section" className="section-label" style={{ marginBottom: "10px" }}>
        {t("sensitivities.food")}
      </h2>
      <div className="card">
        <div className="chip-row stagger">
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
  );

  return (
    <AppShell>
      <div className="app-shell">
        <div className="screen-head">
          <div>
            <h1>{t("sensitivities.title")}</h1>
            <p className="muted" style={{ margin: "4px 0 0" }}>
              {t("sensitivities.intro")} · {t("sensitivities.count", { count })}
            </p>
          </div>
          <button type="button" className="btn btn--secondary btn--small" onClick={tryDemo}>
            {t("sensitivities.demo")}
          </button>
        </div>

        <div className="stack" style={{ gap: "16px" }}>
          {bp === "desktop" ? (
            <div className="sensitivities-2col">
              {skinCard}
              {foodCard}
            </div>
          ) : (
            <>
              {skinCard}
              {foodCard}
            </>
          )}

          <p className="footnote" style={{ paddingTop: 0, textAlign: bp === "desktop" ? "left" : "center" }}>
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
      </div>
    </AppShell>
  );
}
