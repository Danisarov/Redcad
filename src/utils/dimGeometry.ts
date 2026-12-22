import type {CadEntity, DimMode, DimTextPos, MeasureUnit, Point2D} from '../types/net';
import {formatLength} from './units';

export interface DimensionGeometry {
  p1: Point2D;
  p2: Point2D;
  d1: Point2D;
  d2: Point2D;
  ext1Start: Point2D;
  ext1End: Point2D;
  ext2Start: Point2D;
  ext2End: Point2D;
  mid: Point2D;
  textPos: Point2D;
  lineAngleRad: number;
  textAngleDeg: number;
  measuredPx: number;
  offsetPx: number;
}

/** Computes signed perpendicular offset from baseline (p1, p2) to placement point p3. */
export function computeDimOffsetFromPoint(
  p1: Point2D,
  p2: Point2D,
  p3: Point2D,
  mode: DimMode = 'aligned'
): number {
  if (mode === 'horizontal') {
    return p3.y - (p1.y + p2.y) / 2;
  }
  if (mode === 'vertical') {
    return p3.x - (p1.x + p2.x) / 2;
  }
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return 0;
  // Normal pointing left/up relative to p1->p2
  const nx = -dy / len;
  const ny = dx / len;
  return (p3.x - p1.x) * nx + (p3.y - p1.y) * ny;
}

/** Computes AutoCAD-style dimension line, extension lines, and readable text anchor. */
export function computeDimensionGeometry(
  p1: Point2D,
  p2: Point2D,
  options?: {
    mode?: DimMode;
    offset?: number;
    extGap?: number;
    extOvershoot?: number;
    textPos?: DimTextPos;
    fontSize?: number;
  }
): DimensionGeometry {
  const mode = options?.mode ?? 'aligned';
  const offsetPx = options?.offset ?? -26;
  const gap = Math.max(0, options?.extGap ?? 2);
  const overshoot = Math.max(0, options?.extOvershoot ?? 5);
  const textPosition = options?.textPos ?? 'above';
  const fontSize = Math.max(6, options?.fontSize ?? 10);

  let d1: Point2D;
  let d2: Point2D;
  let ext1Dir: Point2D;
  let ext2Dir: Point2D;
  let measuredPx: number;

  if (mode === 'horizontal') {
    const baseY = (p1.y + p2.y) / 2 + offsetPx;
    d1 = {x: p1.x, y: baseY};
    d2 = {x: p2.x, y: baseY};
    const s1 = d1.y >= p1.y ? 1 : -1;
    const s2 = d2.y >= p2.y ? 1 : -1;
    ext1Dir = {x: 0, y: s1};
    ext2Dir = {x: 0, y: s2};
    measuredPx = Math.abs(p2.x - p1.x);
  } else if (mode === 'vertical') {
    const baseX = (p1.x + p2.x) / 2 + offsetPx;
    d1 = {x: baseX, y: p1.y};
    d2 = {x: baseX, y: p2.y};
    const s1 = d1.x >= p1.x ? 1 : -1;
    const s2 = d2.x >= p2.x ? 1 : -1;
    ext1Dir = {x: s1, y: 0};
    ext2Dir = {x: s2, y: 0};
    measuredPx = Math.abs(p2.y - p1.y);
  } else {
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    d1 = {x: p1.x + nx * offsetPx, y: p1.y + ny * offsetPx};
    d2 = {x: p2.x + nx * offsetPx, y: p2.y + ny * offsetPx};
    const s = offsetPx >= 0 ? 1 : -1;
    ext1Dir = {x: nx * s, y: ny * s};
    ext2Dir = {x: nx * s, y: ny * s};
    measuredPx = len;
  }

  const ext1Start = {x: p1.x + ext1Dir.x * gap, y: p1.y + ext1Dir.y * gap};
  const ext1End = {x: d1.x + ext1Dir.x * overshoot, y: d1.y + ext1Dir.y * overshoot};
  const ext2Start = {x: p2.x + ext2Dir.x * gap, y: p2.y + ext2Dir.y * gap};
  const ext2End = {x: d2.x + ext2Dir.x * overshoot, y: d2.y + ext2Dir.y * overshoot};

  const mid = {x: (d1.x + d2.x) / 2, y: (d1.y + d2.y) / 2};
  const lineAngleRad = Math.atan2(d2.y - d1.y, d2.x - d1.x);
  let textAngleDeg = (lineAngleRad * 180) / Math.PI;
  if (textAngleDeg > 90) textAngleDeg -= 180;
  if (textAngleDeg <= -90) textAngleDeg += 180;

  const textAngRad = (textAngleDeg * Math.PI) / 180;
  // Local "up" normal perpendicular to readable text orientation
  const upX = Math.sin(textAngRad);
  const upY = -Math.cos(textAngRad);

  const shift =
    textPosition === 'above'
      ? fontSize * 0.78
      : textPosition === 'below'
        ? -fontSize * 0.92
        : 0;

  const textPos = {
    x: mid.x + upX * shift,
    y: mid.y + upY * shift,
  };

  return {
    p1,
    p2,
    d1,
    d2,
    ext1Start,
    ext1End,
    ext2Start,
    ext2End,
    mid,
    textPos,
    lineAngleRad,
    textAngleDeg,
    measuredPx,
    offsetPx,
  };
}

/** Formats the visible label of a dimension entity with precision, prefix and suffix. */
export function formatDimensionLabel(
  measuredPx: number,
  measureUnit: MeasureUnit,
  metersPerPx: number,
  ent?: Partial<CadEntity>,
  defaultPrecision = 2,
  showUnitSuffix = true
): string {
  const auto = ent?.dimAutoText !== false;
  if (!auto && ent?.text && ent.text.trim().length > 0) {
    return ent.text;
  }
  const precision = ent?.dimPrecision ?? defaultPrecision;
  const factor = measureUnit === 'm' ? 1 : measureUnit === 'cm' ? 100 : 1000;
  const val = measuredPx * metersPerPx * factor;
  const baseNum = Number.isFinite(val)
    ? val.toFixed(precision)
    : formatLength(measuredPx, measureUnit, metersPerPx);
  const unit = showUnitSuffix ? ` ${measureUnit}` : '';
  const prefix = ent?.dimPrefix ?? '';
  const suffix = ent?.dimSuffix ?? '';
  return `${prefix}${baseNum}${unit}${suffix}`;
}
