import React, {useMemo, useState} from 'react';
import {
  BookOpen,
  FileUp,
  Grid3X3,
  Layers,
  MousePointerClick,
  Printer,
  Ruler,
  Search,
  Sparkles,
  Type,
  X,
} from 'lucide-react';
import {
  AcadArcIcon,
  AcadAreaIcon,
  AcadArrayIcon,
  AcadBreakIcon,
  AcadChamferIcon,
  AcadCircleIcon,
  AcadCopyIcon,
  AcadDistanceIcon,
  AcadEditHatchIcon,
  AcadEditTextIcon,
  AcadEllipseIcon,
  AcadEraseIcon,
  AcadExplodeIcon,
  AcadExtendIcon,
  AcadFilletIcon,
  AcadHatchIcon,
  AcadLineIcon,
  AcadMTextIcon,
  AcadMatchPropsIcon,
  AcadMirrorIcon,
  AcadMoveIcon,
  AcadOffsetIcon,
  AcadPanIcon,
  AcadPolygonIcon,
  AcadPolylineIcon,
  AcadPropertiesIcon,
  AcadRectIcon,
  AcadRegionIcon,
  AcadRotateIcon,
  AcadScaleIcon,
  AcadStretchIcon,
  AcadTextSimpleIcon,
  AcadTrimIcon,
  AcadZoomExtentsIcon,
  AcadZoomWindowIcon,
} from './AutoCadIcons';

interface TutorialModalProps {
  onClose: () => void;
}

type TutorialCategory =
  | 'todos'
  | 'dibujo'
  | 'modificar'
  | 'texto'
  | 'pdf'
  | 'medidas'
  | 'redes'
  | 'ploteo';

interface CommandEntry {
  category: Exclude<TutorialCategory, 'todos'>;
  name: string;
  shortcut: string;
  description: string;
  tip: string;
  icon: React.ReactNode;
}

const COMMANDS: CommandEntry[] = [
  {category: 'dibujo', name: 'Línea', shortcut: 'L', description: 'Dibuja segmentos rectos encadenados punto por punto.', tip: 'Escribe un número y presiona Enter para definir el largo exacto en la unidad activa (m, cm, mm o Bz).', icon: <AcadLineIcon />},
  {category: 'dibujo', name: 'Polilínea', shortcut: 'PL', description: 'Crea trazos continuos 2D editables como una sola figura.', tip: 'Pulsa C o haz clic en el vértice inicial para cerrar. Pulsa U para deshacer el último tramo.', icon: <AcadPolylineIcon />},
  {category: 'dibujo', name: 'Rectángulo', shortcut: 'REC', description: 'Dibuja rectángulos desde dos esquinas opuestas.', tip: 'Se puede rellenar, achurar, escalar y descomponer en 4 líneas.', icon: <AcadRectIcon />},
  {category: 'dibujo', name: 'Polígono', shortcut: 'POL', description: 'Crea polígonos regulares desde el centro al radio.', tip: 'Perfecto para figuras geométricas cerradas con achurado.', icon: <AcadPolygonIcon />},
  {category: 'dibujo', name: 'Círculo', shortcut: 'C', description: 'Crea círculos por centro y punto de radio.', tip: 'Al seleccionarlo verás su Radio, Diámetro, Perímetro y Área abajo.', icon: <AcadCircleIcon />},
  {category: 'dibujo', name: 'Elipse', shortcut: 'EL', description: 'Dibuja elipses u óvalos ajustando ancho y alto.', tip: 'Permite achurado interior con un solo clic.', icon: <AcadEllipseIcon />},
  {category: 'dibujo', name: 'Arco', shortcut: 'A', description: 'Traza arcos con punto inicial, final y curvatura.', tip: 'Puedes ajustar punto de inicio/fin con OSNAP (Punto final, medio, intersección).', icon: <AcadArcIcon />},
  {category: 'dibujo', name: 'Región', shortcut: 'REG', description: 'Convierte líneas conectadas en una polilínea cerrada editable.', tip: 'Haz clic sobre una línea de un contorno cerrado para unirlo y poder medir su área o achurarlo.', icon: <AcadRegionIcon />},
  {category: 'dibujo', name: 'Sombreado (Achurado)', shortcut: 'SMB', description: 'Rellena cualquier figura cerrada (círculo, rectángulo, polígono, polilínea o área delimitada por líneas).', tip: 'Haz clic dentro de la figura cerrada o arrastra un rectángulo en el lienzo.', icon: <AcadHatchIcon />},
  {category: 'modificar', name: 'Borrar', shortcut: 'B / Supr', description: 'Elimina objetos por clic individual o por recuadro de selección.', tip: 'También puedes presionar Supr / Delete con cualquier selección activa. Escape solo deselecciona.', icon: <AcadEraseIcon />},
  {category: 'modificar', name: 'Desplazar (Mover)', shortcut: 'D', description: 'Mueve elementos seleccionados arrastrando con el botón izquierdo.', tip: 'También funciona arrastrando directamente con la herramienta Seleccionar.', icon: <AcadMoveIcon />},
  {category: 'modificar', name: 'Copiar objeto', shortcut: 'CO', description: 'Duplica desde el punto base que elijas hacia uno o varios destinos.', tip: '1) Selecciona objeto(s) → 2) Clic punto base → 3) Clic en cada destino. Esc para terminar.', icon: <AcadCopyIcon />},
  {category: 'modificar', name: 'Rotar', shortcut: 'GI', description: 'Gira objetos en tiempo real siguiendo la dirección del mouse.', tip: '1) Selecciona → 2) Clic pivote → 3) Mueve el mouse o escribe un ángulo + Enter → 4) Clic para fijar.', icon: <AcadRotateIcon />},
  {category: 'modificar', name: 'Simetría (Espejo)', shortcut: 'SI', description: 'Crea el reflejo exacto cruzando una línea de eje dinámica.', tip: 'Marca 2 puntos del eje y elige en la barra superior si deseas mantener o borrar los originales.', icon: <AcadMirrorIcon />},
  {category: 'modificar', name: 'Equidistancia (Desfase)', shortcut: 'EQ', description: 'Genera una copia paralela a la distancia exacta que indiques.', tip: '1) Escribe la distancia en la barra superior → 2) Clic en la línea/figura → 3) Mueve al lado deseado → Clic.', icon: <AcadOffsetIcon />},
  {category: 'modificar', name: 'Alargar', shortcut: 'AL', description: 'Extiende solo el largo de la línea hasta intersectar otra línea (SIN rotarla).', tip: 'Acerca el cursor al extremo que quieres alargar; verás la proyección verde hasta la intersección.', icon: <AcadExtendIcon />},
  {category: 'modificar', name: 'Estirar', shortcut: 'EI', description: 'Estira una línea a lo largo de su propio eje manteniendo su ángulo intacto.', tip: 'Arrastra el extremo de la línea; se bloquea al eje original para nunca rotarla.', icon: <AcadStretchIcon />},
  {category: 'modificar', name: 'Recortar', shortcut: 'RR', description: 'Corta el tramo de una línea en la intersección con otra geometría.', tip: 'Haz clic exactamente sobre la parte que quieres eliminar.', icon: <AcadTrimIcon />},
  {category: 'modificar', name: 'Chaflán', shortcut: 'CHA', description: 'Bisela esquinas de rectángulos o figuras.', tip: 'Haz clic sobre la figura para aplicar chaflán.', icon: <AcadChamferIcon />},
  {category: 'modificar', name: 'Empalme', shortcut: 'MP', description: 'Redondea esquinas y limpia uniones.', tip: 'Cada clic incrementa el radio de redondeo.', icon: <AcadFilletIcon />},
  {category: 'modificar', name: 'Separar', shortcut: 'SEP', description: 'Divide una línea o polilínea en dos tramos independientes.', tip: 'Haz clic sobre el punto exacto donde deseas partir la línea.', icon: <AcadBreakIcon />},
  {category: 'modificar', name: 'Descomponer', shortcut: 'DP', description: 'Convierte rectángulos, polígonos o polilíneas en líneas individuales editables.', tip: 'Ideal para editar o borrar solo un lado de un cuadro o plantilla.', icon: <AcadExplodeIcon />},
  {category: 'modificar', name: 'Escalar', shortcut: 'ES', description: 'Agranda o reduce objetos manteniendo su proporción.', tip: 'Usa Escalar+ / Escalar− con uno o más objetos seleccionados.', icon: <AcadScaleIcon />},
  {category: 'modificar', name: 'Matriz', shortcut: 'MA', description: 'Crea copias múltiples en fila con separación uniforme.', tip: 'Selecciona un objeto y presiona Matriz.', icon: <AcadArrayIcon />},
  {category: 'texto', name: 'Texto simple', shortcut: 'T', description: 'Haz clic en el lienzo y escribe directamente sobre el plano como en AutoCAD.', tip: 'Enter confirma, Esc cancela. Doble clic sobre cualquier texto existente para editarlo en el mismo lugar.', icon: <AcadTextSimpleIcon />},
  {category: 'texto', name: 'Texto múltiple', shortcut: 'TXM', description: 'Crea bloques de varias líneas directamente en el plano.', tip: 'Pulsa Enter para saltar de línea y Ctrl+Enter (o el botón ✓) para guardar.', icon: <AcadMTextIcon />},
  {category: 'texto', name: 'Editar texto', shortcut: 'Doble clic', description: 'Modifica fuente, tamaño, color, negrita, cursiva y subrayado arriba/abajo.', tip: 'También puedes editar todo desde la pestaña Propiedades del panel derecho.', icon: <AcadEditTextIcon />},
  {category: 'texto', name: 'Editar sombreado', shortcut: 'EB', description: 'Cambia patrón de trama, escala, ángulo, opacidad y color del achurado.', tip: 'Selecciona un achurado y ajusta sus parámetros en Propiedades.', icon: <AcadEditHatchIcon />},
  {category: 'texto', name: 'Propiedades', shortcut: 'PROP', description: 'Muestra y edita color (código ACI/HEX), espesor, tipo de línea, largo y relleno.', tip: 'Usa Igualar Propiedades (IP) para copiar el estilo de un objeto a los siguientes trazos.', icon: <AcadPropertiesIcon />},
  {category: 'texto', name: 'Igualar propiedades', shortcut: 'IP', description: 'Copia color, espesor, tipo de línea y trama del objeto seleccionado.', tip: 'Muy útil para unificar capas y trazos rápidamente.', icon: <AcadMatchPropsIcon />},
  {category: 'medidas', name: 'Distancia / Largo', shortcut: 'DI', description: 'Mide distancia y ángulo exacto entre dos puntos.', tip: 'El panel inferior muestra siempre Distancia, Área, Radio, Diámetro y Ángulo en tiempo real.', icon: <AcadDistanceIcon />},
  {category: 'medidas', name: 'Área', shortcut: 'AREA', description: 'Calcula área y perímetro marcando los vértices de un polígono.', tip: 'Cierra haciendo clic cerca del inicio o presionando Enter / clic derecho.', icon: <AcadAreaIcon />},
  {category: 'medidas', name: 'Zoom / Encuadre', shortcut: 'Z / H', description: 'Zoom con rueda del mouse, Zoom ventana o Zoom extender (F).', tip: 'Mantén Espacio o botón central del mouse para arrastrar el plano.', icon: <AcadZoomExtentsIcon />},
  {category: 'medidas', name: 'Zoom ventana', shortcut: 'ZW', description: 'Encuadra exactamente el área que marques con un rectángulo.', tip: 'Ideal para revisar detalles pequeños de un plano PDF.', icon: <AcadZoomWindowIcon />},
  {category: 'medidas', name: 'Encuadre (Pan)', shortcut: 'H', description: 'Desplaza libremente la vista sin modificar ningún objeto.', tip: 'Disponible también en modo Lector.', icon: <AcadPanIcon />},
];

const TABS: Array<{id: TutorialCategory; label: string; icon: React.ReactNode}> = [
  {id: 'todos', label: 'Todos', icon: <BookOpen className="w-3.5 h-3.5" />},
  {id: 'dibujo', label: 'Dibujo', icon: <Sparkles className="w-3.5 h-3.5" />},
  {id: 'modificar', label: 'Modificar', icon: <MousePointerClick className="w-3.5 h-3.5" />},
  {id: 'texto', label: 'Texto y Tramas', icon: <Type className="w-3.5 h-3.5" />},
  {id: 'pdf', label: 'Importar PDF', icon: <FileUp className="w-3.5 h-3.5" />},
  {id: 'medidas', label: 'Medidas y LWT', icon: <Ruler className="w-3.5 h-3.5" />},
  {id: 'redes', label: 'Plantillas de Red', icon: <Layers className="w-3.5 h-3.5" />},
  {id: 'ploteo', label: 'Ploteo y Roles', icon: <Printer className="w-3.5 h-3.5" />},
];

export const TutorialModal: React.FC<TutorialModalProps> = ({onClose}) => {
  const [tab, setTab] = useState<TutorialCategory>('todos');
  const [query, setQuery] = useState('');

  const filteredCommands = useMemo(() => {
    const q = query.trim().toLowerCase();
    return COMMANDS.filter((c) => {
      if (tab !== 'todos' && c.category !== tab) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.shortcut.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.tip.toLowerCase().includes(q)
      );
    });
  }, [tab, query]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 print:hidden">
      <div className="w-full max-w-4xl max-h-[88vh] bg-[#0a0e14] border border-[#2a3444] rounded-lg flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#1d2532] flex items-center justify-between gap-4 bg-[#070a0f]">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-sky-400" />
            <div>
              <h2 className="text-sm font-semibold text-neutral-100">
                Tutorial de uso — RedCAD
              </h2>
              <p className="text-[11px] text-neutral-400">
                Guía completa de herramientas AutoCAD, edición de planos PDF, medidas, LWT y plantillas de red
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded text-neutral-400 hover:text-white hover:bg-[#161e2b] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation tabs & search */}
        <div className="px-4 py-2.5 border-b border-[#1d2532] flex flex-wrap items-center justify-between gap-2 bg-[#0c1118]">
          <div className="flex flex-wrap items-center gap-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer transition-colors ${
                  tab === t.id
                    ? 'bg-sky-500/20 text-sky-300 border border-sky-400/40'
                    : 'text-neutral-400 hover:text-neutral-100 border border-transparent hover:bg-[#161e2b]'
                }`}
              >
                {t.icon}
                {t.label}
              </button>
            ))}
          </div>
          <div className="relative w-48">
            <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar comando..."
              className="w-full pl-8 pr-2.5 py-1 text-[11px] bg-black border border-[#2a3444] rounded text-neutral-100 outline-none focus:border-sky-400"
            />
          </div>
        </div>

        {/* Content body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Special guide sections */}
          {(tab === 'pdf' || tab === 'todos') && !query && (
            <div className="rounded-md bg-[#0e1522] border border-sky-500/30 p-4 space-y-2">
              <h3 className="text-xs font-semibold text-sky-300 flex items-center gap-2">
                <FileUp className="w-4 h-4" />
                Cómo importar y editar un plano PDF completo
              </h3>
              <ol className="text-[11.5px] text-neutral-300 space-y-1 list-decimal list-inside leading-relaxed">
                <li>Haz clic en <strong>Archivo → Importar PDF</strong> (o en el botón <strong>Importar PDF</strong> de la barra superior).</li>
                <li>Si el PDF contiene líneas y textos vectoriales (planos CAD exportados), la aplicación extrae cada <strong>línea, polilínea, rectángulo y texto</strong> como objetos 100% editables en capas separadas (<em>Geometría PDF</em> y <em>Textos PDF</em>).</li>
                <li>Si el PDF es una imagen escaneada, se carga automáticamente como capa de fondo visible que puedes activar/desactivar desde la barra inferior y calcar encima con total precisión.</li>
                <li>Todos los trazos importados pueden seleccionarse en recuadro, cambiarse de color, tipo de línea, espesor, moverse, copiarse, recortarse, alargarse o borrarse con <strong>Supr</strong>.</li>
              </ol>
            </div>
          )}

          {(tab === 'medidas' || tab === 'todos') && !query && (
            <div className="rounded-md bg-[#0c141d] border border-emerald-500/30 p-4 space-y-2">
              <h3 className="text-xs font-semibold text-emerald-300 flex items-center gap-2">
                <Grid3X3 className="w-4 h-4" />
                Barra inferior: Unidades (m / cm / mm), Medidas y Visualizador LWT
              </h3>
              <ul className="text-[11.5px] text-neutral-300 space-y-1 list-disc list-inside leading-relaxed">
                <li><strong>Escala de medición:</strong> Elige <strong>m</strong> (metros), <strong>cm</strong> (centímetros) o <strong>mm</strong> (milímetros) directamente en la barra inferior. Si abres un plano de red reconocido, también aparece <strong>Bz</strong> (brazas).</li>
                <li><strong>Cálculos en vivo:</strong> Selecciona cualquier línea o figura para ver al instante su <strong>Distancia / Largo</strong>, <strong>Área</strong>, <strong>Radio</strong>, <strong>Diámetro</strong> y <strong>Ángulo</strong>.</li>
                <li><strong>LWT (Grosor de línea):</strong> El botón <strong>LWT</strong> en la esquina inferior derecha funciona igual que en AutoCAD: al activarlo ves los espesores reales de cada línea; al desactivarlo las líneas se muestran finas para trabajar con precisión. Haz clic en la flecha junto a LWT para previsualizar grosores.</li>
                <li><strong>Calculadora geométrica:</strong> Permite evaluar expresiones matemáticas, <strong>sumar distancias</strong>, <strong>sumar áreas</strong> (incluyendo el botón para añadir lo que tengas seleccionado) y convertir entre <strong>m, cm y mm</strong>.</li>
                <li><strong>Atajos de estado:</strong> <strong>F7</strong> Rejilla · <strong>F8</strong> Orto · <strong>F9</strong> Referencia a objetos (OSNAP: Fin, Medio, Centro, Intersección, Perpendicular, Cuadrante).</li>
              </ul>
            </div>
          )}

          {(tab === 'redes' || tab === 'todos') && !query && (
            <div className="rounded-md bg-[#14120a] border border-amber-500/30 p-4 space-y-2">
              <h3 className="text-xs font-semibold text-amber-300 flex items-center gap-2">
                <Layers className="w-4 h-4" />
                Plantillas de red editables y contador automático de materiales
              </h3>
              <ul className="text-[11.5px] text-neutral-300 space-y-1 list-disc list-inside leading-relaxed">
                <li>Los dibujos nuevos y los planos PDF importados son 100% libres de conceptos de redes.</li>
                <li>Puedes abrir la plantilla de ejemplo desde <strong>Archivo → Ejemplo red Alimar (PAM Vichuquén II)</strong>: todas sus líneas, celdas, tablas, colores, textos, leyendas y <em>PLANO C</em> se cargan como elementos individuales <strong>editables, movibles y borrables</strong>.</li>
                <li>Cuando la aplicación reconoce que un dibujo corresponde a un plano de red, activa automáticamente la pestaña superior <strong>Materiales</strong> y la opción de unidades <strong>Bz</strong> para el conteo de flotadores, plomos, cabos y paños.</li>
              </ul>
            </div>
          )}

          {(tab === 'ploteo' || tab === 'todos') && !query && (
            <div className="rounded-md bg-[#110f1b] border border-purple-500/30 p-4 space-y-2">
              <h3 className="text-xs font-semibold text-purple-300 flex items-center gap-2">
                <Printer className="w-4 h-4" />
                Ploteo tipo AutoCAD, exportación y roles de usuario
              </h3>
              <ul className="text-[11.5px] text-neutral-300 space-y-1 list-disc list-inside leading-relaxed">
                <li><strong>Ploteo (Ctrl+P):</strong> Escoge tamaño de papel (A4, A3, A2, A1, Carta, Oficio), orientación horizontal o vertical, escala, centrado en hoja, encabezado editable, fuente, tamaño de letra y logo personalizado.</li>
                <li><strong>Exportación:</strong> Guarda en PDF vectorial, PNG transparente (sin fondo), PNG/JPG estándar o respaldo <code>.redcad.json</code>.</li>
                <li><strong>Roles:</strong> <em>Administrador</em> (control total y gestión de usuarios), <em>Editor</em> (dibuja, edita, importa y guarda) y <em>Lector</em> (visualización, medición, ploteo y exportación).</li>
              </ul>
            </div>
          )}

          {/* Command cards table */}
          {filteredCommands.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-neutral-200">
                Comandos y atajos ({filteredCommands.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {filteredCommands.map((cmd) => (
                  <div
                    key={cmd.name}
                    className="flex items-start gap-3 p-3 rounded-md bg-[#0f141d] border border-[#1f2937] hover:border-sky-500/40 transition-colors"
                  >
                    <div className="w-8 h-8 rounded bg-black border border-[#2a3444] flex items-center justify-center text-neutral-200 shrink-0">
                      {cmd.icon}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-neutral-100">{cmd.name}</span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 shrink-0">
                          {cmd.shortcut}
                        </span>
                      </div>
                      <p className="text-[11px] text-neutral-300 leading-snug">{cmd.description}</p>
                      <p className="text-[10.5px] text-neutral-500 leading-snug">{cmd.tip}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {filteredCommands.length === 0 && (tab === 'dibujo' || tab === 'modificar' || tab === 'texto' || query) && (
            <div className="py-10 text-center text-xs text-neutral-500">
              No se encontraron comandos para &ldquo;{query}&rdquo;.
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-2.5 border-t border-[#1d2532] bg-[#070a0f] flex items-center justify-between text-[11px] text-neutral-400">
          <span>Tip: pulsa <kbd className="px-1.5 py-0.5 rounded bg-[#141c28] border border-[#2a3444] font-mono text-neutral-200">Esc</kbd> para deseleccionar o cancelar cualquier comando · <kbd className="px-1.5 py-0.5 rounded bg-[#141c28] border border-[#2a3444] font-mono text-neutral-200">Supr</kbd> borra la selección</span>
          <button
            onClick={onClose}
            className="px-3.5 py-1 rounded bg-sky-500 hover:bg-sky-400 text-neutral-950 font-semibold text-xs cursor-pointer"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
};
