import React, {useMemo, useState} from 'react';
import {Download, FileDown, Search} from 'lucide-react';
import {ERA_PALETTES, FATHOM_TO_METERS, type NetPlan} from '../types/net';
import {exportBOMToCSV, type BillOfMaterials, type MaterialItem} from '../utils/materials';

interface MaterialsViewProps {
  plan: NetPlan;
  bom: BillOfMaterials;
  onExportPdf: () => Promise<void>;
  onJumpToBody: (bodyId: string) => void;
}

type CategoryFilter = 'Todos' | MaterialItem['category'];

export const MaterialsView: React.FC<MaterialsViewProps> = ({
  plan,
  bom,
  onExportPdf,
  onJumpToBody,
}) => {
  const [filter, setFilter] = useState<CategoryFilter>('Todos');
  const [search, setSearch] = useState('');
  const [showSchedule, setShowSchedule] = useState(false);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bom.items.filter((item) => {
      if (filter !== 'Todos' && item.category !== filter) return false;
      if (!q) return true;
      return (
        item.specification.toLowerCase().includes(q) ||
        item.subType.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [bom.items, filter, search]);

  return (
    <div className="flex-1 bg-black overflow-y-auto">
      <div className="max-w-6xl mx-auto px-6 py-8 space-y-8">
        {/* Heading */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1d232d] pb-5">
          <div>
            <p className="text-xs text-neutral-400">
              {plan.department} · {plan.vessel} · {plan.season}
            </p>
            <h1 className="text-2xl font-semibold text-neutral-100 mt-1">
              Conteo de cuerpos y materiales
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => exportBOMToCSV(plan, bom)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-200 bg-[#0d121a] hover:bg-[#17202e] border border-[#242f40] rounded cursor-pointer transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar CSV
            </button>
            <button
              onClick={onExportPdf}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-neutral-950 bg-sky-400 hover:bg-sky-300 rounded cursor-pointer transition-colors"
            >
              <FileDown className="w-3.5 h-3.5" />
              Exportar PDF
            </button>
          </div>
        </div>

        {/* Summary KPI Strip (unboxed clean grid separated by hairline borders) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-y-5 border-b border-[#1d232d] pb-6">
          <div>
            <div className="text-xs text-neutral-400">Total cuerpos</div>
            <div className="text-2xl font-mono font-semibold text-neutral-100 tabular-nums mt-0.5">
              {bom.totalBodies}
            </div>
            <div className="text-[11px] text-neutral-500 mt-0.5">
              Ref. embarque: {plan.shipmentBodyCountNote}
            </div>
          </div>
          <div>
            <div className="text-xs text-neutral-400">Flotadores</div>
            <div className="text-2xl font-mono font-semibold text-sky-300 tabular-nums mt-0.5">
              {bom.totalFloats.toLocaleString('es-CL')}
            </div>
            <div className="text-[11px] text-neutral-500 mt-0.5">unidades totales</div>
          </div>
          <div>
            <div className="text-xs text-neutral-400">Plomos (1 kg)</div>
            <div className="text-2xl font-mono font-semibold text-amber-300 tabular-nums mt-0.5">
              {bom.totalLeads.toLocaleString('es-CL')}
            </div>
            <div className="text-[11px] text-neutral-500 mt-0.5">
              {bom.totalLeadWeightKg.toLocaleString('es-CL')} kg lastre
            </div>
          </div>
          <div>
            <div className="text-xs text-neutral-400">C. principal sup.</div>
            <div className="text-2xl font-mono font-semibold text-neutral-100 tabular-nums mt-0.5">
              {bom.totalTopCableBz}
            </div>
            <div className="text-[11px] text-neutral-500 mt-0.5 tabular-nums">
              Bz · {(bom.totalTopCableBz * FATHOM_TO_METERS).toFixed(0)} m
            </div>
          </div>
          <div>
            <div className="text-xs text-neutral-400">C. principal inf.</div>
            <div className="text-2xl font-mono font-semibold text-neutral-100 tabular-nums mt-0.5">
              {bom.totalBottomCableBz}
            </div>
            <div className="text-[11px] text-neutral-500 mt-0.5 tabular-nums">
              Bz · {(bom.totalBottomCableBz * FATHOM_TO_METERS).toFixed(0)} m
            </div>
          </div>
          <div>
            <div className="text-xs text-neutral-400">Peso al embarcar</div>
            <div className="text-2xl font-mono font-semibold text-neutral-100 tabular-nums mt-0.5">
              {(plan.shipmentWeightKg / 1000).toFixed(2)}
            </div>
            <div className="text-[11px] text-neutral-500 mt-0.5 tabular-nums">
              ton · {plan.shipmentWeightKg.toLocaleString('es-CL')} kg
            </div>
          </div>
        </div>

        {/* Breakdown by Arming Period & Zone */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pb-4 border-b border-[#1d232d]">
          <div>
            <h2 className="text-sm font-medium text-neutral-200 mb-3">
              Distribución por período de armado
            </h2>
            <div className="space-y-2.5">
              {(
                [
                  {key: '2025-2023' as const, count: bom.byEra['2025-2023']},
                  {key: '2022-2020' as const, count: bom.byEra['2022-2020']},
                  {key: 'antiguo' as const, count: bom.byEra.antiguo},
                ] as const
              ).map(({key, count}) => {
                const pct = bom.totalBodies > 0 ? Math.round((count / bom.totalBodies) * 100) : 0;
                return (
                  <div key={key} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-neutral-300">{ERA_PALETTES[key].label}</span>
                      <span className="font-mono tabular-nums text-neutral-100">
                        {count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-[#11161f] rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: ERA_PALETTES[key].stroke,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <h2 className="text-sm font-medium text-neutral-200 mb-3">
              Distribución por sector de red
            </h2>
            <div className="grid grid-cols-3 gap-4 pt-1">
              <div>
                <div className="text-xs text-neutral-400">Copo / Proa</div>
                <div className="text-xl font-mono font-semibold text-neutral-100 tabular-nums mt-0.5">
                  {bom.byZone['copo-proa']}
                </div>
              </div>
              <div>
                <div className="text-xs text-neutral-400">Cuerpo Fino</div>
                <div className="text-xl font-mono font-semibold text-neutral-100 tabular-nums mt-0.5">
                  {bom.byZone['cuerpo-fino']}
                </div>
              </div>
              <div>
                <div className="text-xs text-neutral-400">Cola / Colero</div>
                <div className="text-xl font-mono font-semibold text-neutral-100 tabular-nums mt-0.5">
                  {bom.byZone.cola}
                </div>
              </div>
            </div>
            <div className="text-xs text-neutral-500 mt-4 tabular-nums">
              {bom.totalReinetaBands} bandas de reineta · {bom.totalRefuerzoBands} bandas de refuerzo · LTE acumulado {bom.totalLte} · 1 braza = 1,83 m
            </div>
          </div>
        </div>

        {/* Toggle between Materials Summary & Per-Body Schedule */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 bg-[#0b0f16] border border-[#1d232d] p-0.5 rounded-md">
            <button
              onClick={() => setShowSchedule(false)}
              className={`px-3 py-1 text-xs font-medium rounded cursor-pointer ${
                !showSchedule ? 'bg-[#1b2432] text-sky-300' : 'text-neutral-400 hover:text-neutral-100'
              }`}
            >
              Resumen de materiales ({bom.items.length})
            </button>
            <button
              onClick={() => setShowSchedule(true)}
              className={`px-3 py-1 text-xs font-medium rounded cursor-pointer ${
                showSchedule ? 'bg-[#1b2432] text-sky-300' : 'text-neutral-400 hover:text-neutral-100'
              }`}
            >
              Detalle por cuerpo ({plan.bodies.length})
            </button>
          </div>

          {!showSchedule && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 bg-[#0b0f16] border border-[#1d232d] p-0.5 rounded-md">
                {(
                  ['Todos', 'Paños / Mallas', 'Flotadores', 'Plomos', 'Cables'] as CategoryFilter[]
                ).map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setFilter(cat)}
                    className={`px-2.5 py-1 text-xs rounded whitespace-nowrap cursor-pointer ${
                      filter === cat
                        ? 'bg-[#1b2432] text-neutral-100'
                        : 'text-neutral-400 hover:text-neutral-200'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar material..."
                  className="pl-8 pr-3 py-1 text-xs bg-[#0b0f16] border border-[#1d232d] rounded-md text-neutral-100 focus:border-sky-400 outline-none w-48"
                />
              </div>
            </div>
          )}
        </div>

        {/* High-density Engineering Table */}
        {!showSchedule ? (
          <div className="overflow-x-auto border border-[#1d232d] rounded-md">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#0b0f16] border-b border-[#1d232d] text-neutral-400">
                  <th className="py-2.5 px-3 font-medium">Categoría</th>
                  <th className="py-2.5 px-3 font-medium">Subtipo</th>
                  <th className="py-2.5 px-3 font-medium">Especificación</th>
                  <th className="py-2.5 px-3 font-medium text-right">Cantidad</th>
                  <th className="py-2.5 px-3 font-medium">Unidad</th>
                  <th className="py-2.5 px-3 font-medium text-right">Equivalencia</th>
                  <th className="py-2.5 px-3 font-medium text-right">Cuerpos</th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.map((item) => (
                  <tr
                    key={item.id}
                    className="border-b border-[#151b24] hover:bg-[#0e141d] transition-colors"
                  >
                    <td className="py-2.5 px-3 text-neutral-300">{item.category}</td>
                    <td className="py-2.5 px-3 text-neutral-400">{item.subType}</td>
                    <td className="py-2.5 px-3 font-mono text-neutral-100">{item.specification}</td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-right text-sky-300 font-medium">
                      {String(item.quantity).replace('.', ',')}
                    </td>
                    <td className="py-2.5 px-3 text-neutral-400">{item.unit}</td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-right text-neutral-400">
                      {item.secondaryValue ?? '—'}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-right text-neutral-300">
                      {item.bodiesCount}
                    </td>
                  </tr>
                ))}
                {filteredItems.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-neutral-500">
                      No se encontraron materiales que coincidan con el filtro actual.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto border border-[#1d232d] rounded-md">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#0b0f16] border-b border-[#1d232d] text-neutral-400">
                  <th className="py-2.5 px-3 font-medium">N°</th>
                  <th className="py-2.5 px-3 font-medium">Sección</th>
                  <th className="py-2.5 px-3 font-medium">Período</th>
                  <th className="py-2.5 px-3 font-medium">Paño principal</th>
                  <th className="py-2.5 px-3 font-medium text-right">Flot.</th>
                  <th className="py-2.5 px-3 font-medium text-right">Plomos</th>
                  <th className="py-2.5 px-3 font-medium text-right">Prof. (Bz)</th>
                  <th className="py-2.5 px-3 font-medium text-right">C. Sup</th>
                  <th className="py-2.5 px-3 font-medium text-right">C. Inf</th>
                  <th className="py-2.5 px-3 font-medium text-right">Acción</th>
                </tr>
              </thead>
              <tbody>
                {plan.bodies.map((b) => (
                  <tr
                    key={b.id}
                    className="border-b border-[#151b24] hover:bg-[#0e141d] transition-colors"
                  >
                    <td className="py-2 px-3 font-mono font-semibold text-neutral-100 tabular-nums">
                      {b.code}
                    </td>
                    <td className="py-2 px-3 text-neutral-200">{b.name}</td>
                    <td className="py-2 px-3 text-neutral-400">
                      {ERA_PALETTES[b.era].shortLabel}
                    </td>
                    <td className="py-2 px-3 font-mono text-neutral-300">{b.mainMeshLabel}</td>
                    <td className="py-2 px-3 font-mono tabular-nums text-right text-sky-300">
                      {b.floatCount}
                    </td>
                    <td className="py-2 px-3 font-mono tabular-nums text-right text-amber-300">
                      {b.leadCount}
                    </td>
                    <td className="py-2 px-3 font-mono tabular-nums text-right text-neutral-300">
                      {b.depthStartBz}–{b.depthEndBz}
                    </td>
                    <td className="py-2 px-3 font-mono tabular-nums text-right text-neutral-300">
                      {String(b.topCableBz).replace('.', ',')}
                    </td>
                    <td className="py-2 px-3 font-mono tabular-nums text-right text-neutral-300">
                      {String(b.bottomCableBz).replace('.', ',')}
                    </td>
                    <td className="py-2 px-3 text-right">
                      <button
                        onClick={() => onJumpToBody(b.id)}
                        className="text-sky-400 hover:text-sky-300 cursor-pointer"
                      >
                        Editar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
