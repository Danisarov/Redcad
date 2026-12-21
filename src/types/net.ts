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

export type LineStyleType =
  | 'solid'
  | 'dashed'
  | 'longdash'
  | 'dashdot'
  | 'dashdotdot'
  | 'dotted'
  | 'hidden'
  | 'center';

export type HatchPatternType =
  | 'diag45'
  | 'diag135'
  | 'cross'
  | 'horizontal'
  | 'vertical'
  | 'dots'
  | 'mesh'
  | 'solid';

export type TextDecorationMode = 'none' | 'underline' | 'overline' | 'both';

export type OsnapMode =
  | 'endpoint'
  | 'midpoint'
  | 'center'
  | 'intersection'
  | 'perpendicular'
  | 'quadrant'
  | 'nearest'
  | 'grid';

export interface OsnapSettings {
  endpoint: boolean;
  midpoint: boolean;
  center: boolean;
  intersection: boolean;
  perpendicular: boolean;
  quadrant: boolean;
  nearest: boolean;
  grid: boolean;
}

export const DEFAULT_OSNAP_SETTINGS: OsnapSettings = {
  endpoint: true,
  midpoint: true,
  center: true,
  intersection: true,
  perpendicular: true,
  quadrant: true,
  nearest: false,
  grid: true,
};

export const OSNAP_LABELS: Array<{
  id: OsnapMode;
  label: string;
  short: string;
  color: string;
}> = [
  {id: 'endpoint', label: 'Punto final (Endpoint)', short: 'Fin', color: '#22c55e'},
  {id: 'midpoint', label: 'Punto medio (Midpoint)', short: 'Med', color: '#22c55e'},
  {id: 'center', label: 'Centro (Center)', short: 'Cen', color: '#22c55e'},
  {id: 'intersection', label: 'Intersección', short: 'Int', color: '#22c55e'},
  {id: 'perpendicular', label: 'Perpendicular', short: 'Perp', color: '#22c55e'},
  {id: 'quadrant', label: 'Cuadrante', short: 'Cuad', color: '#22c55e'},
  {id: 'nearest', label: 'Cercano (Nearest)', short: 'Cerc', color: '#38bdf8'},
  {id: 'grid', label: 'Rejilla (Grid)', short: 'Rej', color: '#64748b'},
];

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
  fontFamily?: string;
  fontWeight?: 'normal' | 'bold';
  fontStyle?: 'normal' | 'italic';
  textDecoration?: TextDecorationMode;
  hatchPattern?: HatchPatternType;
  hatchScale?: number;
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

export const LINE_STYLES: Array<{
  id: LineStyleType;
  label: string;
  dash: string;
  pdfDash: number[];
}> = [
  {id: 'solid', label: 'Continua', dash: '', pdfDash: []},
  {id: 'dashed', label: 'Segmentada', dash: '8 5', pdfDash: [2.5, 1.5]},
  {id: 'longdash', label: 'Trazos largos', dash: '14 5', pdfDash: [4.5, 1.5]},
  {id: 'dashdot', label: 'Interlineada (trazo-punto)', dash: '10 3 2 3', pdfDash: [3.2, 1, 0.7, 1]},
  {id: 'dashdotdot', label: 'Trazo doble punto', dash: '10 3 2 2 2 3', pdfDash: [3.2, 0.9, 0.6, 0.8, 0.6, 0.9]},
  {id: 'dotted', label: 'Con puntos (punteada)', dash: '2 4', pdfDash: [0.6, 1.4]},
  {id: 'hidden', label: 'Oculta fina', dash: '4 3', pdfDash: [1.3, 1]},
  {id: 'center', label: 'Eje / Centro', dash: '18 4 3 4', pdfDash: [5.5, 1.2, 0.9, 1.2]},
];

export const HATCH_PATTERNS: Array<{
  id: HatchPatternType;
  label: string;
}> = [
  {id: 'diag45', label: 'Diagonal 45°'},
  {id: 'diag135', label: 'Diagonal −45°'},
  {id: 'cross', label: 'Cruzado (cuadrícula)'},
  {id: 'horizontal', label: 'Horizontal'},
  {id: 'vertical', label: 'Vertical'},
  {id: 'dots', label: 'Puntos'},
  {id: 'mesh', label: 'Malla / Rombo (red)'},
  {id: 'solid', label: 'Relleno translúcido'},
];

export const CAD_FONT_FAMILIES: Array<{id: string; label: string; css: string}> = [
  {id: 'Plus Jakarta Sans', label: 'Sans Moderna', css: '"Plus Jakarta Sans", sans-serif'},
  {id: 'IBM Plex Mono', label: 'Técnica Mono', css: '"IBM Plex Mono", monospace'},
  {id: 'Arial', label: 'Arial (CAD)', css: 'Arial, Helvetica, sans-serif'},
  {id: 'Georgia', label: 'Serif (Georgia)', css: 'Georgia, serif'},
  {id: 'Courier New', label: 'Courier New', css: '"Courier New", monospace'},
  {id: 'Impact', label: 'Impact (Títulos)', css: 'Impact, sans-serif'},
];

export const LINE_WEIGHTS = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6];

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

export interface CadColorSwatch {
  code: string; // ACI / CAD code
  name: string;
  value: string; // HEX
}

export const CAD_COLORS: CadColorSwatch[] = [
  // Primary AutoCAD ACI colors
  {code: 'ACI 7', name: 'Blanco CAD', value: '#f1f5f9'},
  {code: 'ACI 1', name: 'Rojo', value: '#ef4444'},
  {code: 'ACI 2', name: 'Amarillo', value: '#eab308'},
  {code: 'ACI 3', name: 'Verde', value: '#22c55e'},
  {code: 'ACI 4', name: 'Cian', value: '#06b6d4'},
  {code: 'ACI 5', name: 'Azul', value: '#3b82f6'},
  {code: 'ACI 6', name: 'Magenta', value: '#d946ef'},
  {code: 'ACI 30', name: 'Naranja', value: '#f97316'},
  // Technical CAD palette
  {code: 'ACI 141', name: 'Celeste Técnico', value: '#38bdf8'},
  {code: 'ACI 171', name: 'Azul Marino', value: '#1d4ed8'},
  {code: 'ACI 81', name: 'Lima Red', value: '#84cc16'},
  {code: 'ACI 110', name: 'Esmeralda', value: '#10b981'},
  {code: 'ACI 42', name: 'Ámbar Claro', value: '#fbbf24'},
  {code: 'ACI 11', name: 'Salmón / Coral', value: '#fb7185'},
  {code: 'ACI 201', name: 'Violeta', value: '#a855f7'},
  {code: 'ACI 190', name: 'Índigo', value: '#6366f1'},
  {code: 'ACI 9', name: 'Gris Claro', value: '#cbd5e1'},
  {code: 'ACI 8', name: 'Gris Medio', value: '#94a3b8'},
  {code: 'ACI 252', name: 'Gris Oscuro', value: '#64748b'},
  {code: 'ACI 250', name: 'Grafito', value: '#334155'},
  {code: 'ACI 24', name: 'Marrón Cabo', value: '#b45309'},
  {code: 'ACI 124', name: 'Turquesa', value: '#14b8a6'},
  {code: 'ACI 231', name: 'Rosa Fuerte', value: '#ec4899'},
  {code: 'ACI 0', name: 'Negro', value: '#0f172a'},
];

export function findColorMeta(hex: string): CadColorSwatch | undefined {
  const norm = hex.trim().toLowerCase();
  return CAD_COLORS.find((c) => c.value.toLowerCase() === norm);
}

export function getStrokeDash(ent: Pick<CadEntity, 'lineStyle' | 'dashed'>): string | undefined {
  if (ent.lineStyle) {
    const found = LINE_STYLES.find((s) => s.id === ent.lineStyle);
    return found?.dash || undefined;
  }
  return ent.dashed ? '8 5' : undefined;
}

export const ENTITY_TYPE_LABELS: Record<CadEntityType, string> = {
  line: 'Línea',
  polyline: 'Polilínea',
  circle: 'Círculo',
  arc: 'Arco',
  rect: 'Rectángulo',
  polygon: 'Polígono',
  ellipse: 'Elipse',
  hatch: 'Achurado',
  text: 'Texto',
  dimension: 'Cota',
  leader: 'Directriz',
  table: 'Tabla',
  block: 'Bloque',
};

export const FATHOM_TO_METERS = 1.8288;
