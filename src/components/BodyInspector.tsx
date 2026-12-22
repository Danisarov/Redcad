import React, {useEffect, useState} from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  ArrowRight,
  Copy,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Ruler,
  Scissors,
  Trash2,
} from 'lucide-react';
import {
  CAD_FONT_FAMILIES,
  ENTITY_TYPE_LABELS,
  ERA_PALETTES,
  HATCH_PATTERNS,
  LINE_STYLES,
  LINE_WEIGHTS,
  findColorMeta,
  type ArmingPeriod,
  type CadEntity,
  type CadLayer,
  type DimArrowStyle,
  type DimMode,
  type DimTextPos,
  type HatchPatternType,
  type LineStyleType,
  type MeasureUnit,
  type NetBody,
  type NetZone,
  type PanelOrientation,
  type TextDecorationMode,
} from '../types/net';
import {measureEntity} from '../utils/cadGeometry';
import type {BillOfMaterials} from '../utils/materials';
import {formatArea, formatLength} from '../utils/units';
import {ColorPalettePicker} from './ColorPalettePicker';
import {HatchPatternPicker} from './HatchPatternPicker';

interface BodyInspectorProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  selectedBody: NetBody | null;
  selectedBodyIds: string[];
  selectedBodyIndex: number;
  totalBodies: number;
  selectedEntities: CadEntity[];
  layers: CadLayer[];
  bom: BillOfMaterials;
  onUpdateBody: (id: string, patch: Partial<NetBody>) => void;
  onInsertBody: (side: 'left' | 'right') => void;
  onDuplicateBody: (id: string) => void;
  onMoveBody: (id: string, dir: -1 | 1) => void;
  onDeleteBody: (id: string) => void;
  onDeleteEntities: (ids: string[]) => void;
  onDeleteSelection: (bodyIds: string[], entityIds: string[]) => void;
  onUpdateEntities: (ids: string[], patch: Partial<CadEntity>) => void;
  onOpenMaterialsView: () => void;
  isNetDrawing: boolean;
  measureUnit: MeasureUnit;
  metersPerPx: number;
  needsTemplateExplode?: boolean;
  onExplodeTemplate?: () => void;
  onExplodeSelected?: () => void;
  onQuickDimensionEntity?: (entity: CadEntity) => void;
}

const inputCls =
  'w-full px-2 py-1 text-xs bg-black border border-[#242d3b] rounded text-neutral-100 focus:border-sky-400 outline-none font-mono tabular-nums';
const labelCls = 'block text-[11px] text-neutral-400 mb-0.5';

export const BodyInspector: React.FC<BodyInspectorProps> = ({
  collapsed,
  onToggleCollapse,
  selectedBody,
  selectedBodyIds,
  selectedBodyIndex,
  totalBodies,
  selectedEntities,
  layers,
  bom,
  onUpdateBody,
  onInsertBody,
  onDuplicateBody,
  onMoveBody,
  onDeleteBody,
  onDeleteEntities,
  onDeleteSelection,
  onUpdateEntities,
  onOpenMaterialsView,
  isNetDrawing,
  measureUnit,
  metersPerPx,
  needsTemplateExplode,
  onExplodeTemplate,
  onExplodeSelected,
  onQuickDimensionEntity,
}) => {
  const [tab, setTab] = useState<'body' | 'properties' | 'materials'>('properties');
  const selectedEntity = selectedEntities[0] ?? null;
  const selectedIds = selectedEntities.map((e) => e.id);
  const activeTab: 'body' | 'properties' | 'materials' = isNetDrawing ? tab : 'properties';

  // Auto-focus Properties tab when selecting CAD drawing entities or on non-net drawings
  useEffect(() => {
    if (!isNetDrawing) {
      setTab('properties');
      return;
    }
    if (selectedEntities.length > 0) {
      setTab('properties');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedEntities.length, selectedEntity?.id, isNetDrawing]);

  if (collapsed) {
    return (
      <div className="w-10 shrink-0 bg-[#07090d] border-l border-[#1d232d] flex flex-col items-center py-2.5 gap-3 select-none print:hidden">
        <button
          onClick={onToggleCollapse}
          title="Abrir panel lateral"
          className="w-8 h-8 rounded flex items-center justify-center text-neutral-400 hover:text-neutral-100 hover:bg-[#141a23] cursor-pointer"
        >
          <PanelRightOpen className="w-4 h-4" />
        </button>
        <div
          className="text-[11px] font-mono text-neutral-500 mt-4 tracking-wider"
          style={{writingMode: 'vertical-rl'}}
        >
          {selectedEntities.length + (isNetDrawing ? selectedBodyIds.length : 0) > 0
            ? `${selectedEntities.length + (isNetDrawing ? selectedBodyIds.length : 0)} SEL.`
            : isNetDrawing
              ? `${bom.totalBodies} CUERPOS`
              : 'PROPIEDADES'}
        </div>
      </div>
    );
  }

  return (
    <aside className="w-[324px] shrink-0 bg-[#07090d] border-l border-[#1d232d] flex flex-col h-full overflow-hidden z-20 print:hidden">
      {/* Header tabs */}
      <div className="h-10 shrink-0 px-2 border-b border-[#1d232d] flex items-center justify-between gap-1">
        <div className="flex items-center gap-0.5 bg-[#0d1117] p-0.5 rounded">
          <button
            onClick={() => setTab('properties')}
            className={`px-2 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'properties' ? 'bg-[#1b2432] text-sky-300' : 'text-neutral-400 hover:text-neutral-200'
            }`}
          >
            Propiedades
          </button>
          {isNetDrawing && (
            <>
              <button
                onClick={() => setTab('body')}
                className={`px-2 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'body' ? 'bg-[#1b2432] text-sky-300' : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                Inspector
              </button>
              <button
                onClick={() => setTab('materials')}
                className={`px-2 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'materials'
                    ? 'bg-[#1b2432] text-sky-300'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                Resumen ({bom.totalBodies})
              </button>
            </>
          )}
        </div>

        <button
          onClick={onToggleCollapse}
          title="Contraer panel"
          className="w-7 h-7 rounded flex items-center justify-center text-neutral-400 hover:text-neutral-100 hover:bg-[#141a23] cursor-pointer shrink-0"
        >
          <PanelRightClose className="w-4 h-4" />
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {needsTemplateExplode && onExplodeTemplate && (
          <div className="p-2.5 rounded bg-amber-500/10 border border-amber-500/35 space-y-2 text-[11px]">
            <p className="text-amber-200 leading-snug">
              Esta plantilla de red antigua tiene trazos agrupados. Conviértela para editar cada línea, color, texto y celda individualmente.
            </p>
            <button
              type="button"
              onClick={onExplodeTemplate}
              className="w-full py-1.5 rounded bg-amber-400 text-neutral-950 font-semibold hover:bg-amber-300 cursor-pointer"
            >
              Convertir plantilla a editable
            </button>
          </div>
        )}
        {activeTab === 'materials' ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-x-3 gap-y-2.5 pb-3 border-b border-[#1d232d]">
              <div>
                <div className="text-[11px] text-neutral-400">Total cuerpos</div>
                <div className="text-xl font-mono font-semibold text-neutral-100 tabular-nums">
                  {bom.totalBodies}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-neutral-400">Prof. máxima</div>
                <div className="text-xl font-mono font-semibold text-neutral-100 tabular-nums">
                  {bom.maxDepthBz} <span className="text-xs text-neutral-400 font-normal">Bz</span>
                </div>
              </div>
              <div>
                <div className="text-[11px] text-neutral-400">Flotadores</div>
                <div className="text-base font-mono font-semibold text-sky-300 tabular-nums">
                  {bom.totalFloats.toLocaleString('es-CL')}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-neutral-400">Plomos (1 kg)</div>
                <div className="text-base font-mono font-semibold text-amber-300 tabular-nums">
                  {bom.totalLeads.toLocaleString('es-CL')} kg
                </div>
              </div>
            </div>

            <div className="space-y-1.5 pb-3 border-b border-[#1d232d]">
              <div className="text-[11px] font-medium text-neutral-300 mb-1.5">
                Cuerpos por período de armado
              </div>
              {(
                [
                  {key: '2025-2023' as const, count: bom.byEra['2025-2023']},
                  {key: '2022-2020' as const, count: bom.byEra['2022-2020']},
                  {key: 'antiguo' as const, count: bom.byEra.antiguo},
                ] as const
              ).map(({key, count}) => (
                <div key={key} className="flex items-center justify-between text-xs py-0.5">
                  <div className="flex items-center gap-2 text-neutral-300">
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{backgroundColor: ERA_PALETTES[key].stroke}}
                    />
                    {ERA_PALETTES[key].shortLabel}
                  </div>
                  <span className="font-mono tabular-nums text-neutral-100">{count}</span>
                </div>
              ))}
            </div>

            <div className="space-y-1.5 pb-3 border-b border-[#1d232d]">
              <div className="text-[11px] font-medium text-neutral-300 mb-1">
                Cables y longitud
              </div>
              <div className="flex justify-between text-xs py-0.5">
                <span className="text-neutral-400">C. principal flotador</span>
                <span className="font-mono tabular-nums text-neutral-100">
                  {bom.totalTopCableBz} Bz
                </span>
              </div>
              <div className="flex justify-between text-xs py-0.5">
                <span className="text-neutral-400">C. principal plomo</span>
                <span className="font-mono tabular-nums text-neutral-100">
                  {bom.totalBottomCableBz} Bz
                </span>
              </div>
              <div className="flex justify-between text-xs py-0.5">
                <span className="text-neutral-400">LTE acumulado</span>
                <span className="font-mono tabular-nums text-neutral-100">{bom.totalLte}</span>
              </div>
              <div className="flex justify-between text-xs py-0.5">
                <span className="text-neutral-400">Paños y tiras totales</span>
                <span className="font-mono tabular-nums text-neutral-100">
                  {bom.totalStripsAndPanels}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-medium text-neutral-300">
                Principales paños de red
              </div>
              {bom.items
                .filter((i) => i.category === 'Paños / Mallas')
                .slice(0, 6)
                .map((item) => (
                  <div
                    key={item.id}
                    className="py-1.5 border-b border-[#161c26] flex items-start justify-between gap-2 text-[11px]"
                  >
                    <div className="min-w-0">
                      <div className="text-neutral-200 font-mono truncate">{item.specification}</div>
                      <div className="text-neutral-500">{item.subType}</div>
                    </div>
                    <span className="font-mono tabular-nums text-sky-300 whitespace-nowrap shrink-0">
                      {item.quantity} {item.unit}
                    </span>
                  </div>
                ))}
            </div>

            <button
              onClick={onOpenMaterialsView}
              className="w-full py-2 text-xs font-medium bg-[#141c28] hover:bg-[#1c2838] text-sky-300 border border-[#243247] rounded transition-colors cursor-pointer"
            >
              Ver cuadro completo de materiales
            </button>
          </div>
        ) : activeTab === 'properties' ? (
          selectedEntities.length === 0 ? (
            isNetDrawing && selectedBodyIds.length > 0 ? (
              <div className="space-y-3.5">
                <div className="flex items-center justify-between pb-2 border-b border-[#1d232d]">
                  <div>
                    <h3 className="text-xs font-semibold text-neutral-100">
                      {selectedBodyIds.length === 1 && selectedBody
                        ? `Cuerpo ${selectedBody.code} · ${selectedBody.name}`
                        : `${selectedBodyIds.length} cuerpos de red seleccionados`}
                    </h3>
                    {selectedBodyIds.length === totalBodies && totalBodies > 0 && (
                      <div className="text-[10px] text-amber-300 mt-0.5">
                        Red completa seleccionada (incluye tablas, leyenda y título)
                      </div>
                    )}
                  </div>
                  <button
                    onClick={() => onDeleteSelection(selectedBodyIds, [])}
                    className="flex items-center gap-1 px-2 py-1 rounded text-xs bg-red-500/15 text-red-300 border border-red-500/40 hover:bg-red-500/25 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Borrar
                  </button>
                </div>

                {selectedBodyIds.length === 1 && selectedBody && (
                  <div className="p-2.5 rounded bg-[#0c1118] border border-[#1d2635] space-y-1.5 text-xs">
                    <div className="text-[10.5px] font-semibold text-sky-300 uppercase tracking-wide">Propiedades del cuerpo</div>
                    <div className="flex justify-between">
                      <span className="text-neutral-400">Color período</span>
                      <span className="font-mono text-neutral-100">{ERA_PALETTES[selectedBody.era].stroke.toUpperCase()}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-neutral-400">Largo cable sup.</span>
                      <span className="font-mono text-neutral-100">{selectedBody.topCableBz} Bz</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-neutral-400">Largo cable inf.</span>
                      <span className="font-mono text-neutral-100">{selectedBody.bottomCableBz} Bz</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-neutral-400">Profundidad</span>
                      <span className="font-mono text-neutral-100">{selectedBody.depthStartBz} → {selectedBody.depthEndBz} Bz</span>
                    </div>
                  </div>
                )}

                <p className="text-[11px] text-neutral-400 leading-relaxed">
                  Presiona <kbd className="px-1 py-0.5 bg-[#141a24] border border-[#2a3444] rounded text-neutral-200 font-mono">Supr</kbd> o pulsa <strong>Borrar</strong> para eliminar {selectedBodyIds.length === 1 ? 'este cuerpo' : `los ${selectedBodyIds.length} cuerpos`}. Si borras todos los cuerpos, también se eliminarán las tablas, la leyenda y el título.
                </p>
              </div>
            ) : (
              <div className="py-10 text-center space-y-2.5">
                <p className="text-xs text-neutral-400 leading-relaxed">
                  Selecciona una o varias líneas, figuras, achurados o textos (clic o recuadro) para ver propiedades o borrar con <kbd className="px-1 py-0.5 bg-[#141a24] border border-[#2a3444] rounded text-neutral-200 font-mono">Supr</kbd>.
                </p>
                <p className="text-[11px] text-neutral-500 leading-relaxed">
                  Presiona <kbd className="px-1 py-0.5 bg-[#141a24] border border-[#2a3444] rounded text-neutral-200 font-mono">Esc</kbd> para quitar la selección o cancelar un comando.
                </p>
              </div>
            )
          ) : (
            (() => {
              const totalLenPx = selectedEntities.reduce((acc, e) => acc + measureEntity(e).lengthPx, 0);
              const firstM = selectedEntity ? measureEntity(selectedEntity) : null;
              const colorMeta = selectedEntity ? findColorMeta(selectedEntity.color) : undefined;
              const lineStyleMeta = LINE_STYLES.find((s) => s.id === (selectedEntity?.lineStyle ?? 'solid'));
              const canHaveFill = selectedEntities.some(
                (e) =>
                  e.type === 'rect' ||
                  e.type === 'circle' ||
                  e.type === 'ellipse' ||
                  e.type === 'polygon' ||
                  (e.type === 'polyline' && e.closed)
              );
              const canExplode = selectedEntities.some(
                (e) =>
                  e.type === 'polyline' ||
                  e.type === 'rect' ||
                  e.type === 'polygon'
              );

              return (
                <div className="space-y-3.5">
                  {selectedBodyIds.length > 0 && (
                    <div className="p-2 rounded bg-red-500/10 border border-red-500/35 flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-neutral-200">
                        {selectedBodyIds.length} cuerpo(s) + {selectedEntities.length} trazo(s)
                      </span>
                      <button
                        onClick={() => onDeleteSelection(selectedBodyIds, selectedIds)}
                        className="px-2 py-0.5 rounded bg-red-500/20 text-red-300 hover:bg-red-500/30 font-medium cursor-pointer shrink-0"
                      >
                        Borrar todo
                      </button>
                    </div>
                  )}

                  <div className="flex items-center justify-between pb-2 border-b border-[#1d232d]">
                    <div>
                      <h3 className="text-xs font-semibold text-neutral-100">
                        {selectedEntities.length === 1 && selectedEntity
                          ? ENTITY_TYPE_LABELS[selectedEntity.type]
                          : `${selectedEntities.length} elementos seleccionados`}
                      </h3>
                      {selectedEntities.length === 1 && selectedEntity && (
                        <div className="text-[10px] font-mono text-neutral-500">ID: {selectedEntity.id.slice(-8)}</div>
                      )}
                    </div>
                    <button
                      onClick={() => onDeleteSelection(selectedBodyIds, selectedIds)}
                      className="flex items-center gap-1 text-xs text-red-400 hover:text-red-300 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Borrar
                    </button>
                  </div>

                  {/* Medidas y largo total */}
                  <div className="p-2.5 rounded bg-[#0c1118] border border-[#1d2635] space-y-1.5 text-xs">
                    <div className="text-[10.5px] font-semibold text-sky-300 uppercase tracking-wide">
                      Geometría ({measureUnit.toUpperCase()})
                    </div>
                    <div className="flex justify-between">
                      <span className="text-neutral-400">Largo / Perímetro</span>
                      <span className="font-mono text-neutral-100 tabular-nums">
                        {formatLength(totalLenPx, measureUnit, metersPerPx)}
                      </span>
                    </div>
                    {selectedEntities.length === 1 && firstM?.areaPx2 !== undefined && (
                      <div className="flex justify-between">
                        <span className="text-neutral-400">Área</span>
                        <span className="font-mono text-emerald-300 tabular-nums">
                          {formatArea(firstM.areaPx2, measureUnit, metersPerPx)}
                        </span>
                      </div>
                    )}
                    {selectedEntities.length === 1 && firstM?.radiusPx !== undefined && (
                      <div className="flex justify-between">
                        <span className="text-neutral-400">Radio</span>
                        <span className="font-mono text-sky-200 tabular-nums">
                          {formatLength(firstM.radiusPx, measureUnit, metersPerPx)}
                        </span>
                      </div>
                    )}
                    {selectedEntities.length === 1 && firstM?.diameterPx !== undefined && (
                      <div className="flex justify-between">
                        <span className="text-neutral-400">Diámetro</span>
                        <span className="font-mono text-sky-200 tabular-nums">
                          {formatLength(firstM.diameterPx, measureUnit, metersPerPx)}
                        </span>
                      </div>
                    )}
                    {selectedEntities.length === 1 && firstM?.angleDeg !== undefined && (
                      <div className="flex justify-between">
                        <span className="text-neutral-400">Ángulo</span>
                        <span className="font-mono text-amber-200 tabular-nums">
                          {firstM.angleDeg.toFixed(1)}°
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Quick actions: cerrar polilínea / descomponer */}
                  {(selectedEntities.some((e) => e.type === 'polyline') || (canExplode && onExplodeSelected)) && (
                    <div className="flex items-center gap-1.5">
                      {selectedEntities.length === 1 && selectedEntity?.type === 'polyline' && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateEntities(selectedIds, {closed: !selectedEntity.closed})
                          }
                          className={`flex-1 py-1 text-[11px] rounded border cursor-pointer ${
                            selectedEntity.closed
                              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                              : 'bg-[#0e141f] border-[#242d3b] text-neutral-300 hover:text-white'
                          }`}
                        >
                          {selectedEntity.closed ? 'Polilínea cerrada' : 'Cerrar polilínea'}
                        </button>
                      )}
                      {canExplode && onExplodeSelected && (
                        <button
                          type="button"
                          onClick={onExplodeSelected}
                          className="flex-1 py-1 text-[11px] rounded border bg-[#0e141f] border-[#242d3b] text-neutral-200 hover:border-sky-400/50 hover:text-sky-200 flex items-center justify-center gap-1 cursor-pointer"
                          title="Descomponer en líneas independientes (DP)"
                        >
                          <Scissors className="w-3 h-3" />
                          Descomponer (DP)
                        </button>
                      )}
                    </div>
                  )}

                  {/* Color y código */}
                  <div className="space-y-1.5">
                    <label className={labelCls}>Color y código (ACI / HEX)</label>
                    <ColorPalettePicker
                      value={selectedEntity?.color ?? '#38bdf8'}
                      onChange={(hex) => onUpdateEntities(selectedIds, {color: hex})}
                      fullWidth
                    />
                    <div className="flex justify-between text-[10px] font-mono text-neutral-400 px-0.5">
                      <span>{colorMeta?.name ?? 'Personalizado'}</span>
                      <span className="text-neutral-200">
                        {colorMeta ? `${colorMeta.code} · ` : ''}
                        {(selectedEntity?.color ?? '').toUpperCase()}
                      </span>
                    </div>
                  </div>

                  {/* Tipo de línea y espesor */}
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className={labelCls}>Tipo de línea</label>
                      <select
                        value={selectedEntity?.lineStyle ?? 'solid'}
                        onChange={(e) =>
                          onUpdateEntities(selectedIds, {lineStyle: e.target.value as LineStyleType})
                        }
                        className={inputCls.replace('font-mono', 'font-sans')}
                      >
                        {LINE_STYLES.map((s) => (
                          <option key={s.id} value={s.id}>{s.label}</option>
                        ))}
                      </select>
                      <div className="mt-1 px-1 py-0.5 rounded bg-black border border-[#1d2635]">
                        <svg className="w-full h-3 block">
                          <line
                            x1={2}
                            y1={6}
                            x2={120}
                            y2={6}
                            stroke={selectedEntity?.color ?? '#38bdf8'}
                            strokeWidth={Math.min(3.5, selectedEntity?.strokeWidth ?? 1.5)}
                            strokeDasharray={lineStyleMeta?.dash || undefined}
                          />
                        </svg>
                      </div>
                    </div>

                    <div>
                      <label className={labelCls}>Espesor (px)</label>
                      <select
                        value={selectedEntity?.strokeWidth ?? 1.5}
                        onChange={(e) =>
                          onUpdateEntities(selectedIds, {strokeWidth: Number(e.target.value) || 1.5})
                        }
                        className={inputCls}
                      >
                        {LINE_WEIGHTS.map((w) => (
                          <option key={w} value={w}>{w.toFixed(1)} px</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Capa y Rotación */}
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className={labelCls}>Capa</label>
                      <select
                        value={selectedEntity?.layer ?? layers[0]?.id ?? 'Anotaciones'}
                        onChange={(e) => onUpdateEntities(selectedIds, {layer: e.target.value})}
                        className={inputCls.replace('font-mono', 'font-sans')}
                      >
                        {layers.map((l) => (
                          <option key={l.id} value={l.id}>{l.name}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={labelCls}>Rotación (°)</label>
                      <input
                        type="number"
                        step={5}
                        value={selectedEntity?.rotation ?? 0}
                        onChange={(e) =>
                          onUpdateEntities(selectedIds, {rotation: Number(e.target.value) || 0})
                        }
                        className={inputCls}
                      />
                    </div>
                  </div>

                  {/* Fill Color for closed shapes */}
                  {canHaveFill && (
                    <div className="pt-2 border-t border-[#1d232d] space-y-2">
                      <div className="flex items-center justify-between">
                        <label className={labelCls}>Relleno interior</label>
                        {selectedEntity?.fillColor && (
                          <button
                            type="button"
                            onClick={() => onUpdateEntities(selectedIds, {fillColor: undefined})}
                            className="text-[10px] text-neutral-400 hover:text-red-300 cursor-pointer"
                          >
                            Quitar relleno
                          </button>
                        )}
                      </div>
                      <ColorPalettePicker
                        value={selectedEntity?.fillColor ?? '#1e293b'}
                        onChange={(hex) =>
                          onUpdateEntities(selectedIds, {
                            fillColor: hex,
                            fillOpacity: selectedEntity?.fillOpacity ?? 0.35,
                          })
                        }
                        fullWidth
                      />
                      {selectedEntity?.fillColor && (
                        <div>
                          <div className="flex justify-between text-[10px] text-neutral-400 mb-0.5">
                            <span>Opacidad de relleno</span>
                            <span className="font-mono text-neutral-200">
                              {Math.round((selectedEntity.fillOpacity ?? 0.35) * 100)}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0.05}
                            max={1}
                            step={0.05}
                            value={selectedEntity.fillOpacity ?? 0.35}
                            onChange={(e) =>
                              onUpdateEntities(selectedIds, {fillOpacity: Number(e.target.value)})
                            }
                            className="w-full accent-sky-400 cursor-pointer"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {/* Hatch Pattern editor (EB) */}
                  {selectedEntities.some((e) => e.type === 'hatch') && (
                    <div className="pt-2 border-t border-[#1d232d] space-y-2.5">
                      <div className="text-[11px] font-semibold text-neutral-200">
                        Editar sombreado / achurado (EB)
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <label className={labelCls}>Textura / Patrón de trama</label>
                          <span className="text-[9.5px] font-mono text-sky-400">
                            {HATCH_PATTERNS.length} opciones
                          </span>
                        </div>
                        <HatchPatternPicker
                          value={selectedEntity?.hatchPattern ?? 'diag45'}
                          color={selectedEntity?.color ?? '#38bdf8'}
                          onChange={(pattern: HatchPatternType) =>
                            onUpdateEntities(selectedIds, {hatchPattern: pattern})
                          }
                          variant="grid"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between text-[10px] text-neutral-400 mb-0.5">
                          <span>Escala de trama</span>
                          <span className="font-mono text-neutral-200">
                            {(selectedEntity?.hatchScale ?? 1).toFixed(1)}×
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.5}
                          max={3}
                          step={0.1}
                          value={selectedEntity?.hatchScale ?? 1}
                          onChange={(e) =>
                            onUpdateEntities(selectedIds, {hatchScale: Number(e.target.value)})
                          }
                          className="w-full accent-sky-400 cursor-pointer"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between text-[10px] text-neutral-400 mb-0.5">
                          <span>Ángulo de trama</span>
                          <span className="font-mono text-neutral-200">
                            {selectedEntity?.hatchAngle ?? 0}°
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={180}
                          step={5}
                          value={selectedEntity?.hatchAngle ?? 0}
                          onChange={(e) =>
                            onUpdateEntities(selectedIds, {hatchAngle: Number(e.target.value)})
                          }
                          className="w-full accent-sky-400 cursor-pointer"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between text-[10px] text-neutral-400 mb-0.5">
                          <span>Opacidad</span>
                          <span className="font-mono text-neutral-200">
                            {Math.round((selectedEntity?.hatchOpacity ?? 0.85) * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.1}
                          max={1}
                          step={0.05}
                          value={selectedEntity?.hatchOpacity ?? 0.85}
                          onChange={(e) =>
                            onUpdateEntities(selectedIds, {hatchOpacity: Number(e.target.value)})
                          }
                          className="w-full accent-sky-400 cursor-pointer"
                        />
                      </div>
                    </div>
                  )}

                  {/* Quick 1-click dimension button for selected line / rect / polyline / circle */}
                  {selectedEntities.length === 1 &&
                    selectedEntity &&
                    onQuickDimensionEntity &&
                    (selectedEntity.type === 'line' ||
                      selectedEntity.type === 'rect' ||
                      selectedEntity.type === 'polyline') && (
                      <button
                        type="button"
                        onClick={() => onQuickDimensionEntity(selectedEntity)}
                        className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-200 text-[11px] font-medium cursor-pointer"
                      >
                        <Ruler className="w-3.5 h-3.5" />
                        Acotar trazo seleccionado
                      </button>
                    )}

                  {/* AutoCAD Dimension Editor (DIMSTYLE per-entity) */}
                  {selectedEntities.length === 1 &&
                    selectedEntity &&
                    selectedEntity.type === 'dimension' && (
                      <div className="pt-2 border-t border-[#1d232d] space-y-2.5">
                        <div className="text-[11px] font-semibold text-sky-300 flex items-center gap-1.5">
                          <Ruler className="w-3.5 h-3.5" />
                          Configuración de Cota (AutoCAD)
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className={labelCls}>Tipo de cota</label>
                            <select
                              value={selectedEntity.dimMode ?? 'aligned'}
                              onChange={(e) => onUpdateEntities(selectedIds, {dimMode: e.target.value as DimMode})}
                              className={inputCls}
                            >
                              <option value="aligned">Alineada</option>
                              <option value="horizontal">Horizontal</option>
                              <option value="vertical">Vertical</option>
                            </select>
                          </div>
                          <div>
                            <label className={labelCls}>Extremo / Flecha</label>
                            <select
                              value={selectedEntity.dimArrowStyle ?? 'arrow'}
                              onChange={(e) => onUpdateEntities(selectedIds, {dimArrowStyle: e.target.value as DimArrowStyle})}
                              className={inputCls}
                            >
                              <option value="arrow">Flecha</option>
                              <option value="tick">Trazo oblicuo</option>
                              <option value="dot">Punto</option>
                              <option value="none">Ninguno</option>
                            </select>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className={labelCls}>Separación (px)</label>
                            <input
                              type="number"
                              step={2}
                              value={Math.round(selectedEntity.dimOffset ?? -26)}
                              onChange={(e) => onUpdateEntities(selectedIds, {dimOffset: Number(e.target.value) || 0})}
                              className={inputCls}
                            />
                          </div>
                          <div>
                            <label className={labelCls}>Posición texto</label>
                            <select
                              value={selectedEntity.dimTextPos ?? 'above'}
                              onChange={(e) => onUpdateEntities(selectedIds, {dimTextPos: e.target.value as DimTextPos})}
                              className={inputCls}
                            >
                              <option value="above">Arriba</option>
                              <option value="center">Centrado</option>
                              <option value="below">Debajo</option>
                            </select>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className={labelCls}>Flecha px</label>
                            <input
                              type="number"
                              min={4}
                              max={20}
                              value={selectedEntity.dimArrowSize ?? 8}
                              onChange={(e) => onUpdateEntities(selectedIds, {dimArrowSize: Math.max(4, Number(e.target.value) || 8)})}
                              className={inputCls}
                            />
                          </div>
                          <div>
                            <label className={labelCls}>Texto px</label>
                            <input
                              type="number"
                              min={6}
                              max={28}
                              value={selectedEntity.dimFontSize ?? 10}
                              onChange={(e) => onUpdateEntities(selectedIds, {dimFontSize: Math.max(6, Number(e.target.value) || 10)})}
                              className={inputCls}
                            />
                          </div>
                          <div>
                            <label className={labelCls}>Decim.</label>
                            <select
                              value={selectedEntity.dimPrecision ?? 2}
                              onChange={(e) => onUpdateEntities(selectedIds, {dimPrecision: Number(e.target.value) as 0 | 1 | 2 | 3 | 4})}
                              className={inputCls}
                            >
                              <option value={0}>0</option>
                              <option value={1}>1</option>
                              <option value={2}>2</option>
                              <option value={3}>3</option>
                              <option value={4}>4</option>
                            </select>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className={labelCls}>Prefijo (ej. L=)</label>
                            <input
                              type="text"
                              value={selectedEntity.dimPrefix ?? ''}
                              onChange={(e) => onUpdateEntities(selectedIds, {dimPrefix: e.target.value})}
                              className={inputCls}
                              placeholder="Ø, L=..."
                            />
                          </div>
                          <div>
                            <label className={labelCls}>Sufijo (ej. máx)</label>
                            <input
                              type="text"
                              value={selectedEntity.dimSuffix ?? ''}
                              onChange={(e) => onUpdateEntities(selectedIds, {dimSuffix: e.target.value})}
                              className={inputCls}
                              placeholder="±0.1..."
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-[10.5px]">
                          <label className="flex items-center gap-1.5 text-neutral-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={selectedEntity.dimAutoText !== false}
                              onChange={(e) => onUpdateEntities(selectedIds, {dimAutoText: e.target.checked})}
                              className="accent-sky-400"
                            />
                            Medición automática
                          </label>
                          <button
                            type="button"
                            onClick={() => onUpdateEntities(selectedIds, {dimOffset: -(selectedEntity.dimOffset ?? -26)})}
                            className="text-sky-300 hover:text-sky-200 cursor-pointer"
                          >
                            Invertir lado
                          </button>
                        </div>
                      </div>
                    )}

                  {/* Rich text editor for text / leader / dimension / table */}
                  {selectedEntities.length === 1 &&
                    selectedEntity &&
                    (selectedEntity.type === 'text' ||
                      selectedEntity.type === 'leader' ||
                      (selectedEntity.type === 'dimension' && selectedEntity.dimAutoText === false)) && (
                      <div className="pt-2 border-t border-[#1d232d] space-y-2.5">
                        <div className="text-[11px] font-semibold text-neutral-200">Texto y tipografía</div>
                        <div>
                          <label className={labelCls}>Contenido</label>
                          <textarea
                            rows={2}
                            value={selectedEntity.text ?? ''}
                            onChange={(e) => onUpdateEntities(selectedIds, {text: e.target.value})}
                            className={inputCls.replace('font-mono', 'font-sans')}
                          />
                        </div>

                        {selectedEntity.type !== 'dimension' && (
                          <>
                            <div className="grid grid-cols-3 gap-2">
                              <div className="col-span-2">
                                <label className={labelCls}>Tipo de fuente</label>
                                <select
                                  value={selectedEntity.fontFamily ?? 'Plus Jakarta Sans'}
                                  onChange={(e) =>
                                    onUpdateEntities(selectedIds, {fontFamily: e.target.value})
                                  }
                                  className={inputCls.replace('font-mono', 'font-sans')}
                                >
                                  {CAD_FONT_FAMILIES.map((f) => (
                                    <option key={f.id} value={f.id}>{f.label}</option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className={labelCls}>Tamaño</label>
                                <input
                                  type="number"
                                  min={7}
                                  max={72}
                                  value={selectedEntity.fontSize ?? 14}
                                  onChange={(e) =>
                                    onUpdateEntities(selectedIds, {
                                      fontSize: Math.max(7, Number(e.target.value) || 14),
                                    })
                                  }
                                  className={inputCls}
                                />
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateEntities(selectedIds, {
                                    fontWeight: selectedEntity.fontWeight === 'normal' ? 'bold' : 'normal',
                                  })
                                }
                                className={`px-2.5 py-1 rounded text-xs font-bold border cursor-pointer ${
                                  (selectedEntity.fontWeight ?? 'bold') === 'bold'
                                    ? 'bg-sky-500/20 text-sky-300 border-sky-400/50'
                                    : 'bg-black text-neutral-400 border-[#242d3b]'
                                }`}
                              >
                                N
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateEntities(selectedIds, {
                                    fontStyle: selectedEntity.fontStyle === 'italic' ? 'normal' : 'italic',
                                  })
                                }
                                className={`px-2.5 py-1 rounded text-xs italic border cursor-pointer ${
                                  selectedEntity.fontStyle === 'italic'
                                    ? 'bg-sky-500/20 text-sky-300 border-sky-400/50'
                                    : 'bg-black text-neutral-400 border-[#242d3b]'
                                }`}
                              >
                                K
                              </button>
                              <select
                                value={selectedEntity.textDecoration ?? 'none'}
                                onChange={(e) =>
                                  onUpdateEntities(selectedIds, {
                                    textDecoration: e.target.value as TextDecorationMode,
                                  })
                                }
                                className="flex-1 h-7 px-1.5 text-[11px] bg-black border border-[#242d3b] rounded text-neutral-100 outline-none"
                              >
                                <option value="none">Sin subrayado</option>
                                <option value="underline">Subrayado abajo</option>
                                <option value="overline">Subrayado arriba</option>
                                <option value="both">Subrayado arriba y abajo</option>
                              </select>
                            </div>

                            {selectedEntity.type === 'text' && (
                              <div className="flex items-center gap-1">
                                {(
                                  [
                                    {id: 'left', icon: AlignLeft, title: 'Alinear a la izquierda'},
                                    {id: 'center', icon: AlignCenter, title: 'Centrar'},
                                    {id: 'right', icon: AlignRight, title: 'Alinear a la derecha'},
                                  ] as const
                                ).map(({id, icon: Icon, title}) => (
                                  <button
                                    key={id}
                                    type="button"
                                    title={title}
                                    onClick={() => onUpdateEntities(selectedIds, {align: id})}
                                    className={`flex-1 h-7 rounded border flex items-center justify-center cursor-pointer ${
                                      (selectedEntity.align ?? 'left') === id
                                        ? 'bg-sky-500/20 text-sky-300 border-sky-400/50'
                                        : 'bg-black text-neutral-400 border-[#242d3b] hover:text-neutral-200'
                                    }`}
                                  >
                                    <Icon className="w-3.5 h-3.5" />
                                  </button>
                                ))}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    )}
                </div>
              );
            })()
          )
        ) : !selectedBody ? (
          <div className="py-10 text-center space-y-3">
            <p className="text-xs text-neutral-400 leading-relaxed">
              Selecciona cualquier cuerpo de la red en el plano para editar sus paños, medidas, flotadores o plomos.
            </p>
            <button
              onClick={() => onInsertBody('right')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#141c28] hover:bg-[#1e2a3b] text-sky-300 border border-[#243247] rounded cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Agregar nuevo cuerpo
            </button>
          </div>
        ) : (
          <div className="space-y-3.5">
            {/* Selected body header + actions */}
            <div className="pb-2.5 border-b border-[#1d232d] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-neutral-100">
                  Cuerpo {selectedBody.code}
                </span>
                <span className="text-[11px] font-mono text-neutral-500 tabular-nums">
                  Posición {selectedBodyIndex + 1} / {totalBodies}
                </span>
              </div>

              <div className="flex items-center gap-1">
                <button
                  onClick={() => onInsertBody('left')}
                  title="Insertar cuerpo a la izquierda"
                  className="flex-1 py-1 text-[11px] bg-[#101620] hover:bg-[#182231] text-neutral-200 border border-[#232d3d] rounded flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Izq
                </button>
                <button
                  onClick={() => onInsertBody('right')}
                  title="Insertar cuerpo a la derecha"
                  className="flex-1 py-1 text-[11px] bg-[#101620] hover:bg-[#182231] text-neutral-200 border border-[#232d3d] rounded flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Der
                </button>
                <button
                  onClick={() => onMoveBody(selectedBody.id, -1)}
                  disabled={selectedBodyIndex === 0}
                  title="Mover izquierda"
                  className="p-1 bg-[#101620] hover:bg-[#182231] text-neutral-300 border border-[#232d3d] rounded disabled:opacity-30 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => onMoveBody(selectedBody.id, 1)}
                  disabled={selectedBodyIndex === totalBodies - 1}
                  title="Mover derecha"
                  className="p-1 bg-[#101620] hover:bg-[#182231] text-neutral-300 border border-[#232d3d] rounded disabled:opacity-30 cursor-pointer"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => onDuplicateBody(selectedBody.id)}
                  title="Duplicar cuerpo"
                  className="p-1 bg-[#101620] hover:bg-[#182231] text-neutral-300 border border-[#232d3d] rounded cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => onDeleteBody(selectedBody.id)}
                  title="Eliminar cuerpo"
                  className="p-1 bg-[#1a1112] hover:bg-[#2a1517] text-red-400 border border-[#3a1f22] rounded cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Identification */}
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className={labelCls}>N° Cuerpo</label>
                <input
                  type="text"
                  value={selectedBody.code}
                  onChange={(e) => onUpdateBody(selectedBody.id, {code: e.target.value})}
                  className={inputCls}
                />
              </div>
              <div className="col-span-2">
                <label className={labelCls}>Nombre sección</label>
                <input
                  type="text"
                  value={selectedBody.name}
                  onChange={(e) => onUpdateBody(selectedBody.id, {name: e.target.value})}
                  className={inputCls.replace('font-mono', 'font-sans')}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className={labelCls}>Período de armado</label>
                <select
                  value={selectedBody.era}
                  onChange={(e) =>
                    onUpdateBody(selectedBody.id, {era: e.target.value as ArmingPeriod})
                  }
                  className={inputCls.replace('font-mono', 'font-sans')}
                >
                  <option value="2025-2023">2025 – 2023 (Verde)</option>
                  <option value="2022-2020">2022 – 2020 (Azul)</option>
                  <option value="antiguo">Antiguo (Amarillo)</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Zona</label>
                <select
                  value={selectedBody.zone}
                  onChange={(e) =>
                    onUpdateBody(selectedBody.id, {zone: e.target.value as NetZone})
                  }
                  className={inputCls.replace('font-mono', 'font-sans')}
                >
                  <option value="copo-proa">Copo / Proa</option>
                  <option value="cuerpo-fino">Cuerpo Fino</option>
                  <option value="cola">Cola</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className={labelCls}>Fecha armado</label>
                <input
                  type="text"
                  value={selectedBody.armingDate}
                  onChange={(e) =>
                    onUpdateBody(selectedBody.id, {armingDate: e.target.value})
                  }
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Fecha reparación</label>
                <input
                  type="text"
                  placeholder="-"
                  value={selectedBody.repairDate}
                  onChange={(e) =>
                    onUpdateBody(selectedBody.id, {repairDate: e.target.value})
                  }
                  className={inputCls}
                />
              </div>
            </div>

            {/* Geometry */}
            <div className="pt-2 border-t border-[#1d232d] space-y-2">
              <div className="text-[11px] font-medium text-neutral-300">Geometría y paños</div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className={labelCls}>Orientación</label>
                  <select
                    value={selectedBody.orientation}
                    onChange={(e) =>
                      onUpdateBody(selectedBody.id, {
                        orientation: e.target.value as PanelOrientation,
                      })
                    }
                    className={inputCls.replace('font-mono', 'font-sans')}
                  >
                    <option value="vertical">Vertical (Tiras)</option>
                    <option value="horizontal">Horizontal (Paños)</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls}>
                    {selectedBody.orientation === 'vertical' ? 'N° Tiras' : 'N° Paños'}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={80}
                    value={selectedBody.stripCount}
                    onChange={(e) =>
                      onUpdateBody(selectedBody.id, {
                        stripCount: Math.max(1, Number(e.target.value) || 1),
                      })
                    }
                    className={inputCls}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className={labelCls}>Prof. izq (Bz)</label>
                  <input
                    type="number"
                    min={10}
                    max={220}
                    value={selectedBody.depthStartBz}
                    onChange={(e) =>
                      onUpdateBody(selectedBody.id, {
                        depthStartBz: Math.max(10, Number(e.target.value) || 10),
                      })
                    }
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Prof. der (Bz)</label>
                  <input
                    type="number"
                    min={10}
                    max={220}
                    value={selectedBody.depthEndBz}
                    onChange={(e) =>
                      onUpdateBody(selectedBody.id, {
                        depthEndBz: Math.max(10, Number(e.target.value) || 10),
                      })
                    }
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Ancho</label>
                  <input
                    type="number"
                    min={14}
                    max={60}
                    value={selectedBody.widthUnits}
                    onChange={(e) =>
                      onUpdateBody(selectedBody.id, {
                        widthUnits: Math.max(14, Number(e.target.value) || 14),
                      })
                    }
                    className={inputCls}
                  />
                </div>
              </div>
            </div>

            {/* Netting Materials */}
            <div className="pt-2 border-t border-[#1d232d] space-y-2">
              <div className="text-[11px] font-medium text-neutral-300">Materiales de red</div>
              <div>
                <label className={labelCls}>Reineta superior</label>
                <input
                  type="text"
                  value={selectedBody.reinetaTop}
                  onChange={(e) =>
                    onUpdateBody(selectedBody.id, {reinetaTop: e.target.value})
                  }
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Refuerzo superior</label>
                <input
                  type="text"
                  placeholder="Ninguno"
                  value={selectedBody.refuerzoTop}
                  onChange={(e) =>
                    onUpdateBody(selectedBody.id, {refuerzoTop: e.target.value})
                  }
                  className={inputCls}
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className={labelCls}>Paño principal</label>
                  <input
                    type="text"
                    value={selectedBody.mainMeshLabel}
                    onChange={(e) =>
                      onUpdateBody(selectedBody.id, {mainMeshLabel: e.target.value})
                    }
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Sigla</label>
                  <input
                    type="text"
                    value={selectedBody.mainMeshShort}
                    onChange={(e) =>
                      onUpdateBody(selectedBody.id, {mainMeshShort: e.target.value})
                    }
                    className={inputCls}
                  />
                </div>
              </div>
              <div>
                <label className={labelCls}>Refuerzo inferior</label>
                <input
                  type="text"
                  placeholder="Ninguno"
                  value={selectedBody.refuerzoBottom}
                  onChange={(e) =>
                    onUpdateBody(selectedBody.id, {refuerzoBottom: e.target.value})
                  }
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Reineta inferior</label>
                <input
                  type="text"
                  value={selectedBody.reinetaBottom}
                  onChange={(e) =>
                    onUpdateBody(selectedBody.id, {reinetaBottom: e.target.value})
                  }
                  className={inputCls}
                />
              </div>
            </div>

            {/* Flotadores */}
            <div className="pt-2 border-t border-[#1d232d] space-y-2">
              <div className="text-[11px] font-medium text-sky-300">Línea de flotadores</div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className={labelCls}>N° Flotadores</label>
                  <input
                    type="number"
                    min={0}
                    value={selectedBody.floatCount}
                    onChange={(e) =>
                      onUpdateBody(selectedBody.id, {
                        floatCount: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Tipo flotador</label>
                  <input
                    type="text"
                    value={selectedBody.floatType}
                    onChange={(e) =>
                      onUpdateBody(selectedBody.id, {floatType: e.target.value})
                    }
                    className={inputCls}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className={labelCls}>Cabo encorchado</label>
                  <input
                    type="text"
                    value={selectedBody.corkLine}
                    onChange={(e) =>
                      onUpdateBody(selectedBody.id, {corkLine: e.target.value})
                    }
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Cabo principal</label>
                  <input
                    type="text"
                    value={selectedBody.topMainCable}
                    onChange={(e) =>
                      onUpdateBody(selectedBody.id, {topMainCable: e.target.value})
                    }
                    className={inputCls}
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className={labelCls}>Medida (Bz)</label>
                  <input
                    type="number"
                    step={0.1}
                    value={selectedBody.topCableBz}
                    onChange={(e) =>
                      onUpdateBody(selectedBody.id, {
                        topCableBz: Number(e.target.value) || 0,
                      })
                    }
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>LTE</label>
                  <input
                    type="number"
                    step={0.1}
                    value={selectedBody.lte}
                    onChange={(e) =>
                      onUpdateBody(selectedBody.id, {lte: Number(e.target.value) || 0})
                    }
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Embande</label>
                  <input
                    type="text"
                    value={selectedBody.embandePct}
                    onChange={(e) =>
                      onUpdateBody(selectedBody.id, {embandePct: e.target.value})
                    }
                    className={inputCls}
                  />
                </div>
              </div>
            </div>

            {/* Plomos */}
            <div className="pt-2 border-t border-[#1d232d] space-y-2">
              <div className="text-[11px] font-medium text-amber-300">Línea de plomos</div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className={labelCls}>N° Plomos (1 k)</label>
                  <input
                    type="number"
                    min={0}
                    value={selectedBody.leadCount}
                    onChange={(e) =>
                      onUpdateBody(selectedBody.id, {
                        leadCount: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Cabo portaplomos</label>
                  <input
                    type="text"
                    value={selectedBody.leadLine}
                    onChange={(e) =>
                      onUpdateBody(selectedBody.id, {leadLine: e.target.value})
                    }
                    className={inputCls}
                  />
                </div>
              </div>
              <div>
                <label className={labelCls}>Cabo principal inferior</label>
                <input
                  type="text"
                  value={selectedBody.bottomMainCable}
                  onChange={(e) =>
                    onUpdateBody(selectedBody.id, {bottomMainCable: e.target.value})
                  }
                  className={inputCls}
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className={labelCls}>Medida (Bz)</label>
                  <input
                    type="number"
                    step={0.1}
                    value={selectedBody.bottomCableBz}
                    onChange={(e) =>
                      onUpdateBody(selectedBody.id, {
                        bottomCableBz: Number(e.target.value) || 0,
                      })
                    }
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Kg / bz</label>
                  <input
                    type="number"
                    step={0.5}
                    value={selectedBody.kgPerFathom}
                    onChange={(e) =>
                      onUpdateBody(selectedBody.id, {
                        kgPerFathom: Number(e.target.value) || 0,
                      })
                    }
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>D.V</label>
                  <input
                    type="text"
                    value={selectedBody.dvPct}
                    onChange={(e) =>
                      onUpdateBody(selectedBody.id, {dvPct: e.target.value})
                    }
                    className={inputCls}
                  />
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-[#1d232d]">
              <label className={labelCls}>Observaciones técnicas</label>
              <textarea
                rows={2}
                value={selectedBody.notes ?? ''}
                onChange={(e) => onUpdateBody(selectedBody.id, {notes: e.target.value})}
                placeholder="Notas de reparación, origen o costura..."
                className={inputCls.replace('font-mono', 'font-sans')}
              />
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
