import type {NetPlan} from '../types/net';
import {computePlanLayout} from './layout';
import {getEntityBBox} from './cadGeometry';

export type RasterExportMode = 'png-transparent' | 'png-dark' | 'jpg-white';

export async function exportSvgToRaster(
  svgEl: SVGSVGElement | null,
  plan: NetPlan,
  mode: RasterExportMode
): Promise<boolean> {
  if (!svgEl) return false;

  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  const viewportG = clone.querySelector('g[data-cad-viewport="true"]') as SVGGElement | null;

  // Compute tight content bounds
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  if (plan.bodies.length > 0 && !plan.bodiesConvertedToEntities) {
    const layout = computePlanLayout(plan);
    minX = 20;
    minY = 16;
    maxX = layout.canvasWidth - 60;
    maxY = layout.canvasHeight - 20;
  }

  for (const ent of plan.entities) {
    const b = getEntityBBox(ent);
    if (b.minX < minX) minX = b.minX - 24;
    if (b.minY < minY) minY = b.minY - 24;
    if (b.maxX > maxX) maxX = b.maxX + 24;
    if (b.maxY > maxY) maxY = b.maxY + 24;
  }

  if (!Number.isFinite(minX) || !Number.isFinite(maxX)) {
    minX = 0;
    minY = 0;
    maxX = 1200;
    maxY = 720;
  }

  const width = Math.max(400, Math.round(maxX - minX));
  const height = Math.max(300, Math.round(maxY - minY));

  // Strip grid background & UI overlays from exported image
  clone.querySelectorAll('[data-cad-grid="true"], [data-cad-overlay="true"]').forEach((el) => {
    el.remove();
  });

  if (viewportG) {
    viewportG.setAttribute('transform', 'translate(0, 0) scale(1)');
  }

  // For white JPG background, switch pure-white stroke highlights to dark navy so lines remain legible
  if (mode === 'jpg-white') {
    clone.querySelectorAll('[stroke="#ffffff"], [stroke="#f1f5f9"]').forEach((el) => {
      el.setAttribute('stroke', '#0f172a');
    });
    clone.querySelectorAll('text[fill="#e2e8f0"], text[fill="#cbd5e1"], text[fill="#f1f5f9"]').forEach((el) => {
      el.setAttribute('fill', '#0f172a');
    });
  }

  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('viewBox', `${minX} ${minY} ${width} ${height}`);
  clone.setAttribute('width', String(width * 2));
  clone.setAttribute('height', String(height * 2));

  const serializer = new XMLSerializer();
  const svgString = serializer.serializeToString(clone);
  const svgBlob = new Blob([svgString], {type: 'image/svg+xml;charset=utf-8'});
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });

    const scaleFactor = Math.min(2.5, Math.max(1, 2400 / Math.max(width, height)));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scaleFactor);
    canvas.height = Math.round(height * scaleFactor);
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;

    if (mode === 'png-dark') {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    } else if (mode === 'jpg-white') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    } else {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }

    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const mime = mode === 'jpg-white' ? 'image/jpeg' : 'image/png';
    const ext = mode === 'jpg-white' ? 'jpg' : 'png';
    const suffix = mode === 'png-transparent' ? '_SIN_FONDO' : mode === 'jpg-white' ? '_BLANCO' : '';
    const safeName = (plan.name || 'DIBUJO')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .toUpperCase();

    const dataUrl = canvas.toDataURL(mime, mode === 'jpg-white' ? 0.94 : 1);
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${safeName}${suffix}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return true;
  } finally {
    URL.revokeObjectURL(url);
  }
}
