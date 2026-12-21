import React, {useEffect, useRef, useState} from 'react';
import {ChevronUp, Grid3X3, Magnet, MoveHorizontal, Table2} from 'lucide-react';
import {
  OSNAP_LABELS,
  type CadTool,
  type OsnapMode,
  type OsnapSettings,
  type Point2D,
} from '../types/net';
import {PX_PER_BZ_DEPTH} from '../utils/layout';

interface StatusBarProps {
  cursorWorld: Point2D;
  zoom: number;
  activeTool: CadTool;
  activeLayerName: string;
  showGrid: boolean;
  onToggleGrid: () => void;
  orthoMode: boolean;
  onToggleOrtho: () => void;
  snapEnabled: boolean;
  onToggleSnap: () => void;
  osnapSettings: OsnapSettings;
  onToggleOsnapMode: (mode: OsnapMode) => void;
  showTables: boolean;
  onToggleTables: () => void;
  lastSavedAt: string;
  syncStatus: string;
  bodyCount: number;
  entityCount: number;
  selectedCount: number;
}

const TOOL_HINTS: Record<CadTool, string> = {
  select: 'Clic o arrastra recuadro (izq→der azul, der→izq verde) · Arrastra selección para mover · Supr borra',
  pan: 'Arrastra para desplazar la vista del plano',
  line: 'Línea: clic inicio y fin (ESC cancela)',
  polyline: 'Polilínea: clic vértices · Doble clic o Enter finaliza',
  circle: 'Círculo: clic centro y radio',
  arc: 'Arco: clic inicio, fin y punto de curvatura',
  rect: 'Rectángulo: clic dos esquinas opuestas',
  polygon: 'Polígono (hexágono): clic centro y radio',
  ellipse: 'Elipse: clic dos esquinas opuestas',
  hatch: 'Achurar: clic dos esquinas opuestas (elige patrón en Modificar)',
  dimension: 'Cota lineal: clic dos puntos para acotar en Brazas (Bz)',
  leader: 'Directriz: clic punto de flecha y luego ubicación del texto',
  table: 'Tabla rápida: clic para insertar recuadro técnico editable',
  measure: 'Medir: clic dos puntos para ver distancia en Bz y metros',
  text: 'Texto: clic para insertar nota editable (fuente, tamaño, subrayado)',
  move: 'Mover: mantén clic izquierdo y arrastra los elementos',
  copy: 'Copiar: clic sobre un trazo y luego ubicación de la copia',
  block: 'Bloque: clic en el plano para insertar el símbolo náutico elegido',
  erase: 'Borrar: clic en un trazo o arrastra un recuadro para borrar varios',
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
  snapEnabled,
  onToggleSnap,
  osnapSettings,
  onToggleOsnapMode,
  showTables,
  onToggleTables,
  lastSavedAt,
  syncStatus,
  bodyCount,
  entityCount,
  selectedCount,
}) => {
  const [osnapOpen, setOsnapOpen] = useState(false);
  const popRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!osnapOpen) return;
    const onDocDown = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        setOsnapOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, [osnapOpen]);

  const coordX = (cursorWorld.x / PX_PER_BZ_DEPTH).toFixed(1);
  const coordY = (cursorWorld.y / PX_PER_BZ_DEPTH).toFixed(1);
  const activeOsnapCount = OSNAP_LABELS.filter((m) => osnapSettings[m.id]).length;

  return (
    <footer className="h-8 shrink-0 bg-[#07090d] border-t border-[#1d232d] px-3 flex items-center justify-between gap-3 text-[11px] font-mono text-neutral-400 select-none z-30 print:hidden">
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="tabular-nums text-neutral-200 whitespace-nowrap shrink-0">
          X {coordX} · Y {coordY} Bz
        </span>
        <span className="text-neutral-700 hidden sm:inline">|</span>
        <span className="text-sky-400 font-sans hidden sm:inline whitespace-nowrap shrink-0">
          Capa: {activeLayerName}
        </span>
        {selectedCount > 0 && (
          <>
            <span className="text-neutral-700">|</span>
            <span className="text-emerald-400 font-sans whitespace-nowrap shrink-0">
              {selectedCount} selec.
            </span>
          </>
        )}
        <span className="text-neutral-700 hidden xl:inline">|</span>
        <span className="font-sans text-neutral-400 truncate hidden xl:inline">
          {TOOL_HINTS[activeTool]}
        </span>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          onClick={onToggleGrid}
          title="Mostrar/ocultar rejilla (F7)"
          className={`flex items-center gap-1 px-2 py-0.5 rounded font-sans text-[11px] whitespace-nowrap cursor-pointer ${
            showGrid ? 'bg-sky-500/15 text-sky-300' : 'text-neutral-500 hover:text-neutral-300'
          }`}
        >
          <Grid3X3 className="w-3 h-3" />
          Rejilla
        </button>
        <button
          onClick={onToggleOrtho}
          title="Modo ortogonal (F8)"
          className={`flex items-center gap-1 px-2 py-0.5 rounded font-sans text-[11px] whitespace-nowrap cursor-pointer ${
            orthoMode ? 'bg-sky-500/15 text-sky-300' : 'text-neutral-500 hover:text-neutral-300'
          }`}
        >
          <MoveHorizontal className="w-3 h-3" />
          Orto
        </button>

        {/* OSNAP toggle + settings popover */}
        <div ref={popRef} className="relative flex items-center">
          <button
            onClick={onToggleSnap}
            title="Activar/desactivar referencia a objetos OSNAP (F9)"
            className={`flex items-center gap-1 px-2 py-0.5 rounded-l font-sans text-[11px] whitespace-nowrap cursor-pointer ${
              snapEnabled ? 'bg-emerald-500/15 text-emerald-300' : 'text-neutral-500 hover:text-neutral-300'
            }`}
          >
            <Magnet className="w-3 h-3" />
            OSNAP ({activeOsnapCount})
          </button>
          <button
            onClick={() => setOsnapOpen((o) => !o)}
            title="Elegir puntos de referencia (Endpoint, Midpoint, Intersección...)"
            className={`px-1 py-0.5 rounded-r border-l border-[#1d2530] cursor-pointer ${
              snapEnabled ? 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25' : 'text-neutral-500 hover:text-neutral-300 hover:bg-[#141a24]'
            }`}
          >
            <ChevronUp className="w-3 h-3" />
          </button>

          {osnapOpen && (
            <div className="absolute right-0 bottom-full mb-1.5 w-60 rounded-md bg-[#0b1018] border border-[#2a3548] shadow-2xl p-2 z-50 font-sans">
              <div className="text-[11px] font-semibold text-neutral-100 pb-1.5 mb-1.5 border-b border-[#1e2736]">
                Puntos de referencia (OSNAP)
              </div>
              <div className="space-y-1">
                {OSNAP_LABELS.map((mode) => (
                  <label
                    key={mode.id}
                    className="flex items-center justify-between gap-2 px-1.5 py-1 rounded hover:bg-[#141d2a] cursor-pointer text-[11px] text-neutral-200"
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={osnapSettings[mode.id]}
                        onChange={() => onToggleOsnapMode(mode.id)}
                        className="accent-emerald-400 cursor-pointer"
                      />
                      <span>{mode.label}</span>
                    </span>
                    <span
                      className="text-[10px] font-mono px-1 rounded"
                      style={{color: mode.color}}
                    >
                      {mode.short}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>

        <button
          onClick={onToggleTables}
          title="Tablas flotadores/plomos"
          className={`flex items-center gap-1 px-2 py-0.5 rounded font-sans text-[11px] whitespace-nowrap cursor-pointer ${
            showTables ? 'bg-sky-500/15 text-sky-300' : 'text-neutral-500 hover:text-neutral-300'
          }`}
        >
          <Table2 className="w-3 h-3" />
          Tablas
        </button>

        <span className="text-neutral-700 mx-1 hidden sm:inline">|</span>
        <span className="tabular-nums hidden sm:inline whitespace-nowrap">
          {Math.round(zoom * 100)}%
        </span>
        <span className="text-neutral-700 mx-1 hidden lg:inline">|</span>
        <span className="tabular-nums hidden lg:inline whitespace-nowrap text-neutral-500">
          {bodyCount} cuerpos · {entityCount} trazos · {syncStatus} ({lastSavedAt})
        </span>
      </div>
    </footer>
  );
};
