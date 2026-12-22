import React from 'react';
import {FilePlus2, LayoutTemplate, Plus, X} from 'lucide-react';
import type {CadLayout, NetPlan} from '../types/net';

interface DrawingTabsBarProps {
  plans: NetPlan[];
  activePlanId: string;
  onSelectPlan: (id: string) => void;
  onNewBlankDrawing: () => void;
  onClosePlan: (id: string) => void;
  layouts?: CadLayout[];
  activeLayoutId?: string;
  onSelectLayout?: (layoutId: string) => void;
  readOnly?: boolean;
}

export const DrawingTabsBar: React.FC<DrawingTabsBarProps> = ({
  plans,
  activePlanId,
  onSelectPlan,
  onNewBlankDrawing,
  onClosePlan,
  layouts,
  activeLayoutId = 'model',
  onSelectLayout,
  readOnly = false,
}) => {
  const hasLayouts = Boolean(layouts && layouts.length > 0 && onSelectLayout);

  return (
    <div
      role="tablist"
      aria-label="Pestañas de dibujos abiertos"
      className="h-7 shrink-0 bg-[#05070a] border-t border-[#1d232d] flex items-center justify-between px-1 gap-2 select-none z-20"
    >
      <div className="flex items-center gap-0.5 overflow-x-auto min-w-0">
        {plans.map((p) => {
          const active = p.id === activePlanId;
          return (
            <div
              key={p.id}
              role="tab"
              aria-selected={active}
              className={`group flex items-center gap-1.5 h-[22px] px-2.5 rounded-t text-[11px] whitespace-nowrap shrink-0 cursor-pointer border border-b-0 transition-colors ${
                active
                  ? 'bg-[#111824] text-sky-300 border-[#2b384d] font-medium'
                  : 'bg-transparent text-neutral-400 border-transparent hover:bg-[#0d121a] hover:text-neutral-200'
              }`}
              onClick={() => onSelectPlan(p.id)}
              title={p.name}
            >
              <FilePlus2 className={`w-3 h-3 shrink-0 ${active ? 'text-sky-400' : 'text-neutral-500'}`} />
              <span className="max-w-[160px] truncate">{p.name}</span>
              {!readOnly && plans.length > 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onClosePlan(p.id);
                  }}
                  title="Cerrar / eliminar pestaña"
                  className="p-0.5 rounded hover:bg-red-500/20 text-neutral-500 hover:text-red-300 opacity-60 group-hover:opacity-100 cursor-pointer"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              )}
            </div>
          );
        })}

        {!readOnly && (
          <button
            type="button"
            onClick={onNewBlankDrawing}
            title="Crear nuevo dibujo limpio (+)"
            className="flex items-center justify-center w-6 h-[22px] rounded-t text-neutral-300 hover:text-sky-300 hover:bg-[#121a26] cursor-pointer shrink-0 ml-0.5"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* AutoCAD-style Model Space / Paper Space Layout (Plot Viewer) switcher */}
      {hasLayouts && layouts && onSelectLayout && (
        <div
          className="flex items-center gap-0.5 shrink-0 border-l border-[#1d232d] pl-2 overflow-x-auto max-w-[48%]"
          aria-label="Espacio de modelo y presentaciones"
        >
          <button
            type="button"
            onClick={() => onSelectLayout('model')}
            title="Espacio Modelo (geometría real a escala 1:1)"
            className={`h-[20px] px-2.5 rounded text-[10.5px] font-medium whitespace-nowrap cursor-pointer border transition-colors ${
              activeLayoutId === 'model'
                ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50'
                : 'bg-[#0b1018] text-neutral-400 border-transparent hover:text-neutral-200 hover:bg-[#121926]'
            }`}
          >
            Modelo
          </button>
          {layouts.map((lay) => {
            const isLayActive = activeLayoutId === lay.id;
            return (
              <button
                key={lay.id}
                type="button"
                onClick={() => onSelectLayout(lay.id)}
                title={`Presentación / Ploteo: ${lay.name} (${lay.entities.length} elementos)`}
                className={`flex items-center gap-1 h-[20px] px-2.5 rounded text-[10.5px] font-medium whitespace-nowrap cursor-pointer border transition-colors ${
                  isLayActive
                    ? 'bg-amber-500/20 text-amber-200 border-amber-400/50'
                    : 'bg-[#0b1018] text-neutral-400 border-transparent hover:text-neutral-200 hover:bg-[#121926]'
                }`}
              >
                <LayoutTemplate className="w-3 h-3 shrink-0" />
                <span className="max-w-[120px] truncate">{lay.name}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
