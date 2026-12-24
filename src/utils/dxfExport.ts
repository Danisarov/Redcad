import {
  DEFAULT_LAYERS,
  type CadEntity,
  type NetPlan,
} from '../types/net';
import {getMetersPerPx} from './units';

// Standard AutoCAD ACI palette approximation (indices 1..9 + common hues)
const ACI_PALETTE: Array<{index: number; r: number; g: number; b: number}> = [
  {index: 1, r: 255, g: 0, b: 0},
  {index: 2, r: 255, g: 255, b: 0},
  {index: 3, r: 0, g: 255, b: 0},
  {index: 4, r: 0, g: 255, b: 255},
  {index: 5, r: 0, g: 0, b: 255},
  {index: 6, r: 255, g: 0, b: 255},
  {index: 7, r: 255, g: 255, b: 255},
  {index: 8, r: 128, g: 128, b: 128},
  {index: 9, r: 192, g: 192, b: 192},
  {index: 30, r: 255, g: 127, b: 0},
  {index: 140, r: 56, g: 189, b: 248},
  {index: 81, r: 132, g: 204, b: 22},
  {index: 110, r: 16, g: 185, b: 129},
  {index: 42, r: 251, g: 191, b: 36},
  {index: 201, r: 168, g: 85, b: 247},
  {index: 190, r: 99, g: 102, b: 241},
];

function hexToAci(hex?: string): number {
  if (!hex) return 7;
  const clean = hex.trim().replace('#', '');
  if (clean.length !== 6) return 7;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return 7;
  let best = 7;
  let bestDist = Infinity;
  for (const c of ACI_PALETTE) {
    const d = (r - c.r) ** 2 + (g - c.g) ** 2 + (b - c.b) ** 2;
    if (d < bestDist) {
      bestDist = d;
      best = c.index;
    }
  }
  return best;
}

function lineStyleToDxf(style?: string): string {
  switch (style) {
    case 'dashed':
    case 'hidden':
      return 'DASHED';
    case 'longdash':
      return 'DASHED2';
    case 'dashdot':
    case 'center':
      return 'CENTER';
    case 'dashdotdot':
      return 'PHANTOM';
    case 'dotted':
      return 'DOT';
    default:
      return 'CONTINUOUS';
  }
}

function sanitizeLayerName(name: string): string {
  const cleaned = name.replace(/[<>/\\\":;?*|=,']/g, '_').trim();
  return cleaned || '0';
}

function sanitizeDxfText(text: string): string {
  return text
    .replace(/\r?\n/g, '\\P')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}

function fmt(n: number): string {
  if (!Number.isFinite(n)) return '0';
  return Number(n.toFixed(4)).toString();
}

function pushEntity(out: string[], ent: CadEntity, scale: number) {
  const layer = sanitizeLayerName(ent.layer || '0');
  const aci = hexToAci(ent.color);
  const lt = lineStyleToDxf(ent.lineStyle);

  // Flip Y so canvas Y-down maps cleanly to AutoCAD Y-up
  const sx = (x: number) => x * scale;
  const sy = (y: number) => -y * scale;

  const pushHeader = (type: string) => {
    out.push('0', type, '8', layer, '6', lt, '62', String(aci));
  };

  if (ent.type === 'line' && ent.points.length >= 2) {
    pushHeader('LINE');
    out.push(
      '10', fmt(sx(ent.points[0].x)),
      '20', fmt(sy(ent.points[0].y)),
      '30', '0',
      '11', fmt(sx(ent.points[1].x)),
      '21', fmt(sy(ent.points[1].y)),
      '31', '0'
    );
    return;
  }

  if (ent.type === 'polyline' && ent.points.length >= 2) {
    pushHeader('LWPOLYLINE');
    out.push('90', String(ent.points.length), '70', ent.closed ? '1' : '0');
    for (const p of ent.points) {
      out.push('10', fmt(sx(p.x)), '20', fmt(sy(p.y)));
    }
    return;
  }

  if ((ent.type === 'rect' || ent.type === 'hatch') && ent.points.length >= 2) {
    const pts =
      ent.points.length > 2
        ? ent.points
        : [
            {x: ent.points[0].x, y: ent.points[0].y},
            {x: ent.points[1].x, y: ent.points[0].y},
            {x: ent.points[1].x, y: ent.points[1].y},
            {x: ent.points[0].x, y: ent.points[1].y},
          ];
    if (ent.type === 'hatch' && ent.hatchShape === 'circle' && ent.hatchCenter && ent.hatchRx) {
      pushHeader('CIRCLE');
      out.push(
        '10', fmt(sx(ent.hatchCenter.x)),
        '20', fmt(sy(ent.hatchCenter.y)),
        '30', '0',
        '40', fmt(Math.abs(ent.hatchRx * scale))
      );
      return;
    }
    pushHeader('LWPOLYLINE');
    out.push('90', String(pts.length), '70', '1');
    for (const p of pts) {
      out.push('10', fmt(sx(p.x)), '20', fmt(sy(p.y)));
    }
    return;
  }

  if (ent.type === 'polygon' && ent.points.length >= 2) {
    const c = ent.points[0];
    const e = ent.points[1];
    const sides = Math.max(3, ent.polygonSides ?? 6);
    const r = Math.hypot(e.x - c.x, e.y - c.y);
    const startAng = Math.atan2(e.y - c.y, e.x - c.x);
    pushHeader('LWPOLYLINE');
    out.push('90', String(sides), '70', '1');
    for (let i = 0; i < sides; i++) {
      const a = startAng + (i * Math.PI * 2) / sides;
      out.push('10', fmt(sx(c.x + r * Math.cos(a))), '20', fmt(sy(c.y + r * Math.sin(a))));
    }
    return;
  }

  if (ent.type === 'circle' && ent.points.length >= 2) {
    const r = Math.hypot(
      ent.points[1].x - ent.points[0].x,
      ent.points[1].y - ent.points[0].y
    );
    pushHeader('CIRCLE');
    out.push(
      '10', fmt(sx(ent.points[0].x)),
      '20', fmt(sy(ent.points[0].y)),
      '30', '0',
      '40', fmt(Math.max(0.001, r * scale))
    );
    return;
  }

  if (ent.type === 'ellipse' && ent.points.length >= 2) {
    const cx = (ent.points[0].x + ent.points[1].x) / 2;
    const cy = (ent.points[0].y + ent.points[1].y) / 2;
    const rx = Math.max(0.001, Math.abs(ent.points[1].x - ent.points[0].x) / 2);
    const ry = Math.max(0.001, Math.abs(ent.points[1].y - ent.points[0].y) / 2);
    const majorX = rx >= ry ? rx * scale : 0;
    const majorY = rx >= ry ? 0 : ry * scale;
    const ratio = rx >= ry ? ry / rx : rx / ry;
    pushHeader('ELLIPSE');
    out.push(
      '10', fmt(sx(cx)),
      '20', fmt(sy(cy)),
      '30', '0',
      '11', fmt(majorX),
      '21', fmt(majorY),
      '31', '0',
      '40', fmt(Math.max(0.01, Math.min(1, ratio))),
      '41', '0',
      '42', fmt(Math.PI * 2)
    );
    return;
  }

  if (ent.type === 'arc' && ent.points.length >= 3) {
    const [p1, p2, p3] = ent.points;
    const d = 2 * (p1.x * (p2.y - p3.y) + p2.x * (p3.y - p1.y) + p3.x * (p1.y - p2.y));
    if (Math.abs(d) > 1e-4) {
      const ux =
        ((p1.x ** 2 + p1.y ** 2) * (p2.y - p3.y) +
          (p2.x ** 2 + p2.y ** 2) * (p3.y - p1.y) +
          (p3.x ** 2 + p3.y ** 2) * (p1.y - p2.y)) /
        d;
      const uy =
        ((p1.x ** 2 + p1.y ** 2) * (p3.x - p2.x) +
          (p2.x ** 2 + p2.y ** 2) * (p1.x - p3.x) +
          (p3.x ** 2 + p3.y ** 2) * (p2.x - p1.x)) /
        d;
      const r = Math.hypot(p1.x - ux, p1.y - uy);
      const a1 = ((Math.atan2(-(p1.y - uy), p1.x - ux) * 180) / Math.PI + 360) % 360;
      const a3 = ((Math.atan2(-(p3.y - uy), p3.x - ux) * 180) / Math.PI + 360) % 360;
      pushHeader('ARC');
      out.push(
        '10', fmt(sx(ux)),
        '20', fmt(sy(uy)),
        '30', '0',
        '40', fmt(r * scale),
        '50', fmt(a1),
        '51', fmt(a3)
      );
      return;
    }
    pushHeader('LWPOLYLINE');
    out.push('90', String(ent.points.length), '70', '0');
    for (const p of ent.points) {
      out.push('10', fmt(sx(p.x)), '20', fmt(sy(p.y)));
    }
    return;
  }

  if (ent.type === 'text' && ent.points[0] && ent.text) {
    const height = Math.max(0.05, (ent.fontSize ?? 14) * scale * 0.85);
    pushHeader('TEXT');
    out.push(
      '10', fmt(sx(ent.points[0].x)),
      '20', fmt(sy(ent.points[0].y)),
      '30', '0',
      '40', fmt(height),
      '1', sanitizeDxfText(ent.text),
      '50', fmt(-(ent.rotation ?? 0))
    );
    return;
  }

  if (ent.type === 'leader' && ent.points.length >= 2) {
    pushHeader('LWPOLYLINE');
    out.push('90', String(ent.points.length), '70', '0');
    for (const p of ent.points) {
      out.push('10', fmt(sx(p.x)), '20', fmt(sy(p.y)));
    }
    if (ent.text) {
      const tip = ent.points[ent.points.length - 1];
      out.push(
        '0', 'TEXT', '8', layer, '62', String(aci),
        '10', fmt(sx(tip.x + 4)),
        '20', fmt(sy(tip.y)),
        '30', '0',
        '40', fmt(Math.max(0.05, (ent.fontSize ?? 12) * scale * 0.85)),
        '1', sanitizeDxfText(ent.text)
      );
    }
    return;
  }

  if (ent.type === 'dimension' && ent.points.length >= 2) {
    const p1 = ent.points[0];
    const p2 = ent.points[1];
    const offset = ent.dimOffset ?? 28;
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const d1 = {x: p1.x + nx * offset, y: p1.y + ny * offset};
    const d2 = {x: p2.x + nx * offset, y: p2.y + ny * offset};

    // Export clean AutoCAD-readable geometry + text label so every viewer shows exact measurement
    const segs: Array<[typeof p1, typeof p1]> = [
      [p1, d1],
      [p2, d2],
      [d1, d2],
    ];
    for (const [a, b] of segs) {
      pushHeader('LINE');
      out.push(
        '10', fmt(sx(a.x)),
        '20', fmt(sy(a.y)),
        '30', '0',
        '11', fmt(sx(b.x)),
        '21', fmt(sy(b.y)),
        '31', '0'
      );
    }
    if (ent.text) {
      const mx = (d1.x + d2.x) / 2;
      const my = (d1.y + d2.y) / 2;
      out.push(
        '0', 'TEXT', '8', layer, '62', String(aci),
        '10', fmt(sx(mx)),
        '20', fmt(sy(my)),
        '30', '0',
        '40', fmt(Math.max(0.05, (ent.dimFontSize ?? 11) * scale * 0.85)),
        '1', sanitizeDxfText(ent.text)
      );
    }
    return;
  }

  if (ent.type === 'table' && ent.points[0]) {
    const p = ent.points[0];
    const rows = ent.tableRows ?? ['Tabla'];
    const rowH = 22;
    const colW = 180;
    const totalH = rows.length * rowH;
    pushHeader('LWPOLYLINE');
    out.push(
      '90', '4', '70', '1',
      '10', fmt(sx(p.x)), '20', fmt(sy(p.y)),
      '10', fmt(sx(p.x + colW)), '20', fmt(sy(p.y)),
      '10', fmt(sx(p.x + colW)), '20', fmt(sy(p.y + totalH)),
      '10', fmt(sx(p.x)), '20', fmt(sy(p.y + totalH))
    );
    rows.forEach((row, i) => {
      if (i > 0) {
        pushHeader('LINE');
        out.push(
          '10', fmt(sx(p.x)), '20', fmt(sy(p.y + i * rowH)), '30', '0',
          '11', fmt(sx(p.x + colW)), '21', fmt(sy(p.y + i * rowH)), '31', '0'
        );
      }
      out.push(
        '0', 'TEXT', '8', layer, '62', String(aci),
        '10', fmt(sx(p.x + 6)), '20', fmt(sy(p.y + i * rowH + rowH * 0.65)), '30', '0',
        '40', fmt(Math.max(0.05, 11 * scale * 0.85)),
        '1', sanitizeDxfText(row)
      );
    });
  }
}

export function buildDxfString(plan: NetPlan): string {
  const unit = plan.measureUnit ?? 'm';
  const metersPerPx = getMetersPerPx(plan);
  // $INSUNITS: 4 = mm, 5 = cm, 6 = m
  const insunits = unit === 'mm' ? 4 : unit === 'cm' ? 5 : 6;
  const scale =
    unit === 'mm'
      ? metersPerPx * 1000
      : unit === 'cm'
        ? metersPerPx * 100
        : metersPerPx;

  const layers = plan.layers && plan.layers.length > 0 ? plan.layers : DEFAULT_LAYERS;
  const layerNames = new Set(layers.map((l) => sanitizeLayerName(l.name || l.id)));
  for (const e of plan.entities) {
    layerNames.add(sanitizeLayerName(e.layer || '0'));
  }

  const out: string[] = [];

  // HEADER
  out.push(
    '0', 'SECTION', '2', 'HEADER',
    '9', '$ACADVER', '1', 'AC1015',
    '9', '$INSUNITS', '70', String(insunits),
    '0', 'ENDSEC'
  );

  // TABLES (LTYPE + LAYER)
  out.push(
    '0', 'SECTION', '2', 'TABLES',
    '0', 'TABLE', '2', 'LTYPE', '70', '6',
    '0', 'LTYPE', '2', 'CONTINUOUS', '70', '0', '3', 'Solid line', '72', '65', '73', '0', '40', '0.0',
    '0', 'LTYPE', '2', 'DASHED', '70', '0', '3', 'Dashed', '72', '65', '73', '2', '40', '0.75', '49', '0.5', '49', '-0.25',
    '0', 'LTYPE', '2', 'DASHED2', '70', '0', '3', 'Dashed long', '72', '65', '73', '2', '40', '1.2', '49', '0.8', '49', '-0.4',
    '0', 'LTYPE', '2', 'CENTER', '70', '0', '3', 'Center', '72', '65', '73', '4', '40', '2.0', '49', '1.25', '49', '-0.25', '49', '0.25', '49', '-0.25',
    '0', 'LTYPE', '2', 'PHANTOM', '70', '0', '3', 'Phantom', '72', '65', '73', '6', '40', '2.5', '49', '1.25', '49', '-0.25', '49', '0.25', '49', '-0.25', '49', '0.25', '49', '-0.25',
    '0', 'LTYPE', '2', 'DOT', '70', '0', '3', 'Dot', '72', '65', '73', '2', '40', '0.25', '49', '0.0', '49', '-0.25',
    '0', 'ENDTAB',
    '0', 'TABLE', '2', 'LAYER', '70', String(layerNames.size)
  );

  for (const name of layerNames) {
    const meta = layers.find((l) => sanitizeLayerName(l.name || l.id) === name);
    const aci = hexToAci(meta?.color);
    const flags = meta?.locked ? 4 : 0;
    const colorSigned = meta && !meta.visible ? -aci : aci;
    out.push(
      '0', 'LAYER',
      '2', name,
      '70', String(flags),
      '62', String(colorSigned),
      '6', 'CONTINUOUS'
    );
  }
  out.push('0', 'ENDTAB', '0', 'ENDSEC');

  // ENTITIES
  out.push('0', 'SECTION', '2', 'ENTITIES');
  for (const ent of plan.entities) {
    pushEntity(out, ent, scale);
  }
  out.push('0', 'ENDSEC', '0', 'EOF');

  return out.join('\r\n') + '\r\n';
}

export function exportPlanToDXF(plan: NetPlan): void {
  const dxf = buildDxfString(plan);
  const blob = new Blob([dxf], {type: 'application/dxf;charset=utf-8'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = plan.name.replace(/[^a-zA-Z0-9_\- ]+/g, '').trim().replace(/\s+/g, '_') || 'RedCAD_Plano';
  a.href = url;
  a.download = `${safeName}.dxf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
