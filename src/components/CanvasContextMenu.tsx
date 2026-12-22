import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {
  Check,
  ClipboardCopy,
  ClipboardPaste,
  CornerUpLeft,
  Maximize2,
  MousePointer2,
  Scissors,
  Settings2,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import type {CadTool} from '../types/net';
import {
  AcadCopyIcon,
  AcadExplodeIcon,
  AcadExtendIcon,
  AcadHatchIcon,
  AcadMatchPropsIcon,
  AcadMirrorIcon,
  AcadMoveIcon,
  AcadOffsetIcon,
  AcadPanIcon,
  AcadRotateIcon,
  AcadScaleIcon,
  AcadStretchIcon,
  AcadZoomExtentsIcon,
} from './AutoCadIcons';

export interface ContextMenuState {
  x: number;
  y: number;
  inActiveCommand: boolean;
  canFinishCommand?: boolean;
  canClosePolyline?: boolean;
}

export type ContextMenuAction =
  | 'repeat_last'
  | 'finish_command'
  | 'close_polyline'
  | 'cancel_command'
  | 'cut'
  | 'copy'
  | 'copy_base'
  | 'paste'
  | 'delete'
  | 'move'
  | 'rotate'
  | 'mirror'
  | 'offset'
  | 'stretch'
  | 'extend'
  | 'scale_up'
  | 'scale_down'
  | 'explode'
  | 'hatch'
  | 'match_props'
  | 'group'
  | 'ungroup'
  | 'bring_front'
  | 'send_back'
  | 'select_all'
  | 'deselect'
  | 'pan'
  | 'zoom_extents'
  | 'properties'
  | 'settings';

interface CanvasContextMenuProps {
  menu: ContextMenuState;
  lastTool: CadTool | null;
  hasSelection: boolean;
  selectedCount: number;
  hasClipboard: boolean;
  readOnly?: boolean;
  onAction: (action: ContextMenuAction) => void;
  onClose: () => void;
}

const TOOL_NAMES: Partial<Record<CadTool, string>> = {
  line: 'Línea',
  polyline: 'Polilínea',
  circle: 'Círculo',
  arc: 'Arco',
  rect: 'Rectángulo',
  polygon: 'Polígono',
  ellipse: 'Elipse',
  hatch: 'Sombreado',
  region: 'Región',
  text: 'Texto',
  mtext: 'Texto múltiple',
  dimension: 'Cota',
  leader: 'Directriz',
  table: 'Tabla',
  measure: 'Distancia',
  area: 'Área',
  move: 'Desplazar',
  copy: 'Copiar',
  rotate: 'Rotar',
  mirror: 'Simetría',
  offset: 'Desfase',
  stretch: 'Estirar',
  extend: 'Alargar',
  trim: 'Recortar',
  chamfer: 'Chaflán',
  fillet: 'Empalme',
  break: 'Separar',
  erase: 'Borrar',
  zoom_window: 'Zoom ventana',
};

export const CanvasContextMenu: React.FC<CanvasContextMenuProps> = ({
  menu,
  lastTool,
  hasSelection,
  selectedCount,
  hasClipboard,
  readOnly = false,
  onAction,
  onClose,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({left: menu.x, top: menu.y});

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pad = 8;
    const left = Math.min(menu.x, window.innerWidth - rect.width - pad);
    const top = Math.min(menu.y, window.innerHeight - rect.height - pad);
    setPos({left: Math.max(pad, left), top: Math.max(pad, top)});
  }, [menu.x, menu.y]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const item = (
    action: ContextMenuAction,
    label: string,
    icon: React.ReactNode,
    opts?: {shortcut?: string; disabled?: boolean; danger?: boolean; accent?: boolean}
  ) => (
    <button
      key={action}
      type="button"
      disabled={opts?.disabled}
      onClick={() => {
        onAction(action);
        onClose();
      }}
      className={`w-full px-2.5 py-1.5 text-left text-[11.5px] flex items-center justify-between gap-4 transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
        opts?.danger
          ? 'text-red-300 hover:bg-red-500/20'
          : opts?.accent
            ? 'text-sky-300 hover:bg-sky-500/15 font-medium'
            : 'text-neutral-200 hover:bg-[#192230]'
      }`}
    >
      <span className="flex items-center gap-2 min-w-0">
        <span className="w-4 h-4 flex items-center justify-center shrink-0">{icon}</span>
        <span className="truncate">{label}</span>
      </span>
      {opts?.shortcut && (
        <span className="text-[10px] font-mono text-neutral-500 shrink-0">{opts.shortcut}</span>
      )}
    </button>
  );

  const divider = (key: string) => (
    <div key={key} className="my-1 border-t border-[#1e2736]" />
  );

  if (menu.inActiveCommand) {
    return (
      <div
        ref={ref}
        style={{left: pos.left, top: pos.top}}
        onContextMenu={(e) => e.preventDefault()}
        className="fixed z-[60] w-56 bg-[#0b1017] border border-[#2b3749] rounded-md shadow-2xl py-1 select-none print:hidden"
      >
        <div className="px-2.5 py-1 text-[10px] uppercase tracking-wider text-sky-400/90 font-semibold border-b border-[#1c2533] mb-1">
          Comando activo
        </div>
        {menu.canFinishCommand &&
          item('finish_command', 'Finalizar / Confirmar', <Check className="w-3.5 h-3.5 text-emerald-400" />, {
            shortcut: 'Enter',
            accent: true,
          })}
        {menu.canClosePolyline &&
          item('close_polyline', 'Cerrar polilínea', <Maximize2 className="w-3.5 h-3.5 text-sky-400" />, {
            shortcut: 'C',
          })}
        {item('cancel_command', 'Cancelar comando', <X className="w-3.5 h-3.5 text-amber-400" />, {
          shortcut: 'Esc',
        })}
        {divider('cmd-1')}
        {item('pan', 'Encuadre', <AcadPanIcon className="w-3.5 h-3.5" />, {shortcut: 'H'})}
        {item('zoom_extents', 'Zoom extensión', <AcadZoomExtentsIcon className="w-3.5 h-3.5" />, {shortcut: 'F'})}
        {divider('cmd-2')}
        {item('settings', 'Opciones...', <Settings2 className="w-3.5 h-3.5 text-neutral-400" />, {shortcut: 'OP'})}
      </div>
    );
  }

  return (
    <div
      ref={ref}
      style={{left: pos.left, top: pos.top}}
      onContextMenu={(e) => e.preventDefault()}
      className="fixed z-[60] w-60 max-h-[82vh] overflow-y-auto bg-[#0b1017] border border-[#2b3749] rounded-md shadow-2xl py-1 select-none print:hidden"
    >
      {lastTool && TOOL_NAMES[lastTool] && (
        <>
          {item(
            'repeat_last',
            `Repetir ${TOOL_NAMES[lastTool]}`,
            <CornerUpLeft className="w-3.5 h-3.5 text-sky-400" />,
            {accent: true, disabled: readOnly}
          )}
          {divider('d-rep')}
        </>
      )}

      {/* Clipboard */}
      {item('cut', 'Cortar', <Scissors className="w-3.5 h-3.5 text-neutral-300" />, {
        shortcut: 'Ctrl+X',
        disabled: readOnly || !hasSelection,
      })}
      {item('copy', 'Copiar', <ClipboardCopy className="w-3.5 h-3.5 text-neutral-300" />, {
        shortcut: 'Ctrl+C',
        disabled: !hasSelection,
      })}
      {item('copy_base', 'Copiar con punto base', <AcadCopyIcon className="w-3.5 h-3.5" />, {
        shortcut: 'CO',
        disabled: readOnly || !hasSelection,
      })}
      {item('paste', 'Pegar', <ClipboardPaste className="w-3.5 h-3.5 text-neutral-300" />, {
        shortcut: 'Ctrl+V',
        disabled: readOnly || !hasClipboard,
      })}
      {divider('d-clip')}

      {/* Modify commands */}
      {item('move', 'Desplazar / Mover', <AcadMoveIcon className="w-3.5 h-3.5" />, {
        shortcut: 'D',
        disabled: readOnly,
      })}
      {item('rotate', 'Rotar', <AcadRotateIcon className="w-3.5 h-3.5" />, {
        shortcut: 'GI',
        disabled: readOnly,
      })}
      {item('mirror', 'Simetría / Espejo', <AcadMirrorIcon className="w-3.5 h-3.5" />, {
        shortcut: 'SI',
        disabled: readOnly,
      })}
      {item('offset', 'Desfase (selección en recuadro)', <AcadOffsetIcon className="w-3.5 h-3.5" />, {
        shortcut: 'EQ',
        disabled: readOnly,
      })}
      {item('stretch', 'Estirar / Alargar', <AcadStretchIcon className="w-3.5 h-3.5" />, {
        shortcut: 'EI',
        disabled: readOnly,
      })}
      {item('extend', 'Extender hasta intersección', <AcadExtendIcon className="w-3.5 h-3.5" />, {
        shortcut: 'AL',
        disabled: readOnly,
      })}
      {item('scale_up', 'Escalar +20%', <AcadScaleIcon className="w-3.5 h-3.5" />, {
        disabled: readOnly || !hasSelection,
      })}
      {item('scale_down', 'Escalar −15%', <AcadScaleIcon className="w-3.5 h-3.5" />, {
        disabled: readOnly || !hasSelection,
      })}
      {item('explode', 'Descomponer en líneas', <AcadExplodeIcon className="w-3.5 h-3.5" />, {
        shortcut: 'DP',
        disabled: readOnly || !hasSelection,
      })}
      {item('hatch', 'Achurar / Sombrear área cerrada', <AcadHatchIcon className="w-3.5 h-3.5" />, {
        shortcut: 'SMB',
        disabled: readOnly,
      })}
      {item('match_props', 'Igualar propiedades', <AcadMatchPropsIcon className="w-3.5 h-3.5" />, {
        shortcut: 'IP',
        disabled: readOnly || !hasSelection,
      })}
      {divider('d-mod')}

      {/* Arrange & Group */}
      {item('bring_front', 'Traer al frente', <MousePointer2 className="w-3.5 h-3.5 text-neutral-400" />, {
        disabled: readOnly || !hasSelection,
      })}
      {item('send_back', 'Enviar al fondo', <MousePointer2 className="w-3.5 h-3.5 text-neutral-400" />, {
        disabled: readOnly || !hasSelection,
      })}
      {selectedCount > 1 &&
        item('group', 'Agrupar selección', <Check className="w-3.5 h-3.5 text-emerald-400" />, {
          disabled: readOnly,
        })}
      {hasSelection &&
        item('ungroup', 'Desagrupar', <X className="w-3.5 h-3.5 text-neutral-400" />, {
          disabled: readOnly,
        })}
      {divider('d-sel')}

      {/* Selection & View */}
      {item('select_all', 'Seleccionar todo', <MousePointer2 className="w-3.5 h-3.5 text-sky-400" />, {
        shortcut: 'Ctrl+A',
      })}
      {hasSelection &&
        item('deselect', 'Deseleccionar', <X className="w-3.5 h-3.5 text-neutral-400" />, {
          shortcut: 'Esc',
        })}
      {item('pan', 'Encuadre', <AcadPanIcon className="w-3.5 h-3.5" />, {shortcut: 'H'})}
      {item('zoom_extents', 'Zoom extensión', <AcadZoomExtentsIcon className="w-3.5 h-3.5" />, {
        shortcut: 'F',
      })}
      {divider('d-del')}

      {item('delete', hasSelection ? `Eliminar (${selectedCount})` : 'Eliminar', <Trash2 className="w-3.5 h-3.5" />, {
        shortcut: 'Supr',
        disabled: readOnly || !hasSelection,
        danger: true,
      })}
      {item('properties', 'Propiedades', <SlidersHorizontal className="w-3.5 h-3.5 text-sky-400" />, {
        shortcut: 'PROP',
      })}
      {item('settings', 'Opciones...', <Settings2 className="w-3.5 h-3.5 text-neutral-300" />, {
        shortcut: 'OP',
      })}
    </div>
  );
};
