import {
  DEFAULT_LAYERS,
  type CadEntity,
  type CadLayer,
  type CadLayout,
  type CadModelTransform,
  type CadViewport,
  type MeasureUnit,
  type NetPlan,
  type Point2D,
} from '../types/net';
import {aciIndexToHex, ensureVisibleOnDarkRgb} from '../utils/dwgAciPalette';
import {computeDimOffsetFromPoint} from '../utils/dimGeometry';
import {DEFAULT_CAD_METERS_PER_PX} from '../utils/units';

export interface DwgWorkerRequest {
  buffer: ArrayBuffer;
  fileName: string;
  wasmUrl: string;
  maxEntities?: number;
}

export type DwgWorkerResponse =
  | {type: 'progress'; percent: number; message: string}
  | {
      type: 'done';
      plan: NetPlan;
      entityCount: number;
      layerCount: number;
      layoutCount: number;
      blockExpandedCount: number;
      externalImageCount: number;
      dimensionBlockCount: number;
      viewportCount: number;
      format: 'DWG' | 'DXF';
      version?: string;
      unitLabel: string;
      truncated: boolean;
    }
  | {type: 'error'; message: string};

function aciOrRgbToHex(
  colorIndex: number | undefined,
  rgb24: number | undefined,
  layerHex: string,
  isLayerEntry = false
): string {
  const idx = typeof colorIndex === 'number' ? Math.abs(colorIndex) : 256;

  // IMPORTANT: LibreDWG's converter initializes LAYER.color to 0xffffff even for ACI layers!
  // For LAYER entries, only treat rgb24 as TrueColor when colorIndex is not a valid ACI (1..255)
  // or when rgb24 differs from the 0xffffff default sentinel.
  if (typeof rgb24 === 'number' && rgb24 >= 0 && rgb24 <= 0xffffff) {
    const isValidTrueColor = isLayerEntry
      ? idx === 256 || rgb24 !== 0xffffff
      : true;
    if (isValidTrueColor && !(isLayerEntry && idx >= 1 && idx <= 255 && rgb24 === 0xffffff)) {
      if (!(rgb24 === 0 && (idx === 0 || idx === 256))) {
        const r = (rgb24 >> 16) & 0xff;
        const g = (rgb24 >> 8) & 0xff;
        const b = rgb24 & 0xff;
        return ensureVisibleOnDarkRgb(r, g, b);
      }
    }
  }

  if (idx === 256 || idx === 0) return layerHex;
  if (idx >= 1 && idx <= 255) return aciIndexToHex(idx);
  return layerHex;
}

function cleanCadText(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/\\U\+([0-9a-fA-F]{4})/g, (_, hex: string) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCharCode(code) : '';
    })
    .replace(/\\\\/g, '\u0000')
    .replace(/\\P/gi, '\n')
    .replace(/\\~/g, ' ')
    .replace(/\\S([^;^#]*)[\^#/]([^;]*);/g, '$1/$2')
    .replace(/\\A\d+;/gi, '')
    .replace(/\\[fFhHwWcCtTqQoOlLpP][^;]*;/g, '')
    .replace(/\\[a-zA-Z]+;/g, '')
    .replace(/\\[lLoOkK]/g, '')
    .replace(/[{}]/g, '')
    .replace(/%%[cC]/g, 'Ø')
    .replace(/%%[dD]/g, '°')
    .replace(/%%[pP]/g, '±')
    .replace(/%%[uUoO]/g, '')
    .replace(/%%(\d{3})/g, (_, dec: string) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) && code >= 32 ? String.fromCharCode(code) : '';
    })
    .replace(/\u0000/g, '\\')
    .trim();
}

function mapLineStyle(
  lineType?: string,
  ltypePatternMap?: Map<string, CadEntity['lineStyle']>
): CadEntity['lineStyle'] {
  if (!lineType) return 'solid';
  const up = lineType.toUpperCase().trim();
  if (!up || up === 'BYLAYER' || up === 'BYBLOCK' || up === 'CONTINUOUS' || up === 'CONTINUA') {
    return 'solid';
  }
  const fromTable = ltypePatternMap?.get(up);
  if (fromTable && fromTable !== 'solid') return fromTable;
  if (up.includes('CENTER') || up.includes('CENTRO') || up.includes('EJE')) return 'center';
  if (up.includes('DASHDOT') || up.includes('TRAZO') || up.includes('PHANTOM')) return 'dashdot';
  if (
    up.includes('DASH') ||
    up.includes('HIDDEN') ||
    up.includes('OCULT') ||
    up.includes('SEGMENT') ||
    up.includes('ACAD_ISO02') ||
    up.includes('ACAD_ISO03')
  ) {
    return 'dashed';
  }
  if (up.includes('DOT') || up.includes('PUNT') || up.includes('ACAD_ISO07')) return 'dotted';
  return fromTable ?? 'solid';
}

function classifyLTypePattern(elements?: Array<{elementLength?: number}>): CadEntity['lineStyle'] {
  if (!Array.isArray(elements) || elements.length < 2) return 'solid';
  let dots = 0;
  let dashes = 0;
  let gaps = 0;
  for (const el of elements) {
    const len = typeof el?.elementLength === 'number' ? el.elementLength : 0;
    if (len < 0) gaps++;
    else if (len === 0) dots++;
    else dashes++;
  }
  if (gaps === 0) return 'solid';
  if (dots > 0 && dashes === 0) return 'dotted';
  if (dots > 0 && dashes > 0) return 'dashdot';
  if (dashes >= 2 && gaps >= 2) return 'center';
  if (dashes >= 1) return 'dashed';
  return 'solid';
}

function mapLineWeight(rawLw: number | undefined, fallback = 0.9): number {
  if (typeof rawLw !== 'number' || !Number.isFinite(rawLw) || rawLw <= 0) return fallback;
  const mm = rawLw / 100;
  if (mm <= 0.13) return 0.7;
  if (mm <= 0.25) return 0.9;
  if (mm <= 0.4) return 1.2;
  if (mm <= 0.7) return 1.65;
  return 2.15;
}

type Mat2D = [number, number, number, number, number, number];
const IDENTITY: Mat2D = [1, 0, 0, 1, 0, 0];

function mulMat(m1: Mat2D, m2: Mat2D): Mat2D {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

function applyMat(m: Mat2D, p: Point2D): Point2D {
  return {
    x: m[0] * p.x + m[2] * p.y + m[4],
    y: m[1] * p.x + m[3] * p.y + m[5],
  };
}

function matScale(m: Mat2D): number {
  return Math.max(1e-6, (Math.hypot(m[0], m[1]) + Math.hypot(m[2], m[3])) / 2);
}

function matRotationRad(m: Mat2D): number {
  return Math.atan2(m[1], m[0]);
}

function toFinitePt(p: unknown): Point2D | null {
  if (!p || typeof p !== 'object') return null;
  const rec = p as {x?: number; y?: number};
  if (typeof rec.x !== 'number' || typeof rec.y !== 'number') return null;
  if (!Number.isFinite(rec.x) || !Number.isFinite(rec.y)) return null;
  return {x: rec.x, y: rec.y};
}

function isOcsFlipped(ent: Record<string, unknown>): boolean {
  const ext = ent.extrusionDirection as {z?: number} | undefined;
  return typeof ext?.z === 'number' && ext.z < -0.5;
}

function flipXPt(p: Point2D, flip: boolean): Point2D {
  return flip ? {x: -p.x, y: p.y} : p;
}

/**
 * Rational homogeneous De Boor B-Spline evaluator (NURBS) for 1:1 AutoCAD SPLINE curves.
 */
function evaluateBSpline2D(
  tNorm: number,
  degree: number,
  points: Point2D[],
  knots: number[],
  weights: number[]
): Point2D {
  const n = points.length;
  const lo = knots[degree];
  const hi = knots[knots.length - 1 - degree];
  const t = Math.max(lo, Math.min(hi, tNorm * (hi - lo) + lo));
  let s = degree;
  const maxSpan = knots.length - 1 - degree;
  for (; s < maxSpan; s++) {
    if (t >= knots[s] && t <= knots[s + 1]) break;
  }

  const vx = new Float64Array(n);
  const vy = new Float64Array(n);
  const vw = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const w = weights[i];
    vx[i] = points[i].x * w;
    vy[i] = points[i].y * w;
    vw[i] = w;
  }

  for (let l = 1; l <= degree + 1; l++) {
    for (let i = s; i > s - degree - 1 + l; i--) {
      const denom = knots[i + degree + 1 - l] - knots[i];
      const alpha = denom === 0 ? 0 : (t - knots[i]) / denom;
      const inv = 1 - alpha;
      vx[i] = inv * vx[i - 1] + alpha * vx[i];
      vy[i] = inv * vy[i - 1] + alpha * vy[i];
      vw[i] = inv * vw[i - 1] + alpha * vw[i];
    }
  }

  const wOut = vw[s] || 1;
  return {x: vx[s] / wOut, y: vy[s] / wOut};
}

function sampleSplineCurve(
  rawControlPts: unknown,
  rawKnots: unknown,
  rawWeights: unknown,
  rawDegree: unknown,
  rawFitPts: unknown
): Point2D[] {
  const cps: Point2D[] = [];
  const cpWeights: number[] = [];
  if (Array.isArray(rawControlPts)) {
    for (const cp of rawControlPts) {
      const p = toFinitePt(cp);
      if (p) {
        cps.push(p);
        const w = (cp as {w?: number}).w;
        cpWeights.push(typeof w === 'number' && Number.isFinite(w) && w > 0 ? w : 1);
      }
    }
  }

  const deg = typeof rawDegree === 'number' && rawDegree >= 1 ? Math.round(rawDegree) : 3;
  if (cps.length >= deg + 1 && deg >= 1) {
    const knotsArr = Array.isArray(rawKnots)
      ? rawKnots.filter((k): k is number => typeof k === 'number' && Number.isFinite(k))
      : [];
    const expectedKnots = cps.length + deg + 1;
    let knots: number[] | null = null;
    if (knotsArr.length === expectedKnots) {
      knots = knotsArr;
    } else if (knotsArr.length === 0) {
      // Uniform clamped knot vector fallback
      knots = [];
      for (let i = 0; i < expectedKnots; i++) {
        if (i <= deg) knots.push(0);
        else if (i >= expectedKnots - 1 - deg) knots.push(1);
        else knots.push((i - deg) / (expectedKnots - 1 - 2 * deg));
      }
    }

    if (knots && knots[knots.length - 1 - deg] > knots[deg]) {
      let weights = cpWeights;
      if (Array.isArray(rawWeights) && rawWeights.length === cps.length) {
        weights = rawWeights.map((w) => (typeof w === 'number' && Number.isFinite(w) && w > 0 ? w : 1));
      }
      const steps = Math.max(12, Math.min(96, cps.length * 8));
      const out: Point2D[] = [];
      for (let i = 0; i <= steps; i++) {
        const pt = evaluateBSpline2D(i / steps, deg, cps, knots, weights);
        if (Number.isFinite(pt.x) && Number.isFinite(pt.y)) out.push(pt);
      }
      if (out.length >= 2) return out;
    }
  }

  // Fallback to fitPoints or controlPoints directly
  const fallbackSrc =
    Array.isArray(rawFitPts) && rawFitPts.length >= 2
      ? rawFitPts
      : Array.isArray(rawControlPts)
        ? rawControlPts
        : [];
  const fallback: Point2D[] = [];
  for (const fp of fallbackSrc) {
    const p = toFinitePt(fp);
    if (p) fallback.push(p);
  }
  return fallback;
}

/**
 * Generates crisp filled quad ribbon polygons for wide AutoCAD polyline segments
 * (e.g. thick yellow section cut markers A-A / B-B / C-C, wide walls, tapered arrows).
 */
function buildWideSegmentRibbons(
  segPts: Point2D[],
  startWidth: number,
  endWidth: number
): Point2D[][] {
  if (segPts.length < 2 || (startWidth <= 0 && endWidth <= 0)) return [];
  const totalLen = segPts.reduce((acc, p, i) => {
    if (i === 0) return 0;
    return acc + Math.hypot(p.x - segPts[i - 1].x, p.y - segPts[i - 1].y);
  }, 0);
  if (totalLen < 1e-6) return [];

  const leftSide: Point2D[] = [];
  const rightSide: Point2D[] = [];
  let accum = 0;
  for (let i = 0; i < segPts.length; i++) {
    if (i > 0) {
      accum += Math.hypot(segPts[i].x - segPts[i - 1].x, segPts[i].y - segPts[i - 1].y);
    }
    const t = accum / totalLen;
    const hw = Math.max(0, (startWidth + (endWidth - startWidth) * t) / 2);
    const prev = segPts[Math.max(0, i - 1)];
    const next = segPts[Math.min(segPts.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    leftSide.push({x: segPts[i].x + nx * hw, y: segPts[i].y + ny * hw});
    rightSide.push({x: segPts[i].x - nx * hw, y: segPts[i].y - ny * hw});
  }
  return [[...leftSide, ...rightSide.reverse()]];
}

function expandBulgeSegment(p1: Point2D, p2: Point2D, bulge: number): Point2D[] {
  if (!bulge || Math.abs(bulge) < 1e-4) return [p2];
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const d = Math.hypot(dx, dy);
  if (d < 1e-6) return [p2];
  const theta = 4 * Math.atan(bulge);
  const sinHalf = Math.sin(theta / 2);
  if (Math.abs(sinHalf) < 1e-6) return [p2];
  const r = Math.abs(d / (2 * sinHalf));
  const h = (d / 2) * ((1 - bulge * bulge) / (2 * bulge));
  const mx = (p1.x + p2.x) / 2;
  const my = (p1.y + p2.y) / 2;
  const nx = -dy / d;
  const ny = dx / d;
  const cx = mx + nx * h;
  const cy = my + ny * h;
  const a1 = Math.atan2(p1.y - cy, p1.x - cx);
  const steps = Math.max(4, Math.min(18, Math.ceil(Math.abs(theta) / 0.35)));
  const out: Point2D[] = [];
  for (let i = 1; i <= steps; i++) {
    const a = a1 + (theta * i) / steps;
    out.push({x: cx + r * Math.cos(a), y: cy + r * Math.sin(a)});
  }
  return out;
}

function sampleArcPoints(
  center: Point2D,
  radius: number,
  startAngle: number,
  endAngle: number,
  isCCW = true,
  minSteps = 6,
  maxSteps = 24
): Point2D[] {
  if (radius <= 0 || !Number.isFinite(radius)) return [];
  let sweep = isCCW ? endAngle - startAngle : startAngle - endAngle;
  while (sweep <= 0) sweep += Math.PI * 2;
  if (sweep > Math.PI * 2 + 1e-3) sweep = Math.PI * 2;
  const steps = Math.max(minSteps, Math.min(maxSteps, Math.ceil(sweep / 0.28)));
  const pts: Point2D[] = [];
  const dir = isCCW ? 1 : -1;
  for (let i = 0; i <= steps; i++) {
    const a = startAngle + dir * (sweep * i) / steps;
    pts.push({x: center.x + radius * Math.cos(a), y: center.y + radius * Math.sin(a)});
  }
  return pts;
}

function sampleEllipsePoints(
  center: Point2D,
  maj: Point2D,
  ratio: number,
  startAngle: number,
  endAngle: number,
  isCCW = true,
  steps = 20
): Point2D[] {
  const rx = Math.hypot(maj.x, maj.y);
  const ry = rx * Math.abs(ratio);
  if (rx <= 0 || ry <= 0 || !Number.isFinite(rx) || !Number.isFinite(ry)) return [];
  const rot = Math.atan2(maj.y, maj.x);
  const cosR = Math.cos(rot);
  const sinR = Math.sin(rot);
  let sweep = isCCW ? endAngle - startAngle : startAngle - endAngle;
  if (Math.abs(sweep) < 1e-5) sweep = Math.PI * 2;
  while (sweep <= 0) sweep += Math.PI * 2;
  const isFull = sweep >= Math.PI * 1.98;
  const count = Math.max(8, Math.min(32, steps));
  const dir = isCCW ? 1 : -1;
  const pts: Point2D[] = [];
  for (let i = 0; i <= (isFull ? count - 1 : count); i++) {
    const t = startAngle + dir * (sweep * i) / count;
    const lx = rx * Math.cos(t);
    const ly = ry * Math.sin(t);
    pts.push({
      x: center.x + lx * cosR - ly * sinR,
      y: center.y + lx * sinR + ly * cosR,
    });
  }
  return pts;
}

function insunitsToMeters(
  insunits: number | undefined
): {metersPerUnit: number; unit: MeasureUnit; label: string} | null {
  switch (insunits) {
    case 1:
      return {metersPerUnit: 0.0254, unit: 'cm', label: 'Pulgadas (in)'};
    case 2:
      return {metersPerUnit: 0.3048, unit: 'm', label: 'Pies (ft)'};
    case 4:
      return {metersPerUnit: 0.001, unit: 'mm', label: 'Milímetros (mm)'};
    case 5:
      return {metersPerUnit: 0.01, unit: 'cm', label: 'Centímetros (cm)'};
    case 6:
      return {metersPerUnit: 1, unit: 'm', label: 'Metros (m)'};
    case 7:
      return {metersPerUnit: 1000, unit: 'm', label: 'Kilómetros (km)'};
    case 14:
      return {metersPerUnit: 0.1, unit: 'm', label: 'Decímetros (dm)'};
    default:
      return null;
  }
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const idx = (sorted.length - 1) * q;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

let cachedLibreDwg: Awaited<
  ReturnType<typeof import('@mlightcad/libredwg-web').LibreDwg.createByWasmInstance>
> | null = null;

async function fetchWasmWithProgress(
  url: string,
  onPct: (pct: number, msg: string) => void
): Promise<ArrayBuffer> {
  onPct(10, 'Descargando motor CAD (WASM)…');
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`No se encontró el motor CAD (${res.status}) en ${url}.`);
  }
  const total = Number(res.headers.get('content-length') || 0);
  if (!res.body || !total) {
    const ab = await res.arrayBuffer();
    onPct(42, 'Motor CAD listo.');
    return ab;
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  while (true) {
    const {done, value} = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      loaded += value.byteLength;
      const frac = Math.min(1, loaded / total);
      const pct = Math.round(10 + frac * 32);
      const mb = (loaded / (1024 * 1024)).toFixed(1);
      const totMb = (total / (1024 * 1024)).toFixed(1);
      onPct(pct, `Descargando motor CAD (${mb} / ${totMb} MB)…`);
    }
  }
  const merged = new Uint8Array(loaded);
  let offset = 0;
  for (const ch of chunks) {
    merged.set(ch, offset);
    offset += ch.byteLength;
  }
  return merged.buffer;
}

async function getLibreDwgInstance(
  wasmUrl: string,
  onPct: (pct: number, msg: string) => void
) {
  if (cachedLibreDwg) {
    onPct(44, 'Motor CAD en caché listo.');
    return cachedLibreDwg;
  }
  const mod = await import('@mlightcad/libredwg-web');
  const wasmBinary = await fetchWasmWithProgress(wasmUrl, onPct);
  onPct(46, 'Iniciando decodificador WebAssembly…');
  const wasmInstance = await mod.createModule({wasmBinary});
  cachedLibreDwg = mod.LibreDwg.createByWasmInstance(wasmInstance);
  return cachedLibreDwg;
}

interface BlockEntry {
  basePoint: Point2D;
  entities: Array<Record<string, unknown>>;
}

interface RawPaperViewport {
  id: string;
  vcx: number;
  vcy: number;
  width: number;
  height: number;
  modelCenterX: number;
  modelCenterY: number;
  viewHeight: number;
  viewTwistRad: number;
  frozenLayerIds?: string[];
}

interface SpaceBuildResult {
  entities: CadEntity[];
  viewports: CadViewport[];
  modelTransform?: CadModelTransform;
  sheetBounds?: {x: number; y: number; w: number; h: number};
  metersPerPx: number;
  measureUnit: MeasureUnit;
  unitLabel: string;
  blockExpandedCount: number;
  externalImageCount: number;
  dimensionBlockCount: number;
  truncated: boolean;
  rawWidth: number;
  rawHeight: number;
}

function stitchHatchEdgesToLoops(rawLoops: Point2D[][]): Point2D[][] {
  if (rawLoops.length === 0) return [];
  const tol = 1e-2;
  const distSq = (a: Point2D, b: Point2D) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
  const tolSq = tol * tol;
  const stitched: Point2D[][] = [];
  let current: Point2D[] = [];

  for (const seg of rawLoops) {
    if (seg.length < 2) continue;
    if (current.length === 0) {
      current = [...seg];
      continue;
    }
    const end = current[current.length - 1];
    const start = seg[0];
    if (distSq(end, start) <= tolSq) {
      current.push(...seg.slice(1));
    } else if (distSq(end, seg[seg.length - 1]) <= tolSq) {
      const rev = [...seg].reverse();
      current.push(...rev.slice(1));
    } else {
      stitched.push(current);
      current = [...seg];
    }
  }
  if (current.length > 0) stitched.push(current);
  return stitched;
}

interface LayerStyleMeta {
  lineStyle: CadEntity['lineStyle'];
  lineweight: number;
}

interface DimStyleMeta {
  txt: number;
  asz: number;
  scale: number;
  lfac: number;
  dec: number;
  exo: number;
  exe: number;
}

function generateHatchPatternLines(
  loops: Point2D[][],
  defLines: Array<Record<string, unknown>>,
  patternAngle: number,
  patternScale: number,
  maxLines = 260
): Array<[Point2D, Point2D]> {
  if (loops.length === 0) return [];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const lp of loops) {
    for (const p of lp) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
  }
  const span = Math.hypot(maxX - minX, maxY - minY);
  if (!Number.isFinite(span) || span < 1e-4) return [];
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  // Build normalized families: angle (rad) + spacing (perp distance)
  const families: Array<{angle: number; spacing: number; base: Point2D}> = [];
  if (defLines.length > 0) {
    for (const dl of defLines.slice(0, 6)) {
      const ang = typeof dl.angle === 'number' && Number.isFinite(dl.angle) ? dl.angle : patternAngle;
      const base = toFinitePt(dl.base) ?? {x: cx, y: cy};
      const off = toFinitePt(dl.offset);
      const nx = -Math.sin(ang);
      const ny = Math.cos(ang);
      let spacing = off ? Math.abs(off.x * nx + off.y * ny) : 0;
      if (spacing <= 1e-6 && off) spacing = Math.hypot(off.x, off.y);
      if (spacing <= 1e-6) continue;
      // Avoid microscopic sub-pixel hatch blowups
      if (spacing < span / 75) spacing = span / 48;
      if (spacing > span * 1.2) continue;
      families.push({angle: ang, spacing, base});
    }
  }
  if (families.length === 0) {
    const ang = Number.isFinite(patternAngle) ? patternAngle : Math.PI / 4;
    const baseSp = Math.max(span / 36, (Number.isFinite(patternScale) && patternScale > 0 ? patternScale : 1) * 0.5);
    const spacing = Math.min(span * 0.35, baseSp < span / 75 ? span / 40 : baseSp);
    families.push({angle: ang, spacing, base: {x: cx, y: cy}});
  }

  // Pre-flatten polygon edges
  const edges: Array<{x1: number; y1: number; x2: number; y2: number}> = [];
  for (const lp of loops) {
    if (lp.length < 3) continue;
    for (let i = 0; i < lp.length; i++) {
      const a = lp[i];
      const b = lp[(i + 1) % lp.length];
      if (Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.y - b.y) < 1e-9) continue;
      edges.push({x1: a.x, y1: a.y, x2: b.x, y2: b.y});
    }
  }
  if (edges.length < 3) return [];

  const out: Array<[Point2D, Point2D]> = [];
  const perFamilyCap = Math.max(24, Math.floor(maxLines / families.length));

  for (const fam of families) {
    if (out.length >= maxLines) break;
    const cos = Math.cos(fam.angle);
    const sin = Math.sin(fam.angle);
    const nx = -sin;
    const ny = cos;
    // Project bounding box corners onto normal
    const pMin = Math.min(
      (minX - fam.base.x) * nx + (minY - fam.base.y) * ny,
      (maxX - fam.base.x) * nx + (minY - fam.base.y) * ny,
      (minX - fam.base.x) * nx + (maxY - fam.base.y) * ny,
      (maxX - fam.base.x) * nx + (maxY - fam.base.y) * ny
    );
    const pMax = Math.max(
      (minX - fam.base.x) * nx + (minY - fam.base.y) * ny,
      (maxX - fam.base.x) * nx + (minY - fam.base.y) * ny,
      (minX - fam.base.x) * nx + (maxY - fam.base.y) * ny,
      (maxX - fam.base.x) * nx + (maxY - fam.base.y) * ny
    );
    const step = Math.max(fam.spacing, (pMax - pMin) / perFamilyCap);
    const startIdx = Math.ceil(pMin / step);
    const endIdx = Math.floor(pMax / step);

    for (let k = startIdx; k <= endIdx && out.length < maxLines; k++) {
      const d = k * step;
      const ts: number[] = [];
      for (let i = 0; i < edges.length; i++) {
        const e = edges[i];
        const d1 = (e.x1 - fam.base.x) * nx + (e.y1 - fam.base.y) * ny - d;
        const d2 = (e.x2 - fam.base.x) * nx + (e.y2 - fam.base.y) * ny - d;
        if ((d1 <= 0 && d2 > 0) || (d2 <= 0 && d1 > 0)) {
          const frac = d1 / (d1 - d2);
          const ix = e.x1 + (e.x2 - e.x1) * frac;
          const iy = e.y1 + (e.y2 - e.y1) * frac;
          ts.push((ix - fam.base.x) * cos + (iy - fam.base.y) * sin);
        }
      }
      if (ts.length < 2) continue;
      ts.sort((a, b) => a - b);
      for (let j = 0; j + 1 < ts.length && out.length < maxLines; j += 2) {
        const t1 = ts[j];
        const t2 = ts[j + 1];
        if (t2 - t1 < 1e-4) continue;
        out.push([
          {x: fam.base.x + nx * d + cos * t1, y: fam.base.y + ny * d + sin * t1},
          {x: fam.base.x + nx * d + cos * t2, y: fam.base.y + ny * d + sin * t2},
        ]);
      }
    }
  }
  return out;
}

function buildEntitiesFromList(
  rawList: Array<Record<string, unknown>>,
  opts: {
    resolveLayer: (name?: string) => CadLayer;
    layerMetaMap: Map<string, LayerStyleMeta>;
    layerHandleMap?: Map<string, string>;
    ltypePatternMap: Map<string, CadEntity['lineStyle']>;
    dimStyleMap: Map<string, DimStyleMeta>;
    blockMap: Map<string, BlockEntry>;
    blockMapUpper: Map<string, BlockEntry>;
    maxEntities: number;
    targetMaxPx: number;
    unitInfo: ReturnType<typeof insunitsToMeters>;
    prefix: string;
    skipPaperSpaceFlag?: boolean;
    extractViewports?: boolean;
    paperLimitBounds?: {minX: number; minY: number; maxX: number; maxY: number};
    onProgress?: (pct: number, msg: string) => void;
    pctStart?: number;
    pctEnd?: number;
  }
): SpaceBuildResult {
  const {
    resolveLayer,
    layerMetaMap,
    layerHandleMap,
    ltypePatternMap,
    dimStyleMap,
    blockMap,
    blockMapUpper,
    maxEntities,
    targetMaxPx,
    unitInfo,
    prefix,
    skipPaperSpaceFlag = false,
    extractViewports = false,
    paperLimitBounds,
    onProgress,
    pctStart = 68,
    pctEnd = 90,
  } = opts;

  const lookupBlock = (name: string): BlockEntry | undefined => {
    if (!name) return undefined;
    return blockMap.get(name) ?? blockMapUpper.get(name.toUpperCase());
  };

  const converted: CadEntity[] = [];
  const rawViewports: RawPaperViewport[] = [];
  const dimDefPoints = new Map<string, Point2D>();
  const dimStyleScaleMeta = new Map<string, {txt: number; asz: number; exo: number; exe: number}>();
  const emittedHandles = new Set<string>();
  const activeBlockStack = new Set<string>();
  let blockExpandedCount = 0;
  let externalImageCount = 0;
  let dimensionBlockCount = 0;
  let truncated = false;
  let seq = 1;
  const nid = (p: string) => `${prefix}-${p}-${seq++}`;

  const xs: number[] = [];
  const ys: number[] = [];
  const track = (p: Point2D) => {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
    xs.push(p.x);
    ys.push(p.y);
  };

  const emitTextEntity = (
    idPrefix: string,
    pos: Point2D,
    rawTxt: string,
    rawH: number,
    rotRad: number,
    color: string,
    layerId: string,
    align: CadEntity['align'] = 'left'
  ) => {
    const text = cleanCadText(rawTxt);
    if (!text) return;
    track(pos);
    converted.push({
      id: nid(idPrefix),
      type: 'text',
      color,
      strokeWidth: 1,
      layer: layerId,
      points: [pos],
      text,
      multiline: text.includes('\n'),
      fontSize: rawH > 0 && Number.isFinite(rawH) ? rawH : 1,
      rotation: (-rotRad * 180) / Math.PI,
      align,
    });
  };

  const processEntity = (
    ent: Record<string, unknown>,
    mat: Mat2D,
    parentLayer: CadLayer | null,
    parentColor: string | null,
    parentLineStyle: CadEntity['lineStyle'] | null,
    depth: number
  ) => {
    if (converted.length >= maxEntities) {
      truncated = true;
      return;
    }
    if (skipPaperSpaceFlag && depth === 0 && ent.isInPaperSpace) return;

    const handle = typeof ent.handle === 'string' && ent.handle ? ent.handle : '';
    const type = String(ent.type ?? '').toUpperCase();

    // Capture live AutoCAD Paper Space VIEWPORT windows (even if entity layer/visibility flag varies)
    if (type === 'VIEWPORT') {
      if (!extractViewports) return;
      const vpId = Number(ent.viewportId) || 0;
      const vpStatus = typeof ent.status === 'number' ? ent.status : 1;
      const vpFlags = typeof ent.statusBitFlags === 'number' ? ent.statusBitFlags : 0;
      // Skip viewportId 1 (the Paper Space canvas itself) and switched-off viewports
      if (vpId === 1 || vpStatus === 0 || (vpFlags & 131072) !== 0) return;

      const vc = toFinitePt(ent.viewportCenter);
      const w = typeof ent.width === 'number' && Number.isFinite(ent.width) ? ent.width : 0;
      const h = typeof ent.height === 'number' && Number.isFinite(ent.height) ? ent.height : 0;
      const viewH =
        typeof ent.viewHeight === 'number' && Number.isFinite(ent.viewHeight) ? ent.viewHeight : 0;
      if (!vc || w <= 1e-4 || h <= 1e-4 || viewH <= 1e-4) return;

      const target = toFinitePt(ent.targetPoint) ?? {x: 0, y: 0};
      const disp = toFinitePt(ent.displayCenter) ?? {x: 0, y: 0};
      const twist =
        typeof ent.viewTwistAngle === 'number' && Number.isFinite(ent.viewTwistAngle)
          ? ent.viewTwistAngle
          : 0;
      // Rotate displayCenter by -twist to recover WCS offset from targetPoint
      const cosT = Math.cos(-twist);
      const sinT = Math.sin(-twist);
      const modelCenterX = target.x + disp.x * cosT - disp.y * sinT;
      const modelCenterY = target.y + disp.x * sinT + disp.y * cosT;

      const frozenHandles = Array.isArray(ent.frozenLayerIds) ? ent.frozenLayerIds : [];
      const frozenLayerIds =
        layerHandleMap && frozenHandles.length > 0
          ? frozenHandles
              .map((fh) => layerHandleMap.get(String(fh).toUpperCase()))
              .filter((id): id is string => Boolean(id))
          : undefined;

      track({x: vc.x - w / 2, y: vc.y - h / 2});
      track({x: vc.x + w / 2, y: vc.y + h / 2});

      rawViewports.push({
        id: nid('vp'),
        vcx: vc.x,
        vcy: vc.y,
        width: w,
        height: h,
        modelCenterX,
        modelCenterY,
        viewHeight: viewH,
        viewTwistRad: twist,
        frozenLayerIds: frozenLayerIds && frozenLayerIds.length > 0 ? frozenLayerIds : undefined,
      });
      return;
    }

    if (ent.isVisible === false) return;

    // Prevent double-emitting top-level ATTRIBs (LibreDWG converter pushes them into db.entities too)
    if (depth === 0 && handle && (type === 'ATTRIB' || type === 'ATTDEF')) {
      if (emittedHandles.has(handle)) return;
      emittedHandles.add(handle);
    }

    const rawLayerName = typeof ent.layer === 'string' ? ent.layer : undefined;
    const layer =
      parentLayer && (!rawLayerName || rawLayerName === '0')
        ? parentLayer
        : resolveLayer(rawLayerName);

    const cIdx = typeof ent.colorIndex === 'number' ? Math.abs(ent.colorIndex) : 256;
    const color =
      cIdx === 0 && parentColor
        ? parentColor
        : aciOrRgbToHex(
            typeof ent.colorIndex === 'number' ? ent.colorIndex : undefined,
            typeof ent.color === 'number' ? ent.color : undefined,
            layer.color,
            false
          );

    const rawLt = typeof ent.lineType === 'string' ? ent.lineType.toUpperCase() : '';
    const layerMeta = layerMetaMap.get(layer.id);
    const lineStyle =
      rawLt === 'BYBLOCK' && parentLineStyle
        ? parentLineStyle
        : !rawLt || rawLt === 'BYLAYER'
          ? (layerMeta?.lineStyle ?? 'solid')
          : mapLineStyle(
              typeof ent.lineType === 'string' ? ent.lineType : undefined,
              ltypePatternMap
            );
    const rawLw = typeof ent.lineweight === 'number' ? ent.lineweight : -1;
    const lw =
      rawLw === -1 || !Number.isFinite(rawLw)
        ? (layerMeta?.lineweight ?? 0.9)
        : rawLw < 0
          ? 0.9
          : mapLineWeight(rawLw, layerMeta?.lineweight ?? 0.9);
    const flipX = isOcsFlipped(ent);

    if (type === 'INSERT') {
      if (depth >= 12) return;
      const bName = typeof ent.name === 'string' ? ent.name : '';
      const blk = lookupBlock(bName);
      if (!blk) return;
      const upperKey = bName.toUpperCase();
      if (activeBlockStack.has(upperKey)) return; // Cycle guard

      const insPtRaw = toFinitePt(ent.insertionPoint);
      if (!insPtRaw) return;
      const insPt = flipXPt(insPtRaw, flipX);
      const sxRaw =
        typeof ent.xScale === 'number' && Number.isFinite(ent.xScale) && ent.xScale !== 0
          ? ent.xScale
          : 1;
      const sx = flipX ? -sxRaw : sxRaw;
      const sy =
        typeof ent.yScale === 'number' && Number.isFinite(ent.yScale) && ent.yScale !== 0
          ? ent.yScale
          : 1;
      const rotRaw = typeof ent.rotation === 'number' && Number.isFinite(ent.rotation) ? ent.rotation : 0;
      const rot = flipX ? -rotRaw : rotRaw;
      const cols = Math.max(1, Math.min(100, Number(ent.columnCount) || 1));
      const rows = Math.max(1, Math.min(100, Number(ent.rowCount) || 1));
      const colSp = Number(ent.columnSpacing) || 0;
      const rowSp = Number(ent.rowSpacing) || 0;
      const cos = Math.cos(rot);
      const sin = Math.sin(rot);

      activeBlockStack.add(upperKey);
      try {
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            if (converted.length >= maxEntities) {
              truncated = true;
              return;
            }
            const ox = c * colSp * (flipX ? -1 : 1);
            const oy = r * rowSp;
            const px = insPt.x + ox * cos - oy * sin;
            const py = insPt.y + ox * sin + oy * cos;
            const tx = px - (blk.basePoint.x * sx * cos - blk.basePoint.y * sy * sin);
            const ty = py - (blk.basePoint.x * sx * sin + blk.basePoint.y * sy * cos);
            const localMat: Mat2D = [sx * cos, sx * sin, -sy * sin, sy * cos, tx, ty];
            const nextMat = mulMat(mat, localMat);
            blockExpandedCount++;
            for (const sub of blk.entities) {
              if (converted.length >= maxEntities) {
                truncated = true;
                return;
              }
              processEntity(sub, nextMat, layer, color, lineStyle, depth + 1);
            }
          }
        }
      } finally {
        activeBlockStack.delete(upperKey);
      }

      // Emit INSERT attribs for nested blocks (top-level attribs are already pushed to db.entities by LibreDWG)
      if (depth > 0 && Array.isArray(ent.attribs)) {
        for (const att of ent.attribs as Array<Record<string, unknown>>) {
          if (converted.length >= maxEntities) {
            truncated = true;
            return;
          }
          const ah = typeof att.handle === 'string' && att.handle ? att.handle : '';
          if (ah && emittedHandles.has(ah)) continue;
          if (ah) emittedHandles.add(ah);
          processEntity(att, mat, layer, color, lineStyle, depth + 1);
        }
      }
      return;
    }

    if (type === 'LINE') {
      const p1r = toFinitePt(ent.startPoint);
      const p2r = toFinitePt(ent.endPoint);
      if (p1r && p2r) {
        const p1 = applyMat(mat, p1r);
        const p2 = applyMat(mat, p2r);
        track(p1);
        track(p2);
        converted.push({
          id: nid('ln'),
          type: 'line',
          color,
          strokeWidth: lw,
          lineStyle,
          layer: layer.id,
          points: [p1, p2],
        });
      }
    } else if (
      type === 'LWPOLYLINE' ||
      type === 'POLYLINE2D' ||
      type === 'POLYLINE3D' ||
      type === 'POLYLINE'
    ) {
      const verts = (Array.isArray(ent.vertices) ? ent.vertices : []) as Array<
        Record<string, unknown>
      >;
      if (verts.length < 2) return;
      const flag = typeof ent.flag === 'number' ? ent.flag : 0;
      const closed = (flag & 1) === 1;
      const constW =
        typeof ent.constantWidth === 'number' && Number.isFinite(ent.constantWidth) && ent.constantWidth > 0
          ? ent.constantWidth
          : 0;
      const isOcsPoly = type === 'LWPOLYLINE' || type === 'POLYLINE2D';
      const applyFlip = isOcsPoly && flipX;
      let hasWide = constW > 0;
      if (!hasWide) {
        for (const v of verts) {
          if (
            (typeof v.startWidth === 'number' && v.startWidth > 0) ||
            (typeof v.endWidth === 'number' && v.endWidth > 0)
          ) {
            hasWide = true;
            break;
          }
        }
      }

      if (hasWide && verts.length <= 400) {
        let emittedRibbon = false;
        for (let i = 0; i < verts.length; i++) {
          if (converted.length >= maxEntities) {
            truncated = true;
            break;
          }
          const isLast = i === verts.length - 1;
          if (isLast && !closed) break;
          const v = verts[i];
          const nv = verts[(i + 1) % verts.length];
          const pt = toFinitePt(v) ?? toFinitePt(v.point);
          const npt = toFinitePt(nv) ?? toFinitePt(nv?.point);
          if (!pt || !npt) continue;
          const sw =
            typeof v.startWidth === 'number' && v.startWidth >= 0 && v.startWidth > 0
              ? v.startWidth
              : constW;
          const ew =
            typeof v.endWidth === 'number' && v.endWidth >= 0 && v.endWidth > 0
              ? v.endWidth
              : constW;
          const bulge = typeof v.bulge === 'number' ? v.bulge : 0;
          const segPts =
            bulge && Math.abs(bulge) > 1e-4
              ? [pt, ...expandBulgeSegment(pt, npt, bulge)]
              : [pt, npt];
          if (sw > 0 || ew > 0) {
            const ribbons = buildWideSegmentRibbons(segPts, sw, ew);
            for (const rib of ribbons) {
              const pts = rib.map((p) => {
                const tp = applyMat(mat, flipXPt(p, applyFlip));
                track(tp);
                return tp;
              });
              converted.push({
                id: nid('plw'),
                type: 'polyline',
                color,
                strokeWidth: 0,
                layer: layer.id,
                points: pts,
                closed: true,
                fillColor: color,
                fillOpacity: 1,
              });
              emittedRibbon = true;
            }
          } else {
            const pts = segPts.map((p) => {
              const tp = applyMat(mat, flipXPt(p, applyFlip));
              track(tp);
              return tp;
            });
            converted.push({
              id: nid('pl'),
              type: 'polyline',
              color,
              strokeWidth: lw,
              lineStyle,
              layer: layer.id,
              points: pts,
              closed: false,
            });
            emittedRibbon = true;
          }
        }
        if (emittedRibbon) return;
      }

      const rawPts: Point2D[] = [];
      for (let i = 0; i < verts.length; i++) {
        const v = verts[i];
        const pt = toFinitePt(v) ?? toFinitePt(v.point);
        if (!pt) continue;
        if (rawPts.length === 0) rawPts.push(pt);
        const isLast = i === verts.length - 1;
        if (isLast && !closed) break;
        const nv = verts[(i + 1) % verts.length];
        const npt = toFinitePt(nv) ?? toFinitePt(nv?.point);
        if (!npt) continue;
        const bulge = typeof v.bulge === 'number' ? v.bulge : 0;
        if (bulge && Math.abs(bulge) > 1e-4) {
          rawPts.push(...expandBulgeSegment(pt, npt, bulge));
        } else if (!isLast) {
          rawPts.push(npt);
        }
      }
      if (rawPts.length >= 2) {
        const pts = rawPts.map((p) => {
          const tp = applyMat(mat, flipXPt(p, applyFlip));
          track(tp);
          return tp;
        });
        converted.push({
          id: nid('pl'),
          type: 'polyline',
          color,
          strokeWidth: lw,
          lineStyle,
          layer: layer.id,
          points: pts,
          closed,
        });
      }
    } else if (type === 'CIRCLE') {
      const cRaw = toFinitePt(ent.center);
      const rRaw = typeof ent.radius === 'number' ? ent.radius : 0;
      if (cRaw && rRaw > 0 && Number.isFinite(rRaw)) {
        const c = applyMat(mat, flipXPt(cRaw, flipX));
        const r = rRaw * matScale(mat);
        track({x: c.x - r, y: c.y - r});
        track({x: c.x + r, y: c.y + r});
        converted.push({
          id: nid('cir'),
          type: 'circle',
          color,
          strokeWidth: lw,
          lineStyle,
          layer: layer.id,
          points: [c, {x: c.x + r, y: c.y}],
        });
      }
    } else if (type === 'ARC') {
      const cRaw = toFinitePt(ent.center);
      const rRaw = typeof ent.radius === 'number' ? ent.radius : 0;
      const aStart = typeof ent.startAngle === 'number' ? ent.startAngle : 0;
      const aEnd = typeof ent.endAngle === 'number' ? ent.endAngle : Math.PI;
      if (cRaw && rRaw > 0 && Number.isFinite(rRaw)) {
        const rawArc = sampleArcPoints(cRaw, rRaw, aStart, aEnd, true, 8, 32);
        if (rawArc.length >= 2) {
          const pts = rawArc.map((p) => {
            const tp = applyMat(mat, flipXPt(p, flipX));
            track(tp);
            return tp;
          });
          converted.push({
            id: nid('arc'),
            type: 'polyline',
            color,
            strokeWidth: lw,
            lineStyle,
            layer: layer.id,
            points: pts,
            closed: false,
          });
        }
      }
    } else if (type === 'ELLIPSE') {
      const cRaw = toFinitePt(ent.center);
      const maj = toFinitePt(ent.majorAxisEndPoint);
      const ratio = typeof ent.axisRatio === 'number' ? ent.axisRatio : 1;
      const aStart = typeof ent.startAngle === 'number' ? ent.startAngle : 0;
      const aEnd = typeof ent.endAngle === 'number' ? ent.endAngle : Math.PI * 2;
      if (cRaw && maj && Math.abs(ratio) > 1e-4) {
        const rawEl = sampleEllipsePoints(cRaw, maj, ratio, aStart, aEnd, true, 28);
        const isFull = Math.abs(aEnd - aStart) >= Math.PI * 1.98;
        if (rawEl.length >= 2) {
          const pts = rawEl.map((p) => {
            const tp = applyMat(mat, flipXPt(p, flipX));
            track(tp);
            return tp;
          });
          converted.push({
            id: nid('el'),
            type: 'polyline',
            color,
            strokeWidth: lw,
            lineStyle,
            layer: layer.id,
            points: pts,
            closed: isFull,
          });
        }
      }
    } else if (type === 'SPLINE') {
      const rawPts = sampleSplineCurve(
        ent.controlPoints,
        ent.knots,
        ent.weights,
        ent.degree,
        ent.fitPoints
      );
      const pts: Point2D[] = rawPts.map((p) => {
        const tp = applyMat(mat, p);
        track(tp);
        return tp;
      });
      if (pts.length >= 2) {
        const closed = ((typeof ent.flag === 'number' ? ent.flag : 0) & 1) === 1;
        converted.push({
          id: nid('spl'),
          type: 'polyline',
          color,
          strokeWidth: lw,
          lineStyle,
          layer: layer.id,
          points: pts,
          closed,
        });
      }
    } else if (type === 'POINT') {
      const pRaw = toFinitePt(ent.position);
      if (pRaw) {
        const p = applyMat(mat, pRaw);
        track(p);
        const sz = 0.08 * matScale(mat);
        converted.push({
          id: nid('ptx'),
          type: 'line',
          color,
          strokeWidth: Math.max(0.8, lw),
          layer: layer.id,
          points: [
            {x: p.x - sz, y: p.y},
            {x: p.x + sz, y: p.y},
          ],
        });
        converted.push({
          id: nid('pty'),
          type: 'line',
          color,
          strokeWidth: Math.max(0.8, lw),
          layer: layer.id,
          points: [
            {x: p.x, y: p.y - sz},
            {x: p.x, y: p.y + sz},
          ],
        });
      }
    } else if (type === 'RAY' || type === 'XLINE') {
      const base = toFinitePt(ent.firstPoint);
      const dir = toFinitePt(ent.unitDirection);
      if (base && dir && Math.hypot(dir.x, dir.y) > 1e-6) {
        const len = Math.hypot(dir.x, dir.y);
        const ux = dir.x / len;
        const uy = dir.y / len;
        const span = 500;
        const p1 = applyMat(
          mat,
          type === 'XLINE' ? {x: base.x - ux * span, y: base.y - uy * span} : base
        );
        const p2 = applyMat(mat, {x: base.x + ux * span, y: base.y + uy * span});
        track(applyMat(mat, base));
        converted.push({
          id: nid(type === 'RAY' ? 'ray' : 'xln'),
          type: 'line',
          color,
          strokeWidth: Math.max(0.5, lw * 0.7),
          lineStyle: 'dashed',
          layer: layer.id,
          points: [p1, p2],
        });
      }
    } else if (type === 'ACAD_TABLE') {
      const startPt = toFinitePt(ent.startPoint);
      const rowHeights = Array.isArray(ent.rowHeightArr)
        ? ent.rowHeightArr.map((v) => (typeof v === 'number' && v > 0 ? v : 4))
        : [];
      const colWidths = Array.isArray(ent.columnWidthArr)
        ? ent.columnWidthArr.map((v) => (typeof v === 'number' && v > 0 ? v : 18))
        : [];
      const rows = Math.min(200, Math.max(0, Number(ent.rowCount) || rowHeights.length));
      const cols = Math.min(60, Math.max(0, Number(ent.columnCount) || colWidths.length));
      const cells = Array.isArray(ent.cells)
        ? (ent.cells as Array<Record<string, unknown>>)
        : [];
      if (startPt && rows > 0 && cols > 0) {
        const dirVec = toFinitePt(ent.directionVector) ?? {x: 1, y: 0};
        const tRot = Math.atan2(dirVec.y, dirVec.x);
        const tCos = Math.cos(tRot);
        const tSin = Math.sin(tRot);
        const tableToMat = (lx: number, ly: number): Point2D => {
          const wx = startPt.x + lx * tCos - ly * tSin;
          const wy = startPt.y + lx * tSin + ly * tCos;
          const tp = applyMat(mat, {x: wx, y: wy});
          track(tp);
          return tp;
        };
        const yOffsets: number[] = [0];
        for (let r = 0; r < rows; r++) {
          yOffsets.push(yOffsets[r] - (rowHeights[r] ?? rowHeights[0] ?? 4));
        }
        const xOffsets: number[] = [0];
        for (let c = 0; c < cols; c++) {
          xOffsets.push(xOffsets[c] + (colWidths[c] ?? colWidths[0] ?? 18));
        }
        // Horizontal grid lines
        for (let r = 0; r <= rows && converted.length < maxEntities; r++) {
          converted.push({
            id: nid('tbh'),
            type: 'line',
            color,
            strokeWidth: Math.max(0.6, lw * 0.8),
            layer: layer.id,
            points: [tableToMat(0, yOffsets[r]), tableToMat(xOffsets[cols], yOffsets[r])],
          });
        }
        // Vertical grid lines
        for (let c = 0; c <= cols && converted.length < maxEntities; c++) {
          converted.push({
            id: nid('tbv'),
            type: 'line',
            color,
            strokeWidth: Math.max(0.6, lw * 0.8),
            layer: layer.id,
            points: [tableToMat(xOffsets[c], 0), tableToMat(xOffsets[c], yOffsets[rows])],
          });
        }
        // Cell texts
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            if (converted.length >= maxEntities) {
              truncated = true;
              break;
            }
            const cell = cells[r * cols + c];
            const rawCellTxt = typeof cell?.text === 'string' ? cell.text : '';
            if (!rawCellTxt) continue;
            const cx = (xOffsets[c] + xOffsets[c + 1]) / 2;
            const cy = (yOffsets[r] + yOffsets[r + 1]) / 2;
            const th =
              typeof cell?.textHeight === 'number' && cell.textHeight > 0
                ? cell.textHeight
                : Math.max(0.5, (rowHeights[r] ?? 4) * 0.45);
            const ap = typeof cell?.attachmentPoint === 'number' ? cell.attachmentPoint : 5;
            const align: CadEntity['align'] =
              ap === 1 || ap === 4 || ap === 7
                ? 'left'
                : ap === 3 || ap === 6 || ap === 9
                  ? 'right'
                  : 'center';
            const tx =
              align === 'left' ? xOffsets[c] + th * 0.4 : align === 'right' ? xOffsets[c + 1] - th * 0.4 : cx;
            emitTextEntity(
              'tbt',
              tableToMat(tx, cy - th * 0.35),
              rawCellTxt,
              th * matScale(mat),
              tRot + matRotationRad(mat),
              color,
              layer.id,
              align
            );
          }
        }
      }
    } else if (type === 'LEADER') {
      const verts = Array.isArray(ent.vertices) ? ent.vertices : [];
      const pts: Point2D[] = [];
      for (const v of verts) {
        const raw = toFinitePt(v);
        if (raw) {
          const tp = applyMat(mat, raw);
          pts.push(tp);
          track(tp);
        }
      }
      if (pts.length >= 2) {
        converted.push({
          id: nid('ldr'),
          type: 'polyline',
          color,
          strokeWidth: Math.max(0.75, lw),
          lineStyle,
          layer: layer.id,
          points: pts,
          closed: false,
        });
      }
    } else if (type === 'MULTILEADER') {
      const sections = Array.isArray(ent.leaderSections)
        ? (ent.leaderSections as Array<Record<string, unknown>>)
        : [];
      for (const sec of sections) {
        const lines = Array.isArray(sec.leaderLines)
          ? (sec.leaderLines as Array<Record<string, unknown>>)
          : [];
        for (const ll of lines) {
          const verts = Array.isArray(ll.vertices) ? ll.vertices : [];
          const pts: Point2D[] = [];
          for (const v of verts) {
            const raw = toFinitePt(v);
            if (raw) {
              const tp = applyMat(mat, raw);
              pts.push(tp);
              track(tp);
            }
          }
          if (pts.length >= 2) {
            converted.push({
              id: nid('mld'),
              type: 'polyline',
              color,
              strokeWidth: Math.max(0.75, lw),
              lineStyle,
              layer: layer.id,
              points: pts,
              closed: false,
            });
          }
        }
      }
      const txtContent = typeof ent.textContent === 'string' ? ent.textContent : '';
      const anchor = toFinitePt(ent.textAnchor) ?? toFinitePt(ent.contentBasePosition);
      if (anchor && txtContent) {
        const tDir = toFinitePt(ent.textDirection);
        const rotRad =
          (typeof ent.textRotation === 'number' && ent.textRotation !== 0
            ? ent.textRotation
            : tDir
              ? Math.atan2(tDir.y, tDir.x)
              : 0) + matRotationRad(mat);
        const h = typeof ent.textHeight === 'number' && ent.textHeight > 0 ? ent.textHeight : 1;
        emitTextEntity('mlt', applyMat(mat, anchor), txtContent, h * matScale(mat), rotRad, color, layer.id, 'left');
      }
    } else if (type === 'MLINE') {
      const verts = (Array.isArray(ent.vertices) ? ent.vertices : []) as Array<{vertex?: unknown}>;
      const pts: Point2D[] = [];
      for (const v of verts) {
        const raw = toFinitePt(v?.vertex);
        if (raw) {
          const tp = applyMat(mat, raw);
          pts.push(tp);
          track(tp);
        }
      }
      if (pts.length >= 2) {
        converted.push({
          id: nid('ml'),
          type: 'polyline',
          color,
          strokeWidth: lw,
          lineStyle,
          layer: layer.id,
          points: pts,
          closed: false,
        });
      }
    } else if (type === 'SOLID' || type === 'TRACE' || type === '3DFACE') {
      const pts: Point2D[] = [];
      const order = ['corner1', 'corner2', 'corner4', 'corner3'];
      for (const k of order) {
        const raw = toFinitePt(ent[k]);
        if (raw) {
          const tp = applyMat(mat, flipXPt(raw, flipX));
          pts.push(tp);
          track(tp);
        }
      }
      if (pts.length >= 3) {
        converted.push({
          id: nid('sol'),
          type: 'polyline',
          color,
          strokeWidth: type === '3DFACE' ? 0.5 : 0,
          layer: layer.id,
          points: pts,
          closed: true,
          fillColor: type === '3DFACE' ? undefined : color,
          fillOpacity: type === '3DFACE' ? undefined : 0.95,
        });
      }
    } else if (type === 'HATCH') {
      const paths = (Array.isArray(ent.boundaryPaths) ? ent.boundaryPaths : []) as Array<
        Record<string, unknown>
      >;
      const isSolid = ent.solidFill === 1;
      const defLines = Array.isArray(ent.definitionLines)
        ? (ent.definitionLines as Array<Record<string, unknown>>)
        : [];
      const patAngle = typeof ent.patternAngle === 'number' ? ent.patternAngle : Math.PI / 4;
      const patScale = typeof ent.patternScale === 'number' ? ent.patternScale : 1;
      const closedLoopsForPattern: Point2D[][] = [];

      for (const bp of paths) {
        if (converted.length >= maxEntities) {
          truncated = true;
          break;
        }
        if (Array.isArray(bp.vertices) && bp.vertices.length >= 3) {
          const verts = bp.vertices as Array<Record<string, unknown>>;
          const isClosedBp = bp.isClosed !== false;
          const rawPts: Point2D[] = [];
          for (let i = 0; i < verts.length; i++) {
            const v = verts[i];
            const pt = toFinitePt(v);
            if (!pt) continue;
            if (rawPts.length === 0) rawPts.push(pt);
            const isLast = i === verts.length - 1;
            if (isLast && !isClosedBp) break;
            const nv = verts[(i + 1) % verts.length];
            const npt = toFinitePt(nv);
            if (!npt) continue;
            const bulge = typeof v.bulge === 'number' ? v.bulge : 0;
            if (bulge && Math.abs(bulge) > 1e-4) {
              rawPts.push(...expandBulgeSegment(pt, npt, bulge));
            } else if (!isLast) {
              rawPts.push(npt);
            }
          }
          if (rawPts.length >= 3) {
            const pts = rawPts.map((p) => {
              const tp = applyMat(mat, flipXPt(p, flipX));
              track(tp);
              return tp;
            });
            if (isSolid) {
              converted.push({
                id: nid('ht'),
                type: 'polyline',
                color,
                strokeWidth: 0,
                layer: layer.id,
                points: pts,
                closed: true,
                fillColor: color,
                fillOpacity: 0.95,
              });
            } else {
              closedLoopsForPattern.push(pts);
              converted.push({
                id: nid('htb'),
                type: 'polyline',
                color,
                strokeWidth: 0.5,
                layer: layer.id,
                points: pts,
                closed: true,
              });
            }
          }
        } else if (Array.isArray(bp.edges) && bp.edges.length > 0) {
          const edgeSegs: Point2D[][] = [];
          for (const edge of bp.edges as Array<Record<string, unknown>>) {
            const et = edge.type;
            if (et === 1) {
              const s = toFinitePt(edge.start);
              const e = toFinitePt(edge.end);
              if (s && e) edgeSegs.push([s, e]);
            } else if (et === 2) {
              const c = toFinitePt(edge.center);
              const r = typeof edge.radius === 'number' ? edge.radius : 0;
              const a0 = typeof edge.startAngle === 'number' ? edge.startAngle : 0;
              const a1 = typeof edge.endAngle === 'number' ? edge.endAngle : Math.PI * 2;
              const ccw = edge.isCCW !== false;
              if (c && r > 0) {
                const arcPts = sampleArcPoints(c, r, a0, a1, ccw, 6, 20);
                if (arcPts.length >= 2) edgeSegs.push(arcPts);
              }
            } else if (et === 3) {
              const c = toFinitePt(edge.center);
              const maj = toFinitePt(edge.end);
              const ratio =
                typeof edge.lengthOfMinorAxis === 'number' ? edge.lengthOfMinorAxis : 1;
              const a0 = typeof edge.startAngle === 'number' ? edge.startAngle : 0;
              const a1 = typeof edge.endAngle === 'number' ? edge.endAngle : Math.PI * 2;
              const ccw = edge.isCCW !== false;
              if (c && maj && Math.abs(ratio) > 1e-4) {
                const elPts = sampleEllipsePoints(c, maj, ratio, a0, a1, ccw, 20);
                if (elPts.length >= 2) edgeSegs.push(elPts);
              }
            } else if (et === 4) {
              const splPts = sampleSplineCurve(
                edge.controlPoints,
                edge.knots,
                edge.weights,
                edge.degree,
                edge.fitDatum
              );
              if (splPts.length >= 2) edgeSegs.push(splPts);
            }
          }

          const loops = stitchHatchEdgesToLoops(edgeSegs);
          for (const lp of loops) {
            if (converted.length >= maxEntities) {
              truncated = true;
              break;
            }
            if (lp.length < 2) continue;
            const pts = lp.map((p) => {
              const tp = applyMat(mat, flipXPt(p, flipX));
              track(tp);
              return tp;
            });
            const isClosedLoop =
              pts.length >= 3 &&
              (isSolid ||
                Math.hypot(
                  pts[0].x - pts[pts.length - 1].x,
                  pts[0].y - pts[pts.length - 1].y
                ) < 1.5);
            if (isSolid && isClosedLoop) {
              converted.push({
                id: nid('hte'),
                type: 'polyline',
                color,
                strokeWidth: 0,
                layer: layer.id,
                points: pts,
                closed: true,
                fillColor: color,
                fillOpacity: 0.95,
              });
            } else {
              if (isClosedLoop) closedLoopsForPattern.push(pts);
              converted.push({
                id: nid('hte'),
                type: 'polyline',
                color,
                strokeWidth: 0.5,
                layer: layer.id,
                points: pts,
                closed: isClosedLoop,
              });
            }
          }
        }
      }

      // Generate real clipped AutoCAD hatch pattern lines (e.g. diagonal ANSI31 hatches!)
      if (!isSolid && closedLoopsForPattern.length > 0 && converted.length < maxEntities) {
        const sc = matScale(mat);
        const patLines = generateHatchPatternLines(
          closedLoopsForPattern,
          defLines,
          patAngle + matRotationRad(mat),
          patScale * sc,
          240
        );
        for (const [a, b] of patLines) {
          if (converted.length >= maxEntities) {
            truncated = true;
            break;
          }
          converted.push({
            id: nid('htl'),
            type: 'line',
            color,
            strokeWidth: 0.48,
            layer: layer.id,
            points: [a, b],
          });
        }
      }
    } else if (type === 'IMAGE') {
      const posRaw = toFinitePt(ent.position);
      const uVec = toFinitePt(ent.uPixel);
      const vVec = toFinitePt(ent.vPixel);
      const imgSz = toFinitePt(ent.imageSize);
      const clipPts = Array.isArray(ent.clippingBoundaryPath)
        ? (ent.clippingBoundaryPath as Array<unknown>)
        : [];

      let corners: Point2D[] = [];
      if (posRaw && uVec && vVec && imgSz && imgSz.x > 0 && imgSz.y > 0) {
        const wX = uVec.x * imgSz.x;
        const wY = uVec.y * imgSz.x;
        const hX = vVec.x * imgSz.y;
        const hY = vVec.y * imgSz.y;
        corners = [
          posRaw,
          {x: posRaw.x + wX, y: posRaw.y + wY},
          {x: posRaw.x + wX + hX, y: posRaw.y + wY + hY},
          {x: posRaw.x + hX, y: posRaw.y + hY},
        ];
      } else if (clipPts.length >= 3) {
        for (const cp of clipPts) {
          const p = toFinitePt(cp);
          if (p) corners.push(p);
        }
      }

      if (corners.length >= 3) {
        externalImageCount++;
        const mapped = corners.map((p) => {
          const tp = applyMat(mat, p);
          track(tp);
          return tp;
        });
        converted.push({
          id: nid('img'),
          type: 'polyline',
          color: '#64748b',
          strokeWidth: 1,
          lineStyle: 'dashed',
          layer: layer.id,
          points: mapped,
          closed: true,
          fillColor: '#1e293b',
          fillOpacity: 0.38,
        });
        if (mapped.length === 4) {
          // Subtle X marker inside external raster placeholder
          converted.push({
            id: nid('imgx1'),
            type: 'line',
            color: '#475569',
            strokeWidth: 0.65,
            lineStyle: 'dashed',
            layer: layer.id,
            points: [mapped[0], mapped[2]],
          });
          converted.push({
            id: nid('imgx2'),
            type: 'line',
            color: '#475569',
            strokeWidth: 0.65,
            lineStyle: 'dashed',
            layer: layer.id,
            points: [mapped[1], mapped[3]],
          });
          const cx = (mapped[0].x + mapped[1].x + mapped[2].x + mapped[3].x) / 4;
          const cy = (mapped[0].y + mapped[1].y + mapped[2].y + mapped[3].y) / 4;
          const span = Math.hypot(mapped[1].x - mapped[0].x, mapped[1].y - mapped[0].y);
          emitTextEntity(
            'imgt',
            {x: cx, y: cy},
            'Imagen externa (xref)',
            Math.max(1, span * 0.045),
            0,
            '#94a3b8',
            layer.id,
            'center'
          );
        }
      }
    } else if (type === 'WIPEOUT') {
      const posRaw = toFinitePt(ent.position);
      const uVec = toFinitePt(ent.uPixel);
      const vVec = toFinitePt(ent.vPixel);
      if (posRaw && uVec && vVec) {
        const corners = [
          posRaw,
          {x: posRaw.x + uVec.x, y: posRaw.y + uVec.y},
          {x: posRaw.x + uVec.x + vVec.x, y: posRaw.y + uVec.y + vVec.y},
          {x: posRaw.x + vVec.x, y: posRaw.y + vVec.y},
        ].map((p) => {
          const tp = applyMat(mat, p);
          track(tp);
          return tp;
        });
        converted.push({
          id: nid('wp'),
          type: 'polyline',
          color: '#0f172a',
          strokeWidth: 0.4,
          layer: layer.id,
          points: corners,
          closed: true,
          fillColor: '#000000',
          fillOpacity: 0.85,
        });
      }
    } else if (type === 'TEXT') {
      const startPt = toFinitePt(ent.startPoint);
      const endPt = toFinitePt(ent.endPoint);
      const halign = typeof ent.halign === 'number' ? ent.halign : 0;
      const valign = typeof ent.valign === 'number' ? ent.valign : 0;
      const useEndPt =
        (halign !== 0 || valign !== 0) &&
        endPt !== null &&
        !(Math.abs(endPt.x) < 1e-6 && Math.abs(endPt.y) < 1e-6 && startPt && Math.hypot(startPt.x, startPt.y) > 1);
      const posRaw = useEndPt ? endPt : (startPt ?? endPt);
      const rawTxt = typeof ent.text === 'string' ? ent.text : '';
      if (posRaw && rawTxt) {
        const align: CadEntity['align'] =
          halign === 1 || halign === 4 ? 'center' : halign === 2 ? 'right' : 'left';
        const rawH = typeof ent.textHeight === 'number' && ent.textHeight > 0 ? ent.textHeight : 1;
        const baseRot = typeof ent.rotation === 'number' ? ent.rotation : 0;
        const rotRad = (flipX ? -baseRot : baseRot) + matRotationRad(mat);
        // Apply vertical baseline offset so TOP/MIDDLE/BOTTOM texts match AutoCAD exactly
        const vOffsetLocal =
          valign === 3
            ? -rawH * 0.95
            : valign === 2 || halign === 4
              ? -rawH * 0.42
              : valign === 1
                ? rawH * 0.18
                : 0;
        const anchorLocal = flipXPt(posRaw, flipX);
        const adjustedLocal: Point2D = vOffsetLocal
          ? {
              x: anchorLocal.x - Math.sin(flipX ? -baseRot : baseRot) * vOffsetLocal,
              y: anchorLocal.y + Math.cos(flipX ? -baseRot : baseRot) * vOffsetLocal,
            }
          : anchorLocal;
        emitTextEntity(
          'txt',
          applyMat(mat, adjustedLocal),
          rawTxt,
          rawH * matScale(mat),
          rotRad,
          color,
          layer.id,
          align
        );
      }
    } else if (type === 'MTEXT') {
      const posRaw = toFinitePt(ent.insertionPoint) ?? toFinitePt(ent.startPoint);
      const rawTxt = typeof ent.text === 'string' ? ent.text : '';
      if (posRaw && rawTxt) {
        const attach = typeof ent.attachmentPoint === 'number' ? ent.attachmentPoint : 1;
        const align: CadEntity['align'] =
          attach === 2 || attach === 5 || attach === 8
            ? 'center'
            : attach === 3 || attach === 6 || attach === 9
              ? 'right'
              : 'left';
        const dir = toFinitePt(ent.direction);
        const baseRot =
          typeof ent.rotation === 'number' && ent.rotation !== 0
            ? ent.rotation
            : dir && (dir.x !== 0 || dir.y !== 0)
              ? Math.atan2(dir.y, dir.x)
              : 0;
        const rawH = typeof ent.textHeight === 'number' && ent.textHeight > 0 ? ent.textHeight : 1;
        const cleanLines = cleanCadText(rawTxt).split('\n').length;
        const lineStep = rawH * 1.35 * (typeof ent.lineSpacingFactor === 'number' && ent.lineSpacingFactor > 0.2 ? ent.lineSpacingFactor : 1);
        const totalBlockH = (cleanLines - 1) * lineStep + rawH;
        // Shift SVG baseline anchor vertically for Top (1..3), Middle (4..6), Bottom (7..9)
        const vOffsetLocal =
          attach <= 3
            ? -rawH * 0.9
            : attach <= 6
              ? totalBlockH * 0.5 - rawH * 0.85
              : (cleanLines - 1) * lineStep + rawH * 0.1;
        const adjustedLocal: Point2D = {
          x: posRaw.x - Math.sin(baseRot) * vOffsetLocal,
          y: posRaw.y + Math.cos(baseRot) * vOffsetLocal,
        };
        emitTextEntity(
          'mtx',
          applyMat(mat, adjustedLocal),
          rawTxt,
          rawH * matScale(mat),
          baseRot + matRotationRad(mat),
          color,
          layer.id,
          align
        );
      }
    } else if (type === 'ATTRIB' || type === 'ATTDEF') {
      const tObj = ent.text as Record<string, unknown> | undefined;
      const mObj = ent.mtext as Record<string, unknown> | undefined;
      const rawTxt =
        typeof tObj?.text === 'string'
          ? tObj.text
          : typeof mObj?.text === 'string'
            ? mObj.text
            : '';
      const halign = typeof tObj?.halign === 'number' ? tObj.halign : 0;
      const valign = typeof tObj?.valign === 'number' ? tObj.valign : 0;
      const tStart = toFinitePt(tObj?.startPoint);
      const tEnd = toFinitePt(tObj?.endPoint);
      const useEnd =
        (halign !== 0 || valign !== 0) &&
        tEnd !== null &&
        !(Math.abs(tEnd.x) < 1e-6 && Math.abs(tEnd.y) < 1e-6 && tStart && Math.hypot(tStart.x, tStart.y) > 1);
      const posRaw =
        (useEnd ? tEnd : tStart) ??
        toFinitePt(mObj?.insertionPoint) ??
        toFinitePt(ent.insertionPoint);
      if (posRaw && rawTxt) {
        const align: CadEntity['align'] =
          halign === 1 || halign === 4 ? 'center' : halign === 2 ? 'right' : 'left';
        const rawH =
          (typeof tObj?.textHeight === 'number' && tObj.textHeight > 0 ? tObj.textHeight : 0) ||
          (typeof mObj?.textHeight === 'number' && mObj.textHeight > 0 ? mObj.textHeight : 1);
        const rotRad =
          ((typeof tObj?.rotation === 'number' ? tObj.rotation : 0) ||
            (typeof mObj?.rotation === 'number' ? mObj.rotation : 0)) + matRotationRad(mat);
        emitTextEntity('att', applyMat(mat, posRaw), rawTxt, rawH * matScale(mat), rotRad, color, layer.id, align);
      }
    } else if (type === 'DIMENSION') {
      const styleName = typeof ent.styleName === 'string' ? ent.styleName.toUpperCase() : '';
      const ds = dimStyleMap.get(styleName) ?? dimStyleMap.get('STANDARD');
      const dScale = ds && ds.scale > 0 ? ds.scale : 1;
      const dimDec = ds && ds.dec >= 0 && ds.dec <= 6 ? ds.dec : 2;
      const dTxtH = (ds && ds.txt > 0 ? ds.txt : 0.18) * dScale * matScale(mat);
      const dAsz = (ds && ds.asz > 0 ? ds.asz : 0.15) * dScale * matScale(mat);
      const dExo = (ds && ds.exo >= 0 ? ds.exo : 0.06) * dScale * matScale(mat);
      const dExe = (ds && ds.exe >= 0 ? ds.exe : 0.1) * dScale * matScale(mat);

      // FIRST: Use AutoCAD's cached anonymous dimension block (*D...) for pixel-identical rendering!
      const dimBlockName = typeof ent.name === 'string' ? ent.name : '';
      const dimBlk = lookupBlock(dimBlockName);
      if (dimBlk && dimBlk.entities.length > 0 && depth < 12) {
        const upperKey = dimBlockName.toUpperCase();
        if (!activeBlockStack.has(upperKey)) {
          activeBlockStack.add(upperKey);
          dimensionBlockCount++;
          try {
            const insPt = toFinitePt(ent.insertionPoint) ?? {x: 0, y: 0};
            const ocsRot =
              typeof ent.ocsRotation === 'number' && Number.isFinite(ent.ocsRotation)
                ? ent.ocsRotation
                : 0;
            const refPt =
              toFinitePt(ent.subDefinitionPoint1) ??
              toFinitePt(ent.definitionPoint) ??
              toFinitePt(ent.textPoint);
            let useOffset = Math.hypot(insPt.x, insPt.y) > 1e-4 || Math.abs(ocsRot) > 1e-4;
            if (useOffset && refPt) {
              // Check if *D block geometry is already stored in WCS (common in R13+ DWGs)
              let samplePt: Point2D | null = null;
              for (const sub of dimBlk.entities) {
                samplePt =
                  toFinitePt(sub.startPoint) ??
                  toFinitePt(sub.endPoint) ??
                  toFinitePt(sub.center) ??
                  toFinitePt(sub.insertionPoint) ??
                  null;
                if (samplePt) break;
              }
              if (samplePt) {
                const rawDist = Math.hypot(samplePt.x - refPt.x, samplePt.y - refPt.y);
                const shiftedDist = Math.hypot(
                  samplePt.x + insPt.x - refPt.x,
                  samplePt.y + insPt.y - refPt.y
                );
                if (rawDist <= shiftedDist) {
                  useOffset = false;
                }
              }
            }
            const cos = Math.cos(ocsRot);
            const sin = Math.sin(ocsRot);
            const localMat: Mat2D = [
              cos,
              sin,
              -sin,
              cos,
              insPt.x - (dimBlk.basePoint.x * cos - dimBlk.basePoint.y * sin),
              insPt.y - (dimBlk.basePoint.x * sin + dimBlk.basePoint.y * cos),
            ];
            const nextMat = useOffset ? mulMat(mat, localMat) : mat;
            for (const sub of dimBlk.entities) {
              if (converted.length >= maxEntities) {
                truncated = true;
                return;
              }
              processEntity(sub, nextMat, layer, color, lineStyle, depth + 1);
            }
          } finally {
            activeBlockStack.delete(upperKey);
          }
          return;
        }
      }

      // Fallback when no cached anonymous block exists: honor DIMSTYLE & measurement across all dim types
      const subclass = String(ent.subclassMarker ?? '');
      const rawTxt = typeof ent.text === 'string' ? ent.text.trim() : '';
      const rawMeas =
        typeof ent.measurement === 'number' && Number.isFinite(ent.measurement) && ent.measurement >= 0
          ? ent.measurement
          : null;
      const isAngular =
        subclass.includes('Angular') || ((typeof ent.dimensionType === 'number' ? ent.dimensionType : 0) & 0x07) === 2 || ((typeof ent.dimensionType === 'number' ? ent.dimensionType : 0) & 0x07) === 5;
      const isRadial = subclass.includes('Radial');
      const isDiametric = subclass.includes('Diametric');

      const buildFallbackLabel = (prefixSym = '', suffixSym = ''): string | undefined => {
        if (rawTxt && rawTxt !== '<>') {
          const replaced =
            rawMeas !== null ? rawTxt.replace(/<>/g, rawMeas.toFixed(dimDec)) : rawTxt;
          return cleanCadText(replaced);
        }
        if (rawMeas !== null) {
          return `${prefixSym}${rawMeas.toFixed(dimDec)}${suffixSym}`;
        }
        return undefined;
      };

      if (isRadial || isDiametric) {
        const cPtRaw = toFinitePt(ent.centerPoint);
        const defPtr = toFinitePt(ent.definitionPoint);
        const txtPtr = toFinitePt(ent.textPoint);
        if (cPtRaw && defPtr) {
          const p1 = applyMat(mat, cPtRaw);
          const p2 = applyMat(mat, defPtr);
          const pTxt = txtPtr ? applyMat(mat, txtPtr) : p2;
          track(p1);
          track(p2);
          converted.push({
            id: nid('dimr'),
            type: 'line',
            color,
            strokeWidth: Math.max(0.65, lw * 0.8),
            layer: layer.id,
            points: [p1, p2],
          });
          const lbl = buildFallbackLabel(isDiametric ? 'Ø' : 'R');
          if (lbl) {
            emitTextEntity('dimrt', pTxt, lbl, Math.max(0.1, dTxtH), 0, color, layer.id, 'center');
          }
        }
        return;
      }

      if (isAngular) {
        const p1r = toFinitePt(ent.subDefinitionPoint1);
        const p2r = toFinitePt(ent.subDefinitionPoint2);
        const cPtRaw = toFinitePt(ent.centerPoint);
        const arcPtr = toFinitePt(ent.arcPoint) ?? toFinitePt(ent.definitionPoint);
        const txtPtr = toFinitePt(ent.textPoint);
        if (cPtRaw && p1r && p2r) {
          const cPt = applyMat(mat, cPtRaw);
          const p1 = applyMat(mat, p1r);
          const p2 = applyMat(mat, p2r);
          const arcPt = arcPtr ? applyMat(mat, arcPtr) : p1;
          const r = Math.hypot(arcPt.x - cPt.x, arcPt.y - cPt.y);
          const a1 = Math.atan2(p1.y - cPt.y, p1.x - cPt.x);
          const a2 = Math.atan2(p2.y - cPt.y, p2.x - cPt.x);
          if (r > 1e-4) {
            const arcPts = sampleArcPoints(cPt, r, a1, a2, true, 8, 24);
            arcPts.forEach(track);
            converted.push({
              id: nid('dima'),
              type: 'polyline',
              color,
              strokeWidth: Math.max(0.65, lw * 0.8),
              layer: layer.id,
              points: arcPts,
              closed: false,
            });
          }
          const lbl = buildFallbackLabel('', '°');
          if (lbl) {
            const tp = txtPtr ? applyMat(mat, txtPtr) : arcPt;
            emitTextEntity('dimat', tp, lbl, Math.max(0.1, dTxtH), 0, color, layer.id, 'center');
          }
        }
        return;
      }

      // Linear / Aligned / Ordinate fallback
      const p1r = toFinitePt(ent.subDefinitionPoint1);
      const p2r = toFinitePt(ent.subDefinitionPoint2);
      const defPtr = toFinitePt(ent.definitionPoint);
      if (p1r && p2r) {
        const p1 = applyMat(mat, p1r);
        const p2 = applyMat(mat, p2r);
        const id = nid('dim');
        track(p1);
        track(p2);
        if (defPtr) {
          const defPt = applyMat(mat, defPtr);
          dimDefPoints.set(id, defPt);
          track(defPt);
        }
        const rotAngle = typeof ent.rotationAngle === 'number' ? ent.rotationAngle : 0;
        const dimTypeVal = (typeof ent.dimensionType === 'number' ? ent.dimensionType : 1) & 0x07;
        let dimMode: 'aligned' | 'horizontal' | 'vertical' = 'aligned';
        if (dimTypeVal === 0 || dimTypeVal === 6) {
          const deg = ((Math.abs(rotAngle) * 180) / Math.PI) % 180;
          dimMode = deg > 60 && deg < 120 ? 'vertical' : 'horizontal';
        }
        const exactLabel = buildFallbackLabel();
        if (ds && ds.txt > 0) {
          dimStyleScaleMeta.set(id, {txt: dTxtH, asz: dAsz, exo: dExo, exe: dExe});
        }
        converted.push({
          id,
          type: 'dimension',
          color,
          strokeWidth: Math.max(0.65, lw * 0.8),
          layer: layer.id,
          points: [p1, p2],
          dimMode,
          dimArrowStyle: 'tick',
          dimAutoText: !exactLabel,
          text: exactLabel,
        });
      }
    }
  };

  const totalRaw = Math.max(1, rawList.length);
  const reportEvery = Math.max(1, Math.floor(totalRaw / 14));
  for (let i = 0; i < rawList.length; i++) {
    if (converted.length >= maxEntities) {
      truncated = true;
      break;
    }
    if (onProgress && i % reportEvery === 0) {
      const frac = i / totalRaw;
      onProgress(
        Math.round(pctStart + frac * (pctEnd - pctStart)),
        `Convirtiendo entidades (${converted.length.toLocaleString('es-CL')})…`
      );
    }
    processEntity(rawList[i], IDENTITY, null, null, null, 0);
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  if (xs.length >= 60) {
    const sxs = [...xs].sort((a, b) => a - b);
    const sys = [...ys].sort((a, b) => a - b);
    const qMinX = quantile(sxs, 0.002);
    const qMaxX = quantile(sxs, 0.998);
    const qMinY = quantile(sys, 0.002);
    const qMaxY = quantile(sys, 0.998);
    const fullSpanX = Math.max(1e-6, sxs[sxs.length - 1] - sxs[0]);
    const fullSpanY = Math.max(1e-6, sys[sys.length - 1] - sys[0]);
    const qSpanX = Math.max(1e-6, qMaxX - qMinX);
    const qSpanY = Math.max(1e-6, qMaxY - qMinY);
    // Only discard extreme corrupt outliers (50x wider than 99.6% of geometry)
    // so distant legitimate drawings (e.g. Bahía de Lota / Emplazamiento) stay intact!
    if (fullSpanX > qSpanX * 50 || fullSpanY > qSpanY * 50) {
      minX = qMinX;
      maxX = qMaxX;
      minY = qMinY;
      maxY = qMaxY;
    } else {
      minX = sxs[0];
      maxX = sxs[sxs.length - 1];
      minY = sys[0];
      maxY = sys[sys.length - 1];
    }
  } else if (xs.length > 0) {
    minX = Math.min(...xs);
    maxX = Math.max(...xs);
    minY = Math.min(...ys);
    maxY = Math.max(...ys);
  }

  let metersPerPx = DEFAULT_CAD_METERS_PER_PX;
  let measureUnit: MeasureUnit = 'm';
  let unitLabel = 'Auto';
  let rawW = 841;
  let rawH = 594;
  let modelTransform: CadModelTransform | undefined;
  let mappedViewports: CadViewport[] = [];
  let sheetBounds: {x: number; y: number; w: number; h: number} | undefined;

  if (
    (converted.length > 0 || rawViewports.length > 0) &&
    Number.isFinite(minX) &&
    Number.isFinite(maxX)
  ) {
    rawW = Math.max(1e-3, maxX - minX);
    rawH = Math.max(1e-3, maxY - minY);
    const maxDim = Math.max(rawW, rawH);
    const scale = targetMaxPx / maxDim;
    const pad = 40;
    modelTransform = {minX, maxY, scale, pad};

    if (unitInfo) {
      metersPerPx = unitInfo.metersPerUnit / scale;
      measureUnit = unitInfo.unit;
      unitLabel = unitInfo.label;
    } else {
      const assumedMetersPerUnit = maxDim > 250 ? 0.001 : 1;
      metersPerPx = assumedMetersPerUnit / scale;
      measureUnit = maxDim > 250 ? 'mm' : 'm';
      unitLabel = maxDim > 250 ? 'Sin unidad (est. mm)' : 'Sin unidad (est. m)';
    }

    const mapPt = (p: Point2D): Point2D => ({
      x: pad + (p.x - minX) * scale,
      y: pad + (maxY - p.y) * scale,
    });

    for (const ent of converted) {
      ent.points = ent.points.map(mapPt);
      if (ent.type === 'text' && typeof ent.fontSize === 'number') {
        // Keep true AutoCAD text & dimension-digit proportions when zoomed in
        ent.fontSize = Math.max(0.35, Math.min(360, ent.fontSize * scale));
      }
      if (ent.type === 'dimension' && ent.points.length >= 2) {
        const defRaw = dimDefPoints.get(ent.id);
        if (defRaw) {
          const defMapped = mapPt(defRaw);
          const off = computeDimOffsetFromPoint(
            ent.points[0],
            ent.points[1],
            defMapped,
            ent.dimMode ?? 'aligned'
          );
          ent.dimOffset = Math.abs(off) < 0.8 ? -8 : off;
        } else {
          ent.dimOffset = -10;
        }
        const dsMeta = dimStyleScaleMeta.get(ent.id);
        if (dsMeta) {
          const fs = Math.max(1.2, Math.min(28, dsMeta.txt * scale));
          ent.dimFontSize = Number(fs.toFixed(2));
          ent.dimArrowSize = Number(Math.max(1.0, Math.min(18, dsMeta.asz * scale)).toFixed(2));
          ent.dimExtOvershoot = Number(Math.max(0.6, Math.min(10, dsMeta.exe * scale)).toFixed(2));
          ent.dimExtGap = Number(Math.max(0.3, Math.min(6, dsMeta.exo * scale)).toFixed(2));
        } else {
          const span = Math.hypot(
            ent.points[1].x - ent.points[0].x,
            ent.points[1].y - ent.points[0].y
          );
          const propFs = Math.max(1.4, Math.min(14, span * 0.095));
          ent.dimFontSize = Number(propFs.toFixed(2));
          ent.dimArrowSize = Number(Math.max(1.1, Math.min(8, propFs * 0.65)).toFixed(2));
          ent.dimExtOvershoot = Number(Math.max(0.6, propFs * 0.35).toFixed(2));
          ent.dimExtGap = Number(Math.max(0.3, propFs * 0.18).toFixed(2));
        }
      }
    }

    if (rawViewports.length > 0) {
      mappedViewports = rawViewports.map((vp, idx) => {
        const tl = mapPt({x: vp.vcx - vp.width / 2, y: vp.vcy + vp.height / 2});
        const br = mapPt({x: vp.vcx + vp.width / 2, y: vp.vcy - vp.height / 2});
        return {
          id: vp.id,
          name: `Vista ${idx + 1}`,
          x: Math.min(tl.x, br.x),
          y: Math.min(tl.y, br.y),
          w: Math.max(1, Math.abs(br.x - tl.x)),
          h: Math.max(1, Math.abs(br.y - tl.y)),
          modelCenterX: vp.modelCenterX,
          modelCenterY: vp.modelCenterY,
          viewHeight: vp.viewHeight,
          viewTwistRad: vp.viewTwistRad,
          frozenLayerIds: vp.frozenLayerIds,
        };
      });
    }

    if (extractViewports) {
      if (
        paperLimitBounds &&
        paperLimitBounds.maxX > paperLimitBounds.minX &&
        paperLimitBounds.maxY > paperLimitBounds.minY
      ) {
        const sSpanX = paperLimitBounds.maxX - paperLimitBounds.minX;
        const sSpanY = paperLimitBounds.maxY - paperLimitBounds.minY;
        // Use layout minLimit/maxLimit only when reasonably proportioned to content
        if (sSpanX < rawW * 3 && sSpanY < rawH * 3) {
          const stl = mapPt({x: paperLimitBounds.minX, y: paperLimitBounds.maxY});
          const sbr = mapPt({x: paperLimitBounds.maxX, y: paperLimitBounds.minY});
          sheetBounds = {
            x: Math.min(stl.x, sbr.x),
            y: Math.min(stl.y, sbr.y),
            w: Math.abs(sbr.x - stl.x),
            h: Math.abs(sbr.y - stl.y),
          };
        }
      }
      if (!sheetBounds) {
        const tl = mapPt({x: minX, y: maxY});
        const br = mapPt({x: maxX, y: minY});
        const mPad = Math.max(14, Math.max(br.x - tl.x, br.y - tl.y) * 0.02);
        sheetBounds = {
          x: tl.x - mPad,
          y: tl.y - mPad,
          w: br.x - tl.x + mPad * 2,
          h: br.y - tl.y + mPad * 2,
        };
      }
    }
  }

  return {
    entities: converted,
    viewports: mappedViewports,
    modelTransform,
    sheetBounds,
    metersPerPx,
    measureUnit,
    unitLabel,
    blockExpandedCount,
    externalImageCount,
    dimensionBlockCount,
    truncated,
    rawWidth: rawW,
    rawHeight: rawH,
  };
}

self.onmessage = async (ev: MessageEvent<DwgWorkerRequest>) => {
    const {buffer, fileName, wasmUrl, maxEntities = 600000} = ev.data;
  const post = (msg: DwgWorkerResponse) => self.postMessage(msg);

  try {
    const ext = fileName.split('.').pop()?.toLowerCase() ?? 'dwg';
    const isDxf = ext === 'dxf';

    const libredwg = await getLibreDwgInstance(wasmUrl, (percent, message) => {
      post({type: 'progress', percent, message});
    });

    post({type: 'progress', percent: 50, message: `Decodificando ${fileName}…`});
    const fileType = isDxf ? 1 : 0;
    const dataPtr = libredwg.dwg_read_data(buffer, fileType);
    if (!dataPtr) {
      post({
        type: 'error',
        message: isDxf
          ? 'No se pudo leer el archivo DXF. Verifica que sea válido.'
          : 'No se pudo leer el archivo DWG. Prueba guardarlo como DWG R2013/R2018 o DXF.',
      });
      return;
    }

    let db: ReturnType<typeof libredwg.convert>;
    let versionStr: string | undefined;
    try {
      try {
        const ver = libredwg.dwg_get_version_type(dataPtr);
        if (ver) versionStr = String(ver);
      } catch {
        // ignore version read error
      }
      post({type: 'progress', percent: 60, message: 'Extrayendo base de datos CAD…'});
      db = libredwg.convert(dataPtr);
    } finally {
      try {
        libredwg.dwg_free(dataPtr);
      } catch {
        // ignore free error
      }
    }

    // 0. Index LTYPE dash patterns directly from DWG tables
    const ltypePatternMap = new Map<string, CadEntity['lineStyle']>();
    const rawLTypes = (db.tables?.LTYPE?.entries ?? []) as unknown as Array<{
      name?: string;
      pattern?: Array<{elementLength?: number}>;
    }>;
    for (const rlt of rawLTypes) {
      const ltName = typeof rlt.name === 'string' ? rlt.name.trim().toUpperCase() : '';
      if (!ltName) continue;
      ltypePatternMap.set(ltName, classifyLTypePattern(rlt.pattern));
    }

    // 1. Layers (with exact 256-color ACI palette, 0xffffff sentinel fix, ByLayer lineweight & linetype)
    const layerMap = new Map<string, CadLayer>();
    const layerMapUpper = new Map<string, CadLayer>();
    const layerMetaMap = new Map<string, LayerStyleMeta>();
    const layerHandleMap = new Map<string, string>();
    const rawLayers = db.tables?.LAYER?.entries ?? [];
    const layers: CadLayer[] = [];
    for (const rl of rawLayers) {
      const name = (rl.name || '0').trim() || '0';
      if (layerMap.has(name)) continue;
      const color = aciOrRgbToHex(rl.colorIndex, rl.color, '#f8fafc', true);
      const isOffByColor = typeof rl.colorIndex === 'number' && rl.colorIndex < 0;
      const layer: CadLayer = {
        id: `dwg-${name.toLowerCase().replace(/[^a-z0-9_-]/g, '_')}-${layers.length}`,
        name,
        color,
        visible: !rl.off && !rl.frozen && !isOffByColor,
        locked: Boolean(rl.locked),
      };
      layerMap.set(name, layer);
      layerMapUpper.set(name.toUpperCase(), layer);
      if (typeof (rl as {handle?: string}).handle === 'string') {
        layerHandleMap.set((rl as {handle: string}).handle.toUpperCase(), layer.id);
      }
      layerMetaMap.set(layer.id, {
        lineStyle: mapLineStyle(rl.lineType, ltypePatternMap),
        lineweight: mapLineWeight(rl.lineweight, 0.9),
      });
      layers.push(layer);
    }
    if (layers.length === 0) layers.push(...DEFAULT_LAYERS);

    // 1b. Index AutoCAD DIMSTYLE table (DIMTXT, DIMSCALE, DIMASZ, DIMLFAC, DIMDEC, DIMEXO, DIMEXE)
    const dimStyleMap = new Map<string, DimStyleMeta>();
    const rawDimStyles = (db.tables?.DIMSTYLE?.entries ?? []) as unknown as Array<Record<string, unknown>>;
    for (const rds of rawDimStyles) {
      const dsName = typeof rds.name === 'string' ? rds.name.trim().toUpperCase() : '';
      if (!dsName) continue;
      dimStyleMap.set(dsName, {
        txt: typeof rds.DIMTXT === 'number' && rds.DIMTXT > 0 ? rds.DIMTXT : 0.18,
        asz: typeof rds.DIMASZ === 'number' && rds.DIMASZ >= 0 ? rds.DIMASZ : 0.15,
        scale: typeof rds.DIMSCALE === 'number' && rds.DIMSCALE > 0 ? rds.DIMSCALE : 1,
        lfac: typeof rds.DIMLFAC === 'number' && rds.DIMLFAC !== 0 ? rds.DIMLFAC : 1,
        dec: typeof rds.DIMDEC === 'number' ? rds.DIMDEC : 2,
        exo: typeof rds.DIMEXO === 'number' && rds.DIMEXO >= 0 ? rds.DIMEXO : 0.06,
        exe: typeof rds.DIMEXE === 'number' && rds.DIMEXE >= 0 ? rds.DIMEXE : 0.1,
      });
    }

    const resolveLayer = (name?: string): CadLayer => {
      const key = (name || '0').trim() || '0';
      const existing = layerMap.get(key) ?? layerMapUpper.get(key.toUpperCase());
      if (existing) return existing;
      const created: CadLayer = {
        id: `dwg-${key.toLowerCase().replace(/[^a-z0-9_-]/g, '_')}-${layers.length}`,
        name: key,
        color: '#e2e8f0',
        visible: true,
        locked: false,
      };
      layerMap.set(key, created);
      layerMapUpper.set(key.toUpperCase(), created);
      layers.push(created);
      return created;
    };

    // 2. Index blocks (exact + case-insensitive) & Paper Space layouts
    const blockMap = new Map<string, BlockEntry>();
    const blockMapUpper = new Map<string, BlockEntry>();
    const paperSpaceBlocks: Array<{
      name: string;
      handle?: string;
      entities: Array<Record<string, unknown>>;
    }> = [];
    const blockRecords = db.tables?.BLOCK_RECORD?.entries ?? [];
    for (const br of blockRecords) {
      if (!br.name || !Array.isArray(br.entities) || br.entities.length === 0) continue;
      const ents = br.entities as unknown as Array<Record<string, unknown>>;
      const up = br.name.toUpperCase();
      if (up.startsWith('*MODEL_SPACE')) continue;
      if (up.startsWith('*PAPER_SPACE')) {
        paperSpaceBlocks.push({name: br.name, handle: br.handle, entities: ents});
        continue;
      }
      const bp = br.basePoint ?? {x: 0, y: 0};
      const entry: BlockEntry = {
        basePoint: {x: Number(bp.x) || 0, y: Number(bp.y) || 0},
        entities: ents,
      };
      blockMap.set(br.name, entry);
      blockMapUpper.set(up, entry);
    }

    const insUnitsRaw = (db.header as {INSUNITS?: number} | undefined)?.INSUNITS;
    const unitInfo = insunitsToMeters(insUnitsRaw);

    // 3. Separate Model Space from Paper Space cleanly
    const allDbEntities = (db.entities ?? []) as unknown as Array<Record<string, unknown>>;
    const modelRaw = allDbEntities.filter((e) => !e.isInPaperSpace);
    const paperFallbackRaw = allDbEntities.filter((e) => e.isInPaperSpace);

    post({type: 'progress', percent: 68, message: 'Convirtiendo Espacio Modelo…'});
    const modelRes = buildEntitiesFromList(modelRaw, {
      resolveLayer,
      layerMetaMap,
      layerHandleMap,
      ltypePatternMap,
      dimStyleMap,
      blockMap,
      blockMapUpper,
      maxEntities,
      targetMaxPx: 4000,
      unitInfo,
      prefix: 'mod',
      skipPaperSpaceFlag: true,
      onProgress: (pct, msg) => post({type: 'progress', percent: pct, message: msg}),
      pctStart: 68,
      pctEnd: 88,
    });

    // 4. Build Paper Space Layouts (Presentaciones / Ploteo) WITH live AutoCAD VIEWPORTs!
    post({type: 'progress', percent: 90, message: 'Preparando presentaciones y ventanas de vista…'});
    const layoutsWithOrder: Array<{layout: CadLayout; order: number}> = [];
    let totalViewports = 0;
    const layoutObjects = (db.objects?.LAYOUT ?? []).filter(
      (lo) => lo.layoutName && lo.layoutName.toLowerCase() !== 'model'
    );

    const buildPaperLayout = (
      ents: Array<Record<string, unknown>>,
      idx: number,
      matchedLayout: (typeof layoutObjects)[number] | undefined,
      fallbackName: string
    ) => {
      const lName = matchedLayout?.layoutName || fallbackName;
      const ml = matchedLayout?.minLimit;
      const mx = matchedLayout?.maxLimit;
      const paperLimitBounds =
        ml &&
        mx &&
        Number.isFinite(ml.x) &&
        Number.isFinite(ml.y) &&
        Number.isFinite(mx.x) &&
        Number.isFinite(mx.y) &&
        mx.x > ml.x &&
        mx.y > ml.y
          ? {minX: ml.x, minY: ml.y, maxX: mx.x, maxY: mx.y}
          : undefined;
      const built = buildEntitiesFromList(ents, {
        resolveLayer,
        layerMetaMap,
        layerHandleMap,
        ltypePatternMap,
        dimStyleMap,
        blockMap,
        blockMapUpper,
        maxEntities: 80000,
        targetMaxPx: 1600,
        unitInfo,
        prefix: `lay${idx}`,
        extractViewports: true,
        paperLimitBounds,
      });
      if (built.entities.length > 0 || built.viewports.length > 0) {
        totalViewports += built.viewports.length;
        layoutsWithOrder.push({
          order: typeof matchedLayout?.tabOrder === 'number' ? matchedLayout.tabOrder : idx + 1,
          layout: {
            id: `layout-${idx}-${Date.now()}`,
            name: lName,
            paperWidth: Math.max(400, built.rawWidth),
            paperHeight: Math.max(300, built.rawHeight),
            entities: built.entities,
            viewports: built.viewports.length > 0 ? built.viewports : undefined,
            sheetBounds: built.sheetBounds,
            isPaperSheet: true,
          },
        });
      }
    };

    if (paperSpaceBlocks.length > 0) {
      paperSpaceBlocks.forEach((pb, idx) => {
        const matchedLayout =
          layoutObjects.find((lo) => lo.paperSpaceTableId && lo.paperSpaceTableId === pb.handle) ??
          layoutObjects[idx];
        buildPaperLayout(pb.entities, idx, matchedLayout, `Presentación ${idx + 1}`);
      });
    } else if (paperFallbackRaw.length > 0) {
      buildPaperLayout(paperFallbackRaw, 0, layoutObjects[0], 'Presentación 1');
    }

    const layouts = layoutsWithOrder
      .sort((a, b) => a.order - b.order)
      .map((entry) => entry.layout);

    const finalEntities = modelRes.entities.length > 0 ? modelRes.entities : (layouts[0]?.entities ?? []);
    const baseName = fileName.replace(/\.(dwg|dxf)$/i, '');
    const now = new Date().toISOString();

    post({type: 'progress', percent: 98, message: 'Renderizando plano en pantalla…'});

    const plan: NetPlan = {
      id: `plan-dwg-${Date.now()}`,
      name: baseName,
      vessel: '',
      season: versionStr ? `${ext.toUpperCase()} (${versionStr})` : `Importado ${ext.toUpperCase()}`,
      planCode: `${ext.toUpperCase()}-${Date.now().toString().slice(-4)}`,
      department: 'Dibujo Técnico',
      shipmentWeightKg: 0,
      shipmentBodyCountNote: 0,
      shipmentDate: now.slice(0, 10),
      bodiesConvertedToEntities: true,
      measureUnit: modelRes.measureUnit,
      metersPerPx: modelRes.metersPerPx,
      modelTransform: modelRes.modelTransform,
      layers,
      bodies: [],
      entities: finalEntities,
      layouts: layouts.length > 0 ? layouts : undefined,
      activeLayoutId: 'model',
      updatedAt: now,
    };

    post({
      type: 'done',
      plan,
      entityCount: finalEntities.length,
      layerCount: layers.length,
      layoutCount: layouts.length,
      blockExpandedCount: modelRes.blockExpandedCount,
      externalImageCount: modelRes.externalImageCount,
      dimensionBlockCount: modelRes.dimensionBlockCount,
      viewportCount: totalViewports,
      format: isDxf ? 'DXF' : 'DWG',
      version: versionStr,
      unitLabel: modelRes.unitLabel,
      truncated: modelRes.truncated,
    });
  } catch (err) {
    post({
      type: 'error',
      message: err instanceof Error ? err.message : 'Error al procesar el archivo DWG/DXF.',
    });
  }
};
