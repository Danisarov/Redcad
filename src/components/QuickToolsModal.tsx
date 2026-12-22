import React, {useState} from 'react';
import {Calculator, Eye, EyeOff, Lock, Plus, Trash2, Unlock, X} from 'lucide-react';
import {
  CAD_COLORS,
  type CadLayer,
  type MeasureUnit,
} from '../types/net';
import {
  UNIT_SHORT,
  convertBetweenUnits,
  px2ToAreaUnit,
  pxToUnit,
} from '../utils/units';
import type {LiveMeasureInfo} from './CadCanvas';

interface LayersManagerModalProps {
  layers: CadLayer[];
  activeLayerId: string;
  onClose: () => void;
  onSelectActive: (id: string) => void;
  onAddLayer: (name: string, color: string) => void;
  onToggleVisible: (id: string) => void;
  onToggleLock: (id: string) => void;
  onDeleteLayer: (id: string) => void;
}

export const LayersManagerModal: React.FC<LayersManagerModalProps> = ({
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
  const [color, setColor] = useState(CAD_COLORS[1].value);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onAddLayer(name.trim(), color);
    setName('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 print:hidden">
      <div className="w-full max-w-md bg-[#0d1117] border border-[#2a3444] rounded-md shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#1d2532]">
          <h3 className="text-xs font-semibold text-neutral-100">Administrador de capas CAD</h3>
          <button onClick={onClose} className="text-neutral-400 hover:text-neutral-100 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleCreate} className="flex items-center gap-2 p-3 border-b border-[#1d2532]">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nueva capa (Ej: Ejes, Muros)"
            className="flex-1 px-2.5 py-1.5 text-xs bg-black border border-[#2a3444] rounded text-neutral-100 outline-none focus:border-sky-400"
          />
          <input
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            className="w-8 h-8 rounded bg-black border border-[#2a3444] cursor-pointer"
          />
          <button
            type="submit"
            className="px-3 py-1.5 text-xs font-semibold bg-sky-400 text-neutral-950 rounded hover:bg-sky-300 flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Crear
          </button>
        </form>

        <div className="divide-y divide-[#1a222d] max-h-72 overflow-y-auto">
          {layers.map((l) => {
            const isAct = l.id === activeLayerId;
            return (
              <div
                key={l.id}
                className={`flex items-center justify-between px-3 py-2 text-xs ${
                  isAct ? 'bg-[#0e1a2c]' : 'hover:bg-[#11161f]'
                }`}
              >
                <button
                  onClick={() => onSelectActive(l.id)}
                  className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                >
                  <span className="w-3 h-3 rounded-sm shrink-0" style={{backgroundColor: l.color}} />
                  <span className={`truncate ${isAct ? 'text-sky-300 font-semibold' : 'text-neutral-200'}`}>
                    {l.name}
                  </span>
                </button>
                <div className="flex items-center gap-1">
                  <button onClick={() => onToggleVisible(l.id)} className="p-1 text-neutral-400 hover:text-neutral-100 cursor-pointer" title="Mostrar / Ocultar">
                    {l.visible ? <Eye className="w-3.5 h-3.5 text-sky-400" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>
                  <button onClick={() => onToggleLock(l.id)} className="p-1 text-neutral-400 hover:text-neutral-100 cursor-pointer" title="Bloquear / Desbloquear">
                    {l.locked ? <Lock className="w-3.5 h-3.5 text-amber-400" /> : <Unlock className="w-3.5 h-3.5" />}
                  </button>
                  <button onClick={() => onDeleteLayer(l.id)} disabled={layers.length <= 1} className="p-1 text-neutral-500 hover:text-red-400 disabled:opacity-30 cursor-pointer" title="Eliminar capa">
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

interface QuickCalcModalProps {
  onClose: () => void;
  measureUnit?: MeasureUnit;
  metersPerPx?: number;
  liveMeasure?: LiveMeasureInfo | null;
  isNetDrawing?: boolean;
}

/** AutoCAD-style Geometry Calculator: math expressions, sum distances, sum areas, and unit converter */
export const QuickCalcModal: React.FC<QuickCalcModalProps> = ({
  onClose,
  measureUnit = 'm',
  metersPerPx = 0.02,
  liveMeasure,
  isNetDrawing = false,
}) => {
  const [tab, setTab] = useState<'suma' | 'calc' | 'conv'>('suma');

  // Running distance & area accumulators
  const [distInput, setDistInput] = useState('');
  const [distances, setDistances] = useState<number[]>([]);
  const [areaInput, setAreaInput] = useState('');
  const [areas, setAreas] = useState<number[]>([]);

  // Math expression evaluator (safe arithmetic parser — NO eval!)
  const [expr, setExpr] = useState('');
  const [exprResult, setExprResult] = useState<string>('');

  // Unit converter
  const [convVal, setConvVal] = useState('1');
  const [convFrom, setConvFrom] = useState<MeasureUnit>(measureUnit);

  const unitLabel = UNIT_SHORT[measureUnit];
  const totalDist = distances.reduce((a, b) => a + b, 0);
  const totalArea = areas.reduce((a, b) => a + b, 0);

  const addDistance = (val: number) => {
    if (Number.isFinite(val) && val > 0) setDistances((prev) => [...prev, Math.round(val * 1000) / 1000]);
  };
  const addArea = (val: number) => {
    if (Number.isFinite(val) && val > 0) setAreas((prev) => [...prev, Math.round(val * 1000) / 1000]);
  };

  const evaluateSafeArithmetic = (raw: string) => {
    const cleaned = raw.replace(/,/g, '.').replace(/\s+/g, '');
    if (!cleaned || !/^[0-9+\-*/().]+$/.test(cleaned)) {
      setExprResult('Usa solo números y + - * / ( )');
      return;
    }
    try {
      // Shunting-yard / recursive descent safe evaluator
      let pos = 0;
      const parseExpr = (): number => {
        let left = parseTerm();
        while (pos < cleaned.length && (cleaned[pos] === '+' || cleaned[pos] === '-')) {
          const op = cleaned[pos++];
          const right = parseTerm();
          left = op === '+' ? left + right : left - right;
        }
        return left;
      };
      const parseTerm = (): number => {
        let left = parseFactor();
        while (pos < cleaned.length && (cleaned[pos] === '*' || cleaned[pos] === '/')) {
          const op = cleaned[pos++];
          const right = parseFactor();
          left = op === '*' ? left * right : left / right;
        }
        return left;
      };
      const parseFactor = (): number => {
        if (cleaned[pos] === '+') { pos++; return parseFactor(); }
        if (cleaned[pos] === '-') { pos++; return -parseFactor(); }
        if (cleaned[pos] === '(') {
          pos++;
          const v = parseExpr();
          if (cleaned[pos] !== ')') throw new Error('paren');
          pos++;
          return v;
        }
        const start = pos;
        while (pos < cleaned.length && /[0-9.]/.test(cleaned[pos])) pos++;
        if (start === pos) throw new Error('num');
        return Number(cleaned.slice(start, pos));
      };
      const res = parseExpr();
      if (pos !== cleaned.length || !Number.isFinite(res)) throw new Error('bad');
      setExprResult(String(Math.round(res * 10000) / 10000).replace('.', ','));
    } catch {
      setExprResult('Expresión inválida');
    }
  };

  const convNum = parseFloat(convVal.replace(',', '.')) || 0;
  const availableUnits: MeasureUnit[] = isNetDrawing ? ['m', 'cm', 'mm', 'bz'] : ['m', 'cm', 'mm'];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 print:hidden">
      <div className="w-full max-w-md bg-[#0d1117] border border-[#2a3444] rounded-md shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#1d2532]">
          <div className="flex items-center gap-2">
            <Calculator className="w-4 h-4 text-sky-400" />
            <h3 className="text-xs font-semibold text-neutral-100">
              Calculadora geométrica CAD
            </h3>
          </div>
          <button onClick={onClose} className="text-neutral-400 hover:text-neutral-100 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex border-b border-[#1d2532] text-[11px]">
          {[
            {id: 'suma' as const, label: 'Sumar distancias y áreas'},
            {id: 'calc' as const, label: 'Expresión'},
            {id: 'conv' as const, label: 'Convertir'},
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex-1 py-2 font-medium cursor-pointer border-b-2 transition-colors ${
                tab === t.id ? 'border-sky-400 text-sky-300 bg-[#0b1320]' : 'border-transparent text-neutral-400 hover:text-neutral-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="p-4 space-y-4 text-xs">
          {tab === 'suma' && (
            <>
              {/* Quick add from current selection / measurement */}
              {liveMeasure && (liveMeasure.lengthPx !== undefined || liveMeasure.areaPx2 !== undefined) && (
                <div className="flex flex-wrap items-center gap-2 p-2.5 rounded bg-[#0c1a14] border border-emerald-500/30 text-[11px]">
                  <span className="text-emerald-300 font-medium">Selección actual:</span>
                  {liveMeasure.lengthPx !== undefined && (
                    <button
                      onClick={() => addDistance(pxToUnit(liveMeasure.lengthPx!, measureUnit, metersPerPx))}
                      className="px-2 py-0.5 rounded bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-400/40 cursor-pointer"
                    >
                      + {pxToUnit(liveMeasure.lengthPx, measureUnit, metersPerPx).toFixed(2)} {unitLabel}
                    </button>
                  )}
                  {liveMeasure.areaPx2 !== undefined && liveMeasure.areaPx2 > 0 && (
                    <button
                      onClick={() => addArea(px2ToAreaUnit(liveMeasure.areaPx2!, measureUnit, metersPerPx))}
                      className="px-2 py-0.5 rounded bg-sky-500/20 hover:bg-sky-500/30 text-sky-200 border border-sky-400/40 cursor-pointer"
                    >
                      + {px2ToAreaUnit(liveMeasure.areaPx2, measureUnit, metersPerPx).toFixed(2)} {unitLabel}²
                    </button>
                  )}
                </div>
              )}

              {/* Distances accumulator */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-medium text-neutral-300">
                    Suma de distancias ({unitLabel})
                  </label>
                  {distances.length > 0 && (
                    <button onClick={() => setDistances([])} className="text-[10px] text-neutral-500 hover:text-red-400 cursor-pointer">
                      Limpiar
                    </button>
                  )}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    addDistance(parseFloat(distInput.replace(',', '.')));
                    setDistInput('');
                  }}
                  className="flex gap-1.5"
                >
                  <input
                    type="text"
                    value={distInput}
                    onChange={(e) => setDistInput(e.target.value)}
                    placeholder={`Ej: 12.5 (${unitLabel})`}
                    className="flex-1 px-2.5 py-1.5 bg-black border border-[#2a3444] rounded text-neutral-100 font-mono outline-none focus:border-sky-400"
                  />
                  <button type="submit" className="px-3 py-1.5 bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 rounded font-medium cursor-pointer">
                    + Sumar
                  </button>
                </form>
                <div className="flex flex-wrap gap-1 min-h-[22px]">
                  {distances.map((d, i) => (
                    <span key={i} className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-black border border-[#242e3e] font-mono text-[10.5px] text-neutral-200">
                      {d} {unitLabel}
                      <button onClick={() => setDistances((prev) => prev.filter((_, idx) => idx !== i))} className="text-neutral-500 hover:text-red-400 cursor-pointer">×</button>
                    </span>
                  ))}
                </div>
                <div className="px-3 py-2 rounded bg-[#070a0f] border border-[#1d2532] flex justify-between font-mono">
                  <span className="text-neutral-400">Total distancias:</span>
                  <strong className="text-emerald-300">{totalDist.toFixed(2).replace('.', ',')} {unitLabel}</strong>
                </div>
              </div>

              {/* Areas accumulator */}
              <div className="space-y-1.5 pt-2 border-t border-[#1d2532]">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-medium text-neutral-300">
                    Suma de áreas ({unitLabel}²)
                  </label>
                  {areas.length > 0 && (
                    <button onClick={() => setAreas([])} className="text-[10px] text-neutral-500 hover:text-red-400 cursor-pointer">
                      Limpiar
                    </button>
                  )}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    addArea(parseFloat(areaInput.replace(',', '.')));
                    setAreaInput('');
                  }}
                  className="flex gap-1.5"
                >
                  <input
                    type="text"
                    value={areaInput}
                    onChange={(e) => setAreaInput(e.target.value)}
                    placeholder={`Ej: 45.2 (${unitLabel}²)`}
                    className="flex-1 px-2.5 py-1.5 bg-black border border-[#2a3444] rounded text-neutral-100 font-mono outline-none focus:border-sky-400"
                  />
                  <button type="submit" className="px-3 py-1.5 bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 rounded font-medium cursor-pointer">
                    + Sumar
                  </button>
                </form>
                <div className="flex flex-wrap gap-1 min-h-[22px]">
                  {areas.map((a, i) => (
                    <span key={i} className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-black border border-[#242e3e] font-mono text-[10.5px] text-neutral-200">
                      {a} {unitLabel}²
                      <button onClick={() => setAreas((prev) => prev.filter((_, idx) => idx !== i))} className="text-neutral-500 hover:text-red-400 cursor-pointer">×</button>
                    </span>
                  ))}
                </div>
                <div className="px-3 py-2 rounded bg-[#070a0f] border border-[#1d2532] flex justify-between font-mono">
                  <span className="text-neutral-400">Total áreas:</span>
                  <strong className="text-sky-300">{totalArea.toFixed(2).replace('.', ',')} {unitLabel}²</strong>
                </div>
              </div>
            </>
          )}

          {tab === 'calc' && (
            <div className="space-y-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  evaluateSafeArithmetic(expr);
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  autoFocus
                  value={expr}
                  onChange={(e) => setExpr(e.target.value)}
                  placeholder="Ej: (12.5 + 8.3) * 2"
                  className="flex-1 px-2.5 py-2 bg-black border border-[#2a3444] rounded text-neutral-100 font-mono outline-none focus:border-sky-400"
                />
                <button type="submit" className="px-3.5 py-2 bg-sky-500 hover:bg-sky-400 text-black font-semibold rounded cursor-pointer">
                  =
                </button>
              </form>
              <div className="px-3 py-3 rounded bg-[#070a0f] border border-[#1d2532] font-mono text-right text-lg text-sky-300 min-h-[50px]">
                {exprResult || '0'}
              </div>
            </div>
          )}

          {tab === 'conv' && (
            <div className="space-y-3">
              <div className="flex gap-2">
                <input
                  type="number"
                  step="0.01"
                  value={convVal}
                  onChange={(e) => setConvVal(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 bg-black border border-[#2a3444] rounded text-neutral-100 font-mono outline-none focus:border-sky-400"
                />
                <select
                  value={convFrom}
                  onChange={(e) => setConvFrom(e.target.value as MeasureUnit)}
                  className="px-2 py-1.5 bg-black border border-[#2a3444] rounded text-sky-300 font-mono outline-none"
                >
                  {availableUnits.map((u) => (
                    <option key={u} value={u}>{UNIT_SHORT[u]}</option>
                  ))}
                </select>
              </div>
              <div className="divide-y divide-[#1d2532] rounded bg-[#070a0f] border border-[#1d2532] font-mono">
                {availableUnits.map((target) => (
                  <div key={target} className="flex items-center justify-between px-3 py-2">
                    <span className="text-neutral-400">{UNIT_SHORT[target]}</span>
                    <span className="text-neutral-100 font-semibold">
                      {convertBetweenUnits(convNum, convFrom, target).toFixed(target === 'mm' ? 1 : 3).replace('.', ',')} {UNIT_SHORT[target]}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
