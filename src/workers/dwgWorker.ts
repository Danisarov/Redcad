import {
  DEFAULT_LAYERS,
  type CadEntity,
  type CadLayer,
  type CadLayout,
  type MeasureUnit,
  type NetPlan,
  type Point2D,
} from '../types/net';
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
      format: 'DWG' | 'DXF';
      version?: string;
      unitLabel: string;
      truncated: boolean;
    }
  | {type: 'error'; message: string};

const ACI_PALETTE: Record<number, string> = {
  1: '#ff4d4f',
  2: '#facc15',
  3: '#4ade80',
  4: '#22d3ee',
  5: '#60a5fa',
  6: '#e879f9',
  7: '#f8fafc',
  8: '#94a3b8',
  9: '#cbd5e1',
  10: '#f87171',
  11: '#fca5a5',
  14: '#ef4444',
  20: '#fb923c',
  30: '#f59e0b',
  40: '#fbbf24',
  50: '#fde047',
  60: '#bef264',
  70: '#86efac',
  80: '#4ade80',
  90: '#34d399',
  100: '#2dd4bf',
  110: '#5eead4',
  120: '#22d3ee',
  130: '#38bdf8',
  140: '#60a5fa',
  150: '#818cf8',
  160: '#a78bfa',
  170: '#c084fc',
  180: '#e879f9',
  190: '#f472b6',
  200: '#fb7185',
  210: '#f9a8d4',
  250: '#64748b',
  251: '#94a3b8',
  252: '#cbd5e1',
  253: '#e2e8f0',
  254: '#f1f5f9',
  255: '#ffffff',
};

function ensureVisibleOnDark(r: number, g: number, b: number): string {
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  if (lum < 65) {
    // Lift dark colors (drawn for white paper in AutoCAD) while keeping their hue
    if (Math.max(r, g, b) < 28) return '#f1f5f9';
    const boost = 145 / Math.max(28, Math.max(r, g, b));
    const nr = Math.min(255, Math.round(r * boost));
    const ng = Math.min(255, Math.round(g * boost));
    const nb = Math.min(255, Math.round(b * boost));
    return `#${nr.toString(16).padStart(2, '0')}${ng.toString(16).padStart(2, '0')}${nb.toString(16).padStart(2, '0')}`;
  }
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function aciOrRgbToHex(
  colorIndex: number | undefined,
  rgb24: number | undefined,
  layerHex: string
): string {
  if (typeof rgb24 === 'number' && rgb24 > 0 && rgb24 <= 0xffffff) {
    const r = (rgb24 >> 16) & 0xff;
    const g = (rgb24 >> 8) & 0xff;
    const b = rgb24 & 0xff;
    return ensureVisibleOnDark(r, g, b);
  }
  const idx = typeof colorIndex === 'number' ? Math.abs(colorIndex) : 256;
  if (idx === 256 || idx === 0) return layerHex;
  if (ACI_PALETTE[idx]) return ACI_PALETTE[idx];
  if (idx >= 10 && idx <= 249) {
    const hue = Math.round(((idx - 10) / 240) * 360);
    return `hsl(${hue}, 82%, 68%)`;
  }
  return layerHex;
}

function cleanCadText(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/\\P/gi, '\n')
    .replace(/\\[A-Za-z][^;]*;/g, '')
    .replace(/[{}]/g, '')
    .replace(/%%[cC]/g, 'Ø')
    .replace(/%%[dD]/g, '°')
    .replace(/%%[pP]/g, '±')
    .replace(/%%[uU]/g, '')
    .trim();
}

function mapLineStyle(lineType?: string): CadEntity['lineStyle'] {
  if (!lineType) return 'solid';
  const up = lineType.toUpperCase();
  if (up.includes('CENTER') || up.includes('CENTRO')) return 'center';
  if (up.includes('DASHDOT') || up.includes('TRAZO')) return 'dashdot';
  if (up.includes('DASH') || up.includes('HIDDEN') || up.includes('OCULT')) return 'dashed';
  if (up.includes('DOT') || up.includes('PUNT')) return 'dotted';
  return 'solid';
}

function mapLineWeight(rawLw: number | undefined, fallback = 1.0): number {
  if (typeof rawLw !== 'number' || !Number.isFinite(rawLw) || rawLw <= 0) return fallback;
  const mm = rawLw / 100;
  if (mm <= 0.13) return 0.75;
  if (mm <= 0.25) return 0.95;
  if (mm <= 0.4) return 1.25;
  if (mm <= 0.7) return 1.75;
  return 2.3;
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
  return Math.max(1e-6, Math.hypot(m[0], m[1]));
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
  const steps = Math.max(4, Math.min(16, Math.ceil(Math.abs(theta) / 0.42)));
  const out: Point2D[] = [];
  for (let i = 1; i <= steps; i++) {
    const a = a1 + (theta * i) / steps;
    out.push({x: cx + r * Math.cos(a), y: cy + r * Math.sin(a)});
  }
  return out;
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

interface SpaceBuildResult {
  entities: CadEntity[];
  metersPerPx: number;
  measureUnit: MeasureUnit;
  unitLabel: string;
  blockExpandedCount: number;
  truncated: boolean;
  rawWidth: number;
  rawHeight: number;
}

function buildEntitiesFromList(
  rawList: Array<Record<string, unknown>>,
  opts: {
    resolveLayer: (name?: string) => CadLayer;
    blockMap: Map<string, {basePoint: Point2D; entities: Array<Record<string, unknown>>}>;
    maxEntities: number;
    targetMaxPx: number;
    unitInfo: ReturnType<typeof insunitsToMeters>;
    prefix: string;
    skipPaperSpaceFlag?: boolean;
    onProgress?: (pct: number, msg: string) => void;
    pctStart?: number;
    pctEnd?: number;
  }
): SpaceBuildResult {
  const {
    resolveLayer,
    blockMap,
    maxEntities,
    targetMaxPx,
    unitInfo,
    prefix,
    skipPaperSpaceFlag = false,
    onProgress,
    pctStart = 68,
    pctEnd = 90,
  } = opts;

  const converted: CadEntity[] = [];
  const dimDefPoints = new Map<string, Point2D>();
  let blockExpandedCount = 0;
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

  const processEntity = (
    ent: Record<string, unknown>,
    mat: Mat2D,
    parentLayer: CadLayer | null,
    parentColor: string | null,
    depth: number
  ) => {
    if (converted.length >= maxEntities) {
      truncated = true;
      return;
    }
    if (skipPaperSpaceFlag && depth === 0 && ent.isInPaperSpace) return;
    if (ent.isVisible === false) return;

    const type = String(ent.type ?? '').toUpperCase();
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
            layer.color
          );
    const lineStyle = mapLineStyle(typeof ent.lineType === 'string' ? ent.lineType : undefined);
    const lw = mapLineWeight(typeof ent.lineweight === 'number' ? ent.lineweight : undefined, 1.0);

    if (type === 'INSERT') {
      if (depth >= 5) return;
      const bName = typeof ent.name === 'string' ? ent.name : '';
      const blk = blockMap.get(bName);
      if (!blk) return;
      const insPt = toFinitePt(ent.insertionPoint);
      if (!insPt) return;
      const sx =
        typeof ent.xScale === 'number' && Number.isFinite(ent.xScale) && ent.xScale !== 0
          ? ent.xScale
          : 1;
      const sy =
        typeof ent.yScale === 'number' && Number.isFinite(ent.yScale) && ent.yScale !== 0
          ? ent.yScale
          : 1;
      const rot = typeof ent.rotation === 'number' && Number.isFinite(ent.rotation) ? ent.rotation : 0;
      const cols = Math.max(1, Math.min(25, Number(ent.columnCount) || 1));
      const rows = Math.max(1, Math.min(25, Number(ent.rowCount) || 1));
      const colSp = Number(ent.columnSpacing) || 0;
      const rowSp = Number(ent.rowSpacing) || 0;
      const cos = Math.cos(rot);
      const sin = Math.sin(rot);

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (converted.length >= maxEntities) {
            truncated = true;
            return;
          }
          const ox = c * colSp;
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
            processEntity(sub, nextMat, layer, color, depth + 1);
          }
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
        converted.push({id: nid('ln'), type: 'line', color, strokeWidth: lw, lineStyle, layer: layer.id, points: [p1, p2]});
      }
    } else if (type === 'LWPOLYLINE' || type === 'POLYLINE2D' || type === 'POLYLINE3D' || type === 'POLYLINE') {
      const verts = (Array.isArray(ent.vertices) ? ent.vertices : []) as Array<Record<string, unknown>>;
      if (verts.length < 2) return;
      const flag = typeof ent.flag === 'number' ? ent.flag : 0;
      const closed = (flag & 1) === 1;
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
          const tp = applyMat(mat, p);
          track(tp);
          return tp;
        });
        converted.push({id: nid('pl'), type: 'polyline', color, strokeWidth: lw, lineStyle, layer: layer.id, points: pts, closed});
      }
    } else if (type === 'CIRCLE') {
      const cRaw = toFinitePt(ent.center);
      const rRaw = typeof ent.radius === 'number' ? ent.radius : 0;
      if (cRaw && rRaw > 0 && Number.isFinite(rRaw)) {
        const c = applyMat(mat, cRaw);
        const r = rRaw * matScale(mat);
        track({x: c.x - r, y: c.y - r});
        track({x: c.x + r, y: c.y + r});
        converted.push({id: nid('cir'), type: 'circle', color, strokeWidth: lw, lineStyle, layer: layer.id, points: [c, {x: c.x + r, y: c.y}]});
      }
    } else if (type === 'ARC') {
      const cRaw = toFinitePt(ent.center);
      const rRaw = typeof ent.radius === 'number' ? ent.radius : 0;
      const aStart = typeof ent.startAngle === 'number' ? ent.startAngle : 0;
      const aEnd = typeof ent.endAngle === 'number' ? ent.endAngle : Math.PI;
      if (cRaw && rRaw > 0 && Number.isFinite(rRaw)) {
        let sweep = aEnd - aStart;
        while (sweep <= 0) sweep += Math.PI * 2;
        const steps = Math.max(8, Math.min(28, Math.ceil(sweep / 0.25)));
        const pts: Point2D[] = [];
        for (let i = 0; i <= steps; i++) {
          const a = aStart + (sweep * i) / steps;
          const tp = applyMat(mat, {x: cRaw.x + rRaw * Math.cos(a), y: cRaw.y + rRaw * Math.sin(a)});
          pts.push(tp);
          track(tp);
        }
        converted.push({id: nid('arc'), type: 'polyline', color, strokeWidth: lw, lineStyle, layer: layer.id, points: pts, closed: false});
      }
    } else if (type === 'ELLIPSE') {
      const cRaw = toFinitePt(ent.center);
      const maj = toFinitePt(ent.majorAxisEndPoint);
      const ratio = typeof ent.axisRatio === 'number' ? ent.axisRatio : 1;
      const aStart = typeof ent.startAngle === 'number' ? ent.startAngle : 0;
      const aEnd = typeof ent.endAngle === 'number' ? ent.endAngle : Math.PI * 2;
      if (cRaw && maj && ratio > 0) {
        const rx = Math.hypot(maj.x, maj.y);
        const ry = rx * ratio;
        const rot = Math.atan2(maj.y, maj.x);
        const isFull = Math.abs(aEnd - aStart) >= Math.PI * 1.98;
        const steps = 24;
        const pts: Point2D[] = [];
        for (let i = 0; i <= (isFull ? steps - 1 : steps); i++) {
          const t = aStart + ((aEnd - aStart) * i) / steps;
          const lx = rx * Math.cos(t);
          const ly = ry * Math.sin(t);
          const tp = applyMat(mat, {
            x: cRaw.x + lx * Math.cos(rot) - ly * Math.sin(rot),
            y: cRaw.y + lx * Math.sin(rot) + ly * Math.cos(rot),
          });
          pts.push(tp);
          track(tp);
        }
        converted.push({id: nid('el'), type: 'polyline', color, strokeWidth: lw, lineStyle, layer: layer.id, points: pts, closed: isFull});
      }
    } else if (type === 'SPLINE') {
      const cps =
        Array.isArray(ent.fitPoints) && ent.fitPoints.length >= 2
          ? ent.fitPoints
          : Array.isArray(ent.controlPoints)
            ? ent.controlPoints
            : [];
      const pts: Point2D[] = [];
      for (const cp of cps) {
        const raw = toFinitePt(cp);
        if (raw) {
          const tp = applyMat(mat, raw);
          pts.push(tp);
          track(tp);
        }
      }
      if (pts.length >= 2) {
        converted.push({id: nid('spl'), type: 'polyline', color, strokeWidth: lw, lineStyle, layer: layer.id, points: pts, closed: false});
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
        converted.push({id: nid('ldr'), type: 'polyline', color, strokeWidth: Math.max(0.8, lw), lineStyle, layer: layer.id, points: pts, closed: false});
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
        converted.push({id: nid('ml'), type: 'polyline', color, strokeWidth: lw, lineStyle, layer: layer.id, points: pts, closed: false});
      }
    } else if (type === 'SOLID' || type === 'TRACE' || type === '3DFACE') {
      const pts: Point2D[] = [];
      // Exact LibreDWG schema field names: corner1, corner2, corner4, corner3
      const order = ['corner1', 'corner2', 'corner4', 'corner3'];
      for (const k of order) {
        const raw = toFinitePt(ent[k]);
        if (raw) {
          const tp = applyMat(mat, raw);
          pts.push(tp);
          track(tp);
        }
      }
      if (pts.length >= 3) {
        converted.push({
          id: nid('sol'),
          type: 'polyline',
          color,
          strokeWidth: 0.85,
          layer: layer.id,
          points: pts,
          closed: true,
          fillColor: type === 'SOLID' ? color : undefined,
          fillOpacity: type === 'SOLID' ? 0.35 : undefined,
        });
      }
    } else if (type === 'HATCH') {
      const paths = (Array.isArray(ent.boundaryPaths) ? ent.boundaryPaths : []) as Array<Record<string, unknown>>;
      const isSolid = ent.solidFill === 1;
      for (const bp of paths) {
        if (converted.length >= maxEntities) break;
        if (Array.isArray(bp.vertices) && bp.vertices.length >= 3) {
          const pts: Point2D[] = [];
          for (const v of bp.vertices as Array<unknown>) {
            const raw = toFinitePt(v);
            if (raw) {
              const tp = applyMat(mat, raw);
              pts.push(tp);
              track(tp);
            }
          }
          if (pts.length >= 3) {
            converted.push({
              id: nid('ht'),
              type: 'polyline',
              color,
              strokeWidth: 0.7,
              layer: layer.id,
              points: pts,
              closed: true,
              fillColor: isSolid ? color : color,
              fillOpacity: isSolid ? 0.28 : 0.08,
            });
          }
        } else if (Array.isArray(bp.edges)) {
          for (const edge of bp.edges as Array<Record<string, unknown>>) {
            const et = edge.type;
            if (et === 1) {
              const s = toFinitePt(edge.start);
              const e = toFinitePt(edge.end);
              if (s && e) {
                const p1 = applyMat(mat, s);
                const p2 = applyMat(mat, e);
                track(p1);
                track(p2);
                converted.push({id: nid('hle'), type: 'line', color, strokeWidth: 0.65, layer: layer.id, points: [p1, p2]});
              }
            }
          }
        }
      }
    } else if (type === 'TEXT' || type === 'MTEXT') {
      const posRaw = toFinitePt(ent.startPoint) ?? toFinitePt(ent.insertionPoint);
      const rawTxt = typeof ent.text === 'string' ? ent.text : '';
      const text = cleanCadText(rawTxt);
      if (posRaw && text) {
        const pos = applyMat(mat, posRaw);
        const rawH = typeof ent.textHeight === 'number' && ent.textHeight > 0 ? ent.textHeight : 1;
        const rotRad = (typeof ent.rotation === 'number' ? ent.rotation : 0) + matRotationRad(mat);
        track(pos);
        converted.push({
          id: nid('txt'),
          type: 'text',
          color,
          strokeWidth: 1,
          layer: layer.id,
          points: [pos],
          text,
          multiline: text.includes('\n'),
          fontSize: rawH * matScale(mat),
          rotation: (-rotRad * 180) / Math.PI,
        });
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
      const text = cleanCadText(rawTxt);
      const posRaw =
        toFinitePt(tObj?.startPoint) ??
        toFinitePt(mObj?.insertionPoint) ??
        toFinitePt(ent.insertionPoint);
      if (posRaw && text) {
        const pos = applyMat(mat, posRaw);
        const rawH =
          (typeof tObj?.textHeight === 'number' && tObj.textHeight > 0 ? tObj.textHeight : 0) ||
          (typeof mObj?.textHeight === 'number' && mObj.textHeight > 0 ? mObj.textHeight : 1);
        const rotRad =
          ((typeof tObj?.rotation === 'number' ? tObj.rotation : 0) ||
            (typeof mObj?.rotation === 'number' ? mObj.rotation : 0)) + matRotationRad(mat);
        track(pos);
        converted.push({
          id: nid('att'),
          type: 'text',
          color,
          strokeWidth: 1,
          layer: layer.id,
          points: [pos],
          text,
          multiline: text.includes('\n'),
          fontSize: rawH * matScale(mat),
          rotation: (-rotRad * 180) / Math.PI,
        });
      }
    } else if (type === 'DIMENSION') {
      const p1r = toFinitePt(ent.subDefinitionPoint1);
      const p2r = toFinitePt(ent.subDefinitionPoint2);
      const defPtr = toFinitePt(ent.definitionPoint);
      const rawTxt = typeof ent.text === 'string' ? ent.text.trim() : '';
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
        if (dimTypeVal === 0) {
          const deg = ((Math.abs(rotAngle) * 180) / Math.PI) % 180;
          dimMode = deg > 60 && deg < 120 ? 'vertical' : 'horizontal';
        }
        const autoLabel = !rawTxt || rawTxt === '<>';
        converted.push({
          id,
          type: 'dimension',
          color,
          strokeWidth: 0.9,
          layer: layer.id,
          points: [p1, p2],
          dimMode,
          dimArrowStyle: 'arrow',
          dimAutoText: autoLabel,
          text: autoLabel ? undefined : cleanCadText(rawTxt),
        });
      }
    }
  };

  const totalRaw = Math.max(1, rawList.length);
  const reportEvery = Math.max(1, Math.floor(totalRaw / 12));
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
    processEntity(rawList[i], IDENTITY, null, null, 0);
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  if (xs.length >= 30) {
    const sxs = [...xs].sort((a, b) => a - b);
    const sys = [...ys].sort((a, b) => a - b);
    const qMinX = quantile(sxs, 0.01);
    const qMaxX = quantile(sxs, 0.99);
    const qMinY = quantile(sys, 0.01);
    const qMaxY = quantile(sys, 0.99);
    const fullSpanX = Math.max(1e-6, sxs[sxs.length - 1] - sxs[0]);
    const fullSpanY = Math.max(1e-6, sys[sys.length - 1] - sys[0]);
    const qSpanX = Math.max(1e-6, qMaxX - qMinX);
    const qSpanY = Math.max(1e-6, qMaxY - qMinY);
    if (fullSpanX > qSpanX * 4 || fullSpanY > qSpanY * 4) {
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

  if (converted.length > 0 && Number.isFinite(minX) && Number.isFinite(maxX)) {
    rawW = Math.max(1e-3, maxX - minX);
    rawH = Math.max(1e-3, maxY - minY);
    const maxDim = Math.max(rawW, rawH);
    const scale = targetMaxPx / maxDim;
    const pad = 40;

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
        ent.fontSize = Math.max(3.5, Math.min(48, ent.fontSize * scale));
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
          ent.dimOffset = Math.abs(off) < 1 ? -18 : off;
        } else {
          ent.dimOffset = -20;
        }
        const span = Math.hypot(
          ent.points[1].x - ent.points[0].x,
          ent.points[1].y - ent.points[0].y
        );
        const propFs = Math.max(5.5, Math.min(12, span * 0.14));
        ent.dimFontSize = Number(propFs.toFixed(1));
        ent.dimArrowSize = Number(Math.max(4, Math.min(9, propFs * 0.72)).toFixed(1));
        ent.dimExtOvershoot = Number(Math.max(2, propFs * 0.42).toFixed(1));
        ent.dimExtGap = Number(Math.max(1, propFs * 0.22).toFixed(1));
      }
    }
  }

  return {
    entities: converted,
    metersPerPx,
    measureUnit,
    unitLabel,
    blockExpandedCount,
    truncated,
    rawWidth: rawW,
    rawHeight: rawH,
  };
}

self.onmessage = async (ev: MessageEvent<DwgWorkerRequest>) => {
  const {buffer, fileName, wasmUrl, maxEntities = 32000} = ev.data;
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

    // 1. Layers
    const layerMap = new Map<string, CadLayer>();
    const rawLayers = db.tables?.LAYER?.entries ?? [];
    const layers: CadLayer[] = [];
    for (const rl of rawLayers) {
      const name = (rl.name || '0').trim() || '0';
      if (layerMap.has(name)) continue;
      const color = aciOrRgbToHex(rl.colorIndex, rl.color, '#f1f5f9');
      const layer: CadLayer = {
        id: `dwg-${name.toLowerCase().replace(/[^a-z0-9_-]/g, '_')}`,
        name,
        color,
        visible: !rl.off && !rl.frozen,
        locked: Boolean(rl.locked),
      };
      layerMap.set(name, layer);
      layers.push(layer);
    }
    if (layers.length === 0) layers.push(...DEFAULT_LAYERS);

    const resolveLayer = (name?: string): CadLayer => {
      const key = (name || '0').trim() || '0';
      const existing = layerMap.get(key);
      if (existing) return existing;
      const created: CadLayer = {
        id: `dwg-${key.toLowerCase().replace(/[^a-z0-9_-]/g, '_')}`,
        name: key,
        color: '#e2e8f0',
        visible: true,
        locked: false,
      };
      layerMap.set(key, created);
      layers.push(created);
      return created;
    };

    // 2. Index blocks & Paper Space layouts
    const blockMap = new Map<string, {basePoint: Point2D; entities: Array<Record<string, unknown>>}>();
    const paperSpaceBlocks: Array<{name: string; handle?: string; entities: Array<Record<string, unknown>>}> = [];
    const blockRecords = db.tables?.BLOCK_RECORD?.entries ?? [];
    for (const br of blockRecords) {
      if (!br.name || !Array.isArray(br.entities) || br.entities.length === 0) continue;
      const ents = br.entities as unknown as Array<Record<string, unknown>>;
      if (br.name.startsWith('*Model_Space')) continue;
      if (br.name.startsWith('*Paper_Space')) {
        paperSpaceBlocks.push({name: br.name, handle: br.handle, entities: ents});
        continue;
      }
      const bp = br.basePoint ?? {x: 0, y: 0};
      blockMap.set(br.name, {
        basePoint: {x: Number(bp.x) || 0, y: Number(bp.y) || 0},
        entities: ents,
      });
    }

    const insUnitsRaw = (db.header as {INSUNITS?: number} | undefined)?.INSUNITS;
    const unitInfo = insunitsToMeters(insUnitsRaw);

    // 3. Separate Model Space from Paper Space cleanly!
    const allDbEntities = (db.entities ?? []) as unknown as Array<Record<string, unknown>>;
    const modelRaw = allDbEntities.filter((e) => !e.isInPaperSpace);
    const paperFallbackRaw = allDbEntities.filter((e) => e.isInPaperSpace);

    post({type: 'progress', percent: 68, message: 'Convirtiendo Espacio Modelo…'});
    const modelRes = buildEntitiesFromList(modelRaw, {
      resolveLayer,
      blockMap,
      maxEntities,
      targetMaxPx: 1400,
      unitInfo,
      prefix: 'mod',
      skipPaperSpaceFlag: true,
      onProgress: (pct, msg) => post({type: 'progress', percent: pct, message: msg}),
      pctStart: 68,
      pctEnd: 88,
    });

    // 4. Build Paper Space Layouts (Presentaciones / Ploteo)
    post({type: 'progress', percent: 90, message: 'Preparando presentaciones de ploteo…'});
    const layouts: CadLayout[] = [];
    const layoutObjects = (db.objects?.LAYOUT ?? []).filter(
      (lo) => lo.layoutName && lo.layoutName.toLowerCase() !== 'model'
    );

    if (paperSpaceBlocks.length > 0) {
      paperSpaceBlocks.forEach((pb, idx) => {
        const matchedLayout = layoutObjects.find(
          (lo) => lo.paperSpaceTableId && lo.paperSpaceTableId === pb.handle
        ) ?? layoutObjects[idx];
        const lName = matchedLayout?.layoutName || `Presentación ${idx + 1}`;
        const built = buildEntitiesFromList(pb.entities, {
          resolveLayer,
          blockMap,
          maxEntities: 12000,
          targetMaxPx: 1120,
          unitInfo,
          prefix: `lay${idx}`,
        });
        if (built.entities.length > 0) {
          layouts.push({
            id: `layout-${idx}-${Date.now()}`,
            name: lName,
            paperWidth: Math.max(400, built.rawWidth),
            paperHeight: Math.max(300, built.rawHeight),
            entities: built.entities,
          });
        }
      });
    } else if (paperFallbackRaw.length > 0) {
      const built = buildEntitiesFromList(paperFallbackRaw, {
        resolveLayer,
        blockMap,
        maxEntities: 12000,
        targetMaxPx: 1120,
        unitInfo,
        prefix: 'lay0',
      });
      if (built.entities.length > 0) {
        layouts.push({
          id: `layout-0-${Date.now()}`,
          name: 'Presentación 1',
          paperWidth: Math.max(400, built.rawWidth),
          paperHeight: Math.max(300, built.rawHeight),
          entities: built.entities,
        });
      }
    }

    // If Model Space is somehow empty (e.g. sheet-only DWG), promote first layout
    const finalEntities = modelRes.entities.length > 0 ? modelRes.entities : layouts[0]?.entities ?? [];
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
