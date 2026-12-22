import type {DimArrowStyle, DimMode, DimTextPos, MeasureUnit} from './net';

export type GridStyle = 'lines' | 'dots';
export type DefaultRasterFormat = 'png-transparent' | 'png-dark' | 'jpg-white';

export interface CadSettings {
  // Visualización (Display)
  canvasBg: string;
  crosshairSize: number; // % of screen (8..100)
  crosshairColor: string;
  pickboxSize: number; // px (4..20)
  showLineWeights: boolean;
  lineWeightScale: number; // multiplier 0.5..3
  showOriginUcs: boolean;
  showDimLabels: boolean;
  showNetworkTables: boolean;
  smoothRendering: boolean;

  // Dibujo y Rejilla (Drafting & Grid)
  gridStyle: GridStyle;
  gridSpacing: number; // px per minor grid unit (10..100)
  gridMajorEvery: number; // major line every N minor units (2..10)
  gridColorMinor: string;
  gridColorMajor: string;
  snapToGridStep: boolean;
  snapStepPx: number;
  polarEnabled: boolean;
  polarAngleDeg: 15 | 30 | 45 | 90;
  autoSnapMarkerSize: number; // px (5..16)
  autoSnapMarkerColor: string;
  showAutoSnapTooltip: boolean;

  // Ref. a objetos (OSNAP)
  osnapAperturePx: number; // snap radius in screen px (8..32)

  // Selección (Selection)
  enableBoxSelect: boolean;
  windowSelectColor: string; // left -> right
  crossingSelectColor: string; // right -> left
  selectionHighlightColor: string;
  gripSize: number; // px (4..12)
  allowPreselection: boolean;
  singleClickSelect: boolean;

  // Unidades y Escala (Units)
  defaultMeasureUnit: MeasureUnit;
  decimalPrecision: 0 | 1 | 2 | 3 | 4;
  anglePrecision: 0 | 1 | 2;
  showUnitSuffix: boolean;
  defaultMetersPerPx: number;

  // Archivos y Guardado (Open & Save)
  autoSaveEnabled: boolean;
  autoSaveMinutes: number; // 1..30
  undoLimit: number; // 10..100
  includeBomInPdf: boolean;
  defaultRasterFormat: DefaultRasterFormat;
  copyNamePrefix: string;

  // Sistema y Dinámico (System)
  zoomSpeed: number; // 1.05..1.35
  reverseZoomWheel: boolean;
  dynamicInputEnabled: boolean;
  showCoordsInStatus: boolean;
  confirmBeforeClear: boolean;
  rightClickMenuInIdle: boolean;
  rightClickRepeatLast: boolean;

  // Cotas / Dimensionado estilo AutoCAD (DIMSTYLE)
  dimMode: DimMode;
  dimArrowStyle: DimArrowStyle;
  dimArrowSize: number; // px (4..18)
  dimFontSize: number; // px (7..28)
  dimTextPos: DimTextPos;
  dimExtOvershoot: number; // px (2..16)
  dimExtGap: number; // px (0..12)
  dimDefaultOffset: number; // px (-120..120)
  dimPrecision: 0 | 1 | 2 | 3 | 4;
  dimShowUnit: boolean;
}

export const CAD_SETTINGS_STORAGE_KEY = 'redcad_cad_settings_v1';

export const DEFAULT_CAD_SETTINGS: CadSettings = {
  // Visualización
  canvasBg: '#000000',
  crosshairSize: 18,
  crosshairColor: '#cbd5e1',
  pickboxSize: 8,
  showLineWeights: true,
  lineWeightScale: 1,
  showOriginUcs: true,
  showDimLabels: true,
  showNetworkTables: true,
  smoothRendering: true,

  // Dibujo y Rejilla
  gridStyle: 'lines',
  gridSpacing: 25,
  gridMajorEvery: 5,
  gridColorMinor: '#12161d',
  gridColorMajor: '#1c232f',
  snapToGridStep: false,
  snapStepPx: 10,
  polarEnabled: true,
  polarAngleDeg: 45,
  autoSnapMarkerSize: 8,
  autoSnapMarkerColor: '#00ff88',
  showAutoSnapTooltip: true,

  // OSNAP
  osnapAperturePx: 16,

  // Selección
  enableBoxSelect: true,
  windowSelectColor: '#38bdf8',
  crossingSelectColor: '#22c55e',
  selectionHighlightColor: '#38bdf8',
  gripSize: 6,
  allowPreselection: true,
  singleClickSelect: true,

  // Unidades
  defaultMeasureUnit: 'm',
  decimalPrecision: 2,
  anglePrecision: 1,
  showUnitSuffix: true,
  defaultMetersPerPx: 0.02,

  // Guardado
  autoSaveEnabled: true,
  autoSaveMinutes: 2,
  undoLimit: 40,
  includeBomInPdf: true,
  defaultRasterFormat: 'png-transparent',
  copyNamePrefix: 'Copia de ',

  // Sistema
  zoomSpeed: 1.12,
  reverseZoomWheel: false,
  dynamicInputEnabled: true,
  showCoordsInStatus: true,
  confirmBeforeClear: true,
  rightClickMenuInIdle: true,
  rightClickRepeatLast: false,

  // Cotas (DIMSTYLE)
  dimMode: 'aligned',
  dimArrowStyle: 'arrow',
  dimArrowSize: 8,
  dimFontSize: 10,
  dimTextPos: 'above',
  dimExtOvershoot: 5,
  dimExtGap: 2,
  dimDefaultOffset: -26,
  dimPrecision: 2,
  dimShowUnit: true,
};

export function loadCadSettings(): CadSettings {
  try {
    const raw = localStorage.getItem(CAD_SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_CAD_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<CadSettings>;
    return {...DEFAULT_CAD_SETTINGS, ...parsed};
  } catch {
    return DEFAULT_CAD_SETTINGS;
  }
}

export function saveCadSettings(settings: CadSettings): void {
  try {
    localStorage.setItem(CAD_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}
