import lockup from "../assets/afiat-lockup-light.svg";

/**
 * The Afiat "Leaf A" lockup used as the app logo (onboarding, home
 * header). The expressive Mascot stays reserved for verdict states.
 */
export function Lockup({ height = 64 }: { height?: number }) {
  return (
    <img
      src={lockup}
      alt="Afiat"
      style={{ height, width: "auto", display: "block" }}
      draggable={false}
    />
  );
}
