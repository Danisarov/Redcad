import type {NetPlan} from '../types/net';
import type {DwgWorkerRequest, DwgWorkerResponse} from '../workers/dwgWorker';

export interface DwgImportProgress {
  percent: number;
  message: string;
}

export interface DwgImportResult {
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

/**
 * Parses a real AutoCAD .DWG or .DXF file inside a dedicated Web Worker
 * with real streaming byte progress (0-100%) so the browser never freezes.
 */
export async function importDwgOrDxfToPlan(
  file: File,
  onProgress?: (progress: DwgImportProgress) => void
): Promise<DwgImportResult> {
  onProgress?.({percent: 2, message: `Leyendo "${file.name}"…`});
  const buffer = await file.arrayBuffer();
  onProgress?.({percent: 8, message: 'Preparando motor CAD…'});

  const wasmUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/libredwg/libredwg-web.wasm`
      : '/libredwg/libredwg-web.wasm';

  return await new Promise<DwgImportResult>((resolve, reject) => {
    let settled = false;
    const worker = new Worker(new URL('../workers/dwgWorker.ts', import.meta.url), {
      type: 'module',
    });

    const cleanup = () => {
      worker.terminate();
    };

    worker.onmessage = (ev: MessageEvent<DwgWorkerResponse>) => {
      const msg = ev.data;
      if (msg.type === 'progress') {
        onProgress?.({percent: msg.percent, message: msg.message});
      } else if (msg.type === 'done') {
        settled = true;
        onProgress?.({percent: 100, message: 'Plano cargado.'});
        cleanup();
        resolve({
          plan: msg.plan,
          entityCount: msg.entityCount,
          layerCount: msg.layerCount,
          layoutCount: msg.layoutCount,
          blockExpandedCount: msg.blockExpandedCount,
          externalImageCount: msg.externalImageCount,
          dimensionBlockCount: msg.dimensionBlockCount,
          viewportCount: msg.viewportCount,
          format: msg.format,
          version: msg.version,
          unitLabel: msg.unitLabel,
          truncated: msg.truncated,
        });
      } else if (msg.type === 'error') {
        settled = true;
        cleanup();
        reject(new Error(msg.message));
      }
    };

    worker.onerror = (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(
        new Error(
          err.message ||
            'Error en el lector CAD en segundo plano. Intenta recargar la página o abrir el archivo como DXF.'
        )
      );
    };

    const req: DwgWorkerRequest = {
      buffer,
      fileName: file.name,
      wasmUrl,
      maxEntities: 600000,
    };

    worker.postMessage(req, [buffer]);
  });
}
