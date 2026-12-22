import React, {useEffect, useRef, useState} from 'react';
import {ChevronDown} from 'lucide-react';
import {HATCH_PATTERNS, type HatchPatternType} from '../types/net';

interface HatchPatternPickerProps {
  value: HatchPatternType;
  color: string;
  onChange: (pattern: HatchPatternType) => void;
  /** 'dropdown' for compact ribbon trigger, 'grid' for full inspector gallery */
  variant?: 'dropdown' | 'grid';
}

export const HatchSwatchSvg: React.FC<{
  pattern: HatchPatternType;
  color: string;
  size?: number;
}> = ({pattern, color, size = 34}) => {
  const safeColor = color || '#38bdf8';
  const pid = `hs-${pattern}-${safeColor.replace(/[^a-z0-9]/gi, '')}-${size}`;
  const isSolid = pattern === 'solid';

  const renderDef = () => {
    switch (pattern) {
      case 'diag45':
        return (
          <pattern id={pid} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="6" stroke={safeColor} strokeWidth="1.15" />
          </pattern>
        );
      case 'ansi32':
        return (
          <pattern id={pid} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="8" stroke={safeColor} strokeWidth="1" />
            <line x1="2.6" y1="0" x2="2.6" y2="8" stroke={safeColor} strokeWidth="1" />
          </pattern>
        );
      case 'diag135':
        return (
          <pattern id={pid} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
            <line x1="0" y1="0" x2="0" y2="6" stroke={safeColor} strokeWidth="1.15" />
          </pattern>
        );
      case 'cross':
        return (
          <pattern id={pid} width="6" height="6" patternUnits="userSpaceOnUse">
            <path d="M 6 0 L 0 0 0 6" fill="none" stroke={safeColor} strokeWidth="1" />
          </pattern>
        );
      case 'horizontal':
        return (
          <pattern id={pid} width="8" height="5" patternUnits="userSpaceOnUse">
            <line x1="0" y1="0" x2="8" y2="0" stroke={safeColor} strokeWidth="1.1" />
          </pattern>
        );
      case 'vertical':
        return (
          <pattern id={pid} width="5" height="8" patternUnits="userSpaceOnUse">
            <line x1="0" y1="0" x2="0" y2="8" stroke={safeColor} strokeWidth="1.1" />
          </pattern>
        );
      case 'dots':
        return (
          <pattern id={pid} width="6" height="6" patternUnits="userSpaceOnUse">
            <circle cx="1.5" cy="1.5" r="0.85" fill={safeColor} />
            <circle cx="4.5" cy="4.5" r="0.85" fill={safeColor} />
          </pattern>
        );
      case 'mesh':
        return (
          <pattern id={pid} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <path d="M 7 0 L 0 0 0 7" fill="none" stroke={safeColor} strokeWidth="0.95" />
          </pattern>
        );
      case 'brick':
        return (
          <pattern id={pid} width="12" height="8" patternUnits="userSpaceOnUse">
            <rect x="0" y="0" width="12" height="4" fill="none" stroke={safeColor} strokeWidth="0.85" />
            <line x1="6" y1="0" x2="6" y2="4" stroke={safeColor} strokeWidth="0.85" />
            <line x1="0" y1="4" x2="0" y2="8" stroke={safeColor} strokeWidth="0.85" />
            <line x1="0" y1="8" x2="12" y2="8" stroke={safeColor} strokeWidth="0.85" />
            <line x1="12" y1="4" x2="12" y2="8" stroke={safeColor} strokeWidth="0.85" />
          </pattern>
        );
      case 'concrete':
        return (
          <pattern id={pid} width="12" height="12" patternUnits="userSpaceOnUse">
            <polygon points="2,3 5,2 4,5" fill="none" stroke={safeColor} strokeWidth="0.7" />
            <polygon points="7,8 10,9 8,11" fill="none" stroke={safeColor} strokeWidth="0.7" />
            <circle cx="9.5" cy="3" r="0.7" fill={safeColor} />
            <circle cx="3" cy="9.5" r="0.65" fill={safeColor} />
          </pattern>
        );
      case 'hex':
        return (
          <pattern id={pid} width="10" height="8.6" patternUnits="userSpaceOnUse">
            <path d="M 2.5 0 L 7.5 0 L 10 4.3 L 7.5 8.6 L 2.5 8.6 L 0 4.3 Z" fill="none" stroke={safeColor} strokeWidth="0.8" />
          </pattern>
        );
      case 'wood':
        return (
          <pattern id={pid} width="14" height="10" patternUnits="userSpaceOnUse">
            <path d="M 0 2 Q 3.5 0.5 7 2 T 14 2 M 0 6 Q 3.5 7.5 7 6 T 14 6 M 0 9.5 Q 3.5 8.5 7 9.5 T 14 9.5" fill="none" stroke={safeColor} strokeWidth="0.85" />
          </pattern>
        );
      case 'steel':
        return (
          <pattern id={pid} width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="9" stroke={safeColor} strokeWidth="1.1" />
            <line x1="4.5" y1="0" x2="4.5" y2="9" stroke={safeColor} strokeWidth="0.9" strokeDasharray="3 2" />
          </pattern>
        );
      case 'gravel':
        return (
          <pattern id={pid} width="12" height="12" patternUnits="userSpaceOnUse">
            <path d="M 1 4 L 3 2 L 5 3 L 4 5 Z M 7 2 L 10 1 L 11 4 L 8 5 Z M 2 9 L 5 7 L 7 10 L 4 11 Z M 8 8 L 11 7 L 10 11 L 7 10 Z" fill="none" stroke={safeColor} strokeWidth="0.7" />
          </pattern>
        );
      case 'waves':
        return (
          <pattern id={pid} width="12" height="7" patternUnits="userSpaceOnUse">
            <path d="M 0 3.5 Q 3 0.8 6 3.5 T 12 3.5" fill="none" stroke={safeColor} strokeWidth="0.95" />
          </pattern>
        );
      case 'tiles':
        return (
          <pattern id={pid} width="8" height="8" patternUnits="userSpaceOnUse">
            <rect x="0.5" y="0.5" width="7" height="7" fill="none" stroke={safeColor} strokeWidth="0.8" />
            <rect x="2" y="2" width="4" height="4" fill={safeColor} fillOpacity="0.3" />
          </pattern>
        );
      case 'grass':
        return (
          <pattern id={pid} width="10" height="10" patternUnits="userSpaceOnUse">
            <path d="M 2 9 L 2 4 M 2 6 L 0.5 4.5 M 2 6 L 3.5 4.5 M 7 9 L 7 4 M 7 6 L 5.5 4.5 M 7 6 L 8.5 4.5" fill="none" stroke={safeColor} strokeWidth="0.85" strokeLinecap="round" />
          </pattern>
        );
      case 'chevron':
        return (
          <pattern id={pid} width="10" height="7" patternUnits="userSpaceOnUse">
            <path d="M 0 5.5 L 5 1.5 L 10 5.5" fill="none" stroke={safeColor} strokeWidth="0.95" />
          </pattern>
        );
      case 'stars':
        return (
          <pattern id={pid} width="10" height="10" patternUnits="userSpaceOnUse">
            <path d="M 5 1.5 L 5 8.5 M 1.5 5 L 8.5 5 M 2.5 2.5 L 7.5 7.5 M 7.5 2.5 L 2.5 7.5" fill="none" stroke={safeColor} strokeWidth="0.7" />
          </pattern>
        );
      case 'solid':
        return null;
    }
  };

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="block shrink-0 rounded-xs bg-black">
      <defs>{renderDef()}</defs>
      <rect
        x={0.5}
        y={0.5}
        width={size - 1}
        height={size - 1}
        fill={isSolid ? safeColor : `url(#${pid})`}
        fillOpacity={isSolid ? 0.55 : 1}
        stroke="#273244"
        strokeWidth={1}
      />
    </svg>
  );
};

export const HatchPatternPicker: React.FC<HatchPatternPickerProps> = ({
  value,
  color,
  onChange,
  variant = 'grid',
}) => {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const activeMeta = HATCH_PATTERNS.find((p) => p.id === value) ?? HATCH_PATTERNS[0];

  useEffect(() => {
    if (variant !== 'dropdown' || !open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [variant, open]);

  if (variant === 'grid') {
    return (
      <div className="grid grid-cols-4 gap-1.5">
        {HATCH_PATTERNS.map((p) => {
          const active = p.id === value;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => onChange(p.id)}
              title={p.label}
              className={`flex flex-col items-center gap-1 p-1 rounded border transition-colors cursor-pointer ${
                active
                  ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                  : 'bg-[#080c12] border-[#1f2937] text-neutral-400 hover:border-neutral-500 hover:text-neutral-200'
              }`}
            >
              <HatchSwatchSvg pattern={p.id} color={color} size={32} />
              <span className="text-[9px] leading-tight truncate w-full text-center">
                {p.label.split(' (')[0]}
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Galería de texturas / achurados (SMB / EB)"
        className="flex items-center gap-1.5 h-[22px] px-1 bg-black border border-[#2a3444] hover:border-sky-400 rounded text-[10px] text-neutral-200 cursor-pointer w-[118px]"
      >
        <HatchSwatchSvg pattern={value} color={color} size={15} />
        <span className="truncate flex-1 text-left">{activeMeta.label.split(' (')[0]}</span>
        <ChevronDown className="w-3 h-3 text-neutral-500 shrink-0" />
      </button>

      {open && (
        <div className="fixed z-50 mt-1 w-[278px] bg-[#0b1018] border border-[#2a3444] rounded-md shadow-2xl p-2"
          style={{
            left: Math.max(8, Math.min(window.innerWidth - 290, (wrapRef.current?.getBoundingClientRect().left ?? 8))),
            top: (wrapRef.current?.getBoundingClientRect().bottom ?? 90) + 4,
          }}
        >
          <div className="text-[10.5px] font-semibold text-neutral-200 pb-1.5 mb-1.5 border-b border-[#1d2532] flex items-center justify-between">
            <span>Texturas de achurado (SMB / EB)</span>
            <span className="text-[9.5px] font-mono text-sky-400">{HATCH_PATTERNS.length} opciones</span>
          </div>
          <div className="grid grid-cols-4 gap-1.5 max-h-[260px] overflow-y-auto pr-0.5">
            {HATCH_PATTERNS.map((p) => {
              const active = p.id === value;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    onChange(p.id);
                    setOpen(false);
                  }}
                  title={p.label}
                  className={`flex flex-col items-center gap-1 p-1 rounded border transition-colors cursor-pointer ${
                    active
                      ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                      : 'bg-black border-[#1e2736] text-neutral-400 hover:border-sky-400/50 hover:text-neutral-200'
                  }`}
                >
                  <HatchSwatchSvg pattern={p.id} color={color} size={34} />
                  <span className="text-[8.8px] leading-tight truncate w-full text-center">
                    {p.label.split(' (')[0]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
