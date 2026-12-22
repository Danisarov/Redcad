import React from 'react';

interface IconProps {
  className?: string;
}

const base = 'w-[18px] h-[18px] shrink-0';

/** Classic AutoCAD-style vector icons modeled directly after the user's AutoCAD reference table */
export const AcadSelectIcon: React.FC<IconProps> = ({className}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className ?? base}>
    <path d="M5 3l14 9-6.5 1.5L9.5 20 5 3z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
  </svg>
);

export const AcadLineIcon: React.FC<IconProps> = ({className}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className ?? base}>
    <line x1="5" y1="19" x2="19" y2="5" stroke="currentColor" strokeWidth="1.9" />
    <circle cx="5" cy="19" r="2.2" fill="#38bdf8" stroke="currentColor" strokeWidth="1.2" />
    <circle cx="19" cy="5" r="2.2" fill="#38bdf8" stroke="currentColor" strokeWidth="1.2" />
  </svg>
);

export const AcadPolylineIcon: React.FC<IconProps> = ({className}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className ?? base}>
    <path d="M4 17h10a5 5 0 0 0 0-10H7" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
    <circle cx="4" cy="17" r="2" fill="#38bdf8" stroke="currentColor" strokeWidth="1.2" />
    <circle cx="7" cy="7" r="2" fill="#38bdf8" stroke="currentColor" strokeWidth="1.2" />
  </svg>
);

export const AcadRectIcon: React.FC<IconProps> = ({className}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className ?? base}>
    <rect x="4" y="6" width="16" height="12" stroke="currentColor" strokeWidth="1.8" />
    <rect x="2.6" y="4.6" width="2.8" height="2.8" fill="#38bdf8" />
    <rect x="18.6" y="16.6" width="2.8" height="2.8" fill="#38bdf8" />
  </svg>
);

export const AcadPolygonIcon: React.FC<IconProps> = ({className}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className ?? base}>
    <polygon points="12,3.5 20,9.5 17,19 7,19 4,9.5" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
  </svg>
);

export const AcadCircleIcon: React.FC<IconProps> = ({className}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className ?? base}>
    <circle cx="12" cy="12" r="8" stroke="currentColor" strokeWidth="1.8" />
    <circle cx="12" cy="12" r="1.8" fill="#38bdf8" />
    <circle cx="18.5" cy="7.5" r="1.8" fill="#38bdf8" />
  </svg>
);

export const AcadEllipseIcon: React.FC<IconProps> = ({className}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className ?? base}>
    <ellipse cx="12" cy="12" rx="9" ry="5.5" stroke="currentColor" strokeWidth="1.8" />
    <circle cx="12" cy="12" r="1.5" fill="#38bdf8" />
    <circle cx="21" cy="12" r="1.6" fill="#38bdf8" />
  </svg>
);

export const AcadArcIcon: React.FC<IconProps> = ({className}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className ?? base}>
    <path d="M5 17A12 12 0 0 1 19 7" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
    <circle cx="5" cy="17" r="2" fill="#38bdf8" />
    <circle cx="11.5" cy="9.5" r="1.8" fill="#38bdf8" />
    <circle cx="19" cy="7" r="2" fill="#38bdf8" />
  </svg>
);

export const AcadCreateBlockIcon: React.FC<IconProps> = ({className}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className ?? base}>
    <circle cx="13.5" cy="13" r="6" stroke="currentColor" strokeWidth="1.6" />
    <rect x="4" y="4" width="9" height="9" fill="#38bdf8" fillOpacity="0.25" stroke="#38bdf8" strokeWidth="1.6" />
  </svg>
);

export const AcadHatchIcon: React.FC<IconProps> = ({className}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className ?? base}>
    <rect x="4" y="4" width="16" height="16" stroke="currentColor" strokeWidth="1.6" />
    <line x1="4" y1="11" x2="11" y2="4" stroke="#38bdf8" strokeWidth="1.4" />
    <line x1="4" y1="17" x2="17" y2="4" stroke="#38bdf8" strokeWidth="1.4" />
    <line x1="7" y1="20" x2="20" y2="7" stroke="#38bdf8" strokeWidth="1.4" />
    <line x1="13" y1="20" x2="20" y2="13" stroke="#38bdf8" strokeWidth="1.4" />
  </svg>
);

export const AcadRegionIcon: React.FC<IconProps> = ({className}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className ?? base}>
    <rect x="4" y="5" width="16" height="14" stroke="#38bdf8" strokeWidth="1.6" />
    <rect x="4" y="5" width="16" height="14" fill="#38bdf8" fillOpacity="0.16" />
    <path d="M9 12h6M12 9v6" stroke="currentColor" strokeWidth="1.4" />
  </svg>
);

export const AcadTextSimpleIcon: React.FC<IconProps> = ({className}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className ?? base}>
    <path d="M4.5 18L9.5 6h1.6L16 18M6.5 14h7.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M18.5 6v12M16.5 6h4M16.5 18h4" stroke="#38bdf8" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

export const AcadMTextIcon: React.FC<IconProps> = ({className}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className ?? base}>
    <path d="M6.5 18L11.5 5h1.2L18 18M8.5 13.5h7" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const AcadInsertBlockIcon: React.FC<IconProps> = ({className}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className ?? base}>
    <rect x="4" y="4" width="16" height="16" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 2" />
    <circle cx="12" cy="12" r="3.5" fill="#22c55e" fillOpacity="0.3" stroke="#22c55e" strokeWidth="1.7" />
    <path d="M12 5v3.5M12 15.5V19M5 12h3.5M15.5 12H19" stroke="#22c55e" strokeWidth="1.5" />
  </svg>
);

export const AcadEraseIcon: React.FC<IconProps> = ({className}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className ?? base}>
    <path d="M6 17l7.5-7.5 4.5 4.5L10.5 21H6v-4z" fill="#fb7185" fillOpacity="0.28" stroke="#fb7185" strokeWidth="1.7" strokeLinejoin="round" />
    <path d="M13.5 9.5l3-3 4.5 4.5-3 3" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    <line x1="11" y1="21" x2="20" y2="21" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

export const AcadOffsetIcon: React.FC<IconProps> = ({className}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className ?? base}>
    <path d="M4 17h4.5a3.5 3.5 0 0 0 3.5-3.5v-1a3.5 3.5 0 0 1 7 0V17" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    <path d="M4 11h2.5a3.5 3.5 0 0 0 3.5-3.5A4.5 4.5 0 0 1 19 8v4" stroke="#38bdf8" strokeWidth="1.7" strokeLinecap="round" />
  </svg>
);

export const AcadCopyIcon: React.FC<IconProps> = ({className}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className ?? base}>
    <circle cx="9.5" cy="9" r="5" stroke="currentColor" strokeWidth="1.7" />
    <circle cx="15" cy="15" r="5" stroke="#38bdf8" strokeWidth="1.7" />
    <path d="M9.5 9l5.5 6" stroke="#22c55e" strokeWidth="1.3" strokeDasharray="2 2" />
  </svg>
);

export const AcadMoveIcon: React.FC<IconProps> = ({className}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className ?? base}>
    <path d="M12 3v18M3 12h18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" stroke="#38bdf8" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const AcadRotateIcon: React.FC<IconProps> = ({className}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className ?? base}>
    <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M17.5 3.5V7h-3.5" stroke="#38bdf8" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="12" cy="12" r="2" fill="#38bdf8" />
  </svg>
);

export const AcadTrimIcon: React.FC<IconProps> = ({className}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className ?? base}>
    <line x1="12" y1="4" x2="12" y2="20" stroke="#38bdf8" strokeWidth="1.9" />
    <line x1="4" y1="12" x2="12" y2="12" stroke="currentColor" strokeWidth="1.9" />
    <line x1="12" y1="12" x2="20" y2="12" stroke="#f87171" strokeWidth="1.6" strokeDasharray="2.5 2" />
  </svg>
);

export const AcadExtendIcon: React.FC<IconProps> = ({className}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className ?? base}>
    <line x1="19" y1="4" x2="19" y2="20" stroke="#ef4444" strokeWidth="2" />
    <line x1="4" y1="16" x2="11" y2="12" stroke="currentColor" strokeWidth="1.9" />
    <line x1="11" y1="12" x2="19" y2="7.5" stroke="#22c55e" strokeWidth="1.7" strokeDasharray="2.5 2" />
    <circle cx="19" cy="7.5" r="2" fill="#22c55e" />
  </svg>
);

export const AcadChamferIcon: React.FC<IconProps> = ({className}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className ?? base}>
    <path d="M5 19V11l6-6h8" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M5 11V5h6" stroke="#38bdf8" strokeWidth="1.3" strokeDasharray="2 2" />
  </svg>
);

export const AcadMirrorIcon: React.FC<IconProps> = ({className}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className ?? base}>
    <line x1="12" y1="3" x2="12" y2="21" stroke="#38bdf8" strokeWidth="1.6" strokeDasharray="2.5 2" />
    <polygon points="9.5,6 9.5,18 3.5,18" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    <polygon points="14.5,6 14.5,18 20.5,18" fill="#38bdf8" fillOpacity="0.22" stroke="#38bdf8" strokeWidth="1.6" strokeLinejoin="round" />
  </svg>
);

export const AcadScaleIcon: React.FC<IconProps> = ({className}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className ?? base}>
    <rect x="4" y="10" width="10" height="10" stroke="currentColor" strokeWidth="1.7" />
    <rect x="4" y="4" width="16" height="16" stroke="#38bdf8" strokeWidth="1.5" strokeDasharray="3 2" />
    <path d="M13 11l6-6M15.5 5H19v3.5" stroke="#22c55e" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const AcadStretchIcon: React.FC<IconProps> = ({className}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className ?? base}>
    <rect x="4" y="9" width="8" height="10" stroke="currentColor" strokeWidth="1.7" />
    <path d="M12 9h6v10h-6" stroke="#22c55e" strokeWidth="1.6" strokeDasharray="2.5 2" />
    <path d="M14 14h6M18 11.5l2.5 2.5-2.5 2.5" stroke="#38bdf8" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const AcadBreakIcon: React.FC<IconProps> = ({className}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className ?? base}>
    <path d="M5 17V5h14v12H15" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    <path d="M5 17h4" stroke="currentColor" strokeWidth="1.8" />
    <circle cx="9" cy="17" r="1.6" fill="#f87171" />
    <circle cx="15" cy="17" r="1.6" fill="#f87171" />
  </svg>
);

export const AcadFilletIcon: React.FC<IconProps> = ({className}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className ?? base}>
    <path d="M5 19v-7a7 7 0 0 1 7-7h7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    <path d="M5 12V5h7" stroke="#38bdf8" strokeWidth="1.2" strokeDasharray="2 2" />
  </svg>
);

export const AcadExplodeIcon: React.FC<IconProps> = ({className}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className ?? base}>
    <rect x="7" y="7" width="10" height="10" stroke="currentColor" strokeWidth="1.6" strokeDasharray="3 2" />
    <path d="M5 5l3 3M19 5l-3 3M5 19l3-3M19 19l-3-3" stroke="#f59e0b" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

export const AcadEditTextIcon: React.FC<IconProps> = ({className}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className ?? base}>
    <path d="M3.5 18L8 6h1.3L14 18M5.2 14h7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M14.5 18.5l5.5-8.5 2 1.3-5.5 8.5-2.5.7.5-2z" fill="#fbbf24" fillOpacity="0.3" stroke="#fbbf24" strokeWidth="1.4" strokeLinejoin="round" />
  </svg>
);

export const AcadEditHatchIcon: React.FC<IconProps> = ({className}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className ?? base}>
    <rect x="3.5" y="4.5" width="13" height="14" stroke="currentColor" strokeWidth="1.5" />
    <path d="M3.5 11l6.5-6.5M3.5 16.5l12-12M8.5 18.5l8-8" stroke="#38bdf8" strokeWidth="1.3" />
    <path d="M14 19l5.5-8 2 1.3-5.5 8-2.5.7.5-2z" fill="#fbbf24" fillOpacity="0.35" stroke="#fbbf24" strokeWidth="1.4" />
  </svg>
);

export const AcadArrayIcon: React.FC<IconProps> = ({className}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className ?? base}>
    <rect x="4" y="4" width="6" height="6" stroke="currentColor" strokeWidth="1.7" />
    <rect x="14" y="4" width="6" height="6" stroke="#38bdf8" strokeWidth="1.7" />
    <rect x="4" y="14" width="6" height="6" stroke="#38bdf8" strokeWidth="1.7" />
    <rect x="14" y="14" width="6" height="6" stroke="#38bdf8" strokeWidth="1.7" />
  </svg>
);

export const AcadPropertiesIcon: React.FC<IconProps> = ({className}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className ?? base}>
    <rect x="4" y="4" width="16" height="16" rx="1.5" stroke="currentColor" strokeWidth="1.6" />
    <line x1="7" y1="8.5" x2="17" y2="8.5" stroke="#38bdf8" strokeWidth="1.6" />
    <line x1="7" y1="12.5" x2="17" y2="12.5" stroke="#eab308" strokeWidth="1.6" />
    <line x1="7" y1="16.5" x2="14" y2="16.5" stroke="#22c55e" strokeWidth="1.6" />
  </svg>
);

export const AcadMatchPropsIcon: React.FC<IconProps> = ({className}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className ?? base}>
    <path d="M14 4l6 6-7.5 7.5L6.5 11.5 14 4z" fill="#38bdf8" fillOpacity="0.22" stroke="#38bdf8" strokeWidth="1.6" strokeLinejoin="round" />
    <path d="M6.5 11.5L3 20l8.5-3.5" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
  </svg>
);

export const AcadZoomExtentsIcon: React.FC<IconProps> = ({className}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className ?? base}>
    <circle cx="10.5" cy="10.5" r="6" stroke="currentColor" strokeWidth="1.7" />
    <line x1="15" y1="15" x2="20" y2="20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    <path d="M10.5 6.8v7.4M6.8 10.5h7.4" stroke="#38bdf8" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

export const AcadZoomWindowIcon: React.FC<IconProps> = ({className}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className ?? base}>
    <circle cx="10.5" cy="10.5" r="6" stroke="currentColor" strokeWidth="1.7" />
    <line x1="15" y1="15" x2="20" y2="20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    <rect x="7.5" y="7.5" width="6" height="6" stroke="#22c55e" strokeWidth="1.4" strokeDasharray="2 1.5" />
  </svg>
);

export const AcadPanIcon: React.FC<IconProps> = ({className}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className ?? base}>
    <path d="M9 11V6a1.5 1.5 0 0 1 3 0v4M12 10V4.5a1.5 1.5 0 0 1 3 0V10M15 10V6a1.5 1.5 0 0 1 3 0v7a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-3l-2-3.5a1.5 1.5 0 0 1 2.4-1.7L9 13" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const AcadDistanceIcon: React.FC<IconProps> = ({className}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className ?? base}>
    <line x1="5" y1="5" x2="5" y2="19" stroke="#38bdf8" strokeWidth="1.6" />
    <line x1="19" y1="5" x2="19" y2="19" stroke="#38bdf8" strokeWidth="1.6" />
    <line x1="5" y1="12" x2="19" y2="12" stroke="currentColor" strokeWidth="1.7" />
    <path d="M8.5 9.5L5.5 12l3 2.5M15.5 9.5l3 2.5-3 2.5" stroke="#eab308" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const AcadAreaIcon: React.FC<IconProps> = ({className}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className ?? base}>
    <polygon points="4,18 7,6 19,5 20,17 12,19" fill="#22c55e" fillOpacity="0.22" stroke="#22c55e" strokeWidth="1.7" strokeLinejoin="round" />
    <circle cx="4" cy="18" r="1.6" fill="currentColor" />
    <circle cx="7" cy="6" r="1.6" fill="currentColor" />
    <circle cx="19" cy="5" r="1.6" fill="currentColor" />
    <circle cx="20" cy="17" r="1.6" fill="currentColor" />
  </svg>
);

export const AcadDimensionIcon: React.FC<IconProps> = ({className}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className ?? base}>
    <line x1="4" y1="16" x2="20" y2="16" stroke="currentColor" strokeWidth="1.6" />
    <line x1="4" y1="11" x2="4" y2="19" stroke="#38bdf8" strokeWidth="1.5" />
    <line x1="20" y1="11" x2="20" y2="19" stroke="#38bdf8" strokeWidth="1.5" />
    <path d="M7.5 13.5L4.5 16l3 2.5M16.5 13.5l3 2.5-3 2.5" stroke="#38bdf8" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    <rect x="8.5" y="7" width="7" height="5" rx="0.8" stroke="#eab308" strokeWidth="1.2" />
  </svg>
);
