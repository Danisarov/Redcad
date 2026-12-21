import React, {useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  ERA_PALETTES,
  type ArmingPeriod,
  type CadEntity,
  type NetBody,
  type NetZone,
  type PanelOrientation,
} from '../types/net';
import type {BillOfMaterials} from '../utils/materials';

interface BodyInspectorProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  selectedBody: NetBody | null;
  selectedBodyIndex: number;
  totalBodies: number;
  selectedEntity: CadEntity | null;
  bom: BillOfMaterials;
  onUpdateBody: (id: string, patch: Partial<NetBody>) => void;
  onInsertBody: (side: 'left' | 'right') => void;
  onDuplicateBody: (id: string) => void;
  onMoveBody: (id: string, dir: -1 | 1) => void;
  onDeleteBody: (id: string) => void;
  onDeleteEntity: (id: string) => void;
  onUpdateEntity: (id: string, patch: Partial<CadEntity>) => void;
  onOpenMaterialsView: () => void;
}

const inputCls =
  'w-full px-2 py-1 text-xs bg-black border border-[#242d3b] rounded text-neutral-100 focus:border-sky-400 outline-none font-mono tabular-nums';
const labelCls = 'block text-[11px] text-neutral-400 mb-0.5';

export const BodyInspector: React.FC<BodyInspectorProps> = ({
  collapsed,
  onToggleCollapse,
  selectedBody,
  selectedBodyIndex,
  totalBodies,
  selectedEntity,
  bom,
  onUpdateBody,
  onInsertBody,
  onDuplicateBody,
  onMoveBody,
  onDeleteBody,
  onDeleteEntity,
  onUpdateEntity,
  onOpenMaterialsView,
}) => {
  const [tab, setTab] = useState<'body' | 'materials'>('body');

  if (collapsed) {
    return (
      <div className="w-10 shrink-0 bg-[#07090d] border-l border-[#1d232d] flex flex-col items-center py-2.5 gap-3 select-none">
        <button
          onClick={onToggleCollapse}
          title="Abrir inspector"
          className="w-8 h-8 rounded flex items-center justify-center text-neutral-400 hover:text-neutral-100 hover:bg-[#141a23] cursor-pointer"
        >
          <PanelRightOpen className="w-4 h-4" />
        </button>
        <div
          className="text-[11px] font-mono text-neutral-500 mt-4 tracking-wider"
          style={{writingMode: 'vertical-rl'}}
        >
          {bom.totalBodies} CUERPOS
        </div>
      </div>
    );
  }

  return (
    <aside className="w-[320px] shrink-0 bg-[#07090d] border-l border-[#1d232d] flex flex-col h-full overflow-hidden z-20">
      {/* Header tabs */}
      <div className="h-10 shrink-0 px-2 border-b border-[#1d232d] flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 bg-[#0d1117] p-0.5 rounded">
          <button
            onClick={() => setTab('body')}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
              tab === 'body' ? 'bg-[#1b2432] text-sky-300' : 'text-neutral-400 hover:text-neutral-200'
            }`}
          >
            Inspector
          </button>
          <button
            onClick={() => setTab('materials')}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
              tab === 'materials'
                ? 'bg-[#1b2432] text-sky-300'
                : 'text-neutral-400 hover:text-neutral-200'
            }`}
          >
            Resumen ({bom.totalBodies})
          </button>
        </div>

        <button
          onClick={onToggleCollapse}
          title="Contraer panel"
          className="w-7 h-7 rounded flex items-center justify-center text-neutral-400 hover:text-neutral-100 hover:bg-[#141a23] cursor-pointer"
        >
          <PanelRightClose className="w-4 h-4" />
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {tab === 'materials' ? (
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
        ) : selectedEntity ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-[#1d232d]">
              <h3 className="text-xs font-semibold text-neutral-100">
                Trazo CAD ({selectedEntity.type})
              </h3>
              <button
                onClick={() => onDeleteEntity(selectedEntity.id)}
                className="flex items-center gap-1 text-xs text-red-400 hover:text-red-300 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Eliminar
              </button>
            </div>
            {selectedEntity.type === 'text' && (
              <div>
                <label className={labelCls}>Texto</label>
                <input
                  type="text"
                  value={selectedEntity.text ?? ''}
                  onChange={(e) =>
                    onUpdateEntity(selectedEntity.id, {text: e.target.value})
                  }
                  className={inputCls}
                />
              </div>
            )}
            <div>
              <label className={labelCls}>Grosor de línea</label>
              <input
                type="number"
                min={0.5}
                max={6}
                step={0.5}
                value={selectedEntity.strokeWidth}
                onChange={(e) =>
                  onUpdateEntity(selectedEntity.id, {
                    strokeWidth: Number(e.target.value) || 1.5,
                  })
                }
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Color</label>
              <input
                type="color"
                value={selectedEntity.color}
                onChange={(e) =>
                  onUpdateEntity(selectedEntity.id, {color: e.target.value})
                }
                className="w-full h-7 bg-black border border-[#242d3b] rounded cursor-pointer"
              />
            </div>
          </div>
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
                  disabled={totalBodies <= 1}
                  title="Eliminar cuerpo"
                  className="p-1 bg-[#1a1112] hover:bg-[#2a1517] text-red-400 border border-[#3a1f22] rounded disabled:opacity-30 cursor-pointer"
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
