import {
  PLOT_FONT_FAMILIES,
  getPaperDimensionsMm,
  isSafeImageDataUrl,
  type PlotSettings,
} from '../types/plot';
import {isNetPlan, type NetPlan} from '../types/net';
import {computePlanLayout} from './layout';
import {calculateBillOfMaterials} from './materials';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function adaptSvgForWhitePaper(svgClone: SVGSVGElement): void {
  // Remove dark background grid and UI selection overlays
  svgClone
    .querySelectorAll('[data-cad-grid="true"], [data-cad-overlay="true"]')
    .forEach((el) => el.remove());

  const isVeryLight = (val: string | null): boolean => {
    if (!val) return false;
    const norm = val.trim().toLowerCase();
    return (
      norm === '#ffffff' ||
      norm === '#fff' ||
      norm === '#f1f5f9' ||
      norm === '#f8fafc' ||
      norm === '#e2e8f0' ||
      norm === '#e5e7eb' ||
      norm === '#cbd5e1' ||
      norm === '#bae6fd' ||
      norm === '#bfdbfe'
    );
  };

  const isDarkTableBg = (val: string | null): boolean => {
    if (!val) return false;
    const norm = val.trim().toLowerCase();
    return (
      norm === '#070a0f' ||
      norm === '#090d14' ||
      norm === '#0a0e14' ||
      norm === '#0f1621' ||
      norm === '#000000' ||
      norm === '#000'
    );
  };

  svgClone.querySelectorAll('*').forEach((node) => {
    const stroke = node.getAttribute('stroke');
    const fill = node.getAttribute('fill');
    if (isVeryLight(stroke)) {
      node.setAttribute('stroke', '#0f172a');
    }
    if (node.tagName.toLowerCase() === 'text' && isVeryLight(fill)) {
      node.setAttribute('fill', '#0f172a');
    } else if (node.tagName.toLowerCase() === 'rect' && isDarkTableBg(fill)) {
      node.setAttribute('fill', '#ffffff');
    }
  });

  // Remove viewport pan/zoom transform on inner group so viewBox controls scale accurately
  const vp = svgClone.querySelector('[data-cad-viewport="true"]');
  if (vp) vp.removeAttribute('transform');
}

export async function printPlanWithPlotSettings(
  svgEl: SVGSVGElement | null,
  plan: NetPlan,
  settings: PlotSettings
): Promise<void> {
  if (!svgEl) {
    window.print();
    return;
  }

  const {pageW, pageH} = getPaperDimensionsMm(settings.paperSize, settings.orientation);
  const bom = calculateBillOfMaterials(plan);
  const layout = computePlanLayout(plan);
  const fontMeta =
    PLOT_FONT_FAMILIES.find((f) => f.id === settings.headerFontFamily) ??
    PLOT_FONT_FAMILIES[0];

  const isNet = isNetPlan(plan);
  const hasLegacyBodies = layout.bodies.length > 0 && !plan.bodiesConvertedToEntities;

  // Compute exact world bounding box matching PlotModal preview
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  if (hasLegacyBodies) {
    minX = 14;
    minY = 52;
    maxX = Math.max(layout.canvasWidth - 51, 614);
    maxY = layout.canvasHeight - 13;
  } else if (plan.pdfBackgroundDataUrl && plan.showPdfBackground !== false) {
    minX = 0;
    minY = 0;
    maxX = plan.pdfBackgroundWidth ?? 900;
    maxY = plan.pdfBackgroundHeight ?? 650;
  }
  for (const ent of plan.entities) {
    for (const p of ent.points) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    if (ent.type === 'circle' && ent.points.length >= 2) {
      const r = Math.hypot(
        ent.points[1].x - ent.points[0].x,
        ent.points[1].y - ent.points[0].y
      );
      minX = Math.min(minX, ent.points[0].x - r);
      maxX = Math.max(maxX, ent.points[0].x + r);
      minY = Math.min(minY, ent.points[0].y - r);
      maxY = Math.max(maxY, ent.points[0].y + r);
    }
  }
  if (!Number.isFinite(minX)) {
    minX = 0;
    minY = 0;
    maxX = 600;
    maxY = 350;
  }
  const pad = hasLegacyBodies ? 12 : 28;
  const vbX = minX - pad;
  const vbY = minY - pad;
  const vbW = Math.max(120, maxX - minX + pad * 2);
  const vbH = Math.max(80, maxY - minY + pad * 2);

  const margin = Math.max(4, Math.min(30, settings.marginMm));
  const headerH = settings.showHeader
    ? Math.max(24, (settings.headerTitleSize + settings.headerSubtitleSize) * 0.52 + 12)
    : 0;
  const footerH = 6;
  const drawW = Math.max(20, pageW - margin * 2 - 4);
  const drawH = Math.max(20, pageH - margin * 2 - headerH - footerH - 4);

  const fitScale = Math.min(drawW / vbW, drawH / vbH);
  const drawScale =
    settings.scaleMode === 'fit'
      ? fitScale
      : fitScale * (Math.max(10, Math.min(400, settings.customScalePercent)) / 100);
  const svgW = vbW * drawScale;
  const svgH = vbH * drawScale;

  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  adaptSvgForWhitePaper(clone);
  clone.setAttribute('viewBox', `${vbX} ${vbY} ${vbW} ${vbH}`);
  clone.setAttribute('width', `${svgW}mm`);
  clone.setAttribute('height', `${svgH}mm`);
  clone.removeAttribute('class');
  clone.style.display = 'block';
  clone.style.width = `${svgW}mm`;
  clone.style.height = `${svgH}mm`;

  const svgMarkup = new XMLSerializer().serializeToString(clone);
  const colorFilter =
    settings.colorMode === 'grayscale'
      ? 'grayscale(100%)'
      : settings.colorMode === 'monochrome'
        ? 'grayscale(100%) contrast(220%)'
        : 'none';

  const customLogo =
    settings.showLogo && isSafeImageDataUrl(settings.customLogoDataUrl)
      ? settings.customLogoDataUrl
      : null;
  const borderCss = settings.showBorder ? '0.4mm solid #0f172a' : 'none';
  const alignItems = settings.centerPlot ? 'center' : 'flex-start';
  const justifyContent = settings.centerPlot ? 'center' : 'flex-start';

  const headerHtml = settings.showHeader
    ? `<header class="hdr" style="height:${headerH}mm;font-family:${escapeHtml(fontMeta.css)};">
        <div class="hdr-left">
          ${customLogo ? `<img src="${customLogo}" alt="Logo" class="logo" />` : ''}
          <div>
            <div class="title" style="font-size:${settings.headerTitleSize}pt;">${escapeHtml(settings.headerTitle)}</div>
            <div class="subtitle" style="font-size:${settings.headerSubtitleSize}pt;">${escapeHtml(settings.headerSubtitle)}</div>
          </div>
        </div>
        ${
          settings.showMetadataBox
            ? isNet
              ? `<div class="meta">
                  <div><strong>Cuerpos:</strong> ${bom.totalBodies} &nbsp;|&nbsp; <strong>Flot.:</strong> ${bom.totalFloats.toLocaleString('es-CL')}</div>
                  <div><strong>Plomos:</strong> ${bom.totalLeads.toLocaleString('es-CL')} kg &nbsp;|&nbsp; <strong>Escala:</strong> ${escapeHtml(settings.scaleMode === 'fit' ? 'Ajustada' : settings.scaleLabel)}</div>
                  <div><strong>Fecha:</strong> ${escapeHtml(plan.shipmentDate || new Date().toLocaleDateString('es-CL'))}</div>
                </div>`
              : `<div class="meta">
                  <div><strong>Plano:</strong> ${escapeHtml((plan.name || 'Dibujo').slice(0, 32))}</div>
                  <div><strong>Elementos:</strong> ${plan.entities.length} &nbsp;|&nbsp; <strong>Unid.:</strong> ${escapeHtml((plan.measureUnit ?? 'm').toUpperCase())}</div>
                  <div><strong>Escala:</strong> ${escapeHtml(settings.scaleMode === 'fit' ? 'Ajustada' : settings.scaleLabel)} &nbsp;|&nbsp; <strong>Fecha:</strong> ${escapeHtml(plan.shipmentDate || new Date().toLocaleDateString('es-CL'))}</div>
                </div>`
            : ''
        }
      </header>`
    : '';

  const html = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(plan.name)}</title>
<style>
  @page { size: ${pageW}mm ${pageH}mm; margin: 0; }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    width: ${pageW}mm;
    height: ${pageH}mm;
    background: #fff;
    color: #0f172a;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .sheet {
    position: relative;
    width: ${pageW}mm;
    height: ${pageH}mm;
    padding: ${margin}mm;
    filter: ${colorFilter};
  }
  .frame {
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    border: ${borderCss};
    overflow: hidden;
  }
  .hdr {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 4mm;
    padding: 2mm 3mm;
    border-bottom: 0.35mm solid #0f172a;
    flex-shrink: 0;
  }
  .hdr-left { display: flex; align-items: center; gap: 3.5mm; min-width: 0; }
  .logo { height: ${Math.max(10, headerH * 0.6)}mm; width: auto; object-fit: contain; }
  .title { font-weight: 700; color: #0b2152; line-height: 1.15; }
  .subtitle { color: #334155; line-height: 1.2; margin-top: 0.6mm; }
  .meta {
    font-family: "Courier New", monospace;
    font-size: 7.5pt;
    border: 0.25mm solid #0f172a;
    background: #f1f5f9;
    padding: 1.5mm 2.5mm;
    line-height: 1.35;
    flex-shrink: 0;
  }
  .canvas-area {
    flex: 1;
    display: flex;
    align-items: ${alignItems};
    justify-content: ${justifyContent};
    overflow: hidden;
    padding: 1.5mm;
  }
  .ftr {
    height: ${footerH}mm;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 3mm;
    border-top: 0.2mm solid #cbd5e1;
    font-family: "Courier New", monospace;
    font-size: 6.5pt;
    color: #475569;
    flex-shrink: 0;
  }
</style>
</head>
<body>
  <div class="sheet">
    <div class="frame">
      ${headerHtml}
      <div class="canvas-area">${svgMarkup}</div>
      <div class="ftr">
        <span>Generado con RedCAD · ${escapeHtml(new Date().toLocaleDateString('es-CL'))}</span>
        <span>${escapeHtml(settings.paperSize.toUpperCase())} · ${settings.orientation === 'landscape' ? 'Horizontal' : 'Vertical'} · Escala: ${escapeHtml(settings.scaleMode === 'fit' ? 'Ajustada' : settings.scaleLabel)}</span>
      </div>
    </div>
  </div>
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    window.print();
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  await new Promise<void>((resolve) => {
    setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        setTimeout(() => {
          iframe.remove();
        }, 1200);
        resolve();
      }
    }, 280);
  });
}
