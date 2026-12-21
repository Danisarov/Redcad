import React, {useEffect, useRef, useState} from 'react';
import {
  ChevronDown,
  Download,
  DraftingCompass,
  Eraser,
  FileDown,
  FileImage,
  FileJson,
  FilePlus2,
  FolderOpen,
  Image as ImageIcon,
  Info,
  LayoutTemplate,
  Loader2,
  LogOut,
  Printer,
  Save,
  SaveAll,
  Upload,
  WifiOff,
} from 'lucide-react';
import {useAuth} from '../contexts/AuthContext';
import {useOnlineStatus} from '../hooks/useOnlineStatus';
import {usePWAInstall} from '../hooks/usePWAInstall';
import {ROLE_BADGE_CLASSES, ROLE_SHORT_LABELS} from '../types/roles';
import type {RasterExportMode} from '../utils/imageExport';

export type WorkspaceView = 'canvas' | 'materials' | 'plans' | 'history' | 'users';

interface TopBarProps {
  activeView: WorkspaceView;
  onChangeView: (view: WorkspaceView) => void;
  planName: string;
  onNewBlankDrawing: () => void;
  onNewBasicNet: () => void;
  onLoadVichuquenTemplate: () => void;
  onSaveNow: () => void;
  onSaveAsCopy: (newName: string) => void;
  onExportJson: () => void;
  onImportJson: (file: File) => Promise<boolean>;
  onClearCanvas: () => void;
  onExportPdf: () => Promise<void>;
  onExportRaster: (mode: RasterExportMode) => Promise<void>;
  onPrint: () => void;
  onOpenAbout: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeView,
  onChangeView,
  planName,
  onNewBlankDrawing,
  onNewBasicNet,
  onLoadVichuquenTemplate,
  onSaveNow,
  onSaveAsCopy,
  onExportJson,
  onImportJson,
  onClearCanvas,
  onExportPdf,
  onExportRaster,
  onPrint,
  onOpenAbout,
}) => {
  const {user, role, isAdmin, canEdit, signOutUser} = useAuth();
  const isOnline = useOnlineStatus();
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();

  const [exporting, setExporting] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [openMenu, setOpenMenu] = useState<'file' | 'export' | null>(null);
  const [showSaveAs, setShowSaveAs] = useState(false);
  const [saveAsName, setSaveAsName] = useState('');
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const fileMenuRef = useRef<HTMLDivElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 2600);
  };

  useEffect(() => {
    if (!openMenu) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (
        openMenu === 'file' &&
        fileMenuRef.current &&
        !fileMenuRef.current.contains(t)
      ) {
        setOpenMenu(null);
      }
      if (
        openMenu === 'export' &&
        exportMenuRef.current &&
        !exportMenuRef.current.contains(t)
      ) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [openMenu]);

  const handleExportPdf = async () => {
    if (exporting) return;
    setOpenMenu(null);
    setExporting(true);
    try {
      await onExportPdf();
      showToast('PDF exportado correctamente');
    } finally {
      setExporting(false);
    }
  };

  const handleExportRaster = async (mode: RasterExportMode) => {
    if (exporting) return;
    setOpenMenu(null);
    setExporting(true);
    try {
      await onExportRaster(mode);
      showToast(
        mode === 'png-transparent'
          ? 'PNG transparente exportado'
          : mode === 'png-dark'
            ? 'Imagen PNG exportada'
            : 'Imagen JPG exportada'
      );
    } finally {
      setExporting(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ok = await onImportJson(file);
    showToast(ok ? 'Archivo importado' : 'Archivo .redcad.json no válido');
    e.target.value = '';
  };

  const menuItemCls =
    'w-full flex items-center gap-2.5 px-3 py-1.5 text-left text-xs text-neutral-200 hover:bg-[#1a2434] hover:text-white transition-colors cursor-pointer';

  return (
    <>
      <header className="h-12 shrink-0 bg-[#07090d] border-b border-[#1d232d] px-3 flex items-center justify-between gap-2 select-none z-40 print:hidden">
        {/* Zone 1: Brand + File & Export menus */}
        <div className="flex items-center gap-2 min-w-0 shrink-0">
          <div className="w-7 h-7 rounded bg-sky-500/15 border border-sky-400/40 flex items-center justify-center shrink-0">
            <DraftingCompass className="w-4 h-4 text-sky-400" />
          </div>
          <span className="text-sm font-semibold tracking-tight text-neutral-100 whitespace-nowrap hidden sm:inline">
            RedCAD
          </span>
          <span className="h-4 w-px bg-[#222936] mx-0.5 hidden sm:block" aria-hidden="true" />

          {/* Archivo Menu */}
          <div ref={fileMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'file' ? null : 'file'))}
              className={`flex items-center gap-1 px-2 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                openMenu === 'file'
                  ? 'bg-[#1b2432] text-sky-300'
                  : 'text-neutral-300 hover:text-white hover:bg-[#131923]'
              }`}
            >
              Archivo
              <ChevronDown className="w-3 h-3 opacity-70" />
            </button>
            {openMenu === 'file' && (
              <div className="absolute left-0 top-full mt-1 w-64 rounded-md bg-[#0b1018] border border-[#2a3548] shadow-2xl py-1 z-50">
                {canEdit && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenu(null);
                        onNewBlankDrawing();
                      }}
                      className={menuItemCls}
                    >
                      <FilePlus2 className="w-3.5 h-3.5 text-sky-400" />
                      Nuevo dibujo (en blanco)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenu(null);
                        onNewBasicNet();
                      }}
                      className={menuItemCls}
                    >
                      <LayoutTemplate className="w-3.5 h-3.5 text-emerald-400" />
                      Nueva red base (3 cuerpos)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenu(null);
                        onLoadVichuquenTemplate();
                      }}
                      className={menuItemCls}
                    >
                      <LayoutTemplate className="w-3.5 h-3.5 text-amber-400" />
                      Plantilla de muestra
                    </button>
                    <div className="my-1 border-t border-[#1e2736]" />
                  </>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    onChangeView('plans');
                  }}
                  className={menuItemCls}
                >
                  <FolderOpen className="w-3.5 h-3.5 text-neutral-400" />
                  Abrir / Mis planos...
                </button>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      importInputRef.current?.click();
                    }}
                    className={menuItemCls}
                  >
                    <Upload className="w-3.5 h-3.5 text-neutral-400" />
                    Abrir respaldo (.json)
                  </button>
                )}

                <div className="my-1 border-t border-[#1e2736]" />

                {canEdit && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenu(null);
                        onSaveNow();
                        showToast('Dibujo guardado');
                      }}
                      className={menuItemCls}
                    >
                      <Save className="w-3.5 h-3.5 text-sky-400" />
                      Guardar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenu(null);
                        setSaveAsName(`${planName} (Copia)`);
                        setShowSaveAs(true);
                      }}
                      className={menuItemCls}
                    >
                      <SaveAll className="w-3.5 h-3.5 text-neutral-300" />
                      Guardar como...
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    onExportJson();
                    showToast('Respaldo JSON descargado');
                  }}
                  className={menuItemCls}
                >
                  <FileJson className="w-3.5 h-3.5 text-neutral-400" />
                  Descargar copia (.json)
                </button>

                {canEdit && (
                  <>
                    <div className="my-1 border-t border-[#1e2736]" />
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenu(null);
                        setShowClearConfirm(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-1.5 text-left text-xs text-red-400 hover:bg-red-500/15 hover:text-red-300 transition-colors cursor-pointer"
                    >
                      <Eraser className="w-3.5 h-3.5" />
                      Limpiar pantalla actual
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Exportar / Imprimir Menu */}
          <div ref={exportMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'export' ? null : 'export'))}
              className={`flex items-center gap-1 px-2 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                openMenu === 'export'
                  ? 'bg-[#1b2432] text-sky-300'
                  : 'text-neutral-300 hover:text-white hover:bg-[#131923]'
              }`}
            >
              Exportar
              <ChevronDown className="w-3 h-3 opacity-70" />
            </button>
            {openMenu === 'export' && (
              <div className="absolute left-0 top-full mt-1 w-64 rounded-md bg-[#0b1018] border border-[#2a3548] shadow-2xl py-1 z-50">
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    onPrint();
                  }}
                  className={menuItemCls}
                >
                  <Printer className="w-3.5 h-3.5 text-sky-400" />
                  Imprimir / Plotear plano... (Ctrl+P)
                </button>

                <div className="my-1 border-t border-[#1e2736]" />

                <button type="button" onClick={handleExportPdf} className={menuItemCls}>
                  <FileDown className="w-3.5 h-3.5 text-sky-400" />
                  Exportar PDF rápido
                </button>
                <button
                  type="button"
                  onClick={() => handleExportRaster('png-transparent')}
                  className={menuItemCls}
                >
                  <ImageIcon className="w-3.5 h-3.5 text-emerald-400" />
                  Exportar PNG sin fondo (transparente)
                </button>
                <button
                  type="button"
                  onClick={() => handleExportRaster('png-dark')}
                  className={menuItemCls}
                >
                  <FileImage className="w-3.5 h-3.5 text-sky-300" />
                  Exportar imagen PNG (fondo negro)
                </button>
                <button
                  type="button"
                  onClick={() => handleExportRaster('jpg-white')}
                  className={menuItemCls}
                >
                  <FileImage className="w-3.5 h-3.5 text-amber-300" />
                  Exportar imagen JPG (fondo blanco)
                </button>
              </div>
            )}
          </div>

          <input
            ref={importInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportFile}
            className="hidden"
          />

          <button
            type="button"
            onClick={onOpenAbout}
            title="Acerca de RedCAD"
            className="flex items-center gap-1 px-2 py-1 text-xs font-medium text-neutral-400 hover:text-white hover:bg-[#131923] rounded transition-colors cursor-pointer whitespace-nowrap"
          >
            <Info className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Acerca de</span>
          </button>
        </div>

        {/* Zone 2: Workspace navigation */}
        <nav className="flex items-center gap-1 bg-[#0d1117] border border-[#1d232d] p-0.5 rounded-md">
          {(
            [
              {id: 'canvas' as const, label: 'Plano CAD'},
              {id: 'materials' as const, label: 'Materiales'},
              {id: 'plans' as const, label: 'Mis Planos'},
              {id: 'history' as const, label: 'Historial'},
              ...(isAdmin ? [{id: 'users' as const, label: 'Usuarios'}] : []),
            ] as Array<{id: WorkspaceView; label: string}>
          ).map((tab) => {
            const active = activeView === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => onChangeView(tab.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#1b2432] text-sky-300'
                    : 'text-neutral-400 hover:text-neutral-100'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Status, Quick PDF, User */}
        <div className="flex items-center gap-2 shrink-0">
          {!isOnline && (
            <span className="flex items-center gap-1 text-xs text-amber-400 whitespace-nowrap shrink-0">
              <WifiOff className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Offline</span>
            </span>
          )}

          {!isInstalled && isInstallable && (
            <button
              onClick={install}
              className="hidden sm:flex items-center gap-1 px-2 py-1 text-xs font-medium text-neutral-200 border border-[#2a3342] bg-[#10151d] hover:bg-[#19212e] rounded cursor-pointer whitespace-nowrap"
              title="Instalar para uso sin conexión"
            >
              <Download className="w-3.5 h-3.5 text-sky-400" />
              Instalar
            </button>
          )}

          {!isInstalled && !isInstallable && isIOS && (
            <button
              onClick={() => setShowIOSGuide(true)}
              className="hidden sm:flex items-center gap-1 px-2 py-1 text-xs font-medium text-neutral-200 border border-[#2a3342] bg-[#10151d] hover:bg-[#19212e] rounded cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-sky-400" />
              Instalar
            </button>
          )}

          <button
            onClick={handleExportPdf}
            disabled={exporting}
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-neutral-950 bg-sky-400 hover:bg-sky-300 disabled:opacity-60 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {exporting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FileDown className="w-3.5 h-3.5" />
            )}
            {exporting ? 'Exportando...' : 'PDF'}
          </button>

          {user && (
            <div className="flex items-center gap-1.5 pl-2 border-l border-[#222936]">
              {role && (
                <span
                  className={`hidden md:inline-block px-1.5 py-0.5 rounded border text-[10px] font-medium whitespace-nowrap ${ROLE_BADGE_CLASSES[role]}`}
                >
                  {ROLE_SHORT_LABELS[role]}
                </span>
              )}
              <span
                className="hidden xl:inline-block text-[11px] font-mono text-neutral-300 truncate max-w-[140px]"
                title={user.email ?? ''}
              >
                {user.email}
              </span>
              <button
                onClick={signOutUser}
                title={`Cerrar sesión (${user.email ?? ''})`}
                className="p-1.5 rounded text-neutral-400 hover:text-red-300 hover:bg-[#1d1416] cursor-pointer transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Subtle top-right toast */}
      {toastMsg && (
        <div className="fixed top-14 right-4 z-[90] px-3 py-1.5 rounded bg-[#0c1624] border border-sky-400/50 text-xs text-sky-200 shadow-lg pointer-events-none">
          {toastMsg}
        </div>
      )}

      {/* Guardar como modal */}
      {showSaveAs && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!saveAsName.trim()) return;
              onSaveAsCopy(saveAsName.trim());
              setShowSaveAs(false);
              showToast('Copia guardada');
            }}
            className="w-full max-w-sm rounded-lg bg-[#0d1117] border border-[#263040] p-5 text-neutral-100 space-y-3"
          >
            <h3 className="text-sm font-semibold">Guardar dibujo como</h3>
            <div>
              <label className="block text-[11px] text-neutral-400 mb-1">Nombre del archivo</label>
              <input
                type="text"
                autoFocus
                value={saveAsName}
                onChange={(e) => setSaveAsName(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-black border border-[#2a3444] rounded text-neutral-100 focus:border-sky-400 outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowSaveAs(false)}
                className="px-3 py-1.5 text-xs text-neutral-400 hover:text-neutral-100 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-semibold bg-sky-400 hover:bg-sky-300 text-neutral-950 rounded cursor-pointer"
              >
                Guardar copia
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm clear screen modal */}
      {showClearConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-sm rounded-lg bg-[#0d1117] border border-[#263040] p-5 text-neutral-100 space-y-3">
            <h3 className="text-sm font-semibold">Limpiar pantalla actual</h3>
            <p className="text-xs text-neutral-300 leading-relaxed">
              ¿Deseas borrar todos los cuerpos y trazos dibujados en{' '}
              <strong className="text-white">{planName}</strong> para dejar la página limpia? (Podrás deshacer con Ctrl+Z.)
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowClearConfirm(false)}
                className="px-3 py-1.5 text-xs text-neutral-400 hover:text-neutral-100 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowClearConfirm(false);
                  onClearCanvas();
                  showToast('Pantalla limpia');
                }}
                className="px-3 py-1.5 text-xs font-semibold bg-red-500 hover:bg-red-400 text-white rounded cursor-pointer"
              >
                Limpiar todo
              </button>
            </div>
          </div>
        </div>
      )}

      {showIOSGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-sm rounded-lg bg-[#0d1117] border border-[#263040] p-5 text-neutral-100">
            <h3 className="text-sm font-semibold">Instalar en iPhone / iPad</h3>
            <p className="mt-2 text-xs leading-relaxed text-neutral-300">
              1. Toca <span className="font-semibold text-white">Compartir</span> en Safari.
              <br />
              2. Selecciona <span className="font-semibold text-white">Agregar a pantalla de inicio</span>.
            </p>
            <button
              onClick={() => setShowIOSGuide(false)}
              className="mt-4 w-full rounded bg-[#1b2432] hover:bg-[#253144] py-2 text-xs font-medium text-neutral-100 cursor-pointer"
            >
              Cerrar
            </button>
          </div>
        </div>
      )}
    </>
  );
};
