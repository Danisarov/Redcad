import React, {useEffect, useRef, useState} from 'react';
import {ChevronUp, Image as ImageIcon, Layers, Magnet, X} from 'lucide-react';
import {
  LINE_WEIGHTS,
  OSNAP_LABELS,
  type CadTool,
  type IsoPlane,
  type MeasureUnit,
  type OsnapMode,
  type OsnapSettings,
  type Point2D,
} from '../types/net';
import {formatArea, formatLength} from '../utils/units';
import type {LiveMeasureInfo} from './CadCanvas';

interface StatusBarProps {
  cursorWorld: Point2D;
  zoom: number;
  activeTool: CadTool;
  activeLayerName: string;
  showGrid: boolean;
  onToggleGrid: () => void;
  orthoMode: boolean;
  onToggleOrtho: () => void;
  isoPlane?: IsoPlane;
  onChangeIsoPlane?: (plane: IsoPlane) => void;
  snapEnabled: boolean;
  onToggleSnap: () => void;
  osnapSettings: OsnapSettings;
  onToggleOsnapMode: (mode: OsnapMode) => void;
  showTables: boolean;
  onToggleTables: () => void;
  showLineWeights: boolean;
  onToggleLineWeights: () => void;
  activeLineWeight: number;
  onChangeActiveLineWeight?: (w: number) => void;
  measureUnit: MeasureUnit;
  onChangeMeasureUnit: (u: MeasureUnit) => void;
  metersPerPx: number;
  liveMeasure: LiveMeasureInfo | null;
  isNetDrawing: boolean;
  hasPdfBackground?: boolean;
  showPdfBackground?: boolean;
  onTogglePdfBackground?: () => void;
  bodyCount: number;
  entityCount: number;
  selectedCount: number;
  importProgress?: {percent: number; message: string} | null;
  importError?: string | null;
  onDismissImportError?: () => void;
}

const TOOL_LABELS: Record<CadTool, string> = {
  select: 'Selec.',
  pan: 'Encuadre',
  line: 'Línea (L)',
  polyline: 'Polilínea (PL)',
  circle: 'Círculo (C)',
  arc: 'Arco (A)',
  rect: 'Rect. (REC)',
  polygon: 'Políg. (POL)',
  ellipse: 'Elipse (EL)',
  hatch: 'Somb. (SMB)',
  region: 'Región (REG)',
  text: 'Texto (T)',
  mtext: 'Txt. Múlt. (TXM)',
  dimension: 'Cota',
  leader: 'Directriz',
  table: 'Tabla',
  measure: 'Dist. (DI)',
  area: 'Área',
  move: 'Desplaz. (D)',
  copy: 'Copiar (CO)',
  rotate: 'Rotar (GI)',
  mirror: 'Simetría (SI)',
  offset: 'Desfase (EQ)',
  stretch: 'Estirar (EI)',
  extend: 'Alargar (AL)',
  trim: 'Recortar (RR)',
  chamfer: 'Chaflán (CHA)',
  fillet: 'Empalme (MP)',
  break: 'Separar',
  zoom_window: 'Zoom Vent.',
  block: 'Bloque (IN)',
  erase: 'Borrar (B)',
};

export const StatusBar: React.FC<StatusBarProps> = ({
  cursorWorld,
  zoom,
  activeTool,
  activeLayerName,
  showGrid,
  onToggleGrid,
  orthoMode,
  onToggleOrtho,
  isoPlane = 'off',
  onChangeIsoPlane,
  snapEnabled,
  onToggleSnap,
  osnapSettings,
  onToggleOsnapMode,
  showTables,
  onToggleTables,
  showLineWeights,
  onToggleLineWeights,
  activeLineWeight,
  onChangeActiveLineWeight,
  measureUnit,
  onChangeMeasureUnit,
  metersPerPx,
  liveMeasure,
  isNetDrawing,
  hasPdfBackground,
  showPdfBackground,
  onTogglePdfBackground,
  bodyCount,
  entityCount,
  selectedCount,
  importProgress,
  importError,
  onDismissImportError,
}) => {
  const [osnapMenuOpen, setOsnapMenuOpen] = useState(false);
  const [lwtMenuOpen, setLwtMenuOpen] = useState(false);
  const [isoMenuOpen, setIsoMenuOpen] = useState(false);
  const osnapWrapRef = useRef<HTMLDivElement>(null);
  const lwtWrapRef = useRef<HTMLDivElement>(null);
  const isoWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (osnapWrapRef.current && !osnapWrapRef.current.contains(e.target as Node)) {
        setOsnapMenuOpen(false);
      }
      if (lwtWrapRef.current && !lwtWrapRef.current.contains(e.target as Node)) {
        setLwtMenuOpen(false);
      }
      if (isoWrapRef.current && !isoWrapRef.current.contains(e.target as Node)) {
        setIsoMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, []);

  const enabledOsnapCount = OSNAP_LABELS.filter((m) => osnapSettings[m.id]).length;
  const xScaled = formatLength(cursorWorld.x, measureUnit, metersPerPx, false);
  const yScaled = formatLength(cursorWorld.y, measureUnit, metersPerPx, false);

  return (
    <footer className="h-8 bg-[#0b0e13] border-t border-[#1c222d] flex items-center justify-between px-2.5 text-[10.5px] font-mono text-neutral-400 shrink-0 select-none gap-2 print:hidden">
      {/* Left: Coordinates + Active tool + Live Measurements Strip */}
      <div className="flex items-center gap-2.5 min-w-0 overflow-x-auto">
        <span className="text-neutral-200 tabular-nums whitespace-nowrap">
          X:{xScaled} Y:{yScaled}
        </span>
        <span className="text-neutral-700">|</span>
        <span className="text-sky-400 font-sans font-medium whitespace-nowrap">
          {TOOL_LABELS[activeTool]}
        </span>
        <span className="text-neutral-700 hidden md:inline">|</span>
        <span className="hidden md:flex items-center gap-1 text-neutral-300 font-sans whitespace-nowrap">
          <Layers className="w-3 h-3 text-sky-400" />
          {activeLayerName}
        </span>

        {/* Live geometry calculation panel (Distancia / Área / Radio / Diámetro / Ángulo) */}
        {liveMeasure && (
          <>
            <span className="text-neutral-700">|</span>
            <div className="flex items-center gap-2 px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 whitespace-nowrap tabular-nums">
              {liveMeasure.lengthPx !== undefined && (
                <span>
                  <span className="text-emerald-400/80">L:</span> {formatLength(liveMeasure.lengthPx, measureUnit, metersPerPx)}
                </span>
              )}
              {liveMeasure.areaPx2 !== undefined && liveMeasure.areaPx2 > 0 && (
                <span>
                  <span className="text-emerald-400/80">A:</span> {formatArea(liveMeasure.areaPx2, measureUnit, metersPerPx)}
                </span>
              )}
              {liveMeasure.radiusPx !== undefined && (
                <span>
                  <span className="text-emerald-400/80">R:</span> {formatLength(liveMeasure.radiusPx, measureUnit, metersPerPx)}
                </span>
              )}
              {liveMeasure.diameterPx !== undefined && (
                <span>
                  <span className="text-emerald-400/80">Ø:</span> {formatLength(liveMeasure.diameterPx, measureUnit, metersPerPx)}
                </span>
              )}
              {liveMeasure.angleDeg !== undefined && (
                <span>
                  <span className="text-emerald-400/80">∠</span> {liveMeasure.angleDeg.toFixed(1)}°
                </span>
              )}
            </div>
          </>
        )}

        {selectedCount > 0 && (
          <span className="text-sky-300 font-sans whitespace-nowrap">
            · {selectedCount} sel.
          </span>
        )}

        {/* Live DWG/DXF import percentage bar */}
        {importProgress && (
          <div className="flex items-center gap-2 px-2 py-0.5 rounded bg-sky-500/15 border border-sky-400/40 shrink-0">
            <span className="text-[10px] font-sans text-sky-200 max-w-[180px] truncate">
              {importProgress.message}
            </span>
            <div className="w-24 h-1.5 rounded-full bg-[#1a2230] overflow-hidden shrink-0">
              <div
                className="h-full bg-sky-400 transition-all duration-150 ease-out"
                style={{width: `${Math.max(0, Math.min(100, Math.round(importProgress.percent)))}%`}}
              />
            </div>
            <span className="text-[10px] font-mono font-semibold text-sky-300 tabular-nums w-8 text-right">
              {Math.max(0, Math.min(100, Math.round(importProgress.percent)))}%
            </span>
          </div>
        )}

        {/* Persistent dismissible import error indicator */}
        {!importProgress && importError && (
          <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-red-500/15 border border-red-400/40 text-red-200 shrink-0 max-w-[340px]">
            <span className="text-[10px] font-sans truncate" title={importError}>
              {importError}
            </span>
            {onDismissImportError && (
              <button
                type="button"
                onClick={onDismissImportError}
                title="Cerrar error"
                className="p-0.5 rounded hover:bg-red-500/30 text-red-300 cursor-pointer shrink-0"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Right: Scale unit selector (m/cm/mm[/Bz]) + AutoCAD toggles + LWT Lineweight Viewer */}
      <div className="flex items-center gap-1 shrink-0">
        {/* Measurement unit / scale selector */}
        <select
          value={measureUnit}
          onChange={(e) => onChangeMeasureUnit(e.target.value as MeasureUnit)}
          title="Escala de medición (metros, centímetros, milímetros)"
          className="h-5 px-1 text-[10px] bg-black border border-[#2a3444] rounded text-sky-300 outline-none cursor-pointer font-mono"
        >
          <option value="m">m</option>
          <option value="cm">cm</option>
          <option value="mm">mm</option>
          {isNetDrawing && <option value="bz">Bz</option>}
        </select>

        {hasPdfBackground && onTogglePdfBackground && (
          <button
            onClick={onTogglePdfBackground}
            title="Mostrar u ocultar imagen de fondo del PDF escaneado"
            className={`flex items-center gap-1 px-1.5 py-0.5 rounded font-sans text-[10px] cursor-pointer transition-colors ${
              showPdfBackground !== false
                ? 'bg-sky-500/20 text-sky-300 border border-sky-400/40'
                : 'text-neutral-500 hover:text-neutral-200 border border-transparent'
            }`}
          >
            <ImageIcon className="w-3 h-3" />
            PDF
          </button>
        )}

        <button
          onClick={onToggleGrid}
          title="Rejilla (F7)"
          className={`px-1.5 py-0.5 rounded font-sans text-[10px] cursor-pointer transition-colors ${
            showGrid ? 'bg-sky-500/20 text-sky-300 border border-sky-400/40' : 'text-neutral-500 hover:text-neutral-200 border border-transparent'
          }`}
        >
          Rejilla
        </button>

        <button
          onClick={onToggleOrtho}
          title={isoPlane !== 'off' ? 'Orto isométrico (F8) — bloquea a ejes 30°/90°/150°' : 'Modo ortogonal (F8)'}
          className={`px-1.5 py-0.5 rounded font-sans text-[10px] cursor-pointer transition-colors ${
            orthoMode ? 'bg-sky-500/20 text-sky-300 border border-sky-400/40' : 'text-neutral-500 hover:text-neutral-200 border border-transparent'
          }`}
        >
          {isoPlane !== 'off' ? 'Orto ISO' : 'Orto'}
        </button>

        {/* AutoCAD ISODRAFT / Isoplane selector (F5) */}
        {onChangeIsoPlane && (
          <div ref={isoWrapRef} className="relative flex items-center">
            <button
              onClick={() => {
                const order: IsoPlane[] = ['off', 'left', 'top', 'right'];
                const next = order[(order.indexOf(isoPlane) + 1) % order.length];
                onChangeIsoPlane(next);
              }}
              title="Dibujo Isométrico / Isoplano (F5) — cambia entre Izquierdo, Superior y Derecho"
              className={`flex items-center gap-1 pl-1.5 pr-1 py-0.5 rounded-l font-sans text-[10px] cursor-pointer transition-colors border ${
                isoPlane !== 'off'
                  ? 'bg-violet-500/20 text-violet-200 border-violet-400/50'
                  : 'text-neutral-500 hover:text-neutral-200 border-transparent'
              }`}
            >
              <svg viewBox="0 0 16 16" className="w-3 h-3 shrink-0" fill="none" aria-hidden="true">
                <path d="M8 2L14 5.5V11.5L8 15L2 11.5V5.5L8 2Z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
                <path d="M8 8.5V15M8 8.5L14 5.5M8 8.5L2 5.5" stroke="currentColor" strokeWidth="1.1" />
                {isoPlane === 'top' && <polygon points="8,2 14,5.5 8,8.5 2,5.5" fill="#38bdf8" fillOpacity="0.65" />}
                {isoPlane === 'left' && <polygon points="2,5.5 8,8.5 8,15 2,11.5" fill="#22c55e" fillOpacity="0.65" />}
                {isoPlane === 'right' && <polygon points="14,5.5 8,8.5 8,15 14,11.5" fill="#f97316" fillOpacity="0.65" />}
              </svg>
              <span>
                {isoPlane === 'off'
                  ? 'ISO'
                  : isoPlane === 'left'
                    ? 'ISO Izq'
                    : isoPlane === 'top'
                      ? 'ISO Sup'
                      : 'ISO Der'}
              </span>
            </button>
            <button
              onClick={() => setIsoMenuOpen((o) => !o)}
              title="Elegir plano isométrico (F5)"
              className={`px-0.5 py-0.5 rounded-r border border-l-0 cursor-pointer transition-colors ${
                isoPlane !== 'off'
                  ? 'bg-violet-500/20 text-violet-200 border-violet-400/50'
                  : 'text-neutral-500 hover:text-neutral-200 border-transparent'
              }`}
            >
              <ChevronUp className="w-3 h-3" />
            </button>

            {isoMenuOpen && (
              <div className="absolute bottom-7 right-0 w-52 bg-[#0d1117] border border-[#2a3444] rounded-md shadow-2xl p-1.5 z-50 font-sans">
                <div className="text-[10.5px] font-semibold text-neutral-200 px-1.5 pb-1.5 mb-1 border-b border-[#1d2532] flex items-center justify-between">
                  <span>Orto Isométrico (ISODRAFT)</span>
                  <span className="text-[9.5px] font-mono text-neutral-500">F5</span>
                </div>
                {(
                  [
                    {id: 'off', label: 'Desactivado (2D estándar)', hint: '0° / 90°', dot: '#64748b'},
                    {id: 'left', label: 'Isoplano Izquierdo', hint: '90° / 150°', dot: '#22c55e'},
                    {id: 'top', label: 'Isoplano Superior', hint: '30° / 150°', dot: '#38bdf8'},
                    {id: 'right', label: 'Isoplano Derecho', hint: '30° / 90°', dot: '#f97316'},
                  ] as Array<{id: IsoPlane; label: string; hint: string; dot: string}>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onChangeIsoPlane(opt.id);
                      setIsoMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded text-[11px] cursor-pointer ${
                      isoPlane === opt.id
                        ? 'bg-violet-500/20 text-violet-100'
                        : 'text-neutral-300 hover:bg-[#161c26]'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{backgroundColor: opt.dot}} />
                      {opt.label}
                    </span>
                    <span className="text-[9.5px] font-mono text-neutral-500">{opt.hint}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* OSNAP Split Control */}
        <div ref={osnapWrapRef} className="relative flex items-center">
          <button
            onClick={onToggleSnap}
            title="Referencia a objetos AutoCAD (F9)"
            className={`flex items-center gap-1 pl-1.5 pr-1 py-0.5 rounded-l font-sans text-[10px] cursor-pointer transition-colors border ${
              snapEnabled ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/40' : 'text-neutral-500 hover:text-neutral-200 border-transparent'
            }`}
          >
            <Magnet className="w-3 h-3" />
            OSNAP ({enabledOsnapCount})
          </button>
          <button
            onClick={() => setOsnapMenuOpen((o) => !o)}
            title="Configurar puntos OSNAP"
            className={`px-0.5 py-0.5 rounded-r border border-l-0 cursor-pointer transition-colors ${
              snapEnabled ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/40' : 'text-neutral-500 hover:text-neutral-200 border-transparent'
            }`}
          >
            <ChevronUp className="w-3 h-3" />
          </button>

          {osnapMenuOpen && (
            <div className="absolute bottom-7 right-0 w-56 bg-[#0d1117] border border-[#2a3444] rounded-md shadow-2xl p-2 z-50 font-sans">
              <div className="text-[10.5px] font-semibold text-neutral-200 pb-1.5 mb-1.5 border-b border-[#1d2532]">
                Referencia a objetos (OSNAP)
              </div>
              <div className="space-y-1">
                {OSNAP_LABELS.map((mode) => {
                  const checked = osnapSettings[mode.id];
                  return (
                    <label key={mode.id} className="flex items-center justify-between gap-2 px-1.5 py-1 rounded hover:bg-[#161c26] cursor-pointer text-[11px]">
                      <span className="flex items-center gap-2 text-neutral-200">
                        <span className="w-2 h-2 rounded-xs shrink-0" style={{backgroundColor: checked ? mode.color : '#334155'}} />
                        {mode.label}
                      </span>
                      <input type="checkbox" checked={checked} onChange={() => onToggleOsnapMode(mode.id)} className="accent-emerald-400 cursor-pointer" />
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* AutoCAD LWT (Lineweight Viewer — replaces "Última sincronización"!) */}
        <div ref={lwtWrapRef} className="relative flex items-center">
          <button
            onClick={onToggleLineWeights}
            title="LWT — Mostrar/ocultar espesores de línea reales (igual que AutoCAD)"
            className={`flex items-center gap-1 pl-1.5 pr-1 py-0.5 rounded-l font-mono text-[10px] font-semibold cursor-pointer transition-colors border ${
              showLineWeights
                ? 'bg-sky-500/20 text-sky-200 border-sky-400/50'
                : 'text-neutral-500 hover:text-neutral-200 border-transparent'
            }`}
          >
            <span className="flex flex-col gap-[2px] w-3">
              <span className="h-[1px] bg-current w-full" />
              <span className="h-[2px] bg-current w-full" />
            </span>
            LWT
          </button>
          <button
            onClick={() => setLwtMenuOpen((o) => !o)}
            title="Visualizador de espesores de línea"
            className={`px-0.5 py-0.5 rounded-r border border-l-0 cursor-pointer transition-colors ${
              showLineWeights
                ? 'bg-sky-500/20 text-sky-200 border-sky-400/50'
                : 'text-neutral-500 hover:text-neutral-200 border-transparent'
            }`}
          >
            <ChevronUp className="w-3 h-3" />
          </button>

          {lwtMenuOpen && (
            <div className="absolute bottom-7 right-0 w-48 bg-[#0d1117] border border-[#2a3444] rounded-md shadow-2xl p-2 z-50 font-sans">
              <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-[#1d2532]">
                <span className="text-[10.5px] font-semibold text-neutral-200">Espesor de línea (LWT)</span>
                <button
                  onClick={onToggleLineWeights}
                  className={`text-[9.5px] px-1.5 py-0.5 rounded cursor-pointer ${showLineWeights ? 'bg-sky-500/25 text-sky-300' : 'bg-[#1a2230] text-neutral-400'}`}
                >
                  {showLineWeights ? 'ON' : 'OFF'}
                </button>
              </div>
              <div className="space-y-0.5 max-h-56 overflow-y-auto">
                {LINE_WEIGHTS.map((w) => {
                  const isActive = Math.abs(activeLineWeight - w) < 0.05;
                  return (
                    <button
                      key={w}
                      type="button"
                      onClick={() => {
                        onChangeActiveLineWeight?.(w);
                        setLwtMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-2 py-1 rounded text-[10.5px] cursor-pointer ${
                        isActive ? 'bg-sky-500/20 text-sky-200' : 'text-neutral-300 hover:bg-[#161c26]'
                      }`}
                    >
                      <span className="font-mono w-10 text-left">{w.toFixed(1)} px</span>
                      <span className="flex-1 flex items-center">
                        <span
                          className="w-full rounded-full"
                          style={{
                            height: `${Math.max(1, Math.min(6, w))}px`,
                            backgroundColor: isActive ? '#38bdf8' : '#cbd5e1',
                          }}
                        />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {isNetDrawing && (
          <button
            onClick={onToggleTables}
            className={`px-1.5 py-0.5 rounded font-sans text-[10px] cursor-pointer transition-colors ${
              showTables ? 'bg-sky-500/20 text-sky-300 border border-sky-400/40' : 'text-neutral-500 hover:text-neutral-200 border border-transparent'
            }`}
          >
            Tablas
          </button>
        )}

        <span className="text-neutral-700">|</span>
        <span className="text-neutral-300 tabular-nums">{Math.round(zoom * 100)}%</span>
        <span className="text-neutral-700 hidden xl:inline">|</span>
        <span className="hidden xl:inline text-neutral-500 tabular-nums">
          {isNetDrawing ? `${bodyCount} cuerpos · ` : ''}{entityCount} obj.
        </span>
      </div>
    </footer>
  );
};
