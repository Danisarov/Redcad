import type {NetPlan} from './net';

export type PaperSizeId =
  | 'a4'
  | 'a3'
  | 'a2'
  | 'a1'
  | 'a0'
  | 'letter'
  | 'legal'
  | 'tabloid';

export type PlotOrientation = 'landscape' | 'portrait';
export type PlotScaleMode = 'fit' | 'custom';
export type PlotColorMode = 'color' | 'grayscale' | 'monochrome';
export type PlotFontFamily = 'helvetica' | 'times' | 'courier';

export interface PaperSizeSpec {
  id: PaperSizeId;
  label: string;
  shortLabel: string;
  /** Width in mm in portrait orientation */
  widthMm: number;
  /** Height in mm in portrait orientation */
  heightMm: number;
}

export const PAPER_SIZES: PaperSizeSpec[] = [
  {id: 'a4', label: 'A4 (210 × 297 mm)', shortLabel: 'A4', widthMm: 210, heightMm: 297},
  {id: 'a3', label: 'A3 (297 × 420 mm)', shortLabel: 'A3', widthMm: 297, heightMm: 420},
  {id: 'a2', label: 'A2 (420 × 594 mm)', shortLabel: 'A2', widthMm: 420, heightMm: 594},
  {id: 'a1', label: 'A1 (594 × 841 mm)', shortLabel: 'A1', widthMm: 594, heightMm: 841},
  {id: 'a0', label: 'A0 (841 × 1189 mm)', shortLabel: 'A0', widthMm: 841, heightMm: 1189},
  {id: 'letter', label: 'Carta / Letter (216 × 279 mm)', shortLabel: 'Carta', widthMm: 215.9, heightMm: 279.4},
  {id: 'legal', label: 'Oficio / Legal (216 × 356 mm)', shortLabel: 'Oficio', widthMm: 215.9, heightMm: 355.6},
  {id: 'tabloid', label: 'Tabloide / 11×17" (279 × 432 mm)', shortLabel: 'Tabloide', widthMm: 279.4, heightMm: 431.8},
];

export const PLOT_FONT_FAMILIES: Array<{
  id: PlotFontFamily;
  label: string;
  css: string;
}> = [
  {id: 'helvetica', label: 'Sans (Arial / Helvetica)', css: 'Arial, Helvetica, sans-serif'},
  {id: 'times', label: 'Serif (Times)', css: '"Times New Roman", Times, serif'},
  {id: 'courier', label: 'Técnica (Courier Mono)', css: '"Courier New", Courier, monospace'},
];

export const PLOT_SCALE_PRESETS: Array<{label: string; percent: number; text: string}> = [
  {label: '1:4', percent: 25, text: '1:4'},
  {label: '1:2', percent: 50, text: '1:2'},
  {label: '1:1', percent: 100, text: '1:1'},
  {label: '1.5×', percent: 150, text: '1.5:1'},
  {label: '2×', percent: 200, text: '2:1'},
];

export const CUSTOM_LOGO_STORAGE_KEY = 'redcad_custom_logo_v1';

export function isSafeImageDataUrl(url: string | null | undefined): url is string {
  if (!url || typeof url !== 'string') return false;
  return /^data:image\/(png|jpeg|jpg|svg\+xml|webp);base64,[a-zA-Z0-9+/=]+$/i.test(url.trim());
}

export function loadSavedCustomLogo(): string | null {
  try {
    const val = window.localStorage.getItem(CUSTOM_LOGO_STORAGE_KEY);
    return isSafeImageDataUrl(val) ? val : null;
  } catch {
    return null;
  }
}

export function saveCustomLogo(dataUrl: string | null): void {
  try {
    if (!dataUrl) {
      window.localStorage.removeItem(CUSTOM_LOGO_STORAGE_KEY);
    } else if (isSafeImageDataUrl(dataUrl)) {
      window.localStorage.setItem(CUSTOM_LOGO_STORAGE_KEY, dataUrl);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export interface PlotSettings {
  paperSize: PaperSizeId;
  orientation: PlotOrientation;
  scaleMode: PlotScaleMode;
  /** Relative scale percentage (100 = fit reference size when custom) */
  customScalePercent: number;
  scaleLabel: string;
  centerPlot: boolean;
  marginMm: number;
  colorMode: PlotColorMode;
  showHeader: boolean;
  showLogo: boolean;
  customLogoDataUrl?: string | null;
  showBorder: boolean;
  showMetadataBox: boolean;
  includeBomPage: boolean;
  headerTitle: string;
  headerSubtitle: string;
  headerFontFamily: PlotFontFamily;
  headerTitleSize: number;
  headerSubtitleSize: number;
}

export function getPaperDimensionsMm(
  paperSize: PaperSizeId,
  orientation: PlotOrientation
): {pageW: number; pageH: number} {
  const spec = PAPER_SIZES.find((p) => p.id === paperSize) ?? PAPER_SIZES[1];
  if (orientation === 'landscape') {
    return {pageW: spec.heightMm, pageH: spec.widthMm};
  }
  return {pageW: spec.widthMm, pageH: spec.heightMm};
}

export function createDefaultPlotSettings(plan: NetPlan): PlotSettings {
  const savedLogo = typeof window !== 'undefined' ? loadSavedCustomLogo() : null;
  return {
    paperSize: 'a3',
    orientation: 'landscape',
    scaleMode: 'fit',
    customScalePercent: 100,
    scaleLabel: 'Ajustada',
    centerPlot: true,
    marginMm: 10,
    colorMode: 'color',
    showHeader: true,
    showLogo: Boolean(savedLogo),
    customLogoDataUrl: savedLogo,
    showBorder: true,
    showMetadataBox: true,
    includeBomPage: plan.bodies.length > 0,
    headerTitle: 'PLANO TÉCNICO CAD',
    headerSubtitle: `${plan.name.toUpperCase()}${plan.season ? `  |  ${plan.season}` : ''}`,
    headerFontFamily: 'helvetica',
    headerTitleSize: 13,
    headerSubtitleSize: 10.5,
  };
}
