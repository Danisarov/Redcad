import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type {CadEntity, NetPlan, Point2D} from '../types/net';
import {DEFAULT_CAD_METERS_PER_PX} from './units';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface PdfImportResult {
  plan: NetPlan;
  vectorCount: number;
  textCount: number;
  hasRasterFallback: boolean;
  pageCount: number;
}

function rgbToHex(r: number, g: number, b: number): string {
  const c = (n: number) => Math.max(0, Math.min(255, Math.round(n > 1 ? n : n * 255)));
  const hex =
    '#' +
    [c(r), c(g), c(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('');
  // Ensure very dark PDF strokes remain clearly visible on pure-black CAD canvas
  const lum = 0.299 * c(r) + 0.587 * c(g) + 0.114 * c(b);
  if (lum < 32) return '#f1f5f9';
  return hex;
}

function applyMatrix(m: number[], x: number, y: number): Point2D {
  return {
    x: m[0] * x + m[2] * y + m[4],
    y: m[1] * x + m[3] * y + m[5],
  };
}

/**
 * Imports a PDF plan completely client-side into an editable CAD drawing.
 * Extracts vector paths (lines, polylines, rectangles) and text items as individual CadEntity objects,
 * and attaches a toggleable raster background image when the PDF is scanned or low-vector.
 */
export async function importPdfToPlan(file: File, pageNumber = 1): Promise<PdfImportResult> {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({data: new Uint8Array(buffer)});
  const pdfDoc = await loadingTask.promise;
  const pageCount = pdfDoc.numPages;
  const safePageNum = Math.max(1, Math.min(pageCount, pageNumber));
  const page = await pdfDoc.getPage(safePageNum);

  const viewport = page.getViewport({scale: 1.5});
  const pdfW = viewport.width;
  const pdfH = viewport.height;
  const baseTransform = viewport.transform; // converts PDF space (Y-up) to canvas/CAD space (Y-down)

  const entities: CadEntity[] = [];
  let vectorCount = 0;
  let textCount = 0;
  const MAX_VECTORS = 4500;
  const MAX_TEXTS = 1800;

  let seq = 1;
  const nid = (p: string) => `pdf-${p}-${Date.now()}-${seq++}`;

  // 1. Extract vector geometry via operator list
  try {
    const opList = await page.getOperatorList();
    const OPS = pdfjsLib.OPS as Record<string, number>;

    interface GState {
      ctm: number[];
      strokeColor: string;
      fillColor: string;
      lineWidth: number;
    }

    let state: GState = {
      ctm: [...baseTransform],
      strokeColor: '#f1f5f9',
      fillColor: '#38bdf8',
      lineWidth: 1.2,
    };
    const stack: GState[] = [];
    let currentSubpath: Point2D[] = [];
    let closedSubpath = false;

    const flushSubpath = (isFill: boolean) => {
      if (currentSubpath.length < 2 || vectorCount >= MAX_VECTORS) {
        currentSubpath = [];
        closedSubpath = false;
        return;
      }
      if (currentSubpath.length === 2 && !closedSubpath) {
        const [a, b] = currentSubpath;
        if (Math.hypot(b.x - a.x, b.y - a.y) > 0.7) {
          entities.push({
            id: nid('ln'),
            type: 'line',
            color: state.strokeColor,
            strokeWidth: Math.max(0.6, Math.min(5, state.lineWidth)),
            layer: 'Geometría PDF',
            points: [a, b],
          });
          vectorCount++;
        }
      } else {
        entities.push({
          id: nid('pl'),
          type: 'polyline',
          color: state.strokeColor,
          fillColor: isFill ? state.fillColor : undefined,
          fillOpacity: isFill ? 0.18 : undefined,
          strokeWidth: Math.max(0.6, Math.min(5, state.lineWidth)),
          layer: 'Geometría PDF',
          closed: closedSubpath,
          points: currentSubpath,
        });
        vectorCount++;
      }
      currentSubpath = [];
      closedSubpath = false;
    };

    const handleSubOp = (op: number, coords: number[], idxRef: {i: number}) => {
      if (op === OPS.moveTo) {
        if (currentSubpath.length >= 2) flushSubpath(false);
        const pt = applyMatrix(state.ctm, coords[idxRef.i], coords[idxRef.i + 1]);
        currentSubpath = [pt];
        closedSubpath = false;
        idxRef.i += 2;
      } else if (op === OPS.lineTo) {
        const pt = applyMatrix(state.ctm, coords[idxRef.i], coords[idxRef.i + 1]);
        currentSubpath.push(pt);
        idxRef.i += 2;
      } else if (op === OPS.curveTo) {
        const x1 = coords[idxRef.i];
        const y1 = coords[idxRef.i + 1];
        const x2 = coords[idxRef.i + 2];
        const y2 = coords[idxRef.i + 3];
        const x3 = coords[idxRef.i + 4];
        const y3 = coords[idxRef.i + 5];
        idxRef.i += 6;
        const p0 = currentSubpath[currentSubpath.length - 1] ?? applyMatrix(state.ctm, x1, y1);
        const p1 = applyMatrix(state.ctm, x1, y1);
        const p2 = applyMatrix(state.ctm, x2, y2);
        const p3 = applyMatrix(state.ctm, x3, y3);
        const steps = 4;
        for (let s = 1; s <= steps; s++) {
          const t = s / steps;
          const u = 1 - t;
          currentSubpath.push({
            x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
            y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
          });
        }
      } else if (op === OPS.curveTo2 || op === OPS.curveTo3) {
        const x2 = coords[idxRef.i + 2];
        const y2 = coords[idxRef.i + 3];
        currentSubpath.push(applyMatrix(state.ctm, x2, y2));
        idxRef.i += 4;
      } else if (op === OPS.closePath) {
        closedSubpath = true;
      } else if (op === OPS.rectangle) {
        if (currentSubpath.length >= 2) flushSubpath(false);
        const rx = coords[idxRef.i];
        const ry = coords[idxRef.i + 1];
        const rw = coords[idxRef.i + 2];
        const rh = coords[idxRef.i + 3];
        idxRef.i += 4;
        const p1 = applyMatrix(state.ctm, rx, ry);
        const p2 = applyMatrix(state.ctm, rx + rw, ry + rh);
        if (vectorCount < MAX_VECTORS && Math.abs(p2.x - p1.x) < pdfW * 0.99 && Math.abs(p2.y - p1.y) < pdfH * 0.99) {
          entities.push({
            id: nid('rc'),
            type: 'rect',
            color: state.strokeColor,
            strokeWidth: Math.max(0.6, Math.min(4, state.lineWidth)),
            layer: 'Geometría PDF',
            points: [p1, p2],
          });
          vectorCount++;
        }
      }
    };

    for (let i = 0; i < opList.fnArray.length && vectorCount < MAX_VECTORS; i++) {
      const fn = opList.fnArray[i];
      const args = opList.argsArray[i];
      if (fn === OPS.save) {
        stack.push({...state, ctm: [...state.ctm]});
      } else if (fn === OPS.restore) {
        const popped = stack.pop();
        if (popped) state = popped;
      } else if (fn === OPS.transform && Array.isArray(args)) {
        state = {
          ...state,
          ctm: pdfjsLib.Util.transform(state.ctm, args as number[]),
        };
      } else if (fn === OPS.setLineWidth && typeof args?.[0] === 'number') {
        const scaleApprox = Math.hypot(state.ctm[0], state.ctm[1]) || 1;
        state.lineWidth = Math.max(0.5, Math.min(5, args[0] * scaleApprox * 0.65));
      } else if (fn === OPS.setStrokeRGBColor && args && args.length >= 3) {
        state.strokeColor = rgbToHex(Number(args[0]), Number(args[1]), Number(args[2]));
      } else if (fn === OPS.setStrokeGray && typeof args?.[0] === 'number') {
        const g = Number(args[0]);
        state.strokeColor = rgbToHex(g, g, g);
      } else if (fn === OPS.setFillRGBColor && args && args.length >= 3) {
        state.fillColor = rgbToHex(Number(args[0]), Number(args[1]), Number(args[2]));
      } else if (fn === OPS.constructPath && Array.isArray(args?.[0])) {
        const subOps = args[0] as number[];
        const coords = (Array.isArray(args[1]) ? args[1] : []) as number[];
        const idxRef = {i: 0};
        for (const sop of subOps) {
          handleSubOp(sop, coords, idxRef);
        }
      } else if (fn === OPS.moveTo || fn === OPS.lineTo || fn === OPS.rectangle || fn === OPS.closePath) {
        const flat = Array.isArray(args) ? (args as number[]) : [];
        handleSubOp(fn, flat, {i: 0});
      } else if (fn === OPS.stroke || fn === OPS.closeStroke || fn === OPS.fillStroke || fn === OPS.eoFillStroke) {
        flushSubpath(fn === OPS.fillStroke || fn === OPS.eoFillStroke);
      } else if (fn === OPS.fill || fn === OPS.eoFill) {
        flushSubpath(true);
      } else if (fn === OPS.endPath) {
        currentSubpath = [];
        closedSubpath = false;
      }
    }
  } catch {
    // Non-fatal: continue to text extraction and raster fallback
  }

  // 2. Extract editable text elements
  try {
    const textContent = await page.getTextContent();
    for (const rawItem of textContent.items) {
      if (textCount >= MAX_TEXTS) break;
      const item = rawItem as {str?: string; transform?: number[]; height?: number; width?: number};
      const str = item.str?.trim();
      if (!str || !Array.isArray(item.transform)) continue;
      const tx = pdfjsLib.Util.transform(baseTransform, item.transform);
      const fontSize = Math.max(6, Math.min(64, Math.hypot(tx[2], tx[3]) || (item.height ?? 10) * 1.5));
      const angleDeg = (Math.atan2(tx[1], tx[0]) * 180) / Math.PI;
      entities.push({
        id: nid('tx'),
        type: 'text',
        color: '#f1f5f9',
        strokeWidth: 1,
        layer: 'Textos PDF',
        points: [{x: tx[4], y: tx[5]}],
        text: str,
        fontSize: Math.round(fontSize * 10) / 10,
        fontFamily: 'Arial',
        fontWeight: 'normal',
        rotation: Math.abs(angleDeg) > 0.5 ? Math.round(angleDeg * 10) / 10 : undefined,
      });
      textCount++;
    }
  } catch {
    // Non-fatal
  }

  // 3. Render raster fallback for scanned/image PDFs (or if vector count is sparse)
  let hasRasterFallback = false;
  let pdfBackgroundDataUrl: string | undefined;
  if (vectorCount < 15) {
    try {
      const renderVp = page.getViewport({scale: Math.min(2, 1800 / Math.max(1, page.getViewport({scale: 1}).width))});
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(renderVp.width);
      canvas.height = Math.round(renderVp.height);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        await page.render({canvasContext: ctx, viewport: renderVp, canvas} as never).promise;
        pdfBackgroundDataUrl = canvas.toDataURL('image/png');
        hasRasterFallback = true;
      }
    } catch {
      hasRasterFallback = false;
    }
  }

  const baseName = file.name.replace(/\.pdf$/i, '').trim() || 'Plano PDF';

  const plan: NetPlan = {
    id: `plan-pdf-${Date.now()}`,
    name: baseName,
    vessel: 'PLANO PDF IMPORTADO',
    season: new Date().getFullYear().toString(),
    planCode: 'PDF',
    department: 'DIBUJO TÉCNICO',
    shipmentWeightKg: 0,
    shipmentBodyCountNote: 0,
    shipmentDate: new Date().toLocaleDateString('es-CL').replace(/\//g, '-'),
    updatedAt: new Date().toISOString(),
    bodies: [], // pure CAD drawing — net material counter hidden automatically
    entities,
    bodiesConvertedToEntities: true,
    measureUnit: 'm',
    metersPerPx: DEFAULT_CAD_METERS_PER_PX,
    pdfBackgroundDataUrl,
    pdfBackgroundWidth: pdfW,
    pdfBackgroundHeight: pdfH,
    showPdfBackground: hasRasterFallback,
    sourcePdfName: file.name,
    layers: [
      {id: 'Geometría PDF', name: 'Geometría PDF', color: '#f1f5f9', visible: true, locked: false},
      {id: 'Textos PDF', name: 'Textos PDF', color: '#38bdf8', visible: true, locked: false},
      {id: 'Anotaciones', name: 'Anotaciones', color: '#22c55e', visible: true, locked: false},
      {id: 'Cotas', name: 'Cotas', color: '#eab308', visible: true, locked: false},
      {id: 'Cortes', name: 'Cortes', color: '#ef4444', visible: true, locked: false},
    ],
  };

  return {plan, vectorCount, textCount, hasRasterFallback, pageCount};
}
