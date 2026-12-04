/**
 * Shared centred progress modal (used by Scan and Review while a
 * request runs): dimmed backdrop, focus trapped, aria-live steps,
 * progress bar and a Cancel button.
 */

import { useEffect, useRef, type ReactNode } from "react";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { CloseIcon } from "./Icons";

export type ProgressStep = { label: string; active: boolean; done: boolean };

export function ProgressModal({
  title,
  steps,
  progress,
  onCancel,
  cancelLabel,
  children,
}: {
  title: string;
  steps: ProgressStep[];
  /** 0-100 for the progress bar */
  progress: number;
  onCancel: () => void;
  cancelLabel: string;
  children?: ReactNode;
}) {
  const reduced = useReducedMotion();
  const modalRef = useRef<HTMLDivElement>(null);

  // focus trap: focus the modal, keep Tab inside
  useEffect(() => {
    const modal = modalRef.current;
    if (!modal) return;
    const focusables = modal.querySelectorAll<HTMLElement>(
      "button, [tabindex]:not([tabindex='-1'])"
    );
    (focusables[0] ?? modal).focus();

    const trap = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || !focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    modal.addEventListener("keydown", trap);
    return () => modal.removeEventListener("keydown", trap);
  }, []);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className={`modal-card${reduced ? "" : " rise-in"}`} ref={modalRef} tabIndex={-1}>
        <div className="stack" style={{ gap: "14px" }} aria-live="polite">
          <p className="section-label" style={{ margin: 0 }}>
            {title}
          </p>
          {steps.map((step, i) => (
            <div
              key={i}
              className={`step-row${step.done ? " step-row--done" : step.active ? " step-row--active" : ""}`}
            >
              <span
                className={`step-dot${step.done ? " step-dot--done" : step.active ? " step-dot--active" : ""}`}
              >
                {step.done ? (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" className="step-tick">
                    <path d="M5 12.5 L10 17.5 L19 7" />
                  </svg>
                ) : null}
              </span>
              <span>{step.label}</span>
            </div>
          ))}
          <div
            className="progress-track"
            role="progressbar"
            aria-valuenow={Math.round(progress)}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="progress-bar" style={{ width: `${Math.round(progress)}%` }} />
          </div>
          {children}
          <button type="button" className="btn btn--secondary btn--block" onClick={onCancel}>
            <CloseIcon size={18} />
            {cancelLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
