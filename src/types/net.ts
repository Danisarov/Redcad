export type ArmingPeriod = '2025-2023' | '2022-2020' | 'antiguo';

export type PanelOrientation = 'vertical' | 'horizontal';

export type NetZone = 'copo-proa' | 'cuerpo-fino' | 'cola';

export interface NetBody {
  id: string;
  orderIndex?: number;
  code: string; // N° Cuerpo e.g. "677"
  name: string; // e.g. "Matador (Copo)", "Cuerpo Fino"
  zone: NetZone;
  era: ArmingPeriod;
  armingDate: string;
  repairDate: string;
  orientation: PanelOrientation;
  stripCount: number; // Tiras verticales (7-8) o paños horizontales (20-36)
  widthUnits: number; // Visual width in brazas-scale units (e.g. 16..34)
  depthStartBz: number; // Left edge depth in brazas
  depthEndBz: number; // Right edge depth in brazas

  // Webbing / Paños
  reinetaTop: string;
  refuerzoTop: string;
  refuerzoTopRows?: number;
  mainMeshLabel: string;
  mainMeshShort: string; // e.g. "BRD", "TSN", "TCN"
  mainMeshSubLabel?: string; // Optional secondary strip label
  refuerzoBottom: string;
  refuerzoBottomExtra?: string;
  reinetaBottom: string;

  // Top line (Flotadores)
  floatCount: number;
  floatType: string;
  corkLine: string; // Cabo Encorchado
  topMainCable: string;
  topCableBz: number;
  lte: number;
  embandePct: string;

  // Bottom line (Plomos)
  leadCount: number;
  bottomMainCable: string;
  leadLine: string; // Cabo Portaplomos
  bottomCableBz: number;
  kgPerFathom: number;
  dvPct: string;

  notes?: string;
}

export type CadTool =
  | 'select'
  | 'pan'
  | 'line'
  | 'polyline'
  | 'circle'
  | 'arc'
  | 'rect'
  | 'polygon'
  | 'ellipse'
  | 'hatch'
  | 'text'
  | 'dimension'
  | 'leader'
  | 'table'
  | 'measure'
  | 'move'
  | 'copy'
  | 'block'
  | 'erase';

export type LineStyleType = 'solid' | 'dashed' | 'dashdot' | 'dotted';

export type CadEntityType =
  | 'line'
  | 'polyline'
  | 'circle'
  | 'arc'
  | 'rect'
  | 'polygon'
  | 'ellipse'
  | 'hatch'
  | 'text'
  | 'dimension'
  | 'leader'
  | 'table'
  | 'block';

export type BlockKind =
  | 'flotador'
  | 'plomo'
  | 'anilla'
  | 'grillete'
  | 'costura'
  | 'parche';

export interface CadLayer {
  id: string;
  name: string;
  color: string;
  visible: boolean;
  locked: boolean;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface CadEntity {
  id: string;
  type: CadEntityType;
  color: string;
  strokeWidth: number;
  lineStyle?: LineStyleType;
  dashed?: boolean;
  layer: string;
  groupId?: string;
  points: Point2D[];
  text?: string;
  fontSize?: number;
  rotation?: number; // degrees
  cornerRadius?: number; // for fillet
  blockKind?: BlockKind;
  polygonSides?: number;
  tableRows?: string[];
}

export interface NetPlan {
  id: string;
  name: string;
  vessel: string;
  season: string;
  planCode: string;
  department: string;
  shipmentWeightKg: number;
  shipmentBodyCountNote: number;
  shipmentDate: string;
  unloadingWeightKg?: number;
  unloadingBodyCount?: number;
  spareBodyNote?: string;
  updatedAt: string;
  bodies: NetBody[];
  entities: CadEntity[];
  layers?: CadLayer[];
  // Cloud metadata
  ownerUid?: string;
  ownerEmail?: string;
  lastEditedByUid?: string;
  lastEditedByName?: string;
  lastEditedByEmail?: string;
}

export interface EraPalette {
  id: ArmingPeriod;
  label: string;
  shortLabel: string;
  fill: string;
  stroke: string;
  headerBg: string;
  text: string;
  pdfFill: [number, number, number];
  pdfStroke: [number, number, number];
}

export const DEFAULT_LAYERS: CadLayer[] = [
  {id: 'Anotaciones', name: 'Anotaciones', color: '#38bdf8', visible: true, locked: false},
  {id: 'Reparaciones', name: 'Reparaciones', color: '#f97316', visible: true, locked: false},
  {id: 'Cotas', name: 'Cotas', color: '#84cc16', visible: true, locked: false},
  {id: 'Cortes', name: 'Cortes', color: '#ef4444', visible: true, locked: false},
  {id: 'Refuerzos', name: 'Refuerzos', color: '#eab308', visible: true, locked: false},
];

export const LINE_STYLES: Array<{id: LineStyleType; label: string; dash: string}> = [
  {id: 'solid', label: 'Continua', dash: ''},
  {id: 'dashed', label: 'Discontinua', dash: '8 4'},
  {id: 'dashdot', label: 'Trazo y punto', dash: '10 3 2 3'},
  {id: 'dotted', label: 'Punteada', dash: '2 4'},
];

export const LINE_WEIGHTS = [0.5, 1, 1.5, 2, 3, 4];

export const BLOCK_CATALOG: Array<{kind: BlockKind; label: string}> = [
  {kind: 'flotador', label: 'Flotador'},
  {kind: 'plomo', label: 'Plomo'},
  {kind: 'anilla', label: 'Anilla'},
  {kind: 'grillete', label: 'Grillete'},
  {kind: 'costura', label: 'Costura'},
  {kind: 'parche', label: 'Parche'},
];

export const ERA_PALETTES: Record<ArmingPeriod, EraPalette> = {
  '2025-2023': {
    id: '2025-2023',
    label: 'Armado en 2025 - 2024 - 2023',
    shortLabel: '2025–2023',
    fill: '#1e3310',
    stroke: '#84cc16',
    headerBg: '#274214',
    text: '#d9f99d',
    pdfFill: [164, 214, 94],
    pdfStroke: [65, 102, 22],
  },
  '2022-2020': {
    id: '2022-2020',
    label: 'Armado en 2022 - 2021 - 2020',
    shortLabel: '2022–2020',
    fill: '#102542',
    stroke: '#38bdf8',
    headerBg: '#163259',
    text: '#bae6fd',
    pdfFill: [110, 173, 232],
    pdfStroke: [30, 78, 140],
  },
  antiguo: {
    id: 'antiguo',
    label: 'Armado Antiguo',
    shortLabel: 'Antiguo',
    fill: '#382c08',
    stroke: '#eab308',
    headerBg: '#4d3c0a',
    text: '#fef08a',
    pdfFill: [247, 224, 96],
    pdfStroke: [138, 106, 12],
  },
};

export const CAD_COLORS = [
  {name: 'Cian', value: '#38bdf8'},
  {name: 'Blanco', value: '#f1f5f9'},
  {name: 'Verde', value: '#84cc16'},
  {name: 'Ámbar', value: '#eab308'},
  {name: 'Rojo', value: '#ef4444'},
  {name: 'Naranja', value: '#f97316'},
];

export function getStrokeDash(ent: Pick<CadEntity, 'lineStyle' | 'dashed'>): string | undefined {
  if (ent.lineStyle) {
    const found = LINE_STYLES.find((s) => s.id === ent.lineStyle);
    return found?.dash || undefined;
  }
  return ent.dashed ? '6 3' : undefined;
}

export const FATHOM_TO_METERS = 1.8288;
