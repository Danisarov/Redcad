import React, {useRef, useState} from 'react';
import {
  BookOpen,
  Box,
  Calculator,
  ChevronDown,
  ChevronUp,
  ClipboardCopy,
  ClipboardPaste,
  Eye,
  EyeOff,
  FileDown,
  FileUp,
  Grid3x3,
  Group,
  Image as ImageIcon,
  Layers,
  LayoutTemplate,
  Lock,
  PanelRight,
  Printer,
  Redo2,
  Save,
  Scissors,
  Settings2,
  Terminal,
  Undo2,
  Ungroup,
  Unlock,
} from 'lucide-react';
import {
  BLOCK_CATALOG,
  LINE_STYLES,
  LINE_WEIGHTS,
  type BlockKind,
  type CadLayer,
  type CadTool,
  type HatchPatternType,
  type IsoPlane,
  type LineStyleType,
} from '../types/net';
import type {RasterExportMode} from '../utils/imageExport';
import {
  AcadArcIcon,
  AcadAreaIcon,
  AcadArrayIcon,
  AcadBreakIcon,
  AcadChamferIcon,
  AcadCircleIcon,
  AcadCopyIcon,
  AcadDimensionIcon,
  AcadDistanceIcon,
  AcadEllipseIcon,
  AcadEraseIcon,
  AcadExplodeIcon,
  AcadExtendIcon,
  AcadFilletIcon,
  AcadHatchIcon,
  AcadInsertBlockIcon,
  AcadLineIcon,
  AcadMTextIcon,
  AcadMatchPropsIcon,
  AcadMirrorIcon,
  AcadMoveIcon,
  AcadOffsetIcon,
  AcadPanIcon,
  AcadPolygonIcon,
  AcadPolylineIcon,
  AcadRectIcon,
  AcadRegionIcon,
  AcadRotateIcon,
  AcadScaleIcon,
  AcadSelectIcon,
  AcadStretchIcon,
  AcadTextSimpleIcon,
  AcadTrimIcon,
  AcadZoomExtentsIcon,
  AcadZoomWindowIcon,
} from './AutoCadIcons';
import {ColorPalettePicker} from './ColorPalettePicker';
import {HatchPatternPicker} from './HatchPatternPicker';

export type RibbonTabId = 'inicio' | 'insertar' | 'anotar' | 'vista' | 'gestionar' | 'salida';

export type RibbonModifyAction =
  | 'scale_up'
  | 'scale_down'
  | 'array'
  | 'explode'
  | 'group'
  | 'ungroup'
  | 'clip_copy'
  | 'clip_cut'
  | 'clip_paste';

interface AutoCadRibbonProps {
  activeTool: CadTool;
  onSelectTool: (tool: CadTool) => void;
  activeColor: string;
  onSelectColor: (c: string) => void;
  activeLineWeight: number;
  onSelectLineWeight: (w: number) => void;
  activeLineStyle: LineStyleType;
  onSelectLineStyle: (s: LineStyleType) => void;
  activeHatchPattern: HatchPatternType;
  onSelectHatchPattern: (p: HatchPatternType) => void;
  layers: CadLayer[];
  activeLayerId: string;
  onSelectLayer: (id: string) => void;
  onToggleLayerVisible: (id: string) => void;
  onToggleLayerLock: (id: string) => void;
  onOpenLayersManager: () => void;
  onMatchLayer: () => void;
  onMatchProperties: () => void;
  selectedBlockKind: BlockKind;
  onSelectBlockKind: (k: BlockKind) => void;
  hasSelectedEntity: boolean;
  selectedCount: number;
  hasClipboard: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onModifyAction: (action: RibbonModifyAction) => void;
  onOpenCalculator: () => void;
  onImportPdf?: (file: File) => void;
  onImportDwg?: (file: File) => void;
  onExportDxf?: () => void;
  onExportPdf?: () => void;
  onExportRaster?: (mode: RasterExportMode) => void;
  onExportJson?: () => void;
  onOpenPlot?: () => void;
  onOpenSettings?: () => void;
  onOpenStudio3d?: () => void;
  onOpenTutorial?: () => void;
  onToggleInspector?: () => void;
  onToggleGrid?: () => void;
  showGrid?: boolean;
  onToggleLineWeights?: () => void;
  showLineWeights?: boolean;
  isoPlane?: IsoPlane;
  onCycleIsoPlane?: () => void;
  onToggleCommandHistory?: () => void;
  onCreateLayout?: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitView: () => void;
  isNetDrawing?: boolean;
}

const RIBBON_TABS: Array<{id: RibbonTabId; label: string}> = [
  {id: 'inicio', label: 'Inicio'},
  {id: 'insertar', label: 'Insertar'},
  {id: 'anotar', label: 'Anotar'},
  {id: 'vista', label: 'Vista'},
  {id: 'gestionar', label: 'Gestionar'},
  {id: 'salida', label: 'Salida'},
];

const RibbonGroup: React.FC<{label: string; children: React.ReactNode}> = ({label, children}) => (
  <div className="flex flex-col justify-between h-full px-2.5 border-r border-[#1c232f] shrink-0">
    <div className="flex items-center gap-1 flex-1 min-h-0">{children}</div>
    <div className="text-[9.5px] font-medium text-neutral-500 text-center pb-0.5 tracking-wide select-none leading-none">
      {label}
    </div>
  </div>
);

const BigBtn: React.FC<{
  active?: boolean;
  disabled?: boolean;
  title: string;
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}> = ({active, disabled, title, label, onClick, children}) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    title={title}
    className={`flex flex-col items-center justify-center gap-1 px-1.5 min-w-[44px] h-[52px] rounded transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
      active
        ? 'bg-sky-500/20 text-sky-300 border border-sky-400/50'
        : 'text-neutral-200 hover:bg-[#161c26] border border-transparent'
    }`}
  >
    {children}
    <span className="text-[9.5px] leading-none whitespace-nowrap">{label}</span>
  </button>
);

const SmBtn: React.FC<{
  active?: boolean;
  disabled?: boolean;
  title: string;
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}> = ({active, disabled, title, label, onClick, children}) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    title={title}
    className={`flex items-center gap-1 px-1.5 h-[21px] rounded text-[10.5px] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-35 disabled:cursor-not-allowed ${
      active
        ? 'bg-sky-500/20 text-sky-300 border border-sky-400/50'
        : 'text-neutral-200 hover:bg-[#161c26] border border-transparent'
    }`}
  >
    {children}
    <span>{label}</span>
  </button>
);

export const AutoCadRibbon: React.FC<AutoCadRibbonProps> = ({
  activeTool,
  onSelectTool,
  activeColor,
  onSelectColor,
  activeLineWeight,
  onSelectLineWeight,
  activeLineStyle,
  onSelectLineStyle,
  activeHatchPattern,
  onSelectHatchPattern,
  layers,
  activeLayerId,
  onSelectLayer,
  onToggleLayerVisible,
  onToggleLayerLock,
  onOpenLayersManager,
  onMatchLayer,
  onMatchProperties,
  selectedBlockKind,
  onSelectBlockKind,
  hasSelectedEntity,
  selectedCount,
  hasClipboard,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onModifyAction,
  onOpenCalculator,
  onImportPdf,
  onImportDwg,
  onExportDxf,
  onExportPdf,
  onExportRaster,
  onExportJson,
  onOpenPlot,
  onOpenSettings,
  onOpenStudio3d,
  onOpenTutorial,
  onToggleInspector,
  onToggleGrid,
  showGrid = true,
  onToggleLineWeights,
  showLineWeights = true,
  isoPlane = 'off',
  onCycleIsoPlane,
  onToggleCommandHistory,
  onCreateLayout,
  onZoomIn,
  onZoomOut,
  onFitView,
  isNetDrawing = false,
}) => {
  const [tab, setTab] = useState<RibbonTabId>('inicio');
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const dwgInputRef = useRef<HTMLInputElement>(null);
  const currentLayer = layers.find((l) => l.id === activeLayerId) ?? layers[0];

  return (
    <div className="shrink-0 bg-[#0b0e14] border-b border-[#1f2632] flex flex-col print:hidden select-none">
      {/* Shared hidden file inputs */}
      <input
        ref={pdfInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file && onImportPdf) onImportPdf(file);
          e.target.value = '';
        }}
      />
      <input
        ref={dwgInputRef}
        type="file"
        accept=".dwg,.dxf,application/acad,application/x-acad,image/vnd.dwg"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file && onImportDwg) onImportDwg(file);
          e.target.value = '';
        }}
      />

      {/* Classic AutoCAD Ribbon Tab Strip */}
      <div className="h-[23px] bg-[#07090d] border-b border-[#19202b] flex items-center justify-between px-2">
        <div className="flex items-center gap-0.5 overflow-x-auto">
          {RIBBON_TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`h-[22px] px-3 text-[11px] rounded-t transition-colors cursor-pointer whitespace-nowrap border-t-2 ${
                  active
                    ? 'bg-[#0b0e14] text-sky-300 border-sky-400 font-medium'
                    : 'bg-transparent text-neutral-400 border-transparent hover:text-neutral-200 hover:bg-[#10151f]'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Quick Undo / Redo right on the ribbon header strip */}
        <div className="flex items-center gap-0.5 shrink-0 pl-2">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="Deshacer (Ctrl+Z / U)"
            className="p-0.5 rounded hover:bg-[#161c26] text-neutral-300 disabled:opacity-30 cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title="Rehacer (Ctrl+Y)"
            className="p-0.5 rounded hover:bg-[#161c26] text-neutral-300 disabled:opacity-30 cursor-pointer"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Ribbon Content Panels */}
      <div className="flex items-stretch overflow-x-auto overflow-y-hidden h-[78px] py-1">
        {tab === 'inicio' && (
          <>
            <RibbonGroup label="Dibujo">
              <BigBtn active={activeTool === 'select'} onClick={() => onSelectTool('select')} title="Seleccionar (V) · Clic o arrastre recuadro" label="Selec.">
                <AcadSelectIcon />
              </BigBtn>
              <BigBtn active={activeTool === 'line'} onClick={() => onSelectTool('line')} title="Línea (L) · Escribe distancia + Enter" label="Línea">
                <AcadLineIcon />
              </BigBtn>
              <BigBtn active={activeTool === 'polyline'} onClick={() => onSelectTool('polyline')} title="Polilínea (PL) · C cerrar · U deshacer" label="Polilínea">
                <AcadPolylineIcon />
              </BigBtn>
              <BigBtn active={activeTool === 'circle'} onClick={() => onSelectTool('circle')} title="Círculo (C)" label="Círculo">
                <AcadCircleIcon />
              </BigBtn>
              <div className="flex flex-col justify-center gap-0.5">
                <SmBtn active={activeTool === 'rect'} onClick={() => onSelectTool('rect')} title="Rectángulo (REC)" label="Rect.">
                  <AcadRectIcon className="w-3.5 h-3.5" />
                </SmBtn>
                <SmBtn active={activeTool === 'polygon'} onClick={() => onSelectTool('polygon')} title="Polígono (POL)" label="Políg.">
                  <AcadPolygonIcon className="w-3.5 h-3.5" />
                </SmBtn>
                <SmBtn active={activeTool === 'ellipse'} onClick={() => onSelectTool('ellipse')} title="Elipse (EL)" label="Elipse">
                  <AcadEllipseIcon className="w-3.5 h-3.5" />
                </SmBtn>
              </div>
              <div className="flex flex-col justify-center gap-0.5">
                <SmBtn active={activeTool === 'arc'} onClick={() => onSelectTool('arc')} title="Arco (A)" label="Arco">
                  <AcadArcIcon className="w-3.5 h-3.5" />
                </SmBtn>
                <SmBtn active={activeTool === 'region'} onClick={() => onSelectTool('region')} title="Región (REG) · Unir contorno cerrado" label="Región">
                  <AcadRegionIcon className="w-3.5 h-3.5" />
                </SmBtn>
                <SmBtn active={activeTool === 'hatch'} onClick={() => onSelectTool('hatch')} title="Sombreado / Achurado (SMB)" label="Somb.">
                  <AcadHatchIcon className="w-3.5 h-3.5" />
                </SmBtn>
              </div>
              <div className="flex flex-col justify-center gap-1 pl-0.5">
                <HatchPatternPicker
                  value={activeHatchPattern}
                  color={activeColor}
                  onChange={onSelectHatchPattern}
                  variant="dropdown"
                />
                <SmBtn active={activeTool === 'erase'} onClick={() => onSelectTool('erase')} title="Borrar (B) · Clic o arrastre recuadro" label="Borrar">
                  <AcadEraseIcon className="w-3.5 h-3.5" />
                </SmBtn>
              </div>
            </RibbonGroup>

            <RibbonGroup label="Modificar">
              <div className="flex flex-col justify-center gap-0.5">
                <SmBtn active={activeTool === 'move'} onClick={() => onSelectTool('move')} title="Desplazar / Mover (D)" label="Desplazar">
                  <AcadMoveIcon className="w-3.5 h-3.5" />
                </SmBtn>
                <SmBtn active={activeTool === 'copy'} onClick={() => onSelectTool('copy')} title="Copiar objeto (CO) · Punto base → destino" label="Copiar">
                  <AcadCopyIcon className="w-3.5 h-3.5" />
                </SmBtn>
                <SmBtn active={activeTool === 'offset'} onClick={() => onSelectTool('offset')} title="Equidistancia / Desfase (EQ)" label="Desfase">
                  <AcadOffsetIcon className="w-3.5 h-3.5" />
                </SmBtn>
              </div>
              <div className="flex flex-col justify-center gap-0.5">
                <SmBtn active={activeTool === 'rotate'} onClick={() => onSelectTool('rotate')} title="Rotar (GI) · Sigue el mouse" label="Rotar">
                  <AcadRotateIcon className="w-3.5 h-3.5" />
                </SmBtn>
                <SmBtn active={activeTool === 'mirror'} onClick={() => onSelectTool('mirror')} title="Simetría / Espejo (SI)" label="Simetría">
                  <AcadMirrorIcon className="w-3.5 h-3.5" />
                </SmBtn>
                <SmBtn active={activeTool === 'stretch'} onClick={() => onSelectTool('stretch')} title="Estirar sobre su eje (EI)" label="Estirar">
                  <AcadStretchIcon className="w-3.5 h-3.5" />
                </SmBtn>
              </div>
              <div className="flex flex-col justify-center gap-0.5">
                <SmBtn active={activeTool === 'extend'} onClick={() => onSelectTool('extend')} title="Alargar hasta intersección (AL)" label="Alargar">
                  <AcadExtendIcon className="w-3.5 h-3.5" />
                </SmBtn>
                <SmBtn active={activeTool === 'trim'} onClick={() => onSelectTool('trim')} title="Recortar en intersección (RR)" label="Recortar">
                  <AcadTrimIcon className="w-3.5 h-3.5" />
                </SmBtn>
                <SmBtn active={activeTool === 'break'} onClick={() => onSelectTool('break')} title="Separar en dos tramos (BR)" label="Separar">
                  <AcadBreakIcon className="w-3.5 h-3.5" />
                </SmBtn>
              </div>
              <div className="flex flex-col justify-center gap-0.5">
                <SmBtn active={activeTool === 'chamfer'} onClick={() => onSelectTool('chamfer')} title="Chaflán (CHA)" label="Chaflán">
                  <AcadChamferIcon className="w-3.5 h-3.5" />
                </SmBtn>
                <SmBtn active={activeTool === 'fillet'} onClick={() => onSelectTool('fillet')} title="Empalme (MP)" label="Empalme">
                  <AcadFilletIcon className="w-3.5 h-3.5" />
                </SmBtn>
                <SmBtn disabled={!hasSelectedEntity} onClick={() => onModifyAction('explode')} title="Descomponer en líneas (DP)" label="Descomp.">
                  <AcadExplodeIcon className="w-3.5 h-3.5" />
                </SmBtn>
              </div>
              <div className="flex flex-col justify-center gap-0.5">
                <SmBtn disabled={!hasSelectedEntity} onClick={() => onModifyAction('scale_up')} title="Escalar +20% (ES)" label="Escala+">
                  <AcadScaleIcon className="w-3.5 h-3.5" />
                </SmBtn>
                <SmBtn disabled={!hasSelectedEntity} onClick={() => onModifyAction('scale_down')} title="Escalar −15% (ES-)" label="Escala−">
                  <AcadScaleIcon className="w-3.5 h-3.5" />
                </SmBtn>
                <SmBtn disabled={!hasSelectedEntity} onClick={() => onModifyAction('array')} title="Matriz lineal 3×1 (MA)" label="Matriz">
                  <AcadArrayIcon className="w-3.5 h-3.5" />
                </SmBtn>
              </div>
            </RibbonGroup>

            <RibbonGroup label="Anotación">
              <BigBtn active={activeTool === 'text'} onClick={() => onSelectTool('text')} title="Texto simple (T)" label="Texto">
                <AcadTextSimpleIcon />
              </BigBtn>
              <BigBtn active={activeTool === 'dimension'} onClick={() => onSelectTool('dimension')} title="Cota lineal (COTA / DLI)" label="Cota">
                <AcadDimensionIcon />
              </BigBtn>
              <div className="flex flex-col justify-center gap-0.5">
                <SmBtn active={activeTool === 'mtext'} onClick={() => onSelectTool('mtext')} title="Texto múltiple (TXM)" label="Txt. Múlt.">
                  <AcadMTextIcon className="w-3.5 h-3.5" />
                </SmBtn>
                <SmBtn active={activeTool === 'measure'} onClick={() => onSelectTool('measure')} title="Medir distancia (DI)" label="Distancia">
                  <AcadDistanceIcon className="w-3.5 h-3.5" />
                </SmBtn>
                <SmBtn active={activeTool === 'area'} onClick={() => onSelectTool('area')} title="Medir área (AREA)" label="Área">
                  <AcadAreaIcon className="w-3.5 h-3.5" />
                </SmBtn>
              </div>
            </RibbonGroup>

            <RibbonGroup label="Capas">
              <BigBtn onClick={onOpenLayersManager} title="Administrador de capas (LA)" label="Capas">
                <Layers className="w-5 h-5 text-sky-400" />
              </BigBtn>
              <div className="flex flex-col gap-1 justify-center">
                <select
                  value={activeLayerId}
                  onChange={(e) => onSelectLayer(e.target.value)}
                  className="h-6 text-[11px] bg-black border border-[#2a3444] rounded px-1.5 text-neutral-100 outline-none focus:border-sky-400 w-[124px]"
                >
                  {layers.map((l) => (
                    <option key={l.id} value={l.id}>{l.name}</option>
                  ))}
                </select>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => currentLayer && onToggleLayerVisible(currentLayer.id)}
                    title={currentLayer?.visible ? 'Ocultar capa' : 'Mostrar capa'}
                    className="flex items-center gap-1 px-1.5 h-5 rounded text-[10px] bg-black border border-[#263041] text-neutral-300 hover:border-sky-400 cursor-pointer"
                  >
                    {currentLayer?.visible ? <Eye className="w-3 h-3 text-sky-400" /> : <EyeOff className="w-3 h-3 text-neutral-500" />}
                    Ver
                  </button>
                  <button
                    type="button"
                    onClick={() => currentLayer && onToggleLayerLock(currentLayer.id)}
                    title={currentLayer?.locked ? 'Desbloquear capa' : 'Bloquear capa'}
                    className="flex items-center gap-1 px-1.5 h-5 rounded text-[10px] bg-black border border-[#263041] text-neutral-300 hover:border-sky-400 cursor-pointer"
                  >
                    {currentLayer?.locked ? <Lock className="w-3 h-3 text-amber-400" /> : <Unlock className="w-3 h-3 text-neutral-400" />}
                    Bloq.
                  </button>
                  <button
                    type="button"
                    onClick={onMatchLayer}
                    disabled={!hasSelectedEntity}
                    className="px-1.5 h-5 rounded text-[10px] bg-black border border-[#263041] text-neutral-300 hover:border-sky-400 disabled:opacity-35 cursor-pointer"
                  >
                    Asignar
                  </button>
                </div>
              </div>
            </RibbonGroup>

            <RibbonGroup label="Propiedades">
              <BigBtn disabled={!hasSelectedEntity} onClick={onMatchProperties} title="Igualar propiedades (IP)" label="Igualar">
                <AcadMatchPropsIcon />
              </BigBtn>
              <div className="flex flex-col gap-1 justify-center">
                <ColorPalettePicker value={activeColor} onChange={onSelectColor} compact />
                <div className="flex items-center gap-1">
                  <select
                    value={activeLineWeight}
                    onChange={(e) => onSelectLineWeight(Number(e.target.value))}
                    title="Espesor de línea"
                    className="h-5 text-[10px] bg-black border border-[#2a3444] rounded px-1 text-neutral-200 font-mono outline-none"
                  >
                    {LINE_WEIGHTS.map((w) => (
                      <option key={w} value={w}>{w.toFixed(1)} px</option>
                    ))}
                  </select>
                  <select
                    value={activeLineStyle}
                    onChange={(e) => onSelectLineStyle(e.target.value as LineStyleType)}
                    title="Tipo de línea"
                    className="h-5 text-[10px] bg-black border border-[#2a3444] rounded px-1 text-neutral-200 outline-none max-w-[116px]"
                  >
                    {LINE_STYLES.map((s) => (
                      <option key={s.id} value={s.id}>{s.label}</option>
                    ))}
                  </select>
                </div>
              </div>
            </RibbonGroup>

            <RibbonGroup label="Portapapeles">
              <div className="flex flex-col justify-center gap-0.5">
                <SmBtn disabled={!hasClipboard} onClick={() => onModifyAction('clip_paste')} title="Pegar (Ctrl+V)" label="Pegar">
                  <ClipboardPaste className="w-3.5 h-3.5" />
                </SmBtn>
                <SmBtn disabled={!hasSelectedEntity} onClick={() => onModifyAction('clip_copy')} title="Copiar (Ctrl+C)" label="Copiar">
                  <ClipboardCopy className="w-3.5 h-3.5" />
                </SmBtn>
                <SmBtn disabled={!hasSelectedEntity} onClick={() => onModifyAction('clip_cut')} title="Cortar (Ctrl+X)" label="Cortar">
                  <Scissors className="w-3.5 h-3.5" />
                </SmBtn>
              </div>
              <div className="flex flex-col justify-center gap-0.5">
                <SmBtn disabled={selectedCount < 2} onClick={() => onModifyAction('group')} title="Agrupar selección" label="Agrupar">
                  <Group className="w-3.5 h-3.5" />
                </SmBtn>
                <SmBtn disabled={!hasSelectedEntity} onClick={() => onModifyAction('ungroup')} title="Desagrupar" label="Desagrup.">
                  <Ungroup className="w-3.5 h-3.5" />
                </SmBtn>
                <SmBtn onClick={onOpenCalculator} title="Calculadora geométrica (CAL)" label="Calc.">
                  <Calculator className="w-3.5 h-3.5 text-sky-400" />
                </SmBtn>
              </div>
            </RibbonGroup>
          </>
        )}

        {tab === 'insertar' && (
          <>
            <RibbonGroup label="Importar Planos">
              {onImportDwg && (
                <BigBtn
                  onClick={() => dwgInputRef.current?.click()}
                  title="Abrir o importar archivo AutoCAD .DWG o .DXF"
                  label="DWG / DXF"
                >
                  <FileUp className="w-5 h-5 text-emerald-400" />
                </BigBtn>
              )}
              {onImportPdf && (
                <BigBtn
                  onClick={() => pdfInputRef.current?.click()}
                  title="Importar plano PDF editable (vectores y textos)"
                  label="Plano PDF"
                >
                  <FileUp className="w-5 h-5 text-sky-400" />
                </BigBtn>
              )}
            </RibbonGroup>

            <RibbonGroup label="Bloques y Tablas">
              <BigBtn active={activeTool === 'table'} onClick={() => onSelectTool('table')} title="Insertar tabla técnica (TABLA)" label="Tabla">
                <AcadRectIcon />
              </BigBtn>
              <BigBtn active={activeTool === 'leader'} onClick={() => onSelectTool('leader')} title="Insertar directriz con flecha (DIR)" label="Directriz">
                <AcadLineIcon />
              </BigBtn>
              {isNetDrawing && (
                <>
                  <BigBtn active={activeTool === 'block'} onClick={() => onSelectTool('block')} title="Insertar símbolo de red (IN)" label="Insertar">
                    <AcadInsertBlockIcon />
                  </BigBtn>
                  <select
                    value={selectedBlockKind}
                    onChange={(e) => onSelectBlockKind(e.target.value as BlockKind)}
                    className="h-6 text-[11px] bg-black border border-[#2a3444] rounded px-1.5 text-neutral-100 outline-none"
                  >
                    {BLOCK_CATALOG.map((b) => (
                      <option key={b.kind} value={b.kind}>{b.label}</option>
                    ))}
                  </select>
                </>
              )}
            </RibbonGroup>
          </>
        )}

        {tab === 'anotar' && (
          <>
            <RibbonGroup label="Texto">
              <BigBtn active={activeTool === 'text'} onClick={() => onSelectTool('text')} title="Texto simple (T)" label="Texto">
                <AcadTextSimpleIcon />
              </BigBtn>
              <BigBtn active={activeTool === 'mtext'} onClick={() => onSelectTool('mtext')} title="Texto múltiple (TXM)" label="Txt. Múlt.">
                <AcadMTextIcon />
              </BigBtn>
              <BigBtn active={activeTool === 'leader'} onClick={() => onSelectTool('leader')} title="Directriz con nota (DIR)" label="Directriz">
                <AcadLineIcon />
              </BigBtn>
            </RibbonGroup>

            <RibbonGroup label="Cotas y Medidas">
              <BigBtn active={activeTool === 'dimension'} onClick={() => onSelectTool('dimension')} title="Acotar segmento (COTA / DLI)" label="Cota lineal">
                <AcadDimensionIcon />
              </BigBtn>
              <BigBtn active={activeTool === 'measure'} onClick={() => onSelectTool('measure')} title="Medir distancia y ángulo (DI)" label="Distancia">
                <AcadDistanceIcon />
              </BigBtn>
              <BigBtn active={activeTool === 'area'} onClick={() => onSelectTool('area')} title="Medir área y perímetro (AREA)" label="Área">
                <AcadAreaIcon />
              </BigBtn>
              {onOpenSettings && (
                <BigBtn onClick={onOpenSettings} title="Configurar estilo de cotas y unidades (DIMSTYLE / OP)" label="Estilo Cota">
                  <Settings2 className="w-5 h-5 text-sky-400" />
                </BigBtn>
              )}
            </RibbonGroup>

            <RibbonGroup label="Sombreado y Tablas">
              <BigBtn active={activeTool === 'hatch'} onClick={() => onSelectTool('hatch')} title="Achurado / Sombreado (SMB)" label="Sombreado">
                <AcadHatchIcon />
              </BigBtn>
              <HatchPatternPicker
                value={activeHatchPattern}
                color={activeColor}
                onChange={onSelectHatchPattern}
                variant="dropdown"
              />
              <BigBtn active={activeTool === 'table'} onClick={() => onSelectTool('table')} title="Insertar tabla editable (TABLA)" label="Tabla">
                <AcadRectIcon />
              </BigBtn>
            </RibbonGroup>
          </>
        )}

        {tab === 'vista' && (
          <>
            <RibbonGroup label="Navegación">
              <BigBtn active={activeTool === 'pan'} onClick={() => onSelectTool('pan')} title="Encuadre (H / Espacio+Arrastre)" label="Encuadre">
                <AcadPanIcon />
              </BigBtn>
              <BigBtn active={activeTool === 'zoom_window'} onClick={() => onSelectTool('zoom_window')} title="Zoom ventana (ZW)" label="Ventana">
                <AcadZoomWindowIcon />
              </BigBtn>
              <BigBtn onClick={onFitView} title="Zoom extensión (ZE / F)" label="Extender">
                <AcadZoomExtentsIcon />
              </BigBtn>
              <div className="flex flex-col justify-center gap-0.5">
                <button type="button" onClick={onZoomIn} title="Zoom +" className="p-1 rounded hover:bg-[#161c26] text-neutral-300 cursor-pointer">
                  <ChevronUp className="w-4 h-4" />
                </button>
                <button type="button" onClick={onZoomOut} title="Zoom −" className="p-1 rounded hover:bg-[#161c26] text-neutral-300 cursor-pointer">
                  <ChevronDown className="w-4 h-4" />
                </button>
              </div>
            </RibbonGroup>

            <RibbonGroup label="Visualización">
              {onToggleGrid && (
                <BigBtn active={showGrid} onClick={onToggleGrid} title="Mostrar/ocultar rejilla (F7)" label="Rejilla">
                  <Grid3x3 className="w-5 h-5" />
                </BigBtn>
              )}
              {onToggleLineWeights && (
                <BigBtn active={showLineWeights} onClick={onToggleLineWeights} title="Mostrar/ocultar espesores de línea (LWT)" label="Espesores">
                  <span className="flex flex-col gap-[3px] w-5">
                    <span className="h-[1px] bg-current w-full" />
                    <span className="h-[2.5px] bg-current w-full" />
                    <span className="h-[4px] bg-current w-full" />
                  </span>
                </BigBtn>
              )}
              {onCycleIsoPlane && (
                <BigBtn active={isoPlane !== 'off'} onClick={onCycleIsoPlane} title="Cambiar plano isométrico (F5)" label={isoPlane === 'off' ? 'ISO Off' : `ISO ${isoPlane}`}>
                  <Box className="w-5 h-5 text-violet-300" />
                </BigBtn>
              )}
            </RibbonGroup>

            <RibbonGroup label="Espacio y Paletas">
              {onToggleInspector && (
                <BigBtn onClick={onToggleInspector} title="Mostrar/ocultar panel de Propiedades (Ctrl+1)" label="Propiedades">
                  <PanelRight className="w-5 h-5 text-sky-400" />
                </BigBtn>
              )}
              {onOpenStudio3d && (
                <BigBtn onClick={onOpenStudio3d} title="Abrir Estudio 3D (3D)" label="Estudio 3D">
                  <Box className="w-5 h-5 text-emerald-400" />
                </BigBtn>
              )}
              {onToggleCommandHistory && (
                <BigBtn onClick={onToggleCommandHistory} title="Ventana de historial de comandos (F2)" label="Comandos">
                  <Terminal className="w-5 h-5 text-sky-300" />
                </BigBtn>
              )}
            </RibbonGroup>
          </>
        )}

        {tab === 'gestionar' && (
          <>
            <RibbonGroup label="Normas y Capas">
              <BigBtn onClick={onOpenLayersManager} title="Administrador de propiedades de capa (LA)" label="Capas">
                <Layers className="w-5 h-5 text-sky-400" />
              </BigBtn>
              {onCreateLayout && (
                <BigBtn onClick={onCreateLayout} title="Crear nueva hoja de Presentación (LAYOUT)" label="+ Present.">
                  <LayoutTemplate className="w-5 h-5 text-amber-400" />
                </BigBtn>
              )}
              {onOpenSettings && (
                <BigBtn onClick={onOpenSettings} title="Opciones completas de AutoCAD (OP)" label="Opciones">
                  <Settings2 className="w-5 h-5 text-neutral-200" />
                </BigBtn>
              )}
            </RibbonGroup>

            <RibbonGroup label="Utilidades">
              <BigBtn onClick={onOpenCalculator} title="Calculadora geométrica CAD (CAL)" label="Calculadora">
                <Calculator className="w-5 h-5 text-sky-400" />
              </BigBtn>
              {onToggleCommandHistory && (
                <BigBtn onClick={onToggleCommandHistory} title="Historial de comandos (F2)" label="Historial">
                  <Terminal className="w-5 h-5 text-emerald-400" />
                </BigBtn>
              )}
              {onOpenTutorial && (
                <BigBtn onClick={onOpenTutorial} title="Tutorial completo de RedCAD" label="Tutorial">
                  <BookOpen className="w-5 h-5 text-emerald-300" />
                </BigBtn>
              )}
            </RibbonGroup>
          </>
        )}

        {tab === 'salida' && (
          <>
            <RibbonGroup label="Trazar / Plotear">
              {onOpenPlot && (
                <BigBtn onClick={onOpenPlot} title="Configurar hoja y plotear / imprimir (Ctrl+P / PLOT)" label="Plotear">
                  <Printer className="w-5 h-5 text-sky-400" />
                </BigBtn>
              )}
              {onExportPdf && (
                <BigBtn onClick={onExportPdf} title="Exportar plano en PDF vectorial (PDFOUT)" label="PDF Vect.">
                  <FileDown className="w-5 h-5 text-red-400" />
                </BigBtn>
              )}
            </RibbonGroup>

            <RibbonGroup label="Exportar CAD e Imágenes">
              {onExportDxf && (
                <BigBtn onClick={onExportDxf} title="Exportar archivo DXF compatible con AutoCAD (DXFOUT)" label="Export. DXF">
                  <FileDown className="w-5 h-5 text-emerald-400" />
                </BigBtn>
              )}
              {onExportRaster && (
                <>
                  <BigBtn onClick={() => onExportRaster('png-transparent')} title="Exportar PNG sin fondo" label="PNG Trans.">
                    <ImageIcon className="w-5 h-5 text-emerald-300" />
                  </BigBtn>
                  <BigBtn onClick={() => onExportRaster('jpg-white')} title="Exportar JPG fondo blanco" label="JPG Blanco">
                    <ImageIcon className="w-5 h-5 text-amber-300" />
                  </BigBtn>
                </>
              )}
              {onExportJson && (
                <BigBtn onClick={onExportJson} title="Guardar respaldo .redcad.json" label="Respaldo">
                  <Save className="w-5 h-5 text-neutral-300" />
                </BigBtn>
              )}
            </RibbonGroup>
          </>
        )}
      </div>
    </div>
  );
};
