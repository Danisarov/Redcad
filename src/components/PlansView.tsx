import React, {useRef, useState} from 'react';
import {
  Copy,
  Download,
  FileJson,
  FileUp,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import {createBlankPlan, createEmptyDrawing, createVichuquenTemplate} from '../data/defaultPlans';
import {isNetPlan, type NetPlan} from '../types/net';
import {calculateBillOfMaterials} from '../utils/materials';

interface PlansViewProps {
  plans: NetPlan[];
  activePlanId: string;
  onSelectPlan: (id: string) => void;
  onUpdatePlanMeta: (patch: Partial<NetPlan>) => void;
  onCreatePlan: (plan: NetPlan) => void;
  onDuplicatePlan: (id: string) => void;
  onDeletePlan: (id: string) => void;
  onExportJson: (plan: NetPlan) => void;
  onImportJson: (file: File) => Promise<boolean>;
  onImportPdf: (file: File) => Promise<void>;
  onImportDwg: (file: File) => Promise<void>;
  onResetDefault: () => void;
}

export const PlansView: React.FC<PlansViewProps> = ({
  plans,
  activePlanId,
  onSelectPlan,
  onUpdatePlanMeta,
  onCreatePlan,
  onDuplicatePlan,
  onDeletePlan,
  onExportJson,
  onImportJson,
  onImportPdf,
  onImportDwg,
  onResetDefault,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const pdfRef = useRef<HTMLInputElement>(null);
  const dwgRef = useRef<HTMLInputElement>(null);
  const [newName, setNewName] = useState('');
  const [newVessel, setNewVessel] = useState('');
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const [showNewForm, setShowNewForm] = useState(false);

  const activePlan = plans.find((p) => p.id === activePlanId) ?? plans[0];

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newName.trim() || 'Nueva Red Jurelera';
    const vessel = newVessel.trim() || 'PAM NUEVO';
    onCreatePlan(createBlankPlan(title, vessel));
    setNewName('');
    setNewVessel('');
    setShowNewForm(false);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ok = await onImportJson(file);
    setImportMsg(
      ok
        ? 'Plano importado correctamente al almacenamiento local.'
        : 'El archivo seleccionado no es un plano .redcad.json válido.'
    );
    e.target.value = '';
    setTimeout(() => setImportMsg(null), 4000);
  };

  return (
    <div className="flex-1 bg-black overflow-y-auto">
      <div className="max-w-5xl mx-auto px-6 py-8 space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1d232d] pb-5">
          <div>
            <p className="text-xs text-neutral-400">
              Almacenamiento local sin conexión · Guardado automático en este equipo
            </p>
            <h1 className="text-2xl font-semibold text-neutral-100 mt-1">
              Mis planos y dibujos
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileChange}
              className="hidden"
            />
            <input
              ref={pdfRef}
              type="file"
              accept="application/pdf,.pdf"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (file) await onImportPdf(file);
                e.target.value = '';
              }}
              className="hidden"
            />
            <input
              ref={dwgRef}
              type="file"
              accept=".dwg,.dxf,application/acad,application/x-acad,image/vnd.dwg"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (file) await onImportDwg(file);
                e.target.value = '';
              }}
              className="hidden"
            />
            <button
              onClick={() => dwgRef.current?.click()}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-neutral-950 bg-emerald-400 hover:bg-emerald-300 rounded cursor-pointer"
            >
              <FileUp className="w-3.5 h-3.5" />
              Importar DWG / DXF
            </button>
            <button
              onClick={() => pdfRef.current?.click()}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-neutral-950 bg-sky-400 hover:bg-sky-300 rounded cursor-pointer"
            >
              <FileUp className="w-3.5 h-3.5" />
              Importar PDF (editable)
            </button>
            <button
              onClick={() => onCreatePlan(createEmptyDrawing(`Dibujo ${plans.length + 1}`))}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-100 bg-[#0d121a] hover:bg-[#17202e] border border-[#242f40] rounded cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Dibujo limpio
            </button>
            <button
              onClick={() => fileRef.current?.click()}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-200 bg-[#0d121a] hover:bg-[#17202e] border border-[#242f40] rounded cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Abrir respaldo
            </button>
            <button
              onClick={() => onCreatePlan(createVichuquenTemplate())}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-200 bg-[#1a1508] hover:bg-[#261e0c] border border-amber-500/35 rounded cursor-pointer"
            >
              Ejemplo Red Alimar
            </button>
            <button
              onClick={() => setShowNewForm((s) => !s)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-300 bg-[#0d121a] hover:bg-[#17202e] border border-[#242f40] rounded cursor-pointer"
            >
              Plantilla red base
            </button>
          </div>
        </div>

        {importMsg && (
          <div className="text-xs px-3 py-2 rounded bg-[#0e1929] border border-sky-500/40 text-sky-200">
            {importMsg}
          </div>
        )}

        {showNewForm && (
          <form
            onSubmit={handleCreate}
            className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-md bg-[#0b0f16] border border-[#232e3f]"
          >
            <div>
              <label className="block text-[11px] text-neutral-400 mb-1">
                Nombre del plano
              </label>
              <input
                type="text"
                autoFocus
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ej: Red Jurelera Norte"
                className="w-full px-2.5 py-1.5 text-xs bg-black border border-[#2a3444] rounded text-neutral-100 focus:border-sky-400 outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] text-neutral-400 mb-1">
                Embarcación (PAM)
              </label>
              <input
                type="text"
                value={newVessel}
                onChange={(e) => setNewVessel(e.target.value)}
                placeholder="Ej: PAM VICHUQUEN II"
                className="w-full px-2.5 py-1.5 text-xs bg-black border border-[#2a3444] rounded text-neutral-100 focus:border-sky-400 outline-none"
              />
            </div>
            <div className="flex items-end gap-2">
              <button
                type="submit"
                className="px-4 py-1.5 text-xs font-semibold bg-sky-400 text-neutral-950 rounded hover:bg-sky-300 cursor-pointer"
              >
                Crear plano
              </button>
              <button
                type="button"
                onClick={() => setShowNewForm(false)}
                className="px-3 py-1.5 text-xs text-neutral-400 hover:text-neutral-100 cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </form>
        )}

        {/* Active Plan Metadata Editor */}
        {activePlan && (
          <div className="space-y-3 pb-6 border-b border-[#1d232d]">
            <h2 className="text-sm font-medium text-neutral-200">
              Datos generales del plano activo
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] text-neutral-400 mb-1">Título</label>
                <input
                  type="text"
                  value={activePlan.name}
                  onChange={(e) => onUpdatePlanMeta({name: e.target.value})}
                  className="w-full px-2.5 py-1.5 text-xs bg-[#0b0f16] border border-[#242d3b] rounded text-neutral-100 focus:border-sky-400 outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] text-neutral-400 mb-1">
                  Embarcación
                </label>
                <input
                  type="text"
                  value={activePlan.vessel}
                  onChange={(e) => onUpdatePlanMeta({vessel: e.target.value})}
                  className="w-full px-2.5 py-1.5 text-xs bg-[#0b0f16] border border-[#242d3b] rounded text-neutral-100 focus:border-sky-400 outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] text-neutral-400 mb-1">
                  Temporada / Año
                </label>
                <input
                  type="text"
                  value={activePlan.season}
                  onChange={(e) => onUpdatePlanMeta({season: e.target.value})}
                  className="w-full px-2.5 py-1.5 text-xs bg-[#0b0f16] border border-[#242d3b] rounded text-neutral-100 focus:border-sky-400 outline-none font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-neutral-400 mb-1">
                  Peso al embarcar (kg)
                </label>
                <input
                  type="number"
                  value={activePlan.shipmentWeightKg}
                  onChange={(e) =>
                    onUpdatePlanMeta({shipmentWeightKg: Number(e.target.value) || 0})
                  }
                  className="w-full px-2.5 py-1.5 text-xs bg-[#0b0f16] border border-[#242d3b] rounded text-neutral-100 focus:border-sky-400 outline-none font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-neutral-400 mb-1">
                  Fecha embarque
                </label>
                <input
                  type="text"
                  value={activePlan.shipmentDate}
                  onChange={(e) => onUpdatePlanMeta({shipmentDate: e.target.value})}
                  className="w-full px-2.5 py-1.5 text-xs bg-[#0b0f16] border border-[#242d3b] rounded text-neutral-100 focus:border-sky-400 outline-none font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-neutral-400 mb-1">
                  Código plano
                </label>
                <input
                  type="text"
                  value={activePlan.planCode}
                  onChange={(e) => onUpdatePlanMeta({planCode: e.target.value})}
                  className="w-full px-2.5 py-1.5 text-xs bg-[#0b0f16] border border-[#242d3b] rounded text-neutral-100 focus:border-sky-400 outline-none font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-neutral-400 mb-1">
                  Nota de embarque / repuesto
                </label>
                <input
                  type="text"
                  value={activePlan.spareBodyNote ?? ''}
                  onChange={(e) => onUpdatePlanMeta({spareBodyNote: e.target.value})}
                  className="w-full px-2.5 py-1.5 text-xs bg-[#0b0f16] border border-[#242d3b] rounded text-neutral-100 focus:border-sky-400 outline-none"
                />
              </div>
            </div>
          </div>
        )}

        {/* Plan Library List */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium text-neutral-200">
              Planos guardados localmente ({plans.length})
            </h2>
            <button
              onClick={() => onCreatePlan(createVichuquenTemplate())}
              className="flex items-center gap-1 text-xs text-neutral-500 hover:text-amber-300 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Cargar plantilla de muestra PAM Vichuquén II
            </button>
          </div>

          <div className="divide-y divide-[#1a222d] border-t border-b border-[#1a222d]">
            {plans.map((p) => {
              const isCurrent = p.id === activePlanId;
              const stats = calculateBillOfMaterials(p);
              return (
                <div
                  key={p.id}
                  className="py-3.5 px-2 flex flex-wrap items-center justify-between gap-4 hover:bg-[#0b0f16] transition-colors"
                >
                  <button
                    onClick={() => onSelectPlan(p.id)}
                    className="text-left min-w-0 flex-1 cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <FileJson className="w-4 h-4 text-sky-400 shrink-0" />
                      <span
                        className={`text-sm font-medium truncate ${
                          isCurrent ? 'text-sky-300' : 'text-neutral-100'
                        }`}
                      >
                        {p.name}
                      </span>
                      {isCurrent && (
                        <span className="text-[11px] text-sky-400">· Abierto</span>
                      )}
                    </div>
                    <div className="text-xs text-neutral-500 mt-1 pl-6 tabular-nums">
                      {isNetPlan(p) ? (
                        <>
                          {p.vessel} · {p.season} · {stats.totalBodies} cuerpos ·{' '}
                          {stats.totalFloats.toLocaleString('es-CL')} flot. ·{' '}
                          {stats.totalLeads.toLocaleString('es-CL')} kg plomos
                        </>
                      ) : (
                        <>
                          {p.sourcePdfName ? `PDF: ${p.sourcePdfName}` : 'Dibujo CAD 2D'} ·{' '}
                          {p.entities.length} objetos editables
                        </>
                      )}
                      {p.lastEditedByEmail && (
                        <span> · Última edición: {p.lastEditedByName || p.lastEditedByEmail}</span>
                      )}
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => onExportJson(p)}
                      title="Descargar respaldo JSON"
                      className="p-1.5 rounded text-neutral-400 hover:text-neutral-100 hover:bg-[#17202e] cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => onDuplicatePlan(p.id)}
                      title="Duplicar plano"
                      className="p-1.5 rounded text-neutral-400 hover:text-neutral-100 hover:bg-[#17202e] cursor-pointer"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => onDeletePlan(p.id)}
                      disabled={plans.length <= 1}
                      title="Eliminar plano"
                      className="p-1.5 rounded text-neutral-400 hover:text-red-400 hover:bg-[#1f1315] disabled:opacity-30 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
