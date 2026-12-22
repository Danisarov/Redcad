import {
  FATHOM_TO_METERS,
  type CadEntity,
  type OsnapMode,
  type OsnapSettings,
  type Point2D,
} from '../types/net';
import {PX_PER_BZ_DEPTH, type ComputedBodyLayout, type PlanLayout} from './layout';

export interface SnapResult {
  point: Point2D;
  mode: OsnapMode;
  label: string;
}

export interface Segment2D {
  a: Point2D;
  b: Point2D;
}

export interface BBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function getEntitySegments(ent: CadEntity): Segment2D[] {
  const segs: Segment2D[] = [];
  if (ent.type === 'line' || ent.type === 'dimension' || ent.type === 'leader') {
    if (ent.points.length >= 2) segs.push({a: ent.points[0], b: ent.points[1]});
  } else if (ent.type === 'polyline') {
    for (let i = 0; i < ent.points.length - 1; i++) {
      segs.push({a: ent.points[i], b: ent.points[i + 1]});
    }
    if (ent.closed && ent.points.length >= 3) {
      segs.push({a: ent.points[ent.points.length - 1], b: ent.points[0]});
    }
  } else if (ent.type === 'rect' && ent.points.length >= 2) {
    const x1 = Math.min(ent.points[0].x, ent.points[1].x);
    const y1 = Math.min(ent.points[0].y, ent.points[1].y);
    const x2 = Math.max(ent.points[0].x, ent.points[1].x);
    const y2 = Math.max(ent.points[0].y, ent.points[1].y);
    const p1 = {x: x1, y: y1};
    const p2 = {x: x2, y: y1};
    const p3 = {x: x2, y: y2};
    const p4 = {x: x1, y: y2};
    segs.push({a: p1, b: p2}, {a: p2, b: p3}, {a: p3, b: p4}, {a: p4, b: p1});
  } else if (ent.type === 'hatch') {
    if (ent.hatchShape === 'polygon' && ent.points.length >= 3) {
      for (let i = 0; i < ent.points.length; i++) {
        segs.push({a: ent.points[i], b: ent.points[(i + 1) % ent.points.length]});
      }
    } else if ((!ent.hatchShape || ent.hatchShape === 'rect') && ent.points.length >= 2) {
      const x1 = Math.min(ent.points[0].x, ent.points[1].x);
      const y1 = Math.min(ent.points[0].y, ent.points[1].y);
      const x2 = Math.max(ent.points[0].x, ent.points[1].x);
      const y2 = Math.max(ent.points[0].y, ent.points[1].y);
      const p1 = {x: x1, y: y1};
      const p2 = {x: x2, y: y1};
      const p3 = {x: x2, y: y2};
      const p4 = {x: x1, y: y2};
      segs.push({a: p1, b: p2}, {a: p2, b: p3}, {a: p3, b: p4}, {a: p4, b: p1});
    }
  } else if (ent.type === 'polygon' && ent.points.length >= 2) {
    const sides = ent.polygonSides ?? 6;
    const c = ent.points[0];
    const r = Math.hypot(ent.points[1].x - c.x, ent.points[1].y - c.y);
    const start = Math.atan2(ent.points[1].y - c.y, ent.points[1].x - c.x);
    const verts: Point2D[] = Array.from({length: sides}, (_, i) => {
      const ang = start + (i * Math.PI * 2) / sides;
      return {x: c.x + r * Math.cos(ang), y: c.y + r * Math.sin(ang)};
    });
    for (let i = 0; i < verts.length; i++) {
      segs.push({a: verts[i], b: verts[(i + 1) % verts.length]});
    }
  } else if (ent.type === 'arc' && ent.points.length >= 3) {
    const [p1, p2, ctrl] = ent.points;
    const steps = 12;
    let prev = p1;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const nx = (1 - t) * (1 - t) * p1.x + 2 * (1 - t) * t * ctrl.x + t * t * p2.x;
      const ny = (1 - t) * (1 - t) * p1.y + 2 * (1 - t) * t * ctrl.y + t * t * p2.y;
      const next = {x: nx, y: ny};
      segs.push({a: prev, b: next});
      prev = next;
    }
  }
  return segs;
}

function segmentIntersection(s1: Segment2D, s2: Segment2D): Point2D | null {
  const x1 = s1.a.x;
  const y1 = s1.a.y;
  const x2 = s1.b.x;
  const y2 = s1.b.y;
  const x3 = s2.a.x;
  const y3 = s2.a.y;
  const x4 = s2.b.x;
  const y4 = s2.b.y;

  const denom = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
  if (Math.abs(denom) < 1e-6) return null;

  const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / denom;
  const u = -((x1 - x2) * (y1 - y3) - (y1 - y2) * (x1 - x3)) / denom;

  if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
    return {x: x1 + t * (x2 - x1), y: y1 + t * (y2 - y1)};
  }
  return null;
}

function closestPointOnSegment(p: Point2D, s: Segment2D): {pt: Point2D; t: number; dist: number} {
  const dx = s.b.x - s.a.x;
  const dy = s.b.y - s.a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) {
    return {pt: s.a, t: 0, dist: Math.hypot(p.x - s.a.x, p.y - s.a.y)};
  }
  const t = Math.max(0, Math.min(1, ((p.x - s.a.x) * dx + (p.y - s.a.y) * dy) / lenSq));
  const pt = {x: s.a.x + t * dx, y: s.a.y + t * dy};
  return {pt, t, dist: Math.hypot(p.x - pt.x, p.y - pt.y)};
}

export function findOsnapPoint(
  raw: Point2D,
  entities: CadEntity[],
  layout: PlanLayout,
  settings: OsnapSettings,
  zoom: number,
  anchor?: Point2D
): SnapResult | null {
  const threshold = 18 / Math.max(0.25, zoom);
  const candidates: Array<{res: SnapResult; dist: number; priority: number}> = [];

  const pushCandidate = (pt: Point2D, mode: OsnapMode, label: string, priority: number) => {
    const dist = Math.hypot(raw.x - pt.x, raw.y - pt.y);
    if (dist <= threshold) {
      candidates.push({res: {point: pt, mode, label}, dist, priority});
    }
  };

  // Collect all geometric segments for intersection / perpendicular / nearest
  const allSegs: Segment2D[] = [];

  // Body vertices & edges
  for (const cb of layout.bodies) {
    const tl = {x: cb.x, y: cb.topY};
    const tr = {x: cb.x + cb.width, y: cb.topY};
    const bl = {x: cb.x, y: cb.bottomStartY};
    const br = {x: cb.x + cb.width, y: cb.bottomEndY};
    if (settings.endpoint) {
      pushCandidate(tl, 'endpoint', 'Punto final', 0);
      pushCandidate(tr, 'endpoint', 'Punto final', 0);
      pushCandidate(bl, 'endpoint', 'Punto final', 0);
      pushCandidate(br, 'endpoint', 'Punto final', 0);
    }
    if (settings.midpoint) {
      pushCandidate({x: (tl.x + tr.x) / 2, y: tl.y}, 'midpoint', 'Punto medio', 1);
      pushCandidate({x: (bl.x + br.x) / 2, y: (bl.y + br.y) / 2}, 'midpoint', 'Punto medio', 1);
      pushCandidate({x: tl.x, y: (tl.y + bl.y) / 2}, 'midpoint', 'Punto medio', 1);
      pushCandidate({x: tr.x, y: (tr.y + br.y) / 2}, 'midpoint', 'Punto medio', 1);
    }
    if (settings.center) {
      pushCandidate(
        {x: cb.x + cb.width / 2, y: (tl.y + (bl.y + br.y) / 2) / 2},
        'center',
        'Centro',
        2
      );
    }
    allSegs.push({a: tl, b: tr}, {a: tr, b: br}, {a: br, b: bl}, {a: bl, b: tl});
  }

  // CAD entity snap points
  for (const ent of entities) {
    const segs = getEntitySegments(ent);
    allSegs.push(...segs);

    if (settings.endpoint) {
      for (const s of segs) {
        pushCandidate(s.a, 'endpoint', 'Punto final', 0);
        pushCandidate(s.b, 'endpoint', 'Punto final', 0);
      }
      if (ent.type === 'text' || ent.type === 'table' || ent.type === 'block') {
        if (ent.points[0]) pushCandidate(ent.points[0], 'endpoint', 'Inserción', 0);
      }
    }

    if (settings.midpoint) {
      for (const s of segs) {
        pushCandidate(
          {x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2},
          'midpoint',
          'Punto medio',
          1
        );
      }
    }

    if (ent.type === 'circle' && ent.points.length >= 2) {
      const c = ent.points[0];
      const r = Math.hypot(ent.points[1].x - c.x, ent.points[1].y - c.y);
      if (settings.center) pushCandidate(c, 'center', 'Centro', 2);
      if (settings.quadrant) {
        pushCandidate({x: c.x + r, y: c.y}, 'quadrant', 'Cuadrante', 2);
        pushCandidate({x: c.x - r, y: c.y}, 'quadrant', 'Cuadrante', 2);
        pushCandidate({x: c.x, y: c.y + r}, 'quadrant', 'Cuadrante', 2);
        pushCandidate({x: c.x, y: c.y - r}, 'quadrant', 'Cuadrante', 2);
      }
    } else if (ent.type === 'ellipse' && ent.points.length >= 2) {
      const cx = (ent.points[0].x + ent.points[1].x) / 2;
      const cy = (ent.points[0].y + ent.points[1].y) / 2;
      const rx = Math.abs(ent.points[1].x - ent.points[0].x) / 2;
      const ry = Math.abs(ent.points[1].y - ent.points[0].y) / 2;
      if (settings.center) pushCandidate({x: cx, y: cy}, 'center', 'Centro', 2);
      if (settings.quadrant) {
        pushCandidate({x: cx + rx, y: cy}, 'quadrant', 'Cuadrante', 2);
        pushCandidate({x: cx - rx, y: cy}, 'quadrant', 'Cuadrante', 2);
        pushCandidate({x: cx, y: cy + ry}, 'quadrant', 'Cuadrante', 2);
        pushCandidate({x: cx, y: cy - ry}, 'quadrant', 'Cuadrante', 2);
      }
    } else if ((ent.type === 'rect' || ent.type === 'hatch') && ent.points.length >= 2) {
      if (settings.center) {
        pushCandidate(
          {
            x: (ent.points[0].x + ent.points[1].x) / 2,
            y: (ent.points[0].y + ent.points[1].y) / 2,
          },
          'center',
          'Centro',
          2
        );
      }
    } else if (ent.type === 'polygon' && ent.points.length >= 2) {
      if (settings.center) pushCandidate(ent.points[0], 'center', 'Centro', 2);
    }
  }

  // Intersections (bounded for performance)
  if (settings.intersection && allSegs.length > 1 && allSegs.length <= 250) {
    for (let i = 0; i < allSegs.length; i++) {
      for (let j = i + 1; j < allSegs.length; j++) {
        const inter = segmentIntersection(allSegs[i], allSegs[j]);
        if (inter) {
          pushCandidate(inter, 'intersection', 'Intersección', 1);
        }
      }
    }
  }

  // Perpendicular from active drawing anchor
  if (settings.perpendicular && anchor) {
    for (const s of allSegs) {
      const dx = s.b.x - s.a.x;
      const dy = s.b.y - s.a.y;
      const lenSq = dx * dx + dy * dy;
      if (lenSq < 1e-6) continue;
      const t = ((anchor.x - s.a.x) * dx + (anchor.y - s.a.y) * dy) / lenSq;
      if (t >= 0 && t <= 1) {
        const foot = {x: s.a.x + t * dx, y: s.a.y + t * dy};
        pushCandidate(foot, 'perpendicular', 'Perpendicular', 2);
      }
    }
  }

  // Nearest point on segment
  if (settings.nearest) {
    for (const s of allSegs) {
      const cp = closestPointOnSegment(raw, s);
      if (cp.dist <= threshold) {
        pushCandidate(cp.pt, 'nearest', 'Cercano', 4);
      }
    }
  }

  if (candidates.length > 0) {
    candidates.sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      return a.dist - b.dist;
    });
    return candidates[0].res;
  }

  // Grid snap fallback
  if (settings.grid) {
    const gridStep = PX_PER_BZ_DEPTH * 5;
    const gx = Math.round(raw.x / gridStep) * gridStep;
    const gy = Math.round(raw.y / gridStep) * gridStep;
    if (Math.hypot(raw.x - gx, raw.y - gy) <= threshold * 0.75) {
      return {point: {x: gx, y: gy}, mode: 'grid', label: 'Rejilla'};
    }
  }

  return null;
}

export function getEntityBBox(ent: CadEntity): BBox {
  if (ent.points.length === 0) return {minX: 0, minY: 0, maxX: 0, maxY: 0};

  if (ent.type === 'circle' && ent.points.length >= 2) {
    const c = ent.points[0];
    const r = Math.hypot(ent.points[1].x - c.x, ent.points[1].y - c.y);
    return {minX: c.x - r, minY: c.y - r, maxX: c.x + r, maxY: c.y + r};
  }
  if (ent.type === 'polygon' && ent.points.length >= 2) {
    const c = ent.points[0];
    const r = Math.hypot(ent.points[1].x - c.x, ent.points[1].y - c.y);
    return {minX: c.x - r, minY: c.y - r, maxX: c.x + r, maxY: c.y + r};
  }
  if (ent.type === 'hatch' && (ent.hatchShape === 'circle' || ent.hatchShape === 'ellipse') && ent.hatchCenter) {
    const rx = ent.hatchRx ?? 10;
    const ry = ent.hatchRy ?? rx;
    return {
      minX: ent.hatchCenter.x - rx,
      minY: ent.hatchCenter.y - ry,
      maxX: ent.hatchCenter.x + rx,
      maxY: ent.hatchCenter.y + ry,
    };
  }
  if (ent.type === 'text') {
    const p = ent.points[0];
    const fs = ent.fontSize ?? 13;
    const w = Math.max(24, (ent.text?.length ?? 4) * fs * 0.62);
    return {minX: p.x, minY: p.y - fs, maxX: p.x + w, maxY: p.y + 4};
  }
  if (ent.type === 'table') {
    const p = ent.points[0];
    const rows = ent.tableRows?.length ?? 1;
    return {minX: p.x, minY: p.y, maxX: p.x + 136, maxY: p.y + rows * 18};
  }
  if (ent.type === 'block') {
    const p = ent.points[0];
    return {minX: p.x - 14, minY: p.y - 10, maxX: p.x + 14, maxY: p.y + 10};
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of ent.points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return {minX, minY, maxX, maxY};
}

export function normalizeBox(p1: Point2D, p2: Point2D): BBox {
  return {
    minX: Math.min(p1.x, p2.x),
    minY: Math.min(p1.y, p2.y),
    maxX: Math.max(p1.x, p2.x),
    maxY: Math.max(p1.y, p2.y),
  };
}

export function entityMatchesSelectionBox(
  ent: CadEntity,
  box: BBox,
  crossing: boolean
): boolean {
  const b = getEntityBBox(ent);
  if (!crossing) {
    // Window selection (left -> right): fully inside box
    return b.minX >= box.minX && b.maxX <= box.maxX && b.minY >= box.minY && b.maxY <= box.maxY;
  }
  // Crossing selection (right -> left): overlaps box
  return !(b.maxX < box.minX || b.minX > box.maxX || b.maxY < box.minY || b.minY > box.maxY);
}

export function bodyMatchesSelectionBox(
  cb: ComputedBodyLayout,
  box: BBox,
  crossing: boolean,
  includeTables: boolean,
  botTableY: number
): boolean {
  const minX = cb.x;
  const maxX = cb.x + cb.width;
  const polyMinY = cb.topY;
  const polyMaxY = Math.max(cb.bottomStartY, cb.bottomEndY);

  if (!crossing) {
    // Window selection (left -> right): body polygon fully inside box
    return (
      minX >= box.minX &&
      maxX <= box.maxX &&
      polyMinY >= box.minY &&
      polyMaxY <= box.maxY
    );
  }
  // Crossing selection (right -> left): overlaps body or its table columns
  const colMinY = includeTables ? 60 : polyMinY;
  const colMaxY = includeTables ? botTableY + 108 : polyMaxY;
  return !(maxX < box.minX || minX > box.maxX || colMaxY < box.minY || colMinY > box.maxY);
}

export interface EntityMeasurements {
  lengthPx: number;
  lengthBz: number;
  lengthM: number;
  areaPx2?: number;
  areaBz2?: number;
  areaM2?: number;
  radiusPx?: number;
  diameterPx?: number;
  angleDeg?: number;
}

export function measureEntity(ent: CadEntity): EntityMeasurements {
  let lengthPx = 0;
  let areaPx2: number | undefined;
  let radiusPx: number | undefined;
  let diameterPx: number | undefined;
  let angleDeg: number | undefined;

  if (ent.type === 'line' || ent.type === 'dimension' || ent.type === 'leader') {
    if (ent.points.length >= 2) {
      const dx = ent.points[1].x - ent.points[0].x;
      const dy = ent.points[1].y - ent.points[0].y;
      lengthPx = Math.hypot(dx, dy);
      angleDeg = ((-Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
    }
  } else if (ent.type === 'polyline') {
    for (let i = 0; i < ent.points.length - 1; i++) {
      lengthPx += Math.hypot(ent.points[i + 1].x - ent.points[i].x, ent.points[i + 1].y - ent.points[i].y);
    }
    const isClosed =
      ent.closed ||
      (ent.points.length >= 3 &&
        Math.hypot(
          ent.points[0].x - ent.points[ent.points.length - 1].x,
          ent.points[0].y - ent.points[ent.points.length - 1].y
        ) < 6);
    if (isClosed && ent.points.length >= 3) {
      if (ent.closed) {
        lengthPx += Math.hypot(
          ent.points[0].x - ent.points[ent.points.length - 1].x,
          ent.points[0].y - ent.points[ent.points.length - 1].y
        );
      }
      let sum = 0;
      for (let i = 0; i < ent.points.length; i++) {
        const j = (i + 1) % ent.points.length;
        sum += ent.points[i].x * ent.points[j].y - ent.points[j].x * ent.points[i].y;
      }
      areaPx2 = Math.abs(sum) / 2;
    }
  } else if (ent.type === 'rect' && ent.points.length >= 2) {
    const w = Math.abs(ent.points[1].x - ent.points[0].x);
    const h = Math.abs(ent.points[1].y - ent.points[0].y);
    lengthPx = 2 * (w + h);
    areaPx2 = w * h;
  } else if (ent.type === 'hatch') {
    if (ent.hatchShape === 'circle' && ent.hatchRx) {
      const r = ent.hatchRx;
      radiusPx = r;
      diameterPx = r * 2;
      lengthPx = 2 * Math.PI * r;
      areaPx2 = Math.PI * r * r;
    } else if (ent.hatchShape === 'ellipse' && ent.hatchRx && ent.hatchRy) {
      const rx = ent.hatchRx;
      const ry = ent.hatchRy;
      const h = Math.pow(rx - ry, 2) / Math.max(1e-6, Math.pow(rx + ry, 2));
      lengthPx = Math.PI * (rx + ry) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h)));
      areaPx2 = Math.PI * rx * ry;
      radiusPx = (rx + ry) / 2;
      diameterPx = rx + ry;
    } else if (ent.hatchShape === 'polygon' && ent.points.length >= 3) {
      let sum = 0;
      for (let i = 0; i < ent.points.length; i++) {
        const j = (i + 1) % ent.points.length;
        sum += ent.points[i].x * ent.points[j].y - ent.points[j].x * ent.points[i].y;
        lengthPx += Math.hypot(ent.points[j].x - ent.points[i].x, ent.points[j].y - ent.points[i].y);
      }
      areaPx2 = Math.abs(sum) / 2;
    } else if (ent.points.length >= 2) {
      const w = Math.abs(ent.points[1].x - ent.points[0].x);
      const h = Math.abs(ent.points[1].y - ent.points[0].y);
      lengthPx = 2 * (w + h);
      areaPx2 = w * h;
    }
  } else if (ent.type === 'circle' && ent.points.length >= 2) {
    const r = Math.hypot(ent.points[1].x - ent.points[0].x, ent.points[1].y - ent.points[0].y);
    radiusPx = r;
    diameterPx = r * 2;
    lengthPx = 2 * Math.PI * r;
    areaPx2 = Math.PI * r * r;
  } else if (ent.type === 'ellipse' && ent.points.length >= 2) {
    const rx = Math.abs(ent.points[1].x - ent.points[0].x) / 2;
    const ry = Math.abs(ent.points[1].y - ent.points[0].y) / 2;
    const h = Math.pow(rx - ry, 2) / Math.max(1e-6, Math.pow(rx + ry, 2));
    lengthPx = Math.PI * (rx + ry) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h)));
    areaPx2 = Math.PI * rx * ry;
    radiusPx = (rx + ry) / 2;
    diameterPx = rx + ry;
  } else if (ent.type === 'polygon' && ent.points.length >= 2) {
    const sides = ent.polygonSides ?? 6;
    const r = Math.hypot(ent.points[1].x - ent.points[0].x, ent.points[1].y - ent.points[0].y);
    const sideLen = 2 * r * Math.sin(Math.PI / sides);
    radiusPx = r;
    diameterPx = r * 2;
    lengthPx = sides * sideLen;
    areaPx2 = 0.5 * sides * r * r * Math.sin((2 * Math.PI) / sides);
  } else if (ent.type === 'arc' && ent.points.length >= 3) {
    const segs = getEntitySegments(ent);
    lengthPx = segs.reduce((acc, s) => acc + Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y), 0);
    const [p1, p2] = ent.points;
    angleDeg = ((-Math.atan2(p2.y - p1.y, p2.x - p1.x) * 180) / Math.PI + 360) % 360;
  }

  const lengthBz = lengthPx / PX_PER_BZ_DEPTH;
  const lengthM = lengthBz * FATHOM_TO_METERS;
  const areaBz2 = areaPx2 !== undefined ? areaPx2 / (PX_PER_BZ_DEPTH * PX_PER_BZ_DEPTH) : undefined;
  const areaM2 = areaBz2 !== undefined ? areaBz2 * FATHOM_TO_METERS * FATHOM_TO_METERS : undefined;

  return {lengthPx, lengthBz, lengthM, areaPx2, areaBz2, areaM2, radiusPx, diameterPx, angleDeg};
}
