import React from 'react';
import {DraftingCompass, ShieldCheck, X} from 'lucide-react';

interface AboutModalProps {
  onClose: () => void;
}

export const AboutModal: React.FC<AboutModalProps> = ({onClose}) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 print:hidden">
      <div className="w-full max-w-md rounded-lg bg-[#090d14] border border-[#243044] shadow-2xl overflow-hidden text-neutral-100">
        <div className="h-11 px-4 border-b border-[#1d2736] bg-[#0c111a] flex items-center justify-between">
          <h3 className="text-sm font-semibold">Acerca de RedCAD</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-neutral-400 hover:text-white hover:bg-[#1a2230] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-lg bg-sky-500/15 border border-sky-400/40 flex items-center justify-center shrink-0">
              <DraftingCompass className="w-6 h-6 text-sky-400" />
            </div>
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-white">RedCAD</h2>
              <p className="text-xs text-neutral-400">
                Editor Técnico CAD y Ploteo · Versión 1.2
              </p>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-neutral-300">
            Aplicación de dibujo técnico vectorial estilo CAD con modo oscuro de bajo cansancio visual, herramientas de precisión (líneas continuas, polilíneas, achurados, cotas y OSNAP), cálculo automático de materiales, ploteo profesional con encabezado y logo personalizable, trabajo sin conexión y control de acceso por roles.
          </p>

          <div className="p-3.5 rounded-md bg-[#0c131d] border border-[#1f2c3f] space-y-1.5">
            <div className="text-[11px] uppercase tracking-wider text-sky-400 font-semibold flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" />
              Autoría y creación
            </div>
            <div className="text-sm font-semibold text-white">Daniela I. Roa Vega</div>
            <div className="text-[11px] font-mono text-neutral-400">
              Creadora y Administradora Principal
            </div>
          </div>

          <div className="text-[11px] text-neutral-500 flex items-center justify-between pt-2 border-t border-[#1c2432]">
            <span>© {new Date().getFullYear()} Daniela I. Roa Vega</span>
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 text-xs font-medium bg-[#182231] hover:bg-[#223045] text-neutral-100 rounded cursor-pointer"
            >
              Cerrar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
