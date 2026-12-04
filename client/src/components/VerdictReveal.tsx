import { useEffect, useState, type ReactNode } from "react";
import { useLang } from "../i18n/LangContext";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { Mascot, type MascotExpression } from "./Mascot";
import { CheckCircleIcon, AlertIcon, StopIcon } from "./Icons";

export type Verdict = "ok" | "caution" | "avoid";

const VERDICT_META: Record<
  Verdict,
  { tint: string; icon: typeof CheckCircleIcon; mascot: MascotExpression }
> = {
  ok: { tint: "verdict-tint--ok", icon: CheckCircleIcon, mascot: "happy" },
  caution: { tint: "verdict-tint--caution", icon: AlertIcon, mascot: "concerned" },
  avoid: { tint: "verdict-tint--avoid", icon: StopIcon, mascot: "worried" },
};

/**
 * Animated verdict reveal for the result screen (Step 3): mascot
 * expression change, colour wash, icon drawing in, text fading up.
 * Reusable: <VerdictReveal verdict="caution" headline="..." />.
 */
export function VerdictReveal({
  verdict,
  headline,
  reasons,
  children,
}: {
  verdict: Verdict;
  headline: string;
  reasons?: string[];
  children?: ReactNode;
}) {
  const { t } = useLang();
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(reduced);

  // brief delay so route entry and the reveal do not compete
  useEffect(() => {
    if (reduced) return;
    const timer = setTimeout(() => setShown(true), 120);
    return () => clearTimeout(timer);
  }, [reduced]);

  if (!shown) {
    return <div className="card verdict-reveal" aria-hidden="true" />;
  }

  const { tint, icon: Icon, mascot } = VERDICT_META[verdict];
  const verdictWord = t(
    verdict === "ok"
      ? "result.verdict.ok"
      : verdict === "caution"
        ? "result.verdict.caution"
        : "result.verdict.avoid"
  );

  return (
    <div className={`card verdict-reveal ${tint}`} role="status">
      <div className="verdict-body">
        {/* mascot + status icon in fixed slots, never over the text */}
        <div className="verdict-mascot-slot">
          <Mascot size={84} expression={mascot} />
          <span className="verdict-icon">
            <Icon size={26} />
          </span>
        </div>
        <div className="verdict-text">
          <p className="verdict-word">{verdictWord}</p>
          <h2 className="verdict-headline">{headline}</h2>
          {reasons && reasons.length > 0 && (
            <ul className="muted verdict-reasons">
              {reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          )}
          {children}
        </div>
      </div>
      <p className="footnote" style={{ paddingTop: 8 }}>
        {t("disclaimer.notMedical")}
      </p>
    </div>
  );
}
