import React, {useState} from 'react';
import {Download, FileDown, Loader2, LogOut, WifiOff} from 'lucide-react';
import {useAuth} from '../contexts/AuthContext';
import {useOnlineStatus} from '../hooks/useOnlineStatus';
import {usePWAInstall} from '../hooks/usePWAInstall';

export type WorkspaceView = 'canvas' | 'materials' | 'plans' | 'history';

interface TopBarProps {
  activeView: WorkspaceView;
  onChangeView: (view: WorkspaceView) => void;
  planName: string;
  onExportPdf: () => Promise<void>;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeView,
  onChangeView,
  planName,
  onExportPdf,
}) => {
  const {user, signOutUser} = useAuth();
  const isOnline = useOnlineStatus();
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [exporting, setExporting] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await onExportPdf();
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <header className="h-12 shrink-0 bg-[#07090d] border-b border-[#1d232d] px-4 flex items-center justify-between gap-4 select-none z-30">
        {/* Zone 1: Brand mark */}
        <div className="flex items-center gap-2.5 min-w-0 shrink-0">
          <img
            src="/alimar-logo-dark.png"
            alt="Alimar S.A."
            referrerPolicy="no-referrer"
            className="h-6 w-auto object-contain mix-blend-screen shrink-0"
          />
          <span className="h-4 w-px bg-[#222936] hidden sm:block" aria-hidden="true" />
          <span className="text-sm font-semibold tracking-tight text-neutral-100 whitespace-nowrap shrink-0">
            RedCAD
          </span>
        </div>

        {/* Zone 2: Workspace navigation */}
        <nav className="flex items-center gap-1 bg-[#0d1117] border border-[#1d232d] p-0.5 rounded-md">
          {(
            [
              {id: 'canvas', label: 'Plano CAD'},
              {id: 'materials', label: 'Materiales'},
              {id: 'plans', label: 'Mis Planos'},
              {id: 'history', label: 'Historial'},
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

        {/* Zone 3: Plan label, user info, export PDF */}
        <div className="flex items-center gap-2.5 shrink-0">
          <span
            className="hidden xl:inline-block text-xs text-neutral-400 truncate max-w-[160px]"
            title={planName}
          >
            {planName}
          </span>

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
            onClick={handleExport}
            disabled={exporting}
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-neutral-950 bg-sky-400 hover:bg-sky-300 disabled:opacity-60 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {exporting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FileDown className="w-3.5 h-3.5" />
            )}
            {exporting ? 'PDF...' : 'Exportar PDF'}
          </button>

          {user && (
            <div className="flex items-center gap-2 pl-2 border-l border-[#222936]">
              <span
                className="hidden lg:inline-block text-[11px] font-mono text-neutral-300 truncate max-w-[140px]"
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
