import type {CadEntity, Point2D} from '../types/net';
import {getEntitySegments, type Segment2D} from './cadGeometry';

export function rotatePointAroundPivot(pt: Point2D, pivot: Point2D, angleRad: number): Point2D {
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  const dx = pt.x - pivot.x;
  const dy = pt.y - pivot.y;
  return {
    x: pivot.x + dx * cos - dy * sin,
    y: pivot.y + dx * sin + dy * cos,
  };
}

export function rotateEntity(ent: CadEntity, pivot: Point2D, angleRad: number): CadEntity {
  const angleDeg = (angleRad * 180) / Math.PI;
  const rotatedPts = ent.points.map((p) => rotatePointAroundPivot(p, pivot, angleRad));
  const nextCenter = ent.hatchCenter
    ? rotatePointAroundPivot(ent.hatchCenter, pivot, angleRad)
    : undefined;
  if (ent.type === 'text' || ent.type === 'block' || ent.type === 'table') {
    return {
      ...ent,
      points: rotatedPts,
      rotation: ((ent.rotation ?? 0) + angleDeg) % 360,
    };
  }
  return {
    ...ent,
    points: rotatedPts,
    ...(nextCenter ? {hatchCenter: nextCenter} : {}),
  };
}

export function mirrorPointAcrossLine(pt: Point2D, a: Point2D, b: Point2D): Point2D {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return {...pt};
  const t = ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / lenSq;
  const projX = a.x + t * dx;
  const projY = a.y + t * dy;
  return {
    x: 2 * projX - pt.x,
    y: 2 * projY - pt.y,
  };
}

export function mirrorEntity(ent: CadEntity, a: Point2D, b: Point2D): CadEntity {
  const base: CadEntity = {
    ...JSON.parse(JSON.stringify(ent)),
    points: ent.points.map((p) => mirrorPointAcrossLine(p, a, b)),
  };
  if (ent.hatchCenter) {
    base.hatchCenter = mirrorPointAcrossLine(ent.hatchCenter, a, b);
  }
  return base;
}

/**
 * Exact parallel offset matching AutoCAD EQUIDISTANCIA (OFFSET).
 * Uses `sidePt` to pick which side of the object to create the offset copy.
 */
export function offsetEntity(
  ent: CadEntity,
  distancePx: number,
  sidePt: Point2D
): CadEntity | null {
  if (distancePx <= 0.1 || ent.points.length === 0) return null;

  if (ent.type === 'line' && ent.points.length >= 2) {
    const [p1, p2] = ent.points;
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy);
    if (len < 1e-4) return null;
    const nx = -dy / len;
    const ny = dx / len;
    const cross = (sidePt.x - p1.x) * nx + (sidePt.y - p1.y) * ny;
    const sign = cross >= 0 ? 1 : -1;
    const ox = nx * distancePx * sign;
    const oy = ny * distancePx * sign;
    return {
      ...JSON.parse(JSON.stringify(ent)),
      id: `ent-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      points: [
        {x: p1.x + ox, y: p1.y + oy},
        {x: p2.x + ox, y: p2.y + oy},
      ],
    };
  }

  if (ent.type === 'circle' && ent.points.length >= 2) {
    const c = ent.points[0];
    const r = Math.hypot(ent.points[1].x - c.x, ent.points[1].y - c.y);
    const sideDist = Math.hypot(sidePt.x - c.x, sidePt.y - c.y);
    const nextR = sideDist >= r ? r + distancePx : Math.max(2, r - distancePx);
    const ang = Math.atan2(ent.points[1].y - c.y, ent.points[1].x - c.x);
    return {
      ...JSON.parse(JSON.stringify(ent)),
      id: `ent-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      points: [c, {x: c.x + Math.cos(ang) * nextR, y: c.y + Math.sin(ang) * nextR}],
    };
  }

  if (ent.type === 'rect' && ent.points.length >= 2) {
    const x1 = Math.min(ent.points[0].x, ent.points[1].x);
    const y1 = Math.min(ent.points[0].y, ent.points[1].y);
    const x2 = Math.max(ent.points[0].x, ent.points[1].x);
    const y2 = Math.max(ent.points[0].y, ent.points[1].y);
    const inside = sidePt.x > x1 && sidePt.x < x2 && sidePt.y > y1 && sidePt.y < y2;
    const d = inside ? -distancePx : distancePx;
    if (x2 - x1 + 2 * d < 4 || y2 - y1 + 2 * d < 4) return null;
    return {
      ...JSON.parse(JSON.stringify(ent)),
      id: `ent-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      points: [
        {x: x1 - d, y: y1 - d},
        {x: x2 + d, y: y2 + d},
      ],
    };
  }

  if (ent.type === 'ellipse' && ent.points.length >= 2) {
    const cx = (ent.points[0].x + ent.points[1].x) / 2;
    const cy = (ent.points[0].y + ent.points[1].y) / 2;
    const rx = Math.abs(ent.points[1].x - ent.points[0].x) / 2;
    const ry = Math.abs(ent.points[1].y - ent.points[0].y) / 2;
    const norm = Math.pow((sidePt.x - cx) / Math.max(1, rx), 2) + Math.pow((sidePt.y - cy) / Math.max(1, ry), 2);
    const d = norm >= 1 ? distancePx : -distancePx;
    const nrx = Math.max(2, rx + d);
    const nry = Math.max(2, ry + d);
    return {
      ...JSON.parse(JSON.stringify(ent)),
      id: `ent-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      points: [
        {x: cx - nrx, y: cy - nry},
        {x: cx + nrx, y: cy + nry},
      ],
    };
  }

  if (ent.type === 'polygon' && ent.points.length >= 2) {
    const c = ent.points[0];
    const r = Math.hypot(ent.points[1].x - c.x, ent.points[1].y - c.y);
    const sideDist = Math.hypot(sidePt.x - c.x, sidePt.y - c.y);
    const nextR = sideDist >= r ? r + distancePx : Math.max(4, r - distancePx);
    const ang = Math.atan2(ent.points[1].y - c.y, ent.points[1].x - c.x);
    return {
      ...JSON.parse(JSON.stringify(ent)),
      id: `ent-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      points: [c, {x: c.x + Math.cos(ang) * nextR, y: c.y + Math.sin(ang) * nextR}],
    };
  }

  if (ent.type === 'arc' && ent.points.length >= 3) {
    const [p1, p2, ctrl] = ent.points;
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy);
    if (len < 1e-4) return null;
    const nx = -dy / len;
    const ny = dx / len;
    const sign = (sidePt.x - ctrl.x) * nx + (sidePt.y - ctrl.y) * ny >= 0 ? 1 : -1;
    const ox = nx * distancePx * sign;
    const oy = ny * distancePx * sign;
    return {
      ...JSON.parse(JSON.stringify(ent)),
      id: `ent-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      points: ent.points.map((p) => ({x: p.x + ox, y: p.y + oy})),
    };
  }

  if (ent.type === 'polyline' && ent.points.length >= 2) {
    const pts = ent.points;
    const closed = Boolean(ent.closed);
    const segCount = closed ? pts.length : pts.length - 1;
    // Choose normal sign from closest segment to sidePt
    let bestSign = 1;
    let bestDist = Infinity;
    for (let i = 0; i < segCount; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      if (len < 1e-4) continue;
      const nx = -dy / len;
      const ny = dx / len;
      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2;
      const d = Math.hypot(sidePt.x - midX, sidePt.y - midY);
      if (d < bestDist) {
        bestDist = d;
        bestSign = (sidePt.x - a.x) * nx + (sidePt.y - a.y) * ny >= 0 ? 1 : -1;
      }
    }
    const nextPts: Point2D[] = pts.map((p, i) => {
      const prev = closed ? pts[(i - 1 + pts.length) % pts.length] : pts[Math.max(0, i - 1)];
      const next = closed ? pts[(i + 1) % pts.length] : pts[Math.min(pts.length - 1, i + 1)];
      const dx = next.x - prev.x;
      const dy = next.y - prev.y;
      const len = Math.hypot(dx, dy) || 1;
      return {
        x: p.x + (-dy / len) * distancePx * bestSign,
        y: p.y + (dx / len) * distancePx * bestSign,
      };
    });
    return {
      ...JSON.parse(JSON.stringify(ent)),
      id: `ent-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      points: nextPts,
    };
  }

  return null;
}

/** Ray-segment intersection: ray starts at `origin` in unit direction `dir` (t > eps). */
export function raySegmentIntersection(
  origin: Point2D,
  dir: Point2D,
  seg: Segment2D
): {pt: Point2D; t: number} | null {
  const sx = seg.b.x - seg.a.x;
  const sy = seg.b.y - seg.a.y;
  const denom = dir.x * sy - dir.y * sx;
  if (Math.abs(denom) < 1e-6) return null;
  const qx = seg.a.x - origin.x;
  const qy = seg.a.y - origin.y;
  const t = (qx * sy - qy * sx) / denom;
  const u = (qx * dir.y - qy * dir.x) / denom;
  if (t > 1e-3 && u >= -1e-4 && u <= 1 + 1e-4) {
    return {
      pt: {x: origin.x + dir.x * t, y: origin.y + dir.y * t},
      t,
    };
  }
  return null;
}

/**
 * Finds exact axial extension point (AutoCAD ALARGAR / EXTEND) — ZERO rotation!
 * Projects the selected endpoint straight along its original line vector to the nearest intersecting segment.
 */
export function findExtendTarget(
  ent: CadEntity,
  clickWorld: Point2D,
  allEntities: CadEntity[]
): {endIndex: number; targetPt: Point2D; fromPt: Point2D} | null {
  if ((ent.type !== 'line' && ent.type !== 'polyline') || ent.points.length < 2) return null;

  const lastIdx = ent.points.length - 1;
  const dStart = Math.hypot(clickWorld.x - ent.points[0].x, clickWorld.y - ent.points[0].y);
  const dEnd = Math.hypot(clickWorld.x - ent.points[lastIdx].x, clickWorld.y - ent.points[lastIdx].y);

  const extendStart = dStart < dEnd;
  const endIndex = extendStart ? 0 : lastIdx;
  const fromPt = ent.points[endIndex];
  const neighborPt = extendStart ? ent.points[1] : ent.points[lastIdx - 1];
  const dx = fromPt.x - neighborPt.x;
  const dy = fromPt.y - neighborPt.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-4) return null;
  const dir = {x: dx / len, y: dy / len};

  let best: {pt: Point2D; t: number} | null = null;
  for (const other of allEntities) {
    if (other.id === ent.id) continue;
    const segs = getEntitySegments(other);
    for (const seg of segs) {
      const hit = raySegmentIntersection(fromPt, dir, seg);
      if (hit && hit.t > 0.5 && (!best || hit.t < best.t)) {
        best = hit;
      }
    }
  }
  if (!best) return null;
  return {endIndex, targetPt: best.pt, fromPt};
}

/**
 * Axis-locked endpoint stretch (AutoCAD ESTIRAR / ALARGAR) — changes length ONLY, NEVER rotates!
 * Snaps to any intersecting line along the line's exact axis if close.
 */
export function computeAxisLockedStretchPoint(
  anchor: Point2D,
  movingOrig: Point2D,
  cursorWorld: Point2D,
  allEntities: CadEntity[],
  excludeId: string,
  snapThreshold: number
): Point2D {
  const dx = movingOrig.x - anchor.x;
  const dy = movingOrig.y - anchor.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-4) return movingOrig;
  const ux = dx / len;
  const uy = dy / len;

  // Project cursor onto infinite line defined by anchor + u
  const proj = (cursorWorld.x - anchor.x) * ux + (cursorWorld.y - anchor.y) * uy;
  const clampedProj = Math.max(2, proj);
  let target: Point2D = {
    x: anchor.x + ux * clampedProj,
    y: anchor.y + uy * clampedProj,
  };

  // Snap to intersections of this exact axis ray with any other segment
  let bestDist = snapThreshold;
  const dir = {x: ux, y: uy};
  for (const other of allEntities) {
    if (other.id === excludeId) continue;
    for (const seg of getEntitySegments(other)) {
      const hit = raySegmentIntersection(anchor, dir, seg);
      if (hit && hit.t >= 2) {
        const d = Math.hypot(hit.pt.x - target.x, hit.pt.y - target.y);
        if (d < bestDist) {
          bestDist = d;
          target = hit.pt;
        }
      }
    }
  }
  return target;
}

/** Trim a line at intersecting segments on the clicked side (AutoCAD RECORTAR / TRIM). */
export function findTrimmedLine(
  ent: CadEntity,
  clickWorld: Point2D,
  allEntities: CadEntity[]
): CadEntity[] | null {
  if (ent.type !== 'line' || ent.points.length < 2) return null;
  const [a, b] = ent.points;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-4) return null;

  const tClick = Math.max(0, Math.min(1, ((clickWorld.x - a.x) * dx + (clickWorld.y - a.y) * dy) / lenSq));
  const cuts: number[] = [0, 1];

  for (const other of allEntities) {
    if (other.id === ent.id) continue;
    for (const seg of getEntitySegments(other)) {
      const sx = seg.b.x - seg.a.x;
      const sy = seg.b.y - seg.a.y;
      const denom = dx * sy - dy * sx;
      if (Math.abs(denom) < 1e-6) continue;
      const t = ((seg.a.x - a.x) * sy - (seg.a.y - a.y) * sx) / denom;
      const u = ((seg.a.x - a.x) * dy - (seg.a.y - a.y) * dx) / denom;
      if (t > 0.01 && t < 0.99 && u >= -1e-4 && u <= 1 + 1e-4) {
        cuts.push(t);
      }
    }
  }

  cuts.sort((x, y) => x - y);
  const uniq: number[] = [];
  for (const c of cuts) {
    if (uniq.length === 0 || c - uniq[uniq.length - 1] > 0.01) uniq.push(c);
  }

  if (uniq.length <= 2) {
    // Fallback: trim clicked half
    const mid = {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2};
    return [
      {...ent, points: tClick < 0.5 ? [mid, b] : [a, mid]},
    ];
  }

  // Remove the sub-interval containing tClick
  const out: CadEntity[] = [];
  let seq = 1;
  for (let i = 0; i < uniq.length - 1; i++) {
    const t0 = uniq[i];
    const t1 = uniq[i + 1];
    if (tClick >= t0 && tClick <= t1) continue;
    out.push({
      ...JSON.parse(JSON.stringify(ent)),
      id: seq === 1 ? ent.id : `ent-${Date.now()}-${seq}`,
      points: [
        {x: a.x + dx * t0, y: a.y + dy * t0},
        {x: a.x + dx * t1, y: a.y + dy * t1},
      ],
    });
    seq++;
  }
  return out;
}

/**
 * Liang–Barsky clip interval of segment [a, b] against axis-aligned rectangle `box`.
 * Returns [tEnter, tExit] in [0, 1] if the segment passes through the box, else null.
 */
function segmentBoxClipInterval(
  a: Point2D,
  b: Point2D,
  box: {minX: number; minY: number; maxX: number; maxY: number}
): [number, number] | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let t0 = 0;
  let t1 = 1;

  const clip = (p: number, q: number): boolean => {
    if (Math.abs(p) < 1e-9) return q >= 0;
    const r = q / p;
    if (p < 0) {
      if (r > t1) return false;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return false;
      if (r < t1) t1 = r;
    }
    return true;
  };

  if (
    clip(-dx, a.x - box.minX) &&
    clip(dx, box.maxX - a.x) &&
    clip(-dy, a.y - box.minY) &&
    clip(dy, box.maxY - a.y)
  ) {
    return t1 - t0 > 1e-4 ? [t0, t1] : null;
  }
  return null;
}

/**
 * Trims ALL segments falling inside a dragged rectangle box (AutoCAD RECORTAR por recuadro).
 * Keeps outer portions of crossed lines/polylines intact and removes interior portions cleanly.
 */
export function trimEntitiesByBox(
  entities: CadEntity[],
  box: {minX: number; minY: number; maxX: number; maxY: number},
  lockedLayerIds: Set<string>
): {nextEntities: CadEntity[]; trimmedCount: number} {
  const stamp = Date.now();
  let trimmedCount = 0;
  let seq = 0;
  const nextEntities: CadEntity[] = [];

  for (const ent of entities) {
    if (lockedLayerIds.has(ent.layer)) {
      nextEntities.push(ent);
      continue;
    }

    if (ent.type === 'line' && ent.points.length >= 2) {
      const [a, b] = ent.points;
      const hit = segmentBoxClipInterval(a, b, box);
      if (!hit) {
        nextEntities.push(ent);
        continue;
      }
      const [t0, t1] = hit;
      trimmedCount++;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      if (t0 > 0.005) {
        nextEntities.push({
          ...JSON.parse(JSON.stringify(ent)),
          id: ent.id,
          points: [a, {x: a.x + dx * t0, y: a.y + dy * t0}],
        });
      }
      if (t1 < 0.995) {
        nextEntities.push({
          ...JSON.parse(JSON.stringify(ent)),
          id: t0 > 0.005 ? `ent-${stamp}-tr-${++seq}` : ent.id,
          points: [{x: a.x + dx * t1, y: a.y + dy * t1}, b],
        });
      }
      continue;
    }

    if (ent.type === 'polyline' && ent.points.length >= 2) {
      const segCount = ent.closed ? ent.points.length : ent.points.length - 1;
      let anyHit = false;
      const keptPieces: Point2D[][] = [];
      for (let i = 0; i < segCount; i++) {
        const a = ent.points[i];
        const b = ent.points[(i + 1) % ent.points.length];
        const hit = segmentBoxClipInterval(a, b, box);
        if (!hit) {
          keptPieces.push([a, b]);
          continue;
        }
        anyHit = true;
        const [t0, t1] = hit;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        if (t0 > 0.005) keptPieces.push([a, {x: a.x + dx * t0, y: a.y + dy * t0}]);
        if (t1 < 0.995) keptPieces.push([{x: a.x + dx * t1, y: a.y + dy * t1}, b]);
      }
      if (!anyHit) {
        nextEntities.push(ent);
        continue;
      }
      trimmedCount++;
      for (const piece of keptPieces) {
        if (Math.hypot(piece[1].x - piece[0].x, piece[1].y - piece[0].y) < 1) continue;
        nextEntities.push({
          ...JSON.parse(JSON.stringify(ent)),
          id: `ent-${stamp}-tr-${++seq}`,
          type: 'line',
          closed: false,
          points: piece,
        });
      }
      continue;
    }

    // For closed primitives completely inside the trim box, remove them
    if (ent.points.length > 0) {
      const inside = ent.points.every(
        (p) => p.x >= box.minX && p.x <= box.maxX && p.y >= box.minY && p.y <= box.maxY
      );
      if (inside) {
        trimmedCount++;
        continue;
      }
    }

    nextEntities.push(ent);
  }

  return {nextEntities, trimmedCount};
}

/** Splits a line or polyline into two independent editable entities at click point (SEPARAR). */
export function breakEntityAtPoint(ent: CadEntity, clickWorld: Point2D): CadEntity[] | null {
  if (ent.type === 'line' && ent.points.length >= 2) {
    const [a, b] = ent.points;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-4) return null;
    const t = Math.max(0.08, Math.min(0.92, ((clickWorld.x - a.x) * dx + (clickWorld.y - a.y) * dy) / lenSq));
    const mid = {x: a.x + dx * t, y: a.y + dy * t};
    return [
      {...ent, points: [a, mid]},
      {
        ...JSON.parse(JSON.stringify(ent)),
        id: `ent-${Date.now()}-brk`,
        points: [mid, b],
      },
    ];
  }
  if (ent.type === 'polyline' && ent.points.length >= 3) {
    let bestIdx = 1;
    let bestDist = Infinity;
    for (let i = 1; i < ent.points.length - 1; i++) {
      const d = Math.hypot(ent.points[i].x - clickWorld.x, ent.points[i].y - clickWorld.y);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    const p1 = ent.points.slice(0, bestIdx + 1);
    const p2 = ent.points.slice(bestIdx);
    return [
      {...ent, closed: false, points: p1},
      {
        ...JSON.parse(JSON.stringify(ent)),
        id: `ent-${Date.now()}-brk`,
        closed: false,
        points: p2,
      },
    ];
  }
  return null;
}

/** Explodes rect, polygon, or polyline into individual editable `line` segments (DESCOMPONER / DP). */
export function explodeEntity(ent: CadEntity): CadEntity[] | null {
  if (ent.type !== 'rect' && ent.type !== 'polygon' && ent.type !== 'polyline') return null;
  const segs = getEntitySegments(ent);
  if (segs.length === 0) return null;
  return segs.map((s, idx) => ({
    id: `ent-${Date.now()}-exp-${idx}-${Math.floor(Math.random() * 999)}`,
    type: 'line',
    color: ent.color,
    strokeWidth: ent.strokeWidth,
    lineStyle: ent.lineStyle,
    layer: ent.layer,
    points: [s.a, s.b],
  }));
}

export function polygonAreaPx2(pts: Point2D[]): number {
  if (pts.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    sum += pts[i].x * pts[j].y - pts[j].x * pts[i].y;
  }
  return Math.abs(sum) / 2;
}

export function polygonPerimeterPx(pts: Point2D[], closed = true): number {
  if (pts.length < 2) return 0;
  let p = 0;
  const limit = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < limit; i++) {
    const j = (i + 1) % pts.length;
    p += Math.hypot(pts[j].x - pts[i].x, pts[j].y - pts[i].y);
  }
  return p;
}

export function pointInPolygon(pt: Point2D, poly: Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / Math.max(1e-9, yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Returns the polygon boundary of the smallest closed entity containing `pt`.
 * Supports rect, circle, ellipse, polygon, and closed polyline — just like AutoCAD HATCH pick-point!
 */
export function findClosedEntityAtPoint(
  pt: Point2D,
  entities: CadEntity[]
): {entity: CadEntity; areaPx2: number} | null {
  const hits: Array<{entity: CadEntity; areaPx2: number}> = [];

  for (const ent of entities) {
    if (ent.type === 'rect' && ent.points.length >= 2) {
      const x1 = Math.min(ent.points[0].x, ent.points[1].x);
      const y1 = Math.min(ent.points[0].y, ent.points[1].y);
      const x2 = Math.max(ent.points[0].x, ent.points[1].x);
      const y2 = Math.max(ent.points[0].y, ent.points[1].y);
      if (pt.x >= x1 && pt.x <= x2 && pt.y >= y1 && pt.y <= y2) {
        hits.push({entity: ent, areaPx2: (x2 - x1) * (y2 - y1)});
      }
    } else if (ent.type === 'circle' && ent.points.length >= 2) {
      const c = ent.points[0];
      const r = Math.hypot(ent.points[1].x - c.x, ent.points[1].y - c.y);
      if (Math.hypot(pt.x - c.x, pt.y - c.y) <= r) {
        hits.push({entity: ent, areaPx2: Math.PI * r * r});
      }
    } else if (ent.type === 'ellipse' && ent.points.length >= 2) {
      const cx = (ent.points[0].x + ent.points[1].x) / 2;
      const cy = (ent.points[0].y + ent.points[1].y) / 2;
      const rx = Math.max(1, Math.abs(ent.points[1].x - ent.points[0].x) / 2);
      const ry = Math.max(1, Math.abs(ent.points[1].y - ent.points[0].y) / 2);
      const norm = Math.pow((pt.x - cx) / rx, 2) + Math.pow((pt.y - cy) / ry, 2);
      if (norm <= 1) {
        hits.push({entity: ent, areaPx2: Math.PI * rx * ry});
      }
    } else if (ent.type === 'polygon' && ent.points.length >= 2) {
      const sides = ent.polygonSides ?? 6;
      const c = ent.points[0];
      const r = Math.hypot(ent.points[1].x - c.x, ent.points[1].y - c.y);
      const start = Math.atan2(ent.points[1].y - c.y, ent.points[1].x - c.x);
      const verts = Array.from({length: sides}, (_, i) => {
        const a = start + (i * Math.PI * 2) / sides;
        return {x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a)};
      });
      if (pointInPolygon(pt, verts)) {
        hits.push({entity: ent, areaPx2: polygonAreaPx2(verts)});
      }
    } else if (ent.type === 'polyline' && ent.points.length >= 3) {
      const cleanPts = dedupePolyPoints(ent.points);
      if (cleanPts.length >= 3) {
        const first = cleanPts[0];
        const last = cleanPts[cleanPts.length - 1];
        const isClosed = ent.closed || Math.hypot(first.x - last.x, first.y - last.y) <= 22;
        if (isClosed && pointInPolygon(pt, cleanPts)) {
          hits.push({entity: ent, areaPx2: polygonAreaPx2(cleanPts)});
        }
      }
    }
  }

  if (hits.length === 0) return null;
  hits.sort((a, b) => a.areaPx2 - b.areaPx2);
  return hits[0];
}

export interface ExactHatchBoundary {
  hatchShape: 'rect' | 'polygon' | 'circle' | 'ellipse';
  points: Point2D[];
  hatchCenter?: Point2D;
  hatchRx?: number;
  hatchRy?: number;
  areaPx2: number;
  sourceEntityId?: string;
}

function dedupePolyPoints(pts: Point2D[], eps = 0.75): Point2D[] {
  const out: Point2D[] = [];
  for (const p of pts) {
    if (out.length === 0 || Math.hypot(p.x - out[out.length - 1].x, p.y - out[out.length - 1].y) > eps) {
      out.push({x: p.x, y: p.y});
    }
  }
  if (out.length >= 2 && Math.hypot(out[0].x - out[out.length - 1].x, out[0].y - out[out.length - 1].y) <= eps) {
    out.pop();
  }
  return out;
}

function signedPolygonArea(pts: Point2D[]): number {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    sum += pts[i].x * pts[j].y - pts[j].x * pts[i].y;
  }
  return sum / 2;
}

/**
 * Single pass of planar half-edge face tracing with vertex snapping tolerance `tol`.
 * Prunes dangling degree-1 tails first and never poisons global visited edges on failed walks.
 */
function traceFaceWithTolerance(
  pt: Point2D,
  workSegs: Segment2D[],
  tol: number
): Point2D[] | null {
  // 1. Split every segment at all pairwise intersections
  const splitParams: number[][] = workSegs.map(() => [0, 1]);
  for (let i = 0; i < workSegs.length; i++) {
    const s1 = workSegs[i];
    const dx1 = s1.b.x - s1.a.x;
    const dy1 = s1.b.y - s1.a.y;
    for (let j = i + 1; j < workSegs.length; j++) {
      const s2 = workSegs[j];
      const dx2 = s2.b.x - s2.a.x;
      const dy2 = s2.b.y - s2.a.y;
      const denom = dx1 * dy2 - dy1 * dx2;
      if (Math.abs(denom) < 1e-6) continue;
      const t = ((s2.a.x - s1.a.x) * dy2 - (s2.a.y - s1.a.y) * dx2) / denom;
      const u = ((s2.a.x - s1.a.x) * dy1 - (s2.a.y - s1.a.y) * dx1) / denom;
      if (t >= -0.015 && t <= 1.015 && u >= -0.015 && u <= 1.015) {
        splitParams[i].push(Math.max(0, Math.min(1, t)));
        splitParams[j].push(Math.max(0, Math.min(1, u)));
      }
    }
  }

  // 2. Merge vertices within `tol` using running centroid so corners stay exact
  const verts: Array<{x: number; y: number; count: number}> = [];
  const getVertId = (p: Point2D): number => {
    let bestIdx = -1;
    let bestDist = tol;
    for (let i = 0; i < verts.length; i++) {
      const d = Math.hypot(verts[i].x - p.x, verts[i].y - p.y);
      if (d <= bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    if (bestIdx >= 0) {
      const v = verts[bestIdx];
      v.x = (v.x * v.count + p.x) / (v.count + 1);
      v.y = (v.y * v.count + p.y) / (v.count + 1);
      v.count += 1;
      return bestIdx;
    }
    verts.push({x: p.x, y: p.y, count: 1});
    return verts.length - 1;
  };

  // 3. Build undirected adjacency graph
  const adj = new Map<number, Set<number>>();
  const addEdge = (u: number, v: number) => {
    if (u === v) return;
    if (!adj.has(u)) adj.set(u, new Set());
    if (!adj.has(v)) adj.set(v, new Set());
    adj.get(u)!.add(v);
    adj.get(v)!.add(u);
  };

  for (let i = 0; i < workSegs.length; i++) {
    const s = workSegs[i];
    const params = splitParams[i].sort((a, b) => a - b);
    const uniq: number[] = [];
    for (const t of params) {
      if (uniq.length === 0 || t - uniq[uniq.length - 1] > 0.002) uniq.push(t);
    }
    for (let k = 0; k < uniq.length - 1; k++) {
      const pA = {x: s.a.x + (s.b.x - s.a.x) * uniq[k], y: s.a.y + (s.b.y - s.a.y) * uniq[k]};
      const pB = {x: s.a.x + (s.b.x - s.a.x) * uniq[k + 1], y: s.a.y + (s.b.y - s.a.y) * uniq[k + 1]};
      if (Math.hypot(pB.x - pA.x, pB.y - pA.y) > 1.2) {
        addEdge(getVertId(pA), getVertId(pB));
      }
    }
  }

  // 4. Iteratively prune degree-1 dangling spurs (keeps pure closed cycles!)
  const queue: number[] = [];
  adj.forEach((nbrs, u) => {
    if (nbrs.size <= 1) queue.push(u);
  });
  while (queue.length > 0) {
    const u = queue.pop()!;
    const nbrs = adj.get(u);
    if (!nbrs) continue;
    nbrs.forEach((v) => {
      const vn = adj.get(v);
      if (vn) {
        vn.delete(u);
        if (vn.size <= 1) queue.push(v);
      }
    });
    adj.delete(u);
  }

  if (adj.size < 3) return null;

  // 5. Sort neighbors around every vertex by outgoing angle
  const sortedAdj = new Map<number, number[]>();
  adj.forEach((nbrSet, u) => {
    const p = verts[u];
    const list = Array.from(nbrSet);
    list.sort(
      (a, b) =>
        Math.atan2(verts[a].y - p.y, verts[a].x - p.x) -
        Math.atan2(verts[b].y - p.y, verts[b].x - p.x)
    );
    sortedAdj.set(u, list);
  });

  // 6. Trace minimal faces — test BOTH turning directions independently so winding never drops a face
  const candidates: Array<{poly: Point2D[]; area: number}> = [];
  for (const turn of [-1, 1]) {
    const visitedHalf = new Set<string>();
    sortedAdj.forEach((nbrs, su) => {
      for (const sv of nbrs) {
        const startKey = `${su}->${sv}`;
        if (visitedHalf.has(startKey)) continue;

        const pathVisited = new Set<string>();
        const cycle: number[] = [];
        let cu = su;
        let cv = sv;
        let closed = false;
        let steps = 0;

        while (steps < 160) {
          const hk = `${cu}->${cv}`;
          if (pathVisited.has(hk)) break;
          pathVisited.add(hk);
          cycle.push(cu);

          const curNbrs = sortedAdj.get(cv);
          if (!curNbrs || curNbrs.length < 2) break;
          const backIdx = curNbrs.indexOf(cu);
          if (backIdx < 0) break;
          const nextIdx = (backIdx + turn + curNbrs.length) % curNbrs.length;
          const nw = curNbrs[nextIdx];
          cu = cv;
          cv = nw;
          steps++;
          if (cu === su && cv === sv) {
            closed = true;
            break;
          }
        }

        if (!closed || cycle.length < 3) continue;
        pathVisited.forEach((k) => visitedHalf.add(k));

        const poly = cycle.map((id) => ({x: verts[id].x, y: verts[id].y}));
        const absArea = Math.abs(signedPolygonArea(poly));
        if (absArea < 24 || absArea > 8_000_000) continue;
        if (pointInPolygon(pt, poly)) {
          candidates.push({poly, area: absArea});
        }
      }
    });
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.area - b.area);
  return candidates[0].poly;
}

/**
 * Planar half-edge face tracer: finds the EXACT smallest closed polygon formed by ANY
 * collection of intersecting lines, polylines, rects, polygons, or arcs that surrounds `pt`.
 * Runs a strict pass first, then a gap-bridging pass for freehand drawings.
 */
export function findClosedFaceFromSegments(
  pt: Point2D,
  entities: CadEntity[]
): Point2D[] | null {
  const segs: Segment2D[] = [];
  for (const ent of entities) {
    if (
      ent.type === 'hatch' ||
      ent.type === 'text' ||
      ent.type === 'dimension' ||
      ent.type === 'leader' ||
      ent.type === 'block'
    ) {
      continue;
    }
    const entSegs = getEntitySegments(ent);
    for (const s of entSegs) {
      if (Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y) > 1.2) segs.push(s);
    }
  }
  let workSegs = segs;
  if (workSegs.length > 260) {
    workSegs = [...segs]
      .sort((s1, s2) => {
        const m1 = Math.hypot((s1.a.x + s1.b.x) / 2 - pt.x, (s1.a.y + s1.b.y) / 2 - pt.y);
        const m2 = Math.hypot((s2.a.x + s2.b.x) / 2 - pt.x, (s2.a.y + s2.b.y) / 2 - pt.y);
        return m1 - m2;
      })
      .slice(0, 240);
  }
  if (workSegs.length < 3) return null;

  return (
    traceFaceWithTolerance(pt, workSegs, 4) ??
    traceFaceWithTolerance(pt, workSegs, 14)
  );
}

/**
 * Exact AutoCAD BHATCH / SMB boundary finder:
 * Computes BOTH single-entity closed shape AND planar intersecting-line face around `pt`,
 * and returns whichever encloses `pt` with the SMALLEST exact area!
 */
export function findClosedBoundaryAtPoint(
  pt: Point2D,
  entities: CadEntity[]
): ExactHatchBoundary | null {
  let singleBoundary: ExactHatchBoundary | null = null;
  const closedHit = findClosedEntityAtPoint(pt, entities);
  if (closedHit) {
    const e = closedHit.entity;
    if (e.type === 'circle' && e.points.length >= 2) {
      const c = e.points[0];
      const r = Math.hypot(e.points[1].x - c.x, e.points[1].y - c.y);
      singleBoundary = {
        hatchShape: 'circle',
        hatchCenter: {x: c.x, y: c.y},
        hatchRx: r,
        hatchRy: r,
        points: [
          {x: c.x - r, y: c.y - r},
          {x: c.x + r, y: c.y + r},
        ],
        areaPx2: closedHit.areaPx2,
        sourceEntityId: e.id,
      };
    } else if (e.type === 'ellipse' && e.points.length >= 2) {
      const cx = (e.points[0].x + e.points[1].x) / 2;
      const cy = (e.points[0].y + e.points[1].y) / 2;
      const rx = Math.abs(e.points[1].x - e.points[0].x) / 2;
      const ry = Math.abs(e.points[1].y - e.points[0].y) / 2;
      singleBoundary = {
        hatchShape: 'ellipse',
        hatchCenter: {x: cx, y: cy},
        hatchRx: rx,
        hatchRy: ry,
        points: [
          {x: cx - rx, y: cy - ry},
          {x: cx + rx, y: cy + ry},
        ],
        areaPx2: closedHit.areaPx2,
        sourceEntityId: e.id,
      };
    } else if (e.type === 'polygon' && e.points.length >= 2) {
      const sides = e.polygonSides ?? 6;
      const c = e.points[0];
      const r = Math.hypot(e.points[1].x - c.x, e.points[1].y - c.y);
      const start = Math.atan2(e.points[1].y - c.y, e.points[1].x - c.x);
      const verts = Array.from({length: sides}, (_, i) => {
        const a = start + (i * Math.PI * 2) / sides;
        return {x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a)};
      });
      singleBoundary = {
        hatchShape: 'polygon',
        points: verts,
        areaPx2: closedHit.areaPx2,
        sourceEntityId: e.id,
      };
    } else if (e.type === 'polyline' && e.points.length >= 3) {
      singleBoundary = {
        hatchShape: 'polygon',
        points: dedupePolyPoints(e.points),
        areaPx2: closedHit.areaPx2,
        sourceEntityId: e.id,
      };
    } else if (e.type === 'rect' && e.points.length >= 2) {
      const x1 = Math.min(e.points[0].x, e.points[1].x);
      const y1 = Math.min(e.points[0].y, e.points[1].y);
      const x2 = Math.max(e.points[0].x, e.points[1].x);
      const y2 = Math.max(e.points[0].y, e.points[1].y);
      singleBoundary = {
        hatchShape: 'rect',
        points: [
          {x: x1, y: y1},
          {x: x2, y: y2},
        ],
        areaPx2: closedHit.areaPx2,
        sourceEntityId: e.id,
      };
    }
  }

  // Always trace planar faces too — so intersecting lines inside a closed shape split it into exact sub-regions!
  const facePoly = findClosedFaceFromSegments(pt, entities);
  const faceBoundary: ExactHatchBoundary | null =
    facePoly && facePoly.length >= 3
      ? {
          hatchShape: 'polygon',
          points: facePoly,
          areaPx2: polygonAreaPx2(facePoly),
        }
      : null;

  if (singleBoundary && faceBoundary) {
    // Prefer single smooth curve (circle/ellipse) if its area matches or beats polygonized version
    if (
      (singleBoundary.hatchShape === 'circle' || singleBoundary.hatchShape === 'ellipse') &&
      faceBoundary.areaPx2 >= singleBoundary.areaPx2 * 0.92
    ) {
      return singleBoundary;
    }
    return faceBoundary.areaPx2 < singleBoundary.areaPx2 * 0.97
      ? faceBoundary
      : singleBoundary;
  }

  return singleBoundary ?? faceBoundary;
}

/**
 * Simple ray-cast enclosure finder for AutoCAD HATCH inside an area bounded by loose lines.
 * Checks if rays in 4 cardinal directions hit segments to form a rectangular enclosure.
 */
export function findBoundedRectHatch(
  pt: Point2D,
  entities: CadEntity[]
): [Point2D, Point2D] | null {
  const dirs: Point2D[] = [
    {x: -1, y: 0},
    {x: 1, y: 0},
    {x: 0, y: -1},
    {x: 0, y: 1},
  ];
  const dists: number[] = [];
  for (const dir of dirs) {
    let bestT = Infinity;
    for (const ent of entities) {
      for (const seg of getEntitySegments(ent)) {
        const hit = raySegmentIntersection(pt, dir, seg);
        if (hit && hit.t > 0.5 && hit.t < bestT) bestT = hit.t;
      }
    }
    if (!Number.isFinite(bestT)) return null;
    dists.push(bestT);
  }
  const left = pt.x - dists[0];
  const right = pt.x + dists[1];
  const top = pt.y - dists[2];
  const bottom = pt.y + dists[3];
  if (right - left < 6 || bottom - top < 6 || (right - left) * (bottom - top) > 2_000_000) {
    return null;
  }
  return [
    {x: left, y: top},
    {x: right, y: bottom},
  ];
}

/** Converts connected line entities starting from `seed` into a single closed polyline (REGION). */
export function createRegionFromConnectedLines(
  seed: CadEntity,
  entities: CadEntity[],
  tol = 8
): {region: CadEntity; consumedIds: string[]} | null {
  if (seed.type !== 'line' || seed.points.length < 2) return null;
  const linePool = entities.filter((e) => e.type === 'line' && e.points.length >= 2);
  const used = new Set<string>([seed.id]);
  const ordered: Point2D[] = [seed.points[0], seed.points[1]];

  let extended = true;
  while (extended && ordered.length < 60) {
    extended = false;
    const head = ordered[ordered.length - 1];
    const start = ordered[0];
    if (ordered.length >= 3 && Math.hypot(head.x - start.x, head.y - start.y) <= tol) {
      ordered.pop();
      break;
    }
    for (const cand of linePool) {
      if (used.has(cand.id)) continue;
      const [a, b] = cand.points;
      if (Math.hypot(a.x - head.x, a.y - head.y) <= tol) {
        used.add(cand.id);
        ordered.push(b);
        extended = true;
        break;
      }
      if (Math.hypot(b.x - head.x, b.y - head.y) <= tol) {
        used.add(cand.id);
        ordered.push(a);
        extended = true;
        break;
      }
    }
  }

  if (used.size < 3) return null;
  return {
    region: {
      id: `ent-${Date.now()}-reg`,
      type: 'polyline',
      color: seed.color,
      fillColor: seed.color,
      fillOpacity: 0.14,
      strokeWidth: seed.strokeWidth,
      lineStyle: seed.lineStyle,
      layer: seed.layer,
      closed: true,
      points: ordered,
    },
    consumedIds: Array.from(used),
  };
}
