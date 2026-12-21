import React from 'react';
import {Grid3X3, Magnet, MoveHorizontal, Table2} from 'lucide-react';
import type {CadTool, Point2D} from '../types/net';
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
  showTables: boolean;
  onToggleTables: () => void;
  lastSavedAt: string;
  syncStatus: string;
  bodyCount: number;
  entityCount: number;
}

const TOOL_HINTS: Record<CadTool, string> = {
  select: 'Clic en un cuerpo o trazo para seleccionar e inspeccionar',
  pan: 'Arrastra para desplazar la vista del plano',
  line: 'Línea: clic inicio y fin (ESC cancela)',
  polyline: 'Polilínea: clic vértices · Doble clic o Enter finaliza',
  circle: 'Círculo: clic centro y radio',
  arc: 'Arco: clic inicio, fin y punto de curvatura',
  rect: 'Rectángulo: clic dos esquinas opuestas',
  polygon: 'Polígono (hexágono): clic centro y radio',
  ellipse: 'Elipse: clic dos esquinas opuestas',
  hatch: 'Sombreado diagonal: clic dos esquinas opuestas',
  dimension: 'Cota lineal: clic dos puntos para acotar en Brazas (Bz)',
  leader: 'Directriz: clic punto de flecha y luego ubicación del texto',
  table: 'Tabla rápida: clic para insertar recuadro técnico editable',
  measure: 'Medir: clic dos puntos para ver distancia en Bz y metros',
  text: 'Texto: clic para insertar una nota técnica',
  move: 'Mover: clic sobre un trazo y luego destino (o selecciona primero)',
  copy: 'Copiar: clic sobre un trazo y luego ubicación de la copia',
  block: 'Bloque: clic en el plano para insertar el símbolo náutico elegido',
  erase: 'Borrar: clic sobre cualquier trazo para eliminarlo',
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
  showTables,
  onToggleTables,
  lastSavedAt,
  syncStatus,
  bodyCount,
  entityCount,
}) => {
  const coordX = (cursorWorld.x / PX_PER_BZ_DEPTH).toFixed(1);
  const coordY = (cursorWorld.y / PX_PER_BZ_DEPTH).toFixed(1);

  return (
    <footer className="h-8 shrink-0 bg-[#07090d] border-t border-[#1d232d] px-3 flex items-center justify-between gap-4 text-[11px] font-mono text-neutral-400 select-none z-20">
      <div className="flex items-center gap-3 min-w-0">
        <span className="tabular-nums text-neutral-200 whitespace-nowrap shrink-0">
          X {coordX} · Y {coordY} Bz
        </span>
        <span className="text-neutral-700 hidden sm:inline">|</span>
        <span className="text-sky-400 font-sans hidden sm:inline whitespace-nowrap shrink-0">
          Capa: {activeLayerName}
        </span>
        <span className="text-neutral-700 hidden lg:inline">|</span>
        <span className="font-sans text-neutral-400 truncate hidden lg:inline">
          {TOOL_HINTS[activeTool]}
        </span>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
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
        <button
          onClick={onToggleSnap}
          title="Ajuste a vértices y rejilla (F9)"
          className={`flex items-center gap-1 px-2 py-0.5 rounded font-sans text-[11px] whitespace-nowrap cursor-pointer ${
            snapEnabled ? 'bg-sky-500/15 text-sky-300' : 'text-neutral-500 hover:text-neutral-300'
          }`}
        >
          <Magnet className="w-3 h-3" />
          Ajuste
        </button>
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
        <span className="text-neutral-700 mx-1 hidden xl:inline">|</span>
        <span className="tabular-nums hidden xl:inline whitespace-nowrap text-neutral-500">
          {bodyCount} cuerpos · {entityCount} trazos · {syncStatus} ({lastSavedAt})
        </span>
      </div>
    </footer>
  );
};
