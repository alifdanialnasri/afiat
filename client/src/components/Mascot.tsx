/**
 * Original Afiat mascot: a friendly leaf-droplet figure with a simple
 * face. Drawn from scratch for this project - not derived from any
 * existing artwork. `expression` will drive the face on the result
 * screen in a later step.
 */

export type MascotExpression = "happy" | "neutral" | "concerned" | "worried";

const MOUTHS: Record<MascotExpression, string> = {
  happy: "M86 118 Q100 132 114 118",
  neutral: "M88 124 L112 124",
  concerned: "M88 128 Q100 120 112 128",
  worried: "M86 122 Q100 136 114 122",
};

const EYES: Record<MascotExpression, "open" | "flat"> = {
  happy: "open",
  neutral: "open",
  concerned: "flat",
  worried: "flat",
};

export function Mascot({
  size = 120,
  expression = "happy",
  idle = false,
}: {
  size?: number;
  expression?: MascotExpression;
  idle?: boolean;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 200 200"
      role="img"
      aria-hidden="true"
      className={idle ? "mascot-idle" : undefined}
    >
      {/* body: rounded droplet */}
      <path
        d="M100 18
           C 130 52, 152 84, 152 116
           C 152 152, 128 176, 100 176
           C 72 176, 48 152, 48 116
           C 48 84, 70 52, 100 18 Z"
        fill="#bfe3cf"
      />
      {/* leaf sprout on top */}
      <path
        d="M100 22 C 100 4, 116 -2, 132 4 C 128 20, 114 28, 100 22 Z"
        fill="#8fc9a6"
      />
      <path d="M104 20 C 108 12, 116 7, 124 5" stroke="#5d8a70" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      {/* cheek tints */}
      <circle cx="70" cy="112" r="9" fill="#d8b7c8" opacity="0.55" />
      <circle cx="130" cy="112" r="9" fill="#d8b7c8" opacity="0.55" />
      {/* eyes (grouped so the idle blink can scale them) */}
      <g className="mascot-eyes">
        {EYES[expression] === "open" ? (
          <>
            <circle cx="80" cy="104" r="6.5" fill="#24252d" />
            <circle cx="120" cy="104" r="6.5" fill="#24252d" />
          </>
        ) : (
          <>
            <path d="M73 104 L87 104" stroke="#24252d" strokeWidth="4" strokeLinecap="round" />
            <path d="M113 104 L127 104" stroke="#24252d" strokeWidth="4" strokeLinecap="round" />
          </>
        )}
      </g>
      {/* mouth */}
      <path
        d={MOUTHS[expression]}
        stroke="#24252d"
        strokeWidth="4"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}
