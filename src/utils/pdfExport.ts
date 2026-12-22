import jsPDF from 'jspdf';
import {ERA_PALETTES, LINE_STYLES, isNetPlan, type NetPlan} from '../types/net';
import {
  createDefaultPlotSettings,
  getPaperDimensionsMm,
  isSafeImageDataUrl,
  type PlotColorMode,
  type PlotSettings,
} from '../types/plot';
import {computeDimensionGeometry, formatDimensionLabel} from './dimGeometry';
import {computePlanLayout, lerpBottomY} from './layout';
import {calculateBillOfMaterials} from './materials';

interface PdfLogoImage {
  dataUrl: string;
  format: 'PNG' | 'JPEG';
  aspect: number;
}

async function prepareCustomLogoForPdf(rawUrl: string | null | undefined): Promise<PdfLogoImage | null> {
  if (!isSafeImageDataUrl(rawUrl)) return null;
  return await new Promise<PdfLogoImage | null>((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const w = Math.max(1, img.naturalWidth || 240);
        const h = Math.max(1, img.naturalHeight || 120);
        const canvas = document.createElement('canvas');
        const maxSide = 640;
        const ratio = Math.min(1, maxSide / Math.max(w, h));
        canvas.width = Math.max(1, Math.round(w * ratio));
        canvas.height = Math.max(1, Math.round(h * ratio));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve({
          dataUrl: canvas.toDataURL('image/png'),
          format: 'PNG',
          aspect: w / h,
        });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = rawUrl;
  });
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
  if (Number.isNaN(num)) return [30, 64, 175];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function applyColorMode(
  rgb: [number, number, number],
  mode: PlotColorMode,
  isBackground = false
): [number, number, number] {
  if (mode === 'color') return rgb;
  const lum = Math.round(0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]);
  if (mode === 'grayscale') return [lum, lum, lum];
  // Monochrome B/W (AutoCAD monochrome.ctb)
  if (isBackground) return lum > 180 ? [255, 255, 255] : [230, 230, 230];
  return lum > 220 ? [255, 255, 255] : [15, 15, 15];
}

export async function exportPlanToPDF(
  plan: NetPlan,
  customSettings?: PlotSettings
): Promise<void> {
  const settings = customSettings ?? createDefaultPlotSettings(plan);
  const {pageW, pageH} = getPaperDimensionsMm(settings.paperSize, settings.orientation);
  const margin = Math.max(4, Math.min(30, settings.marginMm));
  const cm = settings.colorMode;
  const hdrFont = settings.headerFontFamily;

  const doc = new jsPDF({
    orientation: settings.orientation,
    unit: 'mm',
    format: [pageW, pageH],
  });

  const isNet = isNetPlan(plan);
  const bom = calculateBillOfMaterials(plan);
  const layout = computePlanLayout(plan);
  const hasLegacyBodies = layout.bodies.length > 0 && !plan.bodiesConvertedToEntities;

  // White crisp blueprint paper
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageW, pageH, 'F');

  // Outer blueprint border frame
  if (settings.showBorder) {
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.4);
    doc.rect(margin, margin, pageW - margin * 2, pageH - margin * 2);
  }

  // --- Title Header Bar ---
  const logoImg =
    settings.showLogo && settings.customLogoDataUrl
      ? await prepareCustomLogoForPdf(settings.customLogoDataUrl)
      : null;

  let headerBottomY = margin;
  if (settings.showHeader) {
    const headerH = Math.max(
      23,
      (settings.headerTitleSize + settings.headerSubtitleSize) * 0.52 + 11
    );
    const maxLogoH = Math.min(15, headerH - 6);
    const maxLogoW = 30;
    let drawnLogoW = 0;
    if (logoImg) {
      let lw = maxLogoH * logoImg.aspect;
      let lh = maxLogoH;
      if (lw > maxLogoW) {
        lw = maxLogoW;
        lh = lw / Math.max(0.1, logoImg.aspect);
      }
      drawnLogoW = lw;
      doc.addImage(
        logoImg.dataUrl,
        logoImg.format,
        margin + 4,
        margin + (headerH - lh) / 2,
        lw,
        lh
      );
    }
    const textLeftX = logoImg ? margin + 8 + drawnLogoW : margin + 5;

    doc.setTextColor(...applyColorMode([11, 33, 82], cm));
    doc.setFont(hdrFont, 'bold');
    doc.setFontSize(settings.headerTitleSize);
    doc.text(
      settings.headerTitle || 'PLANO TÉCNICO CAD',
      textLeftX,
      margin + Math.max(8, headerH * 0.44),
      {maxWidth: Math.max(40, pageW - margin * 2 - (settings.showMetadataBox ? 160 : 45))}
    );

    doc.setTextColor(...applyColorMode([30, 41, 59], cm));
    doc.setFont(hdrFont, 'normal');
    doc.setFontSize(settings.headerSubtitleSize);
    doc.text(
      settings.headerSubtitle || `${plan.name.toUpperCase()}  |  ${plan.season}`,
      textLeftX,
      margin + Math.max(14, headerH * 0.78),
      {maxWidth: Math.max(40, pageW - margin * 2 - (settings.showMetadataBox ? 160 : 45))}
    );

    // Right metadata box inside header (when room permits)
    if (settings.showMetadataBox && pageW >= 240) {
      const boxW = Math.min(121, pageW * 0.32);
      const metaX = pageW - margin - boxW - 3;
      doc.setFillColor(...applyColorMode([241, 245, 249], cm, true));
      doc.rect(metaX, margin + 3, boxW, headerH - 6, 'F');
      doc.setDrawColor(15, 23, 42);
      doc.setLineWidth(0.25);
      doc.rect(metaX, margin + 3, boxW, headerH - 6);

      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(Math.min(8, Math.max(6, boxW * 0.066)));
      if (isNet) {
        doc.text(`Cuerpos: ${bom.totalBodies}  |  Flot.: ${bom.totalFloats.toLocaleString('es-CL')}`, metaX + 3, margin + 8.5);
        doc.text(`Plomos: ${bom.totalLeads.toLocaleString('es-CL')} kg  |  LTE: ${bom.totalLte}`, metaX + 3, margin + 13.5);
        doc.text(
          `Fecha: ${plan.shipmentDate || '-'}  |  Escala: ${settings.scaleMode === 'fit' ? 'Ajustada' : settings.scaleLabel}`,
          metaX + 3,
          margin + 18.5
        );
      } else {
        doc.text(`Plano: ${(plan.name || 'Dibujo').slice(0, 32)}`, metaX + 3, margin + 8.5);
        doc.text(`Elementos: ${plan.entities.length}  |  Unid.: ${(plan.measureUnit ?? 'm').toUpperCase()}`, metaX + 3, margin + 13.5);
        doc.text(
          `Fecha: ${plan.shipmentDate || new Date().toLocaleDateString('es-CL')}  |  Escala: ${settings.scaleMode === 'fit' ? 'Ajustada' : settings.scaleLabel}`,
          metaX + 3,
          margin + 18.5
        );
      }
    }

    headerBottomY = margin + headerH;
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.35);
    doc.line(margin, headerBottomY, pageW - margin, headerBottomY);
  }

  // --- Map CAD blueprint world coordinates to drawing zone ---
  const drawLeft = margin + 2;
  const drawTop = headerBottomY + 3;
  const drawW = Math.max(20, pageW - margin * 2 - 4);
  const drawH = Math.max(20, pageH - margin - drawTop - 9);

  let worldLeft = 14;
  let worldTop = 52;
  let worldRight = Math.max(layout.canvasWidth - 51, 614);
  let worldBottom = layout.canvasHeight - 13;

  if (!hasLegacyBodies) {
    worldLeft = Infinity;
    worldTop = Infinity;
    worldRight = -Infinity;
    worldBottom = -Infinity;
    if (plan.pdfBackgroundDataUrl && plan.showPdfBackground !== false) {
      const pw = plan.pdfBackgroundWidth ?? 900;
      const ph = plan.pdfBackgroundHeight ?? 650;
      worldLeft = Math.min(worldLeft, 0);
      worldTop = Math.min(worldTop, 0);
      worldRight = Math.max(worldRight, pw);
      worldBottom = Math.max(worldBottom, ph);
    }
    for (const ent of plan.entities) {
      for (const p of ent.points) {
        if (p.x < worldLeft) worldLeft = p.x;
        if (p.y < worldTop) worldTop = p.y;
        if (p.x > worldRight) worldRight = p.x;
        if (p.y > worldBottom) worldBottom = p.y;
      }
      if (ent.type === 'circle' && ent.points.length >= 2) {
        const rad = Math.hypot(ent.points[1].x - ent.points[0].x, ent.points[1].y - ent.points[0].y);
        worldLeft = Math.min(worldLeft, ent.points[0].x - rad);
        worldRight = Math.max(worldRight, ent.points[0].x + rad);
        worldTop = Math.min(worldTop, ent.points[0].y - rad);
        worldBottom = Math.max(worldBottom, ent.points[0].y + rad);
      }
      if (ent.type === 'hatch' && ent.hatchCenter && ent.hatchRx) {
        const ry = ent.hatchRy ?? ent.hatchRx;
        worldLeft = Math.min(worldLeft, ent.hatchCenter.x - ent.hatchRx);
        worldRight = Math.max(worldRight, ent.hatchCenter.x + ent.hatchRx);
        worldTop = Math.min(worldTop, ent.hatchCenter.y - ry);
        worldBottom = Math.max(worldBottom, ent.hatchCenter.y + ry);
      }
    }
    if (!Number.isFinite(worldLeft)) {
      worldLeft = 0;
      worldTop = 0;
      worldRight = 600;
      worldBottom = 350;
    } else {
      worldLeft -= 28;
      worldTop -= 28;
      worldRight += 28;
      worldBottom += 28;
    }
  }

  const worldW = Math.max(120, worldRight - worldLeft);
  const worldH = Math.max(80, worldBottom - worldTop);

  const fitScale = Math.min(drawW / worldW, drawH / worldH);
  const scale =
    settings.scaleMode === 'fit'
      ? fitScale
      : fitScale * (Math.max(10, Math.min(400, settings.customScalePercent)) / 100);

  const offsetX = settings.centerPlot
    ? drawLeft + (drawW - worldW * scale) / 2 - worldLeft * scale
    : drawLeft + 2 - worldLeft * scale;
  const offsetY = settings.centerPlot
    ? drawTop + (drawH - worldH * scale) / 2 - worldTop * scale
    : drawTop + 2 - worldTop * scale;

  const tx = (wx: number) => offsetX + wx * scale;
  const ty = (wy: number) => offsetY + wy * scale;
  const ts = (wl: number) => wl * scale;

  // --- Optional imported PDF background raster ---
  if (
    plan.pdfBackgroundDataUrl &&
    plan.showPdfBackground !== false &&
    isSafeImageDataUrl(plan.pdfBackgroundDataUrl)
  ) {
    const bgW = plan.pdfBackgroundWidth ?? 900;
    const bgH = plan.pdfBackgroundHeight ?? 650;
    try {
      doc.addImage(
        plan.pdfBackgroundDataUrl,
        plan.pdfBackgroundDataUrl.includes('image/jpeg') ? 'JPEG' : 'PNG',
        tx(0),
        ty(0),
        ts(bgW),
        ts(bgH)
      );
    } catch {
      // Ignore background image decode error
    }
  }

  // --- Era Legend & Net Tables (only for legacy non-exploded net bodies) ---
  if (hasLegacyBodies) {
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

    const labelLeftX = tx(24);
    const topRowsLocal: Array<{label: string; h: number; header?: boolean}> = [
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
    for (const row of topRowsLocal) {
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

    let bry = layout.maxBottomY + 42;
    const botRowsLocal = [
      {label: 'N° Plomos (1 k)', h: 18},
      {label: 'Cabo Principal', h: 18},
      {label: 'Cabo Portaplomos', h: 18},
      {label: 'Medida C. Princ. (Bz)', h: 18},
      {label: 'Kilo/braza', h: 18},
      {label: 'D.V', h: 18},
    ];
    for (const row of botRowsLocal) {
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
  }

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
  const botStartY = layout.maxBottomY + 42;
  const botRows = [
    {label: 'N° Plomos (1 k)', h: 18},
    {label: 'Cabo Principal', h: 18},
    {label: 'Cabo Portaplomos', h: 18},
    {label: 'Medida C. Princ. (Bz)', h: 18},
    {label: 'Kilo/braza', h: 18},
    {label: 'D.V', h: 18},
  ];

  // --- Draw each Cuerpo column & trapezoidal net section (only if legacy non-exploded) ---
  for (const cb of hasLegacyBodies ? layout.bodies : []) {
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
    doc.setFillColor(...applyColorMode(pal.pdfFill, cm, true));
    doc.setDrawColor(...applyColorMode(pal.pdfStroke, cm));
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
  if (hasLegacyBodies) {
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
    const rawRgb = hexToRgb(ent.color);
    const [r, g, b] = applyColorMode(rawRgb, cm);
    doc.setDrawColor(r, g, b);
    doc.setTextColor(r, g, b);
    doc.setFillColor(r, g, b);
    doc.setLineWidth(Math.max(0.25, ent.strokeWidth * scale * 0.7));
    const lsMeta = LINE_STYLES.find((s) => s.id === (ent.lineStyle ?? 'solid'));
    doc.setLineDashPattern(lsMeta?.pdfDash ?? [], 0);

    const applyFillIfAny = () => {
      if (!ent.fillColor || ent.fillColor === 'transparent' || ent.fillColor === 'none') return false;
      const fillRgb = applyColorMode(hexToRgb(ent.fillColor), cm, true);
      doc.setFillColor(...fillRgb);
      return true;
    };

    const drawWithOptionalFill = (op: () => void, closePoly = false) => {
      const hasFill = applyFillIfAny();
      const opacity = ent.fillOpacity ?? 1;
      if (hasFill && opacity < 0.99 && opacity > 0) {
        doc.saveGraphicsState();
        doc.setGState(
          new (doc as unknown as {GState: new (opts: {opacity: number}) => unknown}).GState({opacity})
        );
        op();
        doc.restoreGraphicsState();
        void closePoly;
      } else {
        op();
      }
    };

    if (ent.type === 'line' && ent.points.length >= 2) {
      doc.line(
        tx(ent.points[0].x),
        ty(ent.points[0].y),
        tx(ent.points[1].x),
        ty(ent.points[1].y)
      );
    } else if (ent.type === 'polyline' && ent.points.length >= 2) {
      const hasFill = Boolean(ent.closed && ent.fillColor && ent.fillColor !== 'transparent' && ent.fillColor !== 'none');
      if (ent.closed && ent.points.length >= 3) {
        const deltas: Array<[number, number]> = [];
        for (let i = 1; i < ent.points.length; i++) {
          deltas.push([
            ts(ent.points[i].x - ent.points[i - 1].x),
            ts(ent.points[i].y - ent.points[i - 1].y),
          ]);
        }
        if (hasFill) {
          drawWithOptionalFill(() => {
            doc.lines(deltas, tx(ent.points[0].x), ty(ent.points[0].y), [1, 1], 'FD', true);
          }, true);
        } else {
          doc.lines(deltas, tx(ent.points[0].x), ty(ent.points[0].y), [1, 1], 'S', true);
        }
      } else {
        for (let i = 0; i < ent.points.length - 1; i++) {
          doc.line(
            tx(ent.points[i].x),
            ty(ent.points[i].y),
            tx(ent.points[i + 1].x),
            ty(ent.points[i + 1].y)
          );
        }
      }
    } else if (ent.type === 'hatch') {
      const hShape = ent.hatchShape ?? 'rect';
      // Build exact polygon approximation for analytical line clipping
      let clipPoly: Array<{x: number; y: number}> = [];
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;

      if (hShape === 'circle' && ent.hatchCenter && ent.hatchRx) {
        const cx = ent.hatchCenter.x;
        const cy = ent.hatchCenter.y;
        const r = Math.max(2, ent.hatchRx);
        const segs = 40;
        for (let i = 0; i < segs; i++) {
          const a = (i * Math.PI * 2) / segs;
          clipPoly.push({x: cx + r * Math.cos(a), y: cy + r * Math.sin(a)});
        }
        minX = cx - r;
        maxX = cx + r;
        minY = cy - r;
        maxY = cy + r;
      } else if (hShape === 'ellipse' && ent.hatchCenter && ent.hatchRx && ent.hatchRy) {
        const cx = ent.hatchCenter.x;
        const cy = ent.hatchCenter.y;
        const rx = Math.max(2, ent.hatchRx);
        const ry = Math.max(2, ent.hatchRy);
        const segs = 40;
        for (let i = 0; i < segs; i++) {
          const a = (i * Math.PI * 2) / segs;
          clipPoly.push({x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a)});
        }
        minX = cx - rx;
        maxX = cx + rx;
        minY = cy - ry;
        maxY = cy + ry;
      } else if (hShape === 'polygon' && ent.points.length >= 3) {
        clipPoly = ent.points;
        for (const p of clipPoly) {
          if (p.x < minX) minX = p.x;
          if (p.y < minY) minY = p.y;
          if (p.x > maxX) maxX = p.x;
          if (p.y > maxY) maxY = p.y;
        }
      } else if (ent.points.length >= 2) {
        const rx1 = Math.min(ent.points[0].x, ent.points[1].x);
        const ry1 = Math.min(ent.points[0].y, ent.points[1].y);
        const rx2 = Math.max(ent.points[0].x, ent.points[1].x);
        const ry2 = Math.max(ent.points[0].y, ent.points[1].y);
        clipPoly = [
          {x: rx1, y: ry1},
          {x: rx2, y: ry1},
          {x: rx2, y: ry2},
          {x: rx1, y: ry2},
        ];
        minX = rx1;
        minY = ry1;
        maxX = rx2;
        maxY = ry2;
      }

      if (clipPoly.length >= 3) {
        const pat = ent.hatchPattern ?? 'diag45';
        const step = Math.max(4, 10 * (ent.hatchScale ?? 1));
        doc.setLineDashPattern([], 0);

        const drawClippedLine = (ax: number, ay: number, bx: number, by: number) => {
          const dx = bx - ax;
          const dy = by - ay;
          const tsList: number[] = [];
          for (let i = 0; i < clipPoly.length; i++) {
            const p1 = clipPoly[i];
            const p2 = clipPoly[(i + 1) % clipPoly.length];
            const sx = p2.x - p1.x;
            const sy = p2.y - p1.y;
            const denom = dx * sy - dy * sx;
            if (Math.abs(denom) < 1e-9) continue;
            const t = ((p1.x - ax) * sy - (p1.y - ay) * sx) / denom;
            const u = ((p1.x - ax) * dy - (p1.y - ay) * dx) / denom;
            if (t >= 0 && t <= 1 && u >= 0 && u <= 1) tsList.push(t);
          }
          if (tsList.length < 2) return;
          tsList.sort((m, n) => m - n);
          for (let k = 0; k + 1 < tsList.length; k += 2) {
            const t0 = tsList[k];
            const t1 = tsList[k + 1];
            if (t1 - t0 < 1e-5) continue;
            doc.line(
              tx(ax + dx * t0),
              ty(ay + dy * t0),
              tx(ax + dx * t1),
              ty(ay + dy * t1)
            );
          }
        };

        const pointInPoly = (px: number, py: number) => {
          let inside = false;
          for (let i = 0, j = clipPoly.length - 1; i < clipPoly.length; j = i++) {
            const xi = clipPoly[i].x;
            const yi = clipPoly[i].y;
            const xj = clipPoly[j].x;
            const yj = clipPoly[j].y;
            if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi) {
              inside = !inside;
            }
          }
          return inside;
        };

        const w = maxX - minX;
        const h = maxY - minY;
        const pad = Math.max(w, h) + step * 2;

        // Solid fill (or faint base fill for concrete/solid)
        if (pat === 'solid') {
          doc.saveGraphicsState();
          doc.setGState(
            new (doc as unknown as {GState: new (opts: {opacity: number}) => unknown}).GState({
              opacity: ent.hatchOpacity ?? 0.25,
            })
          );
          if (hShape === 'circle' && ent.hatchCenter && ent.hatchRx) {
            doc.circle(tx(ent.hatchCenter.x), ty(ent.hatchCenter.y), ts(ent.hatchRx), 'F');
          } else if (hShape === 'ellipse' && ent.hatchCenter && ent.hatchRx && ent.hatchRy) {
            doc.ellipse(tx(ent.hatchCenter.x), ty(ent.hatchCenter.y), ts(ent.hatchRx), ts(ent.hatchRy), 'F');
          } else {
            const deltas: Array<[number, number]> = [];
            for (let i = 1; i < clipPoly.length; i++) {
              deltas.push([ts(clipPoly[i].x - clipPoly[i - 1].x), ts(clipPoly[i].y - clipPoly[i - 1].y)]);
            }
            doc.lines(deltas, tx(clipPoly[0].x), ty(clipPoly[0].y), [1, 1], 'F', true);
          }
          doc.restoreGraphicsState();
        } else {
          if (pat === 'diag45' || pat === 'mesh' || pat === 'ansi32' || pat === 'steel') {
            for (let d = -step; d < w + h + step; d += step) {
              drawClippedLine(minX + d, minY - pad, minX + d - (h + pad * 2), minY + h + pad);
              if (pat === 'ansi32') {
                drawClippedLine(minX + d + step * 0.28, minY - pad, minX + d + step * 0.28 - (h + pad * 2), minY + h + pad);
              }
              if (pat === 'steel') {
                doc.setLineDashPattern([1.8, 1.2], 0);
                drawClippedLine(minX + d + step * 0.5, minY - pad, minX + d + step * 0.5 - (h + pad * 2), minY + h + pad);
                doc.setLineDashPattern([], 0);
              }
            }
          }
          if (pat === 'diag135' || pat === 'mesh') {
            for (let d = -step; d < w + h + step; d += step) {
              drawClippedLine(minX + d - pad, minY - pad, minX + d + h + pad, minY + h + pad);
            }
          }
          if (pat === 'horizontal' || pat === 'cross' || pat === 'brick' || pat === 'hex' || pat === 'tiles') {
            for (let y = minY + step * 0.5; y < maxY; y += step) {
              drawClippedLine(minX - 2, y, maxX + 2, y);
            }
          }
          if (pat === 'vertical' || pat === 'cross' || pat === 'tiles') {
            for (let x = minX + step * 0.5; x < maxX; x += step) {
              drawClippedLine(x, minY - 2, x, maxY + 2);
            }
          }
          if (pat === 'brick') {
            let rowIdx = 0;
            for (let y = minY + step * 0.5; y < maxY; y += step) {
              const offset = rowIdx % 2 === 0 ? 0 : step;
              for (let x = minX + offset; x < maxX; x += step * 2) {
                drawClippedLine(x, y, x, Math.min(maxY, y + step));
              }
              rowIdx++;
            }
          }
          if (pat === 'dots' || pat === 'concrete' || pat === 'gravel') {
            for (let x = minX + step * 0.5; x < maxX; x += step) {
              for (let y = minY + step * 0.5; y < maxY; y += step) {
                if (pointInPoly(x, y)) {
                  if (pat === 'gravel') {
                    doc.rect(tx(x - 1.2), ty(y - 0.9), ts(2.4), ts(1.8), 'S');
                  } else {
                    doc.circle(tx(x), ty(y), pat === 'concrete' ? 0.45 : 0.35, 'F');
                  }
                }
              }
            }
          }
          if (pat === 'wood' || pat === 'waves') {
            const amp = pat === 'waves' ? step * 0.2 : step * 0.12;
            const segW = Math.max(4, step * 0.6);
            for (let y = minY + step * 0.5; y < maxY; y += step * 0.75) {
              for (let x = minX; x < maxX; x += segW) {
                const y1 = y + Math.sin(x * 0.12) * amp;
                const y2 = y + Math.sin((x + segW) * 0.12) * amp;
                if (pointInPoly(x + segW * 0.5, (y1 + y2) * 0.5)) {
                  doc.line(tx(x), ty(y1), tx(x + segW), ty(y2));
                }
              }
            }
          }
          if (pat === 'chevron') {
            const cw = step * 1.2;
            for (let y = minY; y < maxY + step; y += step * 0.8) {
              for (let x = minX; x < maxX; x += cw) {
                drawClippedLine(x, y + step * 0.35, x + cw * 0.5, y);
                drawClippedLine(x + cw * 0.5, y, x + cw, y + step * 0.35);
              }
            }
          }
          if (pat === 'grass') {
            for (let x = minX + step * 0.5; x < maxX; x += step) {
              for (let y = minY + step * 0.6; y < maxY; y += step) {
                if (pointInPoly(x, y)) {
                  doc.line(tx(x), ty(y + 1.5), tx(x), ty(y - 2.2));
                  doc.line(tx(x), ty(y), tx(x - 1.6), ty(y - 1.6));
                  doc.line(tx(x), ty(y), tx(x + 1.6), ty(y - 1.6));
                }
              }
            }
          }
          if (pat === 'stars') {
            for (let x = minX + step * 0.5; x < maxX; x += step) {
              for (let y = minY + step * 0.5; y < maxY; y += step) {
                if (pointInPoly(x, y)) {
                  doc.line(tx(x - 1.8), ty(y), tx(x + 1.8), ty(y));
                  doc.line(tx(x), ty(y - 1.8), tx(x), ty(y + 1.8));
                  doc.line(tx(x - 1.3), ty(y - 1.3), tx(x + 1.3), ty(y + 1.3));
                  doc.line(tx(x + 1.3), ty(y - 1.3), tx(x - 1.3), ty(y + 1.3));
                }
              }
            }
          }
          if (pat === 'hex') {
            for (let x = minX + step * 0.5; x < maxX; x += step * 1.4) {
              drawClippedLine(x, minY - 2, x, maxY + 2);
            }
          }
        }

        // Draw exact crisp outline
        if (hShape === 'circle' && ent.hatchCenter && ent.hatchRx) {
          doc.circle(tx(ent.hatchCenter.x), ty(ent.hatchCenter.y), ts(ent.hatchRx), 'S');
        } else if (hShape === 'ellipse' && ent.hatchCenter && ent.hatchRx && ent.hatchRy) {
          doc.ellipse(tx(ent.hatchCenter.x), ty(ent.hatchCenter.y), ts(ent.hatchRx), ts(ent.hatchRy), 'S');
        } else {
          const deltas: Array<[number, number]> = [];
          for (let i = 1; i < clipPoly.length; i++) {
            deltas.push([ts(clipPoly[i].x - clipPoly[i - 1].x), ts(clipPoly[i].y - clipPoly[i - 1].y)]);
          }
          doc.lines(deltas, tx(clipPoly[0].x), ty(clipPoly[0].y), [1, 1], 'S', true);
        }
      }
    } else if (ent.type === 'rect' && ent.points.length >= 2) {
      const x1 = Math.min(ent.points[0].x, ent.points[1].x);
      const y1 = Math.min(ent.points[0].y, ent.points[1].y);
      const w = Math.abs(ent.points[1].x - ent.points[0].x);
      const h = Math.abs(ent.points[1].y - ent.points[0].y);
      if (applyFillIfAny()) {
        drawWithOptionalFill(() => doc.rect(tx(x1), ty(y1), ts(w), ts(h), 'FD'));
      } else {
        doc.rect(tx(x1), ty(y1), ts(w), ts(h), 'S');
      }
    } else if (ent.type === 'circle' && ent.points.length >= 2) {
      const rad = Math.hypot(ent.points[1].x - ent.points[0].x, ent.points[1].y - ent.points[0].y);
      if (applyFillIfAny()) {
        drawWithOptionalFill(() => doc.circle(tx(ent.points[0].x), ty(ent.points[0].y), ts(rad), 'FD'));
      } else {
        doc.circle(tx(ent.points[0].x), ty(ent.points[0].y), ts(rad), 'S');
      }
    } else if (ent.type === 'ellipse' && ent.points.length >= 2) {
      const cx = (ent.points[0].x + ent.points[1].x) / 2;
      const cy = (ent.points[0].y + ent.points[1].y) / 2;
      const rx = Math.abs(ent.points[1].x - ent.points[0].x) / 2;
      const ry = Math.abs(ent.points[1].y - ent.points[0].y) / 2;
      if (applyFillIfAny()) {
        drawWithOptionalFill(() => doc.ellipse(tx(cx), ty(cy), ts(rx), ts(ry), 'FD'));
      } else {
        doc.ellipse(tx(cx), ty(cy), ts(rx), ts(ry), 'S');
      }
    } else if (ent.type === 'polygon' && ent.points.length >= 2) {
      const sides = ent.polygonSides ?? 6;
      const cx = ent.points[0].x;
      const cy = ent.points[0].y;
      const rad = Math.hypot(ent.points[1].x - cx, ent.points[1].y - cy);
      const start = Math.atan2(ent.points[1].y - cy, ent.points[1].x - cx);
      const verts: Array<{x: number; y: number}> = [];
      for (let i = 0; i < sides; i++) {
        const a = start + (i * Math.PI * 2) / sides;
        verts.push({x: cx + rad * Math.cos(a), y: cy + rad * Math.sin(a)});
      }
      if (applyFillIfAny()) {
        const deltas: Array<[number, number]> = [];
        for (let i = 1; i < verts.length; i++) {
          deltas.push([ts(verts[i].x - verts[i - 1].x), ts(verts[i].y - verts[i - 1].y)]);
        }
        drawWithOptionalFill(() => {
          doc.lines(deltas, tx(verts[0].x), ty(verts[0].y), [1, 1], 'FD', true);
        }, true);
      } else {
        for (let i = 0; i < sides; i++) {
          const p1 = verts[i];
          const p2 = verts[(i + 1) % sides];
          doc.line(tx(p1.x), ty(p1.y), tx(p2.x), ty(p2.y));
        }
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
      const isMono = ent.fontFamily === 'IBM Plex Mono' || ent.fontFamily === 'Courier New';
      const isSerif = ent.fontFamily === 'Georgia';
      const family = isMono ? 'courier' : isSerif ? 'times' : 'helvetica';
      const bold = (ent.fontWeight ?? 'bold') === 'bold';
      const italic = ent.fontStyle === 'italic';
      const style = bold && italic ? 'bolditalic' : bold ? 'bold' : italic ? 'italic' : 'normal';
      const fs = Math.max(3.2, ts(ent.fontSize ?? 14));
      doc.setFont(family, style);
      doc.setFontSize(fs);
      const px = tx(ent.points[0].x);
      const py = ty(ent.points[0].y);
      const lines = ent.text.split('\n');
      const align = ent.align ?? 'left';
      const lineStep = fs * 0.44;
      lines.forEach((ln, idx) => {
        const ly = py + idx * lineStep;
        doc.text(ln, px, ly, {
          align,
          angle: ent.rotation ? -ent.rotation : 0,
        });
        const dec = ent.textDecoration ?? 'none';
        if (dec !== 'none' && ln.length > 0) {
          doc.setLineDashPattern([], 0);
          const tw = doc.getTextWidth(ln);
          const startX = align === 'center' ? px - tw / 2 : align === 'right' ? px - tw : px;
          if (dec === 'underline' || dec === 'both') {
            doc.line(startX, ly + fs * 0.1, startX + tw, ly + fs * 0.1);
          }
          if (dec === 'overline' || dec === 'both') {
            doc.line(startX, ly - fs * 0.34, startX + tw, ly - fs * 0.34);
          }
        }
      });
    } else if (ent.type === 'dimension' && ent.points.length >= 2) {
      const [p1, p2] = ent.points;
      const g = computeDimensionGeometry(p1, p2, {
        mode: ent.dimMode ?? 'aligned',
        offset: ent.dimOffset ?? -26,
        extGap: ent.dimExtGap ?? 2,
        extOvershoot: ent.dimExtOvershoot ?? 5,
        textPos: ent.dimTextPos ?? 'above',
        fontSize: ent.dimFontSize ?? 10,
      });
      const prevLw = doc.getLineWidth();
      doc.setLineWidth(Math.max(0.12, prevLw * 0.72));
      doc.line(tx(g.ext1Start.x), ty(g.ext1Start.y), tx(g.ext1End.x), ty(g.ext1End.y));
      doc.line(tx(g.ext2Start.x), ty(g.ext2Start.y), tx(g.ext2End.x), ty(g.ext2End.y));
      doc.setLineWidth(prevLw);
      doc.line(tx(g.d1.x), ty(g.d1.y), tx(g.d2.x), ty(g.d2.y));

      const arrowStyle = ent.dimArrowStyle ?? 'arrow';
      const arrowLen = ent.dimArrowSize ?? 8;
      const drawTerm = (tip: {x: number; y: number}, towards: {x: number; y: number}) => {
        if (arrowStyle === 'none') return;
        const tpx = tx(tip.x);
        const tpy = ty(tip.y);
        if (arrowStyle === 'dot') {
          doc.circle(tpx, tpy, Math.max(0.35, ts(arrowLen * 0.32)), 'F');
          return;
        }
        const ang = Math.atan2(ty(towards.y) - tpy, tx(towards.x) - tpx);
        const lenMm = Math.max(1.2, ts(arrowLen));
        if (arrowStyle === 'tick') {
          const ta = ang + Math.PI / 4;
          doc.line(
            tpx - Math.cos(ta) * lenMm * 0.7,
            tpy - Math.sin(ta) * lenMm * 0.7,
            tpx + Math.cos(ta) * lenMm * 0.7,
            tpy + Math.sin(ta) * lenMm * 0.7
          );
          return;
        }
        const aw = lenMm * 0.34;
        const bx = tpx + Math.cos(ang) * lenMm;
        const by = tpy + Math.sin(ang) * lenMm;
        const nx = -Math.sin(ang) * aw;
        const ny = Math.cos(ang) * aw;
        doc.triangle(tpx, tpy, bx + nx, by + ny, bx - nx, by - ny, 'F');
      };
      drawTerm(g.d1, g.d2);
      drawTerm(g.d2, g.d1);

      const label = formatDimensionLabel(
        g.measuredPx,
        plan.measureUnit ?? 'm',
        plan.metersPerPx ?? 0.02,
        ent,
        ent.dimPrecision ?? 2,
        true
      );
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(Math.max(4.5, ts(ent.dimFontSize ?? 10)));
      doc.text(label, tx(g.textPos.x), ty(g.textPos.y), {
        align: 'center',
        angle: -g.textAngleDeg,
      });
    }
  }
  doc.setLineDashPattern([], 0);

  // Footer note on Page 1
  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.text(
    `Generado con RedCAD  ·  ${new Date().toLocaleDateString('es-CL')}  ·  ${settings.paperSize.toUpperCase()} (${settings.orientation === 'landscape' ? 'Horizontal' : 'Vertical'})  ·  Escala: ${settings.scaleMode === 'fit' ? 'Ajustada' : settings.scaleLabel}`,
    margin + 3,
    pageH - margin - 2.5
  );
  doc.text(
    settings.includeBomPage ? 'Página 1 de 2 — Plano Técnico' : 'Página 1 de 1 — Plano Técnico',
    pageW - margin - 3,
    pageH - margin - 2.5,
    {align: 'right'}
  );

  if (!settings.includeBomPage) {
    const safeName = (plan.vessel || plan.name).replace(/[^a-z0-9]+/gi, '_').toUpperCase();
    doc.save(`PLANO_${safeName}.pdf`);
    return;
  }

  // =========================================================================
  // PAGE 2: BILL OF MATERIALS (CUADRO DE CUERPOS Y MATERIALES)
  // =========================================================================
  doc.addPage([pageW, pageH], settings.orientation);
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageW, pageH, 'F');
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.4);
  doc.rect(margin, margin, pageW - margin * 2, pageH - margin * 2);

  let p2TextX = margin + 6;
  if (logoImg) {
    const maxH = 12.5;
    let lw = maxH * logoImg.aspect;
    let lh = maxH;
    if (lw > 26) {
      lw = 26;
      lh = lw / Math.max(0.1, logoImg.aspect);
    }
    doc.addImage(logoImg.dataUrl, logoImg.format, margin + 4, margin + (20 - lh) / 2, lw, lh);
    p2TextX = margin + 8 + lw;
  }
  doc.setTextColor(11, 33, 82);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('CUADRO DE CUERPOS Y MATERIALES', p2TextX, margin + 10);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`${plan.name}  ·  ${plan.vessel}  ·  ${plan.season}`, p2TextX, margin + 16);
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

  // Materials Table (scales proportionally to selected paper width)
  let tableY = margin + 47;
  const tblW = pageW - margin * 2 - 12;
  const colRatios = [0.12, 0.14, 0.37, 0.09, 0.08, 0.11, 0.09];
  const colLabels = ['Categoría', 'Subtipo', 'Especificación Material', 'Cantidad', 'Unidad', 'Equivalencia', 'Cuerpos'];
  let runX = margin + 6;
  const cols = colLabels.map((label, i) => {
    const w = tblW * colRatios[i];
    const col = {label, x: runX, w};
    runX += w;
    return col;
  });

  doc.setFillColor(...applyColorMode([11, 45, 92], cm, true));
  doc.rect(margin + 6, tableY, tblW, 8, 'F');
  doc.setTextColor(cm === 'monochrome' ? 15 : 255, cm === 'monochrome' ? 15 : 255, cm === 'monochrome' ? 15 : 255);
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
