import React, {useState} from 'react';
import {Eye, EyeOff, Lock, Plus, Trash2, Unlock, X} from 'lucide-react';
import {CAD_COLORS, FATHOM_TO_METERS, type CadLayer} from '../types/net';

interface LayersModalProps {
  layers: CadLayer[];
  activeLayerId: string;
  onClose: () => void;
  onSelectActive: (id: string) => void;
  onAddLayer: (name: string, color: string) => void;
  onToggleVisible: (id: string) => void;
  onToggleLock: (id: string) => void;
  onDeleteLayer: (id: string) => void;
}

export const LayersManagerModal: React.FC<LayersModalProps> = ({
  layers,
  activeLayerId,
  onClose,
  onSelectActive,
  onAddLayer,
  onToggleVisible,
  onToggleLock,
  onDeleteLayer,
}) => {
  const [name, setName] = useState('');
  const [color, setColor] = useState(CAD_COLORS[0].value);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onAddLayer(name.trim(), color);
    setName('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-md bg-[#0a0d12] border border-[#242e3d] rounded-md overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#1d2430]">
          <h3 className="text-sm font-semibold text-neutral-100">
            Administrador de capas
          </h3>
          <button
            onClick={onClose}
            className="text-neutral-400 hover:text-neutral-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleAdd} className="p-3 border-b border-[#1d2430] flex items-center gap-2">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nueva capa (ej: Costuras)"
            className="flex-1 px-2.5 py-1.5 text-xs bg-black border border-[#2a3444] rounded text-neutral-100 focus:border-sky-400 outline-none"
          />
          <input
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            className="w-8 h-7 bg-black border border-[#2a3444] rounded cursor-pointer"
          />
          <button
            type="submit"
            className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-sky-400 text-neutral-950 rounded hover:bg-sky-300 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Crear
          </button>
        </form>

        <div className="max-h-72 overflow-y-auto divide-y divide-[#171d27]">
          {layers.map((layer) => {
            const isCurrent = layer.id === activeLayerId;
            return (
              <div
                key={layer.id}
                className="flex items-center justify-between px-4 py-2.5 hover:bg-[#111722] text-xs"
              >
                <button
                  onClick={() => onSelectActive(layer.id)}
                  className="flex items-center gap-2.5 text-left flex-1 cursor-pointer"
                >
                  <span
                    className="w-3 h-3 rounded-sm shrink-0"
                    style={{backgroundColor: layer.color}}
                  />
                  <span className={isCurrent ? 'text-sky-300 font-semibold' : 'text-neutral-200'}>
                    {layer.name}
                  </span>
                  {isCurrent && (
                    <span className="text-[10px] text-neutral-500">· Activa</span>
                  )}
                </button>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => onToggleVisible(layer.id)}
                    className="p-1 text-neutral-400 hover:text-neutral-100 cursor-pointer"
                    title="Mostrar / ocultar"
                  >
                    {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 text-neutral-600" />}
                  </button>
                  <button
                    onClick={() => onToggleLock(layer.id)}
                    className="p-1 text-neutral-400 hover:text-neutral-100 cursor-pointer"
                    title="Bloquear / desbloquear"
                  >
                    {layer.locked ? <Lock className="w-3.5 h-3.5 text-amber-400" /> : <Unlock className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    onClick={() => onDeleteLayer(layer.id)}
                    disabled={layers.length <= 1}
                    className="p-1 text-neutral-500 hover:text-red-400 disabled:opacity-25 cursor-pointer"
                    title="Eliminar capa"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export const QuickCalcModal: React.FC<{onClose: () => void}> = ({onClose}) => {
  const [brazas, setBrazas] = useState('110');
  const [metros, setMetros] = useState((110 * FATHOM_TO_METERS).toFixed(2));
  const [embande, setEmbande] = useState('35');

  const bzNum = parseFloat(brazas) || 0;
  const embPct = Math.min(90, Math.max(0, parseFloat(embande) || 0));
  const lte = embPct < 100 ? bzNum / (1 - embPct / 100) : bzNum;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-xs bg-[#0a0d12] border border-[#242e3d] rounded-md overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#1d2430]">
          <h3 className="text-xs font-semibold text-neutral-100">
            Calculadora náutica rápida
          </h3>
          <button
            onClick={onClose}
            className="text-neutral-400 hover:text-neutral-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs">
          <div>
            <label className="block text-[11px] text-neutral-400 mb-1">
              Brazas (Bz)
            </label>
            <input
              type="number"
              value={brazas}
              onChange={(e) => {
                setBrazas(e.target.value);
                const val = parseFloat(e.target.value);
                setMetros(Number.isNaN(val) ? '' : (val * FATHOM_TO_METERS).toFixed(2));
              }}
              className="w-full px-2.5 py-1.5 bg-black border border-[#2a3444] rounded text-neutral-100 font-mono tabular-nums outline-none focus:border-sky-400"
            />
          </div>
          <div>
            <label className="block text-[11px] text-neutral-400 mb-1">
              Metros (1 Bz = 1,8288 m)
            </label>
            <input
              type="number"
              value={metros}
              onChange={(e) => {
                setMetros(e.target.value);
                const val = parseFloat(e.target.value);
                setBrazas(Number.isNaN(val) ? '' : (val / FATHOM_TO_METERS).toFixed(2));
              }}
              className="w-full px-2.5 py-1.5 bg-black border border-[#2a3444] rounded text-neutral-100 font-mono tabular-nums outline-none focus:border-sky-400"
            />
          </div>
          <div className="pt-2 border-t border-[#1d2430]">
            <label className="block text-[11px] text-neutral-400 mb-1">
              % Embande estimado
            </label>
            <input
              type="number"
              value={embande}
              onChange={(e) => setEmbande(e.target.value)}
              className="w-full px-2.5 py-1.5 bg-black border border-[#2a3444] rounded text-neutral-100 font-mono tabular-nums outline-none focus:border-sky-400"
            />
            <div className="flex justify-between items-center mt-2 text-xs">
              <span className="text-neutral-400">LTE requerido:</span>
              <span className="font-mono font-semibold text-sky-300 tabular-nums">
                {lte.toFixed(1)} Bz ({(lte * FATHOM_TO_METERS).toFixed(1)} m)
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
