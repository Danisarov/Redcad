import React, {useEffect, useMemo, useRef, useState} from 'react';
import {ChevronDown, ChevronUp, Terminal, X} from 'lucide-react';

export interface CommandEntry {
  id: number;
  text: string;
  kind: 'cmd' | 'info' | 'error';
  timestamp: string;
}

export interface CommandDef {
  cmd: string;
  aliases: string[];
  desc: string;
}

export const AUTOCAD_COMMANDS: CommandDef[] = [
  {cmd: 'LINEA', aliases: ['L', 'LINE'], desc: 'Dibujar segmentos de línea recta'},
  {cmd: 'POLILINEA', aliases: ['PL', 'PLINE'], desc: 'Dibujar polilínea continua 2D'},
  {cmd: 'RECTANG', aliases: ['REC', 'RECT', 'RECTANGLE'], desc: 'Dibujar rectángulo'},
  {cmd: 'CIRCULO', aliases: ['C', 'CIRCLE'], desc: 'Dibujar círculo'},
  {cmd: 'ARCO', aliases: ['A', 'ARC'], desc: 'Dibujar arco de 3 puntos'},
  {cmd: 'POLIGONO', aliases: ['POL', 'POLYGON'], desc: 'Dibujar polígono regular'},
  {cmd: 'ELIPSE', aliases: ['EL', 'ELLIPSE'], desc: 'Dibujar elipse'},
  {cmd: 'SOMBREADO', aliases: ['SMB', 'HATCH', 'BHATCH', 'H'], desc: 'Relleno / achurado en forma cerrada'},
  {cmd: 'REGION', aliases: ['REG'], desc: 'Crear región cerrada desde líneas'},
  {cmd: 'TEXTO', aliases: ['T', 'TEXT', 'DT'], desc: 'Texto simple en el lienzo'},
  {cmd: 'TXM', aliases: ['MTEXT', 'MT', 'TEXTOMULT'], desc: 'Texto de líneas múltiples'},
  {cmd: 'COTA', aliases: ['DIM', 'DLI', 'DAL', 'ACOTAR'], desc: 'Acotar trazo o distancia'},
  {cmd: 'DIRECTRIZ', aliases: ['DIR', 'LEADER', 'LE'], desc: 'Crear nota con flecha'},
  {cmd: 'TABLA', aliases: ['TB', 'TABLE'], desc: 'Insertar tabla técnica'},
  {cmd: 'BLOQUE', aliases: ['IN', 'INSERT', 'BQ'], desc: 'Insertar símbolo / bloque'},
  {cmd: 'SELECCIONAR', aliases: ['V', 'SEL', 'SELECT'], desc: 'Modo selección'},
  {cmd: 'SELECCIONARTODO', aliases: ['SA', 'SELECTALL', 'TODO'], desc: 'Seleccionar todos los objetos'},
  {cmd: 'BORRAR', aliases: ['B', 'ERASE', 'E', 'SUPR'], desc: 'Borrar objetos'},
  {cmd: 'DESPLAZA', aliases: ['D', 'M', 'MOVE', 'MOVER'], desc: 'Desplazar / mover objetos'},
  {cmd: 'COPIA', aliases: ['CO', 'CP', 'COPY', 'COPIAR'], desc: 'Copiar objetos con punto base'},
  {cmd: 'DESFASE', aliases: ['EQ', 'O', 'OFFSET'], desc: 'Equidistancia / desfase'},
  {cmd: 'ROTA', aliases: ['GI', 'RO', 'ROTATE', 'ROTAR'], desc: 'Rotar objetos según el mouse'},
  {cmd: 'SIMETRIA', aliases: ['SI', 'MI', 'MIRROR', 'ESPEJO'], desc: 'Reflejo espejo con eje'},
  {cmd: 'ESTIRA', aliases: ['EI', 'S', 'STRETCH', 'ESTIRAR'], desc: 'Estirar línea sobre su eje'},
  {cmd: 'ALARGA', aliases: ['AL', 'EX', 'EXTEND', 'ALARGAR'], desc: 'Alargar hasta intersección'},
  {cmd: 'RECORTA', aliases: ['RR', 'TR', 'TRIM', 'RECORTAR'], desc: 'Recortar en cruce o recuadro'},
  {cmd: 'CHAFLAN', aliases: ['CHA', 'CHAMFER'], desc: 'Chaflán de esquina'},
  {cmd: 'EMPALME', aliases: ['MP', 'F', 'FILLET'], desc: 'Empalme redondeado'},
  {cmd: 'SEPARAR', aliases: ['BR', 'BREAK'], desc: 'Separar objeto en un punto'},
  {cmd: 'DESCOMP', aliases: ['DP', 'X', 'EXPLODE'], desc: 'Descomponer polilínea/bloque'},
  {cmd: 'ESCALA+', aliases: ['ES', 'SC', 'SCALE', 'ESCALA'], desc: 'Aumentar escala +20%'},
  {cmd: 'ESCALA-', aliases: ['ES-', 'SC-'], desc: 'Reducir escala -15%'},
  {cmd: 'MATRIZ', aliases: ['MA', 'AR', 'ARRAY'], desc: 'Matriz lineal 3×1'},
  {cmd: 'IGUALAR', aliases: ['IP', 'MATCHPROP'], desc: 'Igualar propiedades'},
  {cmd: 'DIST', aliases: ['DI', 'DISTANCIA'], desc: 'Medir distancia y ángulo'},
  {cmd: 'AREA', aliases: ['AA'], desc: 'Medir área y perímetro'},
  {cmd: 'LIST', aliases: ['LI', 'LISTAR'], desc: 'Listar propiedades de la selección'},
  {cmd: 'ZOOMEXT', aliases: ['ZE', 'ZOOM', 'Z'], desc: 'Zoom extensión (ajustar todo)'},
  {cmd: 'ZOOMVENT', aliases: ['ZW', 'ZV'], desc: 'Zoom ventana'},
  {cmd: 'ENCUADRE', aliases: ['P', 'PAN', 'ENC'], desc: 'Mover vista (Encuadre)'},
  {cmd: 'CAPAS', aliases: ['LA', 'LAYER', 'CAPA'], desc: 'Administrador de capas'},
  {cmd: 'PROPIEDADES', aliases: ['PR', 'PROP', 'PROPERTIES', 'CH'], desc: 'Mostrar/ocultar Propiedades (Ctrl+1)'},
  {cmd: 'OPCIONES', aliases: ['OP', 'OPTIONS', 'CONFIG'], desc: 'Opciones de AutoCAD'},
  {cmd: 'CALCULADORA', aliases: ['CAL', 'QC', 'QUICKCALC'], desc: 'Calculadora geométrica CAD'},
  {cmd: 'PLOTEAR', aliases: ['PLOT', 'PRINT', 'IMPRIMIR'], desc: 'Trazar / plotear plano (Ctrl+P)'},
  {cmd: 'EXPORTDXF', aliases: ['DXFOUT', 'DXF'], desc: 'Exportar plano en formato .DXF'},
  {cmd: 'EXPORTPDF', aliases: ['PDFOUT', 'PDF'], desc: 'Exportar plano a PDF vectorial'},
  {cmd: 'DESHACER', aliases: ['U', 'UNDO'], desc: 'Deshacer última acción (Ctrl+Z)'},
  {cmd: 'REHACER', aliases: ['REDO'], desc: 'Rehacer acción (Ctrl+Y)'},
  {cmd: 'GUARDAR', aliases: ['SAVE', 'QSAVE', 'QS'], desc: 'Guardar plano actual (Ctrl+S)'},
  {cmd: 'NUEVO', aliases: ['NEW', 'QNEW'], desc: 'Crear nuevo dibujo limpio'},
  {cmd: 'MODELO', aliases: ['MODEL'], desc: 'Cambiar a Espacio Modelo'},
  {cmd: 'PRESENTACION', aliases: ['LAYOUT', 'HOJA'], desc: 'Crear nueva hoja de Presentación'},
  {cmd: 'ESTUDIO3D', aliases: ['3D', '3DORBIT'], desc: 'Abrir Estudio 3D'},
  {cmd: 'REJILLA', aliases: ['GRID', 'F7'], desc: 'Mostrar/ocultar rejilla'},
  {cmd: 'ORTO', aliases: ['ORTHO', 'F8'], desc: 'Activar/desactivar modo ortogonal'},
  {cmd: 'OSNAP', aliases: ['OS', 'F9'], desc: 'Activar/desactivar referencia a objetos'},
  {cmd: 'ISODRAFT', aliases: ['ISO', 'F5'], desc: 'Cambiar plano isométrico'},
  {cmd: 'LWT', aliases: ['ESPESOR'], desc: 'Mostrar/ocultar espesores de línea'},
  {cmd: 'AYUDA', aliases: ['HELP', '?'], desc: 'Mostrar tutorial de funciones'},
];

interface CommandLineProps {
  history: CommandEntry[];
  expanded: boolean;
  onToggleExpanded: () => void;
  onExecute: (rawInput: string) => void;
  activePrompt?: string;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}

export const CommandLine: React.FC<CommandLineProps> = ({
  history,
  expanded,
  onToggleExpanded,
  onExecute,
  activePrompt,
  inputRef: externalRef,
}) => {
  const internalRef = useRef<HTMLInputElement>(null);
  const inputRef = externalRef ?? internalRef;
  const logEndRef = useRef<HTMLDivElement>(null);
  const [value, setValue] = useState('');
  const [cmdHistory, setCmdHistory] = useState<string[]>([]);
  const [histCursor, setHistCursor] = useState<number>(-1);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (expanded) {
      logEndRef.current?.scrollIntoView({behavior: 'smooth'});
    }
  }, [history, expanded]);

  const suggestions = useMemo(() => {
    const q = value.trim().toUpperCase();
    if (!q || q.includes(',') || q.startsWith('@')) return [];
    const exactOrPrefix = AUTOCAD_COMMANDS.filter(
      (c) =>
        c.cmd.startsWith(q) ||
        c.aliases.some((a) => a.startsWith(q))
    );
    const contains =
      exactOrPrefix.length < 6
        ? AUTOCAD_COMMANDS.filter(
            (c) =>
              !exactOrPrefix.includes(c) &&
              (c.cmd.includes(q) || c.desc.toUpperCase().includes(q))
          )
        : [];
    return [...exactOrPrefix, ...contains].slice(0, 7);
  }, [value]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [value]);

  const submit = (raw: string) => {
    const trimmed = raw.trim();
    if (trimmed) {
      setCmdHistory((prev) => [trimmed, ...prev.filter((x) => x !== trimmed)].slice(0, 40));
    }
    setHistCursor(-1);
    setValue('');
    onExecute(trimmed);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (suggestions.length > 0 && e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIdx((i) => (i + 1) % suggestions.length);
      return;
    }
    if (suggestions.length > 0 && e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIdx((i) => (i - 1 + suggestions.length) % suggestions.length);
      return;
    }
    if (suggestions.length > 0 && e.key === 'Tab') {
      e.preventDefault();
      setValue(suggestions[selectedIdx].cmd);
      return;
    }
    if (e.key === 'ArrowUp' && suggestions.length === 0 && cmdHistory.length > 0) {
      e.preventDefault();
      const next = Math.min(cmdHistory.length - 1, histCursor + 1);
      setHistCursor(next);
      setValue(cmdHistory[next]);
      return;
    }
    if (e.key === 'ArrowDown' && suggestions.length === 0 && histCursor >= 0) {
      e.preventDefault();
      const next = histCursor - 1;
      setHistCursor(next);
      setValue(next >= 0 ? cmdHistory[next] : '');
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (suggestions.length > 0 && value.trim() && !value.includes(',')) {
        const q = value.trim().toUpperCase();
        const exact = AUTOCAD_COMMANDS.find(
          (c) => c.cmd === q || c.aliases.includes(q)
        );
        submit(exact ? exact.cmd : suggestions[selectedIdx].cmd);
      } else {
        submit(value);
      }
      return;
    }
    if (e.key === 'Escape') {
      setValue('');
      setHistCursor(-1);
      inputRef.current?.blur();
    }
  };

  const lastEntry = history[history.length - 1];

  return (
    <div className="relative shrink-0 bg-[#080b10] border-t border-[#1d2532] select-none print:hidden z-30">
      {/* Expanded AutoCAD Text History Window (F2) */}
      {expanded && (
        <div className="h-36 bg-[#05080d] border-b border-[#253144] flex flex-col font-mono text-[11px]">
          <div className="flex items-center justify-between px-3 py-1 bg-[#0c121b] border-b border-[#1d2635] text-[10.5px] text-neutral-300 shrink-0">
            <span className="flex items-center gap-1.5 font-sans font-medium">
              <Terminal className="w-3 h-3 text-sky-400" />
              Ventana de texto / historial de comandos (F2)
            </span>
            <button
              type="button"
              onClick={onToggleExpanded}
              className="p-0.5 text-neutral-400 hover:text-white cursor-pointer"
              title="Cerrar historial (F2)"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-3 py-1.5 space-y-0.5 select-text">
            {history.length === 0 ? (
              <div className="text-neutral-500">
                Escribe un comando (ej: LINEA, L, C, EQ, DI, LI, LA, PLOT) o coordenadas (10,5 / @5,0 / @10&lt;45).
              </div>
            ) : (
              history.map((item) => (
                <div
                  key={item.id}
                  className={
                    item.kind === 'error'
                      ? 'text-red-300'
                      : item.kind === 'cmd'
                        ? 'text-sky-300'
                        : 'text-neutral-300'
                  }
                >
                  <span className="text-neutral-600 mr-2 text-[10px]">{item.timestamp}</span>
                  {item.text}
                </div>
              ))
            )}
            <div ref={logEndRef} />
          </div>
        </div>
      )}

      {/* Autocomplete popup */}
      {focused && suggestions.length > 0 && (
        <div className="absolute bottom-full left-8 mb-0.5 w-[360px] max-w-[90vw] bg-[#0c111a] border border-[#2d3b52] rounded shadow-2xl overflow-hidden z-50 font-mono text-[11px]">
          {suggestions.map((s, idx) => (
            <button
              key={s.cmd}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                submit(s.cmd);
              }}
              className={`w-full px-2.5 py-1 flex items-center justify-between gap-2 text-left cursor-pointer ${
                idx === selectedIdx
                  ? 'bg-sky-500/25 text-white'
                  : 'text-neutral-300 hover:bg-[#141d2b]'
              }`}
            >
              <span className="flex items-center gap-2 shrink-0">
                <strong className="text-sky-300">{s.cmd}</strong>
                <span className="text-[10px] text-neutral-500">
                  ({s.aliases.slice(0, 2).join(', ')})
                </span>
              </span>
              <span className="text-[10px] font-sans text-neutral-400 truncate">
                {s.desc}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Main docked AutoCAD Command Line input bar */}
      <div className="h-7 flex items-center gap-2 px-2 font-mono text-[11px]">
        <button
          type="button"
          onClick={onToggleExpanded}
          title={expanded ? 'Contraer historial (F2)' : 'Expandir historial de comandos (F2)'}
          className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#111824] hover:bg-[#192334] border border-[#243044] text-neutral-300 cursor-pointer shrink-0"
        >
          <Terminal className="w-3 h-3 text-sky-400" />
          {expanded ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
        </button>

        <span className="text-sky-300 font-semibold shrink-0 whitespace-nowrap">
          {activePrompt ? `${activePrompt}:` : 'Comando:'}
        </span>

        <input
          ref={inputRef}
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 120)}
          onKeyDown={handleKeyDown}
          spellCheck={false}
          autoComplete="off"
          placeholder="Escribe un comando (L, C, EQ, DI, LI, LA, PLOT) o x,y / @dx,dy / @d<ang"
          className="flex-1 min-w-0 bg-transparent text-neutral-100 placeholder:text-neutral-600 outline-none text-[11px]"
        />

        {!expanded && lastEntry && (
          <span
            onClick={onToggleExpanded}
            title="Clic para abrir el historial completo (F2)"
            className={`hidden md:inline max-w-[36%] truncate text-[10.5px] cursor-pointer px-2 py-0.5 rounded bg-[#0d131d] border border-[#1d2636] ${
              lastEntry.kind === 'error'
                ? 'text-red-300'
                : lastEntry.kind === 'cmd'
                  ? 'text-sky-300'
                  : 'text-neutral-400'
            }`}
          >
            {lastEntry.text}
          </span>
        )}
      </div>
    </div>
  );
};
