import React, {useRef} from 'react';
import {
  Calculator,
  ClipboardCopy,
  ClipboardPaste,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  FileUp,
  Group,
  Layers,
  Lock,
  Redo2,
  Scissors,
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
  type LineStyleType,
} from '../types/net';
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
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitView: () => void;
  isNetDrawing?: boolean;
}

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
    className={`flex flex-col items-center justify-center gap-1 px-1.5 min-w-[42px] h-[54px] rounded transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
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
    className={`flex items-center gap-1 px-1.5 h-[22px] rounded text-[10.5px] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-35 disabled:cursor-not-allowed ${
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
  onZoomIn,
  onZoomOut,
  onFitView,
  isNetDrawing = false,
}) => {
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const currentLayer = layers.find((l) => l.id === activeLayerId) ?? layers[0];

  return (
    <div className="shrink-0 bg-[#0b0e14] border-b border-[#1f2632] flex items-stretch overflow-x-auto overflow-y-hidden h-[82px] py-1 print:hidden">
      {/* 1. Dibujo (classic AutoCAD icons) */}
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
          <SmBtn active={activeTool === 'hatch'} onClick={() => onSelectTool('hatch')} title="Sombreado / Achurado (SMB) · Clic dentro de figura cerrada" label="Somb.">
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

      {/* 2. Modificar (exact AutoCAD interactive tools) */}
      <RibbonGroup label="Modificar">
        <div className="flex flex-col justify-center gap-0.5">
          <SmBtn active={activeTool === 'move'} onClick={() => onSelectTool('move')} title="Desplazar / Mover (D)" label="Desplazar">
            <AcadMoveIcon className="w-3.5 h-3.5" />
          </SmBtn>
          <SmBtn active={activeTool === 'copy'} onClick={() => onSelectTool('copy')} title="Copiar objeto (CO) · Punto base → destino" label="Copiar">
            <AcadCopyIcon className="w-3.5 h-3.5" />
          </SmBtn>
          <SmBtn active={activeTool === 'offset'} onClick={() => onSelectTool('offset')} title="Equidistancia / Desfase (EQ) · Distancia primero" label="Desfase">
            <AcadOffsetIcon className="w-3.5 h-3.5" />
          </SmBtn>
        </div>
        <div className="flex flex-col justify-center gap-0.5">
          <SmBtn active={activeTool === 'rotate'} onClick={() => onSelectTool('rotate')} title="Rotar (GI) · Sigue la dirección del mouse" label="Rotar">
            <AcadRotateIcon className="w-3.5 h-3.5" />
          </SmBtn>
          <SmBtn active={activeTool === 'mirror'} onClick={() => onSelectTool('mirror')} title="Simetría / Espejo (SI) · Eje 2 puntos" label="Simetría">
            <AcadMirrorIcon className="w-3.5 h-3.5" />
          </SmBtn>
          <SmBtn active={activeTool === 'stretch'} onClick={() => onSelectTool('stretch')} title="Estirar sobre su eje (EI) · Sin rotar" label="Estirar">
            <AcadStretchIcon className="w-3.5 h-3.5" />
          </SmBtn>
        </div>
        <div className="flex flex-col justify-center gap-0.5">
          <SmBtn active={activeTool === 'extend'} onClick={() => onSelectTool('extend')} title="Alargar hasta intersección (AL) · Sin rotar" label="Alargar">
            <AcadExtendIcon className="w-3.5 h-3.5" />
          </SmBtn>
          <SmBtn active={activeTool === 'trim'} onClick={() => onSelectTool('trim')} title="Recortar en intersección (RR)" label="Recortar">
            <AcadTrimIcon className="w-3.5 h-3.5" />
          </SmBtn>
          <SmBtn active={activeTool === 'break'} onClick={() => onSelectTool('break')} title="Separar en dos tramos" label="Separar">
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
          <SmBtn disabled={!hasSelectedEntity} onClick={() => onModifyAction('explode')} title="Descomponer en líneas individuales (DP)" label="Descomp.">
            <AcadExplodeIcon className="w-3.5 h-3.5" />
          </SmBtn>
        </div>
        <div className="flex flex-col justify-center gap-0.5">
          <SmBtn disabled={!hasSelectedEntity} onClick={() => onModifyAction('scale_up')} title="Escalar +20% (ES)" label="Escala+">
            <AcadScaleIcon className="w-3.5 h-3.5" />
          </SmBtn>
          <SmBtn disabled={!hasSelectedEntity} onClick={() => onModifyAction('scale_down')} title="Escalar -15% (ES)" label="Escala−">
            <AcadScaleIcon className="w-3.5 h-3.5" />
          </SmBtn>
          <SmBtn disabled={!hasSelectedEntity} onClick={() => onModifyAction('array')} title="Matriz lineal 3×1 (MA)" label="Matriz">
            <AcadArrayIcon className="w-3.5 h-3.5" />
          </SmBtn>
        </div>
      </RibbonGroup>

      {/* 3. Texto, Anotación y Medición */}
      <RibbonGroup label="Texto y Medidas">
        <BigBtn active={activeTool === 'text'} onClick={() => onSelectTool('text')} title="Texto simple en el lienzo (T)" label="Texto">
          <AcadTextSimpleIcon />
        </BigBtn>
        <BigBtn active={activeTool === 'mtext'} onClick={() => onSelectTool('mtext')} title="Texto múltiple en el lienzo (TXM)" label="Txt. Múlt.">
          <AcadMTextIcon />
        </BigBtn>
        <BigBtn active={activeTool === 'dimension'} onClick={() => onSelectTool('dimension')} title="Cota lineal" label="Cota">
          <AcadDimensionIcon />
        </BigBtn>
        <div className="flex flex-col justify-center gap-0.5">
          <SmBtn active={activeTool === 'measure'} onClick={() => onSelectTool('measure')} title="Medir distancia y ángulo (DI)" label="Distancia">
            <AcadDistanceIcon className="w-3.5 h-3.5" />
          </SmBtn>
          <SmBtn active={activeTool === 'area'} onClick={() => onSelectTool('area')} title="Medir área y perímetro (AREA)" label="Área">
            <AcadAreaIcon className="w-3.5 h-3.5" />
          </SmBtn>
          <SmBtn active={activeTool === 'table'} onClick={() => onSelectTool('table')} title="Insertar tabla editable" label="Tabla">
            <AcadRectIcon className="w-3.5 h-3.5" />
          </SmBtn>
        </div>
      </RibbonGroup>

      {/* 4. Capas */}
      <RibbonGroup label="Capas">
        <BigBtn onClick={onOpenLayersManager} title="Administrador de capas" label="Capas">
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

      {/* 5. Propiedades (color code, lineweight, line style, match) */}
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

      {/* 6. PDF & Símbolos (net symbols only shown when editing a net plan!) */}
      <RibbonGroup label={isNetDrawing ? 'PDF / Bloques Red' : 'Plano PDF'}>
        {onImportPdf && (
          <>
            <input
              ref={pdfInputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportPdf(file);
                e.target.value = '';
              }}
            />
            <BigBtn
              onClick={() => pdfInputRef.current?.click()}
              title="Importar plano PDF y editar todas sus líneas y textos"
              label="Import. PDF"
            >
              <FileUp className="w-5 h-5 text-sky-400" />
            </BigBtn>
          </>
        )}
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

      {/* 7. Utilidades & Portapapeles */}
      <RibbonGroup label="Utilidades">
        <div className="flex flex-col justify-center gap-0.5">
          <SmBtn disabled={selectedCount < 2} onClick={() => onModifyAction('group')} title="Agrupar selección" label="Agrupar">
            <Group className="w-3.5 h-3.5" />
          </SmBtn>
          <SmBtn disabled={!hasSelectedEntity} onClick={() => onModifyAction('ungroup')} title="Desagrupar" label="Desagrup.">
            <Ungroup className="w-3.5 h-3.5" />
          </SmBtn>
          <SmBtn onClick={onOpenCalculator} title="Calculadora geométrica (sumar áreas y distancias)" label="Calc.">
            <Calculator className="w-3.5 h-3.5 text-sky-400" />
          </SmBtn>
        </div>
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
      </RibbonGroup>

      {/* 8. Vista (Zoom, Zoom Ventana, Zoom Extender, Encuadre) */}
      <RibbonGroup label="Vista">
        <BigBtn active={activeTool === 'pan'} onClick={() => onSelectTool('pan')} title="Encuadre (H) o Espacio+Arrastre" label="Encuadre">
          <AcadPanIcon />
        </BigBtn>
        <BigBtn active={activeTool === 'zoom_window'} onClick={() => onSelectTool('zoom_window')} title="Zoom ventana" label="Ventana">
          <AcadZoomWindowIcon />
        </BigBtn>
        <BigBtn onClick={onFitView} title="Zoom extender (F)" label="Extender">
          <AcadZoomExtentsIcon />
        </BigBtn>
        <div className="flex flex-col justify-center gap-0.5">
          <button type="button" onClick={onZoomIn} title="Zoom +" className="p-1 rounded hover:bg-[#161c26] text-neutral-300 cursor-pointer">
            <ChevronUp className="w-4 h-4" />
          </button>
          <button type="button" onClick={onZoomOut} title="Zoom -" className="p-1 rounded hover:bg-[#161c26] text-neutral-300 cursor-pointer">
            <ChevronDown className="w-4 h-4" />
          </button>
        </div>
        <div className="flex flex-col justify-center gap-0.5">
          <button type="button" onClick={onUndo} disabled={!canUndo} title="Deshacer (Ctrl+Z)" className="p-1 rounded hover:bg-[#161c26] text-neutral-300 disabled:opacity-30 cursor-pointer">
            <Undo2 className="w-4 h-4" />
          </button>
          <button type="button" onClick={onRedo} disabled={!canRedo} title="Rehacer (Ctrl+Y)" className="p-1 rounded hover:bg-[#161c26] text-neutral-300 disabled:opacity-30 cursor-pointer">
            <Redo2 className="w-4 h-4" />
          </button>
        </div>
      </RibbonGroup>
    </div>
  );
};
