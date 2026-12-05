import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLang } from "../i18n/LangContext";
import { AppShell } from "../components/AppShell";
import { DisclaimerFooter } from "../components/DisclaimerFooter";
import { Chip } from "../components/Chip";
import { CloseIcon, PlusIcon } from "../components/Icons";
import {
  SKIN_SENSITIVITIES,
  FOOD_SENSITIVITIES,
  DEMO_PROFILE,
  CUSTOM_PREFIX,
  sanitiseCustomName,
  type SensitivityProfile,
  type CustomSensitivity,
  type SkinSensitivity,
  type FoodSensitivity,
} from "../sensitivities";
import { getProfile, setProfile } from "../storage";
import { useBreakpoint } from "../hooks/useBreakpoint";

export function Sensitivities() {
  const { t } = useLang();
  const navigate = useNavigate();
  const bp = useBreakpoint();
  const [profile, setProfileState] = useState<SensitivityProfile>(() => getProfile());
  // each custom box (skin / food) keeps its own text and error
  const [customText, setCustomText] = useState({ skin: "", food: "" });
  const [customError, setCustomError] = useState<{ group: "skin" | "food"; message: string } | null>(null);

  const save = (next: SensitivityProfile) => {
    setProfileState(next);
    setProfile(next);
  };

  const toggleSkin = (id: SkinSensitivity) => {
    const next = profile.skin.includes(id)
      ? profile.skin.filter((s) => s !== id)
      : [...profile.skin, id];
    save({ ...profile, skin: next });
  };

  const toggleFood = (id: FoodSensitivity) => {
    const next = profile.food.includes(id)
      ? profile.food.filter((f) => f !== id)
      : [...profile.food, id];
    save({ ...profile, food: next });
  };

  const tryDemo = () => {
    save(DEMO_PROFILE);
  };

  // ---- custom sensitivities ----
  const customId = (name: string) => `${CUSTOM_PREFIX}${name}` as SkinSensitivity & FoodSensitivity;

  const addCustom = (group: "skin" | "food") => {
    setCustomError(null);
    const fail = (message: string) => setCustomError({ group, message });
    const name = sanitiseCustomName(customText[group]);
    if (!name) {
      fail(t("sensitivities.custom.error"));
      return;
    }
    // avoid duplicates (case-insensitive) across both groups
    if (
      profile.custom.some((c) => c.name.toLowerCase() === name.toLowerCase())
    ) {
      fail(t("sensitivities.custom.duplicate"));
      return;
    }
    if (profile.custom.length >= 10) {
      fail(t("sensitivities.custom.limit"));
      return;
    }
    const entry: CustomSensitivity = { name, group };
    const id = customId(name);
    const next =
      group === "skin"
        ? { ...profile, skin: [...profile.skin, id], custom: [...profile.custom, entry] }
        : { ...profile, food: [...profile.food, id], custom: [...profile.custom, entry] };
    save(next);
    setCustomText((prev) => ({ ...prev, [group]: "" }));
  };

  const removeCustom = (name: string) => {
    const id = customId(name);
    save({
      skin: profile.skin.filter((s) => s !== id),
      food: profile.food.filter((f) => f !== id),
      custom: profile.custom.filter((c) => c.name !== name),
    });
  };

  const count =
    profile.skin.length + profile.food.length + profile.custom.length;

  const customCard = (group: "skin" | "food") => {
    const customs = profile.custom.filter((c) => c.group === group);
    return (
      <section aria-labelledby={`custom-${group}-section`} className="rise-in">
        <h2 id={`custom-${group}-section`} className="section-label" style={{ marginBottom: "10px" }}>
          {t(group === "skin" ? "sensitivities.custom.skinTitle" : "sensitivities.custom.foodTitle")}
        </h2>
        <div className="card">
          <div className="stack" style={{ gap: "12px" }}>
            {customs.length > 0 && (
              <div className="chip-row stagger">
                {customs.map((c) => (
                  <span
                    key={c.name}
                    className="chip chip--on"
                    style={{ cursor: "default" }}
                    aria-label={c.name}
                  >
                    {c.name}
                    <button
                      type="button"
                      className="chip-remove"
                      aria-label={t("sensitivities.custom.remove", { name: c.name })}
                      onClick={() => removeCustom(c.name)}
                    >
                      <CloseIcon size={13} />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <div className="row" style={{ gap: "8px" }}>
              <input
                className="ingredient-edit"
                type="text"
                maxLength={40}
                value={customText[group]}
                placeholder={t("sensitivities.custom.placeholder")}
                onChange={(e) => setCustomText((prev) => ({ ...prev, [group]: e.target.value }))}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addCustom(group);
                  }
                }}
                aria-label={t("sensitivities.custom.placeholder")}
              />
              <button
                type="button"
                className="icon-btn"
                aria-label={t("sensitivities.custom.add")}
                onClick={() => addCustom(group)}
                disabled={customText[group].trim().length < 2}
              >
                <PlusIcon size={20} />
              </button>
            </div>
            {customError && customError.group === group && (
              <p className="feedback-error" role="alert">{customError.message}</p>
            )}
            <p className="muted" style={{ margin: 0, fontSize: "0.78rem" }}>
              {t("sensitivities.custom.hint")}
            </p>
          </div>
        </div>
      </section>
    );
  };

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
              on={profile.skin.includes(id as SkinSensitivity)}
              onClick={() => toggleSkin(id as SkinSensitivity)}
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
              on={profile.food.includes(id as FoodSensitivity)}
              onClick={() => toggleFood(id as FoodSensitivity)}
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

          {bp === "desktop" ? (
            <div className="sensitivities-2col">
              {customCard("skin")}
              {customCard("food")}
            </div>
          ) : (
            <>
              {customCard("skin")}
              {customCard("food")}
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
