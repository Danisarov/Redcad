import React, {useEffect, useRef, useState} from 'react';
import {
  BookOpen,
  Box,
  ChevronDown,
  Eraser,
  FilePlus2,
  FileSpreadsheet,
  FileUp,
  FolderOpen,
  History,
  Image as ImageIcon,
  Info,
  Layers,
  LogOut,
  Printer,
  Save,
  SaveAll,
  Settings2,
  Trash2,
  Users,
} from 'lucide-react';
import {useAuth} from '../contexts/AuthContext';
import type {RasterExportMode} from '../utils/imageExport';

export type WorkspaceView = 'canvas' | 'studio3d' | 'materials' | 'plans' | 'history' | 'users';

interface TopBarProps {
  activeView: WorkspaceView;
  onChangeView: (view: WorkspaceView) => void;
  planName: string;
  isNetDrawing: boolean;
  onNewBlankDrawing: () => void;
  onNewBasicNet: () => void;
  onLoadVichuquenTemplate: () => void;
  onSaveNow: () => void;
  onSaveAsCopy: (newName: string) => void;
  onExportJson: () => void;
  onImportJson: (file: File) => Promise<boolean>;
  onImportPdf: (file: File) => Promise<void>;
  onImportDwg: (file: File) => Promise<void>;
  onClearCanvas: () => void;
  onExportPdf: () => void;
  onExportDxf?: () => void;
  onExportRaster: (mode: RasterExportMode) => void;
  onPrint: () => void;
  onOpenAbout: () => void;
  onOpenTutorial: () => void;
  onOpenSettings: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeView,
  onChangeView,
  planName,
  isNetDrawing,
  onNewBlankDrawing,
  onNewBasicNet,
  onLoadVichuquenTemplate,
  onSaveNow,
  onSaveAsCopy,
  onExportJson,
  onImportJson,
  onImportPdf,
  onImportDwg,
  onClearCanvas,
  onExportPdf,
  onExportDxf,
  onExportRaster,
  onPrint,
  onOpenAbout,
  onOpenTutorial,
  onOpenSettings,
}) => {
  const {user, role, isAdmin, canEdit, signOutUser} = useAuth();
  const [openMenu, setOpenMenu] = useState<'file' | 'export' | null>(null);
  const [saveAsOpen, setSaveAsOpen] = useState(false);
  const [saveAsName, setSaveAsName] = useState('');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const menuWrapRef = useRef<HTMLDivElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const dwgInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, []);

  const navItems: Array<{id: WorkspaceView; label: string; icon: React.ReactNode}> = [
    {id: 'canvas', label: 'Plano CAD', icon: <Layers className="w-3.5 h-3.5" />},
    {id: 'studio3d', label: 'Estudio 3D', icon: <Box className="w-3.5 h-3.5" />},
    // Show Materiales ONLY when the app recognizes a net plan!
    ...(isNetDrawing
      ? [{id: 'materials' as const, label: 'Materiales', icon: <FileSpreadsheet className="w-3.5 h-3.5" />}]
      : []),
    {id: 'plans' as const, label: 'Mis Planos', icon: <FolderOpen className="w-3.5 h-3.5" />},
    {id: 'history' as const, label: 'Historial', icon: <History className="w-3.5 h-3.5" />},
    ...(isAdmin
      ? [{id: 'users' as const, label: 'Usuarios', icon: <Users className="w-3.5 h-3.5" />}]
      : []),
  ];

  const handleSaveAsSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const next = saveAsName.trim() || `${planName} (Copia)`;
    onSaveAsCopy(next);
    setSaveAsOpen(false);
    setSaveAsName('');
  };

  const roleLabel = role === 'admin' ? 'Admin' : role === 'editor' ? 'Editor' : 'Lector';

  return (
    <header className="h-12 bg-[#0a0c10] border-b border-[#1f242d] flex items-center justify-between px-3 shrink-0 select-none gap-2 print:hidden">
      <div className="flex items-center gap-3 min-w-0">
        {/* Brand */}
        <button
          onClick={onOpenAbout}
          title="Acerca de RedCAD"
          className="flex items-center gap-2 shrink-0 cursor-pointer hover:opacity-90 transition-opacity"
        >
          <svg viewBox="0 0 28 28" className="w-6 h-6 shrink-0" aria-hidden="true">
            <rect width="28" height="28" rx="6" fill="#0c192c" stroke="#38bdf8" strokeWidth="1.2" />
            <path d="M7 20L14 7l7 13H7z" fill="none" stroke="#38bdf8" strokeWidth="1.8" strokeLinejoin="round" />
            <circle cx="14" cy="15.5" r="2" fill="#22c55e" />
          </svg>
          <span className="font-semibold text-[13px] tracking-tight text-neutral-100 whitespace-nowrap">
            RedCAD
          </span>
        </button>

        {/* File & Export menus */}
        <div ref={menuWrapRef} className="flex items-center gap-1 shrink-0">
          <input
            ref={jsonInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (file) {
                await onImportJson(file);
                onChangeView('canvas');
              }
              e.target.value = '';
            }}
          />
          <input
            ref={pdfInputRef}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (file) {
                await onImportPdf(file);
                onChangeView('canvas');
              }
              e.target.value = '';
            }}
          />
          <input
            ref={dwgInputRef}
            type="file"
            accept=".dwg,.dxf,application/acad,application/x-acad,image/vnd.dwg"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (file) {
                await onImportDwg(file);
                onChangeView('canvas');
              }
              e.target.value = '';
            }}
          />

          <div className="relative">
            <button
              onClick={() => setOpenMenu((m) => (m === 'file' ? null : 'file'))}
              className={`flex items-center gap-1 px-2 py-1 text-xs rounded transition-colors cursor-pointer whitespace-nowrap ${
                openMenu === 'file'
                  ? 'bg-[#1a2230] text-sky-300'
                  : 'text-neutral-300 hover:bg-[#141922] hover:text-white'
              }`}
            >
              Archivo
              <ChevronDown className="w-3 h-3" />
            </button>

            {openMenu === 'file' && (
              <div className="absolute left-0 top-8 w-64 bg-[#0d1117] border border-[#2a3444] rounded-md shadow-2xl py-1.5 z-50 text-xs">
                {canEdit && (
                  <>
                    <button onClick={() => { onNewBlankDrawing(); setOpenMenu(null); }} className="w-full px-3 py-1.5 text-left text-neutral-200 hover:bg-[#161c26] flex items-center gap-2 cursor-pointer">
                      <FilePlus2 className="w-3.5 h-3.5 text-sky-400" />
                      Nuevo dibujo limpio
                    </button>
                    <button onClick={() => { pdfInputRef.current?.click(); setOpenMenu(null); }} className="w-full px-3 py-1.5 text-left text-sky-200 hover:bg-[#161c26] flex items-center gap-2 cursor-pointer font-medium">
                      <FileUp className="w-3.5 h-3.5 text-sky-400" />
                      Importar plano PDF (editable)
                    </button>
                    <button onClick={() => { dwgInputRef.current?.click(); setOpenMenu(null); }} className="w-full px-3 py-1.5 text-left text-emerald-200 hover:bg-[#161c26] flex items-center gap-2 cursor-pointer font-medium">
                      <FileUp className="w-3.5 h-3.5 text-emerald-400" />
                      Importar archivo DWG / DXF
                    </button>
                    <div className="my-1 border-t border-[#1e2736]" />
                    <div className="px-3 py-1 text-[10px] text-neutral-500 uppercase tracking-wider">
                      Plantillas de ejemplo (editables)
                    </div>
                    <button onClick={() => { onLoadVichuquenTemplate(); setOpenMenu(null); }} className="w-full px-3 py-1.5 text-left text-amber-200 hover:bg-[#161c26] flex items-center gap-2 cursor-pointer">
                      <Layers className="w-3.5 h-3.5 text-amber-400" />
                      Red Alimar (PAM Vichuquén II)
                    </button>
                    <button onClick={() => { onNewBasicNet(); setOpenMenu(null); }} className="w-full px-3 py-1.5 text-left text-neutral-200 hover:bg-[#161c26] flex items-center gap-2 cursor-pointer">
                      <Layers className="w-3.5 h-3.5 text-emerald-400" />
                      Plantilla red básica (3 cuerpos)
                    </button>
                    <div className="my-1 border-t border-[#1e2736]" />
                    <button onClick={() => { onSaveNow(); setOpenMenu(null); }} className="w-full px-3 py-1.5 text-left text-neutral-200 hover:bg-[#161c26] flex items-center justify-between cursor-pointer">
                      <span className="flex items-center gap-2"><Save className="w-3.5 h-3.5 text-neutral-400" />Guardar</span>
                      <span className="text-[10px] text-neutral-500 font-mono">Ctrl+S</span>
                    </button>
                    <button onClick={() => { setSaveAsName(`${planName} (Copia)`); setSaveAsOpen(true); setOpenMenu(null); }} className="w-full px-3 py-1.5 text-left text-neutral-200 hover:bg-[#161c26] flex items-center gap-2 cursor-pointer">
                      <SaveAll className="w-3.5 h-3.5 text-neutral-400" />
                      Guardar como…
                    </button>
                  </>
                )}
                <button onClick={() => { onChangeView('plans'); setOpenMenu(null); }} className="w-full px-3 py-1.5 text-left text-neutral-200 hover:bg-[#161c26] flex items-center gap-2 cursor-pointer">
                  <FolderOpen className="w-3.5 h-3.5 text-neutral-400" />
                  Abrir / Mis planos
                </button>
                {canEdit && (
                  <button onClick={() => { jsonInputRef.current?.click(); setOpenMenu(null); }} className="w-full px-3 py-1.5 text-left text-neutral-200 hover:bg-[#161c26] flex items-center gap-2 cursor-pointer">
                    <FileUp className="w-3.5 h-3.5 text-neutral-400" />
                    Abrir respaldo (.json)
                  </button>
                )}
                <div className="my-1 border-t border-[#1e2736]" />
                {canEdit && (
                  <button onClick={() => { setConfirmClearOpen(true); setOpenMenu(null); }} className="w-full px-3 py-1.5 text-left text-red-300 hover:bg-[#221215] flex items-center gap-2 cursor-pointer">
                    <Eraser className="w-3.5 h-3.5" />
                    Limpiar contenido del lienzo
                  </button>
                )}
                <button onClick={() => { onOpenAbout(); setOpenMenu(null); }} className="w-full px-3 py-1.5 text-left text-neutral-300 hover:bg-[#161c26] flex items-center gap-2 cursor-pointer">
                  <Info className="w-3.5 h-3.5 text-sky-400" />
                  Acerca de RedCAD
                </button>
              </div>
            )}
          </div>

          <div className="relative">
            <button
              onClick={() => setOpenMenu((m) => (m === 'export' ? null : 'export'))}
              className={`flex items-center gap-1 px-2 py-1 text-xs rounded transition-colors cursor-pointer whitespace-nowrap ${
                openMenu === 'export'
                  ? 'bg-[#1a2230] text-sky-300'
                  : 'text-neutral-300 hover:bg-[#141922] hover:text-white'
              }`}
            >
              Exportar
              <ChevronDown className="w-3 h-3" />
            </button>

            {openMenu === 'export' && (
              <div className="absolute left-0 top-8 w-56 bg-[#0d1117] border border-[#2a3444] rounded-md shadow-2xl py-1.5 z-50 text-xs">
                <button onClick={() => { onPrint(); setOpenMenu(null); }} className="w-full px-3 py-1.5 text-left text-neutral-200 hover:bg-[#161c26] flex items-center justify-between cursor-pointer">
                  <span className="flex items-center gap-2"><Printer className="w-3.5 h-3.5 text-sky-400" />Ploteo / Imprimir</span>
                  <span className="text-[10px] text-neutral-500 font-mono">Ctrl+P</span>
                </button>
                <button onClick={() => { onExportPdf(); setOpenMenu(null); }} className="w-full px-3 py-1.5 text-left text-neutral-200 hover:bg-[#161c26] flex items-center gap-2 cursor-pointer">
                  <FileSpreadsheet className="w-3.5 h-3.5 text-red-400" />
                  PDF vectorial
                </button>
                {onExportDxf && (
                  <button onClick={() => { onExportDxf(); setOpenMenu(null); }} className="w-full px-3 py-1.5 text-left text-emerald-200 hover:bg-[#161c26] flex items-center gap-2 cursor-pointer font-medium">
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                    AutoCAD DXF (.dxf)
                  </button>
                )}
                <button onClick={() => { onExportRaster('png-transparent'); setOpenMenu(null); }} className="w-full px-3 py-1.5 text-left text-neutral-200 hover:bg-[#161c26] flex items-center gap-2 cursor-pointer">
                  <ImageIcon className="w-3.5 h-3.5 text-emerald-400" />
                  PNG sin fondo (transparente)
                </button>
                <button onClick={() => { onExportRaster('png-dark'); setOpenMenu(null); }} className="w-full px-3 py-1.5 text-left text-neutral-200 hover:bg-[#161c26] flex items-center gap-2 cursor-pointer">
                  <ImageIcon className="w-3.5 h-3.5 text-sky-400" />
                  Imagen PNG
                </button>
                <button onClick={() => { onExportRaster('jpg-white'); setOpenMenu(null); }} className="w-full px-3 py-1.5 text-left text-neutral-200 hover:bg-[#161c26] flex items-center gap-2 cursor-pointer">
                  <ImageIcon className="w-3.5 h-3.5 text-amber-400" />
                  Imagen JPG
                </button>
                <div className="my-1 border-t border-[#1e2736]" />
                <button onClick={() => { onExportJson(); setOpenMenu(null); }} className="w-full px-3 py-1.5 text-left text-neutral-300 hover:bg-[#161c26] flex items-center gap-2 cursor-pointer">
                  <Save className="w-3.5 h-3.5 text-neutral-400" />
                  Respaldo .redcad.json
                </button>
              </div>
            )}
          </div>

          <button
            onClick={onOpenSettings}
            title="Configuración / Opciones de AutoCAD (OP)"
            className="flex items-center gap-1.5 px-2 py-1 text-xs rounded transition-colors cursor-pointer whitespace-nowrap text-neutral-300 hover:bg-[#141922] hover:text-sky-300"
          >
            <Settings2 className="w-3.5 h-3.5 text-sky-400" />
            <span>Configuración</span>
          </button>
        </div>

        <span className="text-neutral-700 hidden lg:inline">|</span>
        <span className="text-xs text-neutral-400 truncate max-w-[180px] hidden lg:inline" title={planName}>
          {planName}
        </span>
      </div>

      {/* Center workspace tabs */}
      <nav className="flex items-center gap-1 shrink-0">
        {navItems.map((item) => {
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onChangeView(item.id)}
              className={`flex items-center gap-1.5 px-2.5 py-1 text-xs rounded transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#1a2230] text-sky-300 font-medium border border-sky-500/40'
                  : 'text-neutral-400 hover:text-neutral-100 hover:bg-[#141922] border border-transparent'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Right actions: Tutorial, Plotear, User */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          onClick={onOpenTutorial}
          className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/35 rounded transition-colors cursor-pointer whitespace-nowrap"
          title="Tutorial de uso de todas las funciones AutoCAD y PDF"
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Tutorial</span>
        </button>

        <button
          onClick={onPrint}
          className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-neutral-950 bg-sky-400 hover:bg-sky-300 rounded transition-colors cursor-pointer whitespace-nowrap"
        >
          <Printer className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Plotear</span>
        </button>

        <div className="flex items-center gap-1.5 pl-1.5 ml-1 border-l border-[#1f242d]">
          <span className="text-[11px] text-neutral-400 hidden xl:inline truncate max-w-[130px]">
            {user?.displayName || user?.email}
          </span>
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#141b26] border border-[#2a3444] text-neutral-300 hidden md:inline">
            {roleLabel}
          </span>
          <button
            onClick={() => signOutUser()}
            title="Cerrar sesión"
            className="p-1.5 rounded text-neutral-400 hover:text-red-400 hover:bg-[#1a1315] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Save As modal */}
      {saveAsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form onSubmit={handleSaveAsSubmit} className="w-full max-w-sm bg-[#0d1117] border border-[#2a3444] rounded-md p-4 space-y-3 shadow-2xl">
            <h3 className="text-xs font-semibold text-neutral-100">Guardar como nuevo dibujo</h3>
            <input
              type="text"
              autoFocus
              value={saveAsName}
              onChange={(e) => setSaveAsName(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs bg-black border border-[#2a3444] rounded text-neutral-100 outline-none focus:border-sky-400"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setSaveAsOpen(false)} className="px-3 py-1.5 text-xs text-neutral-400 hover:text-white cursor-pointer">Cancelar</button>
              <button type="submit" className="px-3.5 py-1.5 text-xs font-semibold bg-sky-400 text-black rounded hover:bg-sky-300 cursor-pointer">Guardar copia</button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Clear Canvas modal */}
      {confirmClearOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-sm bg-[#0d1117] border border-red-500/40 rounded-md p-4 space-y-3 shadow-2xl">
            <h3 className="text-xs font-semibold text-red-300 flex items-center gap-2">
              <Trash2 className="w-4 h-4" />
              Limpiar todo el lienzo
            </h3>
            <p className="text-xs text-neutral-300">
              Se eliminarán todas las líneas, textos, figuras y cuerpos del dibujo actual. Podrás deshacerlo con Ctrl+Z.
            </p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setConfirmClearOpen(false)} className="px-3 py-1.5 text-xs text-neutral-400 hover:text-white cursor-pointer">Cancelar</button>
              <button onClick={() => { onClearCanvas(); setConfirmClearOpen(false); }} className="px-3.5 py-1.5 text-xs font-semibold bg-red-500 text-white rounded hover:bg-red-400 cursor-pointer">Sí, limpiar</button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
