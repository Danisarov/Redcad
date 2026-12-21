import React, {useEffect, useRef, useState} from 'react';
import {ChevronDown} from 'lucide-react';
import {CAD_COLORS, findColorMeta} from '../types/net';

interface ColorPalettePickerProps {
  value: string;
  onChange: (hex: string) => void;
  compact?: boolean;
  fullWidth?: boolean;
}

export const ColorPalettePicker: React.FC<ColorPalettePickerProps> = ({
  value,
  onChange,
  compact = false,
  fullWidth = false,
}) => {
  const [open, setOpen] = useState(false);
  const [hexDraft, setHexDraft] = useState(value);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setHexDraft(value);
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  const meta = findColorMeta(value);
  const displayCode = meta ? `${meta.code} · ${value.toUpperCase()}` : value.toUpperCase();

  const commitHex = () => {
    const clean = hexDraft.trim();
    const withHash = clean.startsWith('#') ? clean : `#${clean}`;
    if (/^#[0-9a-fA-F]{6}$/.test(withHash) || /^#[0-9a-fA-F]{3}$/.test(withHash)) {
      onChange(withHash.toLowerCase());
    } else {
      setHexDraft(value);
    }
  };

  return (
    <div ref={ref} className={`relative ${fullWidth ? 'w-full' : 'inline-block'}`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        title={`Color actual: ${meta?.name ?? 'Personalizado'} (${displayCode})`}
        className={`flex items-center gap-1.5 px-1.5 bg-black border border-[#2a3444] hover:border-sky-400/70 rounded text-neutral-100 cursor-pointer transition-colors ${
          compact ? 'h-6 text-[10px]' : 'h-7 text-[11px]'
        } ${fullWidth ? 'w-full justify-between' : ''}`}
      >
        <span className="flex items-center gap-1.5 min-w-0">
          <span
            className="w-3.5 h-3.5 rounded-sm border border-white/25 shrink-0"
            style={{backgroundColor: value}}
          />
          <span className="font-mono text-[10px] text-neutral-200 truncate">
            {meta ? `${meta.code} (${value.toUpperCase()})` : value.toUpperCase()}
          </span>
        </span>
        <ChevronDown className="w-3 h-3 text-neutral-400 shrink-0" />
      </button>

      {open && (
        <div className="fixed sm:absolute z-[80] mt-1.5 left-4 sm:left-0 w-[276px] rounded-md bg-[#0b1018] border border-[#2a3548] shadow-2xl p-2.5 space-y-2.5">
          <div className="flex items-center justify-between text-[10px] text-neutral-400">
            <span className="font-medium text-neutral-200">Paleta de colores CAD (ACI / HEX)</span>
            <span className="font-mono text-sky-300">{meta?.code ?? 'Custom'}</span>
          </div>

          <div className="grid grid-cols-6 gap-1.5">
            {CAD_COLORS.map((c) => {
              const selected = c.value.toLowerCase() === value.toLowerCase();
              return (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => {
                    onChange(c.value);
                    setOpen(false);
                  }}
                  title={`${c.name} — ${c.code} (${c.value.toUpperCase()})`}
                  className={`flex flex-col items-center p-1 rounded border cursor-pointer transition-all ${
                    selected
                      ? 'border-sky-400 bg-sky-500/15'
                      : 'border-[#1d2635] hover:border-neutral-400 bg-black/40'
                  }`}
                >
                  <span
                    className="w-5 h-3.5 rounded-[2px] border border-white/20"
                    style={{backgroundColor: c.value}}
                  />
                  <span className="text-[8px] font-mono text-neutral-400 mt-0.5 leading-none">
                    {c.code.replace('ACI ', '')}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="pt-2 border-t border-[#1e2736] flex items-center gap-1.5">
            <input
              type="color"
              value={/^#[0-9a-fA-F]{6}$/.test(value) ? value : '#38bdf8'}
              onChange={(e) => onChange(e.target.value)}
              title="Selector libre"
              className="w-7 h-7 bg-black border border-[#2a3444] rounded cursor-pointer shrink-0"
            />
            <input
              type="text"
              value={hexDraft}
              onChange={(e) => setHexDraft(e.target.value)}
              onBlur={commitHex}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitHex();
                  setOpen(false);
                }
              }}
              placeholder="#38BDF8"
              className="flex-1 h-7 px-2 text-[11px] font-mono uppercase bg-black border border-[#2a3444] rounded text-neutral-100 focus:border-sky-400 outline-none"
            />
            <button
              type="button"
              onClick={() => {
                commitHex();
                setOpen(false);
              }}
              className="h-7 px-2 text-[10px] font-semibold bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 border border-sky-400/40 rounded cursor-pointer"
            >
              OK
            </button>
          </div>

          {meta && (
            <div className="text-[10px] text-neutral-400 truncate">
              {meta.name} · <span className="font-mono text-neutral-200">{meta.value.toUpperCase()}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
