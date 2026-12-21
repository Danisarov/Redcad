import React from 'react';
import {
  ArrowUpRight,
  Calculator,
  Circle,
  ClipboardCopy,
  ClipboardPaste,
  ClipboardX,
  Component,
  Copy,
  Eraser,
  Eye,
  EyeOff,
  FlipHorizontal2,
  Grid,
  Hand,
  Hexagon,
  Layers,
  Lock,
  Maximize2,
  Minus,
  MousePointer2,
  Move,
  Paintbrush,
  PenTool,
  Redo2,
  RotateCw,
  Ruler,
  Scaling,
  Scissors,
  Spline,
  Square,
  Table,
  Type,
  Undo2,
  Ungroup,
  Unlock,
  ZoomIn,
  ZoomOut,
  Group,
  CopyPlus,
  MoveHorizontal,
  CornerUpRight,
  Hash,
} from 'lucide-react';
import {
  BLOCK_CATALOG,
  CAD_COLORS,
  LINE_STYLES,
  LINE_WEIGHTS,
  type BlockKind,
  type CadLayer,
  type CadTool,
  type LineStyleType,
} from '../types/net';

interface AutoCadRibbonProps {
  activeTool: CadTool;
  onSelectTool: (tool: CadTool) => void;
  activeColor: string;
  onSelectColor: (color: string) => void;
  activeLineWeight: number;
  onSelectLineWeight: (w: number) => void;
  activeLineStyle: LineStyleType;
  onSelectLineStyle: (s: LineStyleType) => void;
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
  hasClipboard: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onModifyAction: (
    action:
      | 'rotate'
      | 'mirror'
      | 'scale_up'
      | 'scale_down'
      | 'offset'
      | 'array'
      | 'fillet'
      | 'trim'
      | 'stretch'
      | 'group'
      | 'ungroup'
      | 'clip_copy'
      | 'clip_cut'
      | 'clip_paste'
  ) => void;
  onOpenCalculator: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitView: () => void;
}

const ribbonGroupCls =
  'flex flex-col justify-between h-full px-2.5 border-r border-[#1f2632] shrink-0';
const groupTitleCls =
  'text-[10px] text-center text-neutral-500 pt-1 leading-none tracking-wide';

export const AutoCadRibbon: React.FC<AutoCadRibbonProps> = ({
  activeTool,
  onSelectTool,
  activeColor,
  onSelectColor,
  activeLineWeight,
  onSelectLineWeight,
  activeLineStyle,
  onSelectLineStyle,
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
  hasClipboard,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onModifyAction,
  onOpenCalculator,
  onZoomIn,
  onZoomOut,
  onFitView,
}) => {
  const activeLayer = layers.find((l) => l.id === activeLayerId) ?? layers[0];

  const bigBtn = (tool: CadTool, label: string, icon: React.ReactNode, shortcut?: string) => {
    const active = activeTool === tool;
    return (
      <button
        type="button"
        onClick={() => onSelectTool(tool)}
        title={shortcut ? `${label} (${shortcut})` : label}
        className={`flex flex-col items-center justify-center gap-1 px-1.5 h-[56px] min-w-[44px] rounded transition-colors cursor-pointer shrink-0 ${
          active
            ? 'bg-sky-500/20 text-sky-300 border border-sky-400/50'
            : 'text-neutral-300 hover:bg-[#161e2b] border border-transparent'
        }`}
      >
        {icon}
        <span className="text-[10px] leading-none whitespace-nowrap">{label}</span>
      </button>
    );
  };

  const miniToolBtn = (tool: CadTool, label: string, icon: React.ReactNode, shortcut?: string) => {
    const active = activeTool === tool;
    return (
      <button
        type="button"
        onClick={() => onSelectTool(tool)}
        title={shortcut ? `${label} (${shortcut})` : label}
        className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] whitespace-nowrap cursor-pointer transition-colors ${
          active
            ? 'bg-sky-500/25 text-sky-300 border border-sky-400/40'
            : 'text-neutral-300 hover:bg-[#161e2b] border border-transparent'
        }`}
      >
        {icon}
        <span>{label}</span>
      </button>
    );
  };

  const modifyBtn = (
    action: Parameters<AutoCadRibbonProps['onModifyAction']>[0],
    label: string,
    icon: React.ReactNode,
    disabled = false,
    title?: string
  ) => (
    <button
      type="button"
      onClick={() => onModifyAction(action)}
      disabled={disabled}
      title={title || label}
      className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] text-neutral-300 hover:bg-[#161e2b] hover:text-white disabled:opacity-30 disabled:pointer-events-none whitespace-nowrap cursor-pointer transition-colors"
    >
      {icon}
      <span>{label}</span>
    </button>
  );

  return (
    <div
      role="toolbar"
      aria-label="Cinta de herramientas AutoCAD"
      className="w-full h-[82px] shrink-0 bg-[#0b0e14] border-b border-[#1d2430] flex items-stretch overflow-x-auto overflow-y-hidden select-none z-20 px-1 py-1"
    >
      {/* DRAW (Dibujo) */}
      <div className={ribbonGroupCls}>
        <div className="flex items-center gap-0.5">
          {bigBtn('select', 'Selec.', <MousePointer2 className="w-4 h-4" />, 'V')}
          {bigBtn('line', 'Línea', <Minus className="w-4 h-4 -rotate-45" />, 'L')}
          {bigBtn('polyline', 'Polilínea', <PenTool className="w-4 h-4" />, 'P')}
          {bigBtn('circle', 'Círculo', <Circle className="w-4 h-4" />, 'C')}
          {bigBtn('arc', 'Arco', <Spline className="w-4 h-4" />, 'A')}
          <div className="grid grid-cols-1 gap-0.5 ml-0.5">
            {miniToolBtn('rect', 'Rect.', <Square className="w-3 h-3" />, 'R')}
            {miniToolBtn('polygon', 'Políg.', <Hexagon className="w-3 h-3" />)}
            {miniToolBtn('ellipse', 'Elipse', <Circle className="w-3 h-3 scale-x-125" />)}
          </div>
          <div className="grid grid-cols-1 gap-0.5">
            {miniToolBtn('hatch', 'Somb.', <Hash className="w-3 h-3" />)}
            {miniToolBtn('erase', 'Borrar', <Eraser className="w-3 h-3 text-red-400" />, 'E')}
          </div>
        </div>
        <div className={groupTitleCls}>Dibujo</div>
      </div>

      {/* MODIFY (Modificar) */}
      <div className={ribbonGroupCls}>
        <div className="grid grid-cols-3 gap-x-1 gap-y-0.5 content-center h-[56px]">
          {miniToolBtn('move', 'Mover', <Move className="w-3 h-3" />, 'M')}
          {modifyBtn('rotate', 'Rotar', <RotateCw className="w-3 h-3" />, !hasSelectedEntity, 'Rotar selección +15°')}
          {modifyBtn('trim', 'Recortar', <Scissors className="w-3 h-3" />, !hasSelectedEntity, 'Recortar línea a la mitad')}

          {miniToolBtn('copy', 'Copiar', <Copy className="w-3 h-3" />, 'CP')}
          {modifyBtn('mirror', 'Espejo', <FlipHorizontal2 className="w-3 h-3" />, !hasSelectedEntity, 'Espejo horizontal')}
          {modifyBtn('fillet', 'Empalme', <CornerUpRight className="w-3 h-3" />, !hasSelectedEntity, 'Aplicar radio de empalme')}

          {modifyBtn('stretch', 'Estirar', <MoveHorizontal className="w-3 h-3" />, !hasSelectedEntity, 'Estirar horizontalmente')}
          {modifyBtn('scale_up', 'Escalar+', <Scaling className="w-3 h-3" />, !hasSelectedEntity, 'Escalar ×1.2')}
          {modifyBtn('array', 'Matriz', <Grid className="w-3 h-3" />, !hasSelectedEntity, 'Matriz lineal 3×1')}

          {modifyBtn('offset', 'Desfase', <CopyPlus className="w-3 h-3" />, !hasSelectedEntity, 'Desfase paralelo')}
          {modifyBtn('scale_down', 'Escalar−', <Scaling className="w-3 h-3 scale-90" />, !hasSelectedEntity, 'Escalar ×0.85')}
        </div>
        <div className={groupTitleCls}>Modificar</div>
      </div>

      {/* ANNOTATION (Anotación) */}
      <div className={ribbonGroupCls}>
        <div className="flex items-center gap-0.5">
          {bigBtn('text', 'Texto', <Type className="w-4 h-4" />, 'T')}
          {bigBtn('dimension', 'Cota', <Ruler className="w-4 h-4" />, 'D')}
          <div className="grid grid-cols-1 gap-0.5 ml-0.5">
            {miniToolBtn('leader', 'Directriz', <ArrowUpRight className="w-3 h-3" />)}
            {miniToolBtn('table', 'Tabla', <Table className="w-3 h-3" />)}
            {miniToolBtn('measure', 'Medir', <Ruler className="w-3 h-3 text-sky-400" />)}
          </div>
        </div>
        <div className={groupTitleCls}>Anotación</div>
      </div>

      {/* LAYERS (Capas) */}
      <div className={ribbonGroupCls}>
        <div className="flex items-center gap-1.5 h-[56px]">
          <button
            type="button"
            onClick={onOpenLayersManager}
            className="flex flex-col items-center justify-center gap-1 px-2 h-[54px] rounded text-neutral-300 hover:bg-[#161e2b] cursor-pointer"
            title="Administrar propiedades de capas"
          >
            <Layers className="w-4 h-4 text-sky-400" />
            <span className="text-[10px] leading-none">Capas</span>
          </button>

          <div className="flex flex-col gap-1">
            <select
              value={activeLayerId}
              onChange={(e) => onSelectLayer(e.target.value)}
              className="h-6 w-32 px-1.5 text-[11px] bg-black border border-[#2a3444] rounded text-neutral-100 outline-none focus:border-sky-400"
            >
              {layers.map((layer) => (
                <option key={layer.id} value={layer.id}>
                  {layer.name}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => activeLayer && onToggleLayerVisible(activeLayer.id)}
                title={activeLayer?.visible ? 'Ocultar capa actual' : 'Mostrar capa actual'}
                className="px-1.5 py-0.5 rounded bg-[#141a24] hover:bg-[#1e2736] text-neutral-300 cursor-pointer flex items-center gap-1 text-[10px]"
              >
                {activeLayer?.visible ? <Eye className="w-3 h-3 text-sky-300" /> : <EyeOff className="w-3 h-3 text-neutral-500" />}
                Ver
              </button>
              <button
                type="button"
                onClick={() => activeLayer && onToggleLayerLock(activeLayer.id)}
                title={activeLayer?.locked ? 'Desbloquear capa actual' : 'Bloquear capa actual'}
                className="px-1.5 py-0.5 rounded bg-[#141a24] hover:bg-[#1e2736] text-neutral-300 cursor-pointer flex items-center gap-1 text-[10px]"
              >
                {activeLayer?.locked ? <Lock className="w-3 h-3 text-amber-400" /> : <Unlock className="w-3 h-3 text-neutral-400" />}
                Bloq.
              </button>
              <button
                type="button"
                onClick={onMatchLayer}
                disabled={!hasSelectedEntity}
                title="Asignar capa actual al objeto seleccionado"
                className="px-1.5 py-0.5 rounded bg-[#141a24] hover:bg-[#1e2736] text-neutral-300 disabled:opacity-30 cursor-pointer text-[10px]"
              >
                Asignar
              </button>
            </div>
          </div>
        </div>
        <div className={groupTitleCls}>Capas</div>
      </div>

      {/* BLOCK (Bloques Náuticos) */}
      <div className={ribbonGroupCls}>
        <div className="flex items-center gap-1 h-[56px]">
          {bigBtn('block', 'Insertar', <Component className="w-4 h-4" />)}
          <div className="flex flex-col gap-1">
            <select
              value={selectedBlockKind}
              onChange={(e) => {
                onSelectBlockKind(e.target.value as BlockKind);
                onSelectTool('block');
              }}
              className="h-6 w-24 px-1 text-[11px] bg-black border border-[#2a3444] rounded text-neutral-100 outline-none focus:border-sky-400"
            >
              {BLOCK_CATALOG.map((b) => (
                <option key={b.kind} value={b.kind}>
                  {b.label}
                </option>
              ))}
            </select>
            <span className="text-[10px] text-neutral-500">Símbolos de red</span>
          </div>
        </div>
        <div className={groupTitleCls}>Bloques</div>
      </div>

      {/* PROPERTIES (Propiedades) */}
      <div className={ribbonGroupCls}>
        <div className="flex items-center gap-1.5 h-[56px]">
          <button
            type="button"
            onClick={onMatchProperties}
            disabled={!hasSelectedEntity}
            title="Igualar propiedades desde el trazo seleccionado"
            className="flex flex-col items-center justify-center gap-1 px-1.5 h-[54px] rounded text-neutral-300 hover:bg-[#161e2b] disabled:opacity-30 cursor-pointer"
          >
            <Paintbrush className="w-4 h-4" />
            <span className="text-[10px] leading-none">Igualar</span>
          </button>

          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-1">
              {CAD_COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => onSelectColor(c.value)}
                  title={`Color: ${c.name}`}
                  className={`w-3.5 h-3.5 rounded-sm cursor-pointer ${
                    activeColor === c.value ? 'ring-1.5 ring-white scale-110' : 'opacity-75 hover:opacity-100'
                  }`}
                  style={{backgroundColor: c.value}}
                />
              ))}
            </div>
            <div className="flex items-center gap-1">
              <select
                value={activeLineWeight}
                onChange={(e) => onSelectLineWeight(Number(e.target.value))}
                title="Grosor de línea"
                className="h-5 px-1 text-[10px] bg-black border border-[#2a3444] rounded text-neutral-200 outline-none font-mono"
              >
                {LINE_WEIGHTS.map((w) => (
                  <option key={w} value={w}>
                    {w.toFixed(1)} px
                  </option>
                ))}
              </select>
              <select
                value={activeLineStyle}
                onChange={(e) => onSelectLineStyle(e.target.value as LineStyleType)}
                title="Tipo de línea"
                className="h-5 px-1 text-[10px] bg-black border border-[#2a3444] rounded text-neutral-200 outline-none"
              >
                {LINE_STYLES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
        <div className={groupTitleCls}>Propiedades</div>
      </div>

      {/* GROUPS & UTILITIES */}
      <div className={ribbonGroupCls}>
        <div className="grid grid-cols-1 gap-0.5 content-center h-[56px]">
          {modifyBtn('group', 'Agrupar', <Group className="w-3 h-3" />, !hasSelectedEntity)}
          {modifyBtn('ungroup', 'Desagrup.', <Ungroup className="w-3 h-3" />, !hasSelectedEntity)}
          <button
            type="button"
            onClick={onOpenCalculator}
            className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] text-neutral-300 hover:bg-[#161e2b] cursor-pointer whitespace-nowrap"
            title="Calculadora rápida Brazas ↔ Metros"
          >
            <Calculator className="w-3 h-3 text-sky-400" />
            <span>Calc.</span>
          </button>
        </div>
        <div className={groupTitleCls}>Grupos/Util.</div>
      </div>

      {/* CLIPBOARD (Portapapeles) */}
      <div className={ribbonGroupCls}>
        <div className="grid grid-cols-1 gap-0.5 content-center h-[56px]">
          {modifyBtn('clip_paste', 'Pegar', <ClipboardPaste className="w-3 h-3" />, !hasClipboard)}
          {modifyBtn('clip_copy', 'Copiar', <ClipboardCopy className="w-3 h-3" />, !hasSelectedEntity)}
          {modifyBtn('clip_cut', 'Cortar', <ClipboardX className="w-3 h-3" />, !hasSelectedEntity)}
        </div>
        <div className={groupTitleCls}>Portapapeles</div>
      </div>

      {/* VIEW & HISTORY */}
      <div className="flex flex-col justify-between h-full px-2 shrink-0">
        <div className="flex items-center gap-0.5 h-[56px]">
          {bigBtn('pan', 'Encuadrar', <Hand className="w-4 h-4" />, 'H')}
          <div className="grid grid-cols-2 gap-0.5">
            <button
              type="button"
              onClick={onZoomIn}
              title="Acercar"
              className="p-1.5 rounded text-neutral-300 hover:bg-[#161e2b] cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              title="Deshacer (Ctrl+Z)"
              className="p-1.5 rounded text-neutral-300 hover:bg-[#161e2b] disabled:opacity-30 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onZoomOut}
              title="Alejar"
              className="p-1.5 rounded text-neutral-300 hover:bg-[#161e2b] cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              title="Rehacer (Ctrl+Y)"
              className="p-1.5 rounded text-neutral-300 hover:bg-[#161e2b] disabled:opacity-30 cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>
          <button
            type="button"
            onClick={onFitView}
            title="Ajustar plano completo (F)"
            className="flex flex-col items-center justify-center gap-1 px-1.5 h-[54px] rounded text-neutral-300 hover:bg-[#161e2b] cursor-pointer"
          >
            <Maximize2 className="w-4 h-4" />
            <span className="text-[10px] leading-none">Ajustar</span>
          </button>
        </div>
        <div className={groupTitleCls}>Vista</div>
      </div>
    </div>
  );
};
