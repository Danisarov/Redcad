import {FATHOM_TO_METERS, type ArmingPeriod, type NetPlan, type NetZone} from '../types/net';

export interface MaterialItem {
  id: string;
  category: 'Paños / Mallas' | 'Flotadores' | 'Plomos' | 'Cables';
  subType: string;
  specification: string;
  quantity: number;
  unit: string;
  bodiesCount: number;
  secondaryValue?: string;
}

export interface BillOfMaterials {
  totalBodies: number;
  byEra: Record<ArmingPeriod, number>;
  byZone: Record<NetZone, number>;
  totalFloats: number;
  totalLeads: number;
  totalLeadWeightKg: number;
  totalTopCableBz: number;
  totalBottomCableBz: number;
  totalLte: number;
  maxDepthBz: number;
  minDepthBz: number;
  totalStripsAndPanels: number;
  totalReinetaBands: number;
  totalRefuerzoBands: number;
  items: MaterialItem[];
}

function normalizeSpec(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

export function calculateBillOfMaterials(plan: NetPlan): BillOfMaterials {
  const byEra: Record<ArmingPeriod, number> = {
    '2025-2023': 0,
    '2022-2020': 0,
    antiguo: 0,
  };
  const byZone: Record<NetZone, number> = {
    'copo-proa': 0,
    'cuerpo-fino': 0,
    cola: 0,
  };

  let totalFloats = 0;
  let totalLeads = 0;
  let totalTopCableBz = 0;
  let totalBottomCableBz = 0;
  let totalLte = 0;
  let maxDepthBz = 0;
  let minDepthBz = plan.bodies.length > 0 ? Infinity : 0;
  let totalStripsAndPanels = 0;
  let totalReinetaBands = 0;
  let totalRefuerzoBands = 0;

  const floatsMap = new Map<string, {qty: number; bodies: number}>();
  const leadsMap = new Map<string, {qty: number; bodies: number}>();
  const topCableMap = new Map<string, {bz: number; bodies: number}>();
  const corkLineMap = new Map<string, {bz: number; bodies: number}>();
  const bottomCableMap = new Map<string, {bz: number; bodies: number}>();
  const leadLineMap = new Map<string, {bz: number; bodies: number}>();
  const meshMap = new Map<
    string,
    {subType: string; qty: number; unit: string; bodies: Set<string>}
  >();

  const registerMesh = (
    spec: string,
    subType: string,
    qty: number,
    unit: string,
    bodyId: string
  ) => {
    const clean = normalizeSpec(spec);
    if (!clean) return;
    const key = `${subType}::${clean}`;
    const existing = meshMap.get(key);
    if (existing) {
      existing.qty += qty;
      existing.bodies.add(bodyId);
    } else {
      meshMap.set(key, {subType, qty, unit, bodies: new Set([bodyId])});
    }
  };

  for (const b of plan.bodies) {
    byEra[b.era] += 1;
    byZone[b.zone] += 1;

    totalFloats += Number(b.floatCount) || 0;
    totalLeads += Number(b.leadCount) || 0;
    totalTopCableBz += Number(b.topCableBz) || 0;
    totalBottomCableBz += Number(b.bottomCableBz) || 0;
    totalLte += Number(b.lte) || 0;
    totalStripsAndPanels += Number(b.stripCount) || 0;

    maxDepthBz = Math.max(maxDepthBz, b.depthStartBz, b.depthEndBz);
    minDepthBz = Math.min(minDepthBz, b.depthStartBz, b.depthEndBz);

    // Floats
    const ft = normalizeSpec(b.floatType || 'Sin especificar');
    const flEntry = floatsMap.get(ft) ?? {qty: 0, bodies: 0};
    flEntry.qty += Number(b.floatCount) || 0;
    flEntry.bodies += 1;
    floatsMap.set(ft, flEntry);

    // Leads (1 kg each standard)
    const ldKey = 'Plomos 1 kg';
    const ldEntry = leadsMap.get(ldKey) ?? {qty: 0, bodies: 0};
    ldEntry.qty += Number(b.leadCount) || 0;
    ldEntry.bodies += 1;
    leadsMap.set(ldKey, ldEntry);

    // Cables
    const topC = normalizeSpec(b.topMainCable || 'Sin especificar');
    const tcEntry = topCableMap.get(topC) ?? {bz: 0, bodies: 0};
    tcEntry.bz += Number(b.topCableBz) || 0;
    tcEntry.bodies += 1;
    topCableMap.set(topC, tcEntry);

    const corkC = normalizeSpec(b.corkLine || 'Sin especificar');
    const ckEntry = corkLineMap.get(corkC) ?? {bz: 0, bodies: 0};
    ckEntry.bz += Number(b.topCableBz) || 0;
    ckEntry.bodies += 1;
    corkLineMap.set(corkC, ckEntry);

    const botC = normalizeSpec(b.bottomMainCable || 'Sin especificar');
    const bcEntry = bottomCableMap.get(botC) ?? {bz: 0, bodies: 0};
    bcEntry.bz += Number(b.bottomCableBz) || 0;
    bcEntry.bodies += 1;
    bottomCableMap.set(botC, bcEntry);

    const leadL = normalizeSpec(b.leadLine || 'Sin especificar');
    const llEntry = leadLineMap.get(leadL) ?? {bz: 0, bodies: 0};
    llEntry.bz += Number(b.bottomCableBz) || 0;
    llEntry.bodies += 1;
    leadLineMap.set(leadL, llEntry);

    // Mesh / Webbing
    if (b.reinetaTop?.trim()) {
      totalReinetaBands += 1;
      registerMesh(b.reinetaTop, 'Reineta Superior', 1, 'bandas', b.id);
    }
    if (b.refuerzoTop?.trim()) {
      const count = b.refuerzoTopRows ?? 1;
      totalRefuerzoBands += count;
      registerMesh(b.refuerzoTop, 'Refuerzo Superior', count, 'bandas', b.id);
    }
    if (b.mainMeshLabel?.trim()) {
      const unitLabel = b.orientation === 'vertical' ? 'tiras' : 'paños';
      registerMesh(
        b.mainMeshLabel,
        b.orientation === 'vertical' ? 'Paño Vertical (Tiras)' : 'Paño Horizontal',
        Math.max(1, Number(b.stripCount) || 1),
        unitLabel,
        b.id
      );
    }
    if (b.mainMeshSubLabel?.trim()) {
      registerMesh(
        b.mainMeshSubLabel,
        'Paño Secundario',
        1,
        'sección',
        b.id
      );
    }
    if (b.refuerzoBottom?.trim()) {
      totalRefuerzoBands += 1;
      registerMesh(b.refuerzoBottom, 'Refuerzo Inferior', 1, 'bandas', b.id);
    }
    if (b.refuerzoBottomExtra?.trim()) {
      totalRefuerzoBands += 1;
      registerMesh(b.refuerzoBottomExtra, 'Refuerzo Inferior Extra', 1, 'bandas', b.id);
    }
    if (b.reinetaBottom?.trim()) {
      totalReinetaBands += 1;
      registerMesh(b.reinetaBottom, 'Reineta Inferior', 1, 'bandas', b.id);
    }
  }

  const items: MaterialItem[] = [];

  meshMap.forEach((v, k) => {
    const [, spec] = k.split('::');
    items.push({
      id: `mesh-${k}`,
      category: 'Paños / Mallas',
      subType: v.subType,
      specification: spec,
      quantity: v.qty,
      unit: v.unit,
      bodiesCount: v.bodies.size,
    });
  });

  floatsMap.forEach((v, spec) => {
    items.push({
      id: `float-${spec}`,
      category: 'Flotadores',
      subType: 'Flotador Superior',
      specification: spec,
      quantity: v.qty,
      unit: 'unid.',
      bodiesCount: v.bodies,
    });
  });

  leadsMap.forEach((v, spec) => {
    items.push({
      id: `lead-${spec}`,
      category: 'Plomos',
      subType: 'Lastre Inferior',
      specification: spec,
      quantity: v.qty,
      unit: 'unid. / kg',
      bodiesCount: v.bodies,
    });
  });

  topCableMap.forEach((v, spec) => {
    items.push({
      id: `tc-${spec}`,
      category: 'Cables',
      subType: 'C. Principal Flotador',
      specification: spec,
      quantity: Number(v.bz.toFixed(1)),
      unit: 'Bz',
      bodiesCount: v.bodies,
      secondaryValue: `${(v.bz * FATHOM_TO_METERS).toFixed(1)} m`,
    });
  });

  corkLineMap.forEach((v, spec) => {
    items.push({
      id: `ck-${spec}`,
      category: 'Cables',
      subType: 'Cabo Encorchado',
      specification: spec,
      quantity: Number(v.bz.toFixed(1)),
      unit: 'Bz',
      bodiesCount: v.bodies,
      secondaryValue: `${(v.bz * FATHOM_TO_METERS).toFixed(1)} m`,
    });
  });

  bottomCableMap.forEach((v, spec) => {
    items.push({
      id: `bc-${spec}`,
      category: 'Cables',
      subType: 'C. Principal Plomo',
      specification: spec,
      quantity: Number(v.bz.toFixed(1)),
      unit: 'Bz',
      bodiesCount: v.bodies,
      secondaryValue: `${(v.bz * FATHOM_TO_METERS).toFixed(1)} m`,
    });
  });

  leadLineMap.forEach((v, spec) => {
    items.push({
      id: `ll-${spec}`,
      category: 'Cables',
      subType: 'Cabo Portaplomos',
      specification: spec,
      quantity: Number(v.bz.toFixed(1)),
      unit: 'Bz',
      bodiesCount: v.bodies,
      secondaryValue: `${(v.bz * FATHOM_TO_METERS).toFixed(1)} m`,
    });
  });

  return {
    totalBodies: plan.bodies.length,
    byEra,
    byZone,
    totalFloats,
    totalLeads,
    totalLeadWeightKg: totalLeads,
    totalTopCableBz: Number(totalTopCableBz.toFixed(1)),
    totalBottomCableBz: Number(totalBottomCableBz.toFixed(1)),
    totalLte: Number(totalLte.toFixed(1)),
    maxDepthBz,
    minDepthBz: minDepthBz === Infinity ? 0 : minDepthBz,
    totalStripsAndPanels,
    totalReinetaBands,
    totalRefuerzoBands,
    items,
  };
}

export function exportBOMToCSV(plan: NetPlan, bom: BillOfMaterials): void {
  const header = ['Categoria', 'Subtipo', 'Especificacion', 'Cantidad', 'Unidad', 'Equivalencia', 'N Cuerpos'];
  const rows = bom.items.map((item) => [
    item.category,
    item.subType,
    `"${item.specification.replace(/"/g, '""')}"`,
    String(item.quantity).replace('.', ','),
    item.unit,
    item.secondaryValue ?? '',
    String(item.bodiesCount),
  ]);

  const summary = [
    [],
    ['RESUMEN DE RED', plan.name],
    ['Embarcacion', plan.vessel],
    ['Total Cuerpos', String(bom.totalBodies)],
    ['Armado 2025-2023', String(bom.byEra['2025-2023'])],
    ['Armado 2022-2020', String(bom.byEra['2022-2020'])],
    ['Armado Antiguo', String(bom.byEra.antiguo)],
    ['Total Flotadores', String(bom.totalFloats)],
    ['Total Plomos (1 kg)', String(bom.totalLeads)],
    ['Total C. Principal Sup (Bz)', String(bom.totalTopCableBz)],
    ['Total C. Principal Inf (Bz)', String(bom.totalBottomCableBz)],
    ['LTE Total', String(bom.totalLte)],
    ['Peso Embarque (kg)', String(plan.shipmentWeightKg)],
  ];

  const csvContent =
    '\uFEFF' +
    [header.join(';'), ...rows.map((r) => r.join(';')), ...summary.map((s) => s.join(';'))].join(
      '\n'
    );

  const blob = new Blob([csvContent], {type: 'text/csv;charset=utf-8;'});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeName = plan.vessel.replace(/[^a-z0-9]+/gi, '_').toUpperCase();
  link.href = url;
  link.download = `MATERIALES_${safeName}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
