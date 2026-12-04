export function Chip({
  label,
  on,
  onClick,
}: {
  label: string;
  on: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`chip${on ? " chip--on" : ""}`}
      aria-pressed={on}
      onClick={onClick}
    >
      {on && (
        <svg
          className="chip-check"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M5 12.5 L10 17.5 L19 7" />
        </svg>
      )}
      {label}
    </button>
  );
}
