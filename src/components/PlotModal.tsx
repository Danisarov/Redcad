import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  AlignCenter,
  FileDown,
  ImagePlus,
  Loader2,
  Printer,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {ERA_PALETTES, LINE_STYLES, type NetPlan} from '../types/net';
import {
  PAPER_SIZES,
  PLOT_FONT_FAMILIES,
  PLOT_SCALE_PRESETS,
  createDefaultPlotSettings,
  getPaperDimensionsMm,
  isSafeImageDataUrl,
  saveCustomLogo,
  type PaperSizeId,
  type PlotColorMode,
  type PlotFontFamily,
  type PlotSettings,
} from '../types/plot';
import {computePlanLayout} from '../utils/layout';
import {calculateBillOfMaterials} from '../utils/materials';

interface PlotModalProps {
  plan: NetPlan;
  initialSettings?: PlotSettings;
  onClose: () => void;
  onPrint: (settings: PlotSettings) => Promise<void>;
  onExportPdf: (settings: PlotSettings) => Promise<void>;
  onSettingsChange?: (settings: PlotSettings) => void;
}

const inputCls =
  'w-full px-2 py-1 text-xs bg-black border border-[#242f40] rounded text-neutral-100 focus:border-sky-400 outline-none';
const labelCls = 'block text-[10.5px] text-neutral-400 mb-1';

export const PlotModal: React.FC<PlotModalProps> = ({
  plan,
  initialSettings,
  onClose,
  onPrint,
  onExportPdf,
  onSettingsChange,
}) => {
  const [settings, setSettings] = useState<PlotSettings>(
    () => initialSettings ?? createDefaultPlotSettings(plan)
  );
  const [busy, setBusy] = useState<'print' | 'pdf' | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    onSettingsChange?.(settings);
  }, [settings, onSettingsChange]);

  const update = <K extends keyof PlotSettings>(key: K, value: PlotSettings[K]) => {
    setSettings((prev) => ({...prev, [key]: value}));
  };

  const handleLogoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLogoError(null);
    if (!file.type.startsWith('image/')) {
      setLogoError('Selecciona una imagen válida (PNG, JPG, SVG o WEBP).');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setLogoError('El logo debe pesar menos de 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!isSafeImageDataUrl(result)) {
        setLogoError('Formato de imagen no compatible. Usa PNG, JPG, SVG o WEBP.');
        return;
      }
      saveCustomLogo(result);
      setSettings((prev) => ({
        ...prev,
        customLogoDataUrl: result,
        showLogo: true,
      }));
    };
    reader.onerror = () => setLogoError('No se pudo leer la imagen seleccionada.');
    reader.readAsDataURL(file);
  };

  const handleRemoveLogo = () => {
    saveCustomLogo(null);
    setLogoError(null);
    setSettings((prev) => ({
      ...prev,
      customLogoDataUrl: null,
      showLogo: false,
    }));
  };

  const validLogoUrl =
    settings.showLogo && isSafeImageDataUrl(settings.customLogoDataUrl)
      ? settings.customLogoDataUrl
      : null;

  const {pageW, pageH} = useMemo(
    () => getPaperDimensionsMm(settings.paperSize, settings.orientation),
    [settings.paperSize, settings.orientation]
  );

  const bom = useMemo(() => calculateBillOfMaterials(plan), [plan]);
  const layout = useMemo(() => computePlanLayout(plan), [plan]);
  const fontMeta =
    PLOT_FONT_FAMILIES.find((f) => f.id === settings.headerFontFamily) ??
    PLOT_FONT_FAMILIES[0];

  // Calculate drawing bounding box in world coordinates for exact plot preview
  const worldBounds = useMemo(() => {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    if (layout.bodies.length > 0) {
      minX = 14;
      minY = 52;
      maxX = Math.max(layout.canvasWidth - 51, 614);
      maxY = layout.canvasHeight - 13;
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
      return {minX: 0, minY: 0, width: 600, height: 350};
    }
    const pad = layout.bodies.length > 0 ? 12 : 36;
    return {
      minX: minX - pad,
      minY: minY - pad,
      width: Math.max(120, maxX - minX + pad * 2),
      height: Math.max(80, maxY - minY + pad * 2),
    };
  }, [layout, plan.entities]);

  // Compute sheet preview pixel size inside container
  const previewScalePxPerMm = useMemo(() => {
    const maxW = 540;
    const maxH = 420;
    return Math.min(maxW / pageW, maxH / pageH);
  }, [pageW, pageH]);

  const sheetPxW = Math.round(pageW * previewScalePxPerMm);
  const sheetPxH = Math.round(pageH * previewScalePxPerMm);
  const marginPx = settings.marginMm * previewScalePxPerMm;
  const headerH = settings.showHeader ? Math.max(24, (settings.headerTitleSize + settings.headerSubtitleSize) * 0.52 + 12) : 0;
  const headerPx = headerH * previewScalePxPerMm;
  const footerPx = 6 * previewScalePxPerMm;

  const drawAreaW = Math.max(20, sheetPxW - marginPx * 2 - 4);
  const drawAreaH = Math.max(20, sheetPxH - marginPx * 2 - headerPx - footerPx - 4);

  const fitScale = Math.min(drawAreaW / worldBounds.width, drawAreaH / worldBounds.height);
  const drawScale =
    settings.scaleMode === 'fit'
      ? fitScale
      : fitScale * (Math.max(10, Math.min(400, settings.customScalePercent)) / 100);

  const renderedW = worldBounds.width * drawScale;
  const renderedH = worldBounds.height * drawScale;
  const drawOffsetX = settings.centerPlot ? (drawAreaW - renderedW) / 2 : 4;
  const drawOffsetY = settings.centerPlot ? (drawAreaH - renderedH) / 2 : 4;

  const colorFilter =
    settings.colorMode === 'grayscale'
      ? 'grayscale(100%)'
      : settings.colorMode === 'monochrome'
        ? 'grayscale(100%) contrast(220%)'
        : 'none';

  const handleAction = async (kind: 'print' | 'pdf') => {
    if (busy) return;
    setBusy(kind);
    try {
      if (kind === 'print') await onPrint(settings);
      else await onExportPdf(settings);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5 print:hidden">
      <div className="w-full max-w-5xl max-h-[92vh] flex flex-col rounded-lg bg-[#090d14] border border-[#243044] shadow-2xl overflow-hidden text-neutral-100">
        {/* Header */}
        <div className="h-11 shrink-0 px-4 border-b border-[#1d2736] bg-[#0c111a] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Printer className="w-4 h-4 text-sky-400" />
            <h2 className="text-sm font-semibold">Trazar / Plotear plano</h2>
            <span className="text-[11px] font-mono text-neutral-400 hidden sm:inline">
              · {pageW.toFixed(0)} × {pageH.toFixed(0)} mm ({settings.orientation === 'landscape' ? 'Horizontal' : 'Vertical'})
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSettings(createDefaultPlotSettings(plan))}
              title="Restablecer valores"
              className="flex items-center gap-1 px-2 py-1 rounded text-[11px] text-neutral-400 hover:text-neutral-100 hover:bg-[#172131] cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Restablecer
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded text-neutral-400 hover:text-white hover:bg-[#1a2230] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body: Left Controls + Right Live Sheet Preview */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          {/* Controls */}
          <div className="w-full lg:w-[360px] shrink-0 overflow-y-auto p-4 space-y-4 border-b lg:border-b-0 lg:border-r border-[#1d2736] bg-[#070a10]">
            {/* Paper & Orientation */}
            <section className="space-y-2.5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-sky-300">
                Papel y orientación
              </div>
              <div>
                <label className={labelCls}>Tamaño de papel</label>
                <select
                  value={settings.paperSize}
                  onChange={(e) => update('paperSize', e.target.value as PaperSizeId)}
                  className={inputCls}
                >
                  {PAPER_SIZES.map((p) => (
                    <option key={p.id} value={p.id}>{p.label}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => update('orientation', 'landscape')}
                  className={`py-1.5 px-2 rounded text-xs font-medium border flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    settings.orientation === 'landscape'
                      ? 'bg-sky-500/20 border-sky-400/60 text-sky-200'
                      : 'bg-black border-[#242f40] text-neutral-400 hover:text-neutral-200'
                  }`}
                >
                  <span className="w-4 h-2.5 border border-current rounded-[1px]" />
                  Horizontal
                </button>
                <button
                  type="button"
                  onClick={() => update('orientation', 'portrait')}
                  className={`py-1.5 px-2 rounded text-xs font-medium border flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    settings.orientation === 'portrait'
                      ? 'bg-sky-500/20 border-sky-400/60 text-sky-200'
                      : 'bg-black border-[#242f40] text-neutral-400 hover:text-neutral-200'
                  }`}
                >
                  <span className="w-2.5 h-4 border border-current rounded-[1px]" />
                  Vertical
                </button>
              </div>
            </section>

            {/* Scale & Position */}
            <section className="space-y-2.5 pt-3 border-t border-[#1b2433]">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-sky-300">
                Escala y posición de trazado
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    update('scaleMode', 'fit');
                    update('scaleLabel', 'Ajustada');
                  }}
                  className={`py-1.5 px-2 rounded text-xs border cursor-pointer ${
                    settings.scaleMode === 'fit'
                      ? 'bg-sky-500/20 border-sky-400/60 text-sky-200 font-medium'
                      : 'bg-black border-[#242f40] text-neutral-400 hover:text-neutral-200'
                  }`}
                >
                  Ajustar al papel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    update('scaleMode', 'custom');
                    if (settings.scaleLabel === 'Ajustada') {
                      update('scaleLabel', '1:1');
                    }
                  }}
                  className={`py-1.5 px-2 rounded text-xs border cursor-pointer ${
                    settings.scaleMode === 'custom'
                      ? 'bg-sky-500/20 border-sky-400/60 text-sky-200 font-medium'
                      : 'bg-black border-[#242f40] text-neutral-400 hover:text-neutral-200'
                  }`}
                >
                  Escala personalizada
                </button>
              </div>

              {settings.scaleMode === 'custom' && (
                <div className="space-y-2 p-2.5 rounded bg-[#0c121c] border border-[#1d283a]">
                  <div className="flex flex-wrap gap-1">
                    {PLOT_SCALE_PRESETS.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          update('customScalePercent', preset.percent);
                          update('scaleLabel', preset.text);
                        }}
                        className={`px-2 py-0.5 rounded text-[11px] font-mono border cursor-pointer ${
                          settings.customScalePercent === preset.percent
                            ? 'bg-sky-500/25 border-sky-400/60 text-sky-200'
                            : 'bg-black border-[#242f40] text-neutral-400 hover:text-neutral-200'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className={labelCls}>Escala (%)</label>
                      <input
                        type="number"
                        min={10}
                        max={400}
                        step={5}
                        value={settings.customScalePercent}
                        onChange={(e) =>
                          update(
                            'customScalePercent',
                            Math.max(10, Math.min(400, Number(e.target.value) || 100))
                          )
                        }
                        className={`${inputCls} font-mono`}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Etiqueta cajetín</label>
                      <input
                        type="text"
                        value={settings.scaleLabel}
                        onChange={(e) => update('scaleLabel', e.target.value)}
                        placeholder="Ej: 1:100"
                        className={`${inputCls} font-mono`}
                      />
                    </div>
                  </div>
                  <input
                    type="range"
                    min={15}
                    max={250}
                    step={5}
                    value={Math.min(250, Math.max(15, settings.customScalePercent))}
                    onChange={(e) => update('customScalePercent', Number(e.target.value))}
                    className="w-full accent-sky-400 cursor-pointer"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 items-center">
                <label className="flex items-center gap-2 text-xs text-neutral-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.centerPlot}
                    onChange={(e) => update('centerPlot', e.target.checked)}
                    className="accent-sky-400 cursor-pointer"
                  />
                  <AlignCenter className="w-3.5 h-3.5 text-sky-400" />
                  Centrar trazado
                </label>
                <div>
                  <label className={labelCls}>Margen (mm)</label>
                  <input
                    type="number"
                    min={4}
                    max={30}
                    value={settings.marginMm}
                    onChange={(e) =>
                      update('marginMm', Math.max(4, Math.min(30, Number(e.target.value) || 10)))
                    }
                    className={`${inputCls} font-mono`}
                  />
                </div>
              </div>

              <div>
                <label className={labelCls}>Estilo de plumillas / color</label>
                <select
                  value={settings.colorMode}
                  onChange={(e) => update('colorMode', e.target.value as PlotColorMode)}
                  className={inputCls}
                >
                  <option value="color">Color original</option>
                  <option value="grayscale">Escala de grises</option>
                  <option value="monochrome">Monocromático (Blanco y Negro)</option>
                </select>
              </div>
            </section>

            {/* Header & Formatting */}
            <section className="space-y-2.5 pt-3 border-t border-[#1b2433]">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-sky-300">
                Encabezado y hoja de impresión
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-xs text-neutral-200">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.showHeader}
                    onChange={(e) => update('showHeader', e.target.checked)}
                    className="accent-sky-400"
                  />
                  Encabezado
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.showLogo}
                    onChange={(e) => update('showLogo', e.target.checked)}
                    className="accent-sky-400"
                  />
                  Mostrar logo
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.showBorder}
                    onChange={(e) => update('showBorder', e.target.checked)}
                    className="accent-sky-400"
                  />
                  Marco de plano
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.showMetadataBox}
                    onChange={(e) => update('showMetadataBox', e.target.checked)}
                    className="accent-sky-400"
                  />
                  Cajetín datos
                </label>
                <label className="col-span-2 flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.includeBomPage}
                    onChange={(e) => update('includeBomPage', e.target.checked)}
                    className="accent-sky-400"
                  />
                  Incluir Hoja 2 (Cuadro de materiales en PDF)
                </label>
              </div>

              {/* Custom Logo Upload */}
              <div className="p-2.5 rounded bg-[#0c121c] border border-[#1d283a] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-medium text-neutral-300">
                    Logo personalizado de impresión
                  </span>
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/svg+xml,image/webp"
                    onChange={handleLogoFile}
                    className="hidden"
                  />
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="flex items-center gap-1 px-2 py-1 rounded text-[10.5px] bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-200 cursor-pointer"
                    >
                      <ImagePlus className="w-3 h-3" />
                      {isSafeImageDataUrl(settings.customLogoDataUrl) ? 'Cambiar' : 'Subir logo'}
                    </button>
                    {isSafeImageDataUrl(settings.customLogoDataUrl) && (
                      <button
                        type="button"
                        onClick={handleRemoveLogo}
                        title="Quitar logo"
                        className="p-1 rounded text-neutral-400 hover:text-red-300 hover:bg-red-500/15 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
                {isSafeImageDataUrl(settings.customLogoDataUrl) ? (
                  <div className="flex items-center gap-2.5">
                    <div className="h-9 w-16 rounded bg-white border border-[#2a3444] flex items-center justify-center p-1 shrink-0">
                      <img
                        src={settings.customLogoDataUrl}
                        alt="Vista previa de logo"
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                    <span className="text-[10.5px] text-neutral-400 leading-tight">
                      Guardado en este equipo para futuras impresiones y PDF.
                    </span>
                  </div>
                ) : (
                  <p className="text-[10.5px] text-neutral-500 leading-tight">
                    Opcional. Sube tu propio logo (PNG, JPG, SVG o WEBP, máx. 2 MB) o imprime sin logo.
                  </p>
                )}
                {logoError && (
                  <p className="text-[10.5px] text-red-400">{logoError}</p>
                )}
              </div>

              {settings.showHeader && (
                <div className="space-y-2 pt-1">
                  <div>
                    <label className={labelCls}>Título del encabezado</label>
                    <input
                      type="text"
                      value={settings.headerTitle}
                      onChange={(e) => update('headerTitle', e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Subtítulo / Embarcación</label>
                    <input
                      type="text"
                      value={settings.headerSubtitle}
                      onChange={(e) => update('headerSubtitle', e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Tipo de fuente</label>
                    <select
                      value={settings.headerFontFamily}
                      onChange={(e) =>
                        update('headerFontFamily', e.target.value as PlotFontFamily)
                      }
                      className={inputCls}
                    >
                      {PLOT_FONT_FAMILIES.map((f) => (
                        <option key={f.id} value={f.id}>{f.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className={labelCls}>Tamaño título (pt)</label>
                      <input
                        type="number"
                        min={7}
                        max={32}
                        value={settings.headerTitleSize}
                        onChange={(e) =>
                          update(
                            'headerTitleSize',
                            Math.max(7, Math.min(32, Number(e.target.value) || 13))
                          )
                        }
                        className={`${inputCls} font-mono`}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Tamaño subtítulo (pt)</label>
                      <input
                        type="number"
                        min={6}
                        max={26}
                        value={settings.headerSubtitleSize}
                        onChange={(e) =>
                          update(
                            'headerSubtitleSize',
                            Math.max(6, Math.min(26, Number(e.target.value) || 10.5))
                          )
                        }
                        className={`${inputCls} font-mono`}
                      />
                    </div>
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* Right Live Preview */}
          <div className="flex-1 min-h-[280px] bg-[#0d1117] flex flex-col items-center justify-center p-5 overflow-auto relative">
            <div className="absolute top-2.5 left-3 text-[11px] font-mono text-neutral-400">
              Vista previa de ploteo · Escala:{' '}
              <span className="text-sky-300">
                {settings.scaleMode === 'fit'
                  ? 'Ajustada al papel'
                  : `${settings.customScalePercent}% (${settings.scaleLabel || 'pers.'})`}
              </span>
            </div>

            {/* White physical sheet preview */}
            <div
              className="bg-white shadow-2xl relative overflow-hidden shrink-0"
              style={{
                width: `${sheetPxW}px`,
                height: `${sheetPxH}px`,
                filter: colorFilter,
              }}
            >
              {/* Margin & border frame */}
              <div
                className="absolute flex flex-col overflow-hidden"
                style={{
                  left: `${marginPx}px`,
                  top: `${marginPx}px`,
                  right: `${marginPx}px`,
                  bottom: `${marginPx}px`,
                  border: settings.showBorder ? '1.2px solid #0f172a' : '1px dashed #cbd5e1',
                }}
              >
                {/* Header */}
                {settings.showHeader && (
                  <div
                    className="shrink-0 flex items-center justify-between gap-2 px-2 border-b border-slate-900 overflow-hidden"
                    style={{height: `${headerPx}px`, fontFamily: fontMeta.css}}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {validLogoUrl && (
                        <img
                          src={validLogoUrl}
                          alt="Logo"
                          className="object-contain shrink-0"
                          style={{height: `${Math.max(12, headerPx * 0.62)}px`}}
                        />
                      )}
                      <div className="min-w-0 leading-tight">
                        <div
                          className="font-bold text-[#0b2152] truncate"
                          style={{
                            fontSize: `${Math.max(5.5, settings.headerTitleSize * 0.3527 * previewScalePxPerMm)}px`,
                          }}
                        >
                          {settings.headerTitle || 'PLANO TÉCNICO CAD'}
                        </div>
                        <div
                          className="text-slate-700 truncate"
                          style={{
                            fontSize: `${Math.max(4.5, settings.headerSubtitleSize * 0.3527 * previewScalePxPerMm)}px`,
                          }}
                        >
                          {settings.headerSubtitle}
                        </div>
                      </div>
                    </div>

                    {settings.showMetadataBox && (
                      <div
                        className="shrink-0 border border-slate-700 bg-slate-100 px-1.5 py-0.5 text-slate-900 font-mono leading-tight"
                        style={{fontSize: `${Math.max(4, 2.5 * previewScalePxPerMm)}px`}}
                      >
                        <div>Cuerpos: {bom.totalBodies} · Flot: {bom.totalFloats}</div>
                        <div>Escala: {settings.scaleMode === 'fit' ? 'Ajust.' : settings.scaleLabel}</div>
                      </div>
                    )}
                  </div>
                )}

                {/* Printable Drawing Zone */}
                <div className="flex-1 relative overflow-hidden bg-white">
                  <svg
                    width={drawAreaW}
                    height={drawAreaH}
                    className="block w-full h-full"
                    viewBox={`0 0 ${drawAreaW} ${drawAreaH}`}
                  >
                    <g
                      transform={`translate(${drawOffsetX - worldBounds.minX * drawScale}, ${drawOffsetY - worldBounds.minY * drawScale}) scale(${drawScale})`}
                    >
                      {/* Net bodies miniature */}
                      {layout.bodies.map((cb) => {
                        const pal = ERA_PALETTES[cb.body.era];
                        const pts = `${cb.x},${cb.topY} ${cb.x + cb.width},${cb.topY} ${cb.x + cb.width},${cb.bottomEndY} ${cb.x},${cb.bottomStartY}`;
                        return (
                          <g key={cb.body.id}>
                            <polygon
                              points={pts}
                              fill={`rgb(${pal.pdfFill.join(',')})`}
                              stroke={`rgb(${pal.pdfStroke.join(',')})`}
                              strokeWidth={1.1}
                            />
                            <text
                              x={cb.x + cb.width / 2}
                              y={cb.topY - 4}
                              textAnchor="middle"
                              fontSize={8}
                              fill="#0f172a"
                              fontWeight={600}
                            >
                              {cb.body.code}
                            </text>
                          </g>
                        );
                      })}

                      {/* CAD entities miniature */}
                      {plan.entities.map((ent) => {
                        const color =
                          ent.color.toLowerCase() === '#f1f5f9' ||
                          ent.color.toLowerCase() === '#ffffff'
                            ? '#0f172a'
                            : ent.color;
                        const ls = LINE_STYLES.find((s) => s.id === (ent.lineStyle ?? 'solid'));
                        const dash = ls?.dash || undefined;
                        if (ent.type === 'line' && ent.points.length >= 2) {
                          return (
                            <line
                              key={ent.id}
                              x1={ent.points[0].x}
                              y1={ent.points[0].y}
                              x2={ent.points[1].x}
                              y2={ent.points[1].y}
                              stroke={color}
                              strokeWidth={Math.max(1, ent.strokeWidth)}
                              strokeDasharray={dash}
                            />
                          );
                        }
                        if (ent.type === 'polyline' && ent.points.length >= 2) {
                          return (
                            <polyline
                              key={ent.id}
                              points={ent.points.map((p) => `${p.x},${p.y}`).join(' ')}
                              fill="none"
                              stroke={color}
                              strokeWidth={Math.max(1, ent.strokeWidth)}
                              strokeDasharray={dash}
                            />
                          );
                        }
                        if ((ent.type === 'rect' || ent.type === 'hatch') && ent.points.length >= 2) {
                          return (
                            <rect
                              key={ent.id}
                              x={Math.min(ent.points[0].x, ent.points[1].x)}
                              y={Math.min(ent.points[0].y, ent.points[1].y)}
                              width={Math.abs(ent.points[1].x - ent.points[0].x)}
                              height={Math.abs(ent.points[1].y - ent.points[0].y)}
                              fill={ent.type === 'hatch' ? color : 'none'}
                              fillOpacity={ent.type === 'hatch' ? 0.18 : 0}
                              stroke={color}
                              strokeWidth={Math.max(1, ent.strokeWidth)}
                              strokeDasharray={dash}
                            />
                          );
                        }
                        if (ent.type === 'circle' && ent.points.length >= 2) {
                          const r = Math.hypot(
                            ent.points[1].x - ent.points[0].x,
                            ent.points[1].y - ent.points[0].y
                          );
                          return (
                            <circle
                              key={ent.id}
                              cx={ent.points[0].x}
                              cy={ent.points[0].y}
                              r={r}
                              fill="none"
                              stroke={color}
                              strokeWidth={Math.max(1, ent.strokeWidth)}
                              strokeDasharray={dash}
                            />
                          );
                        }
                        if (ent.type === 'ellipse' && ent.points.length >= 2) {
                          return (
                            <ellipse
                              key={ent.id}
                              cx={(ent.points[0].x + ent.points[1].x) / 2}
                              cy={(ent.points[0].y + ent.points[1].y) / 2}
                              rx={Math.abs(ent.points[1].x - ent.points[0].x) / 2}
                              ry={Math.abs(ent.points[1].y - ent.points[0].y) / 2}
                              fill="none"
                              stroke={color}
                              strokeWidth={Math.max(1, ent.strokeWidth)}
                              strokeDasharray={dash}
                            />
                          );
                        }
                        if (ent.type === 'text' && ent.points[0]) {
                          return (
                            <text
                              key={ent.id}
                              x={ent.points[0].x}
                              y={ent.points[0].y}
                              fill={color}
                              fontSize={ent.fontSize ?? 14}
                              fontWeight={ent.fontWeight ?? 'bold'}
                            >
                              {ent.text}
                            </text>
                          );
                        }
                        return null;
                      })}
                    </g>
                  </svg>
                </div>

                {/* Footer */}
                <div
                  className="shrink-0 flex items-center justify-between px-2 border-t border-slate-300 text-slate-600 font-mono"
                  style={{
                    height: `${footerPx}px`,
                    fontSize: `${Math.max(3.5, 2.2 * previewScalePxPerMm)}px`,
                  }}
                >
                  <span>RedCAD · {new Date().toLocaleDateString('es-CL')}</span>
                  <span>
                    {PAPER_SIZES.find((p) => p.id === settings.paperSize)?.shortLabel} ·{' '}
                    {settings.orientation === 'landscape' ? 'Horiz.' : 'Vert.'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom action bar */}
        <div className="shrink-0 px-4 py-3 border-t border-[#1d2736] bg-[#0c111a] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 text-xs text-neutral-300 hover:text-white cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => handleAction('pdf')}
            className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#172336] hover:bg-[#1f304a] text-sky-200 border border-sky-400/40 rounded disabled:opacity-60 cursor-pointer"
          >
            {busy === 'pdf' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FileDown className="w-3.5 h-3.5" />
            )}
            Guardar PDF
          </button>
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => handleAction('print')}
            className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold bg-sky-400 hover:bg-sky-300 text-neutral-950 rounded disabled:opacity-60 cursor-pointer"
          >
            {busy === 'print' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Printer className="w-3.5 h-3.5" />
            )}
            Imprimir ahora
          </button>
        </div>
      </div>
    </div>
  );
};
