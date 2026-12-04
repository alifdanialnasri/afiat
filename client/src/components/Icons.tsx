/**
 * Small original line icons (16-24px viewport). Drawn for Afiat -
 * simple strokes, no borrowed artwork.
 */

type IconProps = { size?: number };

const base = (size: number) => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none" as const,
  stroke: "currentColor" as const,
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
});

export function HomeIcon({ size = 22 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M4 11 L12 4 L20 11" />
      <path d="M6 10.5 V20 H18 V10.5" />
    </svg>
  );
}

export function HistoryIcon({ size = 22 }: IconProps) {
  return (
    <svg {...base(size)}>
      <circle cx="12" cy="12" r="8.2" />
      <path d="M12 7.5 V12 L15.5 14" />
    </svg>
  );
}

export function ScanIcon({ size = 22 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M4 8 V5.5 A1.5 1.5 0 0 1 5.5 4 H8" />
      <path d="M16 4 H18.5 A1.5 1.5 0 0 1 20 5.5 V8" />
      <path d="M20 16 V18.5 A1.5 1.5 0 0 1 18.5 20 H16" />
      <path d="M8 20 H5.5 A1.5 1.5 0 0 1 4 18.5 V16" />
      <path d="M4 12 H20" />
    </svg>
  );
}

export function LearnIcon({ size = 22 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M3.5 6.5 C6 5, 9 5, 11.5 6.5 V18 C9 16.5, 6 16.5, 3.5 18 Z" />
      <path d="M20.5 6.5 C18 5, 15 5, 12.5 6.5 V18 C15 16.5, 18 16.5, 20.5 18 Z" />
    </svg>
  );
}

export function ProfileIcon({ size = 22 }: IconProps) {
  return (
    <svg {...base(size)}>
      <circle cx="12" cy="8" r="3.6" />
      <path d="M5 20 C5 16, 8.2 14.2, 12 14.2 C15.8 14.2, 19 16, 19 20" />
    </svg>
  );
}

export function DropletIcon({ size = 22 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M12 3.5 C15 7.5, 17.5 10.5, 17.5 14 A5.5 5.5 0 0 1 6.5 14 C6.5 10.5, 9 7.5, 12 3.5 Z" />
    </svg>
  );
}

export function ClockIcon({ size = 22 }: IconProps) {
  return (
    <svg {...base(size)}>
      <rect x="4" y="4" width="16" height="16" rx="4" />
      <path d="M12 8 V12 L15 13.5" />
    </svg>
  );
}

export function HeartIcon({ size = 22 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M12 20 C6 15.5, 3.5 12.2, 3.5 9 A4.3 4.3 0 0 1 12 7.2 A4.3 4.3 0 0 1 20.5 9 C20.5 12.2, 18 15.5, 12 20 Z" />
    </svg>
  );
}

export function ShieldCheckIcon({ size = 22 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M12 3.5 L19 6 V11.5 C19 16, 16 19.5, 12 21 C8 19.5, 5 16, 5 11.5 V6 Z" />
      <path d="M9 12 L11.2 14.2 L15.5 10" />
    </svg>
  );
}

export function PillIcon({ size = 22 }: IconProps) {
  return (
    <svg {...base(size)}>
      <rect x="3.5" y="8.5" width="17" height="7" rx="3.5" transform="rotate(-35 12 12)" />
      <path d="M9.4 8.2 L14.6 15.8" />
    </svg>
  );
}

export function HandIcon({ size = 22 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M8 12 V5.5 A1.3 1.3 0 0 1 10.6 5.5 V11" />
      <path d="M10.6 11 V4 A1.3 1.3 0 0 1 13.2 4 V11" />
      <path d="M13.2 11 V5.5 A1.3 1.3 0 0 1 15.8 5.5 V13" />
      <path d="M8 12 C6.5 10, 4.8 10.2, 4.3 11.8 C4 12.9, 4.5 14.3, 5.5 15.8 L7.2 18.2 C8 19.4, 9.3 20.2, 10.8 20.2 H13.5 C15.7 20.2, 17.3 18.6, 17.3 16.4 V12" />
    </svg>
  );
}

export function AppleIcon({ size = 22 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M12 7 C8.5 7, 6 9.8, 6 13.5 C6 17.5, 9 20.5, 12 20.5 C15 20.5, 18 17.5, 18 13.5 C18 9.8, 15.5 7, 12 7 Z" />
      <path d="M12 7 C12 5, 13 3.8, 14.8 3.5" />
    </svg>
  );
}

export function ChevronRightIcon({ size = 22 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M9 5.5 L16 12 L9 18.5" />
    </svg>
  );
}

export function TrashIcon({ size = 22 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M4.5 6.5 H19.5" />
      <path d="M9 6.5 V4.5 A1 1 0 0 1 10 3.5 H14 A1 1 0 0 1 15 4.5 V6.5" />
      <path d="M6.5 6.5 L7.5 20 A1 1 0 0 0 8.5 21 H15.5 A1 1 0 0 0 16.5 20 L17.5 6.5" />
    </svg>
  );
}

export function CheckCircleIcon({ size = 22 }: IconProps) {
  return (
    <svg {...base(size)}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M8.5 12.2 L11 14.7 L15.8 9.5" />
    </svg>
  );
}

export function AlertIcon({ size = 22 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M12 3.5 L21.5 20 H2.5 Z" />
      <path d="M12 9.5 V14" />
      <circle cx="12" cy="17" r="0.6" fill="currentColor" />
    </svg>
  );
}

export function StopIcon({ size = 22 }: IconProps) {
  return (
    <svg {...base(size)}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M6 6 L18 18" />
    </svg>
  );
}

export function ChevronDownIcon({ size = 22 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M6 9 L12 15 L18 9" />
    </svg>
  );
}

export function PencilIcon({ size = 16 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M4 20 L5 16 L16 5 L19 8 L8 19 Z" />
      <path d="M14 7 L17 10" />
    </svg>
  );
}

export function SearchIcon({ size = 16 }: IconProps) {
  return (
    <svg {...base(size)}>
      <circle cx="10.5" cy="10.5" r="6" />
      <path d="M15 15 L20 20" />
    </svg>
  );
}

export function FeedbackIcon({ size = 22 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M4 5 H20 V16 H12 L8 20 V16 H4 Z" />
      <path d="M8.5 9 H15.5 M8.5 12 H13" />
    </svg>
  );
}

export function CameraIcon({ size = 22 }: IconProps) {
  return (
    <svg {...base(size)}>
      <rect x="3.5" y="7" width="17" height="13" rx="3" />
      <path d="M8.5 7 L10 4.5 H14 L15.5 7" />
      <circle cx="12" cy="13.2" r="3.4" />
    </svg>
  );
}

export function InfoIcon({ size = 22 }: IconProps) {
  return (
    <svg {...base(size)}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11 V16.5" />
      <circle cx="12" cy="8" r="0.6" fill="currentColor" />
    </svg>
  );
}

export function CloseIcon({ size = 22 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M6 6 L18 18 M18 6 L6 18" />
    </svg>
  );
}

export function PlusIcon({ size = 22 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M12 5 V19 M5 12 H19" />
    </svg>
  );
}

export function ArrowUpIcon({ size = 22 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M12 19 V5 M6 11 L12 5 L18 11" />
    </svg>
  );
}

export function ImageIcon({ size = 22 }: IconProps) {
  return (
    <svg {...base(size)}>
      <rect x="3.5" y="5" width="17" height="14" rx="3" />
      <circle cx="8.5" cy="9.5" r="1.5" />
      <path d="M4.5 17 L9.5 12 L13 15.5 L16 13 L19.5 16.5" />
    </svg>
  );
}
