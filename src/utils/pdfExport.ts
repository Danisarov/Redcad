import jsPDF from 'jspdf';
import {ERA_PALETTES, type NetPlan} from '../types/net';
import {computePlanLayout, lerpBottomY} from './layout';
import {calculateBillOfMaterials} from './materials';

async function loadImageAsDataUrl(src: string): Promise<string | null> {
  try {
    const res = await fetch(src);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
  if (Number.isNaN(num)) return [30, 64, 175];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export async function exportPlanToPDF(plan: NetPlan): Promise<void> {
  // A3 landscape (420 x 297 mm) for crisp engineering blueprints
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a3',
  });

  const pageW = 420;
  const pageH = 297;
  const margin = 10;

  const bom = calculateBillOfMaterials(plan);
  const layout = computePlanLayout(plan);

  // White crisp blueprint paper
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageW, pageH, 'F');

  // Outer blueprint border frame
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.4);
  doc.rect(margin, margin, pageW - margin * 2, pageH - margin * 2);

  // --- Title Header Bar ---
  const logoData = await loadImageAsDataUrl('/alimar-logo-pdf.png');
  if (logoData) {
    doc.addImage(logoData, 'PNG', margin + 4, margin + 3, 28, 14.5);
  }

  doc.setTextColor(11, 33, 82);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('ALIMAR S.A.', margin + 18, margin + 21, {align: 'center'});

  doc.setFontSize(13);
  doc.text(plan.department || 'DEPARTAMENTO DE REDES', margin + 40, margin + 11.5);

  doc.setFontSize(11);
  doc.text(
    `${plan.name.toUpperCase()}  |  ${plan.season}`,
    margin + 40,
    margin + 18.5
  );

  // Right metadata box inside header
  const metaX = pageW - margin - 125;
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.25);
  doc.rect(metaX, margin + 3, 121, 19);
  doc.setFillColor(241, 245, 249);
  doc.rect(metaX, margin + 3, 121, 19, 'F');
  doc.setDrawColor(15, 23, 42);
  doc.rect(metaX, margin + 3, 121, 19);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text(`Peso al embarcar: ${plan.shipmentWeightKg.toLocaleString('es-CL')} KG`, metaX + 3, margin + 8.5);
  doc.text(`Cuerpos en plano: ${bom.totalBodies}  (Embarque ref.: ${plan.shipmentBodyCountNote})`, metaX + 3, margin + 13.5);
  doc.text(`Fecha embarque: ${plan.shipmentDate || '-'}`, metaX + 3, margin + 18.5);
  doc.text(`Flotadores: ${bom.totalFloats.toLocaleString('es-CL')}   |   Plomos: ${bom.totalLeads.toLocaleString('es-CL')} kg`, metaX + 64, margin + 8.5);
  doc.text(`LTE Total: ${bom.totalLte.toLocaleString('es-CL')}`, metaX + 64, margin + 13.5);
  doc.text(`${plan.planCode}`, metaX + 64, margin + 18.5);

  // Divider line beneath header
  const headerBottomY = margin + 25;
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.35);
  doc.line(margin, headerBottomY, pageW - margin, headerBottomY);

  // --- Map CAD blueprint world coordinates to A3 drawing zone ---
  const drawLeft = margin + 2;
  const drawTop = headerBottomY + 4;
  const drawW = pageW - margin * 2 - 4;
  const drawH = pageH - margin - drawTop - 10;

  const worldLeft = 14;
  const worldTop = 52;
  const worldW = Math.max(layout.canvasWidth - 65, 600);
  const worldH = layout.canvasHeight - 65;

  const scale = Math.min(drawW / worldW, drawH / worldH);
  const offsetX = drawLeft + (drawW - worldW * scale) / 2 - worldLeft * scale;
  const offsetY = drawTop + (drawH - worldH * scale) / 2 - worldTop * scale;

  const tx = (wx: number) => offsetX + wx * scale;
  const ty = (wy: number) => offsetY + wy * scale;
  const ts = (wl: number) => wl * scale;

  // --- Era Legend on Left ---
  const legX = tx(26);
  const legW = ts(112);
  const eras: Array<{key: '2025-2023' | '2022-2020' | 'antiguo'; y: number}> = [
    {key: '2025-2023', y: 295},
    {key: '2022-2020', y: 365},
    {key: 'antiguo', y: 435},
  ];
  for (const e of eras) {
    const pal = ERA_PALETTES[e.key];
    doc.setFillColor(...pal.pdfFill);
    doc.setDrawColor(30, 41, 59);
    doc.setLineWidth(0.25);
    doc.rect(legX, ty(e.y), legW, ts(48), 'FD');
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(Math.max(4.5, ts(11.5)));
    doc.text(pal.label.toUpperCase(), legX + legW / 2, ty(e.y + 28), {
      align: 'center',
      maxWidth: legW - 2,
    });
  }

  // --- Left Row Headers (Top Flotadores & Bottom Plomos) ---
  const labelLeftX = tx(24);
  const topRows: Array<{label: string; h: number; header?: boolean}> = [
    {label: 'N° Cuerpo', h: 20, header: true},
    {label: 'Fecha Armado', h: 18, header: true},
    {label: 'Fecha Reparación', h: 18, header: true},
    {label: 'N° Flotadores', h: 16},
    {label: 'Tipo Flotador', h: 16},
    {label: 'Cabo Encorchado', h: 16},
    {label: 'Cabo Principal', h: 18},
    {label: 'Medida C. Princ. (Bz)', h: 16},
    {label: 'LTE', h: 16},
    {label: 'Embande', h: 16},
  ];

  let ry = 60;
  for (const row of topRows) {
    if (row.header) {
      doc.setFillColor(11, 45, 92);
      doc.setTextColor(255, 255, 255);
    } else {
      doc.setFillColor(248, 250, 252);
      doc.setTextColor(15, 23, 42);
    }
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.15);
    doc.rect(labelLeftX, ty(ry), ts(216), ts(row.h), 'FD');
    doc.setFont('helvetica', row.header ? 'bold' : 'normal');
    doc.setFontSize(Math.max(3.8, ts(10.5)));
    doc.text(row.label, labelLeftX + 1.5, ty(ry + row.h * 0.68));
    ry += row.h;
  }

  // Bottom row labels
  const botStartY = layout.maxBottomY + 42;
  const botRows = [
    {label: 'N° Plomos (1 k)', h: 18},
    {label: 'Cabo Principal', h: 18},
    {label: 'Cabo Portaplomos', h: 18},
    {label: 'Medida C. Princ. (Bz)', h: 18},
    {label: 'Kilo/braza', h: 18},
    {label: 'D.V', h: 18},
  ];
  let bry = botStartY;
  for (const row of botRows) {
    doc.setFillColor(248, 250, 252);
    doc.setTextColor(15, 23, 42);
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.15);
    doc.rect(labelLeftX, ty(bry), ts(216), ts(row.h), 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(Math.max(3.8, ts(10.5)));
    doc.text(row.label, labelLeftX + 1.5, ty(bry + row.h * 0.68));
    bry += row.h;
  }

  // --- Draw each Cuerpo column & trapezoidal net section ---
  for (const cb of layout.bodies) {
    const b = cb.body;
    const pal = ERA_PALETTES[b.era];

    // Column top table values
    const topVals = [
      b.code,
      b.armingDate || '-',
      b.repairDate || '-',
      String(b.floatCount),
      b.floatType,
      b.corkLine,
      b.topMainCable,
      String(b.topCableBz).replace('.', ','),
      String(b.lte).replace('.', ','),
      b.embandePct,
    ];
    let cy = 60;
    topRows.forEach((row, rIdx) => {
      if (row.header) {
        doc.setFillColor(11, 45, 92);
        doc.setTextColor(255, 255, 255);
      } else {
        doc.setFillColor(255, 255, 255);
        doc.setTextColor(15, 23, 42);
      }
      doc.setDrawColor(100, 116, 139);
      doc.setLineWidth(0.15);
      doc.rect(tx(cb.x), ty(cy), ts(cb.width), ts(row.h), 'FD');
      doc.setFont('helvetica', row.header ? 'bold' : 'normal');
      doc.setFontSize(Math.max(2.9, ts(rIdx === 6 ? 7.2 : 8.5)));
      doc.text(topVals[rIdx], tx(cb.x + cb.width / 2), ty(cy + row.h * 0.68), {
        align: 'center',
        maxWidth: ts(cb.width) - 0.8,
      });
      cy += row.h;
    });

    // Section title above cork line
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(Math.max(2.8, ts(8.2)));
    doc.text(b.name, tx(cb.x + cb.width / 2), ty(cb.topY - 4), {
      align: 'center',
      maxWidth: ts(cb.width) - 0.5,
    });

    // Main trapezoidal body polygon
    doc.setFillColor(...pal.pdfFill);
    doc.setDrawColor(...pal.pdfStroke);
    doc.setLineWidth(0.28);
    doc.lines(
      [
        [ts(cb.width), 0],
        [0, ts(cb.bottomEndY - cb.topY)],
        [-ts(cb.width), ts(cb.bottomStartY - cb.bottomEndY)],
      ],
      tx(cb.x),
      ty(cb.topY),
      [1, 1],
      'FD',
      true
    );

    // Reineta Top
    if (cb.reinetaTopH > 0) {
      doc.setFillColor(203, 213, 225);
      doc.setDrawColor(51, 65, 85);
      doc.setLineWidth(0.18);
      doc.rect(tx(cb.x), ty(cb.topY), ts(cb.width), ts(cb.reinetaTopH), 'FD');
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(Math.max(2.4, ts(6.2)));
      doc.text(b.reinetaTop, tx(cb.x + cb.width / 2), ty(cb.topY + cb.reinetaTopH * 0.62), {
        align: 'center',
        maxWidth: ts(cb.width) - 1,
      });
    }

    // Refuerzo Top
    if (cb.refuerzoTopH > 0) {
      doc.setFillColor(96, 165, 250);
      doc.setDrawColor(30, 64, 175);
      doc.setLineWidth(0.18);
      doc.rect(
        tx(cb.x),
        ty(cb.topY + cb.reinetaTopH),
        ts(cb.width),
        ts(cb.refuerzoTopH),
        'FD'
      );
      doc.setTextColor(15, 23, 42);
      doc.setFontSize(Math.max(2.2, ts(5.8)));
      doc.text(
        b.refuerzoTop,
        tx(cb.x + cb.width / 2),
        ty(cb.topY + cb.reinetaTopH + cb.refuerzoTopH * 0.62),
        {align: 'center', maxWidth: ts(cb.width) - 1}
      );
    }

    // Reineta Bottom (angled polygon following bottom slope)
    if (cb.reinetaBottomH > 0) {
      const rbTopLeft = cb.bottomStartY - cb.reinetaBottomH;
      const rbTopRight = cb.bottomEndY - cb.reinetaBottomH;
      doc.setFillColor(203, 213, 225);
      doc.setDrawColor(51, 65, 85);
      doc.setLineWidth(0.18);
      doc.lines(
        [
          [ts(cb.width), ts(rbTopRight - rbTopLeft)],
          [0, ts(cb.reinetaBottomH)],
          [-ts(cb.width), ts(cb.bottomStartY - cb.bottomEndY)],
        ],
        tx(cb.x),
        ty(rbTopLeft),
        [1, 1],
        'FD',
        true
      );
      doc.setTextColor(15, 23, 42);
      doc.setFontSize(Math.max(2.2, ts(5.8)));
      doc.text(
        b.reinetaBottom,
        tx(cb.x + cb.width / 2),
        ty((rbTopLeft + rbTopRight) / 2 + cb.reinetaBottomH * 0.62),
        {align: 'center', maxWidth: ts(cb.width) - 1}
      );
    }

    // Refuerzo Bottom
    if (cb.refuerzoBottomH > 0) {
      const rfTopLeft = cb.bottomStartY - cb.reinetaBottomH - cb.refuerzoBottomH;
      const rfTopRight = cb.bottomEndY - cb.reinetaBottomH - cb.refuerzoBottomH;
      doc.setFillColor(96, 165, 250);
      doc.setDrawColor(30, 64, 175);
      doc.setLineWidth(0.18);
      doc.lines(
        [
          [ts(cb.width), ts(rfTopRight - rfTopLeft)],
          [0, ts(cb.refuerzoBottomH)],
          [-ts(cb.width), ts(cb.bottomStartY - cb.bottomEndY)],
        ],
        tx(cb.x),
        ty(rfTopLeft),
        [1, 1],
        'FD',
        true
      );
      doc.setTextColor(15, 23, 42);
      doc.setFontSize(Math.max(2.2, ts(5.8)));
      doc.text(
        b.refuerzoBottom,
        tx(cb.x + cb.width / 2),
        ty((rfTopLeft + rfTopRight) / 2 + cb.refuerzoBottomH * 0.62),
        {align: 'center', maxWidth: ts(cb.width) - 1}
      );
    }

    // Internal strips (vertical) or panels (horizontal)
    const innerTop = cb.topY + cb.reinetaTopH + cb.refuerzoTopH;
    const innerBotStart = cb.bottomStartY - cb.reinetaBottomH - cb.refuerzoBottomH;
    const innerBotEnd = cb.bottomEndY - cb.reinetaBottomH - cb.refuerzoBottomH;
    doc.setDrawColor(51, 65, 85);
    doc.setLineWidth(0.1);
    const n = Math.max(1, b.stripCount);
    if (b.orientation === 'vertical') {
      for (let i = 1; i < n; i++) {
        const sx = cb.x + (cb.width * i) / n;
        const syBottom = lerpBottomY(cb, sx) - cb.reinetaBottomH - cb.refuerzoBottomH;
        doc.line(tx(sx), ty(innerTop), tx(sx), ty(syBottom));
      }
      // Label short type
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(Math.max(3, ts(10)));
      const midY = (innerTop + (innerBotStart + innerBotEnd) / 2) / 2;
      doc.text(b.mainMeshShort, tx(cb.x + cb.width / 2), ty(midY), {align: 'center'});
    } else {
      const avgBot = Math.min(innerBotStart, innerBotEnd);
      const hSpan = Math.max(10, avgBot - innerTop);
      const step = hSpan / n;
      for (let i = 1; i < n; i++) {
        const sy = innerTop + step * i;
        doc.line(tx(cb.x), ty(sy), tx(cb.x + cb.width), ty(sy));
      }
      // Highlight center label box
      const midY = innerTop + hSpan / 2;
      doc.setFillColor(...pal.pdfFill);
      doc.rect(
        tx(cb.x + cb.width * 0.14),
        ty(midY - 18),
        ts(cb.width * 0.72),
        ts(34),
        'F'
      );
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(Math.max(2.6, ts(7.8)));
      doc.text(b.mainMeshLabel, tx(cb.x + cb.width / 2), ty(midY - 2), {
        align: 'center',
        maxWidth: ts(cb.width * 0.7),
      });
      doc.setFontSize(Math.max(3.2, ts(10.5)));
      doc.text(b.mainMeshShort, tx(cb.x + cb.width / 2), ty(midY + 12), {
        align: 'center',
      });
    }

    // Depth red marker at bottom-left of column
    doc.setTextColor(185, 28, 28);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(Math.max(3.2, ts(9.5)));
    doc.text(String(b.depthStartBz), tx(cb.x + 2), ty(layout.maxBottomY + 20));

    // Bottom table values
    const botVals = [
      String(b.leadCount),
      b.bottomMainCable,
      b.leadLine,
      String(b.bottomCableBz).replace('.', ','),
      String(b.kgPerFathom),
      b.dvPct,
    ];
    let bcy = botStartY;
    botRows.forEach((row, rIdx) => {
      doc.setFillColor(255, 255, 255);
      doc.setTextColor(15, 23, 42);
      doc.setDrawColor(100, 116, 139);
      doc.setLineWidth(0.15);
      doc.rect(tx(cb.x), ty(bcy), ts(cb.width), ts(row.h), 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(Math.max(2.8, ts(rIdx === 1 ? 7.2 : 8.5)));
      doc.text(botVals[rIdx], tx(cb.x + cb.width / 2), ty(bcy + row.h * 0.68), {
        align: 'center',
        maxWidth: ts(cb.width) - 0.8,
      });
      bcy += row.h;
    });
  }

  // Final right edge depth label & PLANO C vertical label
  if (layout.bodies.length > 0) {
    const last = layout.bodies[layout.bodies.length - 1];
    doc.setTextColor(185, 28, 28);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(Math.max(3.2, ts(9.5)));
    doc.text(String(last.body.depthEndBz), tx(layout.netRightX + 6), ty(last.bottomEndY));
    doc.text(String(layout.maxDepthBz), tx(layout.netRightX + 6), ty(layout.maxBottomY + 20));

    doc.setFontSize(Math.max(5.5, ts(18)));
    doc.text(plan.planCode, tx(layout.netRightX + 44), ty((246 + layout.maxBottomY) / 2), {
      angle: 90,
      align: 'center',
    });
  }

  // --- Draw User CAD Entities (Full AutoCAD Toolset) ---
  for (const ent of plan.entities) {
    const [r, g, b] = hexToRgb(ent.color);
    doc.setDrawColor(r, g, b);
    doc.setTextColor(r, g, b);
    doc.setLineWidth(Math.max(0.25, ent.strokeWidth * scale * 0.7));

    if (ent.type === 'line' && ent.points.length >= 2) {
      doc.line(
        tx(ent.points[0].x),
        ty(ent.points[0].y),
        tx(ent.points[1].x),
        ty(ent.points[1].y)
      );
    } else if (ent.type === 'polyline' && ent.points.length >= 2) {
      for (let i = 0; i < ent.points.length - 1; i++) {
        doc.line(
          tx(ent.points[i].x),
          ty(ent.points[i].y),
          tx(ent.points[i + 1].x),
          ty(ent.points[i + 1].y)
        );
      }
    } else if ((ent.type === 'rect' || ent.type === 'hatch') && ent.points.length >= 2) {
      const x1 = Math.min(ent.points[0].x, ent.points[1].x);
      const y1 = Math.min(ent.points[0].y, ent.points[1].y);
      const w = Math.abs(ent.points[1].x - ent.points[0].x);
      const h = Math.abs(ent.points[1].y - ent.points[0].y);
      doc.rect(tx(x1), ty(y1), ts(w), ts(h), 'S');
      if (ent.type === 'hatch') {
        const step = 12;
        for (let d = 0; d < w + h; d += step) {
          const sx = x1 + Math.min(d, w);
          const sy = y1 + Math.max(0, d - w);
          const ex = x1 + Math.max(0, d - h);
          const ey = y1 + Math.min(d, h);
          doc.line(tx(sx), ty(sy), tx(ex), ty(ey));
        }
      }
    } else if (ent.type === 'circle' && ent.points.length >= 2) {
      const rad = Math.hypot(ent.points[1].x - ent.points[0].x, ent.points[1].y - ent.points[0].y);
      doc.circle(tx(ent.points[0].x), ty(ent.points[0].y), ts(rad), 'S');
    } else if (ent.type === 'ellipse' && ent.points.length >= 2) {
      const cx = (ent.points[0].x + ent.points[1].x) / 2;
      const cy = (ent.points[0].y + ent.points[1].y) / 2;
      const rx = Math.abs(ent.points[1].x - ent.points[0].x) / 2;
      const ry = Math.abs(ent.points[1].y - ent.points[0].y) / 2;
      doc.ellipse(tx(cx), ty(cy), ts(rx), ts(ry), 'S');
    } else if (ent.type === 'polygon' && ent.points.length >= 2) {
      const sides = ent.polygonSides ?? 6;
      const cx = ent.points[0].x;
      const cy = ent.points[0].y;
      const rad = Math.hypot(ent.points[1].x - cx, ent.points[1].y - cy);
      const start = Math.atan2(ent.points[1].y - cy, ent.points[1].x - cx);
      for (let i = 0; i < sides; i++) {
        const a1 = start + (i * Math.PI * 2) / sides;
        const a2 = start + ((i + 1) * Math.PI * 2) / sides;
        doc.line(
          tx(cx + rad * Math.cos(a1)),
          ty(cy + rad * Math.sin(a1)),
          tx(cx + rad * Math.cos(a2)),
          ty(cy + rad * Math.sin(a2))
        );
      }
    } else if (ent.type === 'arc' && ent.points.length >= 3) {
      const [p1, p2, ctrl] = ent.points;
      const segs = 12;
      let prev = p1;
      for (let i = 1; i <= segs; i++) {
        const t = i / segs;
        const nx = (1 - t) * (1 - t) * p1.x + 2 * (1 - t) * t * ctrl.x + t * t * p2.x;
        const ny = (1 - t) * (1 - t) * p1.y + 2 * (1 - t) * t * ctrl.y + t * t * p2.y;
        doc.line(tx(prev.x), ty(prev.y), tx(nx), ty(ny));
        prev = {x: nx, y: ny};
      }
    } else if (ent.type === 'leader' && ent.points.length >= 2) {
      const [tip, end] = ent.points;
      doc.line(tx(tip.x), ty(tip.y), tx(end.x), ty(end.y));
      doc.line(tx(end.x), ty(end.y), tx(end.x + 18), ty(end.y));
      if (ent.text) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(Math.max(4.5, ts(10.5)));
        doc.text(ent.text, tx(end.x + 22), ty(end.y + 4));
      }
    } else if (ent.type === 'table' && ent.points.length >= 1) {
      const rows = ent.tableRows ?? [ent.text || 'Nota'];
      const p = ent.points[0];
      const w = 136;
      const rh = 18;
      doc.rect(tx(p.x), ty(p.y), ts(w), ts(rows.length * rh), 'S');
      doc.setFontSize(Math.max(4, ts(8.5)));
      rows.forEach((rowText, idx) => {
        if (idx > 0) doc.line(tx(p.x), ty(p.y + idx * rh), tx(p.x + w), ty(p.y + idx * rh));
        doc.text(rowText, tx(p.x + 5), ty(p.y + idx * rh + 12));
      });
    } else if (ent.type === 'block' && ent.points.length >= 1) {
      const p = ent.points[0];
      doc.circle(tx(p.x), ty(p.y), ts(9), 'S');
      doc.setFontSize(Math.max(3.5, ts(7)));
      doc.text((ent.blockKind ?? 'BLK').toUpperCase(), tx(p.x), ty(p.y + 16), {align: 'center'});
    } else if (ent.type === 'text' && ent.points.length >= 1 && ent.text) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(Math.max(5, ts(ent.fontSize ?? 14)));
      doc.text(ent.text, tx(ent.points[0].x), ty(ent.points[0].y));
    } else if (ent.type === 'dimension' && ent.points.length >= 2) {
      const p1 = ent.points[0];
      const p2 = ent.points[1];
      doc.line(tx(p1.x), ty(p1.y), tx(p2.x), ty(p2.y));
      const label = ent.text ?? '';
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(Math.max(4.5, ts(11)));
      doc.text(label, tx((p1.x + p2.x) / 2), ty((p1.y + p2.y) / 2 - 4), {
        align: 'center',
      });
    }
  }

  // Footer note on Page 1
  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text(
    `Generado con Alimar RedCAD  ·  ${new Date().toLocaleDateString('es-CL')}  ·  ${plan.spareBodyNote ?? ''}`,
    margin + 3,
    pageH - margin - 2.5
  );
  doc.text('Página 1 de 2 — Plano Técnico', pageW - margin - 3, pageH - margin - 2.5, {
    align: 'right',
  });

  // =========================================================================
  // PAGE 2: BILL OF MATERIALS (CUADRO DE CUERPOS Y MATERIALES)
  // =========================================================================
  doc.addPage('a3', 'landscape');
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageW, pageH, 'F');
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.4);
  doc.rect(margin, margin, pageW - margin * 2, pageH - margin * 2);

  if (logoData) {
    doc.addImage(logoData, 'PNG', margin + 4, margin + 3, 24, 12.5);
  }
  doc.setTextColor(11, 33, 82);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('CUADRO DE CUERPOS Y MATERIALES', margin + 34, margin + 10);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`${plan.name}  ·  ${plan.vessel}  ·  ${plan.season}`, margin + 34, margin + 16);
  doc.line(margin, margin + 20, pageW - margin, margin + 20);

  // Summary strip cards
  const summaryStats = [
    {label: 'Total Cuerpos', value: String(bom.totalBodies)},
    {label: 'Armado 2025–2023', value: String(bom.byEra['2025-2023'])},
    {label: 'Armado 2022–2020', value: String(bom.byEra['2022-2020'])},
    {label: 'Armado Antiguo', value: String(bom.byEra.antiguo)},
    {label: 'Flotadores', value: bom.totalFloats.toLocaleString('es-CL')},
    {label: 'Plomos (1 kg)', value: `${bom.totalLeads.toLocaleString('es-CL')} kg`},
    {label: 'C. Princ. Sup.', value: `${bom.totalTopCableBz} Bz`},
    {label: 'C. Princ. Inf.', value: `${bom.totalBottomCableBz} Bz`},
    {label: 'LTE Total', value: String(bom.totalLte)},
  ];

  const cardW = (pageW - margin * 2 - 12) / summaryStats.length;
  summaryStats.forEach((st, idx) => {
    const cx = margin + 6 + idx * cardW;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.2);
    doc.rect(cx + 1, margin + 24, cardW - 2, 16, 'FD');
    doc.setTextColor(71, 85, 105);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.text(st.label, cx + 3.5, margin + 29.5);
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(st.value, cx + 3.5, margin + 36.5);
  });

  // Materials Table
  let tableY = margin + 47;
  const cols = [
    {label: 'Categoría', x: margin + 6, w: 48},
    {label: 'Subtipo', x: margin + 54, w: 58},
    {label: 'Especificación Material', x: margin + 112, w: 148},
    {label: 'Cantidad', x: margin + 260, w: 36},
    {label: 'Unidad', x: margin + 296, w: 32},
    {label: 'Equivalencia', x: margin + 328, w: 36},
    {label: 'Cuerpos', x: margin + 364, w: 30},
  ];

  doc.setFillColor(11, 45, 92);
  doc.rect(margin + 6, tableY, pageW - margin * 2 - 12, 8, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  for (const c of cols) {
    doc.text(c.label, c.x + 2, tableY + 5.5);
  }
  tableY += 8;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  bom.items.forEach((item, idx) => {
    if (tableY > pageH - margin - 20) return;
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin + 6, tableY, pageW - margin * 2 - 12, 7.2, 'F');
    }
    doc.setDrawColor(226, 232, 240);
    doc.line(margin + 6, tableY + 7.2, pageW - margin - 6, tableY + 7.2);
    doc.setTextColor(15, 23, 42);
    doc.text(item.category, cols[0].x + 2, tableY + 5);
    doc.text(item.subType, cols[1].x + 2, tableY + 5);
    doc.text(item.specification, cols[2].x + 2, tableY + 5);
    doc.setFont('helvetica', 'bold');
    doc.text(String(item.quantity).replace('.', ','), cols[3].x + 2, tableY + 5);
    doc.setFont('helvetica', 'normal');
    doc.text(item.unit, cols[4].x + 2, tableY + 5);
    doc.text(item.secondaryValue ?? '-', cols[5].x + 2, tableY + 5);
    doc.text(String(item.bodiesCount), cols[6].x + 2, tableY + 5);
    tableY += 7.2;
  });

  doc.setTextColor(71, 85, 105);
  doc.setFontSize(7.5);
  doc.text('Página 2 de 2 — Conteo Automático de Materiales', pageW - margin - 3, pageH - margin - 2.5, {
    align: 'right',
  });

  const safeName = plan.vessel.replace(/[^a-z0-9]+/gi, '_').toUpperCase();
  doc.save(`PLANO_${safeName}.pdf`);
}
