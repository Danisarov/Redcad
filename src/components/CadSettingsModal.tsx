import React, {useState} from 'react';
import {
  Compass,
  Grid3x3,
  Magnet,
  Monitor,
  MousePointerClick,
  RotateCcw,
  Ruler,
  Save,
  Settings2,
  Sliders,
  X,
} from 'lucide-react';
import {
  DEFAULT_CAD_SETTINGS,
  type CadSettings,
  type DefaultRasterFormat,
  type GridStyle,
} from '../types/cadSettings';
import {
  OSNAP_LABELS,
  type DimArrowStyle,
  type DimMode,
  type DimTextPos,
  type MeasureUnit,
  type OsnapMode,
  type OsnapSettings,
} from '../types/net';

type SettingsTab =
  | 'display'
  | 'drafting'
  | 'osnap'
  | 'selection'
  | 'units'
  | 'files'
  | 'system';

interface CadSettingsModalProps {
  settings: CadSettings;
  onChangeSettings: (next: CadSettings) => void;
  showGrid: boolean;
  onToggleGrid: () => void;
  orthoMode: boolean;
  onToggleOrtho: () => void;
  snapEnabled: boolean;
  onToggleSnap: () => void;
  osnapSettings: OsnapSettings;
  onToggleOsnapMode: (mode: OsnapMode) => void;
  measureUnit: MeasureUnit;
  onChangeMeasureUnit: (u: MeasureUnit) => void;
  metersPerPx: number;
  onChangeMetersPerPx: (val: number) => void;
  onClose: () => void;
}

const TABS: Array<{id: SettingsTab; label: string; icon: React.ComponentType<{className?: string}>}> = [
  {id: 'display', label: 'Visualización', icon: Monitor},
  {id: 'drafting', label: 'Dibujo y Rejilla', icon: Grid3x3},
  {id: 'osnap', label: 'Ref. Objetos (OSNAP)', icon: Magnet},
  {id: 'selection', label: 'Selección', icon: MousePointerClick},
  {id: 'units', label: 'Unidades y Cotas', icon: Ruler},
  {id: 'files', label: 'Guardado y Archivos', icon: Save},
  {id: 'system', label: 'Sistema y Dinámico', icon: Sliders},
];

const BG_PRESETS = [
  {label: 'Negro puro AutoCAD', value: '#000000'},
  {label: 'Azul oscuro CAD', value: '#08101c'},
  {label: 'Gris carbón', value: '#11161d'},
  {label: 'Pizarra', value: '#1b222d'},
  {label: 'Papel blanco', value: '#f8fafc'},
];

const SCALE_PRESETS = [
  {label: '1 : 50 (Detalle)', value: 0.01},
  {label: '1 : 100 (Estándar)', value: 0.02},
  {label: '1 : 200 (Planta)', value: 0.04},
  {label: '1 : 500 (Terreno)', value: 0.1},
  {label: 'Red marina (Bz)', value: 1.8288 / 18},
];

const rowCls = 'flex items-center justify-between gap-4 py-2 border-b border-[#18202c] last:border-b-0';
const labelCls = 'text-xs text-neutral-200 font-medium';
const hintCls = 'text-[10.5px] text-neutral-500 mt-0.5';
const inputCls =
  'px-2 py-1 text-xs bg-black border border-[#2a3444] rounded text-neutral-100 outline-none focus:border-sky-400 font-mono tabular-nums';

export const CadSettingsModal: React.FC<CadSettingsModalProps> = ({
  settings,
  onChangeSettings,
  showGrid,
  onToggleGrid,
  orthoMode,
  onToggleOrtho,
  snapEnabled,
  onToggleSnap,
  osnapSettings,
  onToggleOsnapMode,
  measureUnit,
  onChangeMeasureUnit,
  metersPerPx,
  onChangeMetersPerPx,
  onClose,
}) => {
  const [tab, setTab] = useState<SettingsTab>('display');

  const patch = (partial: Partial<CadSettings>) => {
    onChangeSettings({...settings, ...partial});
  };

  const Toggle: React.FC<{checked: boolean; onChange: () => void}> = ({checked, onChange}) => (
    <button
      type="button"
      onClick={onChange}
      className={`relative w-9 h-5 rounded-full transition-colors cursor-pointer shrink-0 border ${
        checked ? 'bg-sky-500/80 border-sky-400' : 'bg-[#12171f] border-[#2a3444]'
      }`}
    >
      <span
        className={`absolute top-0.5 w-3.5 h-3.5 rounded-full bg-white transition-transform ${
          checked ? 'left-[18px]' : 'left-0.5'
        }`}
      />
    </button>
  );

  const handleReset = () => {
    onChangeSettings({...DEFAULT_CAD_SETTINGS});
    onChangeMeasureUnit(DEFAULT_CAD_SETTINGS.defaultMeasureUnit);
    onChangeMetersPerPx(DEFAULT_CAD_SETTINGS.defaultMetersPerPx);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 print:hidden"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl h-[min(86vh,640px)] bg-[#0b0f16] border border-[#2a3444] rounded-lg shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="h-12 px-4 border-b border-[#1d2532] flex items-center justify-between shrink-0 bg-[#070a10]">
          <div className="flex items-center gap-2.5">
            <Settings2 className="w-4 h-4 text-sky-400" />
            <div>
              <h2 className="text-sm font-semibold text-neutral-100 leading-none">
                Opciones y Configuraciones CAD (OP)
              </h2>
              <p className="text-[10.5px] text-neutral-500 mt-0.5">
                Ajustes de visualización, rejilla, OSNAP, selección, unidades, guardado y sistema
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleReset}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] text-neutral-300 hover:text-white bg-[#131923] hover:bg-[#1b2432] border border-[#263042] cursor-pointer"
              title="Restaurar todas las opciones por defecto de AutoCAD"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restaurar AutoCAD
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 rounded flex items-center justify-center text-neutral-400 hover:text-white hover:bg-[#161c26] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Sidebar tabs */}
          <nav className="w-52 shrink-0 border-r border-[#1d2532] bg-[#070a10] p-2 space-y-1 overflow-y-auto">
            {TABS.map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded text-xs transition-colors cursor-pointer text-left ${
                    active
                      ? 'bg-sky-500/15 text-sky-300 border border-sky-400/40 font-medium'
                      : 'text-neutral-400 hover:text-neutral-100 hover:bg-[#131923] border border-transparent'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{t.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Content */}
          <div className="flex-1 overflow-y-auto p-5 space-y-1">
            {tab === 'display' && (
              <div>
                <h3 className="text-xs font-semibold text-sky-300 uppercase tracking-wider mb-3">
                  Visualización y Apariencia del Lienzo
                </h3>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Color de fondo del área de dibujo</div>
                    <div className={hintCls}>Por defecto negro puro (#000000) como AutoCAD clásico</div>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap justify-end">
                    {BG_PRESETS.map((p) => (
                      <button
                        key={p.value}
                        type="button"
                        title={p.label}
                        onClick={() => patch({canvasBg: p.value})}
                        className={`w-6 h-6 rounded border cursor-pointer ${
                          settings.canvasBg.toLowerCase() === p.value
                            ? 'border-sky-400 ring-1 ring-sky-400'
                            : 'border-[#334155]'
                        }`}
                        style={{backgroundColor: p.value}}
                      />
                    ))}
                    <input
                      type="color"
                      value={settings.canvasBg}
                      onChange={(e) => patch({canvasBg: e.target.value})}
                      className="w-6 h-6 rounded bg-black border border-[#334155] cursor-pointer"
                    />
                  </div>
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Tamaño de la retícula en cruz (Crosshair)</div>
                    <div className={hintCls}>100% extiende las líneas de punta a punta de la pantalla</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min={6}
                      max={100}
                      value={settings.crosshairSize}
                      onChange={(e) => patch({crosshairSize: Number(e.target.value)})}
                      className="w-32 accent-sky-400 cursor-pointer"
                    />
                    <span className="text-xs font-mono text-sky-300 w-10 text-right">
                      {settings.crosshairSize}%
                    </span>
                  </div>
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Color del cursor en cruz</div>
                    <div className={hintCls}>Color de las líneas de mira sobre el lienzo</div>
                  </div>
                  <input
                    type="color"
                    value={settings.crosshairColor}
                    onChange={(e) => patch({crosshairColor: e.target.value})}
                    className="w-8 h-6 rounded bg-black border border-[#334155] cursor-pointer"
                  />
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Tamaño del cuadro de selección (Pickbox)</div>
                    <div className={hintCls}>Cuadrado central del cursor en modo selección</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min={4}
                      max={20}
                      value={settings.pickboxSize}
                      onChange={(e) => patch({pickboxSize: Number(e.target.value)})}
                      className="w-32 accent-sky-400 cursor-pointer"
                    />
                    <span className="text-xs font-mono text-sky-300 w-10 text-right">
                      {settings.pickboxSize} px
                    </span>
                  </div>
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Mostrar espesores de línea reales (LWT)</div>
                    <div className={hintCls}>Equivalente al botón LWT de la barra inferior</div>
                  </div>
                  <Toggle
                    checked={settings.showLineWeights}
                    onChange={() => patch({showLineWeights: !settings.showLineWeights})}
                  />
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Escala visual de grosores (LWT)</div>
                    <div className={hintCls}>Amplifica o reduce el grosor visible de los trazos</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min={0.5}
                      max={2.5}
                      step={0.1}
                      value={settings.lineWeightScale}
                      onChange={(e) => patch({lineWeightScale: Number(e.target.value)})}
                      className="w-32 accent-sky-400 cursor-pointer"
                    />
                    <span className="text-xs font-mono text-sky-300 w-10 text-right">
                      {settings.lineWeightScale.toFixed(1)}×
                    </span>
                  </div>
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Mostrar icono de origen UCS (0,0)</div>
                    <div className={hintCls}>Ejes X (rojo) e Y (verde) en el origen del plano</div>
                  </div>
                  <Toggle
                    checked={settings.showOriginUcs}
                    onChange={() => patch({showOriginUcs: !settings.showOriginUcs})}
                  />
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Suavizado de trazos (Antialiasing)</div>
                    <div className={hintCls}>Desactiva para líneas ultra nítidas tipo píxel</div>
                  </div>
                  <Toggle
                    checked={settings.smoothRendering}
                    onChange={() => patch({smoothRendering: !settings.smoothRendering})}
                  />
                </div>
              </div>
            )}

            {tab === 'drafting' && (
              <div>
                <h3 className="text-xs font-semibold text-sky-300 uppercase tracking-wider mb-3">
                  Dibujo, Rejilla, Orto y Rastreo Polar
                </h3>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Mostrar rejilla (F7)</div>
                    <div className={hintCls}>Malla de referencia visible en el fondo</div>
                  </div>
                  <Toggle checked={showGrid} onChange={onToggleGrid} />
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Estilo de rejilla</div>
                    <div className={hintCls}>Líneas continuas modernas o puntos clásicos de AutoCAD</div>
                  </div>
                  <select
                    value={settings.gridStyle}
                    onChange={(e) => patch({gridStyle: e.target.value as GridStyle})}
                    className={inputCls}
                  >
                    <option value="lines">Líneas</option>
                    <option value="dots">Puntos</option>
                  </select>
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Espaciado de rejilla menor (px)</div>
                    <div className={hintCls}>Distancia entre líneas o puntos secundarios</div>
                  </div>
                  <input
                    type="number"
                    min={10}
                    max={150}
                    step={5}
                    value={settings.gridSpacing}
                    onChange={(e) =>
                      patch({gridSpacing: Math.max(10, Math.min(150, Number(e.target.value) || 25))})
                    }
                    className={`${inputCls} w-24 text-right`}
                  />
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Línea principal cada</div>
                    <div className={hintCls}>Cantidad de cuadros menores por línea gruesa</div>
                  </div>
                  <input
                    type="number"
                    min={2}
                    max={10}
                    value={settings.gridMajorEvery}
                    onChange={(e) =>
                      patch({gridMajorEvery: Math.max(2, Math.min(10, Number(e.target.value) || 5))})
                    }
                    className={`${inputCls} w-24 text-right`}
                  />
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Color de rejilla (menor / mayor)</div>
                    <div className={hintCls}>Personaliza el contraste de la cuadrícula</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={settings.gridColorMinor}
                      onChange={(e) => patch({gridColorMinor: e.target.value})}
                      className="w-7 h-6 rounded bg-black border border-[#334155] cursor-pointer"
                      title="Color líneas menores"
                    />
                    <input
                      type="color"
                      value={settings.gridColorMajor}
                      onChange={(e) => patch({gridColorMajor: e.target.value})}
                      className="w-7 h-6 rounded bg-black border border-[#334155] cursor-pointer"
                      title="Color líneas principales"
                    />
                  </div>
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Modo Orto (F8)</div>
                    <div className={hintCls}>Restringe trazos exactamente a 0°, 90°, 180° y 270°</div>
                  </div>
                  <Toggle checked={orthoMode} onChange={onToggleOrtho} />
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Rastreo Polar (F10)</div>
                    <div className={hintCls}>Imanta líneas a incrementos angulares exactos</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={settings.polarAngleDeg}
                      onChange={(e) =>
                        patch({polarAngleDeg: Number(e.target.value) as 15 | 30 | 45 | 90})
                      }
                      className={inputCls}
                    >
                      <option value={15}>15°</option>
                      <option value={30}>30°</option>
                      <option value={45}>45°</option>
                      <option value={90}>90°</option>
                    </select>
                    <Toggle
                      checked={settings.polarEnabled}
                      onChange={() => patch({polarEnabled: !settings.polarEnabled})}
                    />
                  </div>
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Forzar cursor a pasos de rejilla (Snap)</div>
                    <div className={hintCls}>Mueve el cursor en saltos exactos en píxeles</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={2}
                      max={100}
                      value={settings.snapStepPx}
                      onChange={(e) =>
                        patch({snapStepPx: Math.max(2, Math.min(100, Number(e.target.value) || 10))})
                      }
                      className={`${inputCls} w-20 text-right`}
                    />
                    <Toggle
                      checked={settings.snapToGridStep}
                      onChange={() => patch({snapToGridStep: !settings.snapToGridStep})}
                    />
                  </div>
                </div>
              </div>
            )}

            {tab === 'osnap' && (
              <div>
                <h3 className="text-xs font-semibold text-sky-300 uppercase tracking-wider mb-3">
                  Referencia a Objetos (OSNAP / F9)
                </h3>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Activar referencia a objetos (F9)</div>
                    <div className={hintCls}>Adhiere trazos a puntos finales, medios, centros e intersecciones</div>
                  </div>
                  <Toggle checked={snapEnabled} onChange={onToggleSnap} />
                </div>

                <div className="my-2 grid grid-cols-2 gap-2">
                  {OSNAP_LABELS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onToggleOsnapMode(item.id)}
                      className={`flex items-center justify-between px-3 py-2 rounded border text-xs cursor-pointer ${
                        osnapSettings[item.id]
                          ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-200'
                          : 'bg-[#090d14] border-[#1f2937] text-neutral-400'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-sm"
                          style={{backgroundColor: osnapSettings[item.id] ? item.color : '#475569'}}
                        />
                        {item.label}
                      </span>
                      <span className="font-mono text-[10px]">
                        {osnapSettings[item.id] ? 'ON' : 'OFF'}
                      </span>
                    </button>
                  ))}
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Radio de imán (Aperture OSNAP)</div>
                    <div className={hintCls}>Distancia máxima en pantalla para capturar un punto</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min={6}
                      max={32}
                      value={settings.osnapAperturePx}
                      onChange={(e) => patch({osnapAperturePx: Number(e.target.value)})}
                      className="w-32 accent-emerald-400 cursor-pointer"
                    />
                    <span className="text-xs font-mono text-emerald-300 w-10 text-right">
                      {settings.osnapAperturePx} px
                    </span>
                  </div>
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Tamaño y color del marcador AutoSnap</div>
                    <div className={hintCls}>Cuadrado/triángulo/cruz que se dibuja al enganchar</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min={5}
                      max={16}
                      value={settings.autoSnapMarkerSize}
                      onChange={(e) => patch({autoSnapMarkerSize: Number(e.target.value)})}
                      className="w-24 accent-emerald-400 cursor-pointer"
                    />
                    <input
                      type="color"
                      value={settings.autoSnapMarkerColor}
                      onChange={(e) => patch({autoSnapMarkerColor: e.target.value})}
                      className="w-7 h-6 rounded bg-black border border-[#334155] cursor-pointer"
                    />
                  </div>
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Mostrar etiqueta tooltip AutoSnap</div>
                    <div className={hintCls}>Ej: “Punto final”, “Punto medio”, “Intersección”</div>
                  </div>
                  <Toggle
                    checked={settings.showAutoSnapTooltip}
                    onChange={() => patch({showAutoSnapTooltip: !settings.showAutoSnapTooltip})}
                  />
                </div>
              </div>
            )}

            {tab === 'selection' && (
              <div>
                <h3 className="text-xs font-semibold text-sky-300 uppercase tracking-wider mb-3">
                  Selección y Pinzamientos (Grips)
                </h3>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Selección por recuadro (Ventana / Cruce)</div>
                    <div className={hintCls}>Izq→Der selecciona lo contenido; Der→Izq selecciona lo tocado</div>
                  </div>
                  <Toggle
                    checked={settings.enableBoxSelect}
                    onChange={() => patch({enableBoxSelect: !settings.enableBoxSelect})}
                  />
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Color de recuadro Ventana (Izq → Der)</div>
                    <div className={hintCls}>Por defecto azul claro (#38bdf8)</div>
                  </div>
                  <input
                    type="color"
                    value={settings.windowSelectColor}
                    onChange={(e) => patch({windowSelectColor: e.target.value})}
                    className="w-8 h-6 rounded bg-black border border-[#334155] cursor-pointer"
                  />
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Color de recuadro Cruce (Der → Izq)</div>
                    <div className={hintCls}>Por defecto verde (#22c55e)</div>
                  </div>
                  <input
                    type="color"
                    value={settings.crossingSelectColor}
                    onChange={(e) => patch({crossingSelectColor: e.target.value})}
                    className="w-8 h-6 rounded bg-black border border-[#334155] cursor-pointer"
                  />
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Color de resaltado de objetos seleccionados</div>
                    <div className={hintCls}>Color temporal cuando un elemento está seleccionado</div>
                  </div>
                  <input
                    type="color"
                    value={settings.selectionHighlightColor}
                    onChange={(e) => patch({selectionHighlightColor: e.target.value})}
                    className="w-8 h-6 rounded bg-black border border-[#334155] cursor-pointer"
                  />
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Tamaño de pinzamientos (Grips)</div>
                    <div className={hintCls}>Tamaño de los puntos de control de edición</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min={4}
                      max={12}
                      value={settings.gripSize}
                      onChange={(e) => patch({gripSize: Number(e.target.value)})}
                      className="w-32 accent-sky-400 cursor-pointer"
                    />
                    <span className="text-xs font-mono text-sky-300 w-10 text-right">
                      {settings.gripSize} px
                    </span>
                  </div>
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Selección previa (Noun/Verb)</div>
                    <div className={hintCls}>Permite seleccionar objetos antes de activar Mover/Copiar/Rotar/Desfase</div>
                  </div>
                  <Toggle
                    checked={settings.allowPreselection}
                    onChange={() => patch({allowPreselection: !settings.allowPreselection})}
                  />
                </div>
              </div>
            )}

            {tab === 'units' && (
              <div>
                <h3 className="text-xs font-semibold text-sky-300 uppercase tracking-wider mb-3">
                  Unidades de Dibujo y Escala
                </h3>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Unidad activa del plano actual</div>
                    <div className={hintCls}>Afecta mediciones, cotas, desfase y barra inferior</div>
                  </div>
                  <select
                    value={measureUnit}
                    onChange={(e) => {
                      const u = e.target.value as MeasureUnit;
                      onChangeMeasureUnit(u);
                      patch({defaultMeasureUnit: u});
                    }}
                    className={inputCls}
                  >
                    <option value="m">Metros (m)</option>
                    <option value="cm">Centímetros (cm)</option>
                    <option value="mm">Milímetros (mm)</option>
                    <option value="bz">Brazas (Bz)</option>
                  </select>
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Precisión decimal de medidas</div>
                    <div className={hintCls}>Cantidad de decimales mostrados en distancias y áreas</div>
                  </div>
                  <select
                    value={settings.decimalPrecision}
                    onChange={(e) =>
                      patch({decimalPrecision: Number(e.target.value) as 0 | 1 | 2 | 3 | 4})
                    }
                    className={inputCls}
                  >
                    <option value={0}>0 (ej. 12)</option>
                    <option value={1}>0.0 (ej. 12.3)</option>
                    <option value={2}>0.00 (ej. 12.35)</option>
                    <option value={3}>0.000 (ej. 12.350)</option>
                    <option value={4}>0.0000</option>
                  </select>
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Precisión de ángulos</div>
                    <div className={hintCls}>Decimales en lectura de grados</div>
                  </div>
                  <select
                    value={settings.anglePrecision}
                    onChange={(e) => patch({anglePrecision: Number(e.target.value) as 0 | 1 | 2})}
                    className={inputCls}
                  >
                    <option value={0}>0°</option>
                    <option value={1}>0.0°</option>
                    <option value={2}>0.00°</option>
                  </select>
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Escala real del plano (metros por píxel)</div>
                    <div className={hintCls}>Calibra las medidas reales al importar PDF o planos escalados</div>
                  </div>
                  <input
                    type="number"
                    step={0.001}
                    min={0.0001}
                    value={Number(metersPerPx.toFixed(5))}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v) && v > 0) {
                        onChangeMetersPerPx(v);
                        patch({defaultMetersPerPx: v});
                      }
                    }}
                    className={`${inputCls} w-28 text-right`}
                  />
                </div>

                <div className="pt-2">
                  <div className="text-[11px] text-neutral-400 mb-1.5 flex items-center gap-1.5">
                    <Compass className="w-3.5 h-3.5 text-sky-400" />
                    Escalas rápidas de calibración
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {SCALE_PRESETS.map((sc) => (
                      <button
                        key={sc.label}
                        type="button"
                        onClick={() => {
                          onChangeMetersPerPx(sc.value);
                          patch({defaultMetersPerPx: sc.value});
                        }}
                        className={`px-2.5 py-1.5 text-[11px] rounded border text-left cursor-pointer ${
                          Math.abs(metersPerPx - sc.value) < 0.0005
                            ? 'bg-sky-500/20 border-sky-400/60 text-sky-200'
                            : 'bg-[#090d14] border-[#1e2736] text-neutral-300 hover:border-sky-400/40'
                        }`}
                      >
                        {sc.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* AutoCAD Dimension Style (DIMSTYLE) */}
                <h3 className="text-xs font-semibold text-sky-300 uppercase tracking-wider mt-6 mb-3 pt-4 border-t border-[#1d2532]">
                  Estilo de Cotas (DIMSTYLE)
                </h3>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Tipo de línea de cota</div>
                    <div className={hintCls}>Alineada al trazo, horizontal o vertical</div>
                  </div>
                  <select
                    value={settings.dimMode}
                    onChange={(e) => patch({dimMode: e.target.value as DimMode})}
                    className={inputCls}
                  >
                    <option value="aligned">Alineada</option>
                    <option value="horizontal">Horizontal</option>
                    <option value="vertical">Vertical</option>
                  </select>
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Estilo de flecha / extremo</div>
                    <div className={hintCls}>Terminación en las líneas de cota</div>
                  </div>
                  <select
                    value={settings.dimArrowStyle}
                    onChange={(e) => patch({dimArrowStyle: e.target.value as DimArrowStyle})}
                    className={inputCls}
                  >
                    <option value="arrow">Flecha cerrada AutoCAD</option>
                    <option value="tick">Trazo oblicuo (arquitectónica)</option>
                    <option value="dot">Punto sólido</option>
                    <option value="none">Sin extremo</option>
                  </select>
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Tamaño de flecha</div>
                    <div className={hintCls}>{settings.dimArrowSize} px</div>
                  </div>
                  <input
                    type="range"
                    min={4}
                    max={18}
                    step={1}
                    value={settings.dimArrowSize}
                    onChange={(e) => patch({dimArrowSize: Number(e.target.value)})}
                    className="w-36 accent-sky-400 cursor-pointer"
                  />
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Tamaño del texto de cota</div>
                    <div className={hintCls}>{settings.dimFontSize} px</div>
                  </div>
                  <input
                    type="range"
                    min={7}
                    max={26}
                    step={1}
                    value={settings.dimFontSize}
                    onChange={(e) => patch({dimFontSize: Number(e.target.value)})}
                    className="w-36 accent-sky-400 cursor-pointer"
                  />
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Posición del texto</div>
                    <div className={hintCls}>Ubicación respecto a la línea de cota</div>
                  </div>
                  <select
                    value={settings.dimTextPos}
                    onChange={(e) => patch({dimTextPos: e.target.value as DimTextPos})}
                    className={inputCls}
                  >
                    <option value="above">Arriba de la línea</option>
                    <option value="center">Centrado sobre la línea</option>
                    <option value="below">Debajo de la línea</option>
                  </select>
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Separación predeterminada de cota</div>
                    <div className={hintCls}>Distancia perpendicular inicial ({settings.dimDefaultOffset} px)</div>
                  </div>
                  <input
                    type="number"
                    step={2}
                    min={-140}
                    max={140}
                    value={settings.dimDefaultOffset}
                    onChange={(e) => patch({dimDefaultOffset: Number(e.target.value) || -26})}
                    className={`${inputCls} w-20 text-right`}
                  />
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Sobresalto de línea de extensión</div>
                    <div className={hintCls}>Cuanto sobresale más allá de la flecha ({settings.dimExtOvershoot} px)</div>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={16}
                    step={1}
                    value={settings.dimExtOvershoot}
                    onChange={(e) => patch({dimExtOvershoot: Number(e.target.value)})}
                    className="w-36 accent-sky-400 cursor-pointer"
                  />
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Decimales de cota</div>
                    <div className={hintCls}>Precisión numérica de la etiqueta</div>
                  </div>
                  <select
                    value={settings.dimPrecision}
                    onChange={(e) => patch({dimPrecision: Number(e.target.value) as 0 | 1 | 2 | 3 | 4})}
                    className={inputCls}
                  >
                    <option value={0}>0</option>
                    <option value={1}>0.0</option>
                    <option value={2}>0.00</option>
                    <option value={3}>0.000</option>
                    <option value={4}>0.0000</option>
                  </select>
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Mostrar unidad en cotas</div>
                    <div className={hintCls}>Ej. 4.50 m vs 4.50</div>
                  </div>
                  <Toggle checked={settings.dimShowUnit} onChange={() => patch({dimShowUnit: !settings.dimShowUnit})} />
                </div>
              </div>
            )}

            {tab === 'files' && (
              <div>
                <h3 className="text-xs font-semibold text-sky-300 uppercase tracking-wider mb-3">
                  Abrir, Guardado y Exportación
                </h3>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Guardado automático</div>
                    <div className={hintCls}>Respalda los cambios periódicamente</div>
                  </div>
                  <Toggle
                    checked={settings.autoSaveEnabled}
                    onChange={() => patch({autoSaveEnabled: !settings.autoSaveEnabled})}
                  />
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Intervalo de autoguardado (minutos)</div>
                    <div className={hintCls}>Frecuencia del respaldo automático en la nube / local</div>
                  </div>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={settings.autoSaveMinutes}
                    onChange={(e) =>
                      patch({autoSaveMinutes: Math.max(1, Math.min(30, Number(e.target.value) || 2))})
                    }
                    className={`${inputCls} w-20 text-right`}
                  />
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Límite de historial Deshacer (Undo)</div>
                    <div className={hintCls}>Cantidad de pasos recordados por sesión</div>
                  </div>
                  <input
                    type="number"
                    min={10}
                    max={100}
                    value={settings.undoLimit}
                    onChange={(e) =>
                      patch({undoLimit: Math.max(10, Math.min(100, Number(e.target.value) || 40))})
                    }
                    className={`${inputCls} w-20 text-right`}
                  />
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Formato de imagen por defecto</div>
                    <div className={hintCls}>Para exportación rápida de capturas</div>
                  </div>
                  <select
                    value={settings.defaultRasterFormat}
                    onChange={(e) =>
                      patch({defaultRasterFormat: e.target.value as DefaultRasterFormat})
                    }
                    className={inputCls}
                  >
                    <option value="png-transparent">PNG sin fondo (transparente)</option>
                    <option value="png-dark">PNG fondo oscuro</option>
                    <option value="jpg-white">JPG fondo blanco</option>
                  </select>
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Prefijo para “Guardar como”</div>
                    <div className={hintCls}>Texto inicial al duplicar un plano</div>
                  </div>
                  <input
                    type="text"
                    value={settings.copyNamePrefix}
                    onChange={(e) => patch({copyNamePrefix: e.target.value})}
                    className={`${inputCls} w-36`}
                  />
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Confirmar antes de limpiar todo el lienzo</div>
                    <div className={hintCls}>Evita borrados accidentales del dibujo completo</div>
                  </div>
                  <Toggle
                    checked={settings.confirmBeforeClear}
                    onChange={() => patch({confirmBeforeClear: !settings.confirmBeforeClear})}
                  />
                </div>
              </div>
            )}

            {tab === 'system' && (
              <div>
                <h3 className="text-xs font-semibold text-sky-300 uppercase tracking-wider mb-3">
                  Sistema, Mouse y Entrada Dinámica
                </h3>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Velocidad de zoom (rueda del mouse)</div>
                    <div className={hintCls}>Factor de ampliación por cada paso de rueda</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min={1.05}
                      max={1.35}
                      step={0.01}
                      value={settings.zoomSpeed}
                      onChange={(e) => patch({zoomSpeed: Number(e.target.value)})}
                      className="w-32 accent-sky-400 cursor-pointer"
                    />
                    <span className="text-xs font-mono text-sky-300 w-10 text-right">
                      {settings.zoomSpeed.toFixed(2)}×
                    </span>
                  </div>
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Invertir dirección del zoom de la rueda</div>
                    <div className={hintCls}>Cambia el sentido de acercar / alejar</div>
                  </div>
                  <Toggle
                    checked={settings.reverseZoomWheel}
                    onChange={() => patch({reverseZoomWheel: !settings.reverseZoomWheel})}
                  />
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Entrada dinámica junto al cursor (Dynamic Input)</div>
                    <div className={hintCls}>Muestra largo, ángulo y avisos en vivo al dibujar</div>
                  </div>
                  <Toggle
                    checked={settings.dynamicInputEnabled}
                    onChange={() => patch({dynamicInputEnabled: !settings.dynamicInputEnabled})}
                  />
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Mostrar menú contextual con botón derecho</div>
                    <div className={hintCls}>Menú rápido de Cortar, Copiar, Pegar, Desfase, etc. sin afectar comandos activos</div>
                  </div>
                  <Toggle
                    checked={settings.rightClickMenuInIdle}
                    onChange={() => patch({rightClickMenuInIdle: !settings.rightClickMenuInIdle})}
                  />
                </div>

                <div className={rowCls}>
                  <div>
                    <div className={labelCls}>Mostrar coordenadas en barra de estado</div>
                    <div className={hintCls}>Posición exacta X / Y del cursor en tiempo real</div>
                  </div>
                  <Toggle
                    checked={settings.showCoordsInStatus}
                    onChange={() => patch({showCoordsInStatus: !settings.showCoordsInStatus})}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="h-12 px-4 border-t border-[#1d2532] bg-[#070a10] flex items-center justify-between shrink-0">
          <span className="text-[11px] text-neutral-500">
            Todos los cambios se aplican y guardan automáticamente en este equipo.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded bg-sky-400 hover:bg-sky-300 text-neutral-950 font-semibold text-xs cursor-pointer"
          >
            Aceptar
          </button>
        </div>
      </div>
    </div>
  );
};
