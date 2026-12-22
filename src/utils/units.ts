import {FATHOM_TO_METERS, type MeasureUnit, type NetPlan} from '../types/net';
import {PX_PER_BZ_DEPTH} from './layout';

/** Default meters-per-pixel for general CAD drawings (50 px = 1 m) */
export const DEFAULT_CAD_METERS_PER_PX = 0.02;

/** Meters-per-pixel used by net templates (matches 1 Bz = 1.8288 m) */
export const NET_METERS_PER_PX = FATHOM_TO_METERS / PX_PER_BZ_DEPTH;

export const UNIT_LABELS: Record<MeasureUnit, string> = {
  m: 'Metros (m)',
  cm: 'Centímetros (cm)',
  mm: 'Milímetros (mm)',
  bz: 'Brazas (Bz)',
};

export const UNIT_SHORT: Record<MeasureUnit, string> = {
  m: 'm',
  cm: 'cm',
  mm: 'mm',
  bz: 'Bz',
};

export function getMetersPerPx(plan?: Pick<NetPlan, 'bodies' | 'metersPerPx'> | null): number {
  if (plan?.metersPerPx && plan.metersPerPx > 0) return plan.metersPerPx;
  if (plan && plan.bodies.length > 0) return NET_METERS_PER_PX;
  return DEFAULT_CAD_METERS_PER_PX;
}

export function pxToMeters(px: number, metersPerPx = DEFAULT_CAD_METERS_PER_PX): number {
  return px * metersPerPx;
}

export function pxToUnit(
  px: number,
  unit: MeasureUnit,
  metersPerPx = DEFAULT_CAD_METERS_PER_PX
): number {
  const m = px * metersPerPx;
  switch (unit) {
    case 'cm':
      return m * 100;
    case 'mm':
      return m * 1000;
    case 'bz':
      return m / FATHOM_TO_METERS;
    case 'm':
    default:
      return m;
  }
}

export function unitToPx(
  val: number,
  unit: MeasureUnit,
  metersPerPx = DEFAULT_CAD_METERS_PER_PX
): number {
  let m = val;
  if (unit === 'cm') m = val / 100;
  else if (unit === 'mm') m = val / 1000;
  else if (unit === 'bz') m = val * FATHOM_TO_METERS;
  return metersPerPx > 0 ? m / metersPerPx : val;
}

export function px2ToAreaUnit(
  px2: number,
  unit: MeasureUnit,
  metersPerPx = DEFAULT_CAD_METERS_PER_PX
): number {
  const m2 = px2 * metersPerPx * metersPerPx;
  switch (unit) {
    case 'cm':
      return m2 * 10000;
    case 'mm':
      return m2 * 1_000_000;
    case 'bz':
      return m2 / (FATHOM_TO_METERS * FATHOM_TO_METERS);
    case 'm':
    default:
      return m2;
  }
}

export function formatLength(
  px: number,
  unit: MeasureUnit,
  metersPerPx = DEFAULT_CAD_METERS_PER_PX,
  includeUnit = true
): string {
  const v = pxToUnit(px, unit, metersPerPx);
  const dec = unit === 'mm' ? 1 : unit === 'cm' ? 1 : 2;
  const num = v.toFixed(dec).replace('.', ',');
  return includeUnit ? `${num} ${UNIT_SHORT[unit]}` : num;
}

export function formatArea(
  px2: number,
  unit: MeasureUnit,
  metersPerPx = DEFAULT_CAD_METERS_PER_PX,
  includeUnit = true
): string {
  const v = px2ToAreaUnit(px2, unit, metersPerPx);
  const dec = unit === 'mm' ? 0 : unit === 'cm' ? 1 : 2;
  const num = v.toFixed(dec).replace('.', ',');
  return includeUnit ? `${num} ${UNIT_SHORT[unit]}²` : num;
}

export function convertBetweenUnits(val: number, from: MeasureUnit, to: MeasureUnit): number {
  let m = val;
  if (from === 'cm') m = val / 100;
  else if (from === 'mm') m = val / 1000;
  else if (from === 'bz') m = val * FATHOM_TO_METERS;
  switch (to) {
    case 'cm':
      return m * 100;
    case 'mm':
      return m * 1000;
    case 'bz':
      return m / FATHOM_TO_METERS;
    case 'm':
    default:
      return m;
  }
}
